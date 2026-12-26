'use client';

import type {
  AllocationType,
  CreateAllocationPayload,
  DeliveryOrderDto,
  EquipmentAllocationDto,
  EquipmentCategoryDto,
  EquipmentDto,
} from '@apexfleet/shared-types';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Plus,
  Search,
  Truck,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { fetchAllocationList } from '@/lib/api/booking.api';
import { formatDisplayDate } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface BookingCalendarViewProps {
  fleet: EquipmentDto[];
  categories: EquipmentCategoryDto[];
  allocations: EquipmentAllocationDto[];
  deliveryOrders: DeliveryOrderDto[];
  onCreateAllocation: (payload: CreateAllocationPayload) => Promise<void>;
  onReleaseAllocation: (id: string, reason: string) => Promise<void>;
}

interface TimelineMonth {
  key: string;
  year: number;
  month: number;
  label: string;
  startIso: string;
  endIso: string;
}

type BarVisualStatus =
  | 'SOFT_BOOKING'
  | 'HARD_BOOKING'
  | 'DELIVERED'
  | 'MAINTENANCE_BLOCK';

interface GanttBarItem {
  id: string;
  equipmentId: string;
  visualStatus: BarVisualStatus;
  title: string;
  subtitle: string;
  fromIso: string;
  toIso: string;
  allocation: EquipmentAllocationDto | null;
  deliveryOrder: DeliveryOrderDto | null;
}

const MONTH_NAMES = [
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

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildTimelineMonths(
  startYear: number,
  startMonth: number,
  count: number,
): TimelineMonth[] {
  const result: TimelineMonth[] = [];
  let y = startYear;
  let m = startMonth;
  for (let i = 0; i < count; i += 1) {
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    result.push({
      key: `${y}-${pad2(m)}`,
      year: y,
      month: m,
      label: `${MONTH_NAMES[m - 1]} ${y}`,
      startIso: `${y}-${pad2(m)}-01`,
      endIso: `${y}-${pad2(m)}-${pad2(lastDay)}`,
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return result;
}

function isoToUtcMs(iso: string): number {
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`).getTime();
}

function assignLanes(bars: GanttBarItem[]): Array<GanttBarItem & { lane: number }> {
  const sorted = [...bars].sort((a, b) => a.fromIso.localeCompare(b.fromIso));
  const laneEnds: string[] = [];
  return sorted.map((bar) => {
    let assigned = -1;
    for (let i = 0; i < laneEnds.length; i += 1) {
      if (laneEnds[i] < bar.fromIso) {
        assigned = i;
        laneEnds[i] = bar.toIso;
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneEnds.length;
      laneEnds.push(bar.toIso);
    }
    return { ...bar, lane: assigned };
  });
}

export function BookingCalendarView({
  fleet,
  categories,
  allocations,
  deliveryOrders,
  onCreateAllocation,
  onReleaseAllocation,
}: BookingCalendarViewProps) {
  const { t } = useI18n();
  const now = new Date();
  const [windowStartYear, setWindowStartYear] = useState(now.getFullYear());
  const [windowStartMonth, setWindowStartMonth] = useState(now.getMonth() + 1);
  const [monthSpan, setMonthSpan] = useState<6 | 12>(6);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<
    'ALL' | 'BOOKED' | 'OPEN'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageSize, setPageSize] = useState<25 | 50 | 100>(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [windowedAllocations, setWindowedAllocations] = useState<
    EquipmentAllocationDto[] | null
  >(null);
  const [loadingWindow, setLoadingWindow] = useState(false);
  const [selectedBar, setSelectedBar] = useState<GanttBarItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [equipmentId, setEquipmentId] = useState(fleet[0]?.id ?? '');
  const [allocationType, setAllocationType] =
    useState<AllocationType>('SOFT_BOOKING');
  const [referenceNo, setReferenceNo] = useState('WET-001-001-12');
  const [customerName, setCustomerName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [reservedFrom, setReservedFrom] = useState('2027-01-15');
  const [reservedTo, setReservedTo] = useState('2027-03-15');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const timelineMonths = useMemo(
    () => buildTimelineMonths(windowStartYear, windowStartMonth, monthSpan),
    [windowStartYear, windowStartMonth, monthSpan],
  );

  const windowStartIso = timelineMonths[0]?.startIso ?? '2026-12-01';
  const windowEndIso =
    timelineMonths[timelineMonths.length - 1]?.endIso ?? '2027-05-31';
  const windowStartMs = isoToUtcMs(windowStartIso);
  const windowEndMs = isoToUtcMs(windowEndIso) + 24 * 60 * 60 * 1000;
  const totalWindowMs = Math.max(1, windowEndMs - windowStartMs);

  const shiftWindow = (deltaMonths: number) => {
    const total = windowStartYear * 12 + (windowStartMonth - 1) + deltaMonths;
    setWindowStartYear(Math.floor(total / 12));
    setWindowStartMonth((total % 12) + 1);
  };

  // Windowed server-side fetch so 300+ units with years of history never overload memory/network
  useEffect(() => {
    let cancelled = false;
    setLoadingWindow(true);
    fetchAllocationList(undefined, {
      from: windowStartIso,
      to: windowEndIso,
    })
      .then((data) => {
        if (!cancelled) setWindowedAllocations(data);
      })
      .catch(() => {
        if (!cancelled) setWindowedAllocations(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingWindow(false);
      });
    return () => {
      cancelled = true;
    };
  }, [windowStartIso, windowEndIso, allocations.length]);

  const activeAllocations = windowedAllocations ?? allocations;

  // Merge active allocations with active DELIVERED DOs so dispatched units show clearly as ON SITE / DELIVERED
  const deliveredDos = useMemo(
    () => deliveryOrders.filter((d) => d.status === 'DELIVERED'),
    [deliveryOrders],
  );

  const allBars = useMemo<GanttBarItem[]>(() => {
    const bars: GanttBarItem[] = [];
    const matchedDoIds = new Set<string>();

    for (const alloc of activeAllocations) {
      const matchingDo =
        alloc.allocationType === 'HARD_BOOKING'
          ? deliveredDos.find(
              (d) =>
                d.equipmentId === alloc.equipmentId &&
                d.salesOrderNo === alloc.referenceNo,
            ) ?? null
          : null;

      if (matchingDo) {
        matchedDoIds.add(matchingDo.id);
        const fromIso =
          matchingDo.startDate || matchingDo.deliveryDate || alloc.reservedFrom;
        const toIso = matchingDo.endDate || alloc.reservedTo || fromIso;
        bars.push({
          id: `alloc-${alloc.id}`,
          equipmentId: alloc.equipmentId,
          visualStatus: 'DELIVERED',
          title: `${matchingDo.doNo} · ${alloc.referenceNo}`,
          subtitle: `${alloc.customerName} — ${alloc.projectName}`,
          fromIso,
          toIso: toIso >= fromIso ? toIso : fromIso,
          allocation: alloc,
          deliveryOrder: matchingDo,
        });
      } else {
        bars.push({
          id: `alloc-${alloc.id}`,
          equipmentId: alloc.equipmentId,
          visualStatus: alloc.allocationType,
          title: alloc.referenceNo,
          subtitle: `${alloc.customerName} — ${alloc.projectName}`,
          fromIso: alloc.reservedFrom,
          toIso:
            alloc.reservedTo >= alloc.reservedFrom
              ? alloc.reservedTo
              : alloc.reservedFrom,
          allocation: alloc,
          deliveryOrder: null,
        });
      }
    }

    // Include any DELIVERED DO without an allocation row
    for (const d of deliveredDos) {
      if (matchedDoIds.has(d.id)) continue;
      const fromIso = d.startDate || d.deliveryDate || windowStartIso;
      const toIso = d.endDate || fromIso;
      bars.push({
        id: `do-${d.id}`,
        equipmentId: d.equipmentId,
        visualStatus: 'DELIVERED',
        title: `${d.doNo} · ${d.salesOrderNo}`,
        subtitle: `${d.customerName} — ${d.deliveryLocation}`,
        fromIso,
        toIso: toIso >= fromIso ? toIso : fromIso,
        allocation: null,
        deliveryOrder: d,
      });
    }

    return bars;
  }, [activeAllocations, deliveredDos, windowStartIso]);

  // Pre-indexed O(1) Map<equipmentId, GanttBarItem[]> for visible window (eliminates O(Units * Bars) in render loop)
  const visibleBarsByEquipment = useMemo(() => {
    const map = new Map<string, GanttBarItem[]>();
    for (const bar of allBars) {
      if (bar.fromIso > windowEndIso || bar.toIso < windowStartIso) continue;
      const list = map.get(bar.equipmentId);
      if (list) list.push(bar);
      else map.set(bar.equipmentId, [bar]);
    }
    return map;
  }, [allBars, windowStartIso, windowEndIso]);

  const filteredFleet = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fleet.filter((unit) => {
      if (categoryFilter !== 'ALL' && unit.categoryId !== categoryFilter) {
        return false;
      }
      const unitBars = visibleBarsByEquipment.get(unit.id) ?? [];
      if (availabilityFilter === 'BOOKED' && unitBars.length === 0) {
        return false;
      }
      if (availabilityFilter === 'OPEN' && unitBars.length > 0) {
        return false;
      }
      if (!q) return true;
      if (
        unit.code.toLowerCase().includes(q) ||
        unit.model.toLowerCase().includes(q) ||
        (unit.capacity ?? '').toLowerCase().includes(q) ||
        unit.category.toLowerCase().includes(q)
      ) {
        return true;
      }
      return unitBars.some(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.subtitle.toLowerCase().includes(q),
      );
    });
  }, [
    fleet,
    categoryFilter,
    availabilityFilter,
    searchQuery,
    visibleBarsByEquipment,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredFleet.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [categoryFilter, availabilityFilter, searchQuery, pageSize]);

  const paginatedFleet = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredFleet.slice(startIdx, startIdx + pageSize);
  }, [filteredFleet, safePage, pageSize]);

  const softCount = allBars.filter((b) => b.visualStatus === 'SOFT_BOOKING').length;
  const hardCount = allBars.filter((b) => b.visualStatus === 'HARD_BOOKING').length;
  const deliveredCount = allBars.filter((b) => b.visualStatus === 'DELIVERED').length;
  const maintCount = allBars.filter(
    (b) => b.visualStatus === 'MAINTENANCE_BLOCK',
  ).length;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onCreateAllocation({
        equipmentId,
        allocationType,
        referenceNo: referenceNo.trim(),
        customerName: customerName.trim(),
        projectName: projectName.trim(),
        reservedFrom,
        reservedTo,
      });
      setModalOpen(false);
      setCustomerName('');
      setProjectName('');
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal membuat booking.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const barStyleMap: Record<BarVisualStatus, string> = {
    SOFT_BOOKING:
      'bg-amber-400 hover:bg-amber-500 text-amber-950 border-amber-500/80 shadow-xs',
    HARD_BOOKING:
      'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs',
    DELIVERED:
      'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700 shadow-xs',
    MAINTENANCE_BLOCK:
      'bg-slate-800 hover:bg-slate-900 text-white border-slate-950 shadow-xs',
  };

  const badgeStyleMap: Record<BarVisualStatus, string> = {
    SOFT_BOOKING: 'bg-amber-50 text-amber-800 border-amber-200',
    HARD_BOOKING: 'bg-rose-50 text-rose-700 border-rose-200',
    DELIVERED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    MAINTENANCE_BLOCK: 'bg-slate-900 text-white border-slate-900',
  };

  const statusLabelMap: Record<BarVisualStatus, string> = {
    SOFT_BOOKING: 'SOFT BOOKING (QUOTATION)',
    HARD_BOOKING: 'HARD BOOKING (LOCKED SO)',
    DELIVERED: 'ON SITE / DELIVERED (DO)',
    MAINTENANCE_BLOCK: 'MAINTENANCE BLOCK',
  };

  return (
    <section className="space-y-4 animate-fade-in-up">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('bookings.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('bookings.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEquipmentId(fleet[0]?.id ?? '');
            setErrorMsg(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Booking / Block
        </button>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Soft Bookings
            </p>
            <p className="text-2xl font-extrabold text-amber-600 mt-0.5">
              {softCount}
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <CalendarRange className="w-4 h-4" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Hard Bookings (SO)
            </p>
            <p className="text-2xl font-extrabold text-rose-600 mt-0.5">
              {hardCount}
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              On Site / Delivered
            </p>
            <p className="text-2xl font-extrabold text-indigo-600 mt-0.5">
              {deliveredCount}
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Truck className="w-4 h-4" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Maintenance Blocks
            </p>
            <p className="text-2xl font-extrabold text-slate-800 mt-0.5">
              {maintCount}
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Wrench className="w-4 h-4" />
          </span>
        </div>
      </div>

      {/* Filter + Search + Navigation + Legend Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari unit, model, SO/DO, customer..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-400"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'BOOKED', label: 'Booked / On Site' },
                  { key: 'OPEN', label: 'Open Only' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setAvailabilityFilter(opt.key)}
                  className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                    availabilityFilter === opt.key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loadingWindow && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Syncing...
              </span>
            )}

            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => shiftWindow(-3)}
                className="p-1.5 rounded-lg hover:bg-white text-slate-600"
                title="Geser 3 bulan ke belakang"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setWindowStartYear(now.getFullYear());
                  setWindowStartMonth(now.getMonth() + 1);
                }}
                className="px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-white rounded-lg"
              >
                {timelineMonths[0]?.label} –{' '}
                {timelineMonths[timelineMonths.length - 1]?.label}
              </button>
              <button
                type="button"
                onClick={() => shiftWindow(3)}
                className="p-1.5 rounded-lg hover:bg-white text-slate-600"
                title="Geser 3 bulan ke depan"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
              {([6, 12] as const).map((span) => (
                <button
                  key={span}
                  type="button"
                  onClick={() => setMonthSpan(span)}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    monthSpan === span
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {span} Bln
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <p className="text-[11px] font-semibold text-slate-500">
            Menampilkan <strong className="text-slate-800">{paginatedFleet.length}</strong>{' '}
            dari <strong className="text-slate-800">{filteredFleet.length}</strong>{' '}
            unit (Total Armada: {fleet.length})
          </p>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              Soft Booking
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              Hard Booking
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
              On Site / Delivered
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-800" />
              Maintenance
            </span>
          </div>
        </div>
      </div>

      {/* Continuous Gantt Timeline Board */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <div
            className="min-w-[920px]"
            style={{
              minWidth: `${240 + timelineMonths.length * 120}px`,
            }}
          >
            {/* Header Row */}
            <div className="flex border-b border-slate-200 bg-slate-50">
              <div className="w-[240px] shrink-0 px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 sticky left-0 z-20 bg-slate-50 border-r border-slate-200">
                Equipment Code & Capacity
              </div>
              <div
                className="flex-1 grid"
                style={{
                  gridTemplateColumns: `repeat(${timelineMonths.length}, minmax(120px, 1fr))`,
                }}
              >
                {timelineMonths.map((m) => (
                  <div
                    key={m.key}
                    className="px-2 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 text-center border-l border-slate-200/70 first:border-l-0"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Unit Rows (Paginated + O(1) Map Lookup — Smooth at 300-1000+ units) */}
            <div className="divide-y divide-slate-100">
              {paginatedFleet.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Tidak ada unit alat yang cocok dengan filter pencarian.
                </div>
              ) : (
                paginatedFleet.map((unit) => {
                  const unitBars = visibleBarsByEquipment.get(unit.id) ?? [];
                  const lanedBars = assignLanes(unitBars);
                  const laneCount = Math.max(
                    1,
                    lanedBars.reduce((max, b) => Math.max(max, b.lane + 1), 0),
                  );
                  const rowHeightPx = Math.max(58, laneCount * 36 + 18);

                return (
                  <div
                    key={unit.id}
                    className="flex hover:bg-slate-50/40 transition-colors"
                  >
                    {/* Sticky Unit Cell */}
                    <div className="w-[240px] shrink-0 px-4 py-2.5 sticky left-0 z-10 bg-white border-r border-slate-200 flex items-center gap-3">
                      <EquipmentThumbnail
                        category={unit.category}
                        photoUrl={unit.categoryPhotoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {unit.code}{' '}
                          {unit.capacity && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px]">
                              {unit.capacity}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {unit.model}
                        </p>
                      </div>
                    </div>

                    {/* Timeline Track */}
                    <div
                      className="flex-1 relative"
                      style={{ height: `${rowHeightPx}px` }}
                    >
                      {/* Background Month Grid + Open Indicators */}
                      <div
                        className="absolute inset-0 grid"
                        style={{
                          gridTemplateColumns: `repeat(${timelineMonths.length}, minmax(120px, 1fr))`,
                        }}
                      >
                        {timelineMonths.map((month) => {
                          const hasBookingInMonth = unitBars.some(
                            (b) =>
                              b.fromIso <= month.endIso &&
                              b.toIso >= month.startIso,
                          );
                          return (
                            <div
                              key={month.key}
                              className="border-l border-slate-100 first:border-l-0 px-2 flex items-center justify-center"
                            >
                              {!hasBookingInMonth && (
                                <div className="w-full h-7 rounded-lg bg-emerald-50/60 border border-dashed border-emerald-200/80 flex items-center justify-center text-[10px] font-semibold text-emerald-700">
                                  Open
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Continuous Foreground Gantt Bars */}
                      {lanedBars.map((bar) => {
                        const rawStartMs = isoToUtcMs(bar.fromIso);
                        const rawEndMs =
                          isoToUtcMs(bar.toIso) + 24 * 60 * 60 * 1000;
                        const clippedLeft = rawStartMs < windowStartMs;
                        const clippedRight = rawEndMs > windowEndMs;
                        const clampedStart = Math.max(rawStartMs, windowStartMs);
                        const clampedEnd = Math.min(rawEndMs, windowEndMs);

                        const leftPct =
                          ((clampedStart - windowStartMs) / totalWindowMs) * 100;
                        const widthPct = Math.max(
                          2.2,
                          ((clampedEnd - clampedStart) / totalWindowMs) * 100,
                        );
                        const topPx = 9 + bar.lane * 36;

                        return (
                          <button
                            key={bar.id}
                            type="button"
                            onClick={() => setSelectedBar(bar)}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              top: `${topPx}px`,
                            }}
                            title={`${bar.title} · ${bar.subtitle} (${formatDisplayDate(bar.fromIso)} s.d ${formatDisplayDate(bar.toIso)})`}
                            className={`absolute h-8 px-2.5 border text-left flex items-center justify-between gap-2 overflow-hidden transition-all z-10 ${
                              clippedLeft ? 'rounded-l-none border-l-0' : 'rounded-l-lg'
                            } ${
                              clippedRight ? 'rounded-r-none border-r-0' : 'rounded-r-lg'
                            } ${barStyleMap[bar.visualStatus]}`}
                          >
                            <span className="text-[11px] font-extrabold truncate flex items-center gap-1.5">
                              {clippedLeft && (
                                <span className="opacity-75">◀</span>
                              )}
                              <span className="font-mono">{bar.title}</span>
                              <span className="font-medium opacity-85 hidden sm:inline">
                                · {bar.subtitle}
                              </span>
                            </span>
                            <span className="text-[10px] font-semibold opacity-90 shrink-0 whitespace-nowrap hidden md:inline">
                              {formatDisplayDate(bar.fromIso)} –{' '}
                              {formatDisplayDate(bar.toIso)}
                              {clippedRight ? ' ▶' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
                })
              )}
            </div>
          </div>
        </div>

        {/* Pagination Footer Bar */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <span className="font-semibold">Unit / Halaman :</span>
            <select
              value={pageSize}
              onChange={(e) =>
                setPageSize(Number(e.target.value) as 25 | 50 | 100)
              }
              className="px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="font-bold text-slate-700 px-2">
              Halaman {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-700"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Booking Detail & Release Modal (Portal) */}
      {mounted &&
        selectedBar &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedBar(null);
            }}
          >
            <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeStyleMap[selectedBar.visualStatus]}`}
                  >
                    {statusLabelMap[selectedBar.visualStatus]}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 mt-1.5 font-mono">
                    {selectedBar.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBar(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5 text-xs p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="grid grid-cols-12 gap-2">
                  <span className="col-span-4 text-slate-500 font-semibold flex justify-between">
                    <span>Customer</span>
                    <span>:</span>
                  </span>
                  <strong className="col-span-8 text-slate-900">
                    {selectedBar.allocation?.customerName ??
                      selectedBar.deliveryOrder?.customerName ??
                      '-'}
                  </strong>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <span className="col-span-4 text-slate-500 font-semibold flex justify-between">
                    <span>Project</span>
                    <span>:</span>
                  </span>
                  <strong className="col-span-8 text-slate-900">
                    {selectedBar.allocation?.projectName ??
                      selectedBar.deliveryOrder?.deliveryLocation ??
                      '-'}
                  </strong>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <span className="col-span-4 text-slate-500 font-semibold flex justify-between">
                    <span>Periode</span>
                    <span>:</span>
                  </span>
                  <strong className="col-span-8 text-slate-900">
                    {formatDisplayDate(selectedBar.fromIso)} s.d{' '}
                    {formatDisplayDate(selectedBar.toIso)}
                  </strong>
                </div>
                {selectedBar.deliveryOrder && (
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-4 text-slate-500 font-semibold flex justify-between">
                      <span>Delivery Date</span>
                      <span>:</span>
                    </span>
                    <strong className="col-span-8 text-indigo-700">
                      {formatDisplayDate(selectedBar.deliveryOrder.deliveryDate)}
                    </strong>
                  </div>
                )}
                {selectedBar.allocation?.expiresAt && (
                  <div className="grid grid-cols-12 gap-2">
                    <span className="col-span-4 text-slate-500 font-semibold flex justify-between">
                      <span>Auto-Release</span>
                      <span>:</span>
                    </span>
                    <strong className="col-span-8 text-amber-700">
                      {formatDisplayDate(selectedBar.allocation.expiresAt)}
                    </strong>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedBar(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Tutup
                </button>
                {selectedBar.allocation &&
                  selectedBar.visualStatus !== 'DELIVERED' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const alloc = selectedBar.allocation;
                        if (!alloc) return;
                        await onReleaseAllocation(
                          alloc.id,
                          'Released manually from Booking Calendar',
                        );
                        setSelectedBar(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Release Booking
                    </button>
                  )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Create Manual Booking / Maintenance Block Modal (Portal) */}
      {mounted &&
        modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Create Booking / Maintenance Block
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="p-5 space-y-3 text-xs"
              >
                {errorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-12 gap-2 items-center">
                  <label className="col-span-4 font-bold text-slate-700 flex justify-between">
                    <span>Equipment</span>
                    <span>:</span>
                  </label>
                  <select
                    required
                    value={equipmentId}
                    onChange={(e) => setEquipmentId(e.target.value)}
                    className="col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    {fleet.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.model} ({u.capacity || u.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <label className="col-span-4 font-bold text-slate-700 flex justify-between">
                    <span>Booking Type</span>
                    <span>:</span>
                  </label>
                  <select
                    value={allocationType}
                    onChange={(e) =>
                      setAllocationType(e.target.value as AllocationType)
                    }
                    className="col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="SOFT_BOOKING">
                      Soft Booking (Quotation Hold)
                    </option>
                    <option value="HARD_BOOKING">
                      Hard Booking (Locked SO)
                    </option>
                    <option value="MAINTENANCE_BLOCK">Maintenance Block</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <label className="col-span-4 font-bold text-slate-700 flex justify-between">
                    <span>Reference No</span>
                    <span>:</span>
                  </label>
                  <input
                    required
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    className="col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <label className="col-span-4 font-bold text-slate-700 flex justify-between">
                    <span>Customer</span>
                    <span>:</span>
                  </label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama Customer / Workshop"
                    className="col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-12 gap-2 items-center">
                  <label className="col-span-4 font-bold text-slate-700 flex justify-between">
                    <span>Project</span>
                    <span>:</span>
                  </label>
                  <input
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="Nama Proyek / Work Order"
                    className="col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Start Date :
                    </label>
                    <input
                      type="date"
                      required
                      value={reservedFrom}
                      onChange={(e) => setReservedFrom(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      End Date :
                    </label>
                    <input
                      type="date"
                      required
                      value={reservedTo}
                      onChange={(e) => setReservedTo(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold disabled:opacity-50"
                  >
                    {submitting ? 'Saving...' : 'Save Booking'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
