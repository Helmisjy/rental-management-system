# system_design.md — Detailed System Design & Accounting Blueprint
# ApexFleet RMS (Order-to-Cash, Procure-to-Asset, & Standalone Accounting)

> Dokumen ini menerjemahkan [spec.md](./spec.md) menjadi desain teknis siap-coding: **ERD relasional**, **State Machine dokumen**, **Panduan Akuntansi Proper & Auto-Journal (khusus rental alat berat Indonesia)**, **Kontrak REST API**, dan **Alur UI**.

---

## 1. End-to-End Business Flow

```mermaid
flowchart LR
  subgraph S1["1. Supply Chain & Asset Onboarding"]
    PR["Purchase Request (PR)"] --> PO["Purchase Order (PO)"]
    PO --> GRN["Delivery In (GRN)"]
    GRN -->|CAPEX| EQP["Auto-Register Equipment Master + Depresiasi"]
    GRN -->|OPEX| WO["Inventory / Maintenance WO"]
  end

  subgraph S2["2. Order-to-Cash (Rental)"]
    QT["Quotation"] --> SO["Sales Order + Reference Rate Panel"]
    SO --> MOB["Mobilization (Delivery Out / Return In)"]
    SO --> TS["Timesheet Summary (Auto-Generate dari SO)"]
    MOB --> TS
    TS --> INV["Immutable Sales Invoice + PPN"]
    INV --> PAY["Customer Payment + PPh 23"]
  end

  subgraph S3["3. Standalone Accounting Engine"]
    EQP --> GL["Auto-Journal Double-Entry (GL)"]
    WO --> GL
    INV --> GL
    PAY --> GL
    DEP["Monthly Depreciation Job"] --> GL
    GL --> REP["Laba Rugi, Neraca, Arus Kas, AR/AP Aging"]
  end
```

---

## 2. Database Design (ERD & Tabel Inti)

```mermaid
erDiagram
  mst_equipment_category ||--o{ mst_equipment : categorizes
  mst_party ||--o{ com_quotation : requests
  mst_party ||--o{ com_sales_order : signs
  com_quotation ||--o| com_sales_order : converts_to
  com_sales_order ||--|{ com_sales_order_item : contains
  mst_equipment ||--o{ ops_equipment_allocation : locked_by
  com_sales_order ||--o{ ops_equipment_allocation : reserves
  com_sales_order ||--o{ ops_mobilization : dispatches
  com_sales_order ||--o{ ops_timesheet_header : generates
  ops_timesheet_header ||--o{ ops_timesheet_daily_line : details
  ops_timesheet_header ||--o| bil_invoice_line : billed_in
  bil_invoice ||--|{ bil_invoice_line : contains
  bil_invoice ||--o{ bil_payment_allocation : paid_by
  bil_payment ||--|{ bil_payment_allocation : allocates

  prc_purchase_request ||--|{ prc_purchase_request_item : contains
  prc_purchase_order ||--|{ prc_purchase_order_item : contains
  prc_purchase_order ||--o{ prc_goods_receipt : receives
  prc_goods_receipt ||--o{ mst_equipment : onboards_capex
  mst_equipment ||--o{ mnt_work_order : repaired_via
  mst_equipment ||--o{ acc_depreciation_schedule : depreciates

  acc_coa ||--|{ acc_journal_line : classifies
  acc_journal_entry ||--|{ acc_journal_line : balances
  acc_period ||--o{ acc_journal_entry : governs
```

### Ringkasan Tabel Utama per Domain

| Domain | Tabel | Kolom Kunci & Aturan |
| :--- | :--- | :--- |
| **Master** | `mst_equipment_category` | `id`, `name` (unique), `photo_url`, `deleted_at` *(sudah live)* |
| **Master** | `mst_equipment` | `id`, `code`, `category_id`, `model`, `capacity` (mis. `20t`, `50t`, `80t`), `serial_no`, `status`, `hour_meter`, `acquisition_cost`, `useful_life_months` (96), `salvage_value`, `sia_number`, `sia_expiry`, `version`, `deleted_at` |
| **Master** | `mst_party` | `id`, `code`, `name`, `party_type` (`CUSTOMER`/`VENDOR`/`BOTH`), `npwp`, `address`, `payment_terms_days`, `credit_limit`, `credit_tier` (`TIER_A_EXCELLENT`/`TIER_B_GOOD`/`TIER_C_WATCHLIST`/`CREDIT_HOLD`), `payment_score`, `avg_payment_delay_days`, `credit_hold`, `vendor_specializations` (JSON tags) |
| **CRM** | `crm_lead` | `id`, `lead_no`, `source` (`WEBSITE_INQUIRY`/`FIELD_VISIT`/`REFERRAL`), `customer_id`, `project_name`, `stage`, `win_probability`, `target_category_id`, `target_capacity`, `qty`, `estimated_start_date`, `estimated_duration_months`, `assigned_to` |
| **Master** | `mst_operator` | `id`, `name`, `sio_number`, `sio_expiry`, `is_active` |
| **Master** | `mst_uom` | `id`, `code` (`HR`/`SHIFT-8H`/`MO-200H`/`MO-175H`/`MO-FIXED`/`LS`), `name`, `billing_basis` (`HOURLY_TIMESHEET`/`MONTHLY_MIN_HOURS`/`FIXED_MONTHLY`/`LUMPSUM`), `hours_multiplier`, `requires_timesheet`, `default_charge_rule` (`ACTUAL_HOURS`/`MIN_CHARGE_GUARANTEE`/`FIXED`), `is_active` |
| **Master** | `mst_product` | `id`, `code`, `name`, `product_role` (`EQUIPMENT_RENTAL`/`EQUIPMENT_OT`/`OPERATOR_RATE`/`OPERATOR_OT`/`MOB_DEMOB`/`ADDITIONAL_CHARGE`), `default_uom_id`, `income_account_code` (`4101`/`4102`/`4104`/`4105`), `income_account_name`, `is_ppn_applicable`, `is_pph23_object`, `is_active` |
| **Master** | `mst_reference_rate` | `id`, `category_id`, `uom` (`HOURS`/`MONTHLY`/`LUMPSUM`), `standard_hours_per_month` (default `200`), `base_rate`, `overtime_rate`, `standby_rate`, `mob_demob_fee` |
| **Commercial** | `com_quotation` / `com_quotation_item` / `com_quotation_charge` | Header (`quotation_no`, `customer_id`, `pic_name`, `project_name`, `site_location`, `working_type`, `payment_term`, `rental_scheme`, `equipment_periods` JSON, `responsibilities` JSON); Equipment Lines (`category_id`, `uom`, `requires_timesheet` — `true` untuk `WET`, `false` untuk `DRY` lumpsum); Additional Charges (`charge_type`: `MANPOWER`/`MESS_OPERATOR`/`STEEL_PLATE`/`MOB_DEMOB`/`OTHER`, `description`, `qty`, `unit_label`, `unit_rate`, `line_subtotal`) |
| **Commercial** | `com_sales_order` / `com_sales_order_item` | `so_no` (`=== quotation_no`), `quotation_id`, `customer_id`, `customer_po_no`, `site_location`, `status`, **Working Hours & Rate Formula** (`uom_id`, `rate_multiplier`, `charge_rule`, `work_hours_morning`, `work_hours_afternoon`, `work_hours_evening`, `min_working_hours`, `start_working_time`, `end_working_time`, `equipment_rate`, `equipment_ot_rate`, `operator_rate`, `operator_ot_rate`); item berisi `uom`, `ref_hours_per_month`, `unit_rate`, `overtime_rate`, `mob_demob_fee` |
| **Fleet Ops** | `ops_equipment_allocation` | `equipment_id`, `sales_order_id`, `reserved_from`, `reserved_to`, `allocation_type` (`HARD_ALLOCATION`), `status` — **PostgreSQL `EXCLUDE USING gist`** |
| **Fleet Ops** | `ops_delivery_order` | `do_no`, `sales_order_id`, `equipment_id`, `sequence_no`, `status` (`DRAFT`/`DELIVERED`/`RETURNED`), `delivery_date`, `hm_start`, `bast_out_no`, `return_date`, `hm_end`, `bast_in_no`, `return_condition`, `mob_demob_contract_amount`, `charge_mob_on_delivery`, `mob_split_pct` (50%), `charge_demob_on_return`, `demob_split_pct` (50%), `recognized_mob_amount`, `recognized_demob_amount`, `mob_demob_billing_status`, `income_account_code` (`4102`) |
| **Timesheet** | `ops_timesheet_header` / `ops_timesheet_daily_line` | `ts_no`, `sales_order_id`, `sales_order_item_id`, `equipment_id`, `period_start`, `period_end`, `source_mode` (`GENERATED_FROM_SO`/`DAILY_WEB`), `contract_min_hours`, `actual_hours`, `overtime_hours`, `standby_hours`, `breakdown_hours`, `status` |
| **Billing** | `bil_invoice` / `bil_invoice_line` | `invoice_no`, `doc_type` (`INVOICE`/`CREDIT_NOTE`/`DEBIT_NOTE`), `parent_invoice_id`, `customer_id`, `sales_order_id`, `issue_date`, `due_date`, `dpp_amount`, `ppn_rate`, `ppn_amount`, `grand_total`, `pph23_estimated`, `paid_amount`, `status` |
| **Billing** | `bil_payment` / `bil_payment_allocation` | `payment_no`, `customer_id`, `payment_date`, `bank_coa_id`, `cash_received`, `pph23_withheld`, `pph23_cert_no`, `total_settled` |
| **Procurement** | `prc_purchase_request` / `prc_purchase_order` / `prc_goods_receipt` | `track_type` (`CAPEX_EQUIPMENT`/`OPEX_SPAREPART`), `vendor_id`, `status`, `dpp`, `ppn`, `total`, `grn_date`, `linked_equipment_id`, `linked_wo_id` |
| **Maintenance** | `mnt_work_order` | `wo_no`, `equipment_id`, `issue_description`, `estimated_cost`, `actual_cost`, `status`, `started_at`, `completed_at` |
| **Accounting** | `acc_coa` | `id`, `code` (unique, mis. `1101`), `name`, `account_type` (`ASSET`/`LIABILITY`/`EQUITY`/`REVENUE`/`EXPENSE`), `normal_balance` (`DEBIT`/`CREDIT`), `is_system` |
| **Accounting** | `acc_period` | `id`, `year`, `month`, `status` (`OPEN`/`CLOSED`), `closed_by`, `closed_at` |
| **Accounting** | `acc_journal_entry` / `acc_journal_line` | `journal_no`, `entry_date`, `period_id`, `source_module`, `source_id`, `description`, `status` (`POSTED`/`REVERSED`), `equipment_id` *(opsional untuk Laba Rugi per Unit!)*, `debit`, `credit` |
| **Accounting** | `acc_depreciation_schedule` | `equipment_id`, `period_id`, `depreciation_amount`, `accumulated_after`, `book_value_after`, `journal_entry_id` |

---

## 3. Panduan Akuntansi Proper (Khusus Rental Alat Berat Indonesia)

> Bagian ini disusun agar tim engineering dan manajemen dapat membangun modul keuangan yang **100% proper secara PSAK & perpajakan Indonesia** tanpa kebingungan.

### A. Prinsip Dasar yang Wajib Diterapkan Sistem
1. **Double-Entry (Berpasangan):** Setiap transaksi keuangan selalu memiliki minimal 1 sisi **Debit** dan 1 sisi **Kredit** dengan total yang **wajib sama persis** (`SUM(Debit) = SUM(Kredit)`).
2. **Accrual Basis:** Pendapatan sewa diakui saat **Invoice disetujui (`APPROVED`)**, bukan menunggu customer transfer. Begitu juga biaya pembelian/repair diakui saat barang/jasa diterima (`GRN POSTED` / `Vendor Bill APPROVED`).
3. **Tagging `equipment_id` di Baris Jurnal:** Setiap baris jurnal pendapatan sewa, beban repair/sparepart, dan beban depresiasi menyertakan `equipment_id` (dan opsional `sales_order_id`). Dengan cara ini, sistem bisa menghasilkan **Laporan Laba Rugi per Unit Alat Berat** secara real-time tanpa kalkulasi terpisah!
4. **Pajak Sewa Alat Berat di Indonesia:**
   - **PPN (default 11%, configurable):** Ditagihkan ke customer di atas DPP (masuk akun **Hutang PPN Keluaran**, bukan pendapatan perusahaan). Saat beli alat/sparepart kena PPN, masuk akun **PPN Masukan** (aset yang bisa dikreditkan terhadap PPN Keluaran).
   - **PPh Pasal 23 (2% dari DPP):** Untuk jasa sewa alat berat, customer badan usaha wajib memotong 2% dari DPP dan menyetorkannya ke kas negara atas nama perusahaan kita. Uang yang kita terima di bank = `Gross Invoice - PPh 23`, dan potongan 2% dicatat sebagai **Aset: Pajak Dibayar Dimuka (PPh 23)** (bukan kerugian!).

### B. Chart of Accounts (CoA) Standar — Siap Seed

| Kode | Nama Akun | Tipe | Saldo Normal | Kegunaan Utama |
| :--- | :--- | :--- | :--- | :--- |
| `1101` | Kas & Bank Operasional | `ASSET` | `DEBIT` | Penerimaan pembayaran customer & pembayaran vendor |
| `1102` | Piutang Usaha (Accounts Receivable) | `ASSET` | `DEBIT` | Tagihan invoice sewa yang belum dibayar customer |
| `1103` | Persediaan Sparepart & Consumable | `ASSET` | `DEBIT` | Stok sparepart dari PO OPEX sebelum dipakai di WO |
| `1104` | PPN Masukan (VAT Input) | `ASSET` | `DEBIT` | PPN 11% dari pembelian alat berat & sparepart |
| `1105` | Pajak Dibayar Dimuka — PPh Pasal 23 | `ASSET` | `DEBIT` | Bukti potong PPh 23 (2%) dari customer |
| `1106` | Pendapatan Masih Harus Diterima (Unbilled Revenue) | `ASSET` | `DEBIT` | Akrual cut-off pendapatan lintas bulan (ditagih di belakang / PSAK 72) |
| `1201` | Aset Tetap — Alat Berat | `ASSET` | `DEBIT` | Nilai perolehan alat berat dari PO CAPEX (`GRN`) |
| `1202` | Akumulasi Penyusutan — Alat Berat | `ASSET` *(Contra)* | `CREDIT` | Pengurang nilai buku alat berat tiap bulan |
| `2101` | Hutang Usaha (Accounts Payable) | `LIABILITY` | `CREDIT` | Hutang pembelian alat berat / sparepart ke vendor |
| `2102` | Hutang PPN Keluaran (VAT Output) | `LIABILITY` | `CREDIT` | PPN 11% yang dipungut dari invoice customer |
| `2103` | Pendapatan Diterima Dimuka (Unearned Revenue) | `LIABILITY` | `CREDIT` | Penundaan pendapatan lintas bulan (ditagih di muka / PSAK 72) |
| `3101` | Modal Disetor | `EQUITY` | `CREDIT` | Modal awal pemilik perusahaan |
| `3201` | Laba Ditahan (Retained Earnings) | `EQUITY` | `CREDIT` | Akumulasi laba bersih periode sebelumnya |
| `4101` | Pendapatan Sewa Alat Berat | `REVENUE` | `CREDIT` | Pendapatan inti dari kontrak Hours/Monthly/Lumpsum |
| `4102` | Pendapatan Mobilisasi & Demobilisasi | `REVENUE` | `CREDIT` | Pendapatan biaya angkut alat ke/dari site |
| `4109` | Potongan / Retur Sewa (Credit Note) | `REVENUE` *(Contra)* | `DEBIT` | Pengurang pendapatan akibat Credit Note / dispute |
| `5101` | Beban Perawatan & Perbaikan (Maintenance) | `EXPENSE` | `DEBIT` | Biaya sparepart & jasa dari Maintenance WO |
| `5102` | Beban Penyusutan Alat Berat | `EXPENSE` | `DEBIT` | Depresiasi bulanan Garis Lurus (PSAK 16) |
| `5103` | Beban Operator & Mobilisasi | `EXPENSE` | `DEBIT` | Upah operator lapangan & biaya ekspedisi angkut |
| `6101` | Beban Gaji & Administrasi Kantor | `EXPENSE` | `DEBIT` | Biaya operasional kantor (via Manual Journal) |

### C. Mapping Jurnal Otomatis (Dengan Contoh Kasus Rupiah Nyata)

#### 1. Pembelian Alat Berat Baru — CAPEX (`GRN POSTED`)
*Contoh:* Beli 1 unit Excavator Komatsu PC200 seharga **Rp 1.500.000.000** + PPN 11% (**Rp 165.000.000**) = Total **Rp 1.665.000.000** (tempo 30 hari).
*Efek Sistem:* Otomatis mendaftarkan unit di `mst_equipment` dengan `acquisition_cost = 1.500.000.000` (PPN tidak masuk nilai aset jika perusahaan PKP!) + membuat jadwal depresiasi.

| Akun | Debit (Rp) | Kredit (Rp) |
| :--- | ---: | ---: |
| `1201` Aset Tetap — Alat Berat *(tag: `equipment_id`)* | 1.500.000.000 | — |
| `1104` PPN Masukan (11%) | 165.000.000 | — |
| `2101` Hutang Usaha (Vendor) | — | 1.665.000.000 |

#### 2. Pembayaran Hutang Vendor (`AP Payment POSTED`)
| Akun | Debit (Rp) | Kredit (Rp) |
| :--- | ---: | ---: |
| `2101` Hutang Usaha (Vendor) | 1.665.000.000 | — |
| `1101` Kas & Bank Operasional | — | 1.665.000.000 |

#### 3. Depresiasi Bulanan Otomatis — PSAK 16 (`Monthly Depreciation Run`)
*Rumus Garis Lurus:* `(1.500.000.000 - 10% Residu 150.000.000) / 96 bulan` = **Rp 14.062.500 / bulan**.

| Akun | Debit (Rp) | Kredit (Rp) |
| :--- | ---: | ---: |
| `5102` Beban Penyusutan Alat Berat *(tag: `equipment_id`)* | 14.062.500 | — |
| `1202` Akumulasi Penyusutan — Alat Berat *(tag: `equipment_id`)* | — | 14.062.500 |

#### 4. Penerbitan Sales Invoice Sewa Bulanan (`Invoice APPROVED`)
*Contoh:* Sewa bulanan `EXC-001` **Rp 100.000.000** + Mobilisasi **Rp 10.000.000** → DPP = **Rp 110.000.000**, PPN 11% = **Rp 12.100.000**, Total Tagihan = **Rp 122.100.000**.

| Akun | Debit (Rp) | Kredit (Rp) |
| :--- | ---: | ---: |
| `1102` Piutang Usaha (Customer) | 122.100.000 | — |
| `4101` Pendapatan Sewa Alat Berat *(tag: `equipment_id`)* | — | 100.000.000 |
| `4102` Pendapatan Mobilisasi & Demobilisasi *(tag: `equipment_id`)* | — | 10.000.000 |
| `2102` Hutang PPN Keluaran (11%) | — | 12.100.000 |

#### 5. Penerimaan Pembayaran Customer + Potongan PPh 23 (`Payment POSTED`)
*Contoh:* Customer memotong **PPh 23 (2% × DPP Rp 110.000.000 = Rp 2.200.000)** dan mentransfer bersih **Rp 119.900.000** ke rekening bank kita.

| Akun | Debit (Rp) | Kredit (Rp) |
| :--- | ---: | ---: |
| `1101` Kas & Bank Operasional | 119.900.000 | — |
| `1105` Pajak Dibayar Dimuka — PPh Pasal 23 | 2.200.000 | — |
| `1102` Piutang Usaha (Customer) | — | 122.100.000 |

#### 6. Credit Note / Koreksi Tagihan (`Credit Note APPROVED`)
*Contoh:* Koreksi *breakdown* Rp 5.000.000 + PPN 11% Rp 550.000 = Rp 5.550.000.

| Akun | Debit (Rp) | Kredit (Rp) |
| :--- | ---: | ---: |
| `4109` Potongan / Retur Sewa *(tag: `equipment_id`)* | 5.000.000 | — |
| `2102` Hutang PPN Keluaran (11%) | 550.000 | — |
| `1102` Piutang Usaha (Customer) | — | 5.550.000 |

#### 7. Pembelian Sparepart & Pemakaian di Maintenance WO — OPEX
- **Saat GRN Sparepart (Masuk Gudang) Rp 10.000.000 + PPN 11%:**
  - `Dr. 1103 Persediaan Sparepart` Rp 10.000.000 | `Dr. 1104 PPN Masukan` Rp 1.100.000 | `Cr. 2101 Hutang Usaha` Rp 11.100.000
- **Saat Sparepart Dipakai di Maintenance WO `EXC-001` (Rp 4.000.000):**
  - `Dr. 5101 Beban Perawatan & Perbaikan (tag: equipment_id)` Rp 4.000.000 | `Cr. 1103 Persediaan Sparepart` Rp 4.000.000

### D. Cara Menghasilkan Financial Reports dari Tabel `acc_journal_line`
- **Laba Rugi (Profit & Loss):** `SUM(Credit - Debit)` akun `4xxx` dikurangi `SUM(Debit - Credit)` akun `5xxx` & `6xxx` pada rentang tanggal. Tambah filter `WHERE equipment_id = :id` untuk **Laba Rugi per Unit**.
- **Neraca (Balance Sheet):** Saldo kumulatif sejak awal s.d tanggal potong untuk akun `1xxx` (Aset) = `2xxx` (Kewajiban) + `3xxx` (Ekuitas) + Laba Tahun Berjalan.
- **AR / AP Aging:** Query `bil_invoice` (`status IN ('APPROVED','PARTIALLY_PAID')`) dikelompokkan berdasarkan `CURRENT_DATE - due_date` ke bucket `Current`, `1–30`, `31–60`, `61–90`, `>90 hari`.

---

## 4. Document State Machines

| Dokumen | Alur Status | Aturan Transisi |
| :--- | :--- | :--- |
| **Quotation** | `DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `CONVERTED_TO_SO` (atau `REJECTED`/`EXPIRED`) | Approval wajib lewat `SodGuard` |
| **Sales Order** | `DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `ACTIVE` → `COMPLETED` (atau `CANCELLED`) | `APPROVED` boleh alokasi unit & generate Timesheet |
| **Mobilization** | `DRAFT` → `POSTED` | `DELIVERY_OUT` wajib lulus **K3 Hard-Gate** (SIA & SIO valid) |
| **Timesheet Summary** | `DRAFT` → `SUBMITTED` → `APPROVED` → `BILLED` | `APPROVED` bersifat *read-only* |
| **Sales Invoice** | `DRAFT` → `APPROVED` → `PARTIALLY_PAID` → `PAID` | Setelah `APPROVED` **immutable**; koreksi lewat CN/DN |
| **PR / PO** | `DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `PARTIALLY_RECEIVED` → `CLOSED` | Tiered Approval + SoD |
| **Delivery In (GRN)** | `DRAFT` → `POSTED` | Atomik: buat Asset di `mst_equipment` (CAPEX) / stok (OPEX) + Auto-Journal |
| **Accounting Period** | `OPEN` → `CLOSED` | Tidak ada jurnal baru di periode `CLOSED` |

---

## 5. Kontrak REST API Utama (Ringkasan)

Semua endpoint berada di bawah prefix `/api`, menggunakan DTO validation ketat, dan mengembalikan JSON terstandar.

| Modul | Endpoint Utama |
| :--- | :--- |
| **Auth & RBAC** | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password`, `GET /auth/invite/verify`, `POST /auth/invite/accept`, `GET/POST/PATCH/DELETE /users`, `POST /users/invite`, `POST /users/:id/resend-invite`, `POST /users/:id/reset-password`, `GET/POST/PATCH/DELETE /roles` |
| **Approval Matrix** | `GET /approvals/configs`, `PUT /approvals/configs/:module`, `GET /approvals/pending-mine`, `GET /approvals/document/:module/:documentId`, `POST /approvals/submit`, `POST /approvals/requests/:id/approve`, `POST /approvals/requests/:id/reject` |
| **Master Data** | `/equipment` (+ `/import/template`, `/import`), `/equipment-categories`, `/parties` (+ `/import/template`, `/import`), `/uoms`, `/products`, `/reference-rates` |
| **Commercial** | `GET/POST/PATCH/DELETE /quotations`, `POST /quotations/:id/{submit,approve,reject}`, `GET/PATCH /sales-orders`, `POST /sales-orders/from-quotation/:quotationId`, `POST /sales-orders/:id/confirm` |
| **Fleet Ops** | `GET/POST /allocations` (`?from=&to=`), `POST /allocations/:id/release`, `GET/POST /delivery-orders`, `POST /delivery-orders/:id/{deliver,return}` |
| **Timesheet** | `GET/PATCH/DELETE /timesheets`, `POST /timesheets/generate` *(WET only — DRY hard-blocked)*, `POST /timesheets/:id/{extend,submit,approve}` |
| **Billing** | `GET/DELETE /invoices`, `POST /invoices/generate` *(WET Timesheet + DRY `FIXED_CONTRACT` + DO Mob/Demob + Charges)*, `POST /invoices/:id/approve` |
| **Accounting** | `GET /accounting/coa`, `GET /accounting/periods`, `POST /accounting/periods/:id/toggle-status`, `GET /accounting/journals`, `GET /accounting/reports/detail-revenue` (+ `/export`) |

---

## 6. Alur UI Khusus: Quotation & Sales Order Sheet Layout + Slide Panel `Reference Rate` → Timesheet

1. **Standar Layout Document Sheet (Quotation & Sales Order):**
   - **Header Sheet:** Nomor dokumen besar di kiri (`QT/YYYY/MM/XXXX` / `SO/YYYY/MM/XXXX`), dan **Smart Stat Buttons** (`Invoices`, `Delivery`, `Timesheet`) + tombol aktif **`Reference Rate`** di kanan atas.
   - **2-Column Structured Metadata:** Kiri (`Customer` + blok alamat & NPWP otomatis, `PIC Name`, `Project` + Site, `Sales Order Reference`); Kanan (`Pricelist`, `Quotation Date`, `Expiration Date`, `Payment Term`, `Working Type`, `Budget Hours`, `Budget IDR`).
   - **5-Tab Notebook:**
     1. **`Equipment and Period`:** Tabel `Sequence`, `Equipment Type`, `Capacity`, `Start Date`, `Ending Date`, `Rigger`, `Helper`, `Steel Plate`, `Status` (mis. `Depnaker`), lengkap dengan tombol **`Sync ke Order Lines`**.
     2. **`Order Lines`:** Baris harga per item (`Category`, `Specific Unit`, `MoM`: `HOURS`/`MONTHLY`/`LUMPSUM`, `Std Hrs/Mo`, `Qty`, `Duration`, `Unit Rate`, `Mob/Demob`, tombol **`Pick Reference Rate`**) + ringkasan Subtotal, Diskon, DPP, PPN %, dan Grand Total (IDR).
     3. **`Responsibility`:** Matriks pembagian tanggung jawab **Owner vs Customer vs Shared** (Operator, BBM, Mob/Demob, Akomodasi, Keamanan, Maintenance, Asuransi).
     4. **`Condition`:** Syarat & ketentuan penawaran/kontrak (*Terms & Conditions*).
     5. **`Other Information`:** Konfigurasi **Working Hours** (`Morning`, `Afternoon`, `Evening`, `Minimal Working Hours`, `Start/End Working Hours`), **UoM & Multiplier** (`mst_uom` + `Charge Rule`: `ACTUAL_HOURS` / `MIN_CHARGE_GUARANTEE` / `FIXED`), **4 Split Hourly Rates** (`Equipment Rate`, `Equipment OT Rate`, `Operator Rate`, `Operator OT Rate` dengan live preview `Combined Normal/OT Rate`), serta metadata audit (`Created By`, `Confirmed By`, `Confirmed At`).
2. **Slide-Over Panel `Reference Rate`:** Mengklik tombol **`Reference Rate`** membuka *slide-over panel* dari kanan ke kiri yang menampilkan katalog tarif per kategori alat (`Hours`, `Monthly` mis. `200 hrs/month`, `Lumpsum`, *Overtime*, *Mob/Demob*). Klik **Apply** otomatis mengisi nilai ke baris `Order Lines`.
3. **Generate Timesheet dari DO + SO:** Setelah modul **Mobilization / Delivery Order (`DO`)** aktif, Timesheet dibuat dari `DO` + `SO` (`WET` only — `DRY` ditolak di UI & API) — otomatis mewarisi seluruh parameter `Other Information` & 4 Split Rates. Fase 1 menggunakan deteksi otomatis hari **Minggu = Overtime**; Fase 2 menambahkan `Day Type` (`HOLIDAY`/`STANDBY`/`BREAKDOWN_INTERNAL`) dengan potongan otomatis jam breakdown alat internal pada kontrak Min-Charge.

---

## 7. Skema Tabel RBAC (`sys_role`, `sys_role_permission`, `sys_user`)

- **`sys_role`:** Menyimpan peran dinamis (`code` unik, `name`, `description`, `is_system`, `is_active`). 5 preset awal (`SUPER_ADMIN`, `MARKETING_SALES`, `FLEET_OPS`, `FINANCE_BILLING`, `EXECUTIVE_VIEWER`) di-seed otomatis secara idempoten.
- **`sys_role_permission`:** Matriks hak akses granular (`role_id`, `module`, `action`) dengan constraint unik `(role_id, module, action)`.
- **`sys_user`:** Menyimpan identitas user (`full_name`, `email` unik, `password_hash` scrypt, `job_title`, `department`, `role_id`, `status`: `ACTIVE`/`INVITED`/`INACTIVE`, `invite_token_hash` SHA-256, `invite_expires_at`, `invited_by`, `last_login_at`, `deleted_at`).
- **Konfigurasi SMTP (`apps/api/.env`):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `APP_WEB_URL`, dan `JWT_SECRET`.
- **Skema Approval Matrix (`sys_approval_config`, `sys_approval_config_step`, `sys_approval_request`, `sys_approval_request_step`):** Konfigurasi berjenjang decoupled per modul (`QUOTATION`, `SALES_ORDER`, `DELIVERY_ORDER`, `TIMESHEET`, `INVOICE`) dengan snapshot request per submit, `allow_self_approval` toggle (SoD), dan hard-guard integrasi di `DeliveryOrderService.markDelivered()` serta service approve/confirm 4 modul lainnya.
