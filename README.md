# ApexFleet RMS — Heavy Equipment Rental ERP

**ApexFleet RMS** adalah sistem **Enterprise Resource Planning (ERP)** khusus bisnis penyewaan alat berat (*Heavy Equipment Rental*) yang dibangun sebagai monorepo full-stack modern dengan standar akuntansi **PSAK 72**, kontrol keamanan **RBAC + Own Leads + Approval Matrix**, arsitektur **Two-Layer Commitment & Dispatch**, serta dukungan multi-bahasa (**Bahasa Indonesia, English, 日本語**) terisolasi per pengguna.

---

## Ringkasan Tech Stack

| Layer | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Monorepo** | `pnpm` Workspaces + **Turborepo** | `apps/web`, `apps/api`, `packages/shared-types` |
| **Frontend** | **Next.js 15** (App Router) · React 19 · Tailwind CSS · Chart.js · Lucide | 24 Modular Routes, Opaque Base64Url URL Tokens, Per-User I18n, Global Pagination |
| **Backend** | **NestJS 10** (Modular Monolith) · Express · `class-validator` · ExcelJS · Nodemailer | 18 Controllers, Global JWT + RBAC Guard, 1-Hop Eager Approval State |
| **Database** | **PostgreSQL 15+** (Supabase Cloud PgBouncer / Local VM) · **Prisma ORM 6** | 29 Model, `btree_gist` Exclusion Constraint, `FOR UPDATE` Row Locks, `bytea` PDF Vault |
| **Shared Contract** | `@apexfleet/shared-types` (TypeScript Strict) | DTO, Enum, RBAC Permission Keys, & Formula Utilities bersama API & Web |

---

## Quick Start (Pengembangan Lokal)

> **Prasyarat:** Node.js `>= 20`, `pnpm@10`, dan koneksi PostgreSQL (`DATABASE_URL` di `apps/api/.env`).

```powershell
# 1. Install seluruh dependensi monorepo
pnpm install

# 2. Generate Prisma Client & build shared-types
pnpm db:generate; pnpm --filter @apexfleet/shared-types build

# 3. Jalankan Frontend (http://localhost:3000) & Backend API (http://localhost:3001/api)
pnpm dev
```

Untuk verifikasi penuh sebelum commit/deploy:

```powershell
pnpm typecheck; if ($LASTEXITCODE -eq 0) { pnpm build }
```

---

## Pusat Dokumentasi (`docs/`)

Seluruh dokumentasi sistem, PRD, arsitektur, desain database, panduan accounting PSAK 72, katalog API, panduan handover developer, CLI, dan bug tracing dikelompokkan dalam **1 folder [`docs/`](./docs/00-INDEX.md)**:

| # | Dokumen | Ringkasan |
| :---: | :--- | :--- |
| **00** | [**`docs/00-INDEX.md`**](./docs/00-INDEX.md) | Peta navigasi & panduan baca berdasarkan peran (Owner, Dev, Finance, DevOps) |
| **01** | [**`docs/01-PRD.md`**](./docs/01-PRD.md) | Product Requirements Document lengkap 16 modul operasional ERP |
| **02** | [**`docs/02-SYSTEM-ARCHITECTURE.md`**](./docs/02-SYSTEM-ARCHITECTURE.md) | Arsitektur sistem, diagram Mermaid, keamanan, routing, & caching |
| **03** | [**`docs/03-SYSTEM-DESIGN.md`**](./docs/03-SYSTEM-DESIGN.md) | ERD Database, Two-Layer Concurrency Protection, Eager Approval, Opaque URL, & SIA PDF Vault |
| **04** | [**`docs/04-ACCOUNTING-CALCULATION-GUIDE.md`**](./docs/04-ACCOUNTING-CALCULATION-GUIDE.md) | Panduan lengkap akuntansi PSAK 72, CoA, PPN/PPh 23, Period Lock, & 6 skenario kasus nyata |
| **05** | [**`docs/05-TECHNICAL-API-AND-DB-SPEC.md`**](./docs/05-TECHNICAL-API-AND-DB-SPEC.md) | Katalog lengkap seluruh REST API Endpoints, 24 Frontend Routes, Prisma Models, & RBAC Keys |
| **06** | [**`docs/06-DEVELOPER-MAINTENANCE-GUIDE.md`**](./docs/06-DEVELOPER-MAINTENANCE-GUIDE.md) | Panduan onboarding, maintenance, menambah modul/DDL PgBouncer, & Deployment Single-VM/LAN |
| **07** | [**`docs/07-CLI-DEBUGGING-AND-OPTIMIZATION.md`**](./docs/07-CLI-DEBUGGING-AND-OPTIMIZATION.md) | Cheat-sheet CLI (PowerShell & Linux), Playbook Tracing Bug, & Optimasi Performa |
| **08** | [**`docs/08-COMPLETED-TASKS-AND-CHANGELOG.md`**](./docs/08-COMPLETED-TASKS-AND-CHANGELOG.md) | Daftar lengkap seluruh task/sprint yang telah selesai & roadmap modul mendatang |
| **09** | [**`docs/deployment.md`**](./docs/deployment.md) | Panduan step-by-step deployment VPS (1 VM · 2 Core · 4 GB RAM) dari GitHub hingga SSL + Backup |
