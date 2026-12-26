# ApexFleet RMS — Heavy Equipment Rental Management System

Monorepo **Next.js (App Router) + NestJS + Prisma + PostgreSQL** sesuai blueprint [system_architecture_pre_development_blueprint.md](./system_architecture_pre_development_blueprint.md).

## Struktur Monorepo

```text
├── apps/
│   ├── api/                 # NestJS Modular Monolith + Prisma ORM
│   └── web/                 # Next.js App Router + Tailwind CSS (Enterprise Light UI)
├── packages/
│   └── shared-types/        # Shared TypeScript types & pure domain calculations
├── docker-compose.yml       # Template PostgreSQL 16 + Redis lokal
└── .env.example
```

## Cara Menjalankan (Cloud PostgreSQL: Neon / Supabase)

1. **Salin file environment untuk API:**
   ```powershell
   Copy-Item apps/api/.env.example apps/api/.env
   ```
   Lalu isi `DATABASE_URL` di `apps/api/.env` dengan connection string PostgreSQL dari Neon atau Supabase.

2. **Push schema & jalankan seed 6 unit alat berat:**
   ```powershell
   pnpm db:push
   pnpm db:seed
   ```

3. **Jalankan Frontend & Backend secara bersamaan:**
   ```powershell
   pnpm dev
   ```
   - Frontend UI: `http://localhost:3000`
   - Backend API: `http://localhost:3001/api`

## Endpoint API Fase Awal

- `GET /api/equipment` — List & filter Master Equipment (hanya unit aktif / non-soft-deleted)
- `GET /api/equipment/:id` — Detail 360° unit (termasuk riwayat proyek & repair)
- `POST /api/equipment` — Tambah unit baru
- `PATCH /api/equipment/:id` — Edit unit (dengan validasi DTO & optimistic locking `version`)
- `PATCH /api/equipment/:id/renew-sia` — Perpanjang sertifikat SIA +1 tahun
- `DELETE /api/equipment/:id` — Soft delete unit (`deleted_at`)
- `GET /api/dashboard/summary` — Ringkasan armada live untuk Executive Dashboard
