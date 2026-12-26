# spec.md — Product Requirements & Functional Specification
# ApexFleet RMS (End-to-End Heavy Equipment Rental ERP)

> Dokumen ini merinci spesifikasi fungsional dan non-fungsional untuk seluruh modul **ApexFleet RMS**, mulai dari **Master Data**, **Order-to-Cash (Quotation → SO → Mobilization → Timesheet → Billing)**, **Dual-Track Supply Chain (PR → PO → Delivery In → Asset/Inventory)**, hingga **Standalone Accounting & Financial Reporting**.

---

## 1. Persona & Hak Akses (RBAC Matrix)

| Role | Tanggung Jawab Utama | Hak Approval & Batasan SoD |
| :--- | :--- | :--- |
| **Super Admin** | Konfigurasi sistem, user, role, CoA, tarif pajak | Mengelola sistem (tetap tunduk pada SoD untuk dokumen finansial) |
| **Sales / Commercial** | Membuat Quotation, mengelola Customer, membuat Sales Order & Reference Rate | Membuat dokumen komersial (tidak boleh approve Quotation/SO miliknya) |
| **Commercial Manager** | Menyetujui Quotation (diskon/nilai tier) & Sales Order | Approve Quotation & SO Tier 1–2 |
| **Fleet Operations** | Alokasi unit, Mobilization (Delivery Out / Return In), generate Timesheet Summary | Eksekusi operasional & verifikasi BAST/Timesheet |
| **Procurement** | Membuat Purchase Request (PR), mengelola Vendor, menerbitkan PO, menerima Delivery In (GRN) | Membuat PR/PO (tidak boleh approve PO miliknya) |
| **Workshop / Maintenance** | Mengelola Work Order (WO), permintaan sparepart (PR OPEX), update Hour Meter & SIA | Eksekusi perbaikan & serah terima unit siap pakai |
| **Finance & Accounting** | Menerbitkan Invoice, mencatat pembayaran & PPh 23, mengelola CoA, Jurnal, Depresiasi, Period Lock, Laporan Keuangan | Approve Invoice, Post Journal, Close Accounting Period |
| **Management / VP** | Executive Dashboard, ROI per unit, Laporan Keuangan, Approval Tier tertinggi | Approve PO CAPEX & SO nilai besar |

---

## 2. Spesifikasi Modul Fungsional

### Modul 1 — Master Data & Equipment 360° *(Fondasi Sudah Live)*
- **FR-MST-01 (Equipment Categories):** CRUD kategori alat (Nama unik + Foto via upload JPG/PNG/WebP atau URL). Perubahan foto/nama kategori otomatis tersinkronisasi ke seluruh kartu Equipment Master. Kategori yang masih dipakai unit aktif tidak dapat dihapus.
- **FR-MST-02 (Equipment Master 360°):** CRUD unit alat berat dengan **Capacity** (mis. `20t`, `50t`, `80t`, `24m³`), soft delete (`deleted_at`), optimistic locking (`version`), detail 360° (Slide Drawer cepat + Full-Page 2-Kolom Manage View), SIA/SILO expiry tracking & renew, Equipment Lifecycle Timeline, dan Document Vault.
- **FR-MST-03 (Party Master — Customer Credit Segmentation & Vendor Specialization):** Data perusahaan (`CUSTOMER` / `VENDOR` / `BOTH`), NPWP, alamat penagihan, PIC, Payment Terms (`NET 30`), Credit Limit (IDR):
  - **Customer Credit Segmentation (Hybrid):** `creditTier` (`TIER_A_EXCELLENT`, `TIER_B_GOOD`, `TIER_C_WATCHLIST`, `CREDIT_HOLD`), `paymentScore` (0–100), `avgPaymentDelayDays`, `creditHold`. Sebelum Billing live diset manual + peringatan/blokir otomatis di Quotation/SO; setelah Billing live terhitung otomatis dari histori `bil_invoice` vs `bil_payment`.
  - **Vendor Specialization & Scorecard:** `vendorSpecializations` (tags kategori suplai mis. `Heavy Equipment Dealer`, `Hydraulic Parts`, `Undercarriage`) + skor otomatis dari histori PO & GRN (`priceScore`, `onTimeDeliveryRate`, `qualityPassRate`) untuk rekomendasi vendor saat PR → PO.
- **FR-MST-04 (Operator Master):** Data operator alat berat untuk skema *Wet Rental*, termasuk nomor **SIO (Surat Izin Operator)** dan tanggal berlaku.
- **FR-MST-05 (Reference Rate Master):** Standar tarif sewa per kategori alat & skema kontrak (`Hours`, `Lumpsum`, `Monthly`), kuota jam standar bulanan (mis. `200 hours/month`), tarif *overtime* per jam, tarif *standby*, dan biaya mob/demob default.
- **FR-MST-06 (Master Unit of Measure — `mst_uom`):** Master data satuan penagihan dinamis seperti Odoo (`code`, `name`, `billingBasis`: `HOURLY_TIMESHEET` | `MONTHLY_MIN_HOURS` | `FIXED_MONTHLY` | `LUMPSUM`, `hoursMultiplier` mis. `1`, `8`, `175`, `200`, `requiresTimesheet`, dan `defaultChargeRule`: `ACTUAL_HOURS` | `MIN_CHARGE_GUARANTEE` | `FIXED`). Memungkinkan penambahan skema kontrak baru lewat Master Data tanpa ubah kode.
- **FR-MST-07 (Master Product / Service Catalog — `mst_product`):** Master produk/jasa terpusat dengan mapping **Income Account CoA** (`4101`, `4102`, `4104`, `4105`), `productRole` (`EQUIPMENT_RENTAL`, `EQUIPMENT_OT`, `OPERATOR_RATE`, `OPERATOR_OT`, `MOB_DEMOB`, `ADDITIONAL_CHARGE`), default UoM, serta flag pajak **`isPpnApplicable`** & **`isPph23Object`** agar Billing & Auto-Journal berjalan otomatis tanpa *hardcode*.

---

### Modul 2 — CRM Pipeline & Commercial (`Lead Forecast`, `Quotation`, `Sales Order`)
- **FR-CRM-01 (Sales & Marketing Pipeline + Demand Forecast):**
  - Sumber lead: **`WEBSITE_INQUIRY`** (API/webhook form website) dan **`MARKETING_FIELD_VISIT`** (kunjungan proyek lapangan).
  - Stage pipeline: `LEAD` → `SITE_VISIT` → `QUOTATION_SENT` → `NEGOTIATION` → `WON` / `LOST` + `winProbability (%)`.
  - Menyimpan target `categoryId`, `capacity`, `qty`, `estimatedStartDate`, dan `estimatedDuration` → menghasilkan **Weighted Demand Forecast vs Available Fleet Capacity**.
- **FR-COM-01 (Quotation / Penawaran Harga — 5-Tab Document Sheet + Additional Charges):**
  - Menggunakan layout *Enterprise Document Sheet* 2 kolom (Kiri: Customer + alamat, NPWP, & **Credit Tier Warning/Hold Banner**, PIC Name, Project & Site, Sales Order Reference; Kanan: Pricelist, Quotation Date, Expiration Date, Payment Term, Working Type, Budget Hours, Budget IDR) dilengkapi *Smart Stat Buttons* (`Invoices`, `Delivery`, `Timesheet`) dan tombol **Reference Rate** (membuka slide-over panel).
  - **Pemisahan Equipment Lines vs Additional Charges:**
    - **Equipment Order Lines (`com_quotation_item`):** Menandai aturan billing berdasarkan skema: **`WET` (`requiresTimesheet = true`)** wajib melalui Timesheet Summary; **`DRY` (`requiresTimesheet = false`)** ditagih lumpsum/fixed monthly sesuai kontrak tanpa Timesheet.
    - **Additional Charges (`com_quotation_charge`):** Tabel terpisah khusus biaya tambahan non-alat: **`MANPOWER`** (Rigger, Helper, Extra Operator), **`MESS_OPERATOR`**, **`STEEL_PLATE`**, **`MOB_DEMOB`**, dan **`OTHER`**. Tergabung otomatis dalam Subtotal, DPP, PPN 11%, dan Grand Total.
  - Memiliki 5 Tab Notebook: **`Equipment and Period`**, **`Order Lines`** (Equipment Lines + Additional Charges), **`Responsibility`**, **`Condition`**, dan **`Other Information`**.
  - Workflow approval (`DRAFT` → `PENDING_APPROVAL` → `APPROVED` / `REJECTED`) + Print Preview resmi + tombol **Convert to Sales Order** saat `APPROVED`.
- **FR-COM-02 (Sales Order / Kontrak Sewa — 4 Split Rates & Working Hours Formula):**
  - Dibuat dari Quotation `APPROVED` dengan mempertahankan **nomor dokumen yang sama** (`soNo === quotationNo`) untuk traceability penuh hingga Delivery, Timesheet, dan Invoice.
  - **Tab `Other Information` (Sumber Parameter Rumus Timesheet):**
    - **Working Hours:** `Morning` (default `4`), `Afternoon` (default `4`), `Evening` (default `0`), `Minimal Working Hours` (default `8.00`), `Start Working Hours` (`08:00 AM`), `End Working Hours` (`04:00 PM`).
    - **UoM & Reference Rate Multiplier:** Memilih satuan dari `mst_uom` (auto-fill `Multiplier` mis. `200` / `175` / `8` / `1` & `Charge Rule`: `ACTUAL_HOURS` vs `MIN_CHARGE_GUARANTEE` vs `FIXED`).
    - **4 Split Hourly Rates:** `Equipment Rate`, `Equipment OT Rate`, `Operator Rate`, `Operator OT Rate` (`Combined Normal = EqRate + OpRate`; `Combined OT = EqOtRate + OpOtRate`). Dapat dihitung otomatis dari `Contract Price ÷ Multiplier`, dan khusus `DRY` otomatis mengunci `Operator Rate = 0`.
  - **Slide Panel `Reference Rate`:** Menerapkan katalog tarif acuan ke baris `Order Lines`.
  - Setelah SO di-**Confirm**, sistem memvalidasi `creditHold` customer dan meng-upgrade reservasi secara atomik menjadi `HARD_BOOKING` pada `ops_equipment_allocation`.

---

### Modul 3 — Fleet Operations (`Mobilization: Delivery & Return` + `Charge Option` 50%/50%)
- **FR-OPS-01 (Mobilization — Delivery Out `DO`):**
  - Dokumen pengiriman unit dari Yard ke Site Proyek mengacu pada Sales Order (`CONFIRMED`) dan **`Sequence` alat spesifik**.
  - **K3 Hard-Gate:** Sistem otomatis memblokir `Delivery Out` jika sertifikat **SIA/SILO** unit berstatus *expired*.
  - Mencatat tanggal kirim, nama supir/ekspedisi, nomor BAST Out, **Hour Meter (HM) Awal**, nama operator (jika `WET`), dan mengubah status unit di `mst_equipment` menjadi `ON_RENTAL` secara atomik.
  - **Charge Option — Mobilization (PSAK 72):** Checkbox `Charge Mobilization` + persentase (default `50%`, dapat di-override mis. `100%` atau `0%`, dengan validasi `Mob% + Demob% ≤ 100%`). Saat DO berstatus `DELIVERED`, sistem otomatis mengakui **Billable Mobilization Milestone** (mis. 50% × Rp 100jt = Rp 50jt, CoA `4102`, status `MOB_RECOGNIZED`) siap ditagihkan ke Invoice.
- **FR-OPS-02 (Demobilization — Return In `DO`):**
  - Dokumen penarikan unit kembali dari Site ke Yard (atau langsung ke Workshop jika rusak).
  - Mencatat tanggal kembali, **Hour Meter (HM) Akhir**, nomor BAST In, kondisi unit (`GOOD` → `AVAILABLE`, `NEEDS_REPAIR` → `UNDER_REPAIR`), update `hourMeter`, dan melepaskan *lock* alokasi.
  - **Charge Option — Demobilization (PSAK 72):** Jika `Charge Demobilization` aktif, saat DO berstatus `RETURNED`, sistem otomatis mengakui sisa persentase (default `50%` = Rp 50jt, status `FULLY_RECOGNIZED`).

---

### Modul 4 — Timesheet Summary *(Menunggu Modul Mobilization / Delivery Order `DO`)*
- **FR-TS-01 (Generate Timesheet dari Delivery Order `DO` + Sales Order `SO`):**
  - Timesheet hanya dapat dibuat setelah unit dimobilisasi melalui **Delivery Order (`DO`)** dari SO `CONFIRMED` bertipe `WET`.
  - Sistem otomatis menarik parameter dari tab `Other Information` SO: **Working Hours** (`Morning`/`Afternoon`/`Evening`/`Min Working Hours`), **UoM & Multiplier**, **Charge Rule**, dan **4 Split Hourly Rates** (`Equipment Rate`, `Equipment OT Rate`, `Operator Rate`, `Operator OT Rate`), serta auto-generate baris harian dari `Start Date` s.d `End Date`.
  - **Aturan Baris Harian — Fase 1 (MVP Go-Live):** Auto-deteksi hari **Minggu** (highlight merah, seluruh jam kerja hari Minggu langsung masuk kolom `Overtime`); Senin–Sabtu menggunakan batas normal `Morning + Afternoon + Evening = Minimal Working Hours`.
  - **Rumus Tagihan Deterministik:**
    - `ACTUAL_HOURS`: `Amount Normal = Total Normal × (EqRate + OpRate)`, `Amount OT = Total OT × (EqOtRate + OpOtRate)`.
    - `MIN_CHARGE_GUARANTEE`: `Billable Normal = MAX(Total Normal, UoM.hoursMultiplier)` + `Total OT × (EqOtRate + OpOtRate)`.
    - `FIXED_MONTHLY` / `LUMPSUM`: `Qty × Contract Unit Price` (tanpa Timesheet).
- **FR-TS-02 (Enhancement Fase 2 — Day Type, Hari Libur Nasional & Breakdown Deduction):**
  - Penambahan pilihan `Day Type` per baris harian (`WORKING` | `HOLIDAY` | `STANDBY` | `BREAKDOWN_INTERNAL`). Pada kontrak `MIN_CHARGE_GUARANTEE`, jam `BREAKDOWN_INTERNAL` otomatis mengurangi target `Minimum Hours` (`Effective Min = Multiplier - Breakdown Hours`) agar adil bagi customer.
- **FR-TS-03 (Approval Timesheet):**
  - Setelah Timesheet berstatus `APPROVED`, data terkunci (*read-only*) dan siap di-convert menjadi **Sales Invoice**.
- **FR-TS-04 (Future Backlog — Pemisahan Jam Equipment vs Operator per Baris Harian):**
  - **Latar Belakang Kasus:** Di lapangan dapat terjadi alat tetap beroperasi penuh sesuai kontrak, tetapi **operator internal sakit/izin/absen** (misal selama 7 hari) dan sementara dioperasikan oleh operator proyek milik client sehingga client tidak mau dikenakan biaya operator (`4104`) pada hari-hari tersebut. Sebaliknya, dapat pula terjadi alat *breakdown* (`0 jam`) namun operator tetap *standby* di proyek.
  - **Solusi Desain (`ops_timesheet_daily_line`):**
    - Input jam kerja utama tetap 1 set (`Morning`, `Afternoon`, `Evening`, `OT`) agar UX admin tetap cepat.
    - Tambahkan kolom **`operatorStatus`** per tanggal (`PRESENT` | `ABSENT_CLIENT_OP` | `CUSTOM`) + field tersimpan `opNormalHours` & `opOvertimeHours`:
      - `PRESENT` (default): `opNormal = eqNormal`, `opOt = eqOt`.
      - `ABSENT_CLIENT_OP`: `eqNormal` & `eqOt` tetap ditagihkan ke `4101`, sedangkan `opNormal = 0` & `opOt = 0` (`4104 = Rp 0`).
      - `CUSTOM`: override manual `opNormal` & `opOt` untuk kasus kehadiran parsial atau alat *breakdown* namun operator *standby*.
    - **Dampak Rumus `MIN_CHARGE_GUARANTEE` (Formula 1):**
      - Equipment (`4101`): tetap `MAX(totalEqNormal, minChargeHours)`.
      - Operator (`4104`): batas Minimum Charge otomatis dipotong jam absen operator (`effectiveOpMinCharge = MAX(0, minChargeHours - absentOperatorHours)`), sehingga client tidak dipaksa membayar jam operator yang sakit/absen.
    - **Dampak Accounting & Print Preview:** Cross-period revenue split PSAK 72 (`4101` vs `4104`) otomatis mengikuti jam aktual masing-masing per tanggal, dan Print Preview Timesheet menampilkan badge tanggal `Absent / Client Op` serta ringkasan terpisah Total Jam Equipment vs Total Jam Operator.

---

### Modul 5 — Billing (`Invoice`, `Credit/Debit Note`, `Payment`)
- **FR-BIL-01 (Deterministic Billing Engine):**
  - Generate **Sales Invoice** dari 1 atau beberapa Timesheet Summary `APPROVED` (atau dari item `LUMPSUM` / Mob-Demob pada SO).
  - Rumus kalkulasi deterministik (tercatat jelas di rincian invoice):
    - `HOURS`: `MAX(actual_hours, min_charge_hours) × hourly_rate`
    - `MONTHLY`: `monthly_rate + (overtime_hours × overtime_rate) - breakdown_deduction`
    - `LUMPSUM`: `lumpsum_amount × progress_percentage`
  - **Pajak Indonesia:**
    - `DPP (Subtotal)` = Total sewa + Mob/Demob − Diskon.
    - `PPN` = `DPP × tax_rate` (default `11%`, configurable di pengaturan pajak).
    - `Total Tagihan (Gross Invoice)` = `DPP + PPN`.
    - `Estimasi PPh 23` = `DPP × 2%` (informasi potongan pajak yang akan dipotong customer saat pembayaran).
- **FR-BIL-02 (Immutable Invoice & Auto-Journal):**
  - Saat Invoice berubah status menjadi `APPROVED`:
    1. Nomor invoice resmi terbit (format `INV/YYYY/MM/XXXX`) dan dokumen menjadi **immutable**.
    2. Saldo Piutang Usaha (AR) bertambah.
    3. Sistem otomatis memposting **Jurnal Pengakuan Pendapatan & PPN Keluaran** ke General Ledger.
- **FR-BIL-03 (Credit Note & Debit Note):**
  - Koreksi pasca-tagih (salah jam, *dispute* customer, *late timesheet*) wajib diterbitkan sebagai `CREDIT_NOTE` (pengurang piutang) atau `DEBIT_NOTE` (penambah piutang) pada periode akuntansi yang sedang `OPEN`, lengkap dengan jurnal penyesuaian otomatis.
- **FR-BIL-04 (Customer Payment Receipt + PPh 23):**
  - Mencatat pelunasan penuh atau parsial (cicilan) terhadap satu/beberapa Invoice.
  - Mendukung input **Potongan PPh Pasal 23 (2%)** + nomor Bukti Potong Unifikasi, sehingga uang kas masuk ke Bank + Piutang PPh 23 (Pajak Dibayar Dimuka) melunasi 100% Piutang Usaha.
- **FR-BIL-05 (Future Backlog — DRY Fixed / Lumpsum Direct Billing tanpa Timesheet):**
  - Untuk kontrak `DRY` (tanpa operator), penagihan melewati modul Timesheet dan langsung di-generate di **Sales Invoice** dari **Sales Order (`DRY`) + Delivery Order (`DELIVERED`/`RETURNED`)** sebagai *Proof of Delivery* (PSAK 72).
  - User memilih `Billing Period (Start Date – End Date)` di modal Generate Invoice; sistem memvalidasi *anti double-billing* per periode & otomatis memecah `Revenue Recognition Schedule` lintas bulan secara **100% prorata hari kalender**.

---

### Modul 6 — Supply Chain & Asset Onboarding (`PR` → `PO` → `Delivery In` → `Asset`)
- **FR-PRC-01 (Purchase Request — PR):**
  - Mendukung 2 jalur (*Dual-Track*):
    - `CAPEX_EQUIPMENT`: Pengajuan pembelian unit alat berat baru (memilih **Equipment Category**, estimasi spesifikasi, harga perkiraan, alasan bisnis).
    - `OPEX_SPAREPART`: Pengajuan pembelian sparepart/consumable/jasa (dapat ditautkan ke `Maintenance Work Order` atau stok gudang).
  - Wajib melalui approval berjenjang + SoD sebelum bisa dibuatkan PO.
- **FR-PRC-02 (Purchase Order — PO + Smart Vendor Recommendation):**
  - Dibuat dari satu atau beberapa PR `APPROVED`, memilih Vendor (`mst_party`), harga deal, PPN Masukan (default 11%), dan syarat pembayaran (`Payment Terms`).
  - **Smart Vendor Insight Panel:** Saat membuka PR `APPROVED`, sistem merekomendasikan Top 3 Vendor berdasarkan kecocokan `vendorSpecializations`, histori harga terkompetitif untuk item/kategori terkait, tingkat ketepatan pengiriman GRN (`onTimeDeliveryRate`), dan kualitas barang (`qualityPassRate`).
  - Memerlukan *Tiered Approval* sesuai total nilai PO (PO CAPEX nilai besar wajib disetujui Management/VP).
- **FR-PRC-03 (Delivery In / Goods Receipt Note — GRN):**
  - Pencatatan penerimaan barang fisik dari Vendor (mendukung penerimaan parsial untuk multi-unit/sparepart).
  - **Alur Otomatis CAPEX → Fixed Asset:**
    - Saat GRN untuk PO `CAPEX_EQUIPMENT` dikonfirmasi (`POSTED`), user mengisi **Kode Unit, Serial Number, Model, Lokasi Yard, Umur Ekonomis (default 96 bulan / 8 tahun), dan Nilai Residu (default 10%)**.
    - Sistem secara atomik:
      1. Membuat record baru di **`mst_equipment`** (langsung tampil di Equipment Master 360° dengan foto kategori otomatis & status `AVAILABLE`).
      2. Membuat milestone pertama **`Commissioning / Acquisition`** di Equipment Lifecycle.
      3. Membuat jadwal **Depresiasi Aset Tetap (Straight-Line)** bulanan.
      4. Memposting **Jurnal Perolehan Aset Tetap** (`Dr. Aset Tetap Alat Berat`, `Dr. PPN Masukan` / `Cr. Hutang Usaha`).
  - **Alur Otomatis OPEX → Inventory / Maintenance WO:**
    - Saat GRN untuk PO `OPEX_SPAREPART` dikonfirmasi: menambah stok sparepart atau langsung membebankan biaya ke `Maintenance Work Order` terkait + memposting **Jurnal Persediaan / Beban Perbaikan**.
- **FR-PRC-04 (Vendor Bill / AP Payment):**
  - Mencocokkan PO + GRN + Tagihan Vendor (*3-Way Matching*) lalu mencatat pembayaran ke Vendor (mengurangi Kas/Bank & melunasi Hutang Usaha).

---

### Modul 7 — Standalone Built-in Accounting & Financial Reporting
- **FR-ACC-01 (Chart of Accounts — CoA):** Daftar akun terstruktur 5 kelompok standar PSAK (`1-xxxx Aset`, `2-xxxx Kewajiban`, `3-xxxx Ekuitas`, `4-xxxx Pendapatan`, `5-xxxx Beban Pokok / Operasional`, `6-xxxx Beban Administrasi & Umum`).
- **FR-ACC-02 (Auto-Journal & Manual Journal):**
  - 95% jurnal tercipta otomatis dari modul Billing, Payment, Procurement/GRN, dan Depresiasi Bulanan.
  - Tersedia form **Manual Journal** (untuk biaya listrik, gaji kantor, setoran modal, penyesuaian) dengan validasi ketat `Total Debit === Total Kredit` dan persetujuan SoD.
- **FR-ACC-03 (Automated Monthly Depreciation — PSAK 16):**
  - Job/aksi bulanan **Run Depreciation** menghitung penyusutan tiap unit aktif (`(Nilai Perolehan - Nilai Residu) / Umur Ekonomis Bulan`) dan memposting jurnal depresiasi otomatis tanpa duplikasi per periode.
- **FR-ACC-04 (Accounting Period Lock):**
  - Finance dapat mengunci periode bulanan (`OPEN` → `CLOSED`). Transaksi/jurnal pada tanggal periode `CLOSED` ditolak otomatis oleh sistem.
- **FR-ACC-05 (Financial Reports):**
  1. **Jurnal Umum & Buku Besar (General Ledger)** — filter akun & rentang tanggal.
  2. **Neraca Saldo (Trial Balance)** — verifikasi keseimbangan seluruh akun.
  3. **Laporan Laba Rugi (Profit & Loss)** — konsolidasi perusahaan **dan** *breakdown* per Unit Alat / Proyek (untuk keputusan ROI: *Buy More / Keep / Dispose*).
  4. **Neraca (Balance Sheet)** — Aset = Kewajiban + Ekuitas (termasuk Nilai Buku Bersih alat berat setelah akumulasi penyusutan).
  5. **Laporan Arus Kas (Cash Flow Statement)** — arus kas operasional, investasi (pembelian alat), dan pendanaan.
  6. **AR Aging & AP Aging** — umur piutang customer & hutang vendor (`Current`, `1–30`, `31–60`, `61–90`, `>90 hari`).
  7. **Detail Revenue Report (Odoo Parity — `FR-ACC-06`):**
     - Pop-up modal filter periode penarikan (preset cepat `1 FY: 1 Apr – 31 Mar`, `Current Month`, `Quarter`, `Custom Date Range`, filter Customer & Billing Status).
     - Sumber baris: `DO` (`DELIVERED`/`RETURNED` yang memiliki Mob/Demob), `CS` (Additional Charges SO `CONFIRMED`/`ACTIVE`/`COMPLETED`), dan `TS` (`APPROVED`/`BILLED`) dengan kriteria **Overlap Periode** (`[Start..End]` transaksi atau `issueDate` invoice bersinggungan dengan periode tarikan).
     - Urut per Customer Name (nomor urut `NO.` per Customer) → `DO` → `CS` → `TS`. Kolom lengkap 1:1 format Odoo: Identitas (`Sales PIC`, `Project`, `Quotation No`, `PO Client No`, `Eq Type`, `Eq Code`), `Period (Start–End)`, `Amount` (`MOB`, `DEMOB`, `RENTAL` Equipment/Operator, `OVERTIME` Equipment/Operator), `Kategori` (`Non Double Rental`, `Double Rental`, `Service`, `Other`, `Total`), `Billing & Aging` (`Invoice No`, `Invoice Date`, `Amount Invoice` [DPP dari Invoice `APPROVED`/`PARTIALLY_PAID`/`PAID`], `Unbilled Receivable` per baris, `Due Date to Bill`, `T/S Aging`), dan kolom **Revenue Bulanan Dinamis** (`Last Period`, bulan-bulan dalam rentang, `Unearned Income`) memakai prorata hari kalender murni `[Start..End]` untuk `TS` serta tanggal Delivery/Return untuk `MOB`/`DEMOB`.
     - Output: Interactive Web Preview Table + Export Excel (`.xlsx`) berformat 3-tier merged headers, warna, dan formula `=SUM(...)`.
- **FR-ACC-07 (Accounting Governance Roadmap — Rekomendasi POV Akuntan Fase Berikutnya):**
  1. **Rekonsiliasi Metode Pengakuan (Calendar Prorata vs GL PSAK 72 Aktual):** Tambahkan toggle basis pengakuan (`Calendar Prorata (Odoo)` vs `GL Schedule PSAK 72`) dan widget **GL Reconciliation Check** yang membandingkan total bulanan Detail Revenue terhadap saldo Buku Besar akun `4101–4105`.
  2. **Prior-Period Unbilled Carry-Over (`1106` Tie-Out):** Tambahkan opsi *"Include Prior-Period Unbilled Carry-Over"* agar seluruh `TS`/`DO` tahun buku sebelumnya yang belum difakturkan ikut ditarik sehingga total `Unbilled Receivable` klop 100% dengan akun Neraca `1106 Unbilled Revenue`.
  3. **Month-End Accrual & Auto-Reversal Journal:** Saat tutup buku bulanan (`Period Lock`), transaksi `Unbilled` otomatis membentuk jurnal akrual (`Dr 1106 Unbilled Revenue / Cr 4101–4104 Revenue`) dan otomatis terbalik (*auto-reversal*) pada tanggal 1 bulan berikutnya saat Invoice resmi terbit.
  4. **Klasifikasi Unit `OWNED` vs `SUB_RENT` (`Double Rental`) & Gross Margin:** Menambahkan field `ownershipType` di `mst_equipment` + tautan Vendor PO Sub-Rent untuk menghidupkan kolom `Double Rental` dan menghitung Gross Profit per unit sub-rent.
  5. **Period-End Frozen Snapshot (Audit Trail):** Menyimpan snapshot historis Detail Revenue secara permanen saat `AccPeriod` dikunci (`CLOSED`) agar angka audit eksternal tidak pernah bergeser.

---

### Modul 8 — Identity, Authentication & Role-Based Access Control (RBAC)
- **FR-AUTH-01 (Authentication & Session Security):**
  - Login menggunakan Email + Password (password di-hash menggunakan `scrypt` + random salt per user; token JWT HS256 24 jam via `Authorization: Bearer`).
  - Global `JwtAuthGuard` melindungi seluruh endpoint API (kecuali `@Public()` untuk `login`, `invite/verify`, dan `invite/accept`).
  - Fitur **My Profile & Change Password** bagi setiap user yang sedang login, serta **Sign Out** aktif pada `TopHeader`.
- **FR-AUTH-02 (User Management & Email Invite via SMTP):**
  - Manajemen akun (`sys_user`) dengan status `ACTIVE`, `INVITED`, dan `INACTIVE`.
  - Mendukung 2 alur pembuatan akun:
    1. **Invite User via Email (SMTP Wajib):** Sistem memvalidasi kredensial SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) di `apps/api/.env`, membuat token aktivasi kriptografis (SHA-256 hash, berlaku 72 jam), dan mengirim email undangan menuju halaman `/accept-invite?token=...` agar user menetapkan passwordnya sendiri. Mendukung aksi **Resend Invite**.
    2. **Create User Langsung:** Admin menetapkan email + password awal sehingga akun langsung berstatus `ACTIVE`.
  - Dilengkapi **Admin Reset Password**, edit profil/role, toggle aktif/nonaktif, dan **Anti-Lockout Guard** (mencegah penghapusan/penonaktifan/perubahan role Super Admin aktif terakhir).
- **FR-AUTH-03 (Dynamic Roles & Permission Matrix):**
  - Manajemen Role (`sys_role` + `sys_role_permission`) dengan 5 Role Preset bawaan (*Segregation of Duties*): `SUPER_ADMIN`, `MARKETING_SALES`, `FLEET_OPS`, `FINANCE_BILLING`, dan `EXECUTIVE_VIEWER`.
  - Super Admin dapat membuat Custom Role (opsional kloning izin) dan mencentang-ubah matriks izin per modul (`VIEW`, `CREATE`, `EDIT`, `DELETE`, `APPROVE`) secara dinamis; perubahan langsung berlaku di API & UI.
- **FR-AUTH-04 (End-to-End Enforcement & Actor Audit Trail):**
  - **Backend:** Global `PermissionsGuard` (`@RequirePermission(module, action)`) di seluruh 14 controller domain + decorator `@CurrentUser()` otomatis mengisi `createdBy`, `confirmedBy`, `approvedBy`, dan `closedBy` pada transaksi Quotation, SO, DO, Timesheet, Invoice, dan Period Lock.
  - **Frontend:** Sidebar otomatis menyembunyikan modul tanpa izin `VIEW`; resource fetcher hanya menarik data yang diizinkan; tombol aksi sensitif (`Create`, `Approve`, `Delete`, `Close Period`) otomatis disembunyikan bila tidak memiliki izin.
- **FR-AUTH-05 (Customizable Multi-Level Approval Matrix — 5 Modul):**
  - Konfigurasi berjenjang (`Step 1 → Step 2 → Step N`, tanpa threshold nominal) yang dapat dikustomisasi Admin melalui Tab ke-3 **Approval Matrix** pada halaman **Users & Access Control** untuk 5 modul: `QUOTATION`, `SALES_ORDER`, `DELIVERY_ORDER`, `TIMESHEET`, dan `INVOICE`.
  - Tiap modul memiliki toggle `isActive` *(default `OFF` — fallback mulus ke 1-step RBAC biasa)* dan toggle `allowSelfApproval` *(default `OFF` = Segregation of Duties ketat)*. Approver tiap step dapat dipilih berdasarkan **Role** atau **Specific User** dan urutannya dapat digeser naik/turun.
  - **Audit-Safe Snapshot:** Saat dokumen di-submit, seluruh urutan step disimpan sebagai snapshot di `sys_approval_request` & `sys_approval_request_step` sehingga perubahan Matrix tidak mengganggu dokumen yang sedang `PENDING`.
  - **Aksi Final Otomatis & Hard-Guard:** Step terakhir yang disetujui otomatis mengeksekusi aksi final modul (`Approve Quotation`, `Confirm SO + Hard Book`, membuka kunci `Mark Delivered` pada DO, `Approve Timesheet`, dan `Approve Invoice + Auto-Journal GL`). Penolakan (`Reject`, wajib alasan) mengembalikan dokumen untuk direvisi.
  - **Notifikasi Bell TopHeader:** Dokumen pada step aktif yang menunggu giliran user yang login otomatis muncul pada dropdown ikon **Bell** di sebelah profil dan langsung menavigasi ke halaman dokumen terkait saat diklik.

---

### Tambahan Fitur Operasional & Billing Terimplementasi
- **FR-BIL-05 (DRY Fixed Rental Direct Billing):** Kontrak `DRY` disembunyikan & diblokir keras pada modul Timesheet (`400 Bad Request`). Penagihan dilakukan langsung di `GenerateInvoiceModal` per DO (`DELIVERED`/`RETURNED`) dengan kalkulasi otomatis siklus penuh (bulan kalender / *rolling*) maupun prorata hari kalender, dukungan *manual override*, *anti-double-billing* lintas invoice aktif, *Advance Billing* (`2103 Unearned`) & *Arrears* (`1106 Unbilled`), serta tampil otomatis di **Detail Revenue Report** (Invoiced & Unbilled).
- **FR-BIL-06 (Commercial Invoice Print Out — A4 Portrait):** Pop-up Print Preview A4 (`#document-print-portal`) dengan kop surat terpusat (`company-profile.ts`, siap integrasi Company Settings), pilihan cepat rekening bank & penandatangan, watermark otomatis `DRAFT — NOT FOR PAYMENT` / stempel `LUNAS / PAID`, tabel item bersih khusus customer (tanpa kode CoA internal), Terbilang Bahasa Indonesia, dan kotak informatif Estimasi PPh 23 (2%).
- **FR-MST-06 (Master Data Import `.xlsx`/`.csv`):** Modal import untuk **Equipment Master** dan **Customers & Vendors** dilengkapi instruksi & tombol unduh template `.xlsx`, validasi per baris, opsi *update existing*, dan ringkasan hasil import.

---

## 3. Spesifikasi Non-Fungsional (NFR)

- **Keamanan:** Password di-hash dengan `scrypt` + salt unik; JWT HS256 Bearer Token + global `JwtAuthGuard` & `PermissionsGuard`; pengiriman undangan akun via SMTP (`nodemailer`) dengan token hash SHA-256 (72 jam); seluruh aktor transaksi tercatat otomatis dari sesi login.
- **Integritas Data:** Seluruh operasi multi-tabel bersifat atomik (`prisma.$transaction`); presisi uang `DECIMAL(16,2)` IDR; validasi input ketat via DTO (`whitelist: true`, `forbidNonWhitelisted: true`).
- **Performa:** Lazy-load per view di frontend, targeted state patching, windowed query pada Booking Calendar (`300–1.000+` unit), dan auth user cache 15 detik dengan invalidasi instan saat mutasi user/role.
- **UX Enterprise:** Tampilan konsisten *Soft Light Slate* (`slate-900`), format tanggal global `DD MMM YYYY` (`01 Jan 2027`), colon `:` sejajar, pop-up portal (`z-[100]`), dan *error/loading state* yang jelas.
