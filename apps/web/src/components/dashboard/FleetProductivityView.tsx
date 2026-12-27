'use client';

import {
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartEvent,
  type ChartOptions,
  type Plugin,
} from 'chart.js';
import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Filter,
  Layers,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Chart } from 'react-chartjs-2';
import {
  buildCurrentFleetConditions,
  buildProductivityYearSeries,
  buildTopClientProjectsForMonth,
  buildTopLocationsForMonth,
  computeUtilizationPct,
  EQUIPMENT_TYPE_CATALOG,
  PRODUCTIVITY_YEARS,
  SAMPLE_SCHEDULED_MOVEMENTS,
  type ProductivityPeriodMode,
} from '@/lib/dashboard/fleet-productivity-data';

ChartJS.register(
  BarController,
  LineController,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
);

// Official ApexFleet RMS semantic palette (matches Executive Summary Live Fleet Status)
const APEX_COLORS = {
  hardBooked: '#10B981', // Emerald-500 (ON_RENTAL / Hard Booked)
  idle: '#0EA5E9', // Sky-500 (AVAILABLE / Idle Ready)
  underRepair: '#F43F5E', // Rose-500 (UNDER_REPAIR / Maint.)
  softBooked: '#CBD5E1', // Slate-300 (Soft Booked Pipeline)
  utilizationLine: '#0F172A', // Slate-900 (ApexFleet Brand Primary)
  conditionBar: '#0F172A', // Slate-900
};

export function FleetProductivityView() {
  const [periodMode, setPeriodMode] =
    useState<ProductivityPeriodMode>('CALENDAR');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('2026-12');
  const [selectedTypeCode, setSelectedTypeCode] = useState<string | null>(null);

  const series = useMemo(
    () => buildProductivityYearSeries(periodMode, selectedYear),
    [periodMode, selectedYear],
  );

  // Ensure selectedMonthKey always points to a valid month in the active year/mode
  useEffect(() => {
    const exists = series.some((s) => s.monthKey === selectedMonthKey);
    if (!exists && series.length > 0) {
      const decMatch = series.find((s) => s.month === 12);
      setSelectedMonthKey(decMatch?.monthKey ?? series[0].monthKey);
    }
  }, [series, selectedMonthKey]);

  const activeMonthIndex = useMemo(() => {
    const idx = series.findIndex((s) => s.monthKey === selectedMonthKey);
    return idx >= 0 ? idx : Math.max(0, series.length - 1);
  }, [series, selectedMonthKey]);

  const activeSnapshot = series[activeMonthIndex] ?? series[0];

  // Monthly aggregates using official ApexFleet formula: Hard Booked / Total Fleet * 100
  const monthlyAggregates = useMemo(
    () =>
      series.map((snap) => {
        const rows = selectedTypeCode
          ? snap.byType.filter((r) => r.typeCode === selectedTypeCode)
          : snap.byType;
        const hardBooked = rows.reduce((s, r) => s + r.hardBooked, 0);
        const idle = rows.reduce((s, r) => s + r.idle, 0);
        const underRepair = rows.reduce((s, r) => s + r.underRepair, 0);
        const softBooked = rows.reduce((s, r) => s + r.softBooked, 0);
        const totalFleet = hardBooked + idle + underRepair + softBooked;
        const utilizationPct = computeUtilizationPct(hardBooked, totalFleet);

        return {
          monthKey: snap.monthKey,
          shortLabel: snap.shortLabel,
          fullLabel: snap.fullLabel,
          totalFleet,
          hardBooked,
          idle,
          underRepair,
          softBooked,
          utilizationPct,
        };
      }),
    [series, selectedTypeCode],
  );

  const activeKpi = monthlyAggregates[activeMonthIndex] ?? monthlyAggregates[0];

  const equipmentTypeRows = useMemo(() => {
    if (!activeSnapshot) return [];
    return [...activeSnapshot.byType].sort((a, b) => b.totalUnits - a.totalUnits);
  }, [activeSnapshot]);

  const maxTypeFleetSize = useMemo(
    () => Math.max(1, ...equipmentTypeRows.map((r) => r.totalUnits)),
    [equipmentTypeRows],
  );

  const topClientProjects = useMemo(
    () =>
      activeSnapshot
        ? buildTopClientProjectsForMonth(activeSnapshot, selectedTypeCode)
        : { items: [], totalAssignedUnits: 0, totalProjectsCount: 0 },
    [activeSnapshot, selectedTypeCode],
  );

  const maxClientProjectUnits = useMemo(
    () => Math.max(1, ...topClientProjects.items.map((p) => p.units)),
    [topClientProjects.items],
  );

  const topLocations = useMemo(
    () =>
      activeSnapshot
        ? buildTopLocationsForMonth(activeSnapshot, selectedTypeCode)
        : [],
    [activeSnapshot, selectedTypeCode],
  );

  const maxLocationUnits = useMemo(
    () => Math.max(1, ...topLocations.map((l) => l.totalUnits)),
    [topLocations],
  );

  // Live operational condition snapshot (independent of month, respects equipment type filter)
  const currentFleetConditions = useMemo(() => {
    const latestSnap = series[series.length - 1] ?? activeSnapshot;
    return latestSnap
      ? buildCurrentFleetConditions(latestSnap, selectedTypeCode)
      : [];
  }, [series, activeSnapshot, selectedTypeCode]);

  const maxConditionCount = useMemo(
    () => Math.max(1, ...currentFleetConditions.map((c) => c.count)),
    [currentFleetConditions],
  );

  const scheduledMovements = useMemo(() => {
    const filtered = selectedTypeCode
      ? SAMPLE_SCHEDULED_MOVEMENTS.filter(
          (m) => m.typeCode === selectedTypeCode,
        )
      : SAMPLE_SCHEDULED_MOVEMENTS;
    return [...filtered].sort((a, b) =>
      a.etdSortKey.localeCompare(b.etdSortKey),
    );
  }, [selectedTypeCode]);

  const selectedTypeMeta = useMemo(
    () =>
      selectedTypeCode
        ? (EQUIPMENT_TYPE_CATALOG.find((c) => c.code === selectedTypeCode) ??
          null)
        : null,
    [selectedTypeCode],
  );

  // Subtle slate highlight band behind the selected month column
  const selectedColumnPlugin = useMemo<Plugin<'bar' | 'line'>>(
    () => ({
      id: 'selectedMonthBand',
      beforeDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.x) return;
        const xScale = scales.x;
        const tickCount = monthlyAggregates.length;
        if (
          tickCount === 0 ||
          activeMonthIndex < 0 ||
          activeMonthIndex >= tickCount
        ) {
          return;
        }
        const xCenter = xScale.getPixelForValue(activeMonthIndex);
        const step =
          tickCount > 1
            ? Math.abs(xScale.getPixelForValue(1) - xScale.getPixelForValue(0))
            : chartArea.right - chartArea.left;
        const bandWidth = Math.max(26, step * 0.84);

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.055)';
        ctx.beginPath();
        ctx.roundRect(
          xCenter - bandWidth / 2,
          chartArea.top,
          bandWidth,
          chartArea.bottom - chartArea.top,
          10,
        );
        ctx.fill();
        ctx.restore();
      },
    }),
    [activeMonthIndex, monthlyAggregates.length],
  );

  const maxUnitsScale = useMemo(() => {
    const peak = Math.max(10, ...monthlyAggregates.map((m) => m.totalFleet));
    if (peak <= 30) return Math.ceil(peak / 5) * 5 + 5;
    if (peak <= 100) return Math.ceil(peak / 20) * 20 + 10;
    return Math.ceil(peak / 50) * 50 + 50;
  }, [monthlyAggregates]);

  const mixedChartData = useMemo<ChartData<'bar' | 'line'>>(
    () => ({
      labels: monthlyAggregates.map((m) => m.shortLabel),
      datasets: [
        {
          type: 'bar',
          label: 'Hard Booked',
          data: monthlyAggregates.map((m) => m.hardBooked),
          backgroundColor: APEX_COLORS.hardBooked,
          stack: 'fleet',
          yAxisID: 'y',
          barPercentage: 0.62,
          categoryPercentage: 0.82,
          borderRadius: { bottomLeft: 6, bottomRight: 6 },
          order: 2,
        },
        {
          type: 'bar',
          label: 'Idle (Ready)',
          data: monthlyAggregates.map((m) => m.idle),
          backgroundColor: APEX_COLORS.idle,
          stack: 'fleet',
          yAxisID: 'y',
          barPercentage: 0.62,
          categoryPercentage: 0.82,
          order: 2,
        },
        {
          type: 'bar',
          label: 'Under Repair',
          data: monthlyAggregates.map((m) => m.underRepair),
          backgroundColor: APEX_COLORS.underRepair,
          stack: 'fleet',
          yAxisID: 'y',
          barPercentage: 0.62,
          categoryPercentage: 0.82,
          order: 2,
        },
        {
          type: 'bar',
          label: 'Soft Booked',
          data: monthlyAggregates.map((m) => m.softBooked),
          backgroundColor: APEX_COLORS.softBooked,
          stack: 'fleet',
          yAxisID: 'y',
          barPercentage: 0.62,
          categoryPercentage: 0.82,
          borderRadius: { topLeft: 6, topRight: 6 },
          order: 2,
        },
        {
          type: 'line',
          label: 'Utilization %',
          data: monthlyAggregates.map((m) => m.utilizationPct),
          borderColor: APEX_COLORS.utilizationLine,
          backgroundColor: APEX_COLORS.utilizationLine,
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: APEX_COLORS.utilizationLine,
          pointBorderColor: '#FFFFFF',
          pointBorderWidth: 2,
          tension: 0.25,
          yAxisID: 'y1',
          order: 1,
        },
      ],
    }),
    [monthlyAggregates],
  );

  const mixedChartOptions = useMemo<ChartOptions<'bar' | 'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      onHover: (_event: ChartEvent, elements, chart) => {
        if (chart.canvas) {
          chart.canvas.style.cursor = elements.length > 0 ? 'pointer' : 'default';
        }
      },
      onClick: (_event: ChartEvent, elements) => {
        if (elements.length > 0) {
          const idx = elements[0].index;
          const target = monthlyAggregates[idx];
          if (target) {
            setSelectedMonthKey(target.monthKey);
          }
        }
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: '#0F172A',
          padding: 12,
          cornerRadius: 12,
          titleFont: { size: 12, weight: 'bold' },
          bodyFont: { size: 11 },
          callbacks: {
            title: (items) => {
              const idx = items[0]?.dataIndex ?? 0;
              const m = monthlyAggregates[idx];
              return m ? `${m.fullLabel} · ${m.totalFleet} Total Units` : '';
            },
            label: (ctx) => {
              if (ctx.dataset.yAxisID === 'y1') {
                return ` ${ctx.dataset.label}: ${ctx.parsed.y}% (Hard Booked ÷ Total Fleet)`;
              }
              return ` ${ctx.dataset.label}: ${ctx.parsed.y} unit`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: (ctx) =>
              ctx.index === activeMonthIndex ? '#0F172A' : '#64748B',
            font: (ctx) => ({
              size: 11,
              weight: ctx.index === activeMonthIndex ? 'bold' : 'normal',
            }),
          },
        },
        y: {
          stacked: true,
          position: 'left',
          min: 0,
          max: maxUnitsScale,
          border: { display: false },
          grid: { color: '#F1F5F9' },
          ticks: {
            color: '#64748B',
            font: { size: 11 },
            maxTicksLimit: 6,
          },
        },
        y1: {
          position: 'right',
          min: 0,
          max: 100,
          border: { display: false },
          grid: { drawOnChartArea: false },
          ticks: {
            stepSize: 25,
            color: '#0F172A',
            font: { size: 11, weight: 'bold' },
            callback: (val) => `${val}%`,
          },
        },
      },
    }),
    [monthlyAggregates, activeMonthIndex, maxUnitsScale],
  );

  return (
    <section className="space-y-6 animate-fade-in-up">
      {/* Page Header — mirrors ExecutiveDashboardView header style */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              Fleet Productivity
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold">
              Sample Data Mode
            </span>
            {selectedTypeMeta && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                <Filter className="w-3 h-3" />
                {selectedTypeMeta.name}
                <button
                  type="button"
                  onClick={() => setSelectedTypeCode(null)}
                  className="ml-0.5 p-0.5 rounded-full hover:bg-emerald-200/70"
                  title="Reset filter kategori"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Analitik produktivitas armada, utilisasi per kategori alat (Hard
            Booked ÷ Total Fleet), distribusi lokasi, dan jadwal mobilisasi.
          </p>
        </div>

        {/* Period Controls — identical pill style to ExecutiveDashboardView */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setPeriodMode('CALENDAR')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                periodMode === 'CALENDAR'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Calendar (Jan–Dec)
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('FISCAL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                periodMode === 'FISCAL'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fiscal (Apr–Mar)
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 shadow-sm text-xs font-semibold text-slate-800">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Pilih Tahun"
              className="bg-transparent focus:outline-none font-bold text-slate-900 cursor-pointer"
            >
              {PRODUCTIVITY_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {periodMode === 'FISCAL'
                    ? `FY ${yr}/${String(yr + 1).slice(-2)}`
                    : `Year ${yr}`}
                </option>
              ))}
            </select>
          </div>

          {selectedTypeCode && (
            <button
              type="button"
              onClick={() => setSelectedTypeCode(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-all active:scale-[0.98]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Row 1: 6 KPI Cards — Official ApexFleet Executive Card Design */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Total Fleet
            </p>
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Boxes className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {activeKpi?.totalFleet ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            {selectedTypeMeta ? selectedTypeMeta.name : 'Seluruh kelas armada'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Hard Booked
            </p>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {activeKpi?.hardBooked ?? 0}
          </p>
          <p className="text-[11px] font-medium text-emerald-600 mt-1 truncate">
            Terikat SO / aktif di site
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Idle (Ready)
            </p>
            <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {activeKpi?.idle ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            Belum ada booking aktif
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Utilization
            </p>
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {activeKpi?.utilizationPct ?? 0}%
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            Hard Booked ÷ Total Fleet
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Under Repair
            </p>
            <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {activeKpi?.underRepair ?? 0}
          </p>
          <p className="text-[11px] text-rose-600 font-medium mt-1 truncate">
            Workshop / maint. block
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
              Soft Booked
            </p>
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {activeKpi?.softBooked ?? 0}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            Pipeline penawaran aktif
          </p>
        </div>
      </div>

      {/* Row 2: 2/3 Fleet Plan by Month + 1/3 Utilization by Equipment Type */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left 2/3: Mixed Stacked Bar + Utilization Line */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div className="flex items-start gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                <BarChart3 className="w-3.5 h-3.5" />
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-slate-900">
                    Fleet Plan by Month
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                    {activeKpi?.fullLabel ?? '-'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribusi unit per status (sumbu kiri) &amp; tren Utilization
                  % = Hard Booked ÷ Total Fleet (sumbu kanan). Klik batang untuk
                  memilih bulan.
                </p>
              </div>
            </div>
          </div>

          {/* Semantic Legend Pills matching Live Fleet Status */}
          <div className="flex flex-wrap items-center gap-2 mb-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Hard Booked
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Idle (Ready)
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              Under Repair
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-700 font-medium">
              <span className="w-2 h-2 rounded-full bg-slate-300" />
              Soft Booked
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 font-bold">
              <span className="w-3.5 h-0.5 rounded-full bg-slate-900" />
              Utilization %
            </span>
          </div>

          <div className="flex-1 min-h-[320px] sm:min-h-[350px] relative">
            <Chart
              key={`${periodMode}-${selectedYear}-${selectedTypeCode ?? 'ALL'}-${activeMonthIndex}`}
              type="bar"
              data={mixedChartData}
              options={mixedChartOptions}
              plugins={[selectedColumnPlugin]}
            />
          </div>
        </div>

        {/* Right 1/3: Utilization by Equipment Type (Full Category Names) */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                <Layers className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  Utilization by Equipment Type
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {activeKpi?.fullLabel ?? ''} · klik kategori untuk cross-filter
                </p>
              </div>
            </div>
            {selectedTypeCode && (
              <button
                type="button"
                onClick={() => setSelectedTypeCode(null)}
                className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold shrink-0"
              >
                Semua
              </button>
            )}
          </div>

          <div className="space-y-1.5 flex-1">
            {equipmentTypeRows.map((row) => {
              const isSelected = selectedTypeCode === row.typeCode;
              const isDimmed =
                selectedTypeCode !== null && selectedTypeCode !== row.typeCode;
              const rowScalePct = (row.totalUnits / maxTypeFleetSize) * 100;
              const hardPct =
                row.totalUnits > 0 ? (row.hardBooked / row.totalUnits) * 100 : 0;
              const idlePct =
                row.totalUnits > 0 ? (row.idle / row.totalUnits) * 100 : 0;
              const repairPct =
                row.totalUnits > 0
                  ? (row.underRepair / row.totalUnits) * 100
                  : 0;
              const softPct = Math.max(0, 100 - hardPct - idlePct - repairPct);

              return (
                <button
                  key={row.typeCode}
                  type="button"
                  onClick={() =>
                    setSelectedTypeCode((prev) =>
                      prev === row.typeCode ? null : row.typeCode,
                    )
                  }
                  title={`${row.typeName}: ${row.hardBooked} Hard Booked · ${row.idle} Idle · ${row.underRepair} Under Repair · ${row.softBooked} Soft Booked (Util ${row.utilizationPct}%)`}
                  className={`w-full px-2.5 py-1.5 rounded-xl text-left transition-all ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'hover:bg-slate-50'
                  } ${isDimmed ? 'opacity-45 hover:opacity-85' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`text-xs font-semibold truncate ${
                        isSelected ? 'text-white' : 'text-slate-800'
                      }`}
                    >
                      {row.typeName}
                    </span>
                    <span
                      className={`text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        isSelected ? 'text-emerald-300' : 'text-slate-600'
                      }`}
                    >
                      {row.totalUnits} unit ·{' '}
                      <span
                        className={
                          isSelected ? 'text-white' : 'text-slate-900'
                        }
                      >
                        {row.utilizationPct}%
                      </span>
                    </span>
                  </div>

                  <div
                    className={`w-full h-2 rounded-full overflow-hidden ${
                      isSelected ? 'bg-slate-700' : 'bg-slate-100'
                    }`}
                  >
                    <div
                      className="h-full flex rounded-full overflow-hidden transition-all duration-300"
                      style={{ width: `${rowScalePct}%` }}
                    >
                      {hardPct > 0 && (
                        <div
                          style={{
                            width: `${hardPct}%`,
                            backgroundColor: APEX_COLORS.hardBooked,
                          }}
                        />
                      )}
                      {idlePct > 0 && (
                        <div
                          style={{
                            width: `${idlePct}%`,
                            backgroundColor: APEX_COLORS.idle,
                          }}
                        />
                      )}
                      {repairPct > 0 && (
                        <div
                          style={{
                            width: `${repairPct}%`,
                            backgroundColor: APEX_COLORS.underRepair,
                          }}
                        />
                      )}
                      {softPct > 0 && (
                        <div
                          style={{
                            width: `${softPct}%`,
                            backgroundColor: APEX_COLORS.softBooked,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: 4-Column Executive Breakdown — ApexFleet Card Design */}
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-4">
        {/* Card 1: Top Client-Projects */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-start gap-2.5 mb-4">
            <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <Building2 className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Top Client-Projects
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeKpi?.fullLabel ?? ''} ·{' '}
                {topClientProjects.totalAssignedUnits} unit hard booked di{' '}
                {topClientProjects.totalProjectsCount} proyek
              </p>
            </div>
          </div>

          <div className="space-y-2.5 flex-1">
            {topClientProjects.items.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-8 text-center">
                Belum ada unit hard booked pada filter ini.
              </p>
            ) : (
              topClientProjects.items.map((item) => {
                const widthPct = (item.units / maxClientProjectUnits) * 100;
                return (
                  <div
                    key={item.id}
                    className="space-y-1"
                    title={`${item.label}: ${item.units} unit`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 font-semibold truncate">
                        {item.label}
                      </span>
                      <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                        {item.units}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: APEX_COLORS.hardBooked,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Card 2: Top Locations */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-start gap-2.5 mb-4">
            <span className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
              <MapPin className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Top Locations
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeKpi?.fullLabel ?? ''} · Top 10 lokasi (unit · utilisasi)
              </p>
            </div>
          </div>

          <div className="space-y-2.5 flex-1">
            {topLocations.map((loc) => {
              const scalePct = (loc.totalUnits / maxLocationUnits) * 100;
              const hardPct =
                loc.totalUnits > 0 ? (loc.hardBooked / loc.totalUnits) * 100 : 0;
              const idlePct =
                loc.totalUnits > 0 ? (loc.idle / loc.totalUnits) * 100 : 0;
              const repairPct =
                loc.totalUnits > 0
                  ? (loc.underRepair / loc.totalUnits) * 100
                  : 0;
              const softPct = Math.max(0, 100 - hardPct - idlePct - repairPct);

              return (
                <div
                  key={loc.location}
                  className="space-y-1"
                  title={`${loc.location}: ${loc.hardBooked} Hard Booked · ${loc.idle} Idle · ${loc.underRepair} Repair · ${loc.softBooked} Soft Booked (Util ${loc.utilizationPct}%)`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-700 font-semibold truncate">
                      {loc.location}
                    </span>
                    <span className="text-[11px] font-bold text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                      {loc.totalUnits} ·{' '}
                      <span className="text-slate-900">
                        {loc.utilizationPct}%
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full flex rounded-full overflow-hidden transition-all duration-300"
                      style={{ width: `${scalePct}%` }}
                    >
                      {hardPct > 0 && (
                        <div
                          style={{
                            width: `${hardPct}%`,
                            backgroundColor: APEX_COLORS.hardBooked,
                          }}
                        />
                      )}
                      {idlePct > 0 && (
                        <div
                          style={{
                            width: `${idlePct}%`,
                            backgroundColor: APEX_COLORS.idle,
                          }}
                        />
                      )}
                      {repairPct > 0 && (
                        <div
                          style={{
                            width: `${repairPct}%`,
                            backgroundColor: APEX_COLORS.underRepair,
                          }}
                        />
                      )}
                      {softPct > 0 && (
                        <div
                          style={{
                            width: `${softPct}%`,
                            backgroundColor: APEX_COLORS.softBooked,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Card 3: Fleet Condition (Current Status) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-start gap-2.5 mb-4">
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Fleet Condition (Live)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Status kondisi operasional saat ini (independen dari bulan)
              </p>
            </div>
          </div>

          <div className="space-y-2.5 flex-1">
            {currentFleetConditions.map((cond) => {
              const widthPct = (cond.count / maxConditionCount) * 100;
              return (
                <div key={cond.statusLabel} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-700 font-semibold truncate">
                      {cond.statusLabel}
                    </span>
                    <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                      {cond.count}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: APEX_COLORS.conditionBar,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Card 4: Scheduled Mobilization & Demobilization */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col overflow-hidden">
          <div className="flex items-start gap-2.5 mb-4">
            <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
              <Truck className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Scheduled Mob &amp; Demob
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Jadwal Delivery Order terdekat (ETD paling awal di atas)
              </p>
            </div>
          </div>

          <div className="overflow-auto max-h-[360px] -mx-1 px-1 flex-1">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs border-y border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pl-2 pr-2 font-bold">Equip No</th>
                  <th className="py-2 pr-2 font-bold">Action</th>
                  <th className="py-2 pr-2 font-bold">ETD</th>
                  <th className="py-2 pr-2 font-bold">Client</th>
                  <th className="py-2 pr-2 font-bold">Site</th>
                  <th className="py-2 pr-2 font-bold">PIC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scheduledMovements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-slate-400 italic"
                    >
                      Tidak ada jadwal Mob/Demob untuk kategori ini.
                    </td>
                  </tr>
                ) : (
                  scheduledMovements.map((mv) => (
                    <tr
                      key={mv.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2 pl-2 pr-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {mv.equipNo}
                      </td>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            mv.action === 'Mob'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {mv.action}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-slate-700 whitespace-nowrap font-semibold">
                        {mv.etdLabel}
                      </td>
                      <td className="py-2 pr-2 text-slate-700 font-medium truncate max-w-[90px]">
                        {mv.client}
                      </td>
                      <td className="py-2 pr-2 text-slate-500 truncate max-w-[90px]">
                        {mv.site}
                      </td>
                      <td className="py-2 pr-2 text-slate-600 whitespace-nowrap">
                        {mv.pic}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
