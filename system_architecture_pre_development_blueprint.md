# SYSTEM.md — Pre-Development Blueprint
# Centralized Heavy Equipment Rental Management System (RMS)

> Dokumen ini adalah panduan teknis utama (**Engineering & Architecture Single Source of Truth**) sebelum tim memulai *coding*. Seluruh developer wajib mengikuti konvensi arsitektur, database, keamanan, dan *workflow* di bawah ini.

---

## 1. Tech Stack Final (Production-Ready)

| Layer | Teknologi | Tujuan Utama |
| :--- | :--- | :--- |
| **Frontend** | **Next.js (App Router) + TypeScript + Tailwind CSS** | UI *Enterprise Light Mode*, tabel *server-side pagination*, Equipment Master 360° Drawer, & Dashboard BI |
| **Backend API** | **NestJS (Node.js + TypeScript)** | *Modular Monolith* terstruktur rapi (Module, Service, Controller, Guard) dengan **OpenAPI/Swagger** |
| **Database** | **PostgreSQL 16 (3NF + `btree_gist`)** | Presisi finansial (`NUMERIC`), *Exclusion Constraint* anti-overlap booking, & *Materialized Views* BI |
| **ORM & Migrasi** | **Prisma ORM** (+ Raw SQL Migrations) | *Type-safe* CRUD & query harian; fitur spesifik PostgreSQL (`EXCLUDE USING gist`, *check constraint*) via SQL migration |
| **Queue & Cache** | **Redis + BullMQ** | Pemrosesan asinkron `sys_integration_outbox` (Accurate Online), *retry/circuit breaker*, & cron alert **SIA/SILO/SIO** |
| **Validasi** | **Zod / class-validator** | Validasi ketat *payload* DTO di boundary API (termasuk integrasi **DTS Timesheet**) |
| **Auth & Security** | **JWT + Refresh Token + Redis Session** | *Stateless horizontal scaling*, hashing Argon2id, *Secret Manager* untuk API key Accurate/DTS |

---

## 2. Arsitektur & Struktur Folder (*Monorepo*)

Direkomendasikan menggunakan **Turborepo / pnpm workspaces** agar *shared types* (DTO/Enum) antara Frontend dan Backend selalu sinkron.

```text
apexfleet-rms/
├── apps/
│   ├── web/                          # Next.js (App Router) — Frontend
│   │   ├── src/app/
│   │   │   ├── (dashboard)/          # Executive BI Command Center
│   │   │   ├── equipment/            # Equipment Master 360° + SIA Management
│   │   │   ├── commercial/           # Quotation & Sales Order
│   │   │   ├── operations/           # Allocation, Mob/Demob, Compliance Gate
│   │   │   ├── billing/              # Timesheet, Deterministic Billing, Period Lock
│   │   │   └── maintenance/          # PO -> Delivery -> Unified Work Order
│   │   └── src/components/           # UI Kit (Soft Light Slate Design System)
│   │
│   └── api/                          # NestJS — Modular Monolith Backend
│       ├── prisma/
│       │   ├── schema.prisma         # Definisi model utama
│       │   └── migrations/           # Termasuk raw SQL untuk btree_gist & constraints
│       └── src/
│           ├── common/               # Guards (RBAC, SoD), Interceptors, Audit Logger
│           └── modules/
│               ├── auth/             # Login, JWT, Role & Permission
│               ├── master-data/      # Party (NPWP), Equipment 360°, Operator, Rate Card
│               ├── commercial/       # Quotation, Sales Order, Tiered Approval
│               ├── fleet-ops/        # Atomic State Machine, Allocation Range Lock, Mob/Demob
│               ├── billing/          # DTS Ingestion, Calculation Engine, CN/DN, Period Lock
│               ├── maintenance/      # PO, Delivery In, Unified Repair WO
│               ├── integration/      # Accurate Online 2-Way Outbox, Deduplication, Sync Monitor
│               └── bi-analytics/     # Materialized Views, ROI Signals, AR Aging
│
├── packages/
│   └── shared-types/                 # Enum status, contract_thread_id, & DTO bersama
├── docker-compose.yml                # PostgreSQL 16 + Redis lokal untuk dev
├── .env.example                      # Template environment variables (0 secret asli)
└── SYSTEM.md
```

---

## 3. Aturan Emas Arsitektur (*Non-Negotiable Rules*)

1. **Backend-Enforced Segregation of Duties (SoD):**
   * Setiap endpoint *approval* wajib memiliki `SodGuard` yang menolak permintaan (`403 Forbidden`) jika `approver_user_id === creator_user_id`.
   * Dilarang meng-hardcode user ID atau email approver. Routing wajib berbasis **Role + Department + Tier Nilai**.
2. **Dual-Layer Fleet Control (Anti *Split-Brain* & *Double-Booking*):**
   * `mst_equipment` menyimpan *current physical state* (`AVAILABLE`, `ON_RENTAL`, `UNDER_REPAIR`, dll.) dengan *optimistic locking* (`version`).
   * `ops_equipment_allocation` wajib menggunakan PostgreSQL `EXCLUDE USING gist` pada `(equipment_id, tstzrange(reserved_from, reserved_to, '[)'))` untuk reservasi `HARD_ALLOCATION` yang `ACTIVE`.
3. **Immutable Billing & Re-Billing Ledger:**
   * Dokumen `bil_invoice` yang sudah `APPROVED`/`SYNCED` **harus immutable** (tidak boleh di-`UPDATE` atau di-`DELETE`).
   * Seluruh koreksi pasca-tagih (*late timesheet*, *meter swap*, *dispute*) wajib diterbitkan sebagai `CREDIT_NOTE` atau `DEBIT_NOTE` pada periode akuntansi yang sedang `OPEN`.
4. **Controlled 2-Way Integration (*Outbox Pattern*):**
   * Semua *write* ke **Accurate Online** wajib melalui tabel `sys_integration_outbox` dengan `idempotency_key` unik dan `payload_hash` (SHA-256) untuk mencegah *double-posting* dan *infinite loop*.
   * Host shard Accurate wajib diambil dinamis via `open-db.do` (tidak di-hardcode).
5. **Kepatuhan K3 (*Hard-Gate*):**
   * Alokasi dan Mobilisasi wajib memblokir otomatis jika sertifikat **SIA / SILO / KIR** alat atau **SIO** operator (skema `WET`) berstatus *expired*.

---

## 4. Standar Environment & Database Lokal (`Sprint 0`)

File `.env.example` minimal harus mencakup:

```env
# App
NODE_ENV=development
API_PORT=3001
WEB_URL=http://localhost:3000

# Database & Cache
DATABASE_URL=postgresql://rms_user:rms_pass@localhost:5432/rms_db?schema=public
REDIS_URL=redis://localhost:6379

# Auth
JWT_ACCESS_SECRET=change_me_min_32_chars
JWT_REFRESH_SECRET=change_me_min_32_chars

# External Integrations (Stored in Secret Manager on Production)
ACCURATE_CLIENT_ID=
ACCURATE_CLIENT_SECRET=
ACCURATE_SIGNATURE_SECRET=
DTS_WEBHOOK_HMAC_SECRET=
```

---

## 5. Checklist Langkah Awal Sebelum *Coding* Fitur (`Sprint 0`)

- [ ] **Setup Repo & CI:** Inisialisasi monorepo (`apps/web`, `apps/api`, `packages/shared-types`) dengan ESLint, Prettier, dan Git branch protection (`main` & `develop`).
- [ ] **Bootstrap Docker Lokal:** Jalankan PostgreSQL 16 (pastikan ekstensi `btree_gist` aktif) dan Redis.
- [ ] **Base Schema & Seed Data:** Buat migrasi awal tabel `mst_equipment`, `mst_party` (NPWP), `mst_operator`, `ops_equipment_allocation`, dan `sys_audit_log` beserta *seed data* 6 unit sesuai mockup.
- [ ] **Fondasi Auth & RBAC/SoD:** Implementasi login JWT, role matrix 8 persona, `SodGuard`, dan middleware *immutable audit log*.
- [ ] **Kontrak Integrasi Eksternal:** Finalisasi dokumentasi payload **DTS Timesheet** (HMAC + retry) dan uji sandbox **Accurate Online** (`open-db.do`, `customer/save.do`, `sales-invoice/save.do`).
- [ ] **UI Design System:** Pindahkan komponen **Soft Light Mode** (`rms_equipment_master_360.html`) ke komponen React/Next.js reusable (*Enterprise Sidebar, Equipment Card, SIA Widget, & 360° Detail Drawer*).

---

## 6. Definition of Done (DoD) per Modul

Sebuah fitur dinyatakan **selesai** hanya jika:
1. API sudah tervalidasi DTO + terdokumentasi otomatis di **Swagger/OpenAPI**.
2. Aksi sensitif tercatat di `sys_audit_log` (`before_json`, `after_json`, `actor_id`).
3. *Unit test* lulus **100%** untuk logika kalkulasi *billing* dan transisi status alat.
4. UI menangani state *loading*, *empty*, dan *error* dengan bahasa yang ramah bagi pengguna non-teknis.

---

## 7. Standar Clean Code & Maintainability (Syarat Wajib Ganti Developer)

Agar kode tetap rapi dan mudah dipahami siapa pun (*zero tribal knowledge*), seluruh tim **wajib** memenuhi 7 syarat berikut:

1. **Strict TypeScript (`"strict": true`):**
   * Dilarang menggunakan tipe `any` kecuali ada alasan teknis yang diberi komentar jelas.
   * Seluruh `enum`, status aset, dan kontrak API ditaruh di `packages/shared-types` agar Frontend & Backend selalu sinkron.
2. **Satu Format Otomatis (ESLint + Prettier + Husky):**
   * *Code style* (spasi, *import order*, *naming*) dikunci oleh **ESLint & Prettier** dan dicek otomatis saat `git commit` (*Husky pre-commit*). Jangan pernah berdebat soal gaya penulisan saat *code review*.
3. **Pemisahan Tanggung Jawab (*Thin Controller, Rich Service*):**
   * **Controller:** Hanya menerima request, validasi DTO, dan memanggil Service.
   * **Service:** Tempat seluruh aturan bisnis (misalnya *billing calculation*, *SIA expiry check*).
   * **Function Kecil & Fokus:** Idealnya **1 fungsi = 1 tugas** (hindari fungsi raksasa ratusan baris yang sulit di-debug).
4. **Penamaan yang Jelas (*Self-Documenting Code*):**
   * Gunakan nama variabel/fungsi yang menjelaskan *maksud bisnis*, bukan singkatan misterius.
   * ✅ `calculateEffectiveMinChargeHours()`
   * ❌ `calcHrs()` atau `procData()`
5. **Komentar Hanya untuk *"WHY"*, Bukan *"WHAT"*:**
   * Jangan menulis komentar yang mengulang kode. Tulis komentar untuk menjelaskan **alasan bisnis** atau *edge case* (misal: *"Tarif MONTHLY tidak boleh dikalikan jam harian sesuai PRD FR-BIL-02"*).
6. **Jejak Keputusan Teknis (ADR & Commit Jelas):**
   * Gunakan format **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `docs:`).
   * Setiap perubahan arsitektur besar wajib dicatat dalam dokumen singkat di folder `docs/adr/` agar engineer baru paham sejarah keputusannya.
7. **Automated Testing sebagai "Pengaman Refactor":**
   * Logika kritis (perhitungan *billing*, *SoD Guard*, *overlap booking*) wajib punya *unit/integration test*. Developer baru jadi berani memperbaiki kode tanpa takut merusak fitur lama.