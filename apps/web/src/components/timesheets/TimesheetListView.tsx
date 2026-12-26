'use client';

import type {
  DeliveryOrderDto,
  TimesheetHeaderDto,
} from '@apexfleet/shared-types';
import {
  CheckCircle2,
  Clock,
  Coins,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalStatusSubBadge } from '@/components/approvals/ApprovalWorkflowPanel';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface TimesheetListViewProps {
  timesheets: TimesheetHeaderDto[];
  deliveryOrders: DeliveryOrderDto[];
  onOpenGenerate: () => void;
  onOpenSheet: (ts: TimesheetHeaderDto) => void;
  onDelete: (ts: TimesheetHeaderDto) => void;
}

const TS_BADGE: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  SUBMITTED: 'bg-sky-50 text-sky-700 border-sky-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  BILLED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export function TimesheetListView({
  timesheets,
  deliveryOrders,
  onOpenGenerate,
  onOpenSheet,
  onDelete,
}: TimesheetListViewProps) {
  const { can, isOwnOnly } = useAuth();
  const { t, tStatus } = useI18n();
  const canCreateTs = can('timesheets', 'CREATE');
  const ownLeadsMode = isOwnOnly('timesheets');
  const [search, setSearch] = useState('');
  const [salesPicFilter, setSalesPicFilter] = useState<string>('ALL');

  const salesPicOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of timesheets) {
      if (t.salesPicId && t.salesPicName) {
        map.set(t.salesPicId, t.salesPicName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [timesheets]);

  const readyDoCount = deliveryOrders.filter(
    (d) => d.status === 'DELIVERED' || d.status === 'RETURNED',
  ).length;
  const approvedCount = timesheets.filter(
    (t) => t.status === 'APPROVED' || t.status === 'BILLED',
  ).length;
  const totalValue = timesheets.reduce((sum, t) => sum + t.amountTotal, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return timesheets.filter((t) => {
      if (salesPicFilter !== 'ALL') {
        if (salesPicFilter === 'UNASSIGNED') {
          if (t.salesPicId) return false;
        } else if (t.salesPicId !== salesPicFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        t.tsNo.toLowerCase().includes(q) ||
        t.salesOrderNo.toLowerCase().includes(q) ||
        t.deliveryOrderNo.toLowerCase().includes(q) ||
        t.equipmentCode.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.salesPicName.toLowerCase().includes(q)
      );
    });
  }, [timesheets, search, salesPicFilter]);

  const pagination = usePagination(
    filtered,
    15,
    `${search}|${salesPicFilter}`,
  );

  return (
    <section className="space-y-5 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {t('timesheets.title')}
            </h1>
            {ownLeadsMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                <UserCheck className="w-3 h-3" />
                {t('common.ownLeadsMode')}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('timesheets.subtitle')}
          </p>
        </div>

        {canCreateTs && (
          <button
            type="button"
            onClick={onOpenGenerate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t('timesheets.generate')}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('timesheets.kpi.total')}
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {timesheets.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
              {t('timesheets.kpi.readyDo')}
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {readyDoCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('timesheets.kpi.approved')}
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">
              {approvedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('timesheets.kpi.totalValue')}
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-1">
              {formatIdr(totalValue)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('timesheets.searchPlaceholder')}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            {!ownLeadsMode && (
              <select
                value={salesPicFilter}
                onChange={(e) => setSalesPicFilter(e.target.value)}
                aria-label="Filter Sales PIC"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:border-slate-400 focus:outline-none"
              >
                <option value="ALL">{t('common.allSalesPic')}</option>
                {salesPicOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    PIC : {name}
                  </option>
                ))}
                <option value="UNASSIGNED">{t('common.unassigned')}</option>
              </select>
            )}
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {filtered.length} Timesheet
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('timesheets.col.tsRef')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('timesheets.col.equipmentClient')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('common.salesPic')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('common.period')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  {t('timesheets.col.hours')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  {t('timesheets.col.amount')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  {t('common.status')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  {t('common.action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.map((ts) => (
                <tr key={ts.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenSheet(ts)}
                      className="text-[15px] leading-snug font-mono font-extrabold text-sky-700 hover:text-sky-900 hover:underline tracking-tight"
                    >
                      {ts.tsNo}
                    </button>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                      {ts.deliveryOrderNo} · {ts.salesOrderNo}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">
                      {ts.equipmentCode} · {ts.customerName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate max-w-xs">
                      {ts.projectName}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {ts.salesPicName ? (
                      <div
                        className="inline-flex items-center gap-1.5"
                        title={ts.salesPicEmail || ts.salesPicName}
                      >
                        <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[9.5px] font-bold inline-flex items-center justify-center shrink-0">
                          {ts.salesPicName
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((p) => p[0]?.toUpperCase() ?? '')
                            .join('')}
                        </span>
                        <span className="text-xs font-semibold text-slate-800">
                          {ts.salesPicName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">
                        {t('common.unassigned')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-700 font-medium">
                    {formatDisplayDate(ts.startDate)} s.d{' '}
                    {formatDisplayDate(ts.endDate)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    <span className="font-semibold text-slate-700">
                      {ts.totalNormalHours.toFixed(1)}h
                    </span>{' '}
                    /{' '}
                    <span className="text-amber-700 font-semibold">
                      {ts.totalOvertimeHours.toFixed(1)}h
                    </span>{' '}
                    /{' '}
                    <strong className="text-slate-900">
                      {ts.totalHours.toFixed(1)}h
                    </strong>
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                    {formatIdr(ts.amountTotal)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex flex-col items-center">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] font-bold ${
                          TS_BADGE[ts.status] ??
                          'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {tStatus(ts.status)}
                      </span>
                      <ApprovalStatusSubBadge state={ts.approvalState} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenSheet(ts)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                      >
                        {t('common.openSheet')}
                      </button>
                      {ts.status === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => onDelete(ts)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                          title="Delete Draft"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-400 text-xs"
                  >
                    Belum ada Timesheet. Klik &ldquo;Generate Timesheet&rdquo;
                    untuk membuat Timesheet otomatis dari Delivery Order yang
                    sudah DELIVERED.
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
