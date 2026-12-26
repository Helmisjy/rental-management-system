'use client';

import type { InvoiceDto, JournalEntryDto } from '@apexfleet/shared-types';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Lock,
  Printer,
} from 'lucide-react';
import { useState } from 'react';
import { ApprovalWorkflowPanel } from '@/components/approvals/ApprovalWorkflowPanel';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

interface InvoiceSheetViewProps {
  invoice: InvoiceDto;
  journals: JournalEntryDto[];
  submitting: boolean;
  onBack: () => void;
  onApprove: (inv: InvoiceDto) => Promise<void>;
  onPrint?: (inv: InvoiceDto) => void;
  onOpenSalesOrder?: (salesOrderId: string) => void;
  onOpenTimesheet?: (timesheetId: string) => void;
  onOpenDeliveryOrder?: (deliveryOrderId: string) => void;
  initialMatrixActive?: boolean;
  onApprovalChanged?: () => Promise<void> | void;
}

export function InvoiceSheetView({
  invoice,
  journals,
  submitting,
  onBack,
  onApprove,
  onPrint,
  onOpenSalesOrder,
  onOpenTimesheet,
  onOpenDeliveryOrder,
  initialMatrixActive = false,
  onApprovalChanged,
}: InvoiceSheetViewProps) {
  const { can } = useAuth();
  const canApproveInv = can('invoices', 'APPROVE');
  const [invMatrixActive, setInvMatrixActive] = useState(initialMatrixActive);
  const [invHasWorkflow, setInvHasWorkflow] = useState(initialMatrixActive);
  const [activeTab, setActiveTab] = useState<
    'lines' | 'revenue_schedule' | 'journals'
  >('lines');

  const linkedJournals = journals.filter((j) => j.sourceId === invoice.id);

  return (
    <section className="space-y-3 animate-fade-in-up">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Sales Invoices
          </button>

          {invoice.status === 'DRAFT' && canApproveInv && !invMatrixActive && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onApprove(invoice)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submitting
                ? 'Approving & Posting GL...'
                : 'Approve Invoice & Post Auto-Journal'}
            </button>
          )}

          {invoice.status === 'APPROVED' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              Immutable · Posted to General Ledger ({linkedJournals.length}{' '}
              Journal)
            </span>
          )}

          {onPrint && (
            <button
              type="button"
              onClick={() => onPrint(invoice)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          )}
        </div>

        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm text-[11px] font-bold">
          {(['DRAFT', 'APPROVED', 'PAID'] as const).map((step) => (
            <span
              key={step}
              className={`px-2.5 py-0.5 rounded-lg ${
                invoice.status === step
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-400'
              }`}
            >
              {step}
            </span>
          ))}
        </div>
      </div>

      {/* Adaptive 2/3 Document + 1/3 Sticky Workflow Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div
          className={`${
            invHasWorkflow ? 'lg:col-span-8' : 'lg:col-span-12'
          } min-w-0 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden`}
        >
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>Sales Invoice · Order Ref :</span>
              {onOpenSalesOrder ? (
                <button
                  type="button"
                  onClick={() => onOpenSalesOrder(invoice.salesOrderId)}
                  title="Buka halaman Sales Order ini"
                  className="inline-flex items-center gap-0.5 font-mono text-sm font-extrabold text-sky-700 hover:text-sky-900 hover:underline normal-case"
                >
                  {invoice.salesOrderNo}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="font-mono text-sm text-slate-700 normal-case">
                  {invoice.salesOrderNo}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 mt-0.5">
              {invoice.invoiceNo}
            </h1>
          </div>

          <div className="text-right">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Grand Total (Incl. PPN {invoice.ppnRate}%)
            </p>
            <p className="text-xl font-extrabold text-slate-900">
              {formatIdr(invoice.grandTotal)}
            </p>
            <p className="text-[11px] font-semibold text-amber-700">
              Est. Potongan PPh 23 (2%): {formatIdr(invoice.pph23Estimated)}
            </p>
          </div>
        </div>

        {/* 2-Column Metadata */}
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-xs border-b border-slate-200">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Bill To (Customer)
            </p>
            <p className="text-sm font-extrabold text-slate-900">
              {invoice.customerName}
            </p>
            <p className="text-slate-600">{invoice.customerAddress || '-'}</p>
            <p className="font-mono text-slate-500">
              NPWP: {invoice.customerNpwp || '-'}
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 text-slate-500 font-bold flex items-center justify-between">
                <span>Order Reference</span>
                <span className="text-slate-400">:</span>
              </span>
              <div className="col-span-7 text-right">
                {onOpenSalesOrder ? (
                  <button
                    type="button"
                    onClick={() => onOpenSalesOrder(invoice.salesOrderId)}
                    className="inline-flex items-center gap-1 text-sm font-mono font-extrabold text-sky-700 hover:underline"
                  >
                    {invoice.salesOrderNo}
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                ) : (
                  <strong className="text-sm font-mono text-slate-900">
                    {invoice.salesOrderNo}
                  </strong>
                )}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 text-slate-500 font-bold flex items-center justify-between">
                <span>Project</span>
                <span className="text-slate-400">:</span>
              </span>
              <strong className="col-span-7 text-right text-slate-900">
                {invoice.projectName}
              </strong>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 text-slate-500 font-bold flex items-center justify-between">
                <span>Issue Date</span>
                <span className="text-slate-400">:</span>
              </span>
              <strong className="col-span-7 text-right">
                {formatDisplayDate(invoice.issueDate)}
              </strong>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 text-slate-500 font-bold flex items-center justify-between">
                <span>Due Date</span>
                <span className="text-slate-400">:</span>
              </span>
              <strong className="col-span-7 text-right">
                {formatDisplayDate(invoice.dueDate)}
              </strong>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 text-slate-500 font-bold flex items-center justify-between">
                <span>Approved By</span>
                <span className="text-slate-400">:</span>
              </span>
              <strong className="col-span-7 text-right">
                {invoice.approvedBy ?? '-'}
                {invoice.approvedAt
                  ? ` (${formatDisplayDate(invoice.approvedAt)})`
                  : ''}
              </strong>
            </div>
          </div>
        </div>

        {/* 3 Notebook Tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/60">
          <button
            type="button"
            onClick={() => setActiveTab('lines')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 whitespace-nowrap ${
              activeTab === 'lines'
                ? 'border-slate-900 text-slate-900 bg-white'
                : 'border-transparent text-slate-500'
            }`}
          >
            Invoice Lines ({invoice.lines.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('revenue_schedule')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 whitespace-nowrap ${
              activeTab === 'revenue_schedule'
                ? 'border-slate-900 text-slate-900 bg-white'
                : 'border-transparent text-slate-500'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            Revenue Recognition Schedule ({invoice.revenueSchedules.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('journals')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 whitespace-nowrap ${
              activeTab === 'journals'
                ? 'border-slate-900 text-slate-900 bg-white'
                : 'border-transparent text-slate-500'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Auto-Journal GL ({linkedJournals.length})
          </button>
        </div>

        <div className="p-4 sm:p-5">
          {activeTab === 'lines' && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-bold text-slate-600">
                        Description
                      </th>
                      <th className="px-3 py-2 font-bold text-slate-600">
                        CoA
                      </th>
                      <th className="px-3 py-2 font-bold text-slate-600 text-right">
                        Qty
                      </th>
                      <th className="px-3 py-2 font-bold text-slate-600 text-right">
                        Unit Rate
                      </th>
                      <th className="px-3 py-2 font-bold text-slate-600 text-right">
                        Line Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoice.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-slate-900">
                            {line.description}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5">
                            <span className="text-[10px] text-slate-400">
                              {line.sourceType.replace(/_/g, ' ')}
                              {line.isPph23Object ? ' · Objek PPh 23' : ''}
                            </span>
                            {line.sourceType === 'TIMESHEET' &&
                              line.sourceId &&
                              onOpenTimesheet && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenTimesheet(line.sourceId as string)
                                  }
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700 hover:underline"
                                >
                                  Buka Timesheet
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                            {(line.sourceType === 'MOB_DEMOB_DO' ||
                              line.sourceType === 'FIXED_CONTRACT') &&
                              line.sourceId &&
                              onOpenDeliveryOrder && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenDeliveryOrder(line.sourceId as string)
                                  }
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:underline"
                                >
                                  Pop-up Detail DO
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                            {line.sourceType === 'FIXED_CONTRACT' &&
                              line.periodStart &&
                              line.periodEnd && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200/80 text-[10px] font-semibold text-sky-800">
                                  Periode: {formatDisplayDate(line.periodStart)}{' '}
                                  – {formatDisplayDate(line.periodEnd)}
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-slate-700">
                          {line.incomeAccountCode}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {line.quantity} {line.unitLabel}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatIdr(line.unitRate)}
                        </td>
                        <td className="px-3 py-2 text-right font-extrabold text-slate-900">
                          {formatIdr(line.lineSubtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <div className="w-full max-w-sm p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">DPP (Subtotal)</span>
                    <strong>{formatIdr(invoice.dppAmount)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      PPN ({invoice.ppnRate}%)
                    </span>
                    <strong>{formatIdr(invoice.ppnAmount)}</strong>
                  </div>
                  <div className="flex justify-between pt-2 border-t-2 border-slate-900 text-sm font-extrabold">
                    <span>Grand Total</span>
                    <span>{formatIdr(invoice.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 text-amber-800">
                    <span>Estimasi Potongan PPh 23 (2%)</span>
                    <strong>- {formatIdr(invoice.pph23Estimated)}</strong>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700">
                    <span>Estimasi Net Cash Received</span>
                    <strong>
                      {formatIdr(invoice.grandTotal - invoice.pph23Estimated)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'revenue_schedule' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 text-xs text-sky-900">
                <strong>PSAK 72 Cross-Period Cut-Off:</strong> Pendapatan lintas
                bulan dipecah otomatis ke bulan terjadinya jasa. Saat{' '}
                <strong>Approve Invoice</strong>, porsi bulan sebelumnya
                otomatis diposting lewat akun{' '}
                <strong className="font-mono">1106 Unbilled Revenue</strong>{' '}
                (atau bergeser ke periode OPEN terdekat jika bulan lalu sudah
                CLOSED).
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Accounting Month
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Cut-Off Date
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        CoA
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Split Basis
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600 text-center">
                        Days
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600 text-right">
                        Recognized Amount
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600 text-center">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoice.revenueSchedules.map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-2.5 font-extrabold text-slate-900">
                          {s.periodLabel}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {formatDisplayDate(s.recognitionDate)}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-800">
                          {s.incomeAccountCode}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {s.basisMethod.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono">
                          {s.daysInMonth} / {s.totalPeriodDays}
                        </td>
                        <td className="px-3 py-2.5 text-right font-extrabold text-slate-900">
                          {formatIdr(s.amount)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              s.status === 'RECOGNIZED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'journals' && (
            <div className="space-y-4">
              {linkedJournals.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  Belum ada Jurnal GL yang diposting. Klik{' '}
                  <strong>Approve Invoice & Post Auto-Journal</strong> untuk
                  membentuk jurnal double-entry otomatis.
                </div>
              ) : (
                linkedJournals.map((j) => (
                  <div
                    key={j.id}
                    className="border border-slate-200 rounded-xl overflow-hidden text-xs"
                  >
                    <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold">
                        {j.journalNo} · {j.entryDate} ({j.periodLabel})
                      </span>
                      <span className="text-[11px] text-slate-300">
                        {j.description}
                      </span>
                    </div>
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 font-bold text-slate-600">
                            Account (CoA)
                          </th>
                          <th className="px-3 py-2 font-bold text-slate-600">
                            Unit Tag
                          </th>
                          <th className="px-3 py-2 font-bold text-slate-600">
                            Description
                          </th>
                          <th className="px-3 py-2 font-bold text-slate-600 text-right">
                            Debit
                          </th>
                          <th className="px-3 py-2 font-bold text-slate-600 text-right">
                            Credit
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {j.lines.map((jl) => (
                          <tr key={jl.id}>
                            <td className="px-3 py-2 font-semibold text-slate-900">
                              <span className="font-mono font-extrabold">
                                {jl.coaCode}
                              </span>{' '}
                              — {jl.coaName}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-500">
                              {jl.equipmentCode ?? '-'}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {jl.description}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold">
                              {jl.debit > 0 ? formatIdr(jl.debit) : '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold">
                              {jl.credit > 0 ? formatIdr(jl.credit) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t border-slate-200 font-mono font-extrabold">
                        <tr>
                          <td colSpan={3} className="px-3 py-2 text-right">
                            BALANCED TOTAL
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-700">
                            {formatIdr(j.totalDebit)}
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-700">
                            {formatIdr(j.totalCredit)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

        <aside
          className={
            invHasWorkflow
              ? 'lg:col-span-4 lg:sticky lg:top-4 self-start'
              : 'hidden'
          }
        >
          <ApprovalWorkflowPanel
            module="INVOICE"
            documentId={invoice.id}
            documentStatus={invoice.status}
            initialState={invoice.approvalState}
            initialMatrixActive={initialMatrixActive}
            variant="vertical"
            canSubmit={invoice.status === 'DRAFT'}
            submitLabel="Submit Invoice Approval"
            onStateLoaded={(s) => {
              setInvMatrixActive(s.matrixActive);
              setInvHasWorkflow(s.matrixActive || Boolean(s.activeRequest));
            }}
            onWorkflowChanged={onApprovalChanged}
          />
        </aside>
      </div>
    </section>
  );
}
