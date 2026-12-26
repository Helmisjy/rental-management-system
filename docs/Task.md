# Task.md — End-to-End Implementation Roadmap & Backlog
# ApexFleet RMS (From Current Live Foundation to Full Enterprise ERP)

> Dokumen ini adalah peta jalan eksekusi bertahap (*Sprint Backlog*) untuk membangun **ApexFleet RMS** secara end-to-end. Status **Phase 0 & Phase 1** mencerminkan fondasi yang **sudah selesai dan berjalan** di repository saat ini.

---

## Phase 0 & Phase 1 — Foundation, Equipment Master 360°, & Categories *(SELESAI)*

- [x] Setup monorepo `pnpm` + Turborepo (`apps/web`, `apps/api`, `packages/shared-types`).
- [x] Koneksi PostgreSQL Cloud (Supabase) + Prisma ORM + Strict TypeScript.
- [x] **Equipment Categories CRUD:** `mst_equipment_category`, upload foto lokal (`JPG/PNG/WebP`) & URL, proteksi hapus jika dipakai unit aktif, search bar, dan auto-sync foto ke Equipment Master.
- [x] **Equipment Master 360° CRUD:** `mst_equipment` dengan soft delete (`deleted_at`), optimistic locking (`version`), seed 6 unit alat berat, Renew SIA (+1 Yr), Slide-Over Detail Drawer (smooth slide), dan **Full-Page 2-Kolom Manage View** (termasuk static Equipment Lifecycle & Document Vault).
- [x] **Executive Dashboard & Shell UI:** Fixed full-height Sidebar & Navbar (panel toggle, live Notification Bell, borderless Profile), modul title di tiap halaman, dan Action Menu titik 3 (`⋮`).

---

## Phase 2 — Security Foundation (Auth, RBAC, SoD) & Master Data Lanjutan

**Target:** Mengaktifkan autentikasi enterprise, kontrol peran, serta melengkapi seluruh master data pendukung sebelum transaksi dimulai.

- [ ] **Auth & RBAC:**
  - [ ] Model `sys_user`, `sys_role`, `sys_approval_rule` + seed akun default tiap persona.
  - [ ] Implementasi `POST /api/auth/login`, `refresh`, `me` (JWT + Argon2id) & halaman Login di `apps/web`.
  - [ ] Implementasi `JwtAuthGuard`, `RolesGuard`, `SodGuard` (`approver !== creator`), dan interceptor `sys_audit_log`.
- [ ] **Master Data Pendukung:**
  - [x] **Equipment Capacity:** Field `capacity` pada `mst_equipment` (mis. `20t`, `50t`, `80t`, `24m³`).
  - [x] **Party Master (`mst_party`):** CRUD Customer & Vendor + **Customer Credit Tier/Hold** (Hybrid Scoring) & **Vendor Specialization Tags**.
  - [ ] **Operator Master (`mst_operator`):** CRUD Operator + validasi tanggal berlaku **SIO**.
  - [x] **Reference Rate Master (`mst_reference_rate`):** CRUD standar tarif per kategori (`Hours`, `Monthly` mis. `200 hrs/month`, `Lumpsum`, *overtime*, *standby*, *mob/demob*).
  - [x] **Unit of Measure Master (`mst_uom`):** Master UoM dinamis seperti Odoo (`HR`, `SHIFT-8H`, `MO-200H`, `MO-175H`, `MO-FIXED`, `LS`) dengan `billingBasis`, `hoursMultiplier`, `requiresTimesheet`, dan `defaultChargeRule`.
  - [x] **Master Product / Service Catalog (`mst_product`):** Master produk/layanan dengan mapping Income Account CoA (`4101`/`4102`/`4104`/`4105`) + flag `isPpnApplicable` & `isPph23Object`.
- [ ] **Migrasi Mata Uang ke IDR:** Update formatter UI & seed data ke format Rupiah (`Rp`) sesuai kesepakatan base currency.

---

## Phase 3 — Commercial Module (`Quotation` & `Sales Order` + `Reference Rate` Panel)

**Target:** Menjalankan alur penawaran hingga kontrak sewa resmi dengan panel acuan tarif.

- [ ] **CRM Pipeline & Demand Forecasting (`crm_lead`):**
  - [ ] Input Lead dari `WEBSITE_INQUIRY` & `FIELD_VISIT`, stage pipeline, `win_probability`, target kategori & kapasitas → Dashboard **Weighted Demand Forecast vs Available Fleet**.
- [x] **Quotation (`com_quotation`, `com_quotation_item`, `com_quotation_charge`):**
  - [x] Enterprise 5-Tab Document Sheet (Header 2-kolom + **Customer Credit Warning**, Smart Stat Buttons, Slide Panel `Reference Rate`, `Equipment and Period`, `Order Lines` [Equipment `WET` wajib timesheet vs `DRY` lumpsum + **Additional Charges** Manpower/Mess/Steel Plate], `Responsibility`, `Condition`, `Other Information`, kalkulasi DPP & PPN 11% IDR, dan Print Preview).
  - [x] Workflow Approval (`DRAFT` → `PENDING_APPROVAL` → `APPROVED` / `REJECTED`).
  - [x] Tombol **Create Sales Order** dari Quotation `APPROVED` (mempertahankan nomor dokumen yang sama untuk kemudahan invoicing).
- [x] **Sales Order (`com_sales_order`, `com_sales_order_item`, `com_sales_order_charge`):**
  - [x] 5-Tab Document Sheet identik Quotation (termasuk Customer PO No, Order Date, Smart Stat Buttons, Slide Panel `Reference Rate`, Check & Pick Unit).
  - [x] Tab `Other Information` Enterprise Formula: **Working Hours** (`Morning`/`Afternoon`/`Evening`/`Min Working Hours`/`Start–End Time`), **UoM & Multiplier** (`mst_uom` + `Charge Rule`), dan **4 Split Hourly Rates** (`Equipment Rate`, `Equipment OT Rate`, `Operator Rate`, `Operator OT Rate` dengan auto-derive & `DRY` auto-zero Operator Rate).
  - [x] Alur `DRAFT` → **`Confirm SO`** (validasi Customer `CREDIT_HOLD` + upgrade atomik `SOFT_BOOKING` → `HARD_BOOKING` terkunci di Booking Calendar).

---

## Phase 4 — Fleet Operations (`Allocation`, `Mobilization`, & Live Lifecycle)

**Target:** Mengunci ketersediaan alat anti *double-booking* dan menghidupkan alur pengiriman/pengembalian unit.

- [x] **2-Tier Fleet Booking & Availability (`ops_equipment_allocation`):**
  - [x] `SOFT_BOOKING` (Quotation, auto-release maks. 7 hari / Expiry Date) → `HARD_BOOKING` (terkunci absolut di SO) + `MAINTENANCE_BLOCK`.
  - [x] Inline **"Check & Pick Unit"** di Tab `Equipment and Period` Quotation (status 🟢/🟡/🔴/⚫ + Proactive SIA Expiry Warning jika SIA habis di tengah periode proyek).
  - [x] Halaman **Booking Calendar** (timeline per kode unit) + tab **`Booking & Allocation Schedule`** & tombol **Release / Maintenance Override** di Manage Equipment 360°.
- [ ] **PostgreSQL `btree_gist` Migration:** Aktifkan ekstensi `btree_gist` & *exclusion constraint* pada `ops_equipment_allocation`.
- [x] **Mobilization — Delivery Order (`ops_delivery_order`):**
  - [x] Implementasi **K3 Hard-Gate** (blokir `Mark Delivered` jika SIA unit *expired*).
  - [x] Transaksi atomik `Delivery Out` (HM Awal, BAST Out, ubah status unit → `ON_RENTAL`) & `Return In` (HM Akhir, BAST In, kondisi unit → `AVAILABLE`/`UNDER_REPAIR`, lepas lock alokasi).
  - [x] **Charge Option Mob/Demob (PSAK 72):** Kontrol terpisah `Charge Mobilization (50%)` saat `DELIVERED` & `Charge Demobilization (50%)` saat `RETURNED` (validasi `Mob% + Demob% ≤ 100%`) per `Sequence` alat di SO + live counter `Delivery` di SO Sheet.
- [ ] **Hubungkan Equipment Lifecycle & Document Vault:** Ganti data static di halaman **Manage Equipment 360°** menjadi data live dari database (`eqp_lifecycle_log` & `eqp_document_vault` + upload PDF).

---

## Phase 5 — Timesheet Summary & Billing Engine (`Invoice`, `CN/DN`, `Payment`)

**Target:** Mengubah kontrak SO & operasional lapangan menjadi tagihan sah yang *immutable* beserta pencatatan pelunasan + PPh 23.

- [x] **Timesheet Summary (`ops_timesheet_header`, `ops_timesheet_daily_line` — `TS00001`):**
  - [x] Generate Timesheet dari **Delivery Order (`DELIVERED`/`RETURNED`) + Sales Order (`SO`)** dengan anti-overlap tanggal per DO, auto-fill Working Hours, UoM Multiplier, Charge Rule, & 4 Split Rates.
  - [x] **Fase 1 (MVP Go-Live):** Grid harian auto-generate (`Morning`/`Afternoon`/`Evening`/`Overtime`), auto-deteksi hari **Minggu = Overtime**, spillover otomatis di atas `Min Working Hours`, kalkulasi live `Amount Normal` + `Amount Overtime` (Formula 1 Min-Charge & Actual Hours) + CoA 4101/4104 split, `Auto-Fill Mon–Sat`, `Extend Date`, dan Approval `DRAFT → SUBMITTED → APPROVED`.
  - [ ] **Fase 2 (Enhancement):** Penambahan `Day Type` per baris (`WORKING`/`HOLIDAY`/`STANDBY`/`BREAKDOWN_INTERNAL`) dengan potongan otomatis jam breakdown alat internal terhadap target Minimum Hours.
- [x] **Billing & Invoice (`bil_invoice`, `bil_invoice_line`, `bil_invoice_revenue_schedule`):**
  - [x] Generate Sales Invoice dari Approved Timesheet (`TS`), Delivery Order Mob/Demob (`DO` 50%/50%), dan DRY/Additional Charges.
  - [x] **Hybrid Cross-Period Revenue Recognition (PSAK 72):** Pecah otomatis pengakuan pendapatan lintas bulan (aktual jam harian untuk WET `ACTUAL_HOURS`, prorata hari kalender untuk DRY & Min-Charge top-up) + proteksi `Period Lock` (`1106 Unbilled Revenue` & `2103 Unearned Revenue`).
  - [x] Lock *immutable* saat Invoice `APPROVED` + Auto-Journal Double-Entry (`Debit === Kredit`) bertag `equipment_id` + Print Preview A4.
  - [ ] Fitur **Credit Note** & **Debit Note** untuk koreksi pasca-tagih.
- [ ] **Payment Receipt (`bil_payment`, `bil_payment_allocation`):**
  - [ ] Pencatatan pelunasan penuh/parsial + input potongan **PPh Pasal 23 (2%)** & nomor Bukti Potong.

---

## Phase 6 — Supply Chain & Asset Onboarding (`PR` → `PO` → `Delivery In` → `Asset` / `WO`)

**Target:** Menjalankan pengadaan alat berat baru (CAPEX) hingga otomatis menjadi aset di Equipment Master, serta pengadaan sparepart (OPEX) ke Maintenance WO.

- [ ] **Purchase Request (`prc_purchase_request`):** Form Dual-Track (`CAPEX_EQUIPMENT` & `OPEX_SPAREPART`) + Approval SoD.
- [ ] **Purchase Order (`prc_purchase_order`) + Smart Vendor Recommendation:** Convert PR → PO ke Vendor dengan panel **Recommended Vendors** (berdasarkan `vendorSpecializations`, histori harga, ketepatan GRN, & kualitas), kalkulasi PPN Masukan, Tiered Approval.
- [ ] **Delivery In / GRN (`prc_goods_receipt`):**
  - [ ] **CAPEX Onboarding Atomik:** Post GRN → isi Kode Unit, SN, Model, Yard, Umur Ekonomis (96 bln), Nilai Residu (10%) → otomatis membuat unit di `mst_equipment` + milestone `Commissioning` + jadwal depresiasi.
  - [ ] **OPEX Receiving:** Post GRN → tambah stok sparepart (`inv_sparepart`) atau langsung bebankan ke `mnt_work_order`.
- [ ] **Maintenance Work Order (`mnt_work_order`):** CRUD WO, konsumsi sparepart, update `repairSpend` & status unit `UNDER_REPAIR` ↔ `AVAILABLE`.
- [ ] **Vendor Bill & AP Payment:** *3-Way Matching* (PO + GRN + Bill) dan pencatatan pembayaran hutang vendor.

---

## Phase 7 — Standalone Built-in Accounting & Financial Reports

**Target:** Menyediakan pembukuan *double-entry* otomatis dan laporan keuangan lengkap tanpa ketergantungan software akuntansi eksternal.

- [x] **CoA & Accounting Period (`acc_coa`, `acc_period`):** Seed CoA standar rental alat berat Indonesia (termasuk `1106 Unbilled Revenue` & `2103 Unearned Revenue`) + UI kelola CoA & *Period Lock* (`OPEN`/`CLOSED`).
- [x] **Auto-Journal Engine (`JournalEngineService`):**
  - [x] Transaksi atomik jurnal otomatis untuk **Sales Invoice Approved** (termasuk cut-off lintas bulan `1106`/`2103` & tag `equipment_id`).
  - [ ] Integrasi lanjutan untuk GRN CAPEX/OPEX, Pemakaian Sparepart WO, Credit/Debit Note, Customer Payment + PPh 23, dan Vendor Payment.
  - [ ] Form **Manual Journal** & fitur **Reversing Entry** (validasi ketat `Debit === Kredit` & SoD).
- [ ] **Automated Monthly Depreciation (`acc_depreciation_schedule`):**
  - [ ] Aksi bulanan **Run Depreciation** (Straight-Line PSAK 16) + auto-journal `Dr. 5102 / Cr. 1202` bertag `equipment_id`.
- [ ] **Financial Reports UI & Export (Excel/CSV/PDF):**
  - [x] **Detail Revenue Report (`FR-ACC-06` — Odoo Parity):** Pop-up modal filter periode (`1 FY Apr–Mar`, Bulanan, Quarter, Custom), prorata kalender bulanan dinamis (`Last Period`, bulan berjalan, `Unearned Income`), `Unbilled Receivable` & `T/S Aging` per baris, preview tabel web interaktif, dan Export `.xlsx` (`exceljs`) 3-tier merged headers.
  - [ ] **Accounting Governance Roadmap (`FR-ACC-07` — POV Akuntan):**
    - [ ] Toggle basis pengakuan (`Calendar Prorata` vs `GL Schedule PSAK 72`) + **GL Reconciliation Check** terhadap buku besar `4101–4105`.
    - [ ] Opsi **Include Prior-Period Unbilled Carry-Over** agar total `Unbilled Receivable` klop 100% dengan akun Neraca `1106 Unbilled Revenue`.
    - [ ] **Month-End Accrual & Auto-Reversal Journal** (`Dr 1106 / Cr 4101–4104`) saat tutup buku bulanan (`Period Lock`).
    - [ ] Field `ownershipType` (`OWNED` | `SUB_RENT`) di `mst_equipment` + sub-rent vendor cost untuk menghidupkan kolom `Double Rental` & Gross Margin.
    - [ ] **Period-End Frozen Snapshot** saat `AccPeriod` diubah ke `CLOSED` untuk audit trail historis.
  - [ ] Jurnal Umum & Buku Besar (*General Ledger*)
  - [ ] Neraca Saldo (*Trial Balance*)
  - [ ] Laporan Laba Rugi (*Profit & Loss* — Konsolidasi & **per Unit Alat Berat**)
  - [ ] Neraca (*Balance Sheet*)
  - [ ] Laporan Arus Kas (*Cash Flow*)
  - [ ] AR Aging & AP Aging
- [ ] **Upgrade Executive Dashboard:** Ganti angka trend static dengan data agregasi live dari General Ledger & Billing.

---

## Phase 8 — Hardening, Daily Web Timesheet & Production Release

**Target:** Kesiapan operasional penuh, kualitas kode teruji, dan kemudahan pemeliharaan jangka panjang.

- [x] **DRY Fixed Rental Direct Billing (`FR-BIL-05`):** Penarikan tagihan kontrak `DRY` langsung dari SO + DO `DELIVERED`/`RETURNED` (DO DRY disembunyikan & diblokir keras di Timesheet), dengan kalkulasi otomatis siklus penuh / prorata kalender, *anti-double-billing*, *Advance Billing* (`2103`) & *Arrears* (`1106`), serta integrasi penuh ke **Detail Revenue Report** (Invoiced + Unbilled).
- [x] **Commercial Invoice Print Out A4 (`FR-BIL-06`):** Pop-up Print Preview A4 (`InvoicePrintPreviewModal`) via `#document-print-portal`, watermark `DRAFT`/`PAID`, Terbilang Bahasa Indonesia, kop surat & rekening bank terpusat (`company-profile.ts`), opsi cepat penandatangan & info PPh 23.
- [x] **Master Data Import (`FR-MST-06`):** Import `.xlsx`/`.csv` untuk Equipment Master & Customers/Vendors beserta template download & validasi per baris.
- [x] **RBAC, User Management, Email Invite (SMTP), & Access Control Matrix (`FR-AUTH-01` – `FR-AUTH-04`):**
  - [x] Tabel Prisma `sys_role`, `sys_role_permission`, `sys_user` + Seed 5 Role Preset & default Super Admin (`admin@apexfleet.co.id`).
  - [x] Auth API (`login`, `me`, `change-password`, `invite/verify`, `invite/accept`), strict SMTP `MailService` (`nodemailer`), CRUD Users & Roles Matrix, Anti-Lockout Guard, Global `JwtAuthGuard` + `PermissionsGuard` di seluruh controller, & actor audit trail (`createdBy`/`approvedBy`/`confirmedBy`/`closedBy`).
  - [x] Frontend `AuthProvider`, `LoginScreen`, halaman `/accept-invite`, `MyProfileModal`, layar **Users & Access Control** (Tab Users & Tab Roles Matrix), serta enforcement otomatis Sidebar & tombol aksi.
- [x] **Customizable Multi-Level Approval Matrix (`FR-AUTH-05` — 5 Modul):**
  - [x] 4 tabel Prisma additive (`sys_approval_config`, `sys_approval_config_step`, `sys_approval_request`, `sys_approval_request_step`) + template awal 5 modul (`isActive: false` default).
  - [x] Backend `ApprovalModule` (config CRUD, snapshot submit, multi-step approve/reject wajib alasan, toggle SoD `allowSelfApproval`, eksekusi aksi final otomatis, `pending-mine` alert, & hard-guard di DO/QT/SO/TS/INV).
  - [x] Frontend Tab ke-3 **Approval Matrix** di `Users & Access Control`, panel `ApprovalWorkflowPanel` di 5 halaman dokumen, dan notifikasi **"Menunggu Persetujuan Anda"** pada ikon **Bell** di `TopHeader`.
- [x] **Panduan Perhitungan Akuntansi & User Case Scenarios:** Diterbitkan di `docs/accounting-calculation-guide.md`.
- [ ] **Daily Web Timesheet Form & Enhancements:**
  - [ ] Aktifkan input log harian (`ops_timesheet_daily_line`) yang teragregasi otomatis ke `ops_timesheet_header`.
  - [ ] **Split Equipment vs Operator Hours (`FR-TS-04`):** Tambahkan kolom `operatorStatus` (`PRESENT` | `ABSENT_CLIENT_OP` | `CUSTOM`) + `opNormalHours`/`opOvertimeHours` per baris tanggal agar kasus operator sakit/diganti operator client tidak men-charge `4104`, termasuk pemotongan proporsional `MIN_CHARGE_GUARANTEE` untuk operator & update Print Preview.
- [ ] **Automated Tests:** Unit & integration test untuk Billing Calculator, `JournalEngineService` (Debit === Kredit), `SodGuard`, `btree_gist` anti-overlap, dan CAPEX GRN → Asset Onboarding.
- [ ] **Swagger / OpenAPI Docs:** Aktifkan `/api/docs` untuk seluruh modul API.
- [ ] **Production Readiness & Database Scaling (300–1.000+ Equipment):**
  - [ ] Tambahkan composite index PostgreSQL non-destruktif pada `ops_equipment_allocation(status, reserved_from, reserved_to)` & `ops_delivery_order(equipment_id, status, start_date, end_date)` untuk mempercepat query windowed Booking Calendar di skala ratusan unit.
  - [ ] Setup CI/CD, migrasi upload ke S3/Supabase Storage, backup harian PostgreSQL, dan *monitoring*.

---

## Definition of Done (DoD) per Fitur
1. Lulus `pnpm typecheck` dan `pnpm build` (Strict TypeScript, zero `any`).
2. DTO tervalidasi ketat di backend; aksi sensitif tercatat di `sys_audit_log`.
3. Transaksi lintas-tabel (terutama yang melibatkan status aset atau jurnal akuntansi) dibungkus `prisma.$transaction`.
4. UI menangani *loading*, *empty*, dan *error state* dengan pesan yang ramah bagi pengguna non-teknis.
