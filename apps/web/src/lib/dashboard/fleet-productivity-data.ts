export type ProductivityPeriodMode = 'CALENDAR' | 'FISCAL';

export interface EquipmentTypeDefinition {
  code: string;
  name: string;
  baseFleetSize: number;
  baseUtil: number; // 0..1
  baseRepairRatio: number;
  baseSoftRatio: number;
}

export interface FleetTypeMonthBreakdown {
  typeCode: string;
  typeName: string;
  totalUnits: number;
  hardBooked: number;
  idle: number;
  underRepair: number;
  softBooked: number;
  utilizationPct: number;
}

export interface FleetMonthSnapshot {
  monthKey: string; // YYYY-MM
  shortLabel: string; // e.g. "Dec 26"
  fullLabel: string; // e.g. "Dec 2026"
  year: number;
  month: number; // 1..12
  byType: FleetTypeMonthBreakdown[];
}

export interface ClientProjectAssignmentItem {
  id: string;
  label: string;
  client: string;
  project: string;
  units: number;
}

export interface LocationBreakdownItem {
  location: string;
  totalUnits: number;
  hardBooked: number;
  idle: number;
  underRepair: number;
  softBooked: number;
  utilizationPct: number;
}

export interface FleetConditionItem {
  statusLabel: string;
  count: number;
}

export interface ScheduledMovementItem {
  id: string;
  equipNo: string;
  typeCode: string;
  action: 'Mob' | 'Demob';
  etdLabel: string; // e.g. "06 Jan 2027" or "TBA"
  etdSortKey: string; // ISO date or "9999-99-99" for TBA
  client: string;
  site: string;
  pic: string;
}

export const PRODUCTIVITY_YEARS = [2026, 2027, 2028] as const;

export const EQUIPMENT_TYPE_CATALOG: EquipmentTypeDefinition[] = [
  {
    code: 'RC',
    name: 'Rough Terrain Crane',
    baseFleetSize: 54,
    baseUtil: 0.72,
    baseRepairRatio: 0.05,
    baseSoftRatio: 0.04,
  },
  {
    code: 'CC',
    name: 'Crawler Crane',
    baseFleetSize: 38,
    baseUtil: 0.76,
    baseRepairRatio: 0.06,
    baseSoftRatio: 0.05,
  },
  {
    code: 'EX',
    name: 'Excavator',
    baseFleetSize: 36,
    baseUtil: 0.74,
    baseRepairRatio: 0.08,
    baseSoftRatio: 0.04,
  },
  {
    code: 'MC',
    name: 'Mobile Crane',
    baseFleetSize: 32,
    baseUtil: 0.68,
    baseRepairRatio: 0.06,
    baseSoftRatio: 0.05,
  },
  {
    code: 'TC',
    name: 'Tower Crane',
    baseFleetSize: 28,
    baseUtil: 0.82,
    baseRepairRatio: 0.03,
    baseSoftRatio: 0.03,
  },
  {
    code: 'GE',
    name: 'Generator Set',
    baseFleetSize: 26,
    baseUtil: 0.42,
    baseRepairRatio: 0.04,
    baseSoftRatio: 0.06,
  },
  {
    code: 'TH',
    name: 'Telehandler',
    baseFleetSize: 24,
    baseUtil: 0.64,
    baseRepairRatio: 0.05,
    baseSoftRatio: 0.05,
  },
  {
    code: 'FL',
    name: 'Forklift',
    baseFleetSize: 22,
    baseUtil: 0.81,
    baseRepairRatio: 0.04,
    baseSoftRatio: 0.03,
  },
  {
    code: 'BD',
    name: 'Bulldozer',
    baseFleetSize: 18,
    baseUtil: 0.78,
    baseRepairRatio: 0.07,
    baseSoftRatio: 0.04,
  },
  {
    code: 'WL',
    name: 'Wheel Loader',
    baseFleetSize: 16,
    baseUtil: 0.69,
    baseRepairRatio: 0.09,
    baseSoftRatio: 0.05,
  },
  {
    code: 'DT',
    name: 'Dump Truck',
    baseFleetSize: 14,
    baseUtil: 0.88,
    baseRepairRatio: 0.05,
    baseSoftRatio: 0.02,
  },
  {
    code: 'VR',
    name: 'Vibratory Roller',
    baseFleetSize: 12,
    baseUtil: 0.58,
    baseRepairRatio: 0.06,
    baseSoftRatio: 0.06,
  },
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// Deterministic seasonal curve simulating strong H1/mid-year demand and tapering forward visibility
function getSeasonalFactor(year: number, month: number, typeIdx: number): number {
  const yearOffset = year === 2026 ? 0.04 : year === 2027 ? -0.02 : -0.14;
  // Forward visibility gradually tapers in later months of future years
  const monthWave =
    Math.sin(((month - 2) / 12) * Math.PI * 2) * 0.09 +
    Math.cos(((month + typeIdx) / 6) * Math.PI) * 0.05;
  const forwardTaper =
    year >= 2027 && month >= 6 ? -((month - 5) * 0.028) : 0;
  return yearOffset + monthWave + forwardTaper;
}

/**
 * Official ApexFleet RMS Fleet Utilization formula:
 * Utilization (%) = (Hard Booked / Total Fleet) * 100
 * Consistent with Executive Summary (onRentalCount / totalFleet * 100).
 */
export function computeUtilizationPct(
  hardBooked: number,
  totalFleet: number,
): number {
  if (totalFleet <= 0) return 0;
  return Math.round((hardBooked / totalFleet) * 100);
}

export function buildProductivityYearSeries(
  periodMode: ProductivityPeriodMode,
  selectedYear: number,
): FleetMonthSnapshot[] {
  const months: Array<{ year: number; month: number }> = [];

  if (periodMode === 'CALENDAR') {
    for (let m = 1; m <= 12; m += 1) {
      months.push({ year: selectedYear, month: m });
    }
  } else {
    // Fiscal Year: Apr (selectedYear) -> Mar (selectedYear + 1)
    for (let m = 4; m <= 12; m += 1) {
      months.push({ year: selectedYear, month: m });
    }
    for (let m = 1; m <= 3; m += 1) {
      months.push({ year: selectedYear + 1, month: m });
    }
  }

  return months.map(({ year, month }) => {
    const shortM = SHORT_MONTHS[month - 1];
    const shortY = String(year).slice(-2);
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;

    const byType: FleetTypeMonthBreakdown[] = EQUIPMENT_TYPE_CATALOG.map(
      (def, idx) => {
        const fleetGrowth = year === 2026 ? 0 : year === 2027 ? 1 : 2;
        const totalUnits = def.baseFleetSize + (idx % 3 === 0 ? fleetGrowth : 0);

        const seasonal = getSeasonalFactor(year, month, idx);
        const repairRatio = Math.min(
          0.16,
          Math.max(0.02, def.baseRepairRatio + ((month + idx) % 3 - 1) * 0.012),
        );
        const softRatio = Math.min(
          0.14,
          Math.max(
            0.02,
            def.baseSoftRatio + (year >= 2027 ? 0.025 : 0) + ((month + idx) % 2) * 0.01,
          ),
        );

        const underRepair = Math.max(1, Math.round(totalUnits * repairRatio));
        const softBooked = Math.max(0, Math.round(totalUnits * softRatio));
        const operationalPool = Math.max(0, totalUnits - underRepair - softBooked);

        const rawUtil = Math.min(
          0.96,
          Math.max(0.18, def.baseUtil + seasonal),
        );
        const hardBooked = Math.min(
          operationalPool,
          Math.max(0, Math.round(operationalPool * rawUtil)),
        );
        const idle = Math.max(0, operationalPool - hardBooked);

        return {
          typeCode: def.code,
          typeName: def.name,
          totalUnits,
          hardBooked,
          idle,
          underRepair,
          softBooked,
          utilizationPct: computeUtilizationPct(hardBooked, totalUnits),
        };
      },
    );

    return {
      monthKey,
      shortLabel: `${shortM} ${shortY}`,
      fullLabel: `${shortM} ${year}`,
      year,
      month,
      byType,
    };
  });
}

const CLIENT_PROJECT_TEMPLATES: Array<{
  id: string;
  client: string;
  project: string;
  weight: number;
  primaryTypes: string[];
}> = [
  {
    id: 'wika-ikn',
    client: 'PT Wijaya Karya',
    project: 'IKN Sector 3',
    weight: 0.145,
    primaryTypes: ['CC', 'EX', 'BD', 'RC'],
  },
  {
    id: 'pertamina-rdmp',
    client: 'Pertamina EPC',
    project: 'RDMP Balikpapan',
    weight: 0.12,
    primaryTypes: ['RC', 'CC', 'MC', 'GE'],
  },
  {
    id: 'petrosea-awakmas',
    client: 'Petrosea',
    project: 'Awakmas Gold',
    weight: 0.105,
    primaryTypes: ['EX', 'BD', 'DT', 'WL'],
  },
  {
    id: 'adhi-patimban',
    client: 'PT Adhi Karya',
    project: 'Patimban Port Ph.2',
    weight: 0.095,
    primaryTypes: ['CC', 'MC', 'TC', 'RC'],
  },
  {
    id: 'mrt-jakarta',
    client: 'MRT Jakarta JV',
    project: 'CP202 Phase 2A',
    weight: 0.088,
    primaryTypes: ['TC', 'CC', 'TH', 'FL'],
  },
  {
    id: 'pp-batang',
    client: 'PT PP Persero',
    project: 'KIT Batang Zone B',
    weight: 0.078,
    primaryTypes: ['EX', 'VR', 'BD', 'DT'],
  },
  {
    id: 'vale-pomalaa',
    client: 'Vale Indonesia',
    project: 'Pomalaa Smelter',
    weight: 0.072,
    primaryTypes: ['RC', 'CC', 'TH', 'GE'],
  },
  {
    id: 'freeport-timika',
    client: 'Freeport Subcon',
    project: 'Timika Logistics',
    weight: 0.065,
    primaryTypes: ['FL', 'TH', 'MC', 'WL'],
  },
  {
    id: 'hk-trans-sumatra',
    client: 'Hutama Karya',
    project: 'Trans Sumatra Sec.4',
    weight: 0.058,
    primaryTypes: ['VR', 'EX', 'BD', 'DT'],
  },
  {
    id: 'semen-tuban',
    client: 'Semen Nusantara',
    project: 'Tuban Quarry',
    weight: 0.05,
    primaryTypes: ['WL', 'DT', 'EX', 'GE'],
  },
];

export function buildTopClientProjectsForMonth(
  snapshot: FleetMonthSnapshot,
  selectedTypeCode: string | null,
): { items: ClientProjectAssignmentItem[]; totalAssignedUnits: number; totalProjectsCount: number } {
  const rows = selectedTypeCode
    ? snapshot.byType.filter((t) => t.typeCode === selectedTypeCode)
    : snapshot.byType;
  const totalHardBooked = rows.reduce((sum, r) => sum + r.hardBooked, 0);

  if (totalHardBooked <= 0) {
    return { items: [], totalAssignedUnits: 0, totalProjectsCount: 0 };
  }

  const seed = snapshot.year * 13 + snapshot.month * 7;
  const weighted = CLIENT_PROJECT_TEMPLATES.map((tpl, idx) => {
    const typeBoost =
      selectedTypeCode && tpl.primaryTypes.includes(selectedTypeCode)
        ? 1.75
        : selectedTypeCode
          ? 0.45
          : 1;
    const jitter = 0.88 + (((seed + idx * 17) % 25) / 100);
    return {
      ...tpl,
      effectiveWeight: tpl.weight * typeBoost * jitter,
    };
  });

  const weightSum = weighted.reduce((s, w) => s + w.effectiveWeight, 0);
  const items: ClientProjectAssignmentItem[] = weighted
    .map((w) => {
      const units = Math.max(
        0,
        Math.round((w.effectiveWeight / weightSum) * totalHardBooked * 0.78),
      );
      return {
        id: w.id,
        label: `${w.client} – ${w.project}`,
        client: w.client,
        project: w.project,
        units,
      };
    })
    .filter((i) => i.units > 0)
    .sort((a, b) => b.units - a.units)
    .slice(0, 10);

  return {
    items,
    totalAssignedUnits: totalHardBooked,
    totalProjectsCount: selectedTypeCode ? Math.max(items.length, 6) : 34,
  };
}

const LOCATION_TEMPLATES: Array<{
  location: string;
  isMainYard: boolean;
  shareWeight: number;
  localUtilBias: number;
}> = [
  { location: 'Jakarta Main Yard', isMainYard: true, shareWeight: 0.25, localUtilBias: 0.24 },
  { location: 'Cikarang Depot', isMainYard: true, shareWeight: 0.14, localUtilBias: 0.62 },
  { location: 'Balikpapan (RDMP)', isMainYard: false, shareWeight: 0.12, localUtilBias: 0.96 },
  { location: 'IKN Kaltim', isMainYard: false, shareWeight: 0.11, localUtilBias: 0.95 },
  { location: 'Awakmas', isMainYard: false, shareWeight: 0.09, localUtilBias: 1.0 },
  { location: 'Patimban Port', isMainYard: false, shareWeight: 0.08, localUtilBias: 0.92 },
  { location: 'Pomalaa Smelter', isMainYard: false, shareWeight: 0.07, localUtilBias: 1.0 },
  { location: 'Timika Site', isMainYard: false, shareWeight: 0.055, localUtilBias: 0.94 },
  { location: 'Batang Industrial', isMainYard: false, shareWeight: 0.045, localUtilBias: 0.88 },
  { location: 'Cilegon Plant', isMainYard: false, shareWeight: 0.04, localUtilBias: 0.82 },
];

export function buildTopLocationsForMonth(
  snapshot: FleetMonthSnapshot,
  selectedTypeCode: string | null,
): LocationBreakdownItem[] {
  const rows = selectedTypeCode
    ? snapshot.byType.filter((t) => t.typeCode === selectedTypeCode)
    : snapshot.byType;

  const totalUnits = rows.reduce((s, r) => s + r.totalUnits, 0);
  const totalHardBooked = rows.reduce((s, r) => s + r.hardBooked, 0);
  const totalIdle = rows.reduce((s, r) => s + r.idle, 0);
  const totalRepair = rows.reduce((s, r) => s + r.underRepair, 0);
  const totalSoft = rows.reduce((s, r) => s + r.softBooked, 0);

  if (totalUnits <= 0) return [];

  const monthUtil = computeUtilizationPct(totalHardBooked, totalUnits) / 100;
  let remHard = totalHardBooked;
  let remIdle = totalIdle;
  let remRepair = totalRepair;
  let remSoft = totalSoft;

  const built = LOCATION_TEMPLATES.map((tpl, idx) => {
    const isLast = idx === LOCATION_TEMPLATES.length - 1;
    const targetTotal = isLast
      ? Math.max(0, remHard + remIdle + remRepair + remSoft)
      : Math.max(1, Math.round(totalUnits * tpl.shareWeight));

    let underRepair = 0;
    let softBooked = 0;
    let idle = 0;
    let hardBooked = 0;

    if (tpl.isMainYard) {
      // Main yards concentrate idle, repair, and soft-booked units
      const yardShare = idx === 0 ? 0.65 : 0.35;
      underRepair = Math.min(remRepair, Math.round(totalRepair * yardShare));
      softBooked = Math.min(remSoft, Math.round(totalSoft * yardShare));
      const desiredHard = Math.round(
        targetTotal * Math.min(0.85, tpl.localUtilBias * (monthUtil + 0.25)),
      );
      hardBooked = Math.min(remHard, Math.max(0, desiredHard));
      idle = Math.min(
        remIdle,
        Math.max(0, targetTotal - hardBooked - underRepair - softBooked),
      );
    } else {
      // Project sites are overwhelmingly hard-booked
      const desiredHard = Math.round(targetTotal * tpl.localUtilBias);
      hardBooked = Math.min(remHard, desiredHard);
      idle = Math.min(remIdle, Math.max(0, targetTotal - hardBooked));
      underRepair = Math.min(remRepair, idx % 3 === 0 ? 1 : 0);
      softBooked = Math.min(remSoft, idx % 4 === 0 ? 1 : 0);
    }

    remHard = Math.max(0, remHard - hardBooked);
    remIdle = Math.max(0, remIdle - idle);
    remRepair = Math.max(0, remRepair - underRepair);
    remSoft = Math.max(0, remSoft - softBooked);

    const locTotal = hardBooked + idle + underRepair + softBooked;
    return {
      location: tpl.location,
      totalUnits: locTotal,
      hardBooked,
      idle,
      underRepair,
      softBooked,
      utilizationPct: computeUtilizationPct(hardBooked, locTotal),
    };
  })
    .filter((l) => l.totalUnits > 0)
    .sort((a, b) => b.totalUnits - a.totalUnits);

  return built;
}

export function buildCurrentFleetConditions(
  snapshot: FleetMonthSnapshot,
  selectedTypeCode: string | null,
): FleetConditionItem[] {
  const rows = selectedTypeCode
    ? snapshot.byType.filter((t) => t.typeCode === selectedTypeCode)
    : snapshot.byType;

  const totalHardBooked = rows.reduce((s, r) => s + r.hardBooked, 0);
  const totalIdle = rows.reduce((s, r) => s + r.idle, 0);
  const totalRepair = rows.reduce((s, r) => s + r.underRepair, 0);
  const totalSoft = rows.reduce((s, r) => s + r.softBooked, 0);

  const onWorkClean = Math.max(0, Math.round(totalHardBooked * 0.91));
  const onWorkNeedService = Math.max(0, Math.round(totalHardBooked * 0.06));
  const underDelivery = Math.max(0, totalHardBooked - onWorkClean - onWorkNeedService);

  const readyAvailable = Math.max(0, Math.round(totalIdle * 0.86));
  const standbyOnSite = Math.max(0, totalIdle - readyAvailable);

  const underRepairActive = Math.max(0, Math.round(totalRepair * 0.6));
  const waitingParts = Math.max(0, Math.round(totalRepair * 0.28));
  const breakdown = Math.max(0, totalRepair - underRepairActive - waitingParts);

  return [
    { statusLabel: 'On Work (On Rental)', count: onWorkClean },
    { statusLabel: 'Available (Ready)', count: readyAvailable },
    { statusLabel: 'Soft Booked (Pipeline)', count: totalSoft },
    { statusLabel: 'Under Repair', count: underRepairActive },
    { statusLabel: 'On Work (Need PM)', count: onWorkNeedService },
    { statusLabel: 'Standby on Site', count: standbyOnSite },
    { statusLabel: 'Waiting Parts', count: waitingParts },
    { statusLabel: 'Under Delivery (Mob)', count: underDelivery },
    { statusLabel: 'Breakdown', count: breakdown },
  ]
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
}

export const SAMPLE_SCHEDULED_MOVEMENTS: ScheduledMovementItem[] = [
  {
    id: 'mv-1',
    equipNo: 'RC-2221 (50t)',
    typeCode: 'RC',
    action: 'Mob',
    etdLabel: '28 Dec 2026',
    etdSortKey: '2026-12-28',
    client: 'Pertamina EPC',
    site: 'RDMP Balikpapan',
    pic: 'Aji Pratama',
  },
  {
    id: 'mv-2',
    equipNo: 'EX-2305 (20t)',
    typeCode: 'EX',
    action: 'Demob',
    etdLabel: '29 Dec 2026',
    etdSortKey: '2026-12-29',
    client: 'PT Wijaya Karya',
    site: 'IKN Sector 3',
    pic: 'Aji Pratama',
  },
  {
    id: 'mv-3',
    equipNo: 'CC-2127 (100t)',
    typeCode: 'CC',
    action: 'Demob',
    etdLabel: '30 Dec 2026',
    etdSortKey: '2026-12-30',
    client: 'PT Adhi Karya',
    site: 'Patimban Port',
    pic: 'Ardi Wijaya',
  },
  {
    id: 'mv-4',
    equipNo: 'MC-3402 (55t)',
    typeCode: 'MC',
    action: 'Mob',
    etdLabel: '03 Jan 2027',
    etdSortKey: '2027-01-03',
    client: 'MRT Jakarta JV',
    site: 'CP202 Phase 2A',
    pic: 'Andin Saputra',
  },
  {
    id: 'mv-5',
    equipNo: 'RC-2225 (75t)',
    typeCode: 'RC',
    action: 'Mob',
    etdLabel: '06 Jan 2027',
    etdSortKey: '2027-01-06',
    client: 'Vale Indonesia',
    site: 'Pomalaa Smelter',
    pic: 'Ardi Wijaya',
  },
  {
    id: 'mv-6',
    equipNo: 'BD-1042 (22t)',
    typeCode: 'BD',
    action: 'Mob',
    etdLabel: '09 Jan 2027',
    etdSortKey: '2027-01-09',
    client: 'Petrosea',
    site: 'Awakmas Gold',
    pic: 'Dendhy K.',
  },
  {
    id: 'mv-7',
    equipNo: 'TC-1208 (10t)',
    typeCode: 'TC',
    action: 'Demob',
    etdLabel: '14 Jan 2027',
    etdSortKey: '2027-01-14',
    client: 'PT PP Persero',
    site: 'KIT Batang',
    pic: 'Andin Saputra',
  },
  {
    id: 'mv-8',
    equipNo: 'WL-0712 (3.5m³)',
    typeCode: 'WL',
    action: 'Mob',
    etdLabel: '18 Jan 2027',
    etdSortKey: '2027-01-18',
    client: 'Semen Nusantara',
    site: 'Tuban Quarry',
    pic: 'Alvin H.',
  },
  {
    id: 'mv-9',
    equipNo: 'CC-1012 (80t)',
    typeCode: 'CC',
    action: 'Mob',
    etdLabel: 'TBA',
    etdSortKey: '9999-99-99',
    client: 'Hutama Karya',
    site: 'Trans Sumatra',
    pic: 'Dendhy K.',
  },
  {
    id: 'mv-10',
    equipNo: 'FL-1104 (10t)',
    typeCode: 'FL',
    action: 'Mob',
    etdLabel: 'TBA',
    etdSortKey: '9999-99-99',
    client: 'Freeport Subcon',
    site: 'Timika Site',
    pic: 'Alvin H.',
  },
  {
    id: 'mv-11',
    equipNo: 'GE-1111 (500kVA)',
    typeCode: 'GE',
    action: 'Mob',
    etdLabel: 'TBA',
    etdSortKey: '9999-99-99',
    client: 'Pertamina EPC',
    site: 'Cilegon Plant',
    pic: 'Alvin H.',
  },
];
