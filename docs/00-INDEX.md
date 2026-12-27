# Indeks Dokumentasi — ApexFleet RMS

> **Versi Dokumen:** 2.0 (Baseline Produksi — Desember 2026)  
> **Lokasi Single Source of Truth:** Folder `docs/`  
> **Status Sistem:** 16 Modul Aktif · 24 Next.js App Router Routes · 18 NestJS Controllers · 29 Prisma Models · Zero Dead Code

Dokumen ini menjadi peta utama (*navigation hub*) seluruh spesifikasi produk, arsitektur, desain rekayasa, akuntansi PSAK 72, referensi API/DB, panduan maintenance developer, cheat-sheet CLI, dan log pengembangan **ApexFleet RMS**.

---

## Peta Dokumen Lengkap

| No | File | Fokus Utama | Target Pembaca |
| :-: | :--- | :--- | :--- |
| **01** | [`01-PRD.md`](./01-PRD.md) | Kebutuhan bisnis, alur end-to-end WET vs DRY, 16 modul aktif, RBAC, Approval Matrix, Print Out, & I18n | Owner, PM, Business Analyst, QA |
| **02** | [`02-SYSTEM-ARCHITECTURE.md`](./02-SYSTEM-ARCHITECTURE.md) | Arsitektur Monorepo, Next.js 15 App Router, NestJS Modular Monolith, Security Layer, & State/Cache Isolation | Software Architect, Tech Lead, Full-Stack Dev |
| **03** | [`03-SYSTEM-DESIGN.md`](./03-SYSTEM-DESIGN.md) | ERD Database, Two-Layer Commitment & 2-Layer Concurrency Protection, 1-Hop Eager Approval, Opaque URL Codec, SIA PDF Vault, I18n, & Pagination | Senior Backend & Frontend Engineer |
| **04** | [`04-ACCOUNTING-CALCULATION-GUIDE.md`](./04-ACCOUNTING-CALCULATION-GUIDE.md) | Rumus WET/DRY/Mob-Demob, PPN 11%, PPh 23 2%, Cut-Off `1106`, Unearned `2103`, Period Lock, Detail Revenue Report, & 6 skenario kasus | Finance, Accounting, Billing Admin, Auditor |
| **05** | [`05-TECHNICAL-API-AND-DB-SPEC.md`](./05-TECHNICAL-API-AND-DB-SPEC.md) | Katalog lengkap REST API Endpoints (`/api/*`), 24 App Router Routes, 29 Prisma Tables, RBAC Permission Keys, & Env Vars | Backend Dev, Frontend Dev, QA Automation |
| **06** | [`06-DEVELOPER-MAINTENANCE-GUIDE.md`](./06-DEVELOPER-MAINTENANCE-GUIDE.md) | Setup lokal, aturan coding, panduan menambah modul & DDL Supabase PgBouncer, menambah bahasa, LAN sharing, & Deployment Single-VM (PM2/Postgres) | Developer Baru, Maintainer, DevOps |
| **07** | [`07-CLI-DEBUGGING-AND-OPTIMIZATION.md`](./07-CLI-DEBUGGING-AND-OPTIMIZATION.md) | Command CLI lengkap (Windows PowerShell 5.1 & Linux), Playbook Tracing Bug (root cause + solusi), & Checklist Optimasi Query/Bundle | Developer, SRE, Support Engineer |
| **08** | [`08-COMPLETED-TASKS-AND-CHANGELOG.md`](./08-COMPLETED-TASKS-AND-CHANGELOG.md) | Daftar seluruh task & sprint yang telah selesai dan terverifikasi, serta roadmap modul fase berikutnya | Owner, PM, Tech Lead |
| **09** | [`deployment.md`](./deployment.md) | Panduan step-by-step deployment VPS 1 VM (2 Core · 4 GB RAM): Swap, PostgreSQL 16, PM2, Nginx + SSL, Create Admin, Clean Reset, & Backup | DevOps, SysAdmin, Developer |

---

## Jalur Baca Cepat Berdasarkan Peran

- **Developer Baru (Hari Pertama):**  
  `README.md` → `02-SYSTEM-ARCHITECTURE.md` → `06-DEVELOPER-MAINTENANCE-GUIDE.md` → `07-CLI-DEBUGGING-AND-OPTIMIZATION.md`
- **Backend Engineer (Menambah Endpoint / Query / DB Migration):**  
  `03-SYSTEM-DESIGN.md` → `05-TECHNICAL-API-AND-DB-SPEC.md` → `06-DEVELOPER-MAINTENANCE-GUIDE.md`
- **Frontend Engineer (Menambah Halaman / Komponen / Bahasa):**  
  `02-SYSTEM-ARCHITECTURE.md` → `05-TECHNICAL-API-AND-DB-SPEC.md` → `06-DEVELOPER-MAINTENANCE-GUIDE.md`
- **Tim Finance / Accounting / Auditor:**  
  `01-PRD.md` → `04-ACCOUNTING-CALCULATION-GUIDE.md`
- **DevOps / Infrastruktur (Server LAN / Single-VM / Backup):**  
  `06-DEVELOPER-MAINTENANCE-GUIDE.md` → `07-CLI-DEBUGGING-AND-OPTIMIZATION.md`

---

## Prinsip Inti Sistem (Invariant yang Wajib Dijaga)

1. **Two-Layer Commitment Model:** Konfirmasi **Sales Order (`CONFIRMED`)** mengunci alokasi komersial (*Hard Booking*), tetapi **TIDAK pernah otomatis membuat Delivery Order**. Tim Asset/Ops selalu membuat **Delivery Order secara manual** dari antrean *Confirmed SO Menunggu DO* untuk menetapkan *Delivery Date* aktual dan *Unit Final* (mendukung *Unit Swap* dengan *Auto-Release* booking lama).
2. **Database-Backed Anti-Double-Booking:** Proteksi bentrok jadwal unit menggunakan 2 lapis (*Row Lock `FOR UPDATE ORDER BY id ASC`* + PostgreSQL `btree_gist` *Exclusion Constraint*).
3. **WET vs DRY Discipline:** Kontrak **`WET`** (dengan operator) wajib melalui **Timesheet** sebelum Invoice; kontrak **`DRY`** (tanpa operator) **melewati Timesheet** dan ditagih langsung di **Sales Invoices** dengan prorata kalender akurat + proteksi anti-double-billing.
4. **Zero N+1 & 1-Hop Approval Loading:** Seluruh list/detail dokumen komersial & operasional memuat `approvalState` secara paralel dalam 1 request API (0ms waterfall di UI).
5. **Immutable URL & Strict Validation:** Seluruh detail URL menggunakan *Prefixed Base64Url Opaque Token* (`eq_`, `qt_`, `so_`, `ts_`, `inv_`) di frontend dan `ParseUUIDPipe({ version: '4' })` di backend.
6. **Per-User Isolated Preferences:** Pilihan bahasa (`id`, `en`, `ja`) disimpan per `user.id` di browser (`apexfleet_locale_${user.id}`), tidak pernah mengubah bahasa user lain.
