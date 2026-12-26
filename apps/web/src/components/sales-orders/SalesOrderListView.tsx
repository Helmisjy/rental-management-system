'use client';

import {
  SALES_ORDER_STATUSES,
  type SalesOrderDto,
  type SalesOrderStatus,
} from '@apexfleet/shared-types';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  Search,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalStatusSubBadge } from '@/components/approvals/ApprovalWorkflowPanel';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface SalesOrderListViewProps {
  salesOrders: SalesOrderDto[];
  matrixActive?: boolean;
  onOpenSheet: (so: SalesOrderDto) => void;
  onConfirm: (so: SalesOrderDto) => Promise<void>;
}

function getSoBadge(status: SalesOrderStatus): string {
  switch (status) {
    case 'CONFIRMED':
    case 'ACTIVE':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'COMPLETED':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'CANCELLED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export function SalesOrderListView({
  salesOrders,
  matrixActive = false,
  onOpenSheet,
  onConfirm,
}: SalesOrderListViewProps) {
  const { isOwnOnly } = useAuth();
  const { t, tStatus } = useI18n();
  const ownLeadsMode = isOwnOnly('sales_orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SalesOrderStatus>(
    'ALL',
  );
  const [salesPicFilter, setSalesPicFilter] = useState<string>('ALL');

  const salesPicOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const so of salesOrders) {
      if (so.salesPicId && so.salesPicName) {
        map.set(so.salesPicId, so.salesPicName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [salesOrders]);

  const filtered = salesOrders.filter((so) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      so.soNo.toLowerCase().includes(q) ||
      so.customerName.toLowerCase().includes(q) ||
      so.projectName.toLowerCase().includes(q) ||
      so.customerPoNo.toLowerCase().includes(q) ||
      so.salesPicName.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'ALL' || so.status === statusFilter;
    const matchPic =
      salesPicFilter === 'ALL' ||
      (salesPicFilter === 'UNASSIGNED'
        ? !so.salesPicId
        : so.salesPicId === salesPicFilter);
    return matchQ && matchStatus && matchPic;
  });

  const pagination = usePagination(
    filtered,
    15,
    `${search}|${statusFilter}|${salesPicFilter}`,
  );

  const draftCount = salesOrders.filter((s) => s.status === 'DRAFT').length;
  const confirmedCount = salesOrders.filter(
    (s) => s.status === 'CONFIRMED' || s.status === 'ACTIVE',
  ).length;
  const confirmedValue = salesOrders
    .filter((s) => s.status === 'CONFIRMED' || s.status === 'ACTIVE')
    .reduce((sum, s) => sum + s.grandTotal, 0);

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Page Title */}
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('salesOrders.title')}
          </h1>
          {ownLeadsMode && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <UserCheck className="w-3 h-3" />
              {t('common.ownLeadsMode')}
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          {t('salesOrders.subtitle')}
        </p>
      </div>

      {/* Summary Widgets */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('salesOrders.total')}
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {salesOrders.length}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('salesOrders.draft')}
            </p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">
              {draftCount}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('salesOrders.confirmed')}
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {confirmedCount}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('salesOrders.confirmedValue')}
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-1 truncate">
              {formatIdr(confirmedValue)}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('salesOrders.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-400 focus:outline-none text-sm"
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

        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t('common.all')}
          </button>
          {SALES_ORDER_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tStatus(st)}
            </button>
          ))}
        </div>
      </div>

      {/* Sales Order Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('salesOrders.col.orderNo')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('salesOrders.col.customerProject')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('common.salesPic')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('common.status')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  {t('salesOrders.col.grandTotal')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  {t('common.action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-sm text-slate-500"
                  >
                    {t('salesOrders.empty')}
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((so) => (
                  <tr
                    key={so.id}
                    onClick={() => onOpenSheet(so)}
                    className="hover:bg-slate-50/80 cursor-pointer"
                  >
                    <td className="px-4 py-3.5">
                      <p className="text-sm font-extrabold text-slate-900">
                        {so.soNo}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {so.rentalScheme} · Order :{' '}
                        {formatDisplayDate(so.orderDate)}
                        {so.customerPoNo ? ` · PO : ${so.customerPoNo}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-bold text-slate-900">
                        {so.customerName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                        {so.projectName} — {so.siteLocation}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {so.salesPicName ? (
                        <div
                          className="inline-flex items-center gap-1.5"
                          title={so.salesPicEmail || so.salesPicName}
                        >
                          <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            {so.salesPicName
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((p) => p[0]?.toUpperCase() ?? '')
                              .join('')}
                          </span>
                          <span className="text-xs font-semibold text-slate-800">
                            {so.salesPicName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          {t('common.unassigned')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="inline-flex flex-col items-start">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getSoBadge(
                            so.status,
                          )}`}
                        >
                          {tStatus(so.status)}
                        </span>
                        <ApprovalStatusSubBadge state={so.approvalState} />
                        {(so.status === 'CONFIRMED' ||
                          so.status === 'ACTIVE') &&
                          so.deliveryOrderCount < so.equipmentPeriods.length &&
                          so.equipmentPeriods.some(
                            (p) =>
                              !p.equipmentId ||
                              p.status === 'PENDING_UNIT_ASSIGNMENT',
                          ) && (
                            <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold whitespace-nowrap">
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              {t('salesOrders.pendingUnit')}
                            </span>
                          )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className="text-sm font-extrabold text-slate-900">
                        {formatIdr(so.grandTotal)}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        DPP {formatIdr(so.dppAmount)} + PPN {so.ppnRate}%
                      </p>
                    </td>
                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        {so.status === 'DRAFT' && !matrixActive && (
                          <button
                            type="button"
                            onClick={() => void onConfirm(so)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                          >
                            <Lock className="w-3 h-3" />
                            {t('salesOrders.confirmSo')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenSheet(so)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                        >
                          {t('common.openSheet')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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
