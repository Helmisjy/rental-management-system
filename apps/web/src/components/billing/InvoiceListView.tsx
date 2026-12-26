'use client';

import type { InvoiceDto } from '@apexfleet/shared-types';
import {
  CheckCircle2,
  Coins,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalStatusSubBadge } from '@/components/approvals/ApprovalWorkflowPanel';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface InvoiceListViewProps {
  invoices: InvoiceDto[];
  onOpenGenerate: () => void;
  onOpenSheet: (inv: InvoiceDto) => void;
  onPrint: (inv: InvoiceDto) => void;
  onDelete: (inv: InvoiceDto) => void;
}

const INV_BADGE: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIALLY_PAID: 'bg-amber-50 text-amber-800 border-amber-200',
  PAID: 'bg-sky-50 text-sky-700 border-sky-200',
};

export function InvoiceListView({
  invoices,
  onOpenGenerate,
  onOpenSheet,
  onPrint,
  onDelete,
}: InvoiceListViewProps) {
  const { can } = useAuth();
  const { t, tStatus } = useI18n();
  const canCreateInv = can('invoices', 'CREATE');
  const canDeleteInv = can('invoices', 'DELETE');
  const [search, setSearch] = useState('');

  const approvedCount = invoices.filter((i) => i.status !== 'DRAFT').length;
  const totalInvoiced = invoices.reduce((sum, i) => sum + i.grandTotal, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (i) =>
        i.invoiceNo.toLowerCase().includes(q) ||
        i.salesOrderNo.toLowerCase().includes(q) ||
        i.customerName.toLowerCase().includes(q),
    );
  }, [invoices, search]);

  const pagination = usePagination(filtered, 15, search);

  return (
    <section className="space-y-5 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('invoices.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('invoices.subtitle')}
          </p>
        </div>

        {canCreateInv && (
          <button
            type="button"
            onClick={onOpenGenerate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t('invoices.generate')}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Invoices
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {invoices.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Approved & Posted GL
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {approvedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Gross Billing
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-1">
              {formatIdr(totalInvoiced)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('invoices.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {filtered.length} Invoice
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Invoice & SO
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Customer & Project
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Issue / Due
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  Rev. Split
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  Grand Total
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  Status
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.map((inv) => {
                const distinctMonths = new Set(
                  inv.revenueSchedules.map((s) => s.periodLabel),
                ).size;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenSheet(inv)}
                        className="font-mono font-extrabold text-sky-700 hover:underline"
                      >
                        {inv.invoiceNo}
                      </button>
                      <p className="text-[11px] text-slate-500">
                        SO: {inv.salesOrderNo}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">
                        {inv.customerName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate max-w-xs">
                        {inv.projectName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[11px] whitespace-nowrap text-slate-600">
                      <p>Issue : {formatDisplayDate(inv.issueDate)}</p>
                      <p>Due : {formatDisplayDate(inv.dueDate)}</p>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                        {distinctMonths} Bulan
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                      {formatIdr(inv.grandTotal)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex flex-col items-center">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] font-bold ${
                            INV_BADGE[inv.status] ??
                            'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {tStatus(inv.status)}
                        </span>
                        <ApprovalStatusSubBadge state={inv.approvalState} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPrint(inv)}
                          title="Print / Save PDF Invoice"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSheet(inv)}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                        >
                          Open
                        </button>
                        {inv.status === 'DRAFT' && canDeleteInv && (
                          <button
                            type="button"
                            onClick={() => onDelete(inv)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-slate-400 text-xs"
                  >
                    Belum ada Sales Invoice. Klik &ldquo;Generate Invoice&rdquo;
                    untuk menagih Approved Timesheet atau DO Mob/Demob.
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
