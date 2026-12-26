'use client';

import type {
  DetailRevenueBillingStatusFilter,
  DetailRevenueQueryParams,
  PartyDto,
} from '@apexfleet/shared-types';
import {
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface DetailRevenueFilterModalProps {
  open: boolean;
  initialParams: DetailRevenueQueryParams;
  customers: PartyDto[];
  loading: boolean;
  exporting: boolean;
  canClose: boolean;
  onClose: () => void;
  onGenerate: (params: DetailRevenueQueryParams) => Promise<void>;
  onDirectExport: (params: DetailRevenueQueryParams) => Promise<void>;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getDefaultFyStartYear(): number {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return m >= 4 ? y : y - 1;
}

function getLastDayOfMonth(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 0));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function DetailRevenueFilterModal({
  open,
  initialParams,
  customers,
  loading,
  exporting,
  canClose,
  onClose,
  onGenerate,
  onDirectExport,
}: DetailRevenueFilterModalProps) {
  const defaultFy = getDefaultFyStartYear();
  const [fyStartYear, setFyStartYear] = useState<number>(defaultFy);
  const [startDate, setStartDate] = useState(initialParams.startDate);
  const [endDate, setEndDate] = useState(initialParams.endDate);
  const [customerId, setCustomerId] = useState(initialParams.customerId ?? '');
  const [billingStatus, setBillingStatus] =
    useState<DetailRevenueBillingStatusFilter>(
      initialParams.billingStatus ?? 'ALL',
    );
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setStartDate(initialParams.startDate);
      setEndDate(initialParams.endDate);
      setCustomerId(initialParams.customerId ?? '');
      setBillingStatus(initialParams.billingStatus ?? 'ALL');
      setError(null);
    }
  }, [open, initialParams]);

  useEffect(() => {
    if (!open || !canClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading && !exporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, canClose, loading, exporting, onClose]);

  if (!open || !mounted) return null;

  const applyFiscalYear = (year: number) => {
    setFyStartYear(year);
    setStartDate(`${year}-04-01`);
    setEndDate(`${year + 1}-03-31`);
    setError(null);
  };

  const applyCurrentMonth = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    setStartDate(`${y}-${pad2(m)}-01`);
    setEndDate(getLastDayOfMonth(y, m));
    setError(null);
  };

  const applyQuarter = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
    const qEndMonth = qStartMonth + 2;
    setStartDate(`${y}-${pad2(qStartMonth)}-01`);
    setEndDate(getLastDayOfMonth(y, qEndMonth));
    setError(null);
  };

  const applyCalendarYear = () => {
    const y = new Date().getFullYear();
    setStartDate(`${y}-01-01`);
    setEndDate(`${y}-12-31`);
    setError(null);
  };

  const buildParams = (): DetailRevenueQueryParams | null => {
    if (!startDate || !endDate) {
      setError('Start Date dan End Date wajib diisi.');
      return null;
    }
    if (endDate < startDate) {
      setError('End Date tidak boleh lebih awal dari Start Date.');
      return null;
    }
    setError(null);
    return {
      startDate,
      endDate,
      customerId: customerId || undefined,
      billingStatus,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const params = buildParams();
    if (!params) return;
    await onGenerate(params);
  };

  const handleExportClick = async () => {
    const params = buildParams();
    if (!params) return;
    await onDirectExport(params);
  };

  const fyOptions = [defaultFy - 2, defaultFy - 1, defaultFy, defaultFy + 1];

  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const qStartM = Math.floor((curM - 1) / 3) * 3 + 1;
  const isFyActive =
    startDate === `${fyStartYear}-04-01` &&
    endDate === `${fyStartYear + 1}-03-31`;
  const isMonthActive =
    startDate === `${curY}-${pad2(curM)}-01` &&
    endDate === getLastDayOfMonth(curY, curM);
  const isQuarterActive =
    startDate === `${curY}-${pad2(qStartM)}-01` &&
    endDate === getLastDayOfMonth(curY, qStartM + 2);
  const isCalYearActive =
    startDate === `${curY}-01-01` && endDate === `${curY}-12-31`;

  const presetBtnClass = (active: boolean) =>
    `px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-center ${
      active
        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
    }`;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && canClose && !loading && !exporting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight truncate">
                Generate Detail Revenue Report
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Pilih periode penarikan (mis. 1 FY Apr – Mar) untuk preview &
                export Excel
              </p>
            </div>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              disabled={loading || exporting}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          {/* Quick Presets */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Preset Periode Cepat
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 font-semibold">
                  Tahun FY:
                </span>
                <select
                  value={fyStartYear}
                  onChange={(e) => applyFiscalYear(Number(e.target.value))}
                  className="text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                >
                  {fyOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      FY {yr}/{yr + 1} (Apr {yr} – Mar {yr + 1})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => applyFiscalYear(fyStartYear)}
                className={presetBtnClass(isFyActive)}
              >
                1 FY (Apr–Mar)
              </button>
              <button
                type="button"
                onClick={applyCurrentMonth}
                className={presetBtnClass(isMonthActive)}
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={applyQuarter}
                className={presetBtnClass(isQuarterActive)}
              >
                Kuartal Ini
              </button>
              <button
                type="button"
                onClick={applyCalendarYear}
                className={presetBtnClass(isCalYearActive)}
              >
                1 Thn Kalender
              </button>
            </div>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Start Date (Periode Awal)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                End Date (Periode Akhir)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
          </div>

          {/* Optional Filters */}
          <div className="pt-2 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              Filter Tambahan (Opsional)
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Customer
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value="">Semua Customer ({customers.length})</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Status Penagihan (Billing Status)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'ALL', label: 'Semua (All)' },
                    { value: 'UNBILLED', label: 'Unbilled Only' },
                    { value: 'INVOICED', label: 'Invoiced Only' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBillingStatus(opt.value)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                      billingStatus === opt.value
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
            {canClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={loading || exporting}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Batal
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleExportClick()}
              disabled={loading || exporting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Export Excel (.xlsx)
            </button>
            <button
              type="submit"
              disabled={loading || exporting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Generate Preview
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
