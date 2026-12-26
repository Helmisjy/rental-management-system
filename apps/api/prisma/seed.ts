import {
  AccountType,
  AccountingPeriodStatus,
  AllocationStatus,
  AllocationType,
  BillingUom,
  ChargeRule,
  CreditTier,
  EquipmentStatus,
  NormalBalance,
  PartyType,
  PrismaClient,
  ProductRole,
  ProjectHistoryStatus,
  QuotationStatus,
  RentalScheme,
  RepairWorkOrderStatus,
  UomBillingBasis,
} from '@prisma/client';
import { ensureDefaultRbacSeed } from '../src/modules/auth/rbac-presets';

const prisma = new PrismaClient();

interface SeedEquipmentInput {
  code: string;
  model: string;
  category: string;
  serialNo: string;
  location: string;
  status: EquipmentStatus;
  hourMeter: number;
  acquisitionCost: number;
  lifetimeRevenue: number;
  repairSpend: number;
  repairBudget: number;
  siaNumber: string;
  siaIssuer: string;
  siaExpiry: string;
  lockedBy: string;
  projects: Array<{
    contractCode: string;
    customerName: string;
    siteName: string;
    periodLabel: string;
    contractValue: number;
    status: ProjectHistoryStatus;
  }>;
  repairs: Array<{
    workOrderCode: string;
    repairDate: string;
    issueDescription: string;
    cost: number;
    status: RepairWorkOrderStatus;
  }>;
}

const INITIAL_FLEET: SeedEquipmentInput[] = [
  {
    code: 'EXC-001',
    model: 'Komatsu PC200-8M0',
    category: 'Excavator',
    serialNo: 'KMTPC200-88421',
    location: 'IKN Infrastructure Sector 3',
    status: EquipmentStatus.ON_RENTAL,
    hourMeter: 4120,
    acquisitionCost: 145000,
    lifetimeRevenue: 238000,
    repairSpend: 18400,
    repairBudget: 25000,
    siaNumber: 'SIA-DISNAKER-2026-0812',
    siaIssuer: 'Disnaker DKI Jakarta',
    siaExpiry: '2027-08-14',
    lockedBy: 'CNT-2026-0412 (Sales Order)',
    projects: [
      {
        contractCode: 'CNT-2026-0412',
        customerName: 'PT Wijaya Karya',
        siteName: 'IKN Infrastructure Sector 3',
        periodLabel: 'Aug 2026 – Present',
        contractValue: 76000,
        status: ProjectHistoryStatus.ACTIVE,
      },
      {
        contractCode: 'CNT-2025-0918',
        customerName: 'PT Adhi Karya',
        siteName: 'Patimban Port Phase 2',
        periodLabel: 'Nov 2025 – Jun 2026',
        contractValue: 162000,
        status: ProjectHistoryStatus.COMPLETED,
      },
    ],
    repairs: [
      {
        workOrderCode: 'WO-2026-0194',
        repairDate: '2026-10-12',
        issueDescription: 'Hydraulic hose leak replacement',
        cost: 4200,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2026-0088',
        repairDate: '2026-05-03',
        issueDescription: '2000h PM service & filter kit',
        cost: 6800,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2025-0412',
        repairDate: '2025-11-21',
        issueDescription: 'Undercarriage track shoe tension',
        cost: 7400,
        status: RepairWorkOrderStatus.COMPLETED,
      },
    ],
  },
  {
    code: 'DOZ-004',
    model: 'Caterpillar D6R XL',
    category: 'Bulldozer',
    serialNo: 'CATD6R-55190',
    location: 'Kaltim Coal Mining Pit B',
    status: EquipmentStatus.ON_RENTAL,
    hourMeter: 6350,
    acquisitionCost: 220000,
    lifetimeRevenue: 315000,
    repairSpend: 32500,
    repairBudget: 40000,
    siaNumber: 'SIA-DISNAKER-2026-0541',
    siaIssuer: 'Disnaker Kaltim',
    siaExpiry: '2027-04-22',
    lockedBy: 'CNT-2026-0388 (Sales Order)',
    projects: [
      {
        contractCode: 'CNT-2026-0388',
        customerName: 'PT Bukit Asam Partner',
        siteName: 'Kaltim Coal Mining Pit B',
        periodLabel: 'Jun 2026 – Present',
        contractValue: 145000,
        status: ProjectHistoryStatus.ACTIVE,
      },
      {
        contractCode: 'CNT-2025-0401',
        customerName: 'PT Hutama Karya',
        siteName: 'Trans-Sumatra Toll Sec 4',
        periodLabel: 'Jan 2025 – Apr 2026',
        contractValue: 170000,
        status: ProjectHistoryStatus.COMPLETED,
      },
    ],
    repairs: [
      {
        workOrderCode: 'WO-2026-0211',
        repairDate: '2026-11-04',
        issueDescription: 'Blade cylinder seal kit',
        cost: 11500,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2026-0019',
        repairDate: '2026-02-18',
        issueDescription: 'Final drive oil & bearing overhaul',
        cost: 21000,
        status: RepairWorkOrderStatus.COMPLETED,
      },
    ],
  },
  {
    code: 'CRN-002',
    model: 'Tadano GR-500EX',
    category: 'Mobile Crane',
    serialNo: 'TDN500-11204',
    location: 'Jakarta Main Yard',
    status: EquipmentStatus.AVAILABLE,
    hourMeter: 2890,
    acquisitionCost: 310000,
    lifetimeRevenue: 342000,
    repairSpend: 14200,
    repairBudget: 28000,
    siaNumber: 'SIA-DISNAKER-2025-1109',
    siaIssuer: 'Disnaker DKI Jakarta',
    siaExpiry: '2027-01-12',
    lockedBy: 'Unlocked (Ready for Allocation)',
    projects: [
      {
        contractCode: 'CNT-2026-0215',
        customerName: 'PT Pertamina EPC',
        siteName: 'Balongan Refinery Turnaround',
        periodLabel: 'Mar 2026 – Oct 2026',
        contractValue: 198000,
        status: ProjectHistoryStatus.COMPLETED,
      },
      {
        contractCode: 'CNT-2025-0640',
        customerName: 'PT Pelindo Solusi',
        siteName: 'Tanjung Priok Terminal',
        periodLabel: 'Jun 2025 – Jan 2026',
        contractValue: 144000,
        status: ProjectHistoryStatus.COMPLETED,
      },
    ],
    repairs: [
      {
        workOrderCode: 'WO-2026-0250',
        repairDate: '2026-11-28',
        issueDescription: 'Boom wire rope inspection & lube',
        cost: 5400,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2025-0710',
        repairDate: '2025-09-10',
        issueDescription: 'Outrigger pressure valve swap',
        cost: 8800,
        status: RepairWorkOrderStatus.COMPLETED,
      },
    ],
  },
  {
    code: 'LDR-007',
    model: 'Volvo L120H Loader',
    category: 'Wheel Loader',
    serialNo: 'VLVL120-90412',
    location: 'Central Workshop — Bay 3',
    status: EquipmentStatus.UNDER_REPAIR,
    hourMeter: 7810,
    acquisitionCost: 195000,
    lifetimeRevenue: 184000,
    repairSpend: 46800,
    repairBudget: 35000,
    siaNumber: 'SIA-DISNAKER-2026-1420',
    siaIssuer: 'Disnaker Jawa Timur',
    siaExpiry: '2027-11-30',
    lockedBy: 'WO-2026-0302 (Repair Work Order)',
    projects: [
      {
        contractCode: 'CNT-2026-0119',
        customerName: 'PT Semen Nusantara',
        siteName: 'Tuban Quarry Plant',
        periodLabel: 'Jan 2026 – Nov 2026',
        contractValue: 112000,
        status: ProjectHistoryStatus.COMPLETED,
      },
      {
        contractCode: 'CNT-2024-0812',
        customerName: 'PT Holcim Logistics',
        siteName: 'Narogong Batching Plant',
        periodLabel: 'Aug 2024 – Dec 2025',
        contractValue: 72000,
        status: ProjectHistoryStatus.COMPLETED,
      },
    ],
    repairs: [
      {
        workOrderCode: 'WO-2026-0302',
        repairDate: '2026-12-10',
        issueDescription: 'Transmission torque converter overhaul',
        cost: 26800,
        status: RepairWorkOrderStatus.IN_PROGRESS,
      },
      {
        workOrderCode: 'WO-2026-0140',
        repairDate: '2026-07-19',
        issueDescription: 'Bucket teeth & pin bushing replacement',
        cost: 9200,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2025-0980',
        repairDate: '2025-12-02',
        issueDescription: 'Turbocharger assembly replacement',
        cost: 10800,
        status: RepairWorkOrderStatus.COMPLETED,
      },
    ],
  },
  {
    code: 'DMP-011',
    model: 'Hino 500 FM 260 JD',
    category: 'Dump Truck',
    serialNo: 'HNO260-77412',
    location: 'Subang Logistics Hub',
    status: EquipmentStatus.ON_RENTAL,
    hourMeter: 5230,
    acquisitionCost: 92000,
    lifetimeRevenue: 148000,
    repairSpend: 11900,
    repairBudget: 18000,
    siaNumber: 'SIA-DISNAKER-2026-0988',
    siaIssuer: 'Disnaker Jawa Barat',
    siaExpiry: '2027-06-05',
    lockedBy: 'CNT-2026-0445 (Sales Order)',
    projects: [
      {
        contractCode: 'CNT-2026-0445',
        customerName: 'PT Jasa Marga Infra',
        siteName: 'Subang Logistics Hub',
        periodLabel: 'Sep 2026 – Present',
        contractValue: 52000,
        status: ProjectHistoryStatus.ACTIVE,
      },
      {
        contractCode: 'CNT-2025-0512',
        customerName: 'PT PP Persero',
        siteName: 'Batang Industrial Park',
        periodLabel: 'May 2025 – Aug 2026',
        contractValue: 96000,
        status: ProjectHistoryStatus.COMPLETED,
      },
    ],
    repairs: [
      {
        workOrderCode: 'WO-2026-0177',
        repairDate: '2026-08-22',
        issueDescription: 'Leaf spring & brake pad set',
        cost: 5100,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2026-0041',
        repairDate: '2026-03-14',
        issueDescription: 'Engine oil & injector calibration',
        cost: 6800,
        status: RepairWorkOrderStatus.COMPLETED,
      },
    ],
  },
  {
    code: 'VBR-003',
    model: 'Bomag BW 211 D-40',
    category: 'Vibratory Roller',
    serialNo: 'BMG211-33108',
    location: 'Jakarta Main Yard',
    status: EquipmentStatus.AVAILABLE,
    hourMeter: 1940,
    acquisitionCost: 112000,
    lifetimeRevenue: 159000,
    repairSpend: 6800,
    repairBudget: 15000,
    siaNumber: 'SIA-DISNAKER-2026-1204',
    siaIssuer: 'Disnaker DKI Jakarta',
    siaExpiry: '2027-09-18',
    lockedBy: 'Unlocked (Ready for Allocation)',
    projects: [
      {
        contractCode: 'CNT-2026-0301',
        customerName: 'PT Waskita Karya',
        siteName: 'Bekasi Feeder Road',
        periodLabel: 'May 2026 – Nov 2026',
        contractValue: 84000,
        status: ProjectHistoryStatus.COMPLETED,
      },
      {
        contractCode: 'CNT-2025-0722',
        customerName: 'PT Total Bangun',
        siteName: 'Cikarang Dry Port',
        periodLabel: 'Jul 2025 – Mar 2026',
        contractValue: 75000,
        status: ProjectHistoryStatus.COMPLETED,
      },
    ],
    repairs: [
      {
        workOrderCode: 'WO-2026-0228',
        repairDate: '2026-11-15',
        issueDescription: 'Vibration drum rubber mount',
        cost: 3400,
        status: RepairWorkOrderStatus.COMPLETED,
      },
      {
        workOrderCode: 'WO-2025-0891',
        repairDate: '2025-10-30',
        issueDescription: 'Scheduled 1000h PM service',
        cost: 3400,
        status: RepairWorkOrderStatus.COMPLETED,
      },
    ],
  },
];

const INITIAL_CATEGORIES: Array<{ name: string; photoUrl: string }> = [
  {
    name: 'Excavator',
    photoUrl:
      'https://images.unsplash.com/photo-1580901368919-7738efb0f87e?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Bulldozer',
    photoUrl:
      'https://images.unsplash.com/photo-1578319439584-104c94d37305?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Mobile Crane',
    photoUrl:
      'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Wheel Loader',
    photoUrl:
      'https://images.unsplash.com/photo-1566041510639-8d95a2490bfb?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Dump Truck',
    photoUrl:
      'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Vibratory Roller',
    photoUrl:
      'https://images.unsplash.com/photo-1541888946425-d04c00534491?auto=format&fit=crop&w=600&q=80',
  },
];

async function seed(): Promise<void> {
  console.log('Seeding ApexFleet RMS Equipment Categories (6 categories)...');
  const categoryMap = new Map<string, string>();

  for (const cat of INITIAL_CATEGORIES) {
    const saved = await prisma.mstEquipmentCategory.upsert({
      where: { name: cat.name },
      update: {},
      create: {
        name: cat.name,
        photoUrl: cat.photoUrl,
      },
    });
    categoryMap.set(saved.name, saved.id);
  }

  console.log('Seeding ApexFleet RMS Master Equipment (6 units)...');

  const EQUIPMENT_CAPACITIES: Record<string, string> = {
    'EXC-001': '20t',
    'DOZ-004': '22t',
    'CRN-002': '50t',
    'LDR-007': '3.5m³',
    'DMP-011': '24m³',
    'VBR-003': '12t',
  };

  for (const unit of INITIAL_FLEET) {
    const categoryId = categoryMap.get(unit.category) ?? null;
    const capacity = EQUIPMENT_CAPACITIES[unit.code] ?? '';
    const existing = await prisma.mstEquipment.findUnique({
      where: { code: unit.code },
    });

    if (existing) {
      await prisma.mstEquipment.update({
        where: { id: existing.id },
        data: {
          ...(!existing.categoryId && categoryId ? { categoryId } : {}),
          ...(!existing.capacity && capacity ? { capacity } : {}),
        },
      });
      console.log(`  ~ Verified/backfilled ${unit.code} (${capacity})`);
      continue;
    }

    await prisma.mstEquipment.create({
      data: {
        code: unit.code,
        model: unit.model,
        capacity,
        categoryId,
        category: unit.category,
        serialNo: unit.serialNo,
        location: unit.location,
        status: unit.status,
        hourMeter: unit.hourMeter,
        acquisitionCost: unit.acquisitionCost,
        lifetimeRevenue: unit.lifetimeRevenue,
        repairSpend: unit.repairSpend,
        repairBudget: unit.repairBudget,
        siaNumber: unit.siaNumber,
        siaIssuer: unit.siaIssuer,
        siaExpiry: new Date(unit.siaExpiry),
        lockedBy: unit.lockedBy,
        projects: {
          create: unit.projects.map((project) => ({
            contractCode: project.contractCode,
            customerName: project.customerName,
            siteName: project.siteName,
            periodLabel: project.periodLabel,
            contractValue: project.contractValue,
            status: project.status,
          })),
        },
        repairs: {
          create: unit.repairs.map((repair) => ({
            workOrderCode: repair.workOrderCode,
            repairDate: new Date(repair.repairDate),
            issueDescription: repair.issueDescription,
            cost: repair.cost,
            status: repair.status,
          })),
        },
      },
    });
    console.log(`  + Seeded ${unit.code} (${unit.model})`);
  }

  console.log('Seeding Customers & Vendors (mst_party)...');
  const INITIAL_PARTIES = [
    {
      code: 'CUST-001',
      name: 'PT Wijaya Karya (Persero) Tbk',
      partyType: PartyType.CUSTOMER,
      npwp: '01.001.615.2-093.000',
      picName: 'Budi Santoso',
      email: 'procurement@wika.co.id',
      phone: '+62 21 8192808',
      address: 'Jl. D.I. Panjaitan Kav. 9-10, Jakarta Timur',
      paymentTermsDays: 30,
      creditLimit: 2500000000,
      creditTier: CreditTier.TIER_A_EXCELLENT,
      paymentScore: 95,
      avgPaymentDelayDays: 2,
      creditHold: false,
      vendorSpecializations: [] as string[],
    },
    {
      code: 'CUST-002',
      name: 'PT Adhi Karya (Persero) Tbk',
      partyType: PartyType.CUSTOMER,
      npwp: '01.001.610.3-093.000',
      picName: 'Rina Kusuma',
      email: 'project.ops@adhi.co.id',
      phone: '+62 21 7975312',
      address: 'Jl. Raya Pasar Minggu KM. 18, Jakarta Selatan',
      paymentTermsDays: 45,
      creditLimit: 2000000000,
      creditTier: CreditTier.TIER_C_WATCHLIST,
      paymentScore: 68,
      avgPaymentDelayDays: 24,
      creditHold: false,
      vendorSpecializations: [] as string[],
    },
    {
      code: 'CUST-003',
      name: 'PT Pertamina Patra Niaga EPC',
      partyType: PartyType.CUSTOMER,
      npwp: '01.304.221.9-051.000',
      picName: 'Hendra Wijaya',
      email: 'epc.rental@pertamina.com',
      phone: '+62 21 3815111',
      address: 'Menara Standard Chartered, Jl. Prof. Dr. Satrio, Jakarta',
      paymentTermsDays: 30,
      creditLimit: 3500000000,
      creditTier: CreditTier.TIER_A_EXCELLENT,
      paymentScore: 98,
      avgPaymentDelayDays: 0,
      creditHold: false,
      vendorSpecializations: [] as string[],
    },
    {
      code: 'VEND-001',
      name: 'PT United Tractors Tbk',
      partyType: PartyType.VENDOR,
      npwp: '01.000.512.1-092.000',
      picName: 'Andi Pratama',
      email: 'sales.heavy@unitedtractors.com',
      phone: '+62 21 24579999',
      address: 'Jl. Raya Bekasi KM. 22, Cakung, Jakarta Timur',
      paymentTermsDays: 30,
      creditLimit: 0,
      creditTier: CreditTier.TIER_A_EXCELLENT,
      paymentScore: 96,
      avgPaymentDelayDays: 0,
      creditHold: false,
      vendorSpecializations: ['Heavy Equipment Dealer', 'Komatsu Parts', 'Hydraulic Parts'],
    },
    {
      code: 'VEND-002',
      name: 'PT Trakindo Utama',
      partyType: PartyType.VENDOR,
      npwp: '01.002.418.0-092.000',
      picName: 'Dian Permata',
      email: 'fleet.supply@trakindo.co.id',
      phone: '+62 21 29976620',
      address: 'Gedung TMT 1, Jl. Cilandak KKO No. 1, Jakarta Selatan',
      paymentTermsDays: 30,
      creditLimit: 0,
      creditTier: CreditTier.TIER_A_EXCELLENT,
      paymentScore: 94,
      avgPaymentDelayDays: 0,
      creditHold: false,
      vendorSpecializations: ['Heavy Equipment Dealer', 'Caterpillar Parts', 'Undercarriage'],
    },
  ];

  const partyMap = new Map<string, string>();
  for (const party of INITIAL_PARTIES) {
    const saved = await prisma.mstParty.upsert({
      where: { code: party.code },
      update: {
        creditTier: party.creditTier,
        paymentScore: party.paymentScore,
        avgPaymentDelayDays: party.avgPaymentDelayDays,
        vendorSpecializations: party.vendorSpecializations,
      },
      create: party,
    });
    partyMap.set(saved.code, saved.id);
  }

  console.log('Seeding Reference Rates (mst_reference_rate)...');
  const INITIAL_RATES: Array<{
    categoryName: string;
    uom: BillingUom;
    standardHoursPerMonth: number;
    baseRate: number;
    overtimeRate: number;
    standbyRate: number;
    mobDemobFee: number;
    notes: string;
  }> = [
    {
      categoryName: 'Excavator',
      uom: BillingUom.MONTHLY,
      standardHoursPerMonth: 200,
      baseRate: 85000000,
      overtimeRate: 450000,
      standbyRate: 250000,
      mobDemobFee: 12000000,
      notes: 'Standar PC200 200 jam/bulan, exclude BBM',
    },
    {
      categoryName: 'Excavator',
      uom: BillingUom.HOURS,
      standardHoursPerMonth: 200,
      baseRate: 480000,
      overtimeRate: 520000,
      standbyRate: 250000,
      mobDemobFee: 12000000,
      notes: 'Min. charge 50 jam per kontrak',
    },
    {
      categoryName: 'Bulldozer',
      uom: BillingUom.MONTHLY,
      standardHoursPerMonth: 200,
      baseRate: 115000000,
      overtimeRate: 600000,
      standbyRate: 320000,
      mobDemobFee: 16500000,
      notes: 'Standar D6R XL 200 jam/bulan',
    },
    {
      categoryName: 'Mobile Crane',
      uom: BillingUom.MONTHLY,
      standardHoursPerMonth: 200,
      baseRate: 165000000,
      overtimeRate: 900000,
      standbyRate: 450000,
      mobDemobFee: 22000000,
      notes: 'Kapasitas 50 Ton, termasuk operator bersertifikat SIO',
    },
    {
      categoryName: 'Wheel Loader',
      uom: BillingUom.MONTHLY,
      standardHoursPerMonth: 200,
      baseRate: 92000000,
      overtimeRate: 480000,
      standbyRate: 260000,
      mobDemobFee: 14000000,
      notes: 'Bucket 3m3 standar quarry/batching plant',
    },
    {
      categoryName: 'Dump Truck',
      uom: BillingUom.MONTHLY,
      standardHoursPerMonth: 200,
      baseRate: 48000000,
      overtimeRate: 260000,
      standbyRate: 150000,
      mobDemobFee: 6500000,
      notes: 'Hino 500 10-ban kapasitas 24m3',
    },
    {
      categoryName: 'Vibratory Roller',
      uom: BillingUom.MONTHLY,
      standardHoursPerMonth: 200,
      baseRate: 64000000,
      overtimeRate: 350000,
      standbyRate: 200000,
      mobDemobFee: 9500000,
      notes: 'Vibro 10–12 Ton untuk pemadatan jalan',
    },
  ];

  const existingRateCount = await prisma.mstReferenceRate.count({
    where: { deletedAt: null },
  });
  if (existingRateCount === 0) {
    for (const rate of INITIAL_RATES) {
      const categoryId = categoryMap.get(rate.categoryName);
      if (!categoryId) continue;
      await prisma.mstReferenceRate.create({
        data: {
          categoryId,
          uom: rate.uom,
          standardHoursPerMonth: rate.standardHoursPerMonth,
          baseRate: rate.baseRate,
          overtimeRate: rate.overtimeRate,
          standbyRate: rate.standbyRate,
          mobDemobFee: rate.mobDemobFee,
          notes: rate.notes,
        },
      });
    }
  }

  console.log('Seeding Sample Quotations (com_quotation)...');
  const wikaId = partyMap.get('CUST-001');
  const adhiId = partyMap.get('CUST-002');
  const excCatId = categoryMap.get('Excavator');
  const dozCatId = categoryMap.get('Bulldozer');
  const crnCatId = categoryMap.get('Mobile Crane');

  const defaultResponsibilities = [
    { item: 'Operator Bersertifikat (SIO)', borneBy: 'OWNER', notes: 'Termasuk APD standar K3' },
    { item: 'Bahan Bakar (Solar / BBM)', borneBy: 'CUSTOMER', notes: 'Disediakan di site proyek' },
    { item: 'Mobilisasi & Demobilisasi', borneBy: 'CUSTOMER', notes: 'Sesuai biaya mob/demob pada Order Lines' },
    { item: 'Akomodasi & Makan Operator', borneBy: 'CUSTOMER', notes: 'Mess & konsumsi di lokasi proyek' },
    { item: 'Keamanan Unit di Site', borneBy: 'CUSTOMER', notes: 'Pengamanan 24 jam selama masa sewa' },
    { item: 'Perawatan & Sparepart Rutin', borneBy: 'OWNER', notes: 'Preventive maintenance berkala' },
    { item: 'Asuransi Alat Berat (All-Risk)', borneBy: 'OWNER', notes: 'Polis aktif selama kontrak' },
  ];

  if (wikaId && excCatId && dozCatId) {
    const existingQt1 = await prisma.comQuotation.findUnique({
      where: { quotationNo: 'QT/2026/12/0001' },
    });
    const qt1Periods = [
      {
        sequence: 1,
        categoryId: excCatId,
        equipmentType: 'Excavator',
        capacity: '20t',
        startDate: '2027-01-01',
        endDate: '2027-06-30',
        rigger: 0,
        helper: 1,
        steelPlate: 0,
        status: 'Depnaker',
      },
      {
        sequence: 2,
        categoryId: dozCatId,
        equipmentType: 'Bulldozer',
        capacity: '22t',
        startDate: '2027-01-01',
        endDate: '2027-06-30',
        rigger: 0,
        helper: 1,
        steelPlate: 0,
        status: 'Depnaker',
      },
    ];

    if (existingQt1) {
      await prisma.comQuotation.update({
        where: { id: existingQt1.id },
        data: {
          picName: 'Budi Santoso',
          pricelistLabel: 'Public Pricelist (IDR)',
          quotationDate: new Date('2026-12-18'),
          paymentTerm: '30 Days from BAP invoice issuing date',
          workingType: 'Earthwork & Access Road',
          budgetHours: 600,
          budgetAmount: 300000000,
          equipmentPeriods: qt1Periods,
          responsibilities: defaultResponsibilities,
        },
      });
    } else {
      await prisma.comQuotation.create({
        data: {
          quotationNo: 'QT/2026/12/0001',
          customerId: wikaId,
          picName: 'Budi Santoso',
          projectName: 'IKN Infrastructure Access Road Phase 4',
          siteLocation: 'Penajam Paser Utara, Kalimantan Timur',
          pricelistLabel: 'Public Pricelist (IDR)',
          quotationDate: new Date('2026-12-18'),
          validUntil: new Date('2027-01-31'),
          paymentTerm: '30 Days from BAP invoice issuing date',
          workingType: 'Earthwork & Access Road',
          budgetHours: 600,
          budgetAmount: 300000000,
          rentalScheme: RentalScheme.WET,
          status: QuotationStatus.APPROVED,
          subtotal: 313500000,
          discountAmount: 13500000,
          dppAmount: 300000000,
          ppnRate: 11,
          ppnAmount: 33000000,
          grandTotal: 333000000,
          notes: 'Harga termasuk operator bersertifikat SIO, exclude BBM & akomodasi site.',
          equipmentPeriods: qt1Periods,
          responsibilities: defaultResponsibilities,
          createdBy: 'Alex Morgan',
          approvedBy: 'Commercial Director',
          approvedAt: new Date('2026-12-20'),
          items: {
            create: [
              {
                categoryId: excCatId,
                uom: BillingUom.MONTHLY,
                quantity: 2,
                duration: 1,
                refHoursPerMonth: 200,
                unitRate: 85000000,
                overtimeRate: 450000,
                mobDemobFee: 12000000,
                lineSubtotal: 194000000,
              },
              {
                categoryId: dozCatId,
                uom: BillingUom.MONTHLY,
                quantity: 1,
                duration: 1,
                refHoursPerMonth: 200,
                unitRate: 115000000,
                overtimeRate: 600000,
                mobDemobFee: 4500000,
                lineSubtotal: 119500000,
              },
            ],
          },
        },
      });
    }
  }

  if (adhiId && crnCatId) {
    const existingQt2 = await prisma.comQuotation.findUnique({
      where: { quotationNo: 'QT/2026/12/0002' },
    });
    const qt2Periods = [
      {
        sequence: 1,
        categoryId: crnCatId,
        equipmentType: 'Mobile Crane',
        capacity: '50t',
        startDate: '2027-01-10',
        endDate: '2027-04-10',
        rigger: 2,
        helper: 1,
        steelPlate: 4,
        status: 'Depnaker',
      },
    ];

    if (existingQt2) {
      await prisma.comQuotation.update({
        where: { id: existingQt2.id },
        data: {
          picName: 'Rina Kusuma',
          pricelistLabel: 'Public Pricelist (IDR)',
          quotationDate: new Date('2026-12-22'),
          paymentTerm: '45 Days from BAP invoice issuing date',
          workingType: 'Lifting Service',
          budgetHours: 200,
          budgetAmount: 187000000,
          equipmentPeriods: qt2Periods,
          responsibilities: defaultResponsibilities,
        },
      });
    } else {
      await prisma.comQuotation.create({
        data: {
          quotationNo: 'QT/2026/12/0002',
          customerId: adhiId,
          picName: 'Rina Kusuma',
          projectName: 'Patimban Container Yard Crane Erection',
          siteLocation: 'Subang, Jawa Barat',
          pricelistLabel: 'Public Pricelist (IDR)',
          quotationDate: new Date('2026-12-22'),
          validUntil: new Date('2027-01-25'),
          paymentTerm: '45 Days from BAP invoice issuing date',
          workingType: 'Lifting Service',
          budgetHours: 200,
          budgetAmount: 187000000,
          rentalScheme: RentalScheme.WET,
          status: QuotationStatus.PENDING_APPROVAL,
          subtotal: 187000000,
          discountAmount: 0,
          dppAmount: 187000000,
          ppnRate: 11,
          ppnAmount: 20570000,
          grandTotal: 207570000,
          notes: 'Menunggu persetujuan Commercial Manager.',
          equipmentPeriods: qt2Periods,
          responsibilities: defaultResponsibilities,
          createdBy: 'Alex Morgan',
          items: {
            create: [
              {
                categoryId: crnCatId,
                uom: BillingUom.MONTHLY,
                quantity: 1,
                duration: 1,
                refHoursPerMonth: 200,
                unitRate: 165000000,
                overtimeRate: 900000,
                mobDemobFee: 22000000,
                lineSubtotal: 187000000,
              },
            ],
          },
        },
      });
    }
  }

  console.log('Seeding Sample Fleet Allocations (ops_equipment_allocation)...');
  const existingAllocCount = await prisma.opsEquipmentAllocation.count();
  if (existingAllocCount === 0) {
    const excUnit = await prisma.mstEquipment.findUnique({ where: { code: 'EXC-001' } });
    const dozUnit = await prisma.mstEquipment.findUnique({ where: { code: 'DOZ-004' } });
    const crnUnit = await prisma.mstEquipment.findUnique({ where: { code: 'CRN-002' } });
    const ldrUnit = await prisma.mstEquipment.findUnique({ where: { code: 'LDR-007' } });

    const seedAllocs: Array<{
      equipmentId: string;
      referenceNo: string;
      customerName: string;
      projectName: string;
      siteLocation: string;
      marketingPic: string;
      allocationType: AllocationType;
      status: AllocationStatus;
      reservedFrom: Date;
      reservedTo: Date;
      expiresAt: Date | null;
    }> = [];

    if (excUnit) {
      seedAllocs.push({
        equipmentId: excUnit.id,
        referenceNo: 'CNT-2026-0412',
        customerName: 'PT Wijaya Karya (Persero) Tbk',
        projectName: 'IKN Infrastructure Sector 3',
        siteLocation: 'Penajam Paser Utara, Kaltim',
        marketingPic: 'Alex Morgan',
        allocationType: AllocationType.HARD_BOOKING,
        status: AllocationStatus.ACTIVE,
        reservedFrom: new Date('2026-12-01'),
        reservedTo: new Date('2027-02-28'),
        expiresAt: null,
      });
    }
    if (dozUnit) {
      seedAllocs.push({
        equipmentId: dozUnit.id,
        referenceNo: 'CNT-2026-0388',
        customerName: 'PT Bukit Asam Partner',
        projectName: 'Kaltim Coal Mining Pit B',
        siteLocation: 'Kutai Kartanegara, Kaltim',
        marketingPic: 'Alex Morgan',
        allocationType: AllocationType.HARD_BOOKING,
        status: AllocationStatus.ACTIVE,
        reservedFrom: new Date('2026-12-01'),
        reservedTo: new Date('2027-03-31'),
        expiresAt: null,
      });
    }
    if (crnUnit) {
      seedAllocs.push({
        equipmentId: crnUnit.id,
        referenceNo: 'QT/2026/12/0002',
        customerName: 'PT Adhi Karya (Persero) Tbk',
        projectName: 'Patimban Container Yard Crane Erection',
        siteLocation: 'Subang, Jawa Barat',
        marketingPic: 'Rina Kusuma',
        allocationType: AllocationType.SOFT_BOOKING,
        status: AllocationStatus.ACTIVE,
        reservedFrom: new Date('2027-01-10'),
        reservedTo: new Date('2027-04-10'),
        expiresAt: new Date('2027-01-01'),
      });
    }
    if (ldrUnit) {
      seedAllocs.push({
        equipmentId: ldrUnit.id,
        referenceNo: 'WO-2026-0302',
        customerName: 'Internal Workshop',
        projectName: 'Transmission Torque Converter Overhaul',
        siteLocation: 'Central Workshop — Bay 3',
        marketingPic: 'Workshop Head',
        allocationType: AllocationType.MAINTENANCE_BLOCK,
        status: AllocationStatus.ACTIVE,
        reservedFrom: new Date('2026-12-10'),
        reservedTo: new Date('2027-01-15'),
        expiresAt: null,
      });
    }

    if (seedAllocs.length > 0) {
      await prisma.opsEquipmentAllocation.createMany({ data: seedAllocs });
    }
  }

  console.log('Seeding Master Unit of Measure (mst_uom — 6 default UoMs)...');
  const INITIAL_UOMS = [
    {
      code: 'HR',
      name: 'Hour (Per Jam)',
      billingBasis: UomBillingBasis.HOURLY_TIMESHEET,
      hoursMultiplier: 1,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.ACTUAL_HOURS,
      description: 'Penagihan murni berdasarkan jam kerja aktual di Timesheet.',
    },
    {
      code: 'SHIFT-8H',
      name: 'Daily / Shift (8 Jam)',
      billingBasis: UomBillingBasis.HOURLY_TIMESHEET,
      hoursMultiplier: 8,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.ACTUAL_HOURS,
      description: '1 Shift standar = 8 jam normal (Morning 4h + Afternoon 4h).',
    },
    {
      code: 'MO-200H',
      name: 'Monthly (200 Jam)',
      billingBasis: UomBillingBasis.MONTHLY_MIN_HOURS,
      hoursMultiplier: 200,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.ACTUAL_HOURS,
      description: 'Kontrak bulanan standar 200 jam; dapat diset Actual Hours atau Min-Charge Guarantee di SO.',
    },
    {
      code: 'MO-175H',
      name: 'Monthly (175 Jam)',
      billingBasis: UomBillingBasis.MONTHLY_MIN_HOURS,
      hoursMultiplier: 175,
      requiresTimesheet: true,
      defaultChargeRule: ChargeRule.MIN_CHARGE_GUARANTEE,
      description: 'Kontrak bulanan dengan jaminan minimum 175 jam per bulan.',
    },
    {
      code: 'MO-FIXED',
      name: 'Monthly Fixed (Dry)',
      billingBasis: UomBillingBasis.FIXED_MONTHLY,
      hoursMultiplier: 1,
      requiresTimesheet: false,
      defaultChargeRule: ChargeRule.FIXED,
      description: 'Sewa bulanan tetap tanpa operator (Dry Rental), tidak memerlukan Timesheet.',
    },
    {
      code: 'LS',
      name: 'Lumpsum / Package',
      billingBasis: UomBillingBasis.LUMPSUM,
      hoursMultiplier: 1,
      requiresTimesheet: false,
      defaultChargeRule: ChargeRule.FIXED,
      description: 'Harga borongan paket proyek tanpa perhitungan jam Timesheet.',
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

  console.log('Seeding Master Products & CoA Mapping (mst_product — 8 default products)...');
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
      description: 'Tarif lembur (Overtime) alat berat di luar jam normal & hari Minggu.',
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
      description: 'Biaya mobilisasi (50% saat DO Delivered) & demobilisasi (50% saat DO Returned).',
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
      description: 'Tarif jasa operator bersertifikat SIO (khusus WET Rental).',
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
      description: 'Tenaga kerja pendukung lapangan (Rigger, Helper, Signalman).',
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

  console.log('Seeding Chart of Accounts (acc_coa — PSAK Standard)...');
  const INITIAL_COA = [
    { code: '1101', name: 'Kas & Bank Operasional', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1102', name: 'Piutang Usaha (Accounts Receivable)', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1103', name: 'Persediaan Sparepart & Consumable', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1104', name: 'PPN Masukan (VAT Input)', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1105', name: 'Pajak Dibayar Dimuka — PPh Pasal 23', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1106', name: 'Pendapatan Masih Harus Diterima (Unbilled Revenue)', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1201', name: 'Aset Tetap — Alat Berat', accountType: AccountType.ASSET, normalBalance: NormalBalance.DEBIT },
    { code: '1202', name: 'Akumulasi Penyusutan — Alat Berat', accountType: AccountType.ASSET, normalBalance: NormalBalance.CREDIT },
    { code: '2101', name: 'Hutang Usaha (Accounts Payable)', accountType: AccountType.LIABILITY, normalBalance: NormalBalance.CREDIT },
    { code: '2102', name: 'Hutang PPN Keluaran (VAT Output)', accountType: AccountType.LIABILITY, normalBalance: NormalBalance.CREDIT },
    { code: '2103', name: 'Pendapatan Diterima Dimuka (Unearned Revenue)', accountType: AccountType.LIABILITY, normalBalance: NormalBalance.CREDIT },
    { code: '3101', name: 'Modal Disetor', accountType: AccountType.EQUITY, normalBalance: NormalBalance.CREDIT },
    { code: '3201', name: 'Laba Ditahan (Retained Earnings)', accountType: AccountType.EQUITY, normalBalance: NormalBalance.CREDIT },
    { code: '4101', name: 'Pendapatan Sewa Alat Berat', accountType: AccountType.REVENUE, normalBalance: NormalBalance.CREDIT },
    { code: '4102', name: 'Pendapatan Mobilisasi & Demobilisasi', accountType: AccountType.REVENUE, normalBalance: NormalBalance.CREDIT },
    { code: '4104', name: 'Pendapatan Jasa Operator', accountType: AccountType.REVENUE, normalBalance: NormalBalance.CREDIT },
    { code: '4105', name: 'Pendapatan Jasa Pendukung Proyek', accountType: AccountType.REVENUE, normalBalance: NormalBalance.CREDIT },
    { code: '4109', name: 'Potongan / Retur Sewa (Credit Note)', accountType: AccountType.REVENUE, normalBalance: NormalBalance.DEBIT },
    { code: '5101', name: 'Beban Perawatan & Perbaikan (Maintenance)', accountType: AccountType.EXPENSE, normalBalance: NormalBalance.DEBIT },
    { code: '5102', name: 'Beban Penyusutan Alat Berat', accountType: AccountType.EXPENSE, normalBalance: NormalBalance.DEBIT },
    { code: '5103', name: 'Beban Operator & Mobilisasi', accountType: AccountType.EXPENSE, normalBalance: NormalBalance.DEBIT },
    { code: '6101', name: 'Beban Gaji & Administrasi Kantor', accountType: AccountType.EXPENSE, normalBalance: NormalBalance.DEBIT },
  ];

  for (const coa of INITIAL_COA) {
    await prisma.accCoa.upsert({
      where: { code: coa.code },
      update: {},
      create: coa,
    });
  }

  console.log('Seeding Accounting Periods (acc_period — 2026-11 to 2027-06)...');
  const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const PERIODS = [
    { year: 2026, month: 11 },
    { year: 2026, month: 12 },
    { year: 2027, month: 1 },
    { year: 2027, month: 2 },
    { year: 2027, month: 3 },
    { year: 2027, month: 4 },
    { year: 2027, month: 5 },
    { year: 2027, month: 6 },
  ];

  for (const p of PERIODS) {
    await prisma.accPeriod.upsert({
      where: { year_month: { year: p.year, month: p.month } },
      update: {},
      create: {
        year: p.year,
        month: p.month,
        label: `${MONTH_LABELS[p.month - 1]} ${p.year}`,
        status: AccountingPeriodStatus.OPEN,
      },
    });
  }

  console.log('Seeding RBAC Roles, Permissions & Default Super Admin...');
  await ensureDefaultRbacSeed(prisma);

  console.log('Seeding complete.');
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
