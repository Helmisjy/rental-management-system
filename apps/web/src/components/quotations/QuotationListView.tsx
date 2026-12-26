'use client';

import {
  QUOTATION_STATUSES,
  type QuotationDto,
  type QuotationStatus,
} from '@apexfleet/shared-types';
import {
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Printer,
  Search,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalStatusSubBadge } from '@/components/approvals/ApprovalWorkflowPanel';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface QuotationListViewProps {
  quotations: QuotationDto[];
  onCreateNew: () => void;
  onEdit: (quotation: QuotationDto) => void;
  onDelete: (quotation: QuotationDto) => void;
  onPrintPreview: (quotation: QuotationDto) => void;
}

function getStatusBadge(status: QuotationStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'CONVERTED_TO_SO':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'PENDING_APPROVAL':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'REJECTED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function QuotationListView({
  quotations,
  onCreateNew,
  onEdit,
  onDelete,
  onPrintPreview,
}: QuotationListViewProps) {
  const { can, isOwnOnly } = useAuth();
  const { t, tStatus } = useI18n();
  const canCreateQuotation = can('quotations', 'CREATE');
  const ownLeadsMode = isOwnOnly('quotations');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | QuotationStatus>(
    'ALL',
  );
  const [salesPicFilter, setSalesPicFilter] = useState<string>('ALL');

  const salesPicOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const qt of quotations) {
      if (qt.salesPicId && qt.salesPicName) {
        map.set(qt.salesPicId, qt.salesPicName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [quotations]);

  const filtered = quotations.filter((qt) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      qt.quotationNo.toLowerCase().includes(q) ||
      qt.customerName.toLowerCase().includes(q) ||
      qt.projectName.toLowerCase().includes(q) ||
      qt.salesPicName.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'ALL' || qt.status === statusFilter;
    const matchPic =
      salesPicFilter === 'ALL' ||
      (salesPicFilter === 'UNASSIGNED'
        ? !qt.salesPicId
        : qt.salesPicId === salesPicFilter);
    return matchQ && matchStatus && matchPic;
  });

  const pagination = usePagination(
    filtered,
    15,
    `${search}|${statusFilter}|${salesPicFilter}`,
  );

  const draftCount = quotations.filter((q) => q.status === 'DRAFT').length;
  const pendingCount = quotations.filter(
    (q) => q.status === 'PENDING_APPROVAL',
  ).length;
  const approvedValue = quotations
    .filter((q) => q.status === 'APPROVED')
    .reduce((sum, q) => sum + q.grandTotal, 0);

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Module Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {t('quotations.title')}
            </h1>
            {ownLeadsMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                <UserCheck className="w-3 h-3" />
                {t('common.ownLeadsMode')}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('quotations.subtitle')}
          </p>
        </div>

        {canCreateQuotation && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98] self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('quotations.create')}</span>
          </button>
        )}
      </div>

      {/* Summary Widgets */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('quotations.total')}
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {quotations.length}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('quotations.draft')}
            </p>
            <p className="text-2xl font-extrabold text-slate-700 mt-1">
              {draftCount}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('quotations.pendingApproval')}
            </p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">
              {pendingCount}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('quotations.approvedValue')}
            </p>
            <p className="text-lg font-extrabold text-emerald-700 mt-1 truncate">
              {formatIdr(approvedValue)}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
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
              placeholder={t('quotations.searchPlaceholder')}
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
          {QUOTATION_STATUSES.map((st) => (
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

      {/* Quotations Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-visible">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('quotations.col.quotation')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('quotations.col.customerProject')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('common.salesPic')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('common.status')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  {t('quotations.col.grandTotal')}
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  {t('quotations.col.actions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    {t('quotations.empty')}
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((qt) => (
                  <tr
                    key={qt.id}
                    onClick={() => onEdit(qt)}
                    className="hover:bg-slate-50/80 cursor-pointer"
                  >
                    <td className="px-4 py-3.5">
                      <p className="text-sm font-bold text-slate-900">
                        {qt.quotationNo}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {qt.rentalScheme} · {qt.items.length} item · Valid :{' '}
                        {formatDisplayDate(qt.validUntil)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-bold text-slate-900">
                        {qt.customerName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                        {qt.projectName} — {qt.siteLocation}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {qt.salesPicName ? (
                        <div
                          className="inline-flex items-center gap-1.5"
                          title={qt.salesPicEmail || qt.salesPicName}
                        >
                          <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            {qt.salesPicName
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((p) => p[0]?.toUpperCase() ?? '')
                              .join('')}
                          </span>
                          <span className="text-xs font-semibold text-slate-800">
                            {qt.salesPicName}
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
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(
                            qt.status,
                          )}`}
                        >
                          {tStatus(qt.status)}
                        </span>
                        <ApprovalStatusSubBadge state={qt.approvalState} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className="text-sm font-extrabold text-slate-900">
                        {formatIdr(qt.grandTotal)}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        DPP {formatIdr(qt.dppAmount)} + PPN {qt.ppnRate}%
                      </p>
                    </td>
                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPrintPreview(qt)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="Print Preview"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>

                        {qt.status !== 'APPROVED' &&
                          qt.status !== 'CONVERTED_TO_SO' && (
                            <ActionMenuDropdown
                              onEdit={() => onEdit(qt)}
                              onDelete={() => onDelete(qt)}
                              ariaLabel={`Actions for ${qt.quotationNo}`}
                            />
                          )}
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
