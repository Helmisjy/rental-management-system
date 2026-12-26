# system_architecture.md — Technical & Infrastructure Architecture
# ApexFleet RMS (Modular Monolith + Standalone Accounting Engine)

> Dokumen ini menjelaskan arsitektur teknis tingkat tinggi (**Container, Module Boundaries, Concurrency, Security, & Deployment**) untuk membangun **ApexFleet RMS** agar *scalable*, aman, dan mudah dipelihara oleh tim engineering.

---

## 1. High-Level Container Architecture

```mermaid
flowchart TB
  User["Browser / Enterprise Users (Sales, Ops, Procurement, Finance, VP)"]

  subgraph WebApp["apps/web — Next.js 15 App Router"]
    UI["Enterprise Light UI (Tailwind CSS)"]
    ApiClient["Typed API Client (lib/api/*)"]
  end

  subgraph ApiApp["apps/api — NestJS 10 Modular Monolith"]
    Guards["Auth / RBAC / SoD Guards + DTO ValidationPipe"]
    Modules["Domain Modules: Master, Commercial, Fleet-Ops, Procurement, Maintenance, Billing"]
    AccEngine["Accounting & Auto-Journal Engine"]
    StaticFiles["Static File Server (/uploads/*)"]
  end

  subgraph Shared["packages/shared-types"]
    Contracts["Strict TS DTOs, Enums, & Financial Helpers"]
  end

  subgraph DataLayer["Data & Storage Layer"]
    PG[("PostgreSQL 16 (Supabase / Self-Hosted) + btree_gist")]
    FS[("Local Uploads / S3-Compatible Object Storage")]
  end

  User -->|HTTPS| UI
  UI --> ApiClient
  ApiClient -->|REST JSON + JWT| Guards
  Guards --> Modules
  Modules -->|ACID Tx| AccEngine
  Modules --> PG
  AccEngine --> PG
  StaticFiles --> FS
  Contracts -.-> WebApp
  Contracts -.-> ApiApp
```

---

## 2. Arsitektur Modular Monolith & Batas Dependensi

Untuk menghindari *spaghetti code* dan *circular dependency*, komunikasi antar-modul di `apps/api/src/modules/` mengikuti aturan arah satu jalur (*directed acyclic dependency*):

```text
bi-analytics  ──▶  accounting, billing, fleet-ops, master-data
billing       ──▶  accounting (JournalEngine), fleet-ops (Timesheet), commercial (SO), master-data
procurement   ──▶  accounting (JournalEngine), master-data (Equipment Onboarding), maintenance (WO)
maintenance   ──▶  accounting (JournalEngine), master-data (Equipment)
fleet-ops     ──▶  commercial (SO), master-data (Equipment, Operator)
commercial    ──▶  master-data (Party, ReferenceRate, Category)
accounting    ──▶  prisma (Global) — TIDAK bergantung pada modul bisnis lain
master-data   ──▶  prisma (Global)
auth          ──▶  prisma (Global)
```

### Prinsip Transaksi Atomik Lintas-Modul
- `JournalEngineService` (di modul `accounting`) menerima parameter opsional `tx: Prisma.TransactionClient`.
- Saat `BillingService.approveInvoice()` atau `GoodsReceiptService.postGrn()` dijalankan, keduanya membuka **1 `prisma.$transaction`** dan meneruskan `tx` ke `JournalEngineService.postEntry(tx, ...)`.
- **Hasilnya:** Mustahil terjadi kondisi *"Invoice sudah Approved / Aset sudah masuk Equipment Master, tetapi Jurnal Akuntansi gagal tercatat"*. Jika salah satu gagal, seluruh transaksi otomatis *rollback*.

---

## 3. Arsitektur Concurrency & Data Integrity

### A. Anti Double-Booking (`btree_gist` Exclusion Constraint)
Selain status fisik di `mst_equipment` (`AVAILABLE`, `ON_RENTAL`, `UNDER_REPAIR`), reservasi kontrak dikunci di level PostgreSQL menggunakan raw SQL migration:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE ops_equipment_allocation
ADD CONSTRAINT no_overlapping_active_equipment_allocation
EXCLUDE USING gist (
  equipment_id WITH =,
  tstzrange(reserved_from, reserved_to, '[)') WITH &&
)
WHERE (allocation_type = 'HARD_ALLOCATION' AND status = 'ACTIVE');
```

Jika dua Sales/Ops mencoba mengalokasikan unit yang sama pada rentang tanggal yang beririsan secara bersamaan, PostgreSQL langsung menolak transaksi kedua dengan error constraint yang diterjemahkan NestJS menjadi `409 Conflict`.

### B. Optimistic Locking (`version`)
Setiap update pada `mst_equipment` menyertakan kolom `version`. Jika `dto.version !== existing.version`, API mengembalikan `409 Conflict` sehingga perubahan dua user tidak saling menimpa secara diam-diam.

### C. Invarian Akuntansi (Zero Unbalanced Journal)
`JournalEngineService` memvalidasi 3 syarat wajib sebelum menulis ke `acc_journal_entry`:
1. Tanggal transaksi masuk dalam `acc_period` yang berstatus **`OPEN`** (tolak `400 Bad Request` jika periode sudah `CLOSED`).
2. Minimal terdapat 2 baris jurnal dengan nilai non-negatif.
3. `SUM(debit)` harus sama persis dengan `SUM(credit)` hingga presisi 2 desimal (`DECIMAL(16,2)`).

---

## 4. Arsitektur Keamanan & Governance

1. **Autentikasi:**
   - Password di-hash menggunakan **Argon2id**.
   - **JWT Access Token** berumur pendek (15 menit) + **Refresh Token** (7 hari, disimpan hash-nya di database agar bisa di-revoke saat logout).
2. **RBAC + Tiered Approval + Segregation of Duties (`SodGuard`):**
   - Decorator `@Roles('COMMERCIAL_MANAGER', 'VP')` membatasi akses endpoint.
   - `SodGuard` / pemeriksaan service pada seluruh endpoint `*/approve` menolak permintaan (`403 Forbidden`) apabila `req.user.id === document.createdBy`.
   - Batas nilai persetujuan (*approval tier*) disimpan di tabel konfigurasi (`sys_approval_rule`), **bukan di-hardcode** di kode.
3. **Immutable Audit Trail (`sys_audit_log`):**
   - Setiap aksi sensitif (*Create/Update/Delete* Master Data, *Approve* dokumen komersial/procurement/invoice, *Post* jurnal, *Close* periode akuntansi) menulis snapshot `before_json`, `after_json`, `actor_id`, dan `created_at`.
4. **Keamanan File Upload:**
   - Validasi MIME type ketat (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) dan batas ukuran (`5MB`), dengan penamaan file acak untuk mencegah *path traversal*.

---

## 5. Strategi Deployment, Storage & Observability

| Aspek | Fase Development (Saat Ini) | Fase Production (Enterprise) |
| :--- | :--- | :--- |
| **Frontend (`apps/web`)** | Local `next dev` (`localhost:3000`) | Vercel / Docker Container + Reverse Proxy (Nginx/Cloudflare) |
| **Backend (`apps/api`)** | Local `nest start --watch` (`localhost:3001`) | Docker Container (Node 22 Alpine) dengan *healthcheck* `/api/health` |
| **Database** | Supabase PostgreSQL 16 | Managed PostgreSQL 16 (Supabase Pro / RDS) + *Automated Daily Backup* & PITR |
| **File Storage** | Local disk `apps/api/uploads/` | Migrasi mulus ke **Supabase Storage / S3** lewat interface `StorageService` |
| **Logging & Monitoring** | NestJS Console Logger | Structured JSON Logger (Pino) + Sentry Error Tracking + DB Slow Query Alert |
| **Backup & Recovery** | Manual / Supabase default | Automated daily snapshot + retensi 30 hari (kritis untuk kepatuhan pajak & audit) |
