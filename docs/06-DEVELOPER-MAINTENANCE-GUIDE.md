# 06 — Panduan Developer, Maintenance & Deployment · ApexFleet RMS

> Panduan *handover* praktis untuk developer berikutnya agar dapat menjalankan, memelihara, menambah fitur/modul baru, mengelola migrasi database, serta men-deploy **ApexFleet RMS** secara aman tanpa merusak arsitektur yang sudah berjalan.

---

## 1. Onboarding Developer Baru (Setup Lokal dari Nol)

### Prasyarat Lingkungan
- **Node.js:** `v20.x` atau `v22.x` LTS
- **Package Manager:** `pnpm@10` (`corepack enable; corepack prepare pnpm@10.0.0 --activate`)
- **Database:** PostgreSQL 15+ (bisa langsung connect ke Supabase Cloud atau PostgreSQL lokal di PC/VM)
- **OS Shell Catatan (Windows):** Gunakan Windows PowerShell 5.1 dengan pemisah `;` dan pengecekan `if ($LASTEXITCODE -eq 0) { ... }` (jangan pakai `&&` di PowerShell 5.1).

### Langkah Setup
```powershell
# 1. Install seluruh dependensi monorepo
pnpm install

# 2. Buat file .env di apps/api/.env (salin dari apps/api/.env.example)
Copy-Item apps\api\.env.example apps\api\.env
# -> Edit DATABASE_URL, WEB_URL, dan JWT_SECRET

# 3. Pastikan seluruh DDL idempotent terpasang (aman dijalankan berulang)
pnpm --filter @apexfleet/api exec tsx prisma/setup-rbac.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-approval.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-sales-pic.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-booking-concurrency.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-equipment-documents.ts

# 4. Generate Prisma Client & build shared-types
pnpm db:generate
pnpm --filter @apexfleet/shared-types build

# 5. (Opsional, khusus DB kosong baru) Jalankan seed awal
pnpm db:seed

# 6. Jalankan seluruh workspace (Web :3000 + API :3001)
pnpm dev
```

---

## 2. Aturan Coding & Arsitektur yang Wajib Dipatuhi

1. **Strict TypeScript (`zero any`):** `packages/shared-types`, `apps/api`, dan `apps/web` menggunakan `strict: true`. Setiap perubahan DTO wajib diperbarui di `packages/shared-types` terlebih dahulu lalu jalankan `pnpm --filter @apexfleet/shared-types build`.
2. **Jangan Campur `ErpShell` dengan State Data Halaman:**
   - Sidebar (`EnterpriseSidebar.tsx`) di-memoisasi agar perpindahan menu `0ms`. Jangan membaca array data berat (`fleet`, `quotations`, dll.) di level `EnterpriseSidebar`.
3. **Wajib Hindari N+1 Query di Backend:**
   - Saat melampirkan agregasi (seperti total invoice per unit, active booking, atau `approvalState`), gunakan `Promise.all` + `groupBy` / `findMany({ where: { id: { in: ids } } })` + `Map<string, ...>`, **JANGAN pernah** `await prisma...` di dalam loop `for`!
4. **Wajib Pasang Security Guards & Pipes:**
   - Setiap endpoint baru wajib mendekorasi `@RequirePermission('<module>', '<ACTION>')` (kecuali endpoint personal seperti `/me` atau `/notifications` yang memfilter berbasis `@CurrentUser()`).
   - Setiap parameter `:id` wajib memakai `new ParseUUIDPipe({ version: '4' })`.
   - Pada modul ber-scope *Own Leads* (`quotations`, `sales_orders`, `delivery_orders`, `timesheets`), selalu panggil `isUserOwnScoped(actor, '<module>')` pada `findAll` **dan** `findOne`.
5. **Format Global Konsisten:**
   - Tanggal UI: selalu pakai `formatDisplayDate()` dari `@/lib/constants/formatters` → menghasilkan **`01 Jan 2027`**.
   - Mata uang: selalu pakai `formatIdr()` → menghasilkan **`Rp 150.000.000`** (tidak boleh ada `$` USD).
   - Label dan isi: gunakan pemisah `:` (`Equipment : A`) secara konsisten.
   - Pagination list/tabel baru: bungkus data dengan `usePagination(filtered, 15, resetKey)` dan `<PaginationBar />`.

---

## 3. Panduan Step-by-Step: Menambah Kolom / Tabel Baru (Supabase PgBouncer Safe)

> **Peringatan Penting:** Supabase Pooler port **`6543`** berjalan pada **PgBouncer Transaction Mode**, sehingga `prisma db push` atau `prisma migrate dev` sering gagal/hang karena *advisory lock* tidak didukung di transaction pooler.

**Pola Migrasi Resmi di Proyek Ini (Additive Idempotent DDL Script):**
1. Tambahkan kolom/model baru di `apps/api/prisma/schema.prisma`.
2. Buat skrip idempotent baru di `apps/api/prisma/setup-<fitur>.ts` menggunakan `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`.
3. Jalankan skrip via `tsx`:
   ```powershell
   pnpm --filter @apexfleet/api exec tsx prisma/setup-<fitur>.ts
   ```
4. **Hentikan `pnpm dev` sejenak** (mencegah Windows `EPERM` lock pada `query_engine-windows.dll.node`), lalu jalankan:
   ```powershell
   pnpm db:generate
   ```
5. Jalankan `pnpm typecheck` dan `pnpm dev` kembali.

---

## 4. Panduan Step-by-Step: Menambah Modul ERP Baru (Mis. Workshop / Maintenance)

1. **Shared Contract (`packages/shared-types`):**
   - Tambahkan nama modul pada `RBAC_MODULES` & `RBAC_MODULE_CATALOG` di `src/auth.types.ts`.
   - Buat file DTO `src/<modul>.types.ts` dan export di `src/index.ts`.
   - Jalankan `pnpm --filter @apexfleet/shared-types build`.
2. **Backend (`apps/api/src/modules/<domain>/<modul>/`):**
   - Buat `<modul>.module.ts`, `<modul>.controller.ts`, `<modul>.service.ts`, `<modul>.mapper.ts`, dan folder `dto/`.
   - Daftarkan modul di `apps/api/src/app.module.ts`.
   - Tambahkan permission preset untuk `SUPER_ADMIN` di `apps/api/src/modules/auth/rbac-presets.ts`.
3. **Frontend (`apps/web/src/`):**
   - Tambahkan route di `lib/routing/routes.ts` (jika punya halaman detail, tambahkan prefix baru di `lib/routing/url-id.ts`).
   - Buat API client di `lib/api/<modul>.api.ts` menggunakan `requestJson`.
   - Tambahkan key cache di `lib/workspace/erp-workspace-context.tsx` (`ResourceKey` + `RESOURCE_REQUIRED_MODULE`).
   - Tambahkan item navigasi di `components/layout/EnterpriseSidebar.tsx` + key terjemahan ID/EN/JA di `lib/i18n/translations.ts`.
   - Buat halaman App Router di `app/(erp)/<route>/page.tsx` dibungkus `<RouteResourceGate>`.
4. **Verifikasi Wajib:**
   ```powershell
   pnpm typecheck; if ($LASTEXITCODE -eq 0) { pnpm build }
   ```

---

## 5. Panduan Menambah Terjemahan I18n (`ID` / `EN` / `日本語`)

1. Buka [`apps/web/src/lib/i18n/translations.ts`](../apps/web/src/lib/i18n/translations.ts).
2. Tambahkan key baru di `ID_TRANSLATIONS` (mis. `'workshop.title': 'Manajemen Workshop'`).
3. **Wajib** tambahkan key yang sama persis di `EN_TRANSLATIONS` dan `JA_TRANSLATIONS` (TypeScript otomatis menandai error jika salah satu bahasa terlewat!).
4. Gunakan di komponen client:
   ```tsx
   const { t, tStatus } = useI18n();
   <h1>{t('workshop.title')}</h1>
   ```

---

## 6. Deployment & Server Operations

### 6.1 Share Proyek di Jaringan Kantor (LAN — setara `php artisan serve --host=0.0.0.0`)
Backend NestJS sudah listen di `0.0.0.0:3001` secara default. Untuk mengakses dari laptop/HP lain dalam 1 Wi-Fi/LAN (misal IP server `192.168.1.50`):
1. Di `apps/api/.env`, set:
   ```env
   WEB_URL="http://192.168.1.50:3000"
   ```
2. Di `apps/web/.env.local`, set:
   ```env
   NEXT_PUBLIC_API_URL="http://192.168.1.50:3001/api"
   ```
3. Jalankan Next.js dengan bind host `0.0.0.0`:
   ```powershell
   pnpm --filter @apexfleet/api dev
   pnpm --filter @apexfleet/web exec next dev -H 0.0.0.0 -p 3000
   ```
4. Pastikan Windows Firewall mengizinkan port TCP `3000` dan `3001` untuk jaringan Private.

### 6.2 Arsitektur Production Single-VM (1 VM Ubuntu + PostgreSQL Lokal + PM2 + Nginx)
Jika ingin berpindah dari Supabase Cloud (EU-West-1, latensi ~180–250ms dari Indonesia) ke **1 VM Lokal/Indonesia** (latensi DB `< 2ms` — sangat cepat!):
- **Komponen di 1 VM (min. 4 vCPU / 8 GB RAM / SSD):**
  1. **PostgreSQL 16 lokal** (`127.0.0.1:5432`) — cukup ubah `DATABASE_URL` di `apps/api/.env` tanpa perlu mengubah 1 baris pun kode aplikasi! (Pastikan `CREATE EXTENSION btree_gist;` diaktifkan).
  2. **PM2** menjalankan 2 proses:
     - `apexfleet-api`: `node apps/api/dist/main.js` (port `3001`)
     - `apexfleet-web`: `pnpm --filter @apexfleet/web start` (port `3000`)
  3. **Nginx Reverse Proxy + SSL (Certbot):**
     - `https://erp.perusahaan.co.id/` → `http://127.0.0.1:3000`
     - `https://erp.perusahaan.co.id/api/` → `http://127.0.0.1:3001/api/`
     - Set `client_max_body_size 10M;` di Nginx agar upload SIA PDF (5 MB) & import Excel berjalan mulus.

### 6.3 Backup & Restore Database (Termasuk Dokumen SIA PDF `bytea`)
Karena PDF SIA disimpan di `mst_equipment_document` (`bytea`), 1 perintah `pg_dump` otomatis mem-backup seluruh data transaksi **dan** seluruh arsip PDF SIA secara konsisten:

```bash
# Backup terkompresi (format custom — paling cepat & aman)
pg_dump "$DATABASE_URL" -Fc -f "backup_apexfleet_$(date +%Y%m%d_%H%M).dump"

# Restore ke database baru
pg_restore --no-owner --no-privileges -d "$TARGET_DATABASE_URL" backup_apexfleet_20261227.dump
```

### 6.4 Checklist Go-Live Production
- [ ] Ganti `JWT_SECRET` ke string acak minimal 64 karakter di `apps/api/.env`.
- [ ] Ganti password default Super Admin melalui menu **Profil Saya & Password**.
- [ ] Set `NODE_ENV=production`, `WEB_URL=https://<domain>`, dan `NEXT_PUBLIC_API_URL=https://<domain>/api`.
- [ ] Konfigurasi SMTP (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) dan uji fitur **Invite User (Email)**.
- [ ] Jalankan `pnpm typecheck` dan `pnpm build` (0 error).
- [ ] Aktifkan cron backup `pg_dump` harian ke storage terpisah.
