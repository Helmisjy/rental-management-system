# Panduan Deployment VPS Production — ApexFleet RMS

> **Target Infrastruktur:** 1 VM / VPS (Min. **2 vCPU · 4 GB RAM · SSD**) · Ubuntu 22.04 / 24.04 LTS  
> **Arsitektur:** Next.js 15 (`:3000`) + NestJS 10 (`:3001`) + PostgreSQL 16 Lokal (`:5432`) + PM2 + Nginx Reverse Proxy + SSL Let's Encrypt  
> **Estimasi RAM Runtime:** ~1,1 – 1,4 GB (sisa headroom > 2,5 GB dari 4 GB RAM)

---

## 1. Persiapan Server, Firewall & Swap 2 GB (WAJIB untuk RAM 4 GB)

Login SSH ke VPS lalu update OS, install dependensi dasar, dan buat **Swap 2 GB** agar proses `next build` tidak terkena *Out-of-Memory (OOM)*:

```bash
ssh root@IP_VPS_ANDA

apt update && apt upgrade -y
apt install -y curl git build-essential ufw nginx
```

### Buat Swap 2 GB
Gunakan `dd` (kompatibel di ext4, XFS, maupun Btrfs — lebih aman daripada `fallocate` yang sering gagal di XFS):

```bash
rm -f /swapfile
dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

> **Catatan OpenVZ / LXC:** Jika `swapon` mengembalikan `Operation not permitted`, berarti container VPS membatasi swap internal. Lanjutkan langsung ke langkah berikutnya — cukup pastikan build selalu memakai `NODE_OPTIONS="--max-old-space-size=2048"` dan dijalankan satu per satu.

### Aktifkan Firewall (UFW)
Hanya buka SSH dan HTTP/HTTPS (port `3000`, `3001`, dan `5432` tetap tertutup di `127.0.0.1`):

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
ufw status
```

---

## 2. Install Node.js 22 LTS, `pnpm@10`, & PM2

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
node -v   # Pastikan v22.x

corepack enable
corepack prepare pnpm@10.0.0 --activate
pnpm -v   # Pastikan 10.0.0

npm install -g pm2
```

---

## 3. Setup PostgreSQL 16 Lokal di VPS *(Rekomendasi — Latensi `< 2 ms`)*

> Jika masih ingin memakai Supabase Cloud, lewati Step 3 ini dan langsung gunakan `DATABASE_URL` Supabase pada Step 5.  
> Namun **PostgreSQL lokal di VPS** memangkas latensi query dari `~960 ms` (Supabase EU) menjadi **`< 2 ms`** (~400× lebih cepat).

```bash
apt install -y postgresql postgresql-contrib
systemctl enable --now postgresql

sudo -u postgres psql << 'EOF'
CREATE USER apexfleet WITH PASSWORD 'GANTI_PASSWORD_DB_KUAT_DISINI';
CREATE DATABASE apexfleet_rms OWNER apexfleet;
\c apexfleet_rms
CREATE EXTENSION IF NOT EXISTS btree_gist;
GRANT ALL PRIVILEGES ON DATABASE apexfleet_rms TO apexfleet;
EOF
```

### (Opsional) Migrasi Data Eksisting dari Supabase ke PostgreSQL VPS
```bash
pg_dump "PASTE_DIRECT_CONNECTION_URL_SUPABASE" -Fc -f /tmp/supabase_dump.dump
pg_restore --no-owner --no-privileges \
  -d "postgresql://apexfleet:GANTI_PASSWORD_DB_KUAT_DISINI@127.0.0.1:5432/apexfleet_rms" \
  /tmp/supabase_dump.dump
rm -f /tmp/supabase_dump.dump
```

---

## 4. Clone Repository dari GitHub

```bash
mkdir -p /var/www
cd /var/www

# Clone repo (sesuaikan URL & nama folder)
git clone https://github.com/USERNAME/NAMA-REPO.git rental-management-system
cd /var/www/rental-management-system
```
*(Untuk repo private, gunakan SSH key atau HTTPS dengan Personal Access Token GitHub).*

---

## 5. Konfigurasi Environment Variables

> **PENTING:** Buat `apps/web/.env.local` **SEBELUM** menjalankan `next build`, karena variabel `NEXT_PUBLIC_API_URL` dibaca pada saat proses build.

### 5.1 Generate `JWT_SECRET` (64 karakter acak)
```bash
openssl rand -hex 32
```

### 5.2 Buat `apps/api/.env`
Ganti `erp.domainanda.com` dengan domain Anda (atau `http://IP_VPS_ANDA` bila belum memakai domain/SSL):

```bash
cat << 'EOF' > /var/www/rental-management-system/apps/api/.env
NODE_ENV=production
API_PORT=3001
WEB_URL="https://erp.domainanda.com"

DATABASE_URL="postgresql://apexfleet:GANTI_PASSWORD_DB_KUAT_DISINI@127.0.0.1:5432/apexfleet_rms"
JWT_SECRET="PASTE_HASIL_OPENSSL_RAND_HEX_32_DISINI"

# Opsional: konfigurasi SMTP untuk fitur Invite User via Email
SMTP_HOST=""
SMTP_PORT=587
SMTP_USER=""
SMTP_PASS=""
SMTP_FROM="ApexFleet RMS <no-reply@domainanda.com>"
EOF
```

### 5.3 Buat `apps/web/.env.local`
```bash
cat << 'EOF' > /var/www/rental-management-system/apps/web/.env.local
NEXT_PUBLIC_API_URL="https://erp.domainanda.com/api"
EOF
```

---

## 6. Install Dependensi, Migrasi DB, & Build Berurutan

> **Urutan Wajib pada Fresh Clone:** `shared-types build` dan `pnpm db:generate` **harus dijalankan terlebih dahulu** sebelum skrip `tsx prisma/setup-*.ts`, karena skrip tersebut meng-import `@prisma/client` dan `@apexfleet/shared-types`.

```bash
cd /var/www/rental-management-system

# 1. Install seluruh dependensi monorepo sesuai lockfile
pnpm install --frozen-lockfile

# 2. Build shared-types & Generate Prisma Client DULU
pnpm --filter @apexfleet/shared-types build
pnpm db:generate

# 3. Reset & bangun schema bersih + seed fundamental (Admin, RBAC, UoM, Product, CoA — TANPA data dummy!)
pnpm db:fresh:seed
# (Atau untuk DB lama yang sudah ada data & hanya ingin update schema tanpa menghapus data:)
# pnpm --filter @apexfleet/api exec prisma db push
# pnpm --filter @apexfleet/api exec tsx prisma/setup-booking-concurrency.ts
# pnpm --filter @apexfleet/api exec tsx prisma/setup-company-settings.ts
# pnpm db:seed

# 5. Build API & Web secara berurutan (hemat RAM untuk 4 GB VM)
export NODE_OPTIONS="--max-old-space-size=2048"
pnpm --filter @apexfleet/api build
pnpm --filter @apexfleet/web build
```

---

## 7. Jalankan dengan PM2 (Auto-Restart & Auto-Start saat Reboot)

```bash
cat << 'EOF' > /var/www/rental-management-system/ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'apexfleet-api',
      cwd: '/var/www/rental-management-system/apps/api',
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '700M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'apexfleet-web',
      cwd: '/var/www/rental-management-system/apps/web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -H 127.0.0.1 -p 3000',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '900M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
EOF

pm2 start /var/www/rental-management-system/ecosystem.config.cjs
pm2 save
pm2 startup systemd   # Jalankan perintah sudo yang dicetak oleh PM2

# Verifikasi status proses & endpoint health lokal
pm2 status
curl -s http://127.0.0.1:3001/api/health
```
Target output: `{"status":"ok","db":"connected","dbLatencyMs":1,...}`.

---

## 8. Konfigurasi Nginx Reverse Proxy + SSL HTTPS (Certbot)

```bash
cat << 'EOF' > /etc/nginx/sites-available/apexfleet
server {
    listen 80;
    server_name erp.domainanda.com;   # Atau ganti "_" bila akses via IP VPS

    # WAJIB >= 10M agar upload SIA PDF (5 MB) & Import Excel tidak kena 413
    client_max_body_size 10M;

    # Backend REST API
    location /api/ {
        proxy_pass http://127.0.0.1:3001/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # Static uploads NestJS (foto kategori alat)
    location /uploads/ {
        proxy_pass http://127.0.0.1:3001/uploads/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }

    # Frontend Next.js
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

ln -sf /etc/nginx/sites-available/apexfleet /etc/nginx/sites-enabled/apexfleet
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

### Pasang SSL HTTPS Gratis (Let's Encrypt)
*(Pastikan A-Record domain sudah mengarah ke IP Publik VPS)*:
```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d erp.domainanda.com
```

Verifikasi live dari luar:
```bash
curl -s https://erp.domainanda.com/api/health
```

---

## 9. Manajemen Akun Administrator & Pembersihan Data Dummy

### 9.1 Membuat Akun Super Admin Baru
- **Via Web UI:** Login dengan akun bawaan (`admin@apexfleet.co.id` / `Admin123!`) → **Administrasi → Users & Access Control (`/admin/users`)** → **Buat User** → pilih role **`Super Admin`**.
- **Via Terminal SSH VPS:**
```bash
cd /var/www/rental-management-system
pnpm --filter @apexfleet/api exec tsx - << 'EOF'
import { PrismaClient, UserStatus } from '@prisma/client';
import { hashPassword } from './src/modules/auth/crypto.util';

const prisma = new PrismaClient();

async function main() {
  const fullName = 'Nama Admin Anda';
  const email = 'admin.baru@perusahaan.co.id';
  const password = 'PasswordKuat123!';

  const role = await prisma.sysRole.findUnique({ where: { code: 'SUPER_ADMIN' } });
  if (!role) throw new Error('Role SUPER_ADMIN belum ada. Jalankan setup-rbac.ts dulu.');

  const user = await prisma.sysUser.upsert({
    where: { email: email.toLowerCase() },
    update: { fullName, passwordHash: hashPassword(password), roleId: role.id, status: UserStatus.ACTIVE, deletedAt: null },
    create: { fullName, email: email.toLowerCase(), passwordHash: hashPassword(password), jobTitle: 'System Administrator', department: 'IT & Operations', roleId: role.id, status: UserStatus.ACTIVE },
  });
  console.log('User Administrator siap:', user.email, '| Role:', role.name);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
EOF
```

### 9.2 Reset Total Database seperti Baru (1 Command — Setara `php artisan migrate:fresh --seed`)

Tersedia perintah bawaan yang langsung mengosongkan seluruh tabel, membangun ulang schema + constraint PostgreSQL (`btree_gist` & sequence `ops_do_no_seq`), dan mengisi hanya data fundamental (Super Admin, 5 Role & Permission RBAC, 6 UoM, 8 Product, dan 22 CoA PSAK — **tanpa data dummy**):

```bash
# Backup pengaman terlebih dahulu (opsional)
pg_dump "postgresql://apexfleet:PASSWORD_DB_ANDA@127.0.0.1:5432/apexfleet_rms" -Fc -f /tmp/before_fresh.dump

cd /var/www/rental-management-system

# Setara `php artisan migrate:fresh --seed` (Bersihkan seluruh DB + Seed Admin, RBAC, UoM, Product, CoA):
pnpm db:fresh:seed

# Atau setara `php artisan migrate:fresh` (Bersihkan seluruh DB kosong tanpa seed):
pnpm db:fresh

# Atau jalankan seed saja kapan pun (idempotent, tidak menimpa data yang ada):
pnpm db:seed
```

> **Peringatan:** `pnpm db:fresh` dan `pnpm db:fresh:seed` menghapus **seluruh isi database** (termasuk user tambahan dan logo/favicon di `sys_company_setting`). Jika Anda ingin membersihkan transaksi/dummy saja namun **mempertahankan user, role, dan company settings**, gunakan query `TRUNCATE` di bawah ini:

```bash
# Bersihkan seluruh transaksi & master dummy; pertahankan sys_user, sys_role*, sys_approval_config*, sys_company_setting, acc_coa, acc_period, mst_uom, mst_product
psql "postgresql://apexfleet:PASSWORD_DB_ANDA@127.0.0.1:5432/apexfleet_rms" << 'EOF'
BEGIN;

TRUNCATE TABLE
  acc_journal_line,
  acc_journal_entry,
  bil_invoice_revenue_schedule,
  bil_invoice_line,
  bil_invoice,
  ops_timesheet_daily_line,
  ops_timesheet_header,
  ops_delivery_order,
  ops_equipment_allocation,
  com_sales_order_charge,
  com_sales_order_item,
  com_sales_order,
  com_quotation_charge,
  com_quotation_item,
  com_quotation,
  sys_approval_request_step,
  sys_approval_request,
  sys_audit_log,
  eqp_project_history,
  eqp_repair_history,
  mst_equipment_document,
  mst_equipment,
  mst_reference_rate,
  mst_equipment_category,
  mst_party
RESTART IDENTITY CASCADE;

SELECT setval('ops_do_no_seq', 1, false);

COMMIT;
EOF
```
*(Hapus baris `mst_equipment_category,` dari daftar `TRUNCATE` jika ingin foto kategori alat tetap tersimpan).*

---

## 10. Backup Harian Otomatis & Cara Redeploy Update

### 10.1 Cron Backup Harian (Jam `02:00`, Simpan 14 Hari)
Backup `pg_dump` otomatis menyimpan seluruh data transaksi, Logo & Favicon perusahaan (`sys_company_setting`), **dan** file PDF SIA (`mst_equipment_document.file_data` `bytea`):

```bash
mkdir -p /var/backups/apexfleet
cat << 'EOF' > /usr/local/bin/backup-apexfleet.sh
#!/bin/bash
set -e
DATE=$(date +%Y%m%d_%H%M)
pg_dump "postgresql://apexfleet:GANTI_PASSWORD_DB_KUAT_DISINI@127.0.0.1:5432/apexfleet_rms" -Fc -f "/var/backups/apexfleet/apexfleet_${DATE}.dump"
find /var/backups/apexfleet -name "*.dump" -mtime +14 -delete
EOF
chmod +x /usr/local/bin/backup-apexfleet.sh

(crontab -l 2>/dev/null; echo "0 2 * * * /usr/local/bin/backup-apexfleet.sh") | crontab -
```

### 10.2 Prosedur Redeploy Cepat Setiap Ada Update di GitHub
```bash
cd /var/www/rental-management-system
git pull origin main
pnpm install --frozen-lockfile
pnpm --filter @apexfleet/shared-types build
pnpm db:generate
# Jalankan skrip DDL idempotent jika ada fitur/tabel baru (aman diulang kapan saja)
pnpm --filter @apexfleet/api exec tsx prisma/setup-company-settings.ts
export NODE_OPTIONS="--max-old-space-size=2048"
pnpm --filter @apexfleet/api build
pnpm --filter @apexfleet/web build
pm2 restart apexfleet-api apexfleet-web
pm2 logs --lines 50
```
