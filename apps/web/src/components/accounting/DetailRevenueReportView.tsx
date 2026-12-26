'use client';

import type {
  DetailRevenueQueryParams,
  DetailRevenueReportDto,
  DetailRevenueRowDto,
  PartyDto,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  CalendarRange,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { DetailRevenueFilterModal } from '@/components/accounting/DetailRevenueFilterModal';
import {
  downloadDetailRevenueExcel,
  fetchDetailRevenueReport,
} from '@/lib/api/commercial.api';
import { formatDisplayDate } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface DetailRevenueReportViewProps {
  customers: PartyDto[];
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

function getInitialFyParams(): DetailRevenueQueryParams {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const fyStart = m >= 4 ? y : y - 1;
  return {
    startDate: `${fyStart}-04-01`,
    endDate: `${fyStart + 1}-03-31`,
    billingStatus: 'ALL',
  };
}

function formatNum(value: number): string {
  if (!value) return '-';
  return Math.round(value).toLocaleString('id-ID');
}

function formatQty(value: number): string {
  if (!value) return '-';
  return value.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function formatDateShort(iso: string): string {
  return formatDisplayDate(iso);
}

function formatRpCompact(value: number): string {
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

export function DetailRevenueReportView({
  customers,
  onNotify,
}: DetailRevenueReportViewProps) {
  const { t } = useI18n();
  const [params, setParams] = useState<DetailRevenueQueryParams>(() =>
    getInitialFyParams(),
  );
  const [filterModalOpen, setFilterModalOpen] = useState(true);
  const [report, setReport] = useState<DetailRevenueReportDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const handleGenerate = async (nextParams: DetailRevenueQueryParams) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDetailRevenueReport(nextParams);
      setParams(nextParams);
      setReport(data);
      setFilterModalOpen(false);
      onNotify(
        `Detail Revenue berhasil ditarik (${data.summary.totalRows} transaksi · ${data.monthColumns.length} bulan)`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menarik Detail Revenue Report';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (targetParams: DetailRevenueQueryParams) => {
    setExporting(true);
    try {
      const filename = await downloadDetailRevenueExcel(targetParams);
      onNotify(`File Excel "${filename}" berhasil diunduh`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal export Excel Detail Revenue';
      onNotify(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const filteredRows = useMemo<DetailRevenueRowDto[]>(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return report.rows;
    return report.rows.filter(
      (r) =>
        r.customerName.toLowerCase().includes(q) ||
        r.tranNumber.toLowerCase().includes(q) ||
        r.projectName.toLowerCase().includes(q) ||
        r.quotationNo.toLowerCase().includes(q) ||
        r.poClientNo.toLowerCase().includes(q) ||
        r.eqType.toLowerCase().includes(q) ||
        r.eqCode.toLowerCase().includes(q) ||
        r.invoiceNo.toLowerCase().includes(q),
    );
  }, [report, searchQuery]);

  const totals = useMemo(() => {
    const monthTotals: Record<string, number> = {};
    if (report) {
      for (const col of report.monthColumns) {
        monthTotals[col.key] = 0;
      }
    }
    const acc = {
      mobAmount: 0,
      demobAmount: 0,
      rentalEqAmount: 0,
      rentalOpAmount: 0,
      rentalTotal: 0,
      otEqAmount: 0,
      otOpAmount: 0,
      otTotal: 0,
      nonDoubleRental: 0,
      doubleRental: 0,
      serviceAmount: 0,
      otherAmount: 0,
      totalAmount: 0,
      amountInvoice: 0,
      unbilledReceivable: 0,
      lastPeriodAmount: 0,
      unearnedIncomeAmount: 0,
      monthlyRevenue: monthTotals,
    };

    for (const r of filteredRows) {
      acc.mobAmount += r.mobAmount;
      acc.demobAmount += r.demobAmount;
      acc.rentalEqAmount += r.rentalEqAmount;
      acc.rentalOpAmount += r.rentalOpAmount;
      acc.rentalTotal += r.rentalTotal;
      acc.otEqAmount += r.otEqAmount;
      acc.otOpAmount += r.otOpAmount;
      acc.otTotal += r.otTotal;
      acc.nonDoubleRental += r.nonDoubleRental;
      acc.doubleRental += r.doubleRental;
      acc.serviceAmount += r.serviceAmount;
      acc.otherAmount += r.otherAmount;
      acc.totalAmount += r.totalAmount;
      acc.amountInvoice += r.amountInvoice;
      acc.unbilledReceivable += r.unbilledReceivable;
      acc.lastPeriodAmount += r.lastPeriodAmount;
      acc.unearnedIncomeAmount += r.unearnedIncomeAmount;
      if (report) {
        for (const col of report.monthColumns) {
          acc.monthlyRevenue[col.key] =
            (acc.monthlyRevenue[col.key] ?? 0) + (r.monthlyRevenue[col.key] ?? 0);
        }
      }
    }

    return acc;
  }, [filteredRows, report]);

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {t('detailRevenue.title')}
            </h1>
            {report && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold">
                <CalendarRange className="w-3.5 h-3.5 text-emerald-400" />
                {formatDateShort(report.filterStart)} s/d{' '}
                {formatDateShort(report.filterEnd)}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('detailRevenue.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-sm transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-500" />
            Pilih Periode & Filter
          </button>

          {report && (
            <>
              <button
                type="button"
                onClick={() => void handleGenerate(params)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>

              <button
                type="button"
                onClick={() => void handleExport(params)}
                disabled={exporting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Export Excel (.xlsx)
              </button>
            </>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-700 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Empty / Initial Placeholder */}
      {!report && !loading && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-3">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Pilih Periode Penarikan Detail Revenue
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Tentukan rentang tanggal penarikan (misal 1 FY: 1 Apr – 31 Mar)
            untuk menampilkan rincian revenue bulanan, Unbilled Receivable, dan
            mengunduh laporan Excel.
          </p>
          <button
            type="button"
            onClick={() => setFilterModalOpen(true)}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <CalendarRange className="w-4 h-4" />
            Buka Filter Periode
          </button>
        </div>
      )}

      {/* Loaded State */}
      {report && (
        <>
          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Revenue (DPP)
              </p>
              <p className="text-lg font-extrabold text-slate-900 mt-1 font-mono">
                {formatRpCompact(totals.totalAmount)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {filteredRows.length} baris · {report.summary.totalCustomers}{' '}
                customer
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                Invoiced (Approved DPP)
              </p>
              <p className="text-lg font-extrabold text-emerald-700 mt-1 font-mono">
                {formatRpCompact(totals.amountInvoice)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {totals.totalAmount > 0
                  ? `${Math.round((totals.amountInvoice / totals.totalAmount) * 100)}% sudah difakturkan`
                  : '0% difakturkan'}
              </p>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Unbilled Receivable
              </p>
              <p className="text-lg font-extrabold text-amber-800 mt-1 font-mono">
                {formatRpCompact(totals.unbilledReceivable)}
              </p>
              <p className="text-[11px] text-amber-700/80 mt-1">
                Cutoff aging: {formatDateShort(report.cutoffDate)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Last Period (&lt; {report.monthColumns[0]?.label})
              </p>
              <p className="text-lg font-extrabold text-slate-800 mt-1 font-mono">
                {formatRpCompact(totals.lastPeriodAmount)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Diakui sebelum periode tarikan
              </p>
            </div>

            <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                Unearned Income
              </p>
              <p className="text-lg font-extrabold text-indigo-800 mt-1 font-mono">
                {formatRpCompact(totals.unearnedIncomeAmount)}
              </p>
              <p className="text-[11px] text-indigo-700/80 mt-1">
                Ditangguhkan &gt;{' '}
                {report.monthColumns[report.monthColumns.length - 1]?.label}
              </p>
            </div>
          </div>

          {/* Search & Info Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/60">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari Customer, DO/TS, Project, Quotation, Unit..."
                  className="w-full pl-9 pr-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold border border-blue-200">
                  DO: Mob/Demob
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 font-bold border border-purple-200">
                  CS: Additional Charge
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold border border-slate-200">
                  TS: Timesheet (Calendar Prorata)
                </span>
              </div>
            </div>

            {/* 3-Tier Odoo Format Table */}
            <div className="overflow-auto max-h-[65vh]">
              <table className="w-max min-w-full border-collapse text-[11px]">
                <thead className="sticky top-0 z-20 text-[10px] font-bold text-slate-800 uppercase">
                  {/* Tier 1 */}
                  <tr className="bg-[#D9E1F2]">
                    <th
                      rowSpan={3}
                      className="sticky left-0 z-30 bg-[#D9E1F2] border border-slate-300 px-2 py-1.5 text-center w-10"
                    >
                      NO.
                    </th>
                    <th
                      rowSpan={3}
                      className="sticky left-10 z-30 bg-[#D9E1F2] border border-slate-300 px-2.5 py-1.5 text-left min-w-[200px]"
                    >
                      CUST. NAME
                    </th>
                    <th
                      rowSpan={3}
                      className="sticky left-[240px] z-30 bg-[#D9E1F2] border border-slate-300 px-2.5 py-1.5 text-left min-w-[110px] shadow-[2px_0_4px_-2px_rgba(15,23,42,0.15)]"
                    >
                      TRAN. NUMBER
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[100px]"
                    >
                      SALES PIC
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[150px]"
                    >
                      PROJECT NAME
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[130px]"
                    >
                      QUOTATION NO.
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[110px]"
                    >
                      PO CLIENT NO.
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[140px]"
                    >
                      EQ TYPE
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[150px]"
                    >
                      EQ CODE
                    </th>
                    <th
                      colSpan={2}
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1.5 text-center"
                    >
                      PERIOD
                    </th>
                    <th
                      colSpan={21}
                      className="border border-slate-300 px-2 py-1 text-center"
                    >
                      AMOUNT
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-left min-w-[125px]"
                    >
                      INVOICE NO.
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-center min-w-[85px]"
                    >
                      INVOICE DATE
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-right min-w-[110px]"
                    >
                      AMOUNT INVOICE
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-right min-w-[120px] bg-amber-100/80 text-amber-900"
                    >
                      UNBILLED RECEIVABLE
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-center min-w-[80px]"
                    >
                      Due Date to Bill
                    </th>
                    <th
                      rowSpan={3}
                      className="border border-slate-300 px-2 py-1.5 text-center min-w-[75px]"
                    >
                      T/S AGING (D)
                    </th>
                    <th
                      colSpan={report.monthColumns.length + 2}
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1.5 text-center bg-[#DCE6F2]"
                    >
                      REVENUE
                    </th>
                  </tr>

                  {/* Tier 2 */}
                  <tr className="bg-[#D9E1F2]">
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[95px]"
                    >
                      MOB
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[95px]"
                    >
                      DEMOB
                    </th>
                    <th
                      colSpan={7}
                      className="border border-slate-300 px-2 py-1 text-center bg-[#E8EEF8]"
                    >
                      RENTAL
                    </th>
                    <th
                      colSpan={7}
                      className="border border-slate-300 px-2 py-1 text-center bg-[#E8EEF8]"
                    >
                      OVERTIME
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[105px]"
                    >
                      Non Double Rental
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[95px]"
                    >
                      Double Rental
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[95px]"
                    >
                      Service
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[95px]"
                    >
                      OTHER
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-300 px-2 py-1 text-right min-w-[110px] bg-slate-200/90"
                    >
                      TOTAL
                    </th>
                  </tr>

                  {/* Tier 3 */}
                  <tr className="bg-[#E8EEF8] text-[9.5px]">
                    <th className="border border-slate-300 px-2 py-1 text-center min-w-[82px]">
                      Start
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-center min-w-[82px]">
                      End
                    </th>
                    {/* RENTAL subcols */}
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[65px]">
                      Hours
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[85px]">
                      Price
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[100px]">
                      Equipment
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[65px]">
                      Hours
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[85px]">
                      Price
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[95px]">
                      Operator
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[105px] bg-[#D9E1F2]">
                      TOTAL
                    </th>
                    {/* OVERTIME subcols */}
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[65px]">
                      Hours
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[85px]">
                      Price
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[95px]">
                      Equipment
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[65px]">
                      Hours
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[85px]">
                      Price
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[95px]">
                      Operator
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[100px] bg-[#D9E1F2]">
                      TOTAL
                    </th>
                    {/* REVENUE subcols */}
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[100px] bg-[#DCE6F2]">
                      Last Period
                    </th>
                    {report.monthColumns.map((col) => (
                      <th
                        key={col.key}
                        className="border border-slate-300 px-2 py-1 text-right min-w-[100px] bg-[#DCE6F2]"
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="border border-slate-300 px-2 py-1 text-right min-w-[110px] bg-indigo-100/80 text-indigo-900">
                      Unearned Income
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={40 + report.monthColumns.length}
                        className="px-6 py-12 text-center text-xs text-slate-400"
                      >
                        Tidak ada transaksi DO / Charge / Timesheet / DRY Rental
                        yang cocok pada periode{' '}
                        <strong>
                          {formatDateShort(report.filterStart)} s/d{' '}
                          {formatDateShort(report.filterEnd)}
                        </strong>
                        .
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr
                        key={row.rowId}
                        className="hover:bg-slate-50/90 transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white border border-slate-200 px-2 py-1.5 text-center font-bold text-slate-500">
                          {row.customerNo}
                        </td>
                        <td className="sticky left-10 z-10 bg-white border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-900 truncate max-w-[200px]">
                          {row.customerName}
                        </td>
                        <td className="sticky left-[240px] z-10 bg-white border border-slate-200 px-2.5 py-1.5 font-mono font-bold shadow-[2px_0_4px_-2px_rgba(15,23,42,0.1)]">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${
                              row.tranType === 'DO'
                                ? 'bg-blue-50 text-blue-700'
                                : row.tranType === 'CHARGE'
                                  ? 'bg-purple-50 text-purple-700'
                                  : row.tranType === 'DRY'
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200/70'
                                    : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {row.tranNumber}
                          </span>
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-slate-700">
                          {row.salesPic}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-slate-700 truncate max-w-[180px]">
                          {row.projectName}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 font-mono text-slate-700">
                          {row.quotationNo}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 font-mono text-slate-600">
                          {row.poClientNo || '-'}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-slate-700">
                          {row.eqType}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 font-mono text-slate-600">
                          {row.eqCode || '-'}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center whitespace-nowrap text-slate-700">
                          {formatDateShort(row.periodStart)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center whitespace-nowrap text-slate-700">
                          {formatDateShort(row.periodEnd)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.mobAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.demobAmount)}
                        </td>
                        {/* RENTAL */}
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatQty(row.rentalEqQty)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatNum(row.rentalEqPrice)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.rentalEqAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatQty(row.rentalOpQty)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatNum(row.rentalOpPrice)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.rentalOpAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-bold bg-slate-50/70">
                          {formatNum(row.rentalTotal)}
                        </td>
                        {/* OVERTIME */}
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatQty(row.otEqQty)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatNum(row.otEqPrice)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.otEqAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatQty(row.otOpQty)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatNum(row.otOpPrice)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.otOpAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-bold bg-slate-50/70">
                          {formatNum(row.otTotal)}
                        </td>
                        {/* Categories */}
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.nonDoubleRental)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-400">
                          {formatNum(row.doubleRental)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.serviceAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono">
                          {formatNum(row.otherAmount)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-extrabold text-slate-900 bg-slate-50">
                          {formatNum(row.totalAmount)}
                        </td>
                        {/* Billing */}
                        <td className="border border-slate-200 px-2 py-1.5 font-mono text-emerald-700 font-semibold">
                          {row.invoiceNo || '-'}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center whitespace-nowrap text-slate-600">
                          {formatDateShort(row.invoiceDate)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-emerald-700 font-semibold">
                          {formatNum(row.amountInvoice)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-bold text-amber-800 bg-amber-50/40">
                          {formatNum(row.unbilledReceivable)}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              row.dueStatus === 'due'
                                ? 'bg-amber-100 text-amber-800'
                                : row.dueStatus === 'billed'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.dueStatus}
                          </span>
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center font-mono text-slate-700">
                          {row.tsAgingDays > 0 ? row.tsAgingDays : '-'}
                        </td>
                        {/* Revenue Columns */}
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-600">
                          {formatNum(row.lastPeriodAmount)}
                        </td>
                        {report.monthColumns.map((col) => (
                          <td
                            key={col.key}
                            className="border border-slate-200 px-2 py-1.5 text-right font-mono text-slate-900"
                          >
                            {formatNum(row.monthlyRevenue[col.key] ?? 0)}
                          </td>
                        ))}
                        <td className="border border-slate-200 px-2 py-1.5 text-right font-mono font-semibold text-indigo-800 bg-indigo-50/40">
                          {formatNum(row.unearnedIncomeAmount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>

                {/* Sticky Grand Total Footer */}
                {filteredRows.length > 0 && (
                  <tfoot className="sticky bottom-0 z-20 bg-slate-900 text-white font-bold text-[11px]">
                    <tr>
                      <td
                        colSpan={3}
                        className="sticky left-0 z-30 bg-slate-900 border border-slate-700 px-3 py-2 text-left"
                      >
                        GRAND TOTAL ({filteredRows.length} rows)
                      </td>
                      <td
                        colSpan={8}
                        className="border border-slate-700 px-2 py-2"
                      />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.mobAmount)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.demobAmount)}
                      </td>
                      <td colSpan={2} className="border border-slate-700" />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.rentalEqAmount)}
                      </td>
                      <td colSpan={2} className="border border-slate-700" />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.rentalOpAmount)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.rentalTotal)}
                      </td>
                      <td colSpan={2} className="border border-slate-700" />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.otEqAmount)}
                      </td>
                      <td colSpan={2} className="border border-slate-700" />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.otOpAmount)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.otTotal)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.nonDoubleRental)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.doubleRental)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.serviceAmount)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.otherAmount)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono text-emerald-300">
                        {formatNum(totals.totalAmount)}
                      </td>
                      <td colSpan={2} className="border border-slate-700" />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono text-emerald-300">
                        {formatNum(totals.amountInvoice)}
                      </td>
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono text-amber-300">
                        {formatNum(totals.unbilledReceivable)}
                      </td>
                      <td colSpan={2} className="border border-slate-700" />
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono">
                        {formatNum(totals.lastPeriodAmount)}
                      </td>
                      {report.monthColumns.map((col) => (
                        <td
                          key={col.key}
                          className="border border-slate-700 px-2 py-2 text-right font-mono"
                        >
                          {formatNum(totals.monthlyRevenue[col.key] ?? 0)}
                        </td>
                      ))}
                      <td className="border border-slate-700 px-2 py-2 text-right font-mono text-indigo-300">
                        {formatNum(totals.unearnedIncomeAmount)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}

      <DetailRevenueFilterModal
        open={filterModalOpen}
        initialParams={params}
        customers={customers}
        loading={loading}
        exporting={exporting}
        canClose
        onClose={() => setFilterModalOpen(false)}
        onGenerate={handleGenerate}
        onDirectExport={handleExport}
      />
    </section>
  );
}
