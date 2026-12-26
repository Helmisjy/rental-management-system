'use client';

import type { UomDto } from '@apexfleet/shared-types';
import {
  CheckCircle2,
  Clock,
  Plus,
  Ruler,
  Search,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useI18n } from '@/lib/i18n/i18n-context';

interface UomMasterViewProps {
  uoms: UomDto[];
  onOpenAddModal: () => void;
  onEdit: (uom: UomDto) => void;
  onDelete: (uom: UomDto) => void;
}

const BASIS_BADGE: Record<string, string> = {
  HOURLY_TIMESHEET: 'bg-sky-50 text-sky-700 border-sky-200',
  MONTHLY_MIN_HOURS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  FIXED_MONTHLY: 'bg-amber-50 text-amber-700 border-amber-200',
  LUMPSUM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function UomMasterView({
  uoms,
  onOpenAddModal,
  onEdit,
  onDelete,
}: UomMasterViewProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return uoms;
    return uoms.filter(
      (u) =>
        u.code.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.billingBasis.toLowerCase().includes(q),
    );
  }, [uoms, search]);

  const timesheetCount = uoms.filter((u) => u.requiresTimesheet).length;
  const fixedCount = uoms.length - timesheetCount;
  const pagination = usePagination(filtered, 15, search);

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('uoms.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('uoms.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t('uoms.add')}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total UoM Master
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {uoms.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Ruler className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Timesheet-Driven (Wet)
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">
              {timesheetCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Fixed / Lumpsum (Dry)
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {fixedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search & Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau nama UoM..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {filtered.length} UoM tersedia
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">Code</th>
                <th className="px-4 py-3 font-bold text-slate-600">Name</th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Billing Basis
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  Multiplier
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  Timesheet
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Default Charge Rule
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.map((uom) => (
                <tr key={uom.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-extrabold text-slate-900">
                    {uom.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{uom.name}</p>
                    {uom.description && (
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                        {uom.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] font-bold ${
                        BASIS_BADGE[uom.billingBasis] ??
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {uom.billingBasis.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-flex px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 font-extrabold">
                      × {uom.hoursMultiplier}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {uom.requiresTimesheet ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Wajib
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                        <XCircle className="w-3.5 h-3.5" />
                        Tidak
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">
                    {uom.defaultChargeRule.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <ActionMenuDropdown
                      onEdit={() => onEdit(uom)}
                      onDelete={() => onDelete(uom)}
                    />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-400 text-xs"
                  >
                    Tidak ada Unit of Measure yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>
    </section>
  );
}
