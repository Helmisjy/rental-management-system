# Panduan Perhitungan Akuntansi & Skenario Transaksi — ApexFleet RMS

> **Untuk:** Tim Finance & Accounting, Admin Billing, Admin Marketing, dan Manajemen  
> **Standar Acuan:** PSAK 72 (Pengakuan Pendapatan dari Kontrak dengan Pelanggan) & Double-Entry Bookkeeping  
> **Versi Sistem:** ApexFleet RMS (WET Rental, DRY Rental, Mob/Demob Milestone, Additional Charges, Auto-Journal GL, & Detail Revenue Report)

---

## 1. Gambaran Besar: Cara Kerja Akuntansi di Sistem Ini

Di bisnis sewa alat berat, **tanggal tagihan (Invoice)** sering berbeda dengan **bulan alat bekerja**. Contohnya:
- Alat bekerja di bulan **Januari**, tapi baru ditagih (Invoice) di bulan **Februari** (*Arrears / Cut-Off*).
- Kontrak DRY ditagih di muka bulan **Januari** untuk sewa bulan **Januari–Februari** (*Advance Billing*).
- Alat dikirim tanggal **25 Desember** (Mobilisasi), tapi baru pulang tanggal **30 Maret** (Demobilisasi).

Agar laporan laba rugi tiap bulan akurat dan lolos audit, ApexFleet RMS menerapkan **4 prinsip utama**:

1. **Pendapatan Diakui Saat Jasa Diberikan (Akrual — PSAK 72), Bukan Saat Uang Masuk.**
   - **WET Rental** diakui berdasarkan jam kerja nyata di **Timesheet (`APPROVED`)**.
   - **DRY Rental** diakui berdasarkan rentang hari kalender setelah alat resmi diserahterimakan (**DO `DELIVERED` / `RETURNED`**).
   - **Mob/Demob** diakui bertahap sesuai kejadian di lapangan (**50% saat alat dikirim / `DELIVERED`**, **50% saat alat dikembalikan / `RETURNED`**).
2. **Pemecahan Otomatis Lintas Bulan (Cross-Period Split).**  
   Jika 1 transaksi melintasi dua atau lebih bulan kalender, sistem otomatis memecah nilai pendapatannya ke masing-masing bulan.
3. **Jurnal Otomatis Seimbang (`Total Debit = Total Kredit`) & Tidak Bisa Diubah Sembarangan.**  
   Saat Invoice di-**Approve**, sistem otomatis memposting jurnal ke Buku Besar (General Ledger) dan mengunci Invoice menjadi *immutable*.
4. **Kunci Tutup Buku (`Period Lock`).**  
   Bulan akuntansi yang sudah berstatus **`CLOSED`** tidak akan pernah diubah oleh transaksi yang terlambat masuk.

```mermaid
flowchart LR
    SO["Sales Order (WET / DRY)"] --> DO["Delivery Order\n(DELIVERED / RETURNED)"]
    DO -->|WET Rental| TS["Timesheet\n(APPROVED)"]
    DO -->|DRY Rental\nSkip Timesheet| INV["Sales Invoice\n(DRAFT → APPROVED)"]
    DO -->|Mob 50% / Demob 50%| INV
    TS --> INV
    SO -->|Additional Charges| INV
    INV -->|Approve| GL["Auto-Journal GL\n(1102 / 1106 / 2102 / 2103 / 410x)"]
    DO --> REV["Detail Revenue Report\n(Invoiced + Unbilled)"]
    TS --> REV
    INV --> REV
```

---

## 2. Daftar Akun (Chart of Accounts) yang Digunakan Otomatis

Berikut akun-akun utama di `acc_coa` yang otomatis dipanggil oleh mesin akuntansi sistem:

| Kode CoA | Nama Akun | Tipe | Saldo Normal | Peran Utama di Sistem |
| :---: | :--- | :---: | :---: | :--- |
| **`1101`** | Kas & Bank Operasional | Asset | Debit | Penerimaan pembayaran customer (saat pelunasan) |
| **`1102`** | Piutang Usaha (Accounts Receivable) | Asset | Debit | Total tagihan resmi ke customer (`Grand Total = DPP + PPN`) |
| **`1105`** | Pajak Dibayar Dimuka — PPh Pasal 23 | Asset | Debit | Kredit pajak saat customer mengirim Bukti Potong PPh 23 (2%) |
| **`1106`** | Pendapatan Masih Harus Diterima (*Unbilled Revenue*) | Asset | Debit | Menampung pendapatan bulan lalu yang belum sempat ditagih saat tutup bulan |
| **`2102`** | Hutang PPN Keluaran (VAT Output) | Liability | Kredit | PPN 11% yang dipungut dari customer dan wajib disetor ke negara |
| **`2103`** | Pendapatan Diterima Dimuka (*Unearned Revenue*) | Liability | Kredit | Menampung tagihan *Advance Billing* untuk bulan-bulan mendatang |
| **`4101`** | Pendapatan Sewa Alat Berat | Revenue | Kredit | Pendapatan sewa unit alat (WET Equipment & DRY Fixed Contract) |
| **`4102`** | Pendapatan Mobilisasi & Demobilisasi | Revenue | Kredit | Pendapatan kirim & tarik unit dari DO (50% Mob / 50% Demob) |
| **`4104`** | Pendapatan Jasa Operator | Revenue | Kredit | Pendapatan operator pada WET Rental & Additional Charge *Manpower* |
| **`4105`** | Pendapatan Jasa Pendukung Proyek | Revenue | Kredit | Additional Charge lain (Steel Plate, Mess Operator, Support) |

---

## 3. Rumus Perhitungan per Sumber Transaksi

### A. Sewa WET Rental (Berbasis Timesheet)
Pada WET Rental, 1 Sales Order memecah tarif per jam menjadi **4 komponen** agar pendapatan alat (`4101`) dan pendapatan operator (`4104`) tercatat terpisah:
- `Equipment Rate` & `Equipment OT Rate` → masuk ke **`4101`**
- `Operator Rate` & `Operator OT Rate` → masuk ke **`4104`**

#### 1) Penentuan Jam Normal yang Ditagihkan (`Billable Normal Hours`)
Tergantung aturan penagihan (*Charge Rule*) pada Sales Order:
- **`ACTUAL_HOURS`:**  
  `Billable Normal Hours = Total Jam Normal Aktual`
- **`MINIMUM_CHARGE`:**  
  `Billable Normal Hours = MAX(Total Jam Normal Aktual, Rate Multiplier)`  
  *(Contoh: jika minimum kontrak 200 jam/bulan dan alat hanya dipakai 160 jam, maka tetap ditagih **200 jam** — selisih 40 jam disebut **Minimum Charge Top-Up**).*

#### 2) Rumus Nominal Pendapatan Timesheet
$$\text{Equipment Revenue (4101)} = (\text{Billable Normal Hours} \times \text{Eq Rate}) + (\text{Overtime Hours} \times \text{Eq OT Rate})$$

$$\text{Operator Revenue (4104)} = (\text{Billable Normal Hours} \times \text{Op Rate}) + (\text{Overtime Hours} \times \text{Op OT Rate})$$

$$\text{Total DPP Timesheet} = \text{Equipment Revenue} + \text{Operator Revenue}$$

#### 3) Cara Pembagian Lintas Bulan (*Hybrid Method*)
- **Jam Kerja Aktual:** Diakui tepat di bulan kalender tanggal kerja harian (`workDate`) pada baris Timesheet.
- **Minimum Charge Top-Up (jika ada):** Nilai selisih top-up dibagi secara **Prorata Hari Kalender** sepanjang periode `[Start Date .. End Date]` Timesheet.

---

### B. Sewa DRY Rental (Kontrak Tetap Tanpa Timesheet)
Pada DRY Rental, alat disewa tanpa operator (tarif operator = `Rp 0`), sehingga **tidak menggunakan Timesheet**. Tagihan dibuat langsung di **Sales Invoices** berdasarkan DO berstatus **`DELIVERED`** atau **`RETURNED`**.

Sistem membaca `Unit Rate` dan `UoM` dari Order Line Sales Order yang cocok dengan urutan alat (`sequenceNo`) di DO, lalu menghitung nilai DPP sebagai berikut:

| UoM di Sales Order | Kondisi Periode Tagih `[Start .. End]` | Rumus Nilai DPP (Masuk CoA `4101`) |
| :--- | :--- | :--- |
| **`MONTHLY`** | **Siklus Penuh** (bulan kalender penuh seperti `01 Jan – 31 Jan`, atau *rolling* seperti `15 Jan – 14 Feb`, maupun kelipatannya) | $\text{Jumlah Siklus Penuh} \times \text{Tarif Bulanan}$ |
| **`MONTHLY`** | **Periode Parsial** (kurang dari atau tidak tepat kelipatan 1 siklus penuh) | $\text{Tarif Bulanan} \times \sum \left(\frac{\text{Hari di Bulan } m}{\text{Total Hari Kalender Bulan } m}\right)$ |
| **`DAILY`** | Semua rentang tanggal | $\text{Total Hari Inklusif} \times \text{Tarif Harian}$ |
| **`WEEKLY`** | Semua rentang tanggal | $\left(\frac{\text{Total Hari Inklusif}}{7}\right) \times \text{Tarif Mingguan}$ |
| **`LUMPSUM`** | Semua rentang tanggal | $1 \times \text{Tarif Lumpsum}$ |

> **Kenapa prorata memakai pembagi jumlah hari kalender bulan tersebut (28/29/30/31)?**  
> Karena jika 1 bulan dipecah menjadi 2 tagihan — misal `01 Jan – 15 Jan` (`15/31`) dan `16 Jan – 31 Jan` (`16/31`) — jumlah keduanya adalah $\frac{15}{31} + \frac{16}{31} = 100\%$ tepat 1 bulan tarif penuh tanpa selisih!

> **Anti-Double-Billing:** Sistem memblokir keras jika periode tagih untuk DO yang sama bertumpukan dengan Invoice lain yang berstatus `DRAFT`, `APPROVED`, `PARTIALLY_PAID`, atau `PAID`. Jika Invoice masih `DRAFT` lalu dihapus (atau di-`VOID`), rentang tanggalnya otomatis terbuka kembali.

---

### C. Mobilisasi & Demobilisasi (DO Milestone — CoA `4102`)
Nilai kontrak Mob/Demob tidak diakui sekaligus saat SO dibuat, melainkan bertahap mengikuti kejadian fisik alat:
- Saat DO diubah menjadi **`DELIVERED`** (pada `Delivery Date`):  
  $$\text{Recognized Mob} = \text{Nilai Kontrak Mob/Demob} \times \text{Mob Split \%} \quad (\text{default } 50\%)$$
- Saat DO diubah menjadi **`RETURNED`** (pada `Return Date`):  
  $$\text{Recognized Demob} = \text{Nilai Kontrak Mob/Demob} \times \text{Demob Split \%} \quad (\text{default } 50\%)$$

---

### D. Additional Charges (Biaya Tambahan Proyek)
- Tipe `MANPOWER` → diakui ke **`4104` (Pendapatan Jasa Operator)**, **Objek PPh 23**.
- Tipe `MESS_OPERATOR` → diakui ke **`4105` (Pendapatan Jasa Pendukung Proyek)**, **Bukan Objek PPh 23**.
- Tipe `STEEL_PLATE` / `OTHER` → diakui ke **`4105`**, **Objek PPh 23**.

---

## 4. Perhitungan Pajak (PPN 11% & PPh Pasal 23 2%)

Di setiap Sales Invoice, sistem menghitung pajak secara deterministik:

$$\text{DPP (Subtotal)} = \sum \text{Seluruh Line Subtotal Invoice}$$

$$\text{PPN Keluaran (2102)} = \text{Round}\left(\text{DPP} \times \frac{\text{Tarif PPN (11)}}{100}\right)$$

$$\text{Grand Total (Piutang 1102)} = \text{DPP} + \text{PPN Keluaran}$$

$$\text{Estimasi PPh 23 (2\%)} = \text{Round}\left(\sum \text{Line Objek PPh 23} \times 2\%\right)$$

> **Penting Dipahami (Standar Perpajakan Indonesia):**
> 1. **PPh 23 TIDAK mengurangi Grand Total Invoice / Piutang (`1102`)** saat Invoice diterbitkan, karena pemotongan PPh 23 baru sah ketika customer membayar dan menerbitkan **Bukti Potong PPh 23**.
> 2. Pada cetakan *Commercial Invoice*, PPh 23 ditampilkan di kotak informatif (*Est. Potongan PPh 23* & *Est. Net Transfer = Grand Total − PPh 23*).
> 3. Saat customer melunasi tagihan dan menyerahkan Bukti Potong, jurnal pelunasannya adalah:
>    - **Debit `1101` Kas & Bank** = `Grand Total − PPh 23`
>    - **Debit `1105` PPh 23 Dibayar Dimuka** = `PPh 23`
>    - **Kredit `1102` Piutang Usaha** = `Grand Total`

---

## 5. Aturan Jurnal Otomatis Lintas Bulan & Period Lock

Saat **Approve Invoice**, sistem membandingkan **Bulan Jadwal Pendapatan (`Recognition Month`)** dengan **Bulan Tanggal Terbit Invoice (`Issue Month`)**:

| Posisi Bulan Pendapatan vs Bulan Terbit Invoice | Perlakuan Sistem Saat Approve Invoice | Akun Neraca yang Terlibat |
| :--- | :--- | :--- |
| **Bulan Lalu (`< Issue Month`)** | Sistem menerbitkan **2 jurnal berpasangan**:<br>1. **Jurnal Cut-Off** di akhir bulan lalu: `Dr. 1106` / `Cr. 410x`<br>2. **Jurnal Invoice** di tanggal terbit: menutup `Cr. 1106` | **`1106` Unbilled Revenue** (Asset) — otomatis saldo kembali 0 setelah dibalik oleh Invoice |
| **Bulan Berjalan (`= Issue Month`)** | Diakui langsung di Jurnal Invoice pada tanggal terbit | Langsung **`410x` Revenue** |
| **Bulan Mendatang (`> Issue Month`)** | Diakui sebagai kewajiban pendapatan ditangguhkan di Jurnal Invoice (*Advance Billing*) | **`2103` Unearned Revenue** (Liability) — jadwal berstatus `SCHEDULED` untuk diakui pada bulan terkait |

### Bagaimana Jika Buku Bulan Lalu Sudah Ditutup (`Period Lock = CLOSED`)?
Jika ada jadwal pendapatan untuk bulan lalu (mis. **Desember 2026**), tetapi periode **Desember 2026** sudah dikunci (**`CLOSED`**) oleh Finance Controller:
- Sistem **TIDAK akan mengubah** buku Desember 2026.
- Sistem otomatis mencari bulan **`OPEN` terdekat berikutnya** (mis. **Januari 2027**) dan memposting Jurnal Cut-Off tersebut di tanggal **`01 Jan 2027`** dengan label keterangan **`[Prior-Period Cut-Off Shifted]`**.

---

## 6. Skenario Kasus Nyata (User Case Scenarios)

### Skenario 1 — WET Rental Normal Dalam 1 Bulan + Mobilisasi 50%

**Profil Kasus:**
- Customer: **PT Pertamina Patra Niaga EPC** (`SO: WET-001-003-12`)
- Alat: Crawler Crane 100T (`CC-200`), dikirim tanggal **`02 Jan 2027`** (`DO00002`, Kontrak Mob/Demob = `Rp 40.000.000`, split 50%/50%).
- Timesheet `TS00001` periode **`02 Jan 2027 – 31 Jan 2027`**, Charge Rule = `ACTUAL_HOURS`:
  - Jam Normal Aktual: **180 jam** | Jam Lembur (OT): **20 jam**
  - Tarif Alat: `Rp 750.000/jam` (Normal & OT) | Tarif Operator: `Rp 75.000/jam` (Normal & OT)
- Invoice `INV/2027/01/0001` diterbitkan pada **`31 Jan 2027`** (masih di bulan yang sama!).

**Langkah Perhitungan:**
1. **Pendapatan Sewa Alat (`4101`):** `(180 × Rp 750.000) + (20 × Rp 750.000)` = `Rp 135.000.000 + Rp 15.000.000` = **`Rp 150.000.000`**
2. **Pendapatan Jasa Operator (`4104`):** `(180 × Rp 75.000) + (20 × Rp 75.000)` = `Rp 13.500.000 + Rp 1.500.000` = **`Rp 15.000.000`**
3. **Mobilisasi 50% (`4102`):** `50% × Rp 40.000.000` = **`Rp 20.000.000`** *(Demob 50% belum diakui karena alat belum pulang)*
4. **Total DPP:** `Rp 150.000.000 + Rp 15.000.000 + Rp 20.000.000` = **`Rp 185.000.000`**
5. **PPN 11% (`2102`):** `11% × Rp 185.000.000` = **`Rp 20.350.000`**
6. **Grand Total (`1102`):** `Rp 185.000.000 + Rp 20.350.000` = **`Rp 205.350.000`**
7. **Estimasi PPh 23 (2%):** `2% × Rp 185.000.000` = **`Rp 3.700.000`** *(Est. Net Transfer Customer = `Rp 201.650.000`)*

**Jurnal Otomatis Saat Approve Invoice (`31 Jan 2027`):**

| Tanggal | CoA | Nama Akun | Debit (Rp) | Kredit (Rp) |
| :---: | :---: | :--- | ---: | ---: |
| 31 Jan 2027 | `1102` | Piutang Usaha — PT Pertamina Patra Niaga EPC | 205.350.000 | 0 |
| 31 Jan 2027 | `4101` | Pendapatan Sewa Alat Berat (Jan 2027) | 0 | 150.000.000 |
| 31 Jan 2027 | `4104` | Pendapatan Jasa Operator (Jan 2027) | 0 | 15.000.000 |
| 31 Jan 2027 | `4102` | Pendapatan Mobilisasi 50% (DO00002) | 0 | 20.000.000 |
| 31 Jan 2027 | `2102` | Hutang PPN Keluaran (11%) | 0 | 20.350.000 |
| **Total** | | **Balance** | **205.350.000** | **205.350.000** |

---

### Skenario 2 — WET Rental Lintas Bulan + Minimum Charge Top-Up (Cut-Off `1106 Unbilled`)

**Profil Kasus:**
- Customer: **PT Asean Pasific** (`SO: WET-002-989-12`)
- Charge Rule = **`MINIMUM_CHARGE` (200 jam/bulan)**. Tarif Alat = `Rp 700.000/jam`, Tarif Operator = `Rp 0` (disederhanakan untuk fokus mekanisme cut-off).
- Timesheet `TS00005` periode **`21 Jan 2027 – 20 Feb 2027`** (**31 hari kalender**: 11 hari di Jan, 20 hari di Feb):
  - Jam Aktual di **Januari** (21–31 Jan): **60 jam** → `60 × Rp 700.000` = `Rp 42.000.000`
  - Jam Aktual di **Februari** (01–20 Feb): **110 jam** → `110 × Rp 700.000` = `Rp 77.000.000`
  - Total Jam Aktual = **170 jam** (< 200 jam minimum!) → **Top-Up = 30 jam** = **`Rp 21.000.000`**
- Invoice `INV/2027/02/0001` baru diterbitkan tanggal **`25 Feb 2027`** (Periode Jan 2027 masih `OPEN`).

**Langkah Perhitungan Hybrid Split:**
1. **Total DPP:** `200 jam × Rp 700.000` = **`Rp 140.000.000`** (`Actual Rp 119.000.000` + `Top-Up Rp 21.000.000`)
2. **Alokasi Top-Up Prorata Kalender (31 hari):**
   - Porsi Jan (11/31 hari): `Round(21.000.000 × 11 / 31)` = **`Rp 7.451.613`**
   - Porsi Feb (20/31 hari, sisa tepat): `21.000.000 − 7.451.613` = **`Rp 13.548.387`**
3. **Total Pendapatan per Bulan:**
   - **Jan 2027 (Bulan Lalu):** `42.000.000 + 7.451.613` = **`Rp 49.451.613`**
   - **Feb 2027 (Bulan Berjalan):** `77.000.000 + 13.548.387` = **`Rp 90.548.387`**
   - *Cek jumlah:* `49.451.613 + 90.548.387` = **`Rp 140.000.000`** (tepat!)
4. **PPN 11%:** `Rp 15.400.000` → **Grand Total:** **`Rp 155.400.000`**

**Jurnal Otomatis Saat Approve Invoice (2 Jurnal Terbentuk Otomatis):**

**Jurnal 1 — Cut-Off Accrual Akhir Bulan Januari (`31 Jan 2027`):**

| Tanggal | CoA | Nama Akun | Debit (Rp) | Kredit (Rp) |
| :---: | :---: | :--- | ---: | ---: |
| 31 Jan 2027 | `1106` | Pendapatan Masih Harus Diterima (Unbilled — Jan 2027) | 49.451.613 | 0 |
| 31 Jan 2027 | `4101` | Pendapatan Sewa Alat Berat (Jan 2027 · Hybrid) | 0 | 49.451.613 |
| **Total** | | **Balance** | **49.451.613** | **49.451.613** |

**Jurnal 2 — Sales Invoice Utama (`25 Feb 2027`):**

| Tanggal | CoA | Nama Akun | Debit (Rp) | Kredit (Rp) |
| :---: | :---: | :--- | ---: | ---: |
| 25 Feb 2027 | `1102` | Piutang Usaha — PT Asean Pasific | 155.400.000 | 0 |
| 25 Feb 2027 | `1106` | Penyelesaian Unbilled Revenue Cut-Off Jan 2027 | 0 | 49.451.613 |
| 25 Feb 2027 | `4101` | Pendapatan Sewa Alat Berat (Feb 2027 · Hybrid) | 0 | 90.548.387 |
| 25 Feb 2027 | `2102` | Hutang PPN Keluaran (11%) | 0 | 15.400.000 |
| **Total** | | **Balance** | **155.400.000** | **155.400.000** |

> **Hasil Akhir Akuntansi:** Laporan Laba Rugi **Januari** mendapat tepat `Rp 49.451.613`, Laporan Laba Rugi **Februari** mendapat tepat `Rp 90.548.387`, dan saldo akun sementara **`1106` kembali `Rp 0`**.

---

### Skenario 3 — DRY Rental *Advance Billing* Lintas Bulan (`2103 Unearned Revenue`)

**Profil Kasus:**
- Customer: **PT Wijaya Karya (Persero) Tbk** (`SO: DRY-001-001-12`, Skema **`DRY`** — *Skip Timesheet*).
- Alat: Mobile Crane (`CRN-002`), DO sudah berstatus `DELIVERED`, tarif kontrak = **`Rp 24.500.500 / MONTHLY`**.
- Admin Billing menagih di muka (*Advance Billing*) untuk 1 siklus penuh *rolling*: **`15 Jan 2027 – 14 Feb 2027`**, dengan tanggal terbit Invoice **`10 Jan 2027`**.

**Langkah Perhitungan:**
1. **Deteksi Siklus Penuh:** `15 Jan – 14 Feb` terdeteksi otomatis sebagai **1 siklus penuh (`1 Month`)** → **DPP = `Rp 24.500.500`** (`31 hari kalender`: 17 hari di Jan, 14 hari di Feb).
2. **Pemecahan PSAK 72 Prorata Kalender:**
   - **Jan 2027** (`= Issue Month`, 17/31 hari): `Round(24.500.500 × 17 / 31)` = **`Rp 13.435.758`** → langsung **`4101` Revenue**
   - **Feb 2027** (`> Issue Month`, 14/31 hari): `24.500.500 − 13.435.758` = **`Rp 11.064.742`** → ditampung di **`2103` Unearned Revenue**
3. **PPN 11%:** `Round(24.500.500 × 11%)` = **`Rp 2.695.055`**
4. **Grand Total (`1102`):** `Rp 24.500.500 + Rp 2.695.055` = **`Rp 27.195.555`**

**Jurnal Otomatis Saat Approve Invoice (`10 Jan 2027`):**

| Tanggal | CoA | Nama Akun | Debit (Rp) | Kredit (Rp) |
| :---: | :---: | :--- | ---: | ---: |
| 10 Jan 2027 | `1102` | Piutang Usaha — PT Wijaya Karya (Persero) Tbk | 27.195.555 | 0 |
| 10 Jan 2027 | `4101` | Pendapatan Sewa Alat Berat (Jan 2027 · 17/31 hari) | 0 | 13.435.758 |
| 10 Jan 2027 | `2103` | Pendapatan Diterima Dimuka (Deferred Feb 2027 · 14/31 hari) | 0 | 11.064.742 |
| 10 Jan 2027 | `2102` | Hutang PPN Keluaran (11%) | 0 | 2.695.055 |
| **Total** | | **Balance** | **27.195.555** | **27.195.555** |

> **Mengapa `Rp 11.064.742` masuk `2103 Unearned Revenue`?**  
> Karena pada tanggal `10 Jan 2027`, jasa sewa untuk periode `01–14 Feb 2027` **belum berjalan**. Dengan masuk ke `2103` (Kewajiban), laba bulan Januari tidak "menggelembung" secara semu. Jadwal bulan Februari tercatat di tab *Revenue Recognition Schedule* berstatus `SCHEDULED` untuk diakui saat memasuki bulan Februari (`Dr. 2103 / Cr. 4101`).

---

### Skenario 4 — DRY Rental Periode Parsial (Pembuktian Prorata 100% Presisi)

**Profil Kasus:**
- Tarif kontrak DRY = **`Rp 31.000.000 / MONTHLY`**.
- Karena proyek sempat berhenti/ganti PO di tengah bulan Januari 2027 (31 hari), admin membuat **2 Invoice parsial** di bulan Januari:
  - **Invoice A:** periode **`01 Jan 2027 – 15 Jan 2027`** (15 hari)
  - **Invoice B:** periode **`16 Jan 2027 – 31 Jan 2027`** (16 hari)

**Perhitungan Otomatis Sistem:**
- **Invoice A (15 hari di Jan):** `Rp 31.000.000 × (15 / 31)` = **`Rp 15.000.000`** (`0,4839 Month Prorata`)
- **Invoice B (16 hari di Jan):** `Rp 31.000.000 × (16 / 31)` = **`Rp 16.000.000`** (`0,5161 Month Prorata`)
- **Total DPP Invoice A + B:** `Rp 15.000.000 + Rp 16.000.000` = **`Rp 31.000.000`** (tepat 100% tarif bulanan!).
- **Jika admin salah ketik periode Invoice B menjadi `15 Jan – 31 Jan`:** Sistem langsung memblokir dengan pesan **Anti-Double-Billing** karena tanggal `15 Jan` sudah ditagih di Invoice A.

---

### Skenario 5 — Buku Bulan Lalu Sudah Ditutup (`Period Lock = CLOSED`)

**Profil Kasus:**
- Finance Controller sudah menutup buku bulan **Desember 2026** (`Dec 2026 = CLOSED`) untuk keperluan laporan akhir tahun.
- Pada tanggal **`05 Jan 2027`**, Admin Billing baru meng-approve Invoice untuk pekerjaan periode **`20 Dec 2026 – 31 Dec 2026`** senilai `DPP Rp 10.000.000` (`PPN Rp 1.100.000`, `Grand Total Rp 11.100.000`).

**Yang Terjadi di Sistem:**
1. Sistem melihat jadwal pendapatan seharusnya masuk `31 Dec 2026`, namun periode `Dec 2026` berstatus **`CLOSED`**.
2. Sistem **tidak menolak transaksi** dan **tidak mengacak-acak buku Desember 2026**.
3. Jurnal Cut-Off otomatis digeser ke **tanggal 1 periode `OPEN` terdekat (`01 Jan 2027`)** dengan deskripsi **`[Prior-Period Cut-Off Shifted]`**:
   - **Jurnal 1 (`01 Jan 2027`):** `Dr. 1106 Unbilled Rp 10.000.000` / `Cr. 4101 Revenue Rp 10.000.000`
   - **Jurnal 2 (`05 Jan 2027`):** `Dr. 1102 Piutang Rp 11.100.000` / `Cr. 1106 Unbilled Rp 10.000.000` + `Cr. 2102 PPN Rp 1.100.000`

---

### Skenario 6 — Membaca Angka di *Detail Revenue Report* (Odoo Parity)

Laporan **Detail Revenue Report** menggabungkan **4 sumber transaksi** dalam 1 tabel untuk rentang Tahun Fiskal (misal **FY 2026/2027: `01 Apr 2026 – 31 Mar 2027`**):

| Jenis Baris | Sumber Data | Cara Masuk Kolom `Amount Invoice` vs `Unbilled Receivable` |
| :---: | :--- | :--- |
| **`DO`** | Mob/Demob diakui di Delivery Order (`DELIVERED`/`RETURNED`) | Jika belum ada Invoice `APPROVED` → seluruhnya tampil di **`Unbilled Receivable`**. Begitu Invoice `APPROVED` → pindah ke **`Amount Invoice`**. |
| **`CHARGE`** | Additional Charges di Sales Order aktif | Sama seperti `DO`; disebar prorata kalender mengikuti periode DO pertama. |
| **`TS`** | Timesheet berstatus `APPROVED` & `BILLED` | Disebar prorata kalender `[Start .. End]`. Selama masih `APPROVED` (belum di-Invoice) → **`Unbilled Receivable`**. |
| **`DRY`** | DO kontrak `DRY` (`DELIVERED`/`RETURNED`) | Periode yang sudah di-Invoice `APPROVED` tampil sebagai baris **Invoiced**; sisa hari kontrak DO yang belum ditagih otomatis dihitung prorata sebagai baris **Unbilled**. |

#### Arti 3 Zona Kolom `REVENUE` di Kanan Laporan
Jika Anda menarik laporan untuk periode **`01 Apr 2026 – 31 Mar 2027`**:
1. **`Last Period`:** Porsi pendapatan dari transaksi tersebut yang jatuh **sebelum `Apr 2026`** (misal pekerjaan mulai `25 Mar 2026`).
2. **Kolom Bulanan (`Apr 26` s.d `Mar 27`):** Porsi pendapatan yang jatuh tepat di masing-masing bulan dalam rentang laporan.
3. **`Unearned Income`:** Porsi pendapatan yang melampaui **`Mar 2027`** (misal kontrak/invoice berjalan sampai `Apr 2027`).

#### Arti Status `Due Date to Bill` & `T/S Aging (D)`
- **`billed`** (`Aging = 0`): Transaksi sudah 100% ditagihkan ke Invoice `APPROVED` (`Unbilled Receivable = 0`).
- **`due`** (`Aging = Hari Hari Ini − Period End`): Periode kerja sudah berakhir, tetapi belum ditagihkan ke Invoice! Angka Aging membantu Finance mengejar admin agar tagihan tidak menumpuk.
- **`not due`** (`Aging = 0`): Masih berstatus Unbilled, tetapi tanggal akhir periode kerjanya masih di masa depan (belum jatuh waktu tagih).

---

## 7. Ringkasan Cepat (Cheat Sheet)

| Pertanyaan Umum | Jawaban Singkat di Sistem |
| :--- | :--- |
| Apakah angka di **Quotation / SO** langsung masuk Jurnal GL? | **Tidak.** Quotation & SO adalah komitmen komersial. Jurnal GL baru terbentuk saat **Approve Sales Invoice**. |
| Apakah **DO DRY** perlu dibuatkan Timesheet? | **Tidak.** Sistem memblokir DO DRY di modul Timesheet — penagihan langsung di **Sales Invoices**. |
| Apakah **Dur (Duration)** di Quotation/SO membuat tagihan DRY bulanan jadi dobel? | **Tidak.** `Dur` hanya menghitung estimasi total nilai kontrak pada Quotation/SO. Invoice DRY murni menghitung dari `Unit Rate`, `UoM`, dan tanggal `Period Start–End` yang dipilih. |
| Jika saya menghapus **Draft Invoice**, apakah periodenya terkunci? | **Tidak.** Draft Invoice tidak pernah membuat jurnal GL, dan menghapusnya otomatis membuka kembali periode DRY / Timesheet terkait. |
| Kenapa **PPh 23 (2%)** tidak mengurangi Grand Total Invoice? | Karena sesuai ketentuan perpajakan Indonesia, Piutang (`1102`) dan Faktur Pajak mengikuti `DPP + PPN 11%`. PPh 23 baru dicatat ke akun **`1105`** saat pelunasan & penerimaan Bukti Potong dari customer. |
