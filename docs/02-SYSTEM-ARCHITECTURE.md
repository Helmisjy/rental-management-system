# 02 — System Architecture · ApexFleet RMS

> **Pola Arsitektur:** TypeScript Full-Stack Monorepo (`pnpm` + Turborepo) · Modular App Router Frontend + Modular Monolith API Backend  
> **Database:** PostgreSQL 15+ (Supabase Cloud PgBouncer Transaction Mode / Single-VM Local PostgreSQL)

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Browser Client (Next.js 15 App Router · Port 3000)"]
        AUTH_UI["AuthProvider + I18nProvider\n(JWT + Per-User Locale localStorage)"]
        SHELL["ErpShell (Isolated)\nEnterpriseSidebar (React.memo) + TopHeader"]
        CTX["ErpWorkspaceContext\n(In-Memory Resource Cache + Retry Sync)"]
        PAGES["24 Modular Routes under app/(erp)/\nOpaque URL Tokens (eq_, qt_, so_, ts_, inv_)"]
        AUTH_UI --> SHELL
        AUTH_UI --> CTX
        SHELL --> PAGES
        CTX --> PAGES
    end

    subgraph Shared["packages/shared-types"]
        TYPES["Strict DTOs · Enums · RBAC Keys\nSIA & Financial Utilities"]
    end

    subgraph API["NestJS 10 Modular Monolith (Port 3001 · Prefix /api)"]
        GUARDS["Global JwtAuthGuard + PermissionsGuard\nValidationPipe (whitelist + forbidNonWhitelisted)"]
        MOD_AUTH["Auth / Users / Roles Module"]
        MOD_APPR["@Global() ApprovalModule\n(1-Hop Eager State Resolver)"]
        MOD_MST["Master Data Modules\n(Equipment + PDF Vault, Category, Party, Rate, UoM, Product)"]
        MOD_COM["Commercial Modules\n(Quotation, Sales Order)"]
        MOD_OPS["Fleet Ops Modules\n(Allocation, Delivery Order, Timesheet)"]
        MOD_FIN["Billing & Accounting Modules\n(Invoice PSAK 72, GL, Period Lock, Detail Revenue)"]
        MOD_BI["BI Analytics Module\n(Dashboard Summary & Real Notifications)"]
        GUARDS --> MOD_AUTH & MOD_APPR & MOD_MST & MOD_COM & MOD_OPS & MOD_FIN & MOD_BI
    end

    subgraph Data["PostgreSQL Database + External Services"]
        PG[("PostgreSQL 15+\n29 Prisma Models\nbtree_gist Exclusion + Sequences + bytea PDF")]
        SMTP["SMTP Mail Server\n(Nodemailer User Invites)"]
        DISK["Static Uploads\n(/uploads/categories)"]
    end

    Client <-->|"HTTPS/HTTP JSON + Multipart\nBearer JWT"| GUARDS
    TYPES -.-> Client
    TYPES -.-> API
    API <-->|"Prisma Client 6"| PG
    MOD_AUTH --> SMTP
    MOD_MST --> DISK
```

---

## 2. Struktur Monorepo & Batas Modul

```text
Rental Alat Berat - Nodejs/
├── apps/
│   ├── api/                           # NestJS 10 Backend API (Port 3001)
│   │   ├── prisma/
│   │   │   ├── schema.prisma          # 29 model database (mst_, com_, ops_, bil_, acc_, sys_)
│   │   │   ├── seed.ts                # Seeder data awal + CoA + Super Admin
│   │   │   ├── setup-rbac.ts          # DDL idempotent RBAC
│   │   │   ├── setup-approval.ts      # DDL idempotent Approval Matrix
│   │   │   ├── setup-sales-pic.ts     # DDL idempotent Sales PIC + backfill
│   │   │   ├── setup-booking-concurrency.ts  # btree_gist + Exclusion Constraint + ops_do_no_seq
│   │   │   └── setup-equipment-documents.ts  # DDL tabel mst_equipment_document (bytea)
│   │   └── src/
│   │       ├── main.ts                # Bootstrap Express, CORS, ValidationPipe, /uploads, 0.0.0.0
│   │       ├── app.module.ts          # Root module registrasi seluruh domain + global guards
│   │       ├── common/                # Spreadsheet import utility (ExcelJS)
│   │       ├── prisma/                # Global PrismaService (lifecycle & reconnect resilience)
│   │       └── modules/
│   │           ├── auth/              # JWT, Login, Invite SMTP, Users, Roles, RBAC Guards
│   │           ├── approval/          # @Global() ApprovalMatrix engine + eager batch resolver
│   │           ├── bi-analytics/      # Dashboard Summary (Hybrid Real+IDR) & Notifications
│   │           ├── master-data/       # equipment, equipment-category, party, product, reference-rate, uom
│   │           ├── commercial/        # quotation, sales-order
│   │           ├── fleet-ops/         # allocation, delivery-order, timesheet
│   │           ├── billing/           # invoice (WET/DRY/Mob-Demob/Charges + PSAK 72 schedules)
│   │           └── accounting/        # accounting (CoA, Period Lock, GL) + detail-revenue (Excel)
│   └── web/                           # Next.js 15 App Router Frontend (Port 3000)
│       ├── next.config.ts             # transpilePackages + optimizePackageImports: ['lucide-react']
│       └── src/
│           ├── app/
│           │   ├── layout.tsx         # AuthProvider → I18nProvider
│           │   ├── page.tsx           # LoginScreen atau redirect ke first allowed route
│           │   ├── accept-invite/     # Aktivasi akun undangan email (public)
│           │   └── (erp)/             # Route Group terproteksi AuthGate + ErpShell (24 routes)
│           ├── components/            # UI modular per domain (layout, auth, dashboard, equipment, ...)
│           └── lib/
│               ├── api/               # auth-fetch.ts + typed domain API clients
│               ├── auth/              # auth-context.tsx (JWT session, can(), isOwnOnly())
│               ├── i18n/              # translations.ts (ID/EN/JA strict) + i18n-context.tsx
│               ├── routing/           # url-id.ts (Base64Url Opaque Codec) + routes.ts
│               ├── constants/         # formatters.ts (01 Jan 2027, IDR) + equipment-ui.ts
│               └── workspace/         # erp-workspace-context.tsx (resource cache + CRUD handlers)
├── packages/
│   └── shared-types/                  # Single source of truth DTOs, Enums, RBAC & SIA utils
└── docs/                              # Single source of truth dokumentasi (00–08)
```

---

## 3. Arsitektur Frontend (Next.js 15 App Router)

### 3.1 Isolasi Rendering (`ErpShell` vs `ErpWorkspaceContext`)
Untuk mencegah *sidebar lag* atau re-render massal saat halaman berpindah atau data sedang disinkronisasi:
- **`EnterpriseSidebar`** dibungkus `React.memo`, menggunakan `<Link>` native Next.js dengan state `optimisticHref` agar perpindahan highlight menu terasa instan (`0ms`).
- **`ErpShell`** memisahkan `ShellTopHeader` dan `ShellGlobalModals` sehingga perubahan cache data halaman tidak memaksa re-render sidebar.
- **`RouteResourceGate`** memverifikasi izin RBAC per rute (`requiredModules`), melakukan *lazy resource warmup* secara paralel hanya untuk resource yang dibutuhkan halaman tersebut, dan menampilkan *Sync Skeleton* yang jelas agar user tidak mengira data hilang saat koneksi sedang sinkronisasi ulang.

### 3.2 Keamanan URL (Opaque Token Routing)
Tidak ada UUID mentah atau integer auto-increment (`?id=1`) yang terekspos langsung di URL browser:
- URL detail memakai format **`<prefix>_<22-char-base64url>`** melalui [url-id.ts](../apps/web/src/lib/routing/url-id.ts):
  - Equipment: `/master/equipment/eq_<token>`
  - Quotation: `/quotations/qt_<token>`
  - Sales Order: `/sales-orders/so_<token>`
  - Timesheet: `/timesheets/ts_<token>`
  - Invoice: `/invoices/inv_<token>`
- Token yang rusak atau prefix yang tidak cocok langsung ditolak di client oleh `InvalidEntityLinkCard` tanpa mengirim request sampah ke API, dan API tetap memvalidasi seluruh `:id` menggunakan `ParseUUIDPipe({ version: '4' })`.

### 3.3 Ketahanan Koneksi & Retry Sync Engine
Karena koneksi database cloud (Supabase EU-West-1) dapat mengalami *idle TCP reset* saat laptop sleep atau jaringan fluktuatif:
- **Backend (`main.ts`):** Mendaftarkan handler `unhandledRejection` & `uncaughtException` agar proses API tidak crash saat koneksi transient terputus, dan `PrismaService` otomatis menyambungkan ulang.
- **Frontend (`erp-workspace-context.tsx`):** `runWithRetry()` melakukan percobaan ulang otomatis (hingga 3 kali dengan backoff) sambil menampilkan status live di `TopHeader` (*System Sync: Healthy* / *Syncing data...* / *Reconnecting Attempt X/3*).

---

## 4. Arsitektur Keamanan & Kontrol Akses

1. **Global Authentication (`JwtAuthGuard`):** Seluruh endpoint `/api/*` terkunci secara default (fail-closed). Hanya rute dengan dekorator eksplisit `@Public()` (`login`, `invite/verify`, `invite/accept`) yang dapat diakses tanpa Bearer JWT.
2. **Granular RBAC (`PermissionsGuard`):** Memeriksa pasangan `module:action` (`VIEW`, `VIEW_OWN`, `CREATE`, `EDIT`, `DELETE`, `APPROVE`). Role `SUPER_ADMIN` memiliki akses penuh.
3. **See Own Leads (`VIEW_OWN` Data Scoping):** Pada 4 modul komersial/operasional (`quotations`, `sales_orders`, `delivery_orders`, `timesheets`), jika role hanya memiliki `VIEW_OWN` (tanpa `VIEW`), backend **memaksa filter `salesPicId = currentUser.id`** langsung di query Prisma (baik pada `findAll` maupun `findOne` — mencegah IDOR).
4. **Input Hardening:** Global NestJS `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` membuang dan menolak field tak dikenal.
5. **Upload Validation:** Import spreadsheet dibatasi 5 MB; upload dokumen SIA divalidasi ketat dengan 3 lapis (`mimetype === 'application/pdf'`, ekstensi `.pdf`, dan *magic bytes* `%PDF-`, maks. 5 MB).
