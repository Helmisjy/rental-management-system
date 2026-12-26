'use client';

import {
  calculateDailyTimesheetLine,
  calculateTimesheetSummary,
  formatDecimalHoursToHm,
  type ExtendTimesheetPayload,
  type TimesheetHeaderDto,
  type UpdateTimesheetPayload,
} from '@apexfleet/shared-types';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  Lock,
  Printer,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ApprovalWorkflowPanel } from '@/components/approvals/ApprovalWorkflowPanel';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { TimesheetPrintPreviewModal } from './TimesheetPrintPreviewModal';

interface TimesheetSheetViewProps {
  timesheet: TimesheetHeaderDto;
  submitting: boolean;
  onBack: () => void;
  onUpdate: (id: string, payload: UpdateTimesheetPayload) => Promise<void>;
  onExtendDate: (id: string, payload: ExtendTimesheetPayload) => Promise<void>;
  onSubmitApproval: (ts: TimesheetHeaderDto) => Promise<void>;
  onApprove: (ts: TimesheetHeaderDto) => Promise<void>;
  onOpenSalesOrder?: (salesOrderId: string) => void;
  onOpenDeliveryOrder?: (deliveryOrderId: string) => void;
  initialMatrixActive?: boolean;
  onApprovalChanged?: () => Promise<void> | void;
}

interface EditableDailyRow {
  workDate: string;
  dayName: string;
  isSunday: boolean;
  dailySlipRef: string;
  morningHours: number;
  afternoonHours: number;
  eveningHours: number;
  overtimeHours: number;
}

export function TimesheetSheetView({
  timesheet,
  submitting,
  onBack,
  onUpdate,
  onExtendDate,
  onSubmitApproval,
  onApprove,
  onOpenSalesOrder,
  onOpenDeliveryOrder,
  initialMatrixActive = false,
  onApprovalChanged,
}: TimesheetSheetViewProps) {
  const { can, isOwnOnly, user } = useAuth();
  const canApproveTs = can('timesheets', 'APPROVE');
  const [tsMatrixActive, setTsMatrixActive] = useState(initialMatrixActive);
  const [tsHasWorkflow, setTsHasWorkflow] = useState(initialMatrixActive);
  const isNotOwnerInOwnMode = Boolean(
    isOwnOnly('timesheets') && timesheet.salesPicId !== user?.id,
  );
  const isReadOnly = isNotOwnerInOwnMode || timesheet.status !== 'DRAFT';

  const [operatorName, setOperatorName] = useState(timesheet.operatorName);
  const [employeeTitle, setEmployeeTitle] = useState(timesheet.employeeTitle);
  const [timesheetRef, setTimesheetRef] = useState(timesheet.timesheetRef);
  const [mobDemobChecked, setMobDemobChecked] = useState(
    timesheet.mobDemobChecked,
  );
  const [poSubmitted, setPoSubmitted] = useState(timesheet.poSubmitted);
  const [notes, setNotes] = useState(timesheet.notes);
  const [activeTab, setActiveTab] = useState<'lines' | 'additional'>('lines');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const [extendOpen, setExtendOpen] = useState(false);
  const [newEndDate, setNewEndDate] = useState(timesheet.endDate);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rows, setRows] = useState<EditableDailyRow[]>(() =>
    timesheet.lines.map((l) => ({
      workDate: l.workDate,
      dayName: l.dayName,
      isSunday: l.isSunday,
      dailySlipRef: l.dailySlipRef,
      morningHours: l.morningHours,
      afternoonHours: l.afternoonHours,
      eveningHours: l.eveningHours,
      overtimeHours: l.overtimeHours,
    })),
  );

  const rates = useMemo(
    () => ({
      equipmentRate: timesheet.equipmentRate,
      equipmentOtRate: timesheet.equipmentOtRate,
      operatorRate: timesheet.operatorRate,
      operatorOtRate: timesheet.operatorOtRate,
    }),
    [timesheet],
  );

  // Live deterministic calculation mirroring backend 1-to-1
  const computedRows = useMemo(
    () =>
      rows.map((row) => {
        const calc = calculateDailyTimesheetLine({
          isSunday: row.isSunday,
          morningHours: row.morningHours,
          afternoonHours: row.afternoonHours,
          eveningHours: row.eveningHours,
          overtimeHours: row.overtimeHours,
          minWorkingHours: timesheet.minWorkingHours,
          rates,
          rentalScheme: timesheet.rentalScheme,
        });
        return { ...row, ...calc };
      }),
    [rows, timesheet.minWorkingHours, timesheet.rentalScheme, rates],
  );

  const summary = useMemo(
    () =>
      calculateTimesheetSummary({
        lines: computedRows,
        chargeRule: timesheet.chargeRule,
        rateMultiplier: timesheet.rateMultiplier,
        rates,
        rentalScheme: timesheet.rentalScheme,
      }),
    [
      computedRows,
      timesheet.chargeRule,
      timesheet.rateMultiplier,
      timesheet.rentalScheme,
      rates,
    ],
  );

  function updateRow(index: number, patch: Partial<EditableDailyRow>) {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  function handleAutoFillWeekdays() {
    if (isReadOnly) return;
    setRows((prev) =>
      prev.map((row) =>
        row.isSunday
          ? row
          : {
              ...row,
              morningHours: timesheet.workHoursMorning,
              afternoonHours: timesheet.workHoursAfternoon,
              eveningHours: timesheet.workHoursEvening,
            },
      ),
    );
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isReadOnly) return;
    setErrorMsg(null);
    try {
      await onUpdate(timesheet.id, {
        operatorName: operatorName.trim(),
        employeeTitle: employeeTitle.trim(),
        timesheetRef: timesheetRef.trim(),
        mobDemobChecked,
        poSubmitted,
        notes: notes.trim(),
        lines: rows.map((r) => ({
          workDate: r.workDate,
          dailySlipRef: r.dailySlipRef,
          morningHours: Number(r.morningHours) || 0,
          afternoonHours: Number(r.afternoonHours) || 0,
          eveningHours: Number(r.eveningHours) || 0,
          overtimeHours: Number(r.overtimeHours) || 0,
        })),
      });
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan Timesheet.',
      );
    }
  }

  async function handleConfirmExtend() {
    setErrorMsg(null);
    try {
      await onExtendDate(timesheet.id, {
        newEndDate,
        autoFillWeekdays: false,
      });
      setExtendOpen(false);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Gagal memperpanjang tanggal Timesheet.',
      );
    }
  }

  return (
    <section className="space-y-3 animate-fade-in-up">
      {/* Top Action Bar & Status Ribbon */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Timesheets
          </button>

          {timesheet.status === 'DRAFT' && (
            <>
              <button
                type="submit"
                form="timesheet-sheet-form"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {submitting ? 'Saving...' : 'Update / Save'}
              </button>
              {!tsMatrixActive && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onSubmitApproval(timesheet)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  Submit Approval
                </button>
              )}
            </>
          )}

          {timesheet.status === 'SUBMITTED' && canApproveTs && !tsMatrixActive && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onApprove(timesheet)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approve Timesheet (Lock for Billing)
            </button>
          )}

          {timesheet.status === 'APPROVED' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              Approved · Read-Only (Ready for Invoice)
            </span>
          )}

          <button
            type="button"
            onClick={() => setPrintPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Preview
          </button>
        </div>

        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm text-[11px] font-bold self-start md:self-auto">
          {(['DRAFT', 'SUBMITTED', 'APPROVED'] as const).map((step) => (
            <span
              key={step}
              className={`px-2.5 py-0.5 rounded-lg ${
                timesheet.status === step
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
        <form
          id="timesheet-sheet-form"
          onSubmit={(e) => void handleSave(e)}
          className={`${
            tsHasWorkflow ? 'lg:col-span-8' : 'lg:col-span-12'
          } min-w-0 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden`}
        >
        {errorMsg && (
          <div className="mx-5 mt-4 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Header Title */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Timesheet Summary · {timesheet.rentalScheme} RENTAL ·{' '}
              {timesheet.chargeRule === 'MIN_CHARGE_GUARANTEE'
                ? `Min-Charge ${timesheet.rateMultiplier}h`
                : 'Actual Hours'}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 mt-0.5">
              {timesheet.tsNo}
            </h1>
          </div>

          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Amount Total (Live)
            </p>
            <p className="text-lg sm:text-xl font-extrabold text-slate-900">
              {formatIdr(summary.amountTotal)}
            </p>
          </div>
        </div>

        {/* 2-Column Header Metadata (Compact Odoo Density + Aligned Colons) */}
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2 border-b border-slate-200 text-xs">
          {/* Left Column */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-4 font-bold text-slate-600 flex items-center justify-between">
                <span>Equipment</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 font-bold text-slate-900">
                {timesheet.equipmentCode} / {timesheet.equipmentModel}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-4 font-bold text-slate-600 flex items-center justify-between">
                <span>Start Date</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-8 font-semibold text-slate-900">
                {formatDisplayDate(timesheet.startDate)}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-4 font-bold text-slate-600 flex items-center justify-between">
                <span>End Date</span>
                <span className="text-slate-400">:</span>
              </span>
              <div className="col-span-8 flex items-center gap-3 flex-wrap">
                <span className="font-semibold text-slate-900">
                  {formatDisplayDate(timesheet.endDate)}
                </span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => setExtendOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Extend Date
                  </button>
                )}
              </div>
            </div>

            {extendOpen && !isReadOnly && (
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center gap-2">
                <input
                  type="date"
                  value={newEndDate}
                  min={timesheet.endDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-sky-200 bg-white text-xs"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmExtend()}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Apply Extend
                </button>
              </div>
            )}

            <div className="grid grid-cols-12 gap-2 items-center pt-1">
              <label className="col-span-4 font-bold text-slate-600 flex items-center justify-between">
                <span>Operator</span>
                <span className="text-slate-400">:</span>
              </label>
              <input
                disabled={isReadOnly}
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Nama Operator"
                className="col-span-8 px-2.5 py-1 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
              />
            </div>

            <div className="grid grid-cols-12 gap-2 items-center">
              <label className="col-span-4 font-bold text-slate-600 flex items-center justify-between">
                <span>Employee Title</span>
                <span className="text-slate-400">:</span>
              </label>
              <input
                disabled={isReadOnly}
                value={employeeTitle}
                onChange={(e) => setEmployeeTitle(e.target.value)}
                className="col-span-8 px-2.5 py-1 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
              />
            </div>

            <div className="grid grid-cols-12 gap-2 items-center pt-0.5">
              <label className="col-span-4 font-bold text-slate-600 flex items-center justify-between">
                <span>Mob/Demob</span>
                <span className="text-slate-400">:</span>
              </label>
              <label className="col-span-8 inline-flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={mobDemobChecked}
                  onChange={(e) => setMobDemobChecked(e.target.checked)}
                />
                Mob/Demob Charged on DO
              </label>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Sales PIC</span>
                <span className="text-slate-400">:</span>
              </span>
              <span
                className="col-span-7 font-bold text-slate-900"
                title={timesheet.salesPicEmail || timesheet.salesPicName}
              >
                {timesheet.salesPicName || 'Unassigned'}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Client / User</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-7 font-bold text-slate-900">
                {timesheet.customerName}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Order Reference</span>
                <span className="text-slate-400">:</span>
              </span>
              <div className="col-span-7">
                {onOpenSalesOrder ? (
                  <button
                    type="button"
                    onClick={() => onOpenSalesOrder(timesheet.salesOrderId)}
                    title="Buka halaman Sales Order ini"
                    className="inline-flex items-center gap-1 text-sm font-mono font-extrabold text-sky-700 hover:text-sky-900 hover:underline tracking-tight"
                  >
                    {timesheet.salesOrderNo}
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                ) : (
                  <span className="text-sm font-mono font-extrabold text-sky-700">
                    {timesheet.salesOrderNo}
                  </span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Project Name</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-7 font-semibold text-slate-800">
                {timesheet.projectName}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Project Location</span>
                <span className="text-slate-400">:</span>
              </span>
              <span className="col-span-7 text-slate-700">
                {timesheet.projectLocation}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Delivery Reference</span>
                <span className="text-slate-400">:</span>
              </span>
              <div className="col-span-7">
                {onOpenDeliveryOrder ? (
                  <button
                    type="button"
                    onClick={() => onOpenDeliveryOrder(timesheet.deliveryOrderId)}
                    title="Lihat pop-up detail Delivery Order ini"
                    className="inline-flex items-center gap-1 text-sm font-mono font-extrabold text-sky-700 hover:text-sky-900 hover:underline tracking-tight"
                  >
                    {timesheet.deliveryOrderNo}
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                ) : (
                  <span className="text-sm font-mono font-extrabold text-sky-700">
                    {timesheet.deliveryOrderNo}
                  </span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <label className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                <span>Timesheet Reference</span>
                <span className="text-slate-400">:</span>
              </label>
              <input
                disabled={isReadOnly}
                value={timesheetRef}
                onChange={(e) => setTimesheetRef(e.target.value)}
                placeholder="No. BAP / Slip Customer"
                className="col-span-7 px-2.5 py-1 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
              />
            </div>

            {/* 4 Split Hourly Rates (Read-Only from SO) */}
            <div className="pt-1.5 mt-1.5 border-t border-slate-100 space-y-1">
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                  <span>Equipment Rate</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-bold text-slate-900 text-right">
                  {formatIdr(timesheet.equipmentRate)} / hr
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                  <span>Equipment OT Rate</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-bold text-slate-900 text-right">
                  {formatIdr(timesheet.equipmentOtRate)} / hr
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                  <span>Operator Rate</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-bold text-slate-900 text-right">
                  {formatIdr(timesheet.operatorRate)} / hr
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex items-center justify-between">
                  <span>Operator OT Rate</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-bold text-slate-900 text-right">
                  {formatIdr(timesheet.operatorOtRate)} / hr
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Notebook Tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('lines')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 ${
                activeTab === 'lines'
                  ? 'border-slate-900 text-slate-900 bg-white'
                  : 'border-transparent text-slate-500'
              }`}
            >
              Timesheet Lines ({rows.length} Hari)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('additional')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 ${
                activeTab === 'additional'
                  ? 'border-slate-900 text-slate-900 bg-white'
                  : 'border-transparent text-slate-500'
              }`}
            >
              Additional Information
            </button>
          </div>

          {!isReadOnly && activeTab === 'lines' && (
            <button
              type="button"
              onClick={handleAutoFillWeekdays}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto-Fill Mon–Sat ({timesheet.workHoursMorning}+
              {timesheet.workHoursAfternoon}h)
            </button>
          )}
        </div>

        <div className="p-4 sm:p-5">
          {activeTab === 'lines' ? (
            <div className="space-y-3.5">
              {/* Compact Tracking Strip (Collected hidden per user preference) */}
              <div className="flex flex-wrap items-center gap-6 text-xs bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-600">
                    Inputted Days:
                  </span>
                  <strong className="text-slate-900">
                    {summary.inputtedDailyCount} / {rows.length} Hari
                  </strong>
                </div>
                <label className="inline-flex items-center gap-2 font-bold text-slate-600">
                  <input
                    type="checkbox"
                    disabled={isReadOnly}
                    checked={poSubmitted}
                    onChange={(e) => setPoSubmitted(e.target.checked)}
                  />
                  PO Submitted
                </label>
              </div>

              {/* Daily Grid (Compact: Timesheet Slip column hidden) */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">
                        Date
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">
                        Day
                      </th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">
                        Morning
                      </th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">
                        Afternoon
                      </th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">
                        Evening
                      </th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">
                        Overtime
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">
                        Total Normal
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">
                        Total OT
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">
                        Total Hours
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {computedRows.map((row, idx) => (
                      <tr
                        key={row.workDate}
                        className={
                          row.isSunday
                            ? 'bg-rose-50/50 text-rose-700'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="px-2.5 py-1.5 font-mono whitespace-nowrap font-semibold">
                          {formatDisplayDate(row.workDate)}
                        </td>
                        <td className="px-2.5 py-1.5 font-bold whitespace-nowrap">
                          {row.dayName}
                        </td>
                        <td className="px-1.5 py-1.5 w-20">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            disabled={isReadOnly || row.isSunday}
                            value={row.isSunday ? 0 : row.morningHours}
                            onChange={(e) =>
                              updateRow(idx, {
                                morningHours: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              })
                            }
                            className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100/60 text-center font-mono"
                          />
                        </td>
                        <td className="px-1.5 py-1.5 w-20">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            disabled={isReadOnly || row.isSunday}
                            value={row.isSunday ? 0 : row.afternoonHours}
                            onChange={(e) =>
                              updateRow(idx, {
                                afternoonHours: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              })
                            }
                            className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100/60 text-center font-mono"
                          />
                        </td>
                        <td className="px-1.5 py-1.5 w-20">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            disabled={isReadOnly || row.isSunday}
                            value={row.isSunday ? 0 : row.eveningHours}
                            onChange={(e) =>
                              updateRow(idx, {
                                eveningHours: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              })
                            }
                            className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100/60 text-center font-mono"
                          />
                        </td>
                        <td className="px-1.5 py-1.5 w-20">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={24}
                            disabled={isReadOnly}
                            value={row.overtimeHours}
                            onChange={(e) =>
                              updateRow(idx, {
                                overtimeHours: Math.max(
                                  0,
                                  Number(e.target.value) || 0,
                                ),
                              })
                            }
                            className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100/60 text-center font-mono font-bold"
                          />
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-semibold">
                          {formatDecimalHoursToHm(row.totalNormalHours)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-semibold">
                          {formatDecimalHoursToHm(row.totalOvertimeHours)}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-extrabold">
                          {formatDecimalHoursToHm(row.totalHours)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100/80 border-t-2 border-slate-200 font-mono font-extrabold text-slate-900">
                    <tr>
                      <td colSpan={2} className="px-2.5 py-2.5 text-right">
                        TOTAL
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {formatDecimalHoursToHm(summary.totalMorning)}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {formatDecimalHoursToHm(summary.totalAfternoon)}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {formatDecimalHoursToHm(summary.totalEvening)}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {formatDecimalHoursToHm(summary.totalOvertimeHours)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        {formatDecimalHoursToHm(summary.totalNormalHours)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        {formatDecimalHoursToHm(summary.totalOvertimeHours)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        {formatDecimalHoursToHm(summary.totalHours)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Bottom Summary Block: Operational Notes (Left) + Exact TS00008 Totals (Right) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs self-start">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Catatan Operasional / Berita Acara
                  </label>
                  <textarea
                    rows={6}
                    disabled={isReadOnly}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Tambahkan catatan operasional lapangan, kendala cuaca/site, atau keterangan BAP..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100/70 text-xs leading-relaxed"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Morning</span>
                    <strong className="font-mono">
                      {summary.totalMorning.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Afternoon</span>
                    <strong className="font-mono">
                      {summary.totalAfternoon.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Evening</span>
                    <strong className="font-mono">
                      {summary.totalEvening.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Normal</span>
                    <strong className="font-mono">
                      {summary.totalNormalHours.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Overtime</span>
                    <strong className="font-mono">
                      {summary.totalOvertimeHours.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between pb-2 border-b border-slate-200">
                    <span className="font-bold text-slate-700">
                      Total Hours
                    </span>
                    <strong className="font-mono">
                      {summary.totalHours.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-slate-600">
                      Amount Normal ({summary.billableNormalHours.toFixed(2)}h)
                    </span>
                    <strong className="text-slate-900">
                      {formatIdr(summary.amountNormal)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Amount Overtime ({summary.totalOvertimeHours.toFixed(2)}h)
                    </span>
                    <strong className="text-slate-900">
                      {formatIdr(summary.amountOvertime)}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-2 border-t-2 border-slate-900 text-sm font-extrabold text-slate-900">
                    <span>Amount Total</span>
                    <span>{formatIdr(summary.amountTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              {/* Swapped Here: Accounting Revenue Split (Ready for Billing & CoA) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 self-start">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Accounting Revenue Split (Ready for Billing & CoA)
                </p>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    CoA 4101 · Equipment Revenue (Normal + OT)
                  </span>
                  <strong className="text-slate-900">
                    {formatIdr(summary.equipmentRevenueAmount)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    CoA 4104 · Operator Revenue (Normal + OT)
                  </span>
                  <strong className="text-slate-900">
                    {formatIdr(summary.operatorRevenueAmount)}
                  </strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-extrabold text-slate-900">
                  <span>Total Revenue Recognized</span>
                  <span>{formatIdr(summary.amountTotal)}</span>
                </div>
                {timesheet.chargeRule === 'MIN_CHARGE_GUARANTEE' &&
                  summary.billableNormalHours > summary.totalNormalHours && (
                    <div className="pt-2 border-t border-slate-200 text-[11px] font-semibold text-amber-800">
                      Min-Charge Guarantee aktif: Normal ditagih{' '}
                      <strong>{summary.billableNormalHours} jam</strong> (aktual{' '}
                      {summary.totalNormalHours} jam, top-up +
                      {(
                        summary.billableNormalHours - summary.totalNormalHours
                      ).toFixed(2)}{' '}
                      jam).
                    </div>
                  )}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 self-start">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Audit & Approval Metadata
                </p>
                <div className="flex justify-between">
                  <span className="text-slate-500">Created By</span>
                  <strong>{timesheet.createdBy}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Approved By</span>
                  <strong>{timesheet.approvedBy ?? '-'}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Approved At</span>
                  <strong>
                    {timesheet.approvedAt
                      ? timesheet.approvedAt.slice(0, 10)
                      : '-'}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>

        <aside
          className={
            tsHasWorkflow
              ? 'lg:col-span-4 lg:sticky lg:top-4 self-start'
              : 'hidden'
          }
        >
          <ApprovalWorkflowPanel
            module="TIMESHEET"
            documentId={timesheet.id}
            documentStatus={timesheet.status}
            initialState={timesheet.approvalState}
            initialMatrixActive={initialMatrixActive}
            variant="vertical"
            canSubmit={
              timesheet.status === 'DRAFT' || timesheet.status === 'SUBMITTED'
            }
            submitLabel="Submit Timesheet Approval"
            onStateLoaded={(s) => {
              setTsMatrixActive(s.matrixActive);
              setTsHasWorkflow(s.matrixActive || Boolean(s.activeRequest));
            }}
            onWorkflowChanged={onApprovalChanged}
          />
        </aside>
      </div>

      <TimesheetPrintPreviewModal
        open={printPreviewOpen}
        timesheet={timesheet}
        rows={computedRows}
        summary={summary}
        operatorName={operatorName}
        employeeTitle={employeeTitle}
        timesheetRef={timesheetRef}
        notes={notes}
        onClose={() => setPrintPreviewOpen(false)}
      />
    </section>
  );
}
