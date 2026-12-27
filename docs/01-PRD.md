# 01 — Product Requirements Document (PRD) · ApexFleet RMS

> **Produk:** ApexFleet RMS (Heavy Equipment Rental ERP)  
> **Lingkup:** End-to-End Commercial, Fleet Dispatch, Compliance K3 (SIA/SILO), Billing, Accounting PSAK 72, RBAC, & Reporting  
> **Status:** Aktif & Berjalan di Seluruh 16 Modul Utama

---

## 1. Visi & Masalah Bisnis yang Diselesaikan

Perusahaan rental alat berat menghadapi tantangan operasional yang unik dibanding bisnis dagang biasa:
1. **Risiko Double-Booking & Ghost Equipment:** Banyak marketing menawarkan unit alat yang sama pada periode bertumpukan, sementara tim Asset & Operasional baru tahu saat hari mobilisasi.
2. **Kepatuhan K3 (SIA/SILO Disnaker):** Unit yang sertifikat SIA-nya sudah kadaluwarsa dilarang dimobilisasi ke proyek (risiko denda & penghentian site).
3. **Perbedaan Skema Sewa `WET` vs `DRY`:** Sewa `WET` (dengan operator) dihitung berdasarkan jam kerja harian & lembur di **Timesheet** (4 komponen tarif), sedangkan `DRY` (tanpa operator) ditagih tetap/prorata per periode kalender tanpa Timesheet.
4. **Kompleksitas Pengakuan Pendapatan PSAK 72:** Tanggal invoice sering berbeda dari bulan pemakaian alat (*Cut-Off Unbilled `1106`* vs *Advance Billing Unearned `2103`*), ditambah split **Mob 50% / Demob 50%** dan tutup buku (*Period Lock*).
5. **Kontrol Internal & Privasi Data Sales:** Tim Marketing hanya boleh melihat prospek/dokumen miliknya sendiri (*See Own Leads*), dan persetujuan dokumen berjenjang (*Approval Matrix*) harus bisa dikustomisasi per modul.

---

## 2. Alur Bisnis End-to-End (Order-to-Cash)

```mermaid
flowchart TD
    QT["1. Quotation (WET / DRY)\n+ Soft Booking 7 Hari + Print Out A4 2-Hal"] --> APPR1["Approval Matrix\n(Opsional / Custom)"]
    APPR1 --> SO["2. Sales Order (DRAFT → CONFIRMED)\nHard Booking Lock + Partial Lock Anti-Konflik"]
    SO --> QUEUE["3. Antrean Confirmed SO Menunggu DO\n(Two-Layer Handoff ke Asset/Ops)"]
    QUEUE --> DO["4. Delivery Order (Manual Create)\nSet Delivery Date & Unit Final / Unit Swap"]
    DO --> GATE{"K3 Hard-Gate SIA\n& Approval DO"}
    GATE -->|Lolos| DELIV["5. DO DELIVERED\nUnit ON_RENTAL · Akui Mob 50%"]
    DELIV -->|Skema WET| TS["6A. Timesheet\n4 Split Rates · Minggu = OT · Min-Charge"]
    DELIV -->|Skema DRY| INV["7. Sales Invoice\nSkip Timesheet · Prorata Kalender"]
    TS -->|APPROVED| INV
    DELIV -->|Unit Pulang| RET["DO RETURNED\nUnit AVAILABLE · Akui Demob 50%"]
    RET --> INV
    INV -->|APPROVED| GL["8. Auto-Journal GL (PSAK 72)\n1102 / 1106 / 2102 / 2103 / 410x"]
    INV --> REV["9. Detail Revenue Report\nInvoiced vs Unbilled + Export Excel Odoo"]
    TS --> REV
    DO --> REV
```

---

## 3. Spesifikasi 16 Modul Aktif

### A. Overview & Executive Intelligence
1. **Executive Dashboard (`/dashboard`)**
   - **KPI Cards (IDR):** Rental Revenue (aktual dari Invoice DPP IDR, dengan fallback baseline IDR jika belum ada transaksi), Fleet Utilization (% real dari DB), Repair & Maintenance (baseline IDR), dan Est. Net Fleet Margin + jumlah kontrak SO aktif.
   - **Revenue vs. Repair Cost Trend (IDR):** Grafik batang (*Bar Chart*) dalam Juta Rupiah (`Jt Rp`) dengan toggle periode (`Q4`, `YTD`, `All Time`).
   - **Live Fleet Status:** Grafik donat (*Doughnut Chart*) real-time distribusi `ON_RENTAL`, `AVAILABLE`, dan `UNDER_REPAIR`.
   - **Bottom Row Split `1/3` + `2/3`:**
     - **Kiri (`1/3`) — Fleet Operational & Revenue Summary (Top 5):** Compact Ranked List (`#1`–`#5`) unit dengan **Actual Invoiced Revenue (IDR)** tertinggi; klik item langsung membuka detail unit.
     - **Kanan (`2/3`) — Monthly Equipment Utilization (%):** Line/Area Chart 12 bulan (`Jan–Dec`) dilengkapi garis putus-putus **Target Benchmark 75%** dan filter kategori (*All Fleet, Excavator, Mobile Crane, Bulldozer*).

### B. Master Data (6 Modul — Semuanya Mendukung Pagination Default `15`)
2. **Equipment Master 360° (`/master/equipment` & `/master/equipment/[token]`)**
   - Tampilan Card & Table View dengan data 100% aktual: Model, Serial Number (`SN`), Kategori & Kapasitas, Kode Unit, Lokasi/Site, Operational Status, Compliance SIA (countdown real-time), **Active Project / Booking** (menggantikan ROI USD dummy), dan Hour Meter.
   - **Bulk Import Excel/CSV** dengan modal panduan & unduh template `.xlsx` otomatis.
   - **Halaman Manage Equipment (`[token]`):**
     - Profil Identitas, Operasional, & Kepatuhan SIA (termasuk tombol `Renew SIA +1 Yr`).
     - **Booking & Allocation Schedule** (visibilitas booking aktif + tombol *Release/Override*).
     - **Real Equipment Lifecycle Timeline** (pagination default **5**): menampilkan hanya histori aktual DB (*Unit Registered `created_at`*, *Soft/Hard Booking & Release*, *DO Created / Mobilized / Returned*).
     - **Real SIA PDF Document Vault:** upload sertifikat SIA (**PDF only**, maks. 5 MB, tersimpan di PostgreSQL `bytea`), sinkronisasi otomatis metadata Nomor SIA / Issuer / Expiry Date, riwayat versi lama, **Preview PDF inline**, **Download**, dan **Hapus**.
3. **Equipment Categories (`/master/categories`)**
   - Pengelompokan alat beserta upload foto standar kategori yang otomatis tersinkron ke seluruh kartu & tabel equipment.
4. **Customers & Vendors (`/master/parties`)**
   - Direktori partner bisnis (Customer, Vendor, Both), NPWP, PIC, termin pembayaran (`NET`), Credit Limit (IDR), Credit Tier / Hold, tag spesialisasi vendor, serta **Bulk Import Excel/CSV**.
5. **Reference Rates (`/master/rates`)**
   - Pricelist acuan sewa per kategori alat (Base Rate, Standard Hours/Month, Overtime Rate, Mob/Demob Fee).
6. **Unit of Measure (`/master/uoms`)**
   - Konfigurasi satuan tagihan (`HOURLY_TIMESHEET`, `MONTHLY_MIN_HOURS`, `FIXED_MONTHLY`, `LUMPSUM`), `hoursMultiplier` (mis. `200`), flag `requiresTimesheet`, dan `defaultChargeRule`.
7. **Products & CoA Mapping (`/master/products`)**
   - Pemetaan item komersial (*Equipment Rental, Equipment OT, Operator Rate, Operator OT, Mob/Demob, Additional Charge*) ke akun pendapatan PSAK (`4101`–`4105`) serta flag pajak (`PPN 11%`, `PPh 23 2%`).

### C. Commercial & Fleet Operations (5 Modul)
8. **Quotations (`/quotations`, `/quotations/new`, `/quotations/[token]`)**
   - Skema **`WET`** & **`DRY`** (label ringkas), **Sales PIC** otomatis dari user login, tabel equipment period + soft booking opsional (hold otomatis 7 hari), kalkulasi DPP + PPN 11% + Grand Total, layout compact (`2/3` form + `1/3` sticky Approval Workflow panel), dan **Print Out Surat Penawaran A4 2 Halaman** (termasuk matriks *Responsibility Client vs Company* & *Condition*).
9. **Sales Orders (`/sales-orders`, `/sales-orders/[token]`)**
   - Konversi 1-klik dari Quotation `APPROVED` dengan nomor dokumen identik untuk konsistensi invoicing.
   - Smart Stat Buttons dinamis (**Invoices / Delivery / Timesheet** dengan popup daftar nomor dokumen yang dapat diklik langsung).
   - **Confirm SO:** Mengunci armada (*Hard Booking*) secara atomik; jika unit tertentu sudah diblokir SO lain, sistem menerapkan **Partial Lock + Graceful Nullification** (unit bentrok ditandai `Pending Unit Assignment` untuk ditentukan Asset/Ops saat Create DO).
10. **Fleet Booking Calendar (`/bookings`)**
    - Gantt Timeline lintas bulan (*unbroken continuous bars*) untuk 300+ unit menggunakan *windowed server-side fetch* dan pagination (`25 / 50 / 100`).
    - Menampilkan Soft Booking (kuning), Hard Booking (merah), On Site / Delivered (indigo), & Maintenance Block (gelap). Soft booking pesaing otomatis dibersihkan saat unit masuk Hard Booking / Delivered.
11. **Delivery Orders (`/delivery-orders`)**
    - **Two-Layer Dispatch Handoff Queue:** Panel *"Confirmed SO Menunggu Dibuatkan DO"* menampilkan kontrak resmi Marketing yang belum dibuatkan DO; klik **Create DO** otomatis *pre-fill* data SO (beserta info unit rekomendasi / catatan konflik jika `Pending Unit Assignment`).
    - Mendukung **Unit Swap** (mengganti unit rekomendasi dengan unit ready lain → *Hard Booking* unit lama otomatis di-*release*).
    - **K3 Hard-Gate SIA:** Memblokir aksi `Deliver` jika SIA unit expired.
    - **Charge Option PSAK 72:** Split Mob 50% saat `DELIVERED` & Demob 50% saat `RETURNED`.
    - **0ms Approval Gate:** Tombol `Deliver` langsung disembunyikan pada `0ms` bila Matrix Approval DO aktif & belum selesai.
12. **Timesheets (`/timesheets`, `/timesheets/[token]`)**
    - Khusus skema **`WET`** (DO bertipe `DRY` otomatis disaring keluar agar tidak membingungkan admin).
    - Perhitungan otomatis 4 komponen tarif (`Eq Rate`, `Eq OT`, `Op Rate`, `Op OT`), hari Minggu otomatis dihitung OT, dukungan *Actual Hours* vs *Minimum Charge Guarantee*, serta fitur *Extend Date* & *Print Preview*.

### D. Finance, Accounting & Reporting (3 Modul)
13. **Sales Invoices (`/invoices`, `/invoices/[token]`)**
    - Penagihan gabungan dari Approved Timesheet (WET), Fixed/Prorata Period (DRY dengan anti-double-billing), Mob/Demob DO, dan Additional Charges.
    - Dilengkapi **Revenue Recognition Schedule (PSAK 72)** lintas bulan, **Print Out Commercial Invoice A4** (beserta kotak informatif PPh 23 & Net Transfer), serta auto-posting Jurnal GL saat `APPROVED`.
14. **Accounting & General Ledger (`/accounting/gl`)**
    - Tab **General Ledger** (Double-Entry otomatis `Debit === Kredit`, cut-off `1106`, unearned `2103`), **Chart of Accounts (CoA)**, dan **Accounting Period Lock** (`OPEN`/`CLOSED` dengan *Auto-Shift* jurnal ke bulan `OPEN` terdekat). Seluruh tab memakai pagination default `15`.
15. **Detail Revenue Report (`/reports/detail-revenue`)**
    - Rekapitulasi pendapatan operasional format Odoo parity (menggabungkan baris `DO`, `CHARGE`, `TS`, dan `DRY` — Invoiced vs Unbilled Prorata, zona *Last Period / Monthly Columns / Unearned Income*, status *Due Date to Bill*, & *T/S Aging*).
    - Mendukung filter Tahun Fiskal (FY Apr–Mar), Customer, Billing Status, serta **Export Excel (`.xlsx`)** siap audit.

### E. Administration & Cross-Cutting Experience
16. **Users, RBAC & Approval Matrix (`/admin/users`, `/admin/roles`, `/admin/approvals`)**
    - Manajemen user, undangan email aktivasi via SMTP (`/accept-invite`), reset password, serta profil pribadi (*My Profile*).
    - **Permission Matrix Granular:** `VIEW` (`Off | Own | All` untuk modul ber-scope *See Own Leads*: Quotation, SO, DO, Timesheet), `CREATE`, `EDIT`, `DELETE`, `APPROVE`.
    - **Customizable Approval Matrix:** Pengaturan approval multi-step (by Role atau by Specific User) untuk 5 modul (`QUOTATION`, `SALES_ORDER`, `DELIVERY_ORDER`, `TIMESHEET`, `INVOICE`), termasuk kontrol *Segregation of Duties* (`allowSelfApproval`).
17. **Cross-Cutting UX Features**
    - **Real Notification Bell (TopHeader):** Real-time & RBAC-aware (*Pending Approval Matrix*, *Confirmed SO Menunggu DO*, *DO Pending Dispatch*, *SIA Expiring $\le 30$ hari / Expired* berbasis tanggal hari ini).
    - **Per-User Global Multi-Language Switcher (`ID` · `EN` · `日本語`):** Tampil di `TopHeader` dan halaman `Login`, tersimpan terisolasi per `user.id`, default Bahasa Indonesia (`id`), tanpa mengubah format cetak resmi (*Print Out*) maupun format tanggal (`01 Jan 2027`) & mata uang (`IDR`).
    - **Global Pagination:** Default `15` (`15/30/50/100`) pada 13 modul list/tabel dan default `5` (`5/10/20`) pada Equipment Lifecycle.
