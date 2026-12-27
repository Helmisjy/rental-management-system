# 08 — Daftar Task yang Sudah Dikerjakan & Roadmap · ApexFleet RMS

> Log historis terverifikasi seluruh fase pengembangan **ApexFleet RMS** yang telah selesai dan lulus `pnpm typecheck` + `nest build` + `next build`, diikuti backlog rencana pengembangan fase berikutnya.

---

## 1. Ringkasan Status Produksi Saat Ini

- **Workspace Build:** `pnpm typecheck` (4/4 packages lulus) · `@apexfleet/api build` (lulus) · `@apexfleet/web build` (24/24 routes lulus)
- **Modul Aktif:** 16 modul operasional penuh (Overview, 6 Master Data, 5 Commercial & Fleet Ops, 3 Finance/Accounting/Reporting, Administration RBAC & Approval Matrix)
- **Database:** 29 Prisma models + `btree_gist` Exclusion Constraint + atomic sequence `ops_do_no_seq` + `mst_equipment_document` (`bytea` PDF vault)

---

## 2. Daftar Task & Sprint yang Sudah Selesai (`DONE`)

### Fase 1 — Pondasi Monorepo, Master Data & Commercial Core
- [x] Setup Turborepo monorepo (`apps/web` Next.js 15, `apps/api` NestJS 10 + Prisma 6, `packages/shared-types`).
- [x] Master Data lengkap: Equipment Master 360°, Equipment Categories (+ upload foto), Customers & Vendors (NPWP, Credit Tier/Hold), Reference Rates, UoM, & Products + CoA Mapping.
- [x] Bulk Import Excel/CSV (`.xlsx`/`.csv`) + unduh template otomatis pada **Equipment Master** dan **Customers & Vendors**.
- [x] Quotation & Sales Order end-to-end dengan skema **`WET`** & **`DRY`** (label ringkas), Soft Booking (7 hari), serta Print Out Quotation A4 2-halaman lengkap (*Equipment Period, Detail Calculation, Monthly 200H Rate, Total Price, Responsibility Client vs Company, & Condition*).

### Fase 2 — Fleet Operations, DRY Rental, Billing & Accounting PSAK 72
- [x] **Booking Calendar Gantt Lintas Bulan:** Bar menyambung tak terputus lintas bulan (*unbroken bars*), pembersihan otomatis soft booking saat unit di-hard-book/delivered, *windowed server-side fetch* + pagination (`25/50/100`) siap skala 300+ alat.
- [x] **Delivery Order (Mobilisasi & Return):** Auto-fill cerdas dari SO, K3 Hard-Gate SIA, Charge Option Mob 50% / Demob 50%, dan popup modal klik langsung pada Order/Delivery Reference & Stat Buttons (DO/TS/INV).
- [x] **Timesheet Engine (Khusus WET):** 4 Split Rates (`Eq`, `Eq OT`, `Op`, `Op OT`), Minggu = OT, *Actual Hours* vs *Minimum Charge Guarantee*, auto-filter keluar DO ber-skema `DRY`.
- [x] **DRY Rental Billing:** Penagihan langsung di Sales Invoice tanpa Timesheet dengan prorata kalender akurat (`Hari / Total Hari Bulan`), deteksi siklus penuh *rolling*, dan **Anti-Double-Billing**.
- [x] **Sales Invoice & Print Out A4:** Revenue Recognition Schedule PSAK 72, kotak informatif PPh 23 (2%) & Est. Net Transfer, serta Auto-Journal Double-Entry (`1102`, `1106` Unbilled Cut-Off, `2102` PPN, `2103` Unearned, `4101–4105`).
- [x] **Accounting GL & Period Lock:** General Ledger otomatis, CoA, dan penguncian bulan `CLOSED` dengan *auto-shift* ke tanggal 1 periode `OPEN` terdekat.
- [x] **Detail Revenue Report (Odoo Parity):** Menggabungkan baris `DO`, `CHARGE`, `TS`, & `DRY` (Invoiced vs Unbilled Prorata), zona *Last Period / Monthly / Unearned Income*, *Due Date to Bill*, *T/S Aging*, dan Export Excel `.xlsx`.
- [x] **Format Global & Compact UI:** Format tanggal seragam `01 Jan 2027`, pemisah label `:` konsisten, padding compact pada form create/view, dan teks DO/TS diperbesar agar mudah diklik.

### Fase 3 — Keamanan RBAC, Own Leads & Approval Matrix
- [x] **Authentication & RBAC:** JWT login, Manajemen Users, SMTP Invite Email (`/accept-invite`), Reset Password, My Profile, dan Custom Role Permission Matrix.
- [x] **Sales PIC & See Own Leads (`VIEW_OWN`):** Relasi `sales_pic_id` otomatis dari user login + backfill, toggle **`Off | Own | All`** di Permission Matrix, enforcement di level API (`findAll` & `findOne`), kolom & filter Sales PIC di Quotation, SO, DO, & Timesheet.
- [x] **Customizable Approval Matrix (5 Modul):** Konfigurasi multi-step (by Role / by Specific User) & kontrol *Segregation of Duties* (`allowSelfApproval`) untuk Quotation, SO, DO, Timesheet, & Invoice; layout detail `2/3` form + `1/3` sticky vertical workflow panel.
- [x] **1-Hop Parallel Eager Loading Approval State:** Menyisipkan `approvalState` langsung pada DTO list/detail (menghilangkan waterfall 5–10 detik), `ApprovalStatusSubBadge`, dan `0ms` lock pada tombol `Deliver` DO saat menunggu approval.

### Fase 4 — Modular App Router, Opaque URL & Two-Layer Concurrency
- [x] **Migrasi Penuh ke Next.js 15 App Router (24 Routes):** Menghapus `RmsWorkspace.tsx` (zero dead code), memisahkan `ErpShell` + `React.memo` `EnterpriseSidebar` (`optimisticHref` 0ms), `RouteResourceGate`, `loading.tsx`, & `not-found.tsx`.
- [x] **Prefixed Base64Url Opaque URL Tokens:** `eq_`, `qt_`, `so_`, `ts_`, `inv_` di frontend + `ParseUUIDPipe({ version: '4' })` di seluruh controller backend.
- [x] **Ketahanan Koneksi & Retry Sync:** Global exception guard di NestJS + `runWithRetry()` 3x di workspace context dengan status live di `TopHeader` (*System Sync: Healthy / Syncing / Reconnecting*).
- [x] **Two-Layer Commitment Model & 2-Layer Concurrency Protection:**
  - Menghapus auto-create Draft DO saat Confirm SO; diganti antrean **"Confirmed SO Menunggu Dibuatkan DO"** untuk pembuatan DO manual oleh tim Asset/Ops.
  - PostgreSQL `btree_gist` Exclusion Constraint `excl_alloc_no_overlapping_hard_block` + `SELECT ... FOR UPDATE ORDER BY id ASC` + `SET LOCAL lock_timeout = '5s'`.
  - Partial Lock & Graceful Nullification (`Pending Unit Assignment`), Unit Swap + Auto-Release booking lama, serta atomic sequence `ops_do_no_seq`.

### Fase 5 — Global Multi-Language, Data Cleanup, SIA PDF Vault, Dashboard & Pagination
- [x] **Per-User Multi-Language Switcher (`ID` · `EN` · `日本語`):** Terisolasi per `user.id` di `localStorage` (`apexfleet_locale_${user.id}`), default `id`, tampil di `TopHeader` dan `LoginScreen`, strict-typed 16 modul, Print Out tetap terjaga.
- [x] **Real Notification Bell (`GET /api/dashboard/notifications`):** Real-time & RBAC-aware (*Pending Approval Matrix*, *Confirmed SO Menunggu DO*, *DO Pending Dispatch*, *SIA Expiring $\le 30$ hari / Expired* berbasis tanggal hari ini real-time); alert dummy `Under Repair` dihapus.
- [x] **Pembersihan Data Dummy Equipment Master:** Menghapus `Net Profit / ROI` (USD) dari Equipment Card, Table View, Manage Sidebar, & Detail Drawer; diganti **Active Project / Booking**, **Serial Number**, countdown SIA real-time, & **Actual Invoiced Revenue (IDR)**.
- [x] **Real Equipment Lifecycle (`GET /api/equipment/:id/lifecycle`):** 100% data aktual DB (Registrasi `created_at`, Booking, & Delivery/Return DO) dengan pagination default **5** (`5/10/20`).
- [x] **Real SIA PDF Document Vault (`mst_equipment_document`):** Upload PDF only (maks. 5 MB, validasi `%PDF-`, tersimpan di PostgreSQL `bytea`), sinkronisasi opsional metadata SIA unit + riwayat versi, Preview PDF inline, Download, & Hapus; baris dummy BAST & Insurance dihapus.
- [x] **Executive Dashboard Hybrid Real + IDR:** Menghapus seluruh simbol `$` USD → Rupiah (`Rp` / `Jt Rp`), split bottom row **`1/3` kiri Top 5 Alat Tagihan Terbesar (Actual Invoiced IDR)** + **`2/3` kanan Monthly Equipment Utilization (%) 12 Bulan** dengan Target Benchmark 75% & filter kategori.
- [x] **Global Client-Side Pagination (`PaginationBar`):** Default **`15`** (`15/30/50/100`) pada seluruh 13 modul list/tabel (Master Data, Commercial, Ops, Finance, Accounting GL/CoA/Periods, & Users RBAC) + default **`5`** pada Equipment Lifecycle (Booking Calendar `25/50/100` & Detail Revenue Report tampil penuh tetap dipertahankan).

---

## 3. Roadmap Pengembangan Fase Berikutnya (Backlog)

| Prioritas | Modul / Inisiatif | Deskripsi Singkat |
| :---: | :--- | :--- |
| **P1** | **Payment Receipt & PPh 23 Reconciliation** | Pencatatan pelunasan piutang (`Dr. 1101 Kas/Bank`, `Dr. 1105 PPh 23`, `Cr. 1102 Piutang`), upload Bukti Potong PPh 23, & update status Invoice (`PARTIALLY_PAID` / `PAID`). |
| **P1** | **Workshop & Maintenance Work Order** | Modul real perawatan PM/CM, pencatatan biaya sparepart & vendor workshop (IDR) untuk mengisi data aktual *Repair Cost* di Dashboard dan memunculkan kembali alert real `Under Repair`. |
| **P2** | **Real Monthly Utilization Engine** | Menghubungkan grafik *Monthly Equipment Utilization (%)* di Executive Dashboard langsung ke agregasi hari aktif DO/Timesheet per bulan (menggantikan baseline dummy). |
| **P2** | **Deferred Revenue (`2103`) Auto-Amortization** | Job bulanan otomatis untuk memposting jurnal pengakuan bulanan `Dr. 2103 Unearned Revenue / Cr. 4101 Revenue` sesuai jadwal `bil_invoice_revenue_schedule`. |
| **P3** | **Operator Payroll & Allowance** | Integrasi jam kerja & lembur Timesheet ke perhitungan upah/insentif operator & helper. |
| **P3** | **Automated Testing Suite (E2E + Unit)** | Menambahkan Jest unit test untuk formula PSAK 72 / Concurrency Lock dan Playwright E2E test untuk alur Order-to-Cash. |
