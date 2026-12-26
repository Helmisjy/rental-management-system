# SYSTEM.md — Engineering Single Source of Truth
# ApexFleet RMS (Centralized Heavy Equipment Rental Management System)

> Dokumen ini adalah panduan teknis utama (**Engineering & Architecture Single Source of Truth**) untuk pengembangan end-to-end **ApexFleet RMS**, mencakup seluruh siklus **Order-to-Cash (Rental)**, **Procure-to-Asset / Procure-to-Pay (Supply Chain)**, **Fleet Operations & Maintenance**, serta **100% Standalone Built-in Accounting & Financial Reporting**.

---

## 1. Visi & Ruang Lingkup Sistem

ApexFleet RMS dirancang sebagai platform ERP terfokus (*vertical ERP*) untuk perusahaan rental alat berat di Indonesia dengan 5 pilar utama:

1. **Master Data & Fleet 360°:** Pengelolaan kategori alat (dengan foto terpusat), master unit alat berat, customer/vendor (`mst_party` ber-NPWP), operator (`SIO`), dan *Reference Rate*.
2. **Commercial & Order-to-Cash:** `Quotation` → `Sales Order (SO)` (UoM: `Hours`, `Lumpsum`, `Monthly` + slide panel `Reference Rate`) → `Mobilization (Delivery/Return)` → `Timesheet Summary` (auto-generate dari SO, ke depan + form web harian) → `Billing (Immutable Invoice, CN/DN)` → `Payment`.
3. **Supply Chain & Asset Onboarding (Dual-Track):**
   - **CAPEX (Unit Alat Berat):** `Purchase Request (PR)` → `Purchase Order (PO)` → `Delivery In (GRN)` → **Auto-Register ke Equipment Master sebagai Fixed Asset + Jadwal Depresiasi**.
   - **OPEX (Sparepart & Jasa):** `PR` → `PO` → `Delivery In (GRN)` → Inventory / `Maintenance Work Order (WO)`.
4. **100% Standalone Built-in Accounting (PSAK & Pajak Indonesia):** Chart of Accounts (CoA), *Double-Entry Auto-Journal Engine*, PPN (configurable, default 11%), PPh Pasal 23 (2% sewa alat), Depresiasi Garis Lurus (*Straight-Line*) bulanan otomatis (PSAK 16), Accounting Period Lock, dan Laporan Keuangan (Laba Rugi konsolidasi & per unit, Neraca, Arus Kas, Buku Besar, Neraca Saldo, AR/AP Aging).
5. **Governance & Compliance:** RBAC berbasis peran, *Tiered Approval*, *Segregation of Duties (SoD)*, *K3 Hard-Gate* (`SIA/SILO/KIR/SIO`), dan *Immutable Audit Log*.

---

## 2. Tech Stack Final (Production-Ready)

| Layer | Teknologi | Peran Utama |
| :--- | :--- | :--- |
| **Monorepo** | **pnpm Workspaces + Turborepo** | Sinkronisasi kode & *shared types* antara Frontend dan Backend |
| **Frontend** | **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS** | Enterprise Light UI (`slate-900`), Executive Dashboard, Equipment 360°, Commercial, Ops, Procurement, & Finance |
| **Backend API** | **NestJS 10 (Node.js 22 + TypeScript)** | *Modular Monolith* (*Thin Controller, Rich Service*), DTO Validation (`class-validator`), Static Uploads, OpenAPI/Swagger |
| **Database** | **PostgreSQL 16 (Supabase / Self-Hosted) + `btree_gist`** | Presisi finansial `DECIMAL(16,2)`, *Exclusion Constraint* anti-double-booking, transaksi ACID untuk Auto-Journal |
| **ORM** | **Prisma ORM** (+ Raw SQL Migrations) | *Type-safe* query & migrasi; *constraint* spesifik PostgreSQL (`EXCLUDE USING gist`) via raw SQL |
| **Background Jobs** | **PostgreSQL Cron / BullMQ (Opsional saat scale)** | Job bulanan depresiasi aset, pengingat kadaluarsa SIA/SILO/SIO, dan *materialized view refresh* |
| **Auth & Security** | **JWT (Access + Refresh Token) + Argon2id + RBAC/SoD Guard** | Autentikasi *stateless*, proteksi *Segregation of Duties*, dan *audit trail* |

---

## 3. Struktur Folder Monorepo

```text
apexfleet-rms/
├── apps/
│   ├── web/                                # Next.js App Router — Frontend
│   │   └── src/
│   │       ├── app/                        # Routing halaman & layout
│   │       ├── components/
│   │       │   ├── layout/                 # EnterpriseSidebar, TopHeader
│   │       │   ├── ui/                     # ActionMenuDropdown, Toast, Thumbnail, Modal
│   │       │   ├── dashboard/              # Executive BI Dashboard
│   │       │   ├── equipment/              # Equipment Master 360°, Drawer, Full-Page Manage
│   │       │   ├── categories/             # Equipment Categories CRUD + Photo Upload
│   │       │   ├── commercial/             # Quotation, Sales Order + Reference Rate Panel
│   │       │   ├── operations/             # Mobilization (Delivery/Return), Timesheet Summary
│   │       │   ├── procurement/            # PR, PO, Delivery In (GRN) -> Asset/Inventory
│   │       │   ├── maintenance/            # Work Order & Repair Budget
│   │       │   └── finance/                # Billing/Invoice, CoA, Journal, Financial Reports
│   │       └── lib/                        # Typed API clients & formatters (IDR/Date)
│   │
│   └── api/                                # NestJS — Modular Monolith Backend
│       ├── prisma/
│       │   ├── schema.prisma               # Definisi model relasional 3NF
│       │   ├── migrations/                 # Migrasi Prisma + Raw SQL (btree_gist)
│       │   └── seed.ts                     # Seed CoA standar, kategori, dan sample fleet
│       ├── uploads/                        # Penyimpanan file lokal (foto kategori, dokumen)
│       └── src/
│           ├── common/                     # Guards (JWT, RBAC, SoD), Audit Interceptor, Filters
│           ├── prisma/                     # Global PrismaService
│           └── modules/
│               ├── auth/                   # Login, JWT, User, Role & Permission
│               ├── master-data/            # Equipment, Category, Party (NPWP), Operator, Reference Rate
│               ├── commercial/             # Quotation, Sales Order, Tiered Approval
│               ├── fleet-ops/              # Allocation Lock, Mobilization (Delivery/Return), Timesheet
│               ├── procurement/            # PR, PO, GRN (Delivery In) -> Asset Onboarding & Inventory
│               ├── maintenance/            # Repair Work Order & Sparepart Consumption
│               ├── billing/                # Invoice Engine, Credit/Debit Note, Payment Receipt
│               ├── accounting/             # CoA, Auto-Journal Engine, Depreciation, Period Lock, Reports
│               └── bi-analytics/           # Executive KPI, Unit ROI, Fleet Utilization
│
├── packages/
│   └── shared-types/                       # Shared DTO, Enum, & pure business calculation helpers
├── docs/
│   ├── SYSTEM.md                           # Dokumen ini (Single Source of Truth)
│   ├── spec.md                             # PRD & Functional/Non-Functional Specification
│   ├── system_design.md                    # ERD, State Machine, Panduan Jurnal Akuntansi, API Spec
│   ├── system_architecture.md              # Arsitektur C4, Concurrency, Security, Deployment
│   └── Task.md                             # Backlog & Sprint Roadmap Eksekusi
└── docker-compose.yml                      # Template lokal PostgreSQL 16 + Redis
```

---

## 4. Aturan Emas Arsitektur (*Non-Negotiable Rules*)

1. **Segregation of Duties (SoD) di Backend:**
   - Setiap endpoint *approval* (Quotation, SO, PR, PO, Invoice, Journal Manual) wajib memeriksa `approver_user_id !== creator_user_id` di level `SodGuard` (tolak `403 Forbidden` jika sama).
2. **Dual-Layer Fleet Control (Anti *Double-Booking*):**
   - `mst_equipment` menyimpan status fisik saat ini (`AVAILABLE`, `ON_RENTAL`, `UNDER_REPAIR`, `RESERVED`) dengan *optimistic locking* (`version`).
   - `ops_equipment_allocation` menggunakan PostgreSQL `EXCLUDE USING gist` pada rentang tanggal aktif sehingga mustahil satu unit dialokasikan ke dua kontrak di tanggal yang bentrok.
3. **K3 Hard-Gate (SIA/SILO & SIO):**
   - Mobilisasi (`Delivery Out`) wajib memblokir otomatis jika sertifikat **SIA/SILO** unit atau **SIO** operator (untuk *Wet Rental*) berstatus *expired*.
4. **Immutable Financial Ledger (Akuntansi Proper):**
   - `bil_invoice` yang sudah `APPROVED` dan `acc_journal_entry` yang sudah `POSTED` **harus immutable** (dilarang `UPDATE`/`DELETE`).
   - Koreksi tagihan wajib memakai `CREDIT_NOTE` / `DEBIT_NOTE`; koreksi jurnal wajib memakai **Jurnal Pembalik (*Reversing Entry*)** pada periode akuntansi yang berstatus `OPEN`.
   - Total **Debit wajib sama dengan total Kredit** (`SUM(debit) === SUM(credit)`) di setiap transaksi jurnal, divalidasi di Service sebelum commit transaksi database.
5. **Base Currency & Presisi Finansial:**
   - Base currency utama adalah **IDR (Rupiah)** dengan tipe database `DECIMAL(16, 2)`. Dilarang memakai `FLOAT` atau `DOUBLE` untuk nilai uang.
6. **Soft Delete untuk Master Data:**
   - Penghapusan master data (`equipment`, `category`, `party`, `coa`) menggunakan `deleted_at` agar jejak historis transaksi & audit tetap utuh.

---

## 5. Standar Clean Code & Maintainability

1. **Strict TypeScript (`"strict": true`, tanpa `any`):** Seluruh kontrak DTO dan enum diletakkan di `packages/shared-types`.
2. **Thin Controller, Rich Service:** Controller hanya menangani routing, validasi DTO, dan delegasi; seluruh aturan bisnis, kalkulasi pajak, dan transaksi Prisma berada di Service.
3. **Satu Fungsi = Satu Tanggung Jawab:** Pisahkan mapper, validator, calculator, dan journal builder ke helper/service tersendiri.
4. **Self-Documenting Naming:** Gunakan nama domain bisnis yang jelas (mis. `generateTimesheetFromSalesOrder()`, `postSalesInvoiceJournal()`).
5. **Komentar Hanya untuk *"WHY"*:** Jelaskan alasan bisnis atau aturan PSAK/pajak, bukan mengulang sintaks kode.
6. **Transaksi Atomik (`prisma.$transaction`):** Setiap aksi lintas-tabel (mis. *Approve Invoice → Buat AR → Posting Jurnal Otomatis*, atau *GRN CAPEX → Buat Asset di Equipment Master → Posting Jurnal Perolehan Aset*) wajib berjalan dalam satu transaksi database.
7. **Automated Testing untuk Logika Kritis:** Kalkulasi *minimum charge* billing, keseimbangan Debit/Kredit jurnal, *SoD Guard*, dan *anti-overlap* alokasi wajib memiliki unit/integration test.

---

## 6. Peta Dokumen Terkait

| Dokumen | Fokus Utama | Kapan Dibaca |
| :--- | :--- | :--- |
| [spec.md](./spec.md) | Kebutuhan bisnis (PRD), fitur per modul, aturan validasi, dan *acceptance criteria* | Sebelum merancang UI/API suatu fitur |
| [system_design.md](./system_design.md) | ERD database, *State Machine*, **Panduan Akuntansi & Mapping Jurnal**, kontrak API, alur UI | Saat mendesain tabel, service, dan endpoint |
| [system_architecture.md](./system_architecture.md) | Diagram arsitektur, pola *concurrency*, keamanan RBAC/SoD, deployment & backup | Saat setup infrastruktur, security, dan scaling |
| [accounting-calculation-guide.md](./accounting-calculation-guide.md) | Panduan perhitungan akuntansi PSAK 72, CoA, pajak PPN/PPh 23, & 6 skenario kasus nyata | Referensi tim Finance, Billing, Marketing, & auditor |
| [Task.md](./Task.md) | Daftar sprint, checklist implementasi dari kondisi sekarang hingga *go-live* | Sebagai panduan eksekusi harian developer |
