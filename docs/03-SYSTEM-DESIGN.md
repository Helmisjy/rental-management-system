# 03 — System Design & Engineering Deep Dive · ApexFleet RMS

> Dokumen ini menjelaskan keputusan desain teknis kritis (*engineering mechanics*) yang menjaga integritas data, konkurensi, performa, dan keamanan **ApexFleet RMS**.

---

## 1. Entity Relationship Diagram (ERD Ringkas)

```mermaid
erDiagram
    MST_EQUIPMENT_CATEGORY ||--o{ MST_EQUIPMENT : categorizes
    MST_EQUIPMENT ||--o{ MST_EQUIPMENT_DOCUMENT : stores_sia_pdf
    MST_EQUIPMENT ||--o{ OPS_EQUIPMENT_ALLOCATION : booked_in
    MST_EQUIPMENT ||--o{ OPS_DELIVERY_ORDER : dispatched_in
    MST_PARTY ||--o{ COM_QUOTATION : receives
    MST_PARTY ||--o{ COM_SALES_ORDER : contracts
    MST_PARTY ||--o{ BIL_INVOICE : billed_to
    SYS_ROLE ||--o{ SYS_ROLE_PERMISSION : grants
    SYS_ROLE ||--o{ SYS_USER : assigned_to
    SYS_USER ||--o{ COM_QUOTATION : sales_pic
    SYS_USER ||--o{ COM_SALES_ORDER : sales_pic
    COM_QUOTATION ||--o| COM_SALES_ORDER : converts_to
    COM_SALES_ORDER ||--o{ OPS_EQUIPMENT_ALLOCATION : hard_locks
    COM_SALES_ORDER ||--o{ OPS_DELIVERY_ORDER : dispatches
    OPS_DELIVERY_ORDER ||--o{ OPS_TIMESHEET_HEADER : tracks_wet_hours
    OPS_TIMESHEET_HEADER ||--o{ OPS_TIMESHEET_DAILY_LINE : daily_logs
    COM_SALES_ORDER ||--o{ BIL_INVOICE : generates
    BIL_INVOICE ||--o{ BIL_INVOICE_LINE : itemizes
    BIL_INVOICE ||--o{ BIL_INVOICE_REVENUE_SCHEDULE : splits_psak72
    ACC_PERIOD ||--o{ ACC_JOURNAL_ENTRY : locks_month
    ACC_JOURNAL_ENTRY ||--o{ ACC_JOURNAL_LINE : posts
    ACC_COA ||--o{ ACC_JOURNAL_LINE : maps_account
    SYS_APPROVAL_CONFIG ||--o{ SYS_APPROVAL_CONFIG_STEP : defines_steps
    SYS_APPROVAL_REQUEST ||--o{ SYS_APPROVAL_REQUEST_STEP : tracks_approval
```

---

## 2. Two-Layer Commitment Model & 2-Layer Concurrency Protection

### 2.1 Masalah yang Diselesaikan
Banyak Sales Order berbeda bisa saja mengajukan booking pada kode unit alat yang sama, lalu di-**Confirm** secara bersamaan. Jika DO dibuat otomatis saat Confirm SO, akan terjadi:
1. Bentrok jadwal fisik (*double booking* / *race condition*),
2. Tanggal *Delivery Date* aktual belum tentu sama dengan *Start Date* kontrak marketing (hanya tim Asset/Ops yang tahu jadwal truk/trailer dan kesiapan unit final).

### 2.2 Arsitektur Two-Layer Commitment
- **Layer 1 — Commercial Commitment (`SalesOrderService.confirm()`):**
  - Mengubah status SO menjadi `CONFIRMED` dan mengunci alokasi komersial (`HARD_BOOKING`) pada unit yang tersedia.
  - **TIDAK otomatis membuat Delivery Order.**
- **Layer 2 — Physical Dispatch (`DeliveryOrderService.create()` & `markDelivered()`):**
  - SO `CONFIRMED` yang unit-nya belum memiliki DO aktif otomatis muncul di antrean **"Confirmed SO Menunggu Dibuatkan DO"** di halaman Delivery Orders.
  - Tim Asset/Ops membuat DO secara manual untuk menetapkan **Delivery Date**, **Start/End Date**, dan **Unit Final** (termasuk **Unit Swap** bila unit rekomendasi diganti unit ready lain).

### 2.3 Sequence Diagram Proteksi Konkurensi 2 Lapis

```mermaid
sequenceDiagram
    participant M1 as Sales Order A (Confirm)
    participant M2 as Sales Order B (Confirm)
    participant API as NestJS SalesOrderService
    participant PG as PostgreSQL (btree_gist + Row Lock)

    M1->>API: POST /sales-orders/:idA/confirm (Unit CC-200)
    M2->>API: POST /sales-orders/:idB/confirm (Unit CC-200)
    API->>PG: BEGIN + SET LOCAL lock_timeout = '5s'
    API->>PG: SELECT id FROM mst_equipment WHERE id IN (...) ORDER BY id ASC FOR UPDATE
    Note over PG: Ordered Row Lock mencegah Deadlock!
    PG-->>API: Lock didapat oleh Transaksi A (Transaksi B menunggu)
    API->>PG: Cek bentrok HARD_BOOKING & DO (DRAFT/DELIVERED)
    API->>PG: INSERT HARD_BOOKING (CC-200) + RELEASE Soft Booking pesaing
    API->>PG: COMMIT Transaksi A
    PG-->>API: Lock dilepas → Transaksi B masuk
    API->>PG: Cek bentrok untuk Transaksi B → Terdeteksi CC-200 sudah HARD_BOOKING!
    Note over API: Partial Lock + Graceful Nullification:<br/>Unit CC-200 pada SO B diset equipmentId = NULL<br/>& status = PENDING_UNIT_ASSIGNMENT
    API->>PG: COMMIT Transaksi B (SO B tetap CONFIRMED tanpa crash)
```

### 2.4 Mekanisme Database-Level Guardrails
Diterapkan melalui [`apps/api/prisma/setup-booking-concurrency.ts`](../apps/api/prisma/setup-booking-concurrency.ts):
1. **Extension `btree_gist` & Partial Exclusion Constraint (`excl_alloc_no_overlapping_hard_block`):**
   - Menjamin di level kernel PostgreSQL bahwa dua baris `ACTIVE` bertipe `HARD_BOOKING` atau `MAINTENANCE_BLOCK` pada `equipment_id` yang sama **tidak akan pernah** memiliki rentang tanggal `[reserved_from, reserved_to]` yang bertumpukan (`&&`).
   - Jika terjadi race condition ekstrem, Postgres menolak dengan error code **`23P01`** yang diterjemahkan API menjadi `409 Conflict`.
2. **Ordered Row-Level Locking + Timeout:**
   - Setiap transaksi `confirm()`, `createDo()`, dan `markDelivered()` mengunci baris `mst_equipment` menggunakan `SELECT ... FOR UPDATE ORDER BY id ASC` dengan `SET LOCAL lock_timeout = '5s'`.
3. **Auto-Release on Unit Swap:**
   - Saat tim Asset/Ops memilih unit pengganti pada `CreateDeliveryOrderModal`, backend otomatis menandai `HARD_BOOKING` lama milik SO tsb sebagai `RELEASED` (`Swapped to unit <NEW_CODE> on DO <DO_NO>`) dan memvalidasi unit pengganti bebas konflik.
4. **Atomic DO Numbering (`ops_do_no_seq`):**
   - Penomoran `DO00001`, `DO00002`, ... menggunakan `nextval('ops_do_no_seq')` agar dua request paralel tidak pernah menghasilkan nomor DO kembar.

---

## 3. 1-Hop Parallel Eager Loading Approval State

### 3.1 Masalah Awal (Waterfall)
Sebelumnya, membuka halaman detail atau modal DO memerlukan 2–3 request berurutan (`GET document` → lalu `ApprovalWorkflowPanel` memanggil `GET /approvals/document/:module/:id`), mengakibatkan delay 3–10 detik dan tombol `Deliver` sempat muncul sesaat sebelum terkunci oleh Approval Matrix.

### 3.2 Desain Solusi (0ms Render + Silent Sync)
- **`@Global() ApprovalModule`** menyediakan helper batch **`buildModuleApprovalStateResolver(module, documentIds, actor)`**:
  - Dalam **1 query paralel** (`Promise.all`), mengambil `SysApprovalConfig` modul + seluruh `SysApprovalRequest` (`PENDING` / `APPROVED` / `REJECTED`) beserta steps-nya untuk daftar ID dokumen tersebut.
  - Menyisipkan `approvalState?: DocumentApprovalStateDto` langsung ke dalam setiap DTO pada `findAll()` dan `findOne()` untuk 5 modul (`Quotation`, `SalesOrder`, `DeliveryOrder`, `Timesheet`, `Invoice`).
- **Di Frontend:**
  - `ApprovalWorkflowPanel` menerima prop `initialState={doc.approvalState}` → langsung merender seluruh langkah persetujuan pada **0ms**, lalu melakukan validasi ulang diam-diam (*silent revalidation*) di background.
  - `DeliveryOrderListView` & `DeliveryOrderModals` membaca `item.approvalState` pada `0ms` untuk menyembunyikan tombol `Deliver` dan menampilkan tombol `Review Approval` / `Submit Approval` tanpa flicker.
  - Komponen `ApprovalStatusSubBadge` menampilkan progres step (`Step 1/2 · Manager`) langsung di bawah status badge pada seluruh 5 list view.

---

## 4. Prefixed Base64Url Opaque URL Codec

Didefinisikan di [`apps/web/src/lib/routing/url-id.ts`](../apps/web/src/lib/routing/url-id.ts):
- Mengonversi UUID v4 (16 byte) menjadi string Base64Url 22 karakter bebas padding (`=`) dengan prefix domain:
  - `eq_` (Equipment), `qt_` (Quotation), `so_` (Sales Order), `ts_` (Timesheet), `inv_` (Invoice).
- Contoh: `550e8400-e29b-41d4-a716-446655440000` → `so_VQ6EAOKbQdSnFkRmVUQAAA`.
- **Keuntungan:**
  1. URL ringkas, ramah *share/bookmark*, dan tidak mengekspos ID integer berurutan (mencegah *enumeration attack*).
  2. Validasi prefix ganda: token `qt_...` yang ditempel ke route `/sales-orders/` otomatis ditolak sebelum menyentuh backend.
  3. Di backend, seluruh parameter `:id` dilindungi `new ParseUUIDPipe({ version: '4' })` sehingga input invalid langsung mengembalikan `400 Bad Request`.

---

## 5. Equipment SIA PDF Document Vault (`bytea`)

Didefinisikan pada model `MstEquipmentDocument` (`mst_equipment_document`):
- **Mengapa PostgreSQL `bytea`?**
  - Kompatibel 100% di dev lokal, Supabase Cloud, maupun Single-VM tanpa perlu setup bucket S3 / object storage tambahan, dan ikut ter-backup otomatis saat `pg_dump`.
- **Validasi 3 Lapis di Backend (`EquipmentService.uploadSiaDocument`):**
  1. Ukuran file maksimal **5 MB** (`Multer memoryStorage` + guard service).
  2. `file.mimetype === 'application/pdf'` dan ekstensi `.pdf`.
  3. **Magic Bytes Check:** 5 byte awal buffer wajib cocok dengan `%PDF-`.
- **Optimasi Query:**
  - `GET /api/equipment/:id/documents` hanya melakukan `SELECT` kolom metadata (**TIDAK** mengambil kolom `fileData`!) sehingga response selalu kecil dan cepat.
  - `GET /api/equipment/:id/documents/:docId/file` men-stream binary `Buffer` dengan header `Content-Type: application/pdf` dan `Content-Disposition: inline` (preview) atau `attachment` (`?download=1`).
- **Sinkronisasi Metadata Otomatis:**
  - Saat user mengunggah PDF SIA dan memperbarui Nomor SIA / Issuer / Expiry Date di modal upload, backend memperbarui `mst_equipment` dalam 1 transaksi atomik (`prisma.$transaction`) sementara file PDF lama tetap tersimpan sebagai riwayat versi.

---

## 6. Real-Time Operational Notifications & Equipment Lifecycle

1. **Real Notification Feed (`GET /api/dashboard/notifications`):**
   - Dipanggil langsung saat sesi login aktif (tidak perlu membuka halaman Equipment/DO terlebih dulu).
   - Memfilter notifikasi secara ketat sesuai izin RBAC `current_user`:
     - Izin `delivery_orders`: menampilkan **Confirmed SO Menunggu DO** (`SO_AWAITING_DO`) & **DO Draft Pending Dispatch** (`DO_PENDING_DISPATCH`).
     - Izin `equipment`: menampilkan **SIA Expiring ($\le 30$ hari) / Expired** (`SIA_EXPIRING`) dihitung dari tanggal real hari ini (`getDaysUntilSiaExpiry(siaExpiry, new Date())`).
   - Digabung di `TopHeader` dengan `GET /api/approvals/pending-mine` (**Pending Approval Matrix**).
2. **Real Equipment Lifecycle (`GET /api/equipment/:id/lifecycle`):**
   - Menarik dalam 1 `Promise.all`: data `mst_equipment` (`createdAt`), `ops_equipment_allocation` (Soft/Hard/Maintenance/Released), dan `ops_delivery_order` (Created/Delivered/Returned), lalu mengurutkan kronologis terbaru di atas. Zero static/dummy log.

---

## 7. Per-User Global Multi-Language Engine (ID / EN / 日本語)

- **Kamus Strict TypeScript:** [`apps/web/src/lib/i18n/translations.ts`](../apps/web/src/lib/i18n/translations.ts) mengetikkan `EN_TRANSLATIONS` & `JA_TRANSLATIONS` sebagai `Record<TranslationKey, string>` berbasis key `ID_TRANSLATIONS`. Menambah key di satu bahasa tanpa melengkapi dua bahasa lainnya akan langsung gagal pada `tsc --noEmit` (*compile-time zero missing key*).
- **Isolasi Per User:** [`i18n-context.tsx`](../apps/web/src/lib/i18n/i18n-context.tsx) menyimpan locale di `localStorage` dengan key **`apexfleet_locale_${user.id}`** (fallback `apexfleet_locale_guest` di halaman login), default `'id'`. Mengganti bahasa hanya berdampak pada `current_user` dan langsung memperbarui `<html lang="...">` dalam `0ms`.
- **Invarian Kontrak:** Dokumen cetak resmi (*Print Out Quotation, Invoice, Timesheet*), format tanggal global (`01 Jan 2027`), dan mata uang (`IDR`) tetap tidak berubah demi konsistensi legal & audit.

---

## 8. Global 0ms Client-Side Pagination

- Komponen [`PaginationBar.tsx`](../apps/web/src/components/ui/PaginationBar.tsx) menyediakan hook `usePagination(items, defaultPageSize, resetKey)` yang melakukan slicing di memori (`0ms`, tanpa menambah query DB).
- Otomatis me-reset ke halaman 1 setiap kali `resetKey` (kombinasi search/filter/tab) atau `pageSize` berubah.
- Diterapkan seragam dengan default **`15`** (`15/30/50/100`) pada 13 modul list/tabel dan default **`5`** (`5/10/20`) pada **Equipment Lifecycle** (sementara Booking Calendar tetap `25/50/100` dan Detail Revenue Report tetap tampil penuh untuk audit sebelum Export Excel).
