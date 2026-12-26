'use client';

import type {
  DashboardPeriodKey,
  DashboardSummaryDto,
  DashboardUnitRowDto,
  EquipmentDto,
} from '@apexfleet/shared-types';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import {
  Activity,
  ArrowRight,
  Coins,
  PieChart,
  Plus,
  TrendingUp,
  Trophy,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import {
  getDaysUntilSiaExpiry,
  getStatusBadgeStyle,
} from '@/lib/constants/equipment-ui';
import { formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
);

const PERIOD_OPTIONS: Array<{ key: DashboardPeriodKey; label: string }> = [
  { key: 'Q4', label: 'Q4' },
  { key: 'YTD', label: 'YTD' },
  { key: 'ALL', label: 'All Time' },
];

type UtilizationCategoryKey = 'ALL' | 'Excavator' | 'Mobile Crane' | 'Bulldozer';

const UTILIZATION_MONTH_LABELS = [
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

const UTILIZATION_CATEGORY_OPTIONS: Array<{
  key: UtilizationCategoryKey;
  label: string;
}> = [
  { key: 'ALL', label: 'All Fleet' },
  { key: 'Excavator', label: 'Excavator' },
  { key: 'Mobile Crane', label: 'Mobile Crane' },
  { key: 'Bulldozer', label: 'Bulldozer' },
];

const MONTHLY_UTILIZATION_BASELINE: Record<UtilizationCategoryKey, number[]> = {
  ALL: [64, 68, 71, 74, 72, 77, 81, 83, 79, 82, 85, 84],
  Excavator: [68, 72, 75, 78, 76, 80, 84, 86, 82, 85, 88, 86],
  'Mobile Crane': [60, 65, 70, 72, 74, 79, 82, 85, 80, 84, 87, 89],
  Bulldozer: [58, 62, 66, 69, 65, 70, 74, 76, 73, 75, 78, 77],
};

interface ExecutiveDashboardViewProps {
  fleet: EquipmentDto[];
  summary: DashboardSummaryDto | null;
  onOpenEquipmentMaster: () => void;
  onInspectUnit: (unit: EquipmentDto) => void;
  onOpenAddModal: () => void;
}

export function ExecutiveDashboardView({
  fleet,
  summary,
  onOpenEquipmentMaster,
  onInspectUnit,
  onOpenAddModal,
}: ExecutiveDashboardViewProps) {
  const { t, tStatus } = useI18n();
  const [period, setPeriod] = useState<DashboardPeriodKey>('Q4');
  const [utilCategory, setUtilCategory] =
    useState<UtilizationCategoryKey>('ALL');

  const onRentalCount =
    summary?.onRentalCount ??
    fleet.filter((u) => u.status === 'ON_RENTAL').length;
  const availableCount =
    summary?.availableCount ??
    fleet.filter((u) => u.status === 'AVAILABLE').length;
  const underRepairCount =
    summary?.underRepairCount ??
    fleet.filter((u) => u.status === 'UNDER_REPAIR').length;

  const activePeriod = summary?.periods[period] ?? {
    rev: 645_000_000,
    util:
      fleet.length > 0 ? Math.round((onRentalCount / fleet.length) * 100) : 0,
    repair: 72_500_000,
    profit: 572_500_000,
    labels: ['Oct', 'Nov', 'Dec'],
    revSeries: [195, 215, 235],
    repSeries: [22, 27.5, 23],
  };

  const hasRealRevenue = Boolean(summary?.hasRealRevenueData);

  const unitRows = useMemo<DashboardUnitRowDto[]>(() => {
    if (summary?.unitOperationalRows && summary.unitOperationalRows.length > 0) {
      return summary.unitOperationalRows;
    }
    return fleet.map((u) => {
      const daysUntilSiaExpiry = getDaysUntilSiaExpiry(u.siaExpiry);
      return {
        id: u.id,
        code: u.code,
        model: u.model,
        category: u.category,
        categoryPhotoUrl: u.categoryPhotoUrl,
        capacity: u.capacity,
        status: u.status,
        location: u.location,
        siloOk: daysUntilSiaExpiry > 30,
        siaExpiry: u.siaExpiry,
        daysUntilSiaExpiry,
        activeContractLabel: u.activeProjectSummary ?? null,
        actualInvoicedRevenueIdr: u.actualInvoicedRevenueIdr ?? 0,
      };
    });
  }, [summary?.unitOperationalRows, fleet]);

  // Top 5 equipment by highest actual invoiced revenue (IDR)
  const top5Units = useMemo(
    () =>
      [...unitRows]
        .sort(
          (a, b) =>
            b.actualInvoicedRevenueIdr - a.actualInvoicedRevenueIdr ||
            a.code.localeCompare(b.code),
        )
        .slice(0, 5),
    [unitRows],
  );

  const fleetById = useMemo(
    () => new Map(fleet.map((u) => [u.id, u])),
    [fleet],
  );

  const barData = {
    labels: activePeriod.labels,
    datasets: [
      {
        label: 'Revenue (Jt Rp)',
        data: activePeriod.revSeries,
        backgroundColor: '#0F172A',
        borderRadius: 8,
        barPercentage: 0.6,
      },
      {
        label: 'Repair Cost (Jt Rp)',
        data: activePeriod.repSeries,
        backgroundColor: '#CBD5E1',
        borderRadius: 8,
        barPercentage: 0.6,
      },
    ],
  };

  const barOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          boxWidth: 10,
          font: { size: 11, weight: 'bold' },
          color: '#475569',
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#64748B', font: { size: 11 } },
      },
      y: {
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          font: { size: 11 },
          callback: (value) => `Rp ${value} Jt`,
        },
      },
    },
  };

  const doughnutData = {
    labels: [
      tStatus('ON_RENTAL'),
      tStatus('AVAILABLE'),
      tStatus('UNDER_REPAIR'),
    ],
    datasets: [
      {
        data: [onRentalCount, availableCount, underRepairCount],
        backgroundColor: ['#10B981', '#0EA5E9', '#F43F5E'],
        borderWidth: 0,
        hoverOffset: 4,
      },
    ],
  };

  const doughnutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    plugins: { legend: { display: false } },
  };

  const monthlyUtilSeries = MONTHLY_UTILIZATION_BASELINE[utilCategory];
  const avgUtilization = Math.round(
    monthlyUtilSeries.reduce((s, v) => s + v, 0) / monthlyUtilSeries.length,
  );
  const peakUtilization = Math.max(...monthlyUtilSeries);

  const utilizationLineData = {
    labels: UTILIZATION_MONTH_LABELS,
    datasets: [
      {
        label: `${
          UTILIZATION_CATEGORY_OPTIONS.find((o) => o.key === utilCategory)
            ?.label ?? 'All Fleet'
        } Utilization (%)`,
        data: monthlyUtilSeries,
        borderColor: '#0F172A',
        backgroundColor: 'rgba(15, 23, 42, 0.08)',
        fill: true,
        tension: 0.35,
        borderWidth: 2.5,
        pointRadius: 3.5,
        pointHoverRadius: 5,
        pointBackgroundColor: '#0F172A',
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 1.5,
      },
      {
        label: 'Target Benchmark (75%)',
        data: UTILIZATION_MONTH_LABELS.map(() => 75),
        borderColor: '#F59E0B',
        borderDash: [6, 4],
        borderWidth: 1.8,
        pointRadius: 0,
        fill: false,
      },
    ],
  };

  const utilizationLineOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: {
          boxWidth: 12,
          font: { size: 11, weight: 'bold' },
          color: '#475569',
        },
      },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}%`,
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#64748B', font: { size: 11 } },
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: '#F1F5F9' },
        ticks: {
          stepSize: 25,
          color: '#64748B',
          font: { size: 11 },
          callback: (value) => `${value}%`,
        },
      },
    },
  };

  return (
    <section className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('dashboard.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('dashboard.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-sm">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  period === opt.key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>{t('dashboard.addUnit')}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards (IDR) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Rental Revenue (IDR)
            </p>
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-3 truncate">
            {formatIdr(activePeriod.rev)}
          </p>
          <p className="text-xs font-medium text-emerald-600 mt-1 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            {hasRealRevenue
              ? 'Actual Invoiced DPP (IDR)'
              : 'Estimasi Baseline (IDR)'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Fleet Utilization
            </p>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-3">
            {activePeriod.util}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {onRentalCount} dari {summary?.totalFleet ?? fleet.length} unit aktif
            di site
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Repair & Maintenance
            </p>
            <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-3 truncate">
            {formatIdr(activePeriod.repair)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Baseline anggaran maintenance (IDR)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Est. Net Fleet Margin
            </p>
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <PieChart className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-3 truncate">
            {formatIdr(activePeriod.profit)}
          </p>
          <p className="text-xs font-medium text-emerald-600 mt-1">
            {summary?.activeContractsCount ?? 0} kontrak SO terkonfirmasi aktif
          </p>
        </div>
      </div>

      {/* Middle Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Revenue vs. Repair Cost Trend (IDR)
            </h3>
            <p className="text-xs text-slate-500">
              Perbandingan pendapatan sewa dengan estimasi biaya perbaikan dalam
              Juta Rupiah (Jt Rp)
            </p>
          </div>
          <div className="h-64 relative">
            <Bar data={barData} options={barOptions} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">
              Live Fleet Status
            </h3>
            <p className="text-xs text-slate-500">
              Distribusi status aktual seluruh armada terdaftar
            </p>
          </div>
          <div className="h-52 relative flex items-center justify-center">
            <Doughnut data={doughnutData} options={doughnutOptions} />
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {tStatus('ON_RENTAL')}
              </span>
              <strong className="text-slate-900">{onRentalCount}</strong>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                {tStatus('AVAILABLE')}
              </span>
              <strong className="text-slate-900">{availableCount}</strong>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 col-span-2">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                {tStatus('UNDER_REPAIR')}
              </span>
              <strong className="text-slate-900">{underRepairCount}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: 1/3 Left Top-5 Revenue Equipment + 2/3 Right Monthly Equipment Utilization */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* LEFT (1/3): Top 5 Equipment by Actual Invoiced Revenue */}
        <div className="lg:col-span-1 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Trophy className="w-3.5 h-3.5" />
                </span>
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  Fleet Operational & Revenue
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Top 5 alat dengan tagihan terbesar (Actual Invoiced IDR)
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold shrink-0">
              Top 5
            </span>
          </div>

          <div className="flex-1 divide-y divide-slate-100">
            {top5Units.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada data equipment terdaftar.
              </div>
            ) : (
              top5Units.map((row, idx) => {
                const statusStyle = getStatusBadgeStyle(row.status);
                const matchedUnit = fleetById.get(row.id);

                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => {
                      if (matchedUnit) onInspectUnit(matchedUnit);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors flex items-center gap-3"
                  >
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-amber-950'
                          : idx === 1
                            ? 'bg-slate-300 text-slate-800'
                            : idx === 2
                              ? 'bg-orange-200 text-orange-900'
                              : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      #{idx + 1}
                    </span>

                    <EquipmentThumbnail
                      category={row.category}
                      photoUrl={row.categoryPhotoUrl}
                      size="sm"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {row.code}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border shrink-0 ${statusStyle.pillClass}`}
                        >
                          {tStatus(row.status)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {row.model}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-xs font-extrabold text-slate-900 whitespace-nowrap">
                        {formatIdr(row.actualInvoicedRevenueIdr)}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate max-w-[110px]">
                        {row.activeContractLabel ?? 'Ready in Yard'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60">
            <button
              type="button"
              onClick={onOpenEquipmentMaster}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 transition-colors"
            >
              <span>{t('dashboard.openMaster')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* RIGHT (2/3): Monthly Equipment Utilization (%) — Line/Area Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  Monthly Equipment Utilization (%)
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                  Baseline Trend · 12 Bulan
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Tren utilisasi armada bulanan (Jan–Dec) dibandingkan target
                benchmark 75%
              </p>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 gap-0.5 self-start overflow-x-auto">
              {UTILIZATION_CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setUtilCategory(opt.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                    utilCategory === opt.key
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Utilization Stats Strip */}
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Avg Utilization
              </p>
              <p className="text-base font-extrabold text-slate-900 mt-0.5">
                {avgUtilization}%
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Peak Month
              </p>
              <p className="text-base font-extrabold text-emerald-900 mt-0.5">
                {peakUtilization}%
              </p>
            </div>
            <div className="px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200/80">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                Target Benchmark
              </p>
              <p className="text-base font-extrabold text-amber-900 mt-0.5">
                75%
              </p>
            </div>
          </div>

          <div className="flex-1 min-h-[250px] relative">
            <Line data={utilizationLineData} options={utilizationLineOptions} />
          </div>
        </div>
      </div>
    </section>
  );
}
