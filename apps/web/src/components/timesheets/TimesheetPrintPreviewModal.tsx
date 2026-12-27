'use client';

import {
  formatDecimalHoursToHm,
  type ComputedTimesheetSummary,
  type TimesheetHeaderDto,
} from '@apexfleet/shared-types';
import { Boxes, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCompanySettings } from '@/lib/company/company-settings-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

export interface PrintableTimesheetRow {
  workDate: string;
  dayName: string;
  isSunday: boolean;
  morningHours: number;
  afternoonHours: number;
  eveningHours: number;
  overtimeHours: number;
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalHours: number;
}

interface TimesheetPrintPreviewModalProps {
  open: boolean;
  timesheet: TimesheetHeaderDto;
  rows: PrintableTimesheetRow[];
  summary: ComputedTimesheetSummary;
  operatorName: string;
  employeeTitle: string;
  timesheetRef: string;
  notes: string;
  onClose: () => void;
}

export function TimesheetPrintPreviewModal({
  open,
  timesheet,
  rows,
  summary,
  operatorName,
  employeeTitle,
  timesheetRef,
  notes,
  onClose,
}: TimesheetPrintPreviewModalProps) {
  const { companyProfile } = useCompanySettings();
  const [showPricing, setShowPricing] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.classList.add('printing-document');
    return () => {
      document.body.classList.remove('printing-document');
    };
  }, [open]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      id="document-print-portal"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4 print:static print:bg-white print:p-0"
    >
      <div className="bg-slate-100 border border-slate-200 rounded-2xl shadow-2xl w-full max-w-[900px] max-h-[94vh] flex flex-col overflow-hidden print:bg-white print:max-w-none print:max-h-none print:border-0 print:shadow-none print:rounded-none">
        {/* Non-Print Toolbar */}
        <div className="px-6 py-3.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Print Preview A4 — {timesheet.tsNo}
              </h2>
              <p className="text-[11px] text-slate-500">
                Tampilan kertas A4 di bawah ini 100% identik dengan hasil cetak
                (Print / Save as PDF)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showPricing}
                onChange={(e) => setShowPricing(e.target.checked)}
                className="rounded border-slate-300"
              />
              Tampilkan Harga (IDR)
            </label>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4 / Save PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet Wrapper */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center print:block print:overflow-visible print:p-0">
          <div className="w-full max-w-[190mm] bg-white text-slate-900 border border-slate-200 shadow-sm rounded-xl p-6 space-y-4 print:max-w-none print:w-full print:border-0 print:shadow-none print:rounded-none print:p-0">
          {/* Company Letterhead */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div className="flex items-start gap-3">
              {companyProfile.logoUrl ? (
                <div className="w-11 h-11 rounded-xl border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={companyProfile.logoUrl}
                    alt={companyProfile.legalName}
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Boxes className="w-5 h-5" />
                </div>
              )}
              <div className="space-y-0.5">
                <p className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 leading-tight">
                  {companyProfile.legalName}
                </p>
                <p className="text-[11px] font-semibold text-slate-600">
                  {companyProfile.tagline}
                </p>
                <p className="text-[10px] text-slate-500">
                  {[companyProfile.addressLine1, companyProfile.addressLine2]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p className="text-[10px] text-slate-500 font-mono">
                  {[
                    companyProfile.npwp ? `NPWP: ${companyProfile.npwp}` : '',
                    companyProfile.phone ? `Tel: ${companyProfile.phone}` : '',
                    companyProfile.email,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                TIMESHEET SUMMARY
              </p>
              <p className="text-xl font-extrabold font-mono text-slate-900">
                {timesheet.tsNo}
              </p>
              <p className="text-[10px] font-semibold text-slate-500 uppercase">
                Status: {timesheet.status} · {timesheet.rentalScheme} RENTAL
              </p>
            </div>
          </div>

          {/* 2-Column Document Metadata */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-[11px] border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Equipment</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-bold text-slate-900">
                  {timesheet.equipmentCode} / {timesheet.equipmentModel}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Period</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {formatDisplayDate(timesheet.startDate)} s.d{' '}
                  {formatDisplayDate(timesheet.endDate)}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Operator</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {operatorName || '-'} ({employeeTitle || 'Operator'})
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Timesheet Ref</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {timesheetRef || '-'}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Client / User</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-bold text-slate-900">
                  {timesheet.customerName}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Order / DO Ref</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-mono font-bold text-slate-900">
                  {timesheet.salesOrderNo} / {timesheet.deliveryOrderNo}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Project</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {timesheet.projectName}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                  <span>Location</span>
                  <span>:</span>
                </span>
                <span className="col-span-7 text-slate-800">
                  {timesheet.projectLocation}
                </span>
              </div>
            </div>
          </div>

          {/* Optional Rate Strip when Pricing Toggle is ON */}
          {showPricing && (
            <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[10px]">
              <div>
                <p className="text-slate-500 font-semibold">Equipment Rate</p>
                <p className="font-extrabold text-slate-900">
                  {formatIdr(timesheet.equipmentRate)} / hr
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Equipment OT</p>
                <p className="font-extrabold text-slate-900">
                  {formatIdr(timesheet.equipmentOtRate)} / hr
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Operator Rate</p>
                <p className="font-extrabold text-slate-900">
                  {formatIdr(timesheet.operatorRate)} / hr
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Operator OT</p>
                <p className="font-extrabold text-slate-900">
                  {formatIdr(timesheet.operatorOtRate)} / hr
                </p>
              </div>
            </div>
          )}

          {/* Daily Timesheet Table */}
          <table className="w-full text-left border-collapse text-[10px] border border-slate-300">
            <thead className="bg-slate-100 border-b border-slate-300">
              <tr>
                <th className="px-2 py-1.5 font-bold border-r border-slate-200">
                  Date
                </th>
                <th className="px-2 py-1.5 font-bold border-r border-slate-200">
                  Day
                </th>
                <th className="px-2 py-1.5 font-bold text-center border-r border-slate-200">
                  Morning
                </th>
                <th className="px-2 py-1.5 font-bold text-center border-r border-slate-200">
                  Afternoon
                </th>
                <th className="px-2 py-1.5 font-bold text-center border-r border-slate-200">
                  Evening
                </th>
                <th className="px-2 py-1.5 font-bold text-center border-r border-slate-200">
                  Overtime
                </th>
                <th className="px-2 py-1.5 font-bold text-right border-r border-slate-200">
                  Total Normal
                </th>
                <th className="px-2 py-1.5 font-bold text-right border-r border-slate-200">
                  Total OT
                </th>
                <th className="px-2 py-1.5 font-bold text-right">
                  Total Hours
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr
                  key={row.workDate}
                  className={
                    row.isSunday ? 'bg-rose-50/70 text-rose-700 font-semibold' : ''
                  }
                >
                  <td className="px-2 py-1 font-mono border-r border-slate-200 whitespace-nowrap">
                    {formatDisplayDate(row.workDate)}
                  </td>
                  <td className="px-2 py-1 border-r border-slate-200">
                    {row.dayName}
                  </td>
                  <td className="px-2 py-1 text-center font-mono border-r border-slate-200">
                    {formatDecimalHoursToHm(row.isSunday ? 0 : row.morningHours)}
                  </td>
                  <td className="px-2 py-1 text-center font-mono border-r border-slate-200">
                    {formatDecimalHoursToHm(
                      row.isSunday ? 0 : row.afternoonHours,
                    )}
                  </td>
                  <td className="px-2 py-1 text-center font-mono border-r border-slate-200">
                    {formatDecimalHoursToHm(row.isSunday ? 0 : row.eveningHours)}
                  </td>
                  <td className="px-2 py-1 text-center font-mono border-r border-slate-200">
                    {formatDecimalHoursToHm(row.overtimeHours)}
                  </td>
                  <td className="px-2 py-1 text-right font-mono border-r border-slate-200">
                    {formatDecimalHoursToHm(row.totalNormalHours)}
                  </td>
                  <td className="px-2 py-1 text-right font-mono border-r border-slate-200">
                    {formatDecimalHoursToHm(row.totalOvertimeHours)}
                  </td>
                  <td className="px-2 py-1 text-right font-mono font-bold">
                    {formatDecimalHoursToHm(row.totalHours)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-400 font-mono font-extrabold">
              <tr>
                <td
                  colSpan={2}
                  className="px-2 py-1.5 text-right border-r border-slate-200"
                >
                  TOTAL
                </td>
                <td className="px-2 py-1.5 text-center border-r border-slate-200">
                  {formatDecimalHoursToHm(summary.totalMorning)}
                </td>
                <td className="px-2 py-1.5 text-center border-r border-slate-200">
                  {formatDecimalHoursToHm(summary.totalAfternoon)}
                </td>
                <td className="px-2 py-1.5 text-center border-r border-slate-200">
                  {formatDecimalHoursToHm(summary.totalEvening)}
                </td>
                <td className="px-2 py-1.5 text-center border-r border-slate-200">
                  {formatDecimalHoursToHm(summary.totalOvertimeHours)}
                </td>
                <td className="px-2 py-1.5 text-right border-r border-slate-200">
                  {formatDecimalHoursToHm(summary.totalNormalHours)}
                </td>
                <td className="px-2 py-1.5 text-right border-r border-slate-200">
                  {formatDecimalHoursToHm(summary.totalOvertimeHours)}
                </td>
                <td className="px-2 py-1.5 text-right">
                  {formatDecimalHoursToHm(summary.totalHours)}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Notes + Summary Totals (Protected from mid-block page break) */}
          <div className="grid grid-cols-2 gap-6 text-[11px] pt-1 print-avoid-break">
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
              <p className="font-bold text-slate-700 uppercase text-[10px]">
                Catatan Operasional / Berita Acara
              </p>
              <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                {notes.trim() || 'Tidak ada catatan khusus.'}
              </p>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Normal Hours</span>
                <strong className="font-mono">
                  {summary.totalNormalHours.toFixed(2)} hrs
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Overtime Hours</span>
                <strong className="font-mono">
                  {summary.totalOvertimeHours.toFixed(2)} hrs
                </strong>
              </div>
              <div className="flex justify-between pb-1 border-b border-slate-200">
                <span className="font-bold text-slate-700">Total Hours</span>
                <strong className="font-mono">
                  {summary.totalHours.toFixed(2)} hrs
                </strong>
              </div>

              {showPricing && (
                <>
                  <div className="flex justify-between pt-1">
                    <span className="text-slate-600">
                      Amount Normal ({summary.billableNormalHours.toFixed(2)}h)
                    </span>
                    <strong>{formatIdr(summary.amountNormal)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Amount Overtime ({summary.totalOvertimeHours.toFixed(2)}h)
                    </span>
                    <strong>{formatIdr(summary.amountOvertime)}</strong>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t-2 border-slate-900 text-xs font-extrabold">
                    <span>Amount Total (Excl. PPN)</span>
                    <span>{formatIdr(summary.amountTotal)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3-Party Approval Signature Block */}
          <div className="grid grid-cols-3 gap-6 pt-5 text-center text-[11px] print-avoid-break">
            <div className="space-y-12">
              <p className="font-bold text-slate-700">
                Prepared By (Operator / Admin)
              </p>
              <div className="border-t border-slate-400 pt-1">
                <p className="font-bold text-slate-900">
                  {operatorName || timesheet.createdBy}
                </p>
                <p className="text-[10px] text-slate-500">
                  {companyProfile.legalName}
                </p>
              </div>
            </div>

            <div className="space-y-12">
              <p className="font-bold text-slate-700">
                Checked & Verified By (Site)
              </p>
              <div className="border-t border-slate-400 pt-1">
                <p className="font-bold text-slate-900">
                  Site Supervisor / PIC
                </p>
                <p className="text-[10px] text-slate-500">
                  {timesheet.customerName}
                </p>
              </div>
            </div>

            <div className="space-y-12">
              <p className="font-bold text-slate-700">Approved By</p>
              <div className="border-t border-slate-400 pt-1">
                <p className="font-bold text-slate-900">
                  {timesheet.approvedBy || 'Operations Manager'}
                </p>
                <p className="text-[10px] text-slate-500">
                  {companyProfile.legalName}
                </p>
              </div>
            </div>
          </div>

          {/* Document Footer */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-slate-500">
            <span className="font-semibold text-slate-700">
              {companyProfile.legalName}
            </span>
            <span>
              {[
                companyProfile.phone,
                companyProfile.email,
                companyProfile.website,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
