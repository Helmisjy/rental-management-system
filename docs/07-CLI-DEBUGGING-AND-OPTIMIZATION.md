# 07 — CLI Cheat Sheet, Bug Tracing Playbook & Optimasi · ApexFleet RMS

> Buku saku operasional harian untuk developer & engineer: kumpulan perintah CLI (Windows PowerShell 5.1 & Linux), matriks pelacakan bug (*bug tracing*), serta teknik optimasi performa database & frontend.

---

## 1. Katalog Perintah CLI Lengkap

> **Catatan Windows PowerShell 5.1:** Jangan gunakan `&&` atau `||`. Gunakan `;` dan `if ($LASTEXITCODE -eq 0) { ... }`.

### 1.1 Development & Build (Monorepo)
```powershell
# Jalankan Web (:3000) + API (:3001) sekaligus via Turborepo
pnpm dev

# Jalankan terpisah (berguna saat tracing log API saja)
pnpm --filter @apexfleet/api dev
pnpm --filter @apexfleet/web dev

# Typecheck seluruh 3 workspace (shared-types, api, web)
pnpm typecheck

# Build shared-types (WAJIB dijalankan setelah mengubah file di packages/shared-types)
pnpm --filter @apexfleet/shared-types build

# Build produksi lengkap (chained aman di PowerShell 5.1)
pnpm typecheck; if ($LASTEXITCODE -eq 0) { pnpm --filter @apexfleet/api build }; if ($LASTEXITCODE -eq 0) { pnpm --filter @apexfleet/web build }

# Build seluruh workspace sekaligus via Turbo
pnpm build
```

### 1.2 Database, Prisma & Additive DDL Scripts
```powershell
# Regenerate Prisma Client (hentikan pnpm dev dulu di Windows jika terkena EPERM)
pnpm db:generate

# Jalankan seluruh skrip DDL idempotent (aman untuk Supabase PgBouncer port 6543)
pnpm --filter @apexfleet/api exec tsx prisma/setup-rbac.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-approval.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-sales-pic.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-booking-concurrency.ts
pnpm --filter @apexfleet/api exec tsx prisma/setup-equipment-documents.ts

# Jalankan seed data awal (khusus database kosong baru)
pnpm db:seed

# Buka Prisma Studio untuk inspeksi data visual (port 5555)
pnpm --filter @apexfleet/api exec prisma studio
```

### 1.3 LAN Sharing & Production Server (PM2)
```powershell
# Share frontend Next.js ke jaringan LAN (0.0.0.0:3000)
pnpm --filter @apexfleet/web exec next dev -H 0.0.0.0 -p 3000

# Production start setelah pnpm build
pnpm --filter @apexfleet/api start
pnpm --filter @apexfleet/web start
```

```bash
# Linux Production Server dengan PM2
pm2 start apps/api/dist/main.js --name apexfleet-api
pm2 start "pnpm --filter @apexfleet/web start" --name apexfleet-web
pm2 save
pm2 logs apexfleet-api --lines 100
pm2 restart apexfleet-api apexfleet-web
```

### 1.4 Pembersihan Cache & Port Conflict (Windows PowerShell)
```powershell
# Bersihkan cache build Next.js & Turborepo saat terjadi stale module error
Remove-Item -Recurse -Force apps\web\.next -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force .turbo -ErrorAction SilentlyContinue

# Cek proses apa yang mengunci port 3000 atau 3001
netstat -ano | Select-String ":3000|:3001"

# Hentikan proses berdasarkan PID (ganti <PID>)
Stop-Process -Id <PID> -Force
```

---

## 2. Playbook Tracing Bug (Gejala → Root Cause → Langkah Trace & Solusi)

| # | Gejala / Error yang Muncul | Root Cause Umum | Cara Trace Cepat & Solusi |
| :-: | :--- | :--- | :--- |
| **1** | `(0 , _apexfleet_shared_types__WEBPACK_IMPORTED_MODULE_...).fn is not a function` | `packages/shared-types` baru ditambah fungsi baru & di-build, tetapi server `next dev` masih memegang bundle Webpack lama di memori / `.next/cache`. | 1. Pastikan `pnpm --filter @apexfleet/shared-types build` sudah jalan.<br>2. Hentikan `pnpm dev`, hapus `apps\web\.next`, lalu jalankan `pnpm dev` ulang. |
| **2** | `EPERM: operation not permitted, rename ... query_engine-windows.dll.node` saat `prisma generate` | Di Windows, proses `apps/api` (`pnpm dev`) yang sedang berjalan mengunci file DLL Prisma di memori. | Hentikan terminal `pnpm dev` terlebih dahulu, jalankan `pnpm db:generate`, lalu start `pnpm dev` kembali. |
| **3** | `prepared statement "s0" already exists` atau `prisma db push` hang | Koneksi memakai Supabase PgBouncer Transaction Mode (port `6543`) tanpa parameter `?pgbouncer=true`. | Pastikan `DATABASE_URL` mengandung `?pgbouncer=true&connection_limit=10`. Untuk DDL baru, **selalu** pakai skrip idempotent `prisma/setup-*.ts`, bukan `prisma db push`. |
| **4** | `401 Unauthorized` terus menerus setelah login | Token JWT kedaluwarsa, `JWT_SECRET` berubah saat restart API, atau user status berubah menjadi `INACTIVE`. | Cek tab Network browser pada `GET /api/auth/me`. Hapus `apexfleet_access_token` di `localStorage` atau login ulang. |
| **5** | `403 Forbidden` atau data Quotation/SO/DO/TS terlihat kosong bagi user Marketing | Role user tidak punya izin `VIEW`, atau role di-set ke mode **`Own` (`VIEW_OWN`)** sehingga hanya menampilkan dokumen dengan `sales_pic_id === user.id`. | 1. Cek badge kuning **`Mode Own Leads`** di header halaman.<br>2. Cek pengaturan role di `/admin/roles` (`Off \| Own \| All`).<br>3. Cek kolom `sales_pic_id` di DB; jalankan `setup-sales-pic.ts` jika ada data lama belum ter-backfill. |
| **6** | `409 Conflict` / Postgres `23P01` / `55P03` saat Confirm SO atau Create DO | Unit alat bentrok jadwal `HARD_BOOKING` / `DO` lain (ditolak oleh *Exclusion Constraint* `excl_alloc_no_overlapping_hard_block`) atau sedang di-lock transaksi lain > 5 detik (`lock_timeout`). | 1. Buka `/bookings` untuk melihat kontrak yang sedang mengunci unit tsb.<br>2. Gunakan fitur **Unit Swap** pada Create DO untuk memilih unit ready lain. |
| **7** | Koneksi ke backend terputus setelah laptop sleep / idle lama | TCP socket ke Supabase EU-West-1 di-reset oleh PgBouncer saat idle. | Backend sudah dilindungi global error handler (`main.ts`) dan Frontend otomatis melakukan retry 3x (`runWithRetry`). Klik tombol **Sinkronkan Ulang** jika status header masih *Reconnecting*. |
| **8** | Upload SIA PDF ditolak (`400 Bad Request`) | File bukan PDF asli (ekstensi diubah manual tanpa header `%PDF-`) atau ukuran file `> 5 MB`. | Pastikan file benar-benar PDF valid (bukan `.jpg` yang di-rename `.pdf`) dan ukuran $\le 5\text{ MB}$. |
| **9** | Tombol `Deliver` pada DO tidak muncul | Matrix Approval untuk modul `DELIVERY_ORDER` sedang **Aktif** dan dokumen DO belum mencapai status `APPROVED`. | Klik **`Submit Approval`** atau **`Review Approval`** pada baris DO untuk menyelesaikan alur persetujuan terlebih dahulu. |
| **10** | `useSearchParams() should be wrapped in a suspense boundary` saat `next build` | Komponen client di halaman Next.js 15 memakai `useSearchParams()` tanpa `<Suspense>`. | Bungkus komponen pemakai `useSearchParams()` di dalam `<Suspense fallback={...}>` (lihat contoh di `apps/web/src/app/(erp)/delivery-orders/page.tsx`). |

### Cara Cepat Trace Request End-to-End (API Smoke Test di PowerShell)
```powershell
# 1. Login dan simpan JWT ke variabel PowerShell
$login = Invoke-RestMethod -Method Post -Uri "http://localhost:3001/api/auth/login" `
  -ContentType "application/json" `
  -Body '{"email":"admin@apexfleet.co.id","password":"YOUR_PASSWORD"}'
$headers = @{ Authorization = "Bearer $($login.accessToken)" }

# 2. Uji endpoint profil, notifikasi real, & dashboard summary
Invoke-RestMethod -Uri "http://localhost:3001/api/auth/me" -Headers $headers
Invoke-RestMethod -Uri "http://localhost:3001/api/dashboard/notifications" -Headers $headers
Invoke-RestMethod -Uri "http://localhost:3001/api/dashboard/summary" -Headers $headers
```

---

## 3. Panduan Optimasi Performa (Database, API & Frontend)

### 3.1 Optimasi Database & Query (Mencegah N+1 & Skala 300+ Unit)
1. **Batching & Parallel Promise:**
   - Selalu gabungkan query independen dengan `Promise.all([...])` (contoh: `EquipmentService.findAll()`, `getDashboardSummary()`, `getOperationalNotifications()`, `ApprovalService.buildModuleApprovalStateResolver()`).
   - Hindari `findMany` tanpa filter rentang pada tabel besar: Booking Calendar menggunakan **windowed query** `?from=YYYY-MM-DD&to=YYYY-MM-DD` agar ribuan riwayat booking lama tidak pernah ikut terbaca.
2. **Exclude Kolom Binary Besar (`bytea`):**
   - Pada `mst_equipment_document`, query list wajib memakai `select: { ... }` eksplisit **tanpa** `fileData`. Kolom `fileData` hanya diambil saat endpoint `/file` dipanggil.
3. **Verifikasi Index & Constraint di PostgreSQL:**
   ```sql
   -- Cek daftar index & ukuran tabel
   SELECT tablename, indexname, indexdef
   FROM pg_indexes
   WHERE schemaname = 'public'
   ORDER BY tablename, indexname;

   -- Verifikasi Exclusion Constraint anti-double-booking aktif (harus contype = 'x')
   SELECT conname, contype, pg_get_constraintdef(oid)
   FROM pg_constraint
   WHERE conname = 'excl_alloc_no_overlapping_hard_block';

   -- Analisis query lambat (ganti dengan query yang ingin dicek)
   EXPLAIN (ANALYZE, BUFFERS)
   SELECT * FROM ops_equipment_allocation
   WHERE status = 'ACTIVE' AND reserved_from <= '2027-06-30' AND reserved_to >= '2027-01-01';
   ```
4. **Optimasi Latensi Jaringan DB (High-Impact):**
   - Memindahkan PostgreSQL dari Supabase EU-West-1 (latensi RTT ~200ms) ke region **Singapore (`ap-southeast-1`)** atau **PostgreSQL lokal di Single-VM Indonesia** akan memangkas waktu respon setiap endpoint API dari `~600ms` menjadi **`< 30ms`** (peningkatan ~15–20x tanpa ubah kode).

### 3.2 Optimasi Frontend & Bundle (Next.js 15)
1. **Pantau Ukuran Bundle Per Route (`next build`):**
   ```powershell
   pnpm --filter @apexfleet/web build
   ```
   Perhatikan kolom **`First Load JS`** di output build. Saat ini seluruh 24 route berada di kisaran `104 kB – 215 kB` (dengan `shared by all` hanya `103 kB`) berkat `experimental.optimizePackageImports: ['lucide-react']` di `apps/web/next.config.ts`.
2. **Jaga Isolasi Sidebar & Modal:**
   - Pertahankan `React.memo` pada `EnterpriseSidebar` dan `optimisticHref` agar perpindahan menu selalu instan (`0ms`).
3. **Client-Side Pagination (`usePagination`):**
   - Jangan me-render ratusan DOM `<tr>` atau card sekaligus. Gunakan `usePagination(filtered, 15, resetKey)` untuk menjaga jumlah DOM node per halaman tetap ringan (`<= 15` baris).
4. **Reset Build Cache Berkala:**
   - Jika HMR dev mulai terasa lambat setelah banyak refactoring, bersihkan `apps\web\.next` dan `.turbo`, lalu jalankan ulang `pnpm dev`.
