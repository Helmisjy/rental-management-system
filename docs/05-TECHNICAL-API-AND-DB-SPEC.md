# 05 — Spesifikasi Teknikal: API, Routes, Database & RBAC · ApexFleet RMS

> Referensi teknis lengkap seluruh kontrak REST API (`/api/*`), 24 rute frontend Next.js 15 App Router, 29 tabel Prisma PostgreSQL, kunci izin RBAC, dan variabel lingkungan (*environment variables*).

---

## 1. Katalog Lengkap REST API Endpoints (`apps/api`, Global Prefix `/api`)

Seluruh endpoint wajib menyertakan header `Authorization: Bearer <JWT>` kecuali yang bertanda **`@Public`**. Seluruh parameter `:id` pada entitas utama divalidasi dengan `ParseUUIDPipe({ version: '4' })`.

### 1.1 Auth, Users & Roles
| Method | Endpoint | Permission / Access | Fungsi |
| :---: | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | `@Public` | Login email + password, mengembalikan JWT & profil + permissions |
| `GET` | `/api/auth/me` | Authenticated | Ambil profil & permission terbaru user login |
| `POST` | `/api/auth/change-password` | Authenticated | Ganti password akun sendiri (*My Profile*) |
| `GET` | `/api/auth/invite/verify` | `@Public` | Validasi token undangan email aktivasi |
| `POST` | `/api/auth/invite/accept` | `@Public` | Aktivasi akun & set password dari link undangan |
| `GET` | `/api/users` | `users:VIEW` | Daftar seluruh user |
| `POST` | `/api/users` | `users:CREATE` | Buat user langsung dengan password awal |
| `POST` | `/api/users/invite` | `users:CREATE` | Undang user via SMTP email |
| `POST` | `/api/users/:id/resend-invite` | `users:CREATE` | Kirim ulang email undangan |
| `PATCH` | `/api/users/:id` | `users:EDIT` | Edit nama, role, jabatan, status user |
| `POST` | `/api/users/:id/reset-password` | `users:EDIT` | Reset password user oleh Admin |
| `DELETE` | `/api/users/:id` | `users:DELETE` | Soft-delete user |
| `GET` | `/api/roles` | `roles:VIEW` | Daftar role & permission matrix |
| `POST` | `/api/roles` | `roles:CREATE` | Buat custom role |
| `PATCH` | `/api/roles/:id` | `roles:EDIT` | Update nama, deskripsi, & izin role |
| `DELETE` | `/api/roles/:id` | `roles:DELETE` | Hapus custom role |

### 1.2 Approval Matrix Engine
| Method | Endpoint | Permission / Access | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/approvals/configs` | Authenticated | Ambil konfigurasi Approval Matrix 5 modul |
| `PUT` | `/api/approvals/configs/:module` | `roles:EDIT` | Simpan konfigurasi aktif/step Approval Matrix per modul |
| `GET` | `/api/approvals/pending-mine` | Authenticated | Daftar dokumen yang sedang menunggu aksi approval `current_user` |
| `GET` | `/api/approvals/document/:module/:documentId` | Authenticated | Status & timeline approval 1 dokumen (digunakan untuk silent revalidation) |
| `POST` | `/api/approvals/submit` | Authenticated | Ajukan dokumen masuk ke Step 1 Approval Matrix |
| `POST` | `/api/approvals/requests/:id/approve` | Authenticated | Setujui step aktif (otomatis jalankan aksi final jika step terakhir) |
| `POST` | `/api/approvals/requests/:id/reject` | Authenticated | Tolak/kembalikan dokumen dengan alasan wajib |

### 1.3 BI Analytics & Real-Time Notifications
| Method | Endpoint | Permission / Access | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/dashboard/summary` | `dashboard:VIEW` | Hybrid Real+IDR KPI, status armada, grafik IDR, & `unitOperationalRows` |
| `GET` | `/api/dashboard/notifications` | Authenticated (RBAC-filtered) | Notifikasi real-time: Confirmed SO menunggu DO, DO Pending Dispatch, & SIA $\le 30$ hari / Expired |

### 1.4 Master Data (Equipment + PDF Vault, Categories, Parties, Rates, UoM, Products)
| Method | Endpoint | Permission / Access | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/equipment` | `equipment:VIEW` | Daftar armada + `actualInvoicedRevenueIdr` + `activeProjectSummary` |
| `GET` | `/api/equipment/import/template` | `equipment:VIEW` | Unduh template Excel `.xlsx` Equipment Master |
| `POST` | `/api/equipment/import` | `equipment:CREATE` | Bulk import Equipment dari `.xlsx`/`.csv` (maks. 5 MB) |
| `GET` | `/api/equipment/:id` | `equipment:VIEW` | Detail unit equipment |
| `GET` | `/api/equipment/:id/lifecycle` | `equipment:VIEW` | Timeline lifecycle aktual (Registrasi, Booking, DO) |
| `GET` | `/api/equipment/:id/documents` | `equipment:VIEW` | Metadata arsip SIA PDF (tanpa payload binary `fileData`) |
| `POST` | `/api/equipment/:id/documents` | `equipment:EDIT` | Upload dokumen SIA (**PDF only**, maks. 5 MB, `%PDF-` check) + sync metadata |
| `GET` | `/api/equipment/:id/documents/:docId/file` | `equipment:VIEW` | Stream preview (`inline`) atau unduh (`?download=1`) PDF SIA |
| `DELETE` | `/api/equipment/:id/documents/:docId` | `equipment:EDIT` | Soft-delete dokumen SIA |
| `POST` | `/api/equipment` | `equipment:CREATE` | Tambah unit baru |
| `PATCH` | `/api/equipment/:id` | `equipment:EDIT` | Update unit (dengan Optimistic Lock `version`) |
| `PATCH` | `/api/equipment/:id/renew-sia` | `equipment:EDIT` | Perpanjang masa berlaku SIA (+1 tahun) |
| `DELETE` | `/api/equipment/:id` | `equipment:DELETE` | Soft-delete unit |
| `GET/POST/PATCH/DELETE` | `/api/equipment-categories` (+ `POST /upload`) | `categories:*` | CRUD kategori & upload gambar kategori |
| `GET/POST/PATCH/DELETE` | `/api/parties` (+ `GET /import/template`, `POST /import`) | `parties:*` | CRUD Customer/Vendor & bulk import Excel/CSV |
| `GET/POST/PATCH/DELETE` | `/api/reference-rates` | `rates:*` | CRUD tarif referensi pricelist |
| `GET/POST/PATCH/DELETE` | `/api/uoms` | `uoms:*` | CRUD Unit of Measure |
| `GET/POST/PATCH/DELETE` | `/api/products` | `products:*` | CRUD Master Produk & pemetaan CoA |

### 1.5 Commercial & Fleet Operations (Own-Leads Scoped)
| Method | Endpoint | Permission / Access | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET/GET :id` | `/api/quotations` | `quotations:VIEW` / `VIEW_OWN` | List & detail Quotation (+ eager `approvalState`) |
| `POST/PATCH/DELETE` | `/api/quotations` | `quotations:CREATE/EDIT/DELETE` | CRUD Quotation + Soft Booking 7 hari |
| `POST` | `/api/quotations/:id/submit` · `/approve` · `/reject` | `quotations:EDIT/APPROVE` | Transisi status Quotation (jika Matrix non-aktif) |
| `GET/GET :id` | `/api/sales-orders` | `sales_orders:VIEW` / `VIEW_OWN` | List & detail SO (+ eager `approvalState`) |
| `POST` | `/api/sales-orders/from-quotation/:quotationId` | `sales_orders:CREATE` | Konversi Quotation `APPROVED` menjadi SO `DRAFT` |
| `PATCH` | `/api/sales-orders/:id` | `sales_orders:EDIT` | Update PO Customer, jadwal, & tarif SO |
| `POST` | `/api/sales-orders/:id/confirm` | `sales_orders:APPROVE` | Lock armada (`HARD_BOOKING` + Partial Lock), **tanpa auto-create DO** |
| `GET` | `/api/allocations` (+ `/check-availability`) | `bookings:VIEW` | Windowed fetch alokasi kalender & cek ketersediaan unit |
| `POST` | `/api/allocations` · `/api/allocations/:id/release` | `bookings:CREATE/EDIT` | Buat alokasi / Maintenance Block & release booking |
| `GET/GET :id` | `/api/delivery-orders` | `delivery_orders:VIEW` / `VIEW_OWN` | List & detail DO (+ eager `approvalState`) |
| `POST` | `/api/delivery-orders` | `delivery_orders:CREATE` | Buat DO manual dari Confirmed SO (mendukung Unit Swap + Auto-Release) |
| `POST` | `/api/delivery-orders/:id/deliver` | `delivery_orders:APPROVE` | Mobilisasi fisik (K3 Hard-Gate SIA + Mob 50% + unit `ON_RENTAL`) |
| `POST` | `/api/delivery-orders/:id/return` | `delivery_orders:APPROVE` | Return fisik (Demob 50% + unit `AVAILABLE`) |
| `GET/GET :id` | `/api/timesheets` | `timesheets:VIEW` / `VIEW_OWN` | List & detail Timesheet WET (+ eager `approvalState`) |
| `POST` | `/api/timesheets/generate` | `timesheets:CREATE` | Generate Timesheet dari DO WET (`DELIVERED`/`RETURNED`) |
| `PATCH/POST :id/extend` | `/api/timesheets/:id` | `timesheets:EDIT` | Update jam harian / perpanjang tanggal Timesheet |
| `POST/DELETE` | `/api/timesheets/:id/submit` · `/approve` · `DELETE` | `timesheets:EDIT/APPROVE/DELETE` | Submit, Approve (billable), & hapus Draft Timesheet |

### 1.6 Billing & Accounting
| Method | Endpoint | Permission / Access | Fungsi |
| :---: | :--- | :--- | :--- |
| `GET/GET :id` | `/api/invoices` | `invoices:VIEW` | List & detail Sales Invoice (+ eager `approvalState`) |
| `POST` | `/api/invoices/generate` | `invoices:CREATE` | Buat Draft Invoice (WET TS, DRY Prorata, DO Mob/Demob, Charges) + jadwal PSAK 72 |
| `POST` | `/api/invoices/:id/approve` | `invoices:APPROVE` | Kunci Invoice & posting Auto-Journal GL Double-Entry |
| `DELETE` | `/api/invoices/:id` | `invoices:DELETE` | Hapus Draft Invoice & buka kembali periode tagih |
| `GET` | `/api/accounting/coa` · `/periods` · `/journals` | `accounting:VIEW` | Lihat CoA, Period Lock, & Buku Besar |
| `POST` | `/api/accounting/periods/:id/toggle-status` | `accounting:APPROVE` | Buka / Kunci periode akuntansi (`OPEN` ↔ `CLOSED`) |
| `GET` | `/api/accounting/reports/detail-revenue` | `detail_revenue:VIEW` | Data JSON Detail Revenue Report (DO, Charge, TS, DRY) |
| `GET` | `/api/accounting/reports/detail-revenue/export` | `detail_revenue:VIEW` | Download Excel `.xlsx` format Odoo |

---

## 2. Peta 24 Rute Frontend (`apps/web/src/app`)

| Kategori | Route | Tipe | Modul RBAC Wajib |
| :--- | :--- | :---: | :--- |
| **Public / Entry** | `/` | Static | Public (`LoginScreen` / redirect otomatis) |
| **Public / Invite** | `/accept-invite` | Static | Public |
| **Overview** | `/dashboard` | Static | `dashboard` |
| **Master Data** | `/master/equipment` · `/master/equipment/[token]` | Static / Dynamic (`eq_`) | `equipment` |
| **Master Data** | `/master/categories` · `/master/parties` · `/master/rates` · `/master/uoms` · `/master/products` | Static | `categories`, `parties`, `rates`, `uoms`, `products` |
| **Commercial** | `/quotations` · `/quotations/new` · `/quotations/[token]` | Static / Dynamic (`qt_`) | `quotations` |
| **Commercial** | `/sales-orders` · `/sales-orders/[token]` | Static / Dynamic (`so_`) | `sales_orders` |
| **Fleet Ops** | `/bookings` · `/delivery-orders` (`?queue=pending`) | Static | `bookings`, `delivery_orders` |
| **Fleet Ops** | `/timesheets` · `/timesheets/[token]` | Static / Dynamic (`ts_`) | `timesheets` |
| **Finance** | `/invoices` · `/invoices/[token]` | Static / Dynamic (`inv_`) | `invoices` |
| **Accounting** | `/accounting/gl` · `/reports/detail-revenue` | Static | `accounting`, `detail_revenue` |
| **Administration** | `/admin/users` · `/admin/roles` · `/admin/approvals` | Static | `users`, `roles` |

---

## 3. Pemetaan 29 Tabel Database (`apps/api/prisma/schema.prisma`)

| Namespace | Tabel PostgreSQL | Peran |
| :--- | :--- | :--- |
| **`mst_*`** | `mst_equipment_category`, `mst_equipment`, `mst_equipment_document`, `mst_party`, `mst_uom`, `mst_product`, `mst_reference_rate` | Master armada, SIA PDF (`bytea`), partner, tarif, satuan, & produk CoA |
| **`eqp_*`** | `eqp_project_history`, `eqp_repair_history` | Tabel histori proyek & perbaikan (disiapkan untuk modul Workshop mendatang) |
| **`com_*`** | `com_quotation`, `com_quotation_item`, `com_quotation_charge`, `com_sales_order`, `com_sales_order_item`, `com_sales_order_charge` | Penawaran, kontrak resmi SO, `sales_pic_id`, & biaya tambahan |
| **`ops_*`** | `ops_equipment_allocation`, `ops_delivery_order`, `ops_timesheet_header`, `ops_timesheet_daily_line` (+ sequence `ops_do_no_seq`) | Booking (`excl_alloc_no_overlapping_hard_block`), DO, & Timesheet harian |
| **`bil_*`** | `bil_invoice`, `bil_invoice_line`, `bil_invoice_revenue_schedule` | Penagihan & jadwal pengakuan pendapatan PSAK 72 |
| **`acc_*`** | `acc_coa`, `acc_period`, `acc_journal_entry`, `acc_journal_line` | Bagan akun, tutup buku, & jurnal Double-Entry |
| **`sys_*`** | `sys_role`, `sys_role_permission`, `sys_user`, `sys_approval_config`, `sys_approval_config_step`, `sys_approval_request`, `sys_approval_request_step`, `sys_audit_log` | RBAC, Approval Matrix multi-level, & audit trail |

---

## 4. Konfigurasi Environment Variables

### Backend (`apps/api/.env`)
| Variable | Wajib | Contoh / Default | Keterangan |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Tidak | `development` / `production` | Mode runtime |
| `API_PORT` | Tidak | `3001` | Port listen NestJS (`0.0.0.0`) |
| `WEB_URL` | Ya | `http://localhost:3000` | Origin CORS frontend & base URL link undangan email |
| `DATABASE_URL` | **Ya** | `postgresql://...?pgbouncer=true` | Connection string PostgreSQL / Supabase Pooler |
| `JWT_SECRET` | Disarankan | Random 64-char hex | Kunci tanda tangan token JWT (wajib kuat di production) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Opsional | Host SMTP perusahaan | Untuk kirim email undangan aktivasi user |

### Frontend (`apps/web/.env.local`)
| Variable | Wajib | Default | Keterangan |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Opsional | `http://localhost:3001/api` | Base URL API backend (ubah ke IP LAN / domain saat share atau deploy) |
