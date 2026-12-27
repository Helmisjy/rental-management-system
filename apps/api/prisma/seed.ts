import {
  AccountType,
  ChargeRule,
  NormalBalance,
  PrismaClient,
  ProductRole,
  UomBillingBasis,
} from '@prisma/client';
import { ensureDefaultRbacSeed } from '../src/modules/auth/rbac-presets';

const prisma = new PrismaClient();

/**
 * Clean Production Bootstrap Seed (Idempotent)
 *
 * Hanya mengisi data fundamental sistem yang wajib ada sebelum operasional dimulai:
 * 1. Master Unit of Measure (mst_uom)
 * 2. Master Products & CoA Mapping (mst_product)
 * 3. Chart of Accounts — Standar PSAK (acc_coa)
 * 4. RBAC Roles, Permissions & Akun Super Admin default (sys_role, sys_role_permission, sys_user)
 *
 * Tidak membuat data dummy operasional (Equipment, Customer, Vendor, Quotation, SO, DO, Timesheet, Invoice).
 */
async function seed(): Promise<void> {
  console.log('1/4 Seeding Master Unit of Measure (mst_uom — 6 default UoMs)...');
  const INITIAL_UOMS = [
    {
      code: 'HR',
      name: 'Hour (Per Jam)',
      billingBasis: UomBillingBasis.HOURLY_TIMESHEET,
      hoursMultiplier: 1,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.ACTUAL_HOURS,
      description:
        'Penagihan murni berdasarkan jam kerja aktual di Timesheet.',
    },
    {
      code: 'SHIFT-8H',
      name: 'Daily / Shift (8 Jam)',
      billingBasis: UomBillingBasis.HOURLY_TIMESHEET,
      hoursMultiplier: 8,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.ACTUAL_HOURS,
      description:
        '1 Shift standar = 8 jam normal (Morning 4h + Afternoon 4h).',
    },
    {
      code: 'MO-200H',
      name: 'Monthly (200 Jam)',
      billingBasis: UomBillingBasis.MONTHLY_MIN_HOURS,
      hoursMultiplier: 200,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.ACTUAL_HOURS,
      description:
        'Kontrak bulanan standar 200 jam; dapat diset Actual Hours atau Min-Charge Guarantee di SO.',
    },
    {
      code: 'MO-175H',
      name: 'Monthly (175 Jam)',
      billingBasis: UomBillingBasis.MONTHLY_MIN_HOURS,
      hoursMultiplier: 175,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.MIN_CHARGE_GUARANTEE,
      description:
        'Kontrak bulanan dengan jaminan minimum 175 jam per bulan.',
    },
    {
      code: 'MO-FIXED',
      name: 'Monthly Fixed (Dry)',
      billingBasis: UomBillingBasis.FIXED_MONTHLY,
      hoursMultiplier: 1,
      requiresTimesheet: false,
      defaultChargeRule: ChargeRule.FIXED,
      description:
        'Sewa bulanan tetap tanpa operator (Dry Rental), tidak memerlukan Timesheet.',
    },
    {
      code: 'LS',
      name: 'Lumpsum / Package',
      billingBasis: UomBillingBasis.LUMPSUM,
      hoursMultiplier: 1,
      requiresTimesheet: false,
      defaultChargeRule: ChargeRule.FIXED,
      description:
        'Harga borongan paket proyek tanpa perhitungan jam Timesheet.',
    },
  ];

  const uomMap = new Map<string, string>();
  for (const uom of INITIAL_UOMS) {
    const saved = await prisma.mstUom.upsert({
      where: { code: uom.code },
      update: {},
      create: uom,
    });
    uomMap.set(saved.code, saved.id);
  }

  console.log(
    '2/4 Seeding Master Products & CoA Mapping (mst_product — 8 default products)...',
  );
  const INITIAL_PRODUCTS = [
    {
      code: 'PRD-EQP-RENT',
      name: 'Equipment Rental',
      productRole: ProductRole.EQUIPMENT_RENTAL,
      defaultUomId: uomMap.get('MO-200H') ?? null,
      incomeAccountCode: '4101',
      incomeAccountName: 'Pendapatan Sewa Alat Berat',
      isPpnApplicable: true,
      isPph23Object: true,
      description: 'Sewa unit alat berat utama (Normal Working Hours).',
    },
    {
      code: 'PRD-EQP-OT',
      name: 'Rental OT',
      productRole: ProductRole.EQUIPMENT_OT,
      defaultUomId: uomMap.get('HR') ?? null,
      incomeAccountCode: '4101',
      incomeAccountName: 'Pendapatan Sewa Alat Berat',
      isPpnApplicable: true,
      isPph23Object: true,
      description:
        'Tarif lembur (Overtime) alat berat di luar jam normal & hari Minggu.',
    },
    {
      code: 'PRD-MOB-DEMOB',
      name: 'Mob/Demob',
      productRole: ProductRole.MOB_DEMOB,
      defaultUomId: uomMap.get('LS') ?? null,
      incomeAccountCode: '4102',
      incomeAccountName: 'Pendapatan Mobilisasi & Demobilisasi',
      isPpnApplicable: true,
      isPph23Object: true,
      description:
        'Biaya mobilisasi (50% saat DO Delivered) & demobilisasi (50% saat DO Returned).',
    },
    {
      code: 'PRD-OPR-RATE',
      name: 'Operator Rate',
      productRole: ProductRole.OPERATOR_RATE,
      defaultUomId: uomMap.get('HR') ?? null,
      incomeAccountCode: '4104',
      incomeAccountName: 'Pendapatan Jasa Operator',
      isPpnApplicable: true,
      isPph23Object: true,
      description:
        'Tarif jasa operator bersertifikat SIO (khusus WET Rental).',
    },
    {
      code: 'PRD-OPR-OT',
      name: 'Operator OT',
      productRole: ProductRole.OPERATOR_OT,
      defaultUomId: uomMap.get('HR') ?? null,
      incomeAccountCode: '4104',
      incomeAccountName: 'Pendapatan Jasa Operator',
      isPpnApplicable: true,
      isPph23Object: true,
      description: 'Tarif lembur (Overtime) operator bersertifikat SIO.',
    },
    {
      code: 'PRD-MANPOWER',
      name: 'Manpower (Rigger / Helper)',
      productRole: ProductRole.ADDITIONAL_CHARGE,
      defaultUomId: uomMap.get('MO-FIXED') ?? null,
      incomeAccountCode: '4104',
      incomeAccountName: 'Pendapatan Jasa Operator',
      isPpnApplicable: true,
      isPph23Object: true,
      description:
        'Tenaga kerja pendukung lapangan (Rigger, Helper, Signalman).',
    },
    {
      code: 'PRD-MESS',
      name: 'Mess & Akomodasi Operator',
      productRole: ProductRole.ADDITIONAL_CHARGE,
      defaultUomId: uomMap.get('MO-FIXED') ?? null,
      incomeAccountCode: '4105',
      incomeAccountName: 'Pendapatan Jasa Pendukung Proyek',
      isPpnApplicable: true,
      isPph23Object: false,
      description: 'Biaya akomodasi/mess dan konsumsi kru lapangan.',
    },
    {
      code: 'PRD-STEEL-PLATE',
      name: 'Steel Plate',
      productRole: ProductRole.ADDITIONAL_CHARGE,
      defaultUomId: uomMap.get('MO-FIXED') ?? null,
      incomeAccountCode: '4105',
      incomeAccountName: 'Pendapatan Jasa Pendukung Proyek',
      isPpnApplicable: true,
      isPph23Object: true,
      description: 'Sewa plat baja alas crane / alat berat di lokasi proyek.',
    },
  ];

  for (const prod of INITIAL_PRODUCTS) {
    await prisma.mstProduct.upsert({
      where: { code: prod.code },
      update: {},
      create: prod,
    });
  }

  console.log('3/4 Seeding Chart of Accounts (acc_coa — 22 PSAK Accounts)...');
  const INITIAL_COA = [
    {
      code: '1101',
      name: 'Kas & Bank Operasional',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1102',
      name: 'Piutang Usaha (Accounts Receivable)',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1103',
      name: 'Persediaan Sparepart & Consumable',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1104',
      name: 'PPN Masukan (VAT Input)',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1105',
      name: 'Pajak Dibayar Dimuka — PPh Pasal 23',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1106',
      name: 'Pendapatan Masih Harus Diterima (Unbilled Revenue)',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1201',
      name: 'Aset Tetap — Alat Berat',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '1202',
      name: 'Akumulasi Penyusutan — Alat Berat',
      accountType: AccountType.ASSET,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '2101',
      name: 'Hutang Usaha (Accounts Payable)',
      accountType: AccountType.LIABILITY,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '2102',
      name: 'Hutang PPN Keluaran (VAT Output)',
      accountType: AccountType.LIABILITY,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '2103',
      name: 'Pendapatan Diterima Dimuka (Unearned Revenue)',
      accountType: AccountType.LIABILITY,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '3101',
      name: 'Modal Disetor',
      accountType: AccountType.EQUITY,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '3201',
      name: 'Laba Ditahan (Retained Earnings)',
      accountType: AccountType.EQUITY,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '4101',
      name: 'Pendapatan Sewa Alat Berat',
      accountType: AccountType.REVENUE,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '4102',
      name: 'Pendapatan Mobilisasi & Demobilisasi',
      accountType: AccountType.REVENUE,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '4104',
      name: 'Pendapatan Jasa Operator',
      accountType: AccountType.REVENUE,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '4105',
      name: 'Pendapatan Jasa Pendukung Proyek',
      accountType: AccountType.REVENUE,
      normalBalance: NormalBalance.CREDIT,
    },
    {
      code: '4109',
      name: 'Potongan / Retur Sewa (Credit Note)',
      accountType: AccountType.REVENUE,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '5101',
      name: 'Beban Perawatan & Perbaikan (Maintenance)',
      accountType: AccountType.EXPENSE,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '5102',
      name: 'Beban Penyusutan Alat Berat',
      accountType: AccountType.EXPENSE,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '5103',
      name: 'Beban Operator & Mobilisasi',
      accountType: AccountType.EXPENSE,
      normalBalance: NormalBalance.DEBIT,
    },
    {
      code: '6101',
      name: 'Beban Gaji & Administrasi Kantor',
      accountType: AccountType.EXPENSE,
      normalBalance: NormalBalance.DEBIT,
    },
  ];

  for (const coa of INITIAL_COA) {
    await prisma.accCoa.upsert({
      where: { code: coa.code },
      update: {},
      create: coa,
    });
  }

  console.log(
    '4/4 Seeding RBAC Roles, Permissions & Default Super Admin (sys_role*, sys_user)...',
  );
  await ensureDefaultRbacSeed(prisma);

  console.log('Clean bootstrap seed complete (UoM, Products, CoA, RBAC & Super Admin).');
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
