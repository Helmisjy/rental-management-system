'use client';

import {
  calculateCombinedHourlyRates,
  calculateQuotationChargeSubtotal,
  calculateQuotationTotals,
  CHARGE_RULES,
  CHARGE_TYPES,
  deriveHourlyRateFromContract,
  type BillingUom,
  type ChargeRule,
  type ChargeType,
  type DeliveryOrderDto,
  type EquipmentAvailabilityOptionDto,
  type EquipmentCategoryDto,
  type InvoiceDto,
  type QuotationChargeInput,
  type QuotationEquipmentPeriodDto,
  type QuotationResponsibilityDto,
  type ReferenceRateDto,
  type ResponsibilityOwner,
  type SalesOrderDto,
  type TimesheetHeaderDto,
  type UomDto,
  type UpdateSalesOrderPayload,
} from '@apexfleet/shared-types';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CalendarSearch,
  Clock,
  FileText,
  Info,
  Lock,
  Plus,
  SlidersHorizontal,
  Trash2,
  Truck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApprovalWorkflowPanel } from '@/components/approvals/ApprovalWorkflowPanel';
import { UnitAvailabilityPickerModal } from '@/components/booking/UnitAvailabilityPickerModal';
import { ReferenceRateSlidePanel } from '@/components/quotations/ReferenceRateSlidePanel';
import {
  LinkedDocumentsModal,
  type LinkedDocumentKind,
} from '@/components/sales-orders/LinkedDocumentsModal';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

type SoNotebookTab =
  | 'equipment_period'
  | 'order_lines'
  | 'responsibility'
  | 'condition'
  | 'other_info';

interface SalesOrderSheetViewProps {
  salesOrder: SalesOrderDto;
  categories: EquipmentCategoryDto[];
  rates: ReferenceRateDto[];
  uoms: UomDto[];
  linkedDeliveryOrders: DeliveryOrderDto[];
  linkedTimesheets: TimesheetHeaderDto[];
  linkedInvoices: InvoiceDto[];
  submitting: boolean;
  onBack: () => void;
  onUpdate: (id: string, payload: UpdateSalesOrderPayload) => Promise<void>;
  onConfirm: (so: SalesOrderDto) => Promise<void>;
  onOpenDeliveryOrder: (item: DeliveryOrderDto) => void;
  onOpenTimesheet: (item: TimesheetHeaderDto) => void;
  onOpenInvoice: (item: InvoiceDto) => void;
  initialMatrixActive?: boolean;
  onApprovalChanged?: () => Promise<void> | void;
}

interface EditableItemRow {
  rowKey: string;
  categoryId: string;
  equipmentId: string;
  uom: BillingUom;
  quantity: number;
  duration: number;
  refHoursPerMonth: number;
  unitRate: number;
  overtimeRate: number;
  mobDemobFee: number;
}

export function SalesOrderSheetView({
  salesOrder,
  rates,
  uoms,
  linkedDeliveryOrders,
  linkedTimesheets,
  linkedInvoices,
  submitting,
  onBack,
  onUpdate,
  onConfirm,
  onOpenDeliveryOrder,
  onOpenTimesheet,
  onOpenInvoice,
  initialMatrixActive = false,
  onApprovalChanged,
}: SalesOrderSheetViewProps) {
  const [soMatrixActive, setSoMatrixActive] = useState(initialMatrixActive);
  const [soHasWorkflow, setSoHasWorkflow] = useState(initialMatrixActive);
  const isReadOnly = true; // Sales Order is strictly immutable (originates from Approved Quotation)
  const canConfirm = salesOrder.status === 'DRAFT';
  const isDryRental = salesOrder.rentalScheme === 'DRY';

  const [picName, setPicName] = useState(salesOrder.picName);
  const [customerPoNo, setCustomerPoNo] = useState(salesOrder.customerPoNo);
  const [projectName, setProjectName] = useState(salesOrder.projectName);
  const [siteLocation, setSiteLocation] = useState(salesOrder.siteLocation);
  const [pricelistLabel, setPricelistLabel] = useState(
    salesOrder.pricelistLabel,
  );
  const orderDate = salesOrder.orderDate;
  const [paymentTerm, setPaymentTerm] = useState(salesOrder.paymentTerm);
  const [workingType, setWorkingType] = useState(salesOrder.workingType);
  const [budgetHours, setBudgetHours] = useState(String(salesOrder.budgetHours));
  const [budgetAmount, setBudgetAmount] = useState(
    String(salesOrder.budgetAmount),
  );
  const [discountAmount, setDiscountAmount] = useState(
    String(salesOrder.discountAmount),
  );
  const [notes, setNotes] = useState(salesOrder.notes);

  const [equipmentPeriods, setEquipmentPeriods] = useState<
    QuotationEquipmentPeriodDto[]
  >(salesOrder.equipmentPeriods);

  const [items, setItems] = useState<EditableItemRow[]>(
    salesOrder.items.map((item) => ({
      rowKey: item.id,
      categoryId: item.categoryId,
      equipmentId: item.equipmentId ?? '',
      uom: item.uom,
      quantity: item.quantity,
      duration: item.duration,
      refHoursPerMonth: item.refHoursPerMonth,
      unitRate: item.unitRate,
      overtimeRate: item.overtimeRate,
      mobDemobFee: item.mobDemobFee,
    })),
  );

  const [charges, setCharges] = useState<QuotationChargeInput[]>(
    salesOrder.charges.map((c) => ({
      chargeType: c.chargeType,
      description: c.description,
      quantity: c.quantity,
      unitLabel: c.unitLabel,
      unitRate: c.unitRate,
    })),
  );

  const [responsibilities, setResponsibilities] = useState<
    QuotationResponsibilityDto[]
  >(salesOrder.responsibilities);

  // Other Information — Working Hours, UoM Multiplier, Charge Rule & 4 Split Rates
  const [uomId, setUomId] = useState(salesOrder.uomId ?? '');
  const [rateMultiplier, setRateMultiplier] = useState(
    String(salesOrder.rateMultiplier || 200),
  );
  const [chargeRule, setChargeRule] = useState<ChargeRule>(
    salesOrder.chargeRule,
  );
  const [workHoursMorning, setWorkHoursMorning] = useState(
    String(salesOrder.workHoursMorning),
  );
  const [workHoursAfternoon, setWorkHoursAfternoon] = useState(
    String(salesOrder.workHoursAfternoon),
  );
  const [workHoursEvening, setWorkHoursEvening] = useState(
    String(salesOrder.workHoursEvening),
  );
  const [minWorkingHours, setMinWorkingHours] = useState(
    String(salesOrder.minWorkingHours),
  );
  const [startWorkingTime, setStartWorkingTime] = useState(
    salesOrder.startWorkingTime || '08:00',
  );
  const [endWorkingTime, setEndWorkingTime] = useState(
    salesOrder.endWorkingTime || '16:00',
  );
  const [equipmentRate, setEquipmentRate] = useState(
    String(salesOrder.equipmentRate),
  );
  const [equipmentOtRate, setEquipmentOtRate] = useState(
    String(salesOrder.equipmentOtRate),
  );
  const [operatorRate, setOperatorRate] = useState(
    String(isDryRental ? 0 : salesOrder.operatorRate),
  );
  const [operatorOtRate, setOperatorOtRate] = useState(
    String(isDryRental ? 0 : salesOrder.operatorOtRate),
  );

  const [activeTab, setActiveTab] = useState<SoNotebookTab>('equipment_period');
  const [ratePanelOpen, setRatePanelOpen] = useState(false);
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const [pickerRowIndex, setPickerRowIndex] = useState<number | null>(null);
  const [linkedModalKind, setLinkedModalKind] =
    useState<LinkedDocumentKind | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totals = calculateQuotationTotals(
    items,
    Number(discountAmount) || 0,
    salesOrder.ppnRate,
    charges,
  );

  const combinedHourly = calculateCombinedHourlyRates(
    {
      equipmentRate: Number(equipmentRate) || 0,
      equipmentOtRate: Number(equipmentOtRate) || 0,
      operatorRate: Number(operatorRate) || 0,
      operatorOtRate: Number(operatorOtRate) || 0,
    },
    salesOrder.rentalScheme,
  );

  function handleSelectUom(nextUomId: string) {
    setUomId(nextUomId);
    const matched = uoms.find((u) => u.id === nextUomId);
    if (matched) {
      setRateMultiplier(String(matched.hoursMultiplier));
      setChargeRule(matched.defaultChargeRule);
    }
  }

  function handleShiftHoursChange(
    slot: 'morning' | 'afternoon' | 'evening',
    value: string,
  ) {
    const nextMorning = slot === 'morning' ? value : workHoursMorning;
    const nextAfternoon = slot === 'afternoon' ? value : workHoursAfternoon;
    const nextEvening = slot === 'evening' ? value : workHoursEvening;
    if (slot === 'morning') setWorkHoursMorning(value);
    if (slot === 'afternoon') setWorkHoursAfternoon(value);
    if (slot === 'evening') setWorkHoursEvening(value);
    const sum =
      (Number(nextMorning) || 0) +
      (Number(nextAfternoon) || 0) +
      (Number(nextEvening) || 0);
    setMinWorkingHours(sum.toFixed(2));
  }

  function handleAutoDeriveFromOrderLine() {
    const firstItem = items[0];
    if (!firstItem) return;
    const mult = Math.max(1, Number(rateMultiplier) || 1);
    const totalPerHour =
      firstItem.uom === 'HOURS'
        ? firstItem.unitRate
        : deriveHourlyRateFromContract(firstItem.unitRate, mult);
    const currentOp = isDryRental ? 0 : Number(operatorRate) || 0;
    const nextEq = Math.max(0, totalPerHour - currentOp);
    setEquipmentRate(String(nextEq));
    setEquipmentOtRate(String(nextEq));
  }

  function updateOrderRow(index: number, patch: Partial<EditableItemRow>) {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  function updatePeriodRow(
    index: number,
    patch: Partial<QuotationEquipmentPeriodDto>,
  ) {
    setEquipmentPeriods((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  function handleApplyReferenceRate(rate: ReferenceRateDto) {
    const targetIdx =
      activeRowIndex !== null && activeRowIndex < items.length
        ? activeRowIndex
        : items.length - 1;
    if (targetIdx >= 0) {
      updateOrderRow(targetIdx, {
        categoryId: rate.categoryId,
        uom: rate.uom,
        refHoursPerMonth: rate.standardHoursPerMonth,
        unitRate: rate.baseRate,
        overtimeRate: rate.overtimeRate,
        mobDemobFee: rate.mobDemobFee,
      });
    }
    setRatePanelOpen(false);
    setActiveTab('order_lines');
  }

  function handleUnitPicked(unit: EquipmentAvailabilityOptionDto) {
    if (pickerRowIndex === null) return;
    updatePeriodRow(pickerRowIndex, {
      equipmentId: unit.equipmentId,
      equipmentCode: unit.code,
      capacity: unit.capacity || equipmentPeriods[pickerRowIndex]?.capacity || '',
    });
    setPickerRowIndex(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isReadOnly) return;
    setErrorMsg(null);
    try {
      await onUpdate(salesOrder.id, {
        picName: picName.trim(),
        customerPoNo: customerPoNo.trim(),
        projectName: projectName.trim(),
        siteLocation: siteLocation.trim(),
        pricelistLabel: pricelistLabel.trim(),
        orderDate,
        validUntil: salesOrder.validUntil,
        paymentTerm: paymentTerm.trim(),
        workingType: workingType.trim(),
        budgetHours: Number(budgetHours) || 0,
        budgetAmount: Number(budgetAmount) || 0,
        discountAmount: Number(discountAmount) || 0,
        ppnRate: salesOrder.ppnRate,
        notes: notes.trim(),
        equipmentPeriods: equipmentPeriods.map((row, idx) => ({
          ...row,
          sequence: idx + 1,
        })),
        responsibilities,
        uomId: uomId || null,
        rateMultiplier: Math.max(1, Number(rateMultiplier) || 1),
        chargeRule,
        workHoursMorning: Number(workHoursMorning) || 0,
        workHoursAfternoon: Number(workHoursAfternoon) || 0,
        workHoursEvening: Number(workHoursEvening) || 0,
        minWorkingHours: Number(minWorkingHours) || 0,
        startWorkingTime: startWorkingTime || '08:00',
        endWorkingTime: endWorkingTime || '16:00',
        equipmentRate: Number(equipmentRate) || 0,
        equipmentOtRate: Number(equipmentOtRate) || 0,
        operatorRate: isDryRental ? 0 : Number(operatorRate) || 0,
        operatorOtRate: isDryRental ? 0 : Number(operatorOtRate) || 0,
        items: items.map((row) => ({
          categoryId: row.categoryId,
          equipmentId: row.equipmentId || null,
          uom: row.uom,
          requiresTimesheet: salesOrder.rentalScheme === 'WET',
          quantity: Number(row.quantity) || 1,
          duration: Number(row.duration) || 1,
          refHoursPerMonth: Number(row.refHoursPerMonth) || 200,
          unitRate: Number(row.unitRate) || 0,
          overtimeRate: Number(row.overtimeRate) || 0,
          mobDemobFee: Number(row.mobDemobFee) || 0,
        })),
        charges: charges
          .filter((c) => c.description.trim().length > 0)
          .map((c) => ({
            chargeType: c.chargeType,
            description: c.description.trim(),
            quantity: Number(c.quantity) || 1,
            unitLabel: c.unitLabel?.trim() || 'Unit',
            unitRate: Number(c.unitRate) || 0,
          })),
      });
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan Sales Order.',
      );
    }
  }

  return (
    <section className="space-y-3 animate-fade-in-up">
      {/* Top Action & Status Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Sales Orders
          </button>

          {canConfirm && !soMatrixActive && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onConfirm(salesOrder)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              <Lock className="w-3.5 h-3.5" />
              Confirm SO (Lock Hard Booking)
            </button>
          )}

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
            <Lock className="w-3 h-3 text-slate-400" />
            Read-Only (Locked from Approved Quotation)
          </span>
        </div>

        {/* Status Ribbon */}
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm self-start md:self-auto text-[11px] font-bold">
          {(['DRAFT', 'CONFIRMED', 'COMPLETED'] as const).map((step) => (
            <span
              key={step}
              className={`px-2.5 py-0.5 rounded-lg ${
                salesOrder.status === step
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
          id="sales-order-sheet-form"
          onSubmit={(e) => void handleSave(e)}
          className={`${
            soHasWorkflow ? 'lg:col-span-8' : 'lg:col-span-12'
          } min-w-0 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden`}
        >
        {errorMsg && (
          <div className="mx-5 mt-4 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Sheet Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Sales Order Sheet · {salesOrder.rentalScheme} RENTAL
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 mt-0.5">
              {salesOrder.soNo}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(linkedInvoices.length > 0 ||
              linkedDeliveryOrders.length > 0 ||
              linkedTimesheets.length > 0) && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50/70 divide-x divide-slate-200 overflow-hidden shadow-xs">
                {linkedInvoices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLinkedModalKind('INV')}
                    title="Lihat daftar Sales Invoice terkait"
                    className="px-3.5 py-1.5 flex items-center gap-2 text-slate-600 hover:bg-sky-50 hover:text-sky-800 transition-colors text-left"
                  >
                    <FileText className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="leading-tight">
                      <p className="text-xs font-extrabold text-slate-900">
                        {linkedInvoices.length}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        Invoices
                      </p>
                    </div>
                  </button>
                )}
                {linkedDeliveryOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLinkedModalKind('DO')}
                    title="Lihat daftar Delivery Order terkait"
                    className="px-3.5 py-1.5 flex items-center gap-2 text-slate-600 hover:bg-sky-50 hover:text-sky-800 transition-colors text-left"
                  >
                    <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="leading-tight">
                      <p className="text-xs font-extrabold text-slate-900">
                        {linkedDeliveryOrders.length}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        Delivery
                      </p>
                    </div>
                  </button>
                )}
                {linkedTimesheets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLinkedModalKind('TS')}
                    title="Lihat daftar Timesheet terkait"
                    className="px-3.5 py-1.5 flex items-center gap-2 text-slate-600 hover:bg-sky-50 hover:text-sky-800 transition-colors text-left"
                  >
                    <Clock className="w-4 h-4 text-sky-600 shrink-0" />
                    <div className="leading-tight">
                      <p className="text-xs font-extrabold text-slate-900">
                        {linkedTimesheets.length}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        Timesheet
                      </p>
                    </div>
                  </button>
                )}
              </div>
            )}

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => {
                  setActiveRowIndex(items.length - 1);
                  setRatePanelOpen(true);
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Reference Rate
              </button>
            )}
          </div>
        </div>

        {isDryRental && (
          <div className="mx-5 mt-3.5 px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 flex items-start gap-2.5 text-xs text-sky-900">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">
                Skema DRY Rental (Tanpa Timesheet):
              </span>{' '}
              Setelah Delivery Order berstatus{' '}
              <strong>DELIVERED / RETURNED</strong>, penagihan sewa bulanan
              atau prorata dilakukan langsung di menu{' '}
              <strong>Sales Invoices</strong>.
            </div>
          </div>
        )}

        {/* 2-Column Metadata (Compact Odoo Density + Aligned Colons) */}
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2 border-b border-slate-200">
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-start">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 sm:pt-0.5 flex items-center justify-between">
                <span>Customer</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8">
                <p className="text-xs sm:text-sm font-bold text-slate-900">
                  {salesOrder.customerName} ({salesOrder.customerCode})
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {salesOrder.customerAddress || '-'} · NPWP:{' '}
                  {salesOrder.customerNpwp || '-'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>PIC Name</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8">
                <input
                  disabled={isReadOnly}
                  value={picName}
                  onChange={(e) => setPicName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-start">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 sm:pt-1.5 flex items-center justify-between">
                <span>Project & Site</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8 space-y-1">
                <input
                  disabled={isReadOnly}
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs font-semibold"
                />
                <input
                  disabled={isReadOnly}
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                  className="w-full px-2.5 py-1 rounded-lg border border-slate-200 disabled:bg-slate-50 text-[11px] text-slate-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Customer PO No</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8">
                <input
                  disabled={isReadOnly}
                  value={customerPoNo}
                  onChange={(e) => setCustomerPoNo(e.target.value)}
                  placeholder="e.g. PO/WIKA/2026/0881"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Sales PIC</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <div
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 truncate"
                  title={salesOrder.salesPicEmail || salesOrder.salesPicName}
                >
                  {salesOrder.salesPicName || 'Unassigned'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Pricelist</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <input
                  disabled={isReadOnly}
                  value={pricelistLabel}
                  onChange={(e) => setPricelistLabel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Order Date</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <div className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                  {formatDisplayDate(orderDate)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Payment Term</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <input
                  disabled={isReadOnly}
                  value={paymentTerm}
                  onChange={(e) => setPaymentTerm(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Working Type</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <input
                  disabled={isReadOnly}
                  value={workingType}
                  onChange={(e) => setWorkingType(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Budget Hours / IDR</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7 grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min={0}
                  disabled={isReadOnly}
                  value={budgetHours}
                  onChange={(e) => setBudgetHours(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  disabled={isReadOnly}
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 5-Tab Notebook */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/60">
          {(
            [
              {
                key: 'equipment_period',
                label: `Equipment and Period (${equipmentPeriods.length})`,
              },
              { key: 'order_lines', label: `Order Lines (${items.length})` },
              {
                key: 'responsibility',
                label: `Responsibility (${responsibilities.length})`,
              },
              { key: 'condition', label: 'Condition' },
              { key: 'other_info', label: 'Other Information' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 whitespace-nowrap ${
                activeTab === tab.key
                  ? 'border-slate-900 text-slate-900 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5">
          {activeTab === 'equipment_period' && (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Seq</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Equipment Type</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Capacity</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Assigned Unit (Hard Lock)</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Start Date</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Ending Date</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600 text-center">Rigger/Helper/Plate</th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {equipmentPeriods.map((row, idx) => {
                    const seqNo = row.sequence || idx + 1;
                    const matchedDo = linkedDeliveryOrders.find(
                      (d) => d.sequenceNo === seqNo && d.status !== 'CANCELLED',
                    );
                    const isPendingAssignment =
                      !matchedDo &&
                      (row.status === 'PENDING_UNIT_ASSIGNMENT' ||
                        (salesOrder.status !== 'DRAFT' && !row.equipmentId));
                    return (
                      <tr key={`so-ep-${idx}`}>
                        <td className="px-3 py-2 font-bold text-slate-500">
                          {seqNo}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {row.equipmentType}
                        </td>
                        <td className="px-3 py-2">{row.capacity || '-'}</td>
                        <td className="px-3 py-2">
                          {matchedDo ? (
                            <button
                              type="button"
                              onClick={() => onOpenDeliveryOrder?.(matchedDo)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-sky-50 text-sky-800 border-sky-200 text-xs font-bold hover:bg-sky-100"
                              title={`Lihat Delivery Order ${matchedDo.doNo}`}
                            >
                              <Truck className="w-3.5 h-3.5" />
                              {matchedDo.equipmentCode} ({matchedDo.doNo})
                            </button>
                          ) : isPendingAssignment ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                Pending Unit Assignment
                              </span>
                              {row.conflictNote && (
                                <p className="text-[10.5px] text-amber-700 leading-snug max-w-[240px]">
                                  {row.conflictNote}
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => setPickerRowIndex(idx)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
                                row.equipmentCode
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              } disabled:opacity-60`}
                            >
                              <CalendarSearch className="w-3.5 h-3.5" />
                              {row.equipmentCode || 'Belum Ditentukan'}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatDisplayDate(row.startDate)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatDisplayDate(row.endDate)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {row.rigger} / {row.helper} / {row.steelPlate}
                        </td>
                        <td className="px-3 py-2">
                          {matchedDo ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                              DO {matchedDo.status}
                            </span>
                          ) : isPendingAssignment ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              PENDING UNIT
                            </span>
                          ) : (
                            row.status || '-'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'order_lines' && (
            <div className="space-y-5">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">Product</th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">Category</th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">MoM</th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">Qty</th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">Dur</th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">Unit Rate</th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {salesOrder.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-2.5 py-2">
                          <p className="font-bold text-slate-900">
                            {item.productLabel}
                          </p>
                          {item.incomeAccountCode && (
                            <p className="text-[10px] font-mono text-slate-400">
                              CoA {item.incomeAccountCode}
                            </p>
                          )}
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-slate-700">
                          {item.categoryName}
                        </td>
                        <td className="px-2.5 py-2 font-semibold">{item.uom}</td>
                        <td className="px-2 py-2 text-center">{item.quantity}</td>
                        <td className="px-2 py-2 text-center">{item.duration}</td>
                        <td className="px-2.5 py-2 text-right font-semibold">
                          {formatIdr(item.unitRate)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-extrabold text-slate-900 whitespace-nowrap">
                          {formatIdr(item.lineSubtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Additional Charges */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-900">
                    Additional Charges
                  </p>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        setCharges((prev) => [
                          ...prev,
                          {
                            chargeType: 'MANPOWER',
                            description: 'Rigger / Helper Tambahan',
                            quantity: 1,
                            unitLabel: 'Orang/Bln',
                            unitRate: 6500000,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold"
                    >
                      <Plus className="w-3 h-3" />
                      Add Charge
                    </button>
                  )}
                </div>

                {charges.length > 0 && (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 font-bold text-slate-600">Type</th>
                          <th className="px-3 py-2 font-bold text-slate-600">Description</th>
                          <th className="px-3 py-2 font-bold text-slate-600 text-center">Qty</th>
                          <th className="px-3 py-2 font-bold text-slate-600 text-right">Rate</th>
                          <th className="px-3 py-2 font-bold text-slate-600 text-right">Subtotal</th>
                          {!isReadOnly && <th className="px-2 py-2" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {charges.map((c, idx) => (
                          <tr key={`so-chg-${idx}`}>
                            <td className="px-3 py-2">
                              <select
                                disabled={isReadOnly}
                                value={c.chargeType}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            chargeType: e.target
                                              .value as ChargeType,
                                          }
                                        : x,
                                    ),
                                  )
                                }
                                className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                              >
                                {CHARGE_TYPES.map((ct) => (
                                  <option key={ct} value={ct}>
                                    {ct.replace(/_/g, ' ')}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                disabled={isReadOnly}
                                value={c.description}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? { ...x, description: e.target.value }
                                        : x,
                                    ),
                                  )
                                }
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2 text-center">
                              {c.quantity} {c.unitLabel}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {formatIdr(c.unitRate)}
                            </td>
                            <td className="px-3 py-2 text-right font-bold">
                              {formatIdr(calculateQuotationChargeSubtotal(c))}
                            </td>
                            {!isReadOnly && (
                              <td className="px-2 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCharges((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    )
                                  }
                                  className="p-1 rounded-lg text-rose-500 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Totals */}
              <div className="flex justify-end">
                <div className="w-full max-w-sm p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subtotal</span>
                    <span className="font-bold">{formatIdr(totals.subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Diskon (IDR)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={isReadOnly}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-32 px-2 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-right font-semibold"
                    />
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200">
                    <span className="font-semibold">DPP</span>
                    <span className="font-bold">{formatIdr(totals.dppAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      PPN ({salesOrder.ppnRate}%)
                    </span>
                    <span className="font-semibold">
                      {formatIdr(totals.ppnAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t-2 border-slate-900 text-sm font-extrabold">
                    <span>Grand Total</span>
                    <span>{formatIdr(totals.grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'responsibility' && (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Item</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Borne By</th>
                    <th className="px-4 py-2.5 font-bold text-slate-600">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {responsibilities.map((row, idx) => (
                    <tr key={`so-resp-${idx}`}>
                      <td className="px-4 py-2.5 font-semibold">{row.item}</td>
                      <td className="px-4 py-2.5">
                        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                          {(['OWNER', 'CUSTOMER', 'SHARED'] as const).map(
                            (opt) => (
                              <button
                                key={opt}
                                type="button"
                                disabled={isReadOnly}
                                onClick={() =>
                                  setResponsibilities((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            borneBy: opt as ResponsibilityOwner,
                                          }
                                        : r,
                                    ),
                                  )
                                }
                                className={`px-2 py-1 rounded text-[10px] font-bold ${
                                  row.borneBy === opt
                                    ? 'bg-slate-900 text-white'
                                    : 'text-slate-500'
                                }`}
                              >
                                {opt}
                              </button>
                            ),
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'condition' && (
            <textarea
              rows={6}
              disabled={isReadOnly}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm"
            />
          )}

          {activeTab === 'other_info' && (
            <div className="space-y-6">
              {/* Section 1: Working Hours (Mirrors Old System SO Other Information) */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wide">
                    Working Hours (Acuan Baris Harian Timesheet)
                  </span>
                  <span className="text-[10px] font-semibold text-slate-300">
                    Senin–Sabtu Normal · Minggu = Overtime
                  </span>
                </div>
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-white">
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 text-xs font-bold text-slate-700">
                      Morning (Jam) *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={24}
                      disabled={isReadOnly}
                      value={workHoursMorning}
                      onChange={(e) =>
                        handleShiftHoursChange('morning', e.target.value)
                      }
                      className="col-span-7 px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-semibold"
                    />
                  </div>
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 text-xs font-bold text-slate-700">
                      Afternoon (Jam) *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={24}
                      disabled={isReadOnly}
                      value={workHoursAfternoon}
                      onChange={(e) =>
                        handleShiftHoursChange('afternoon', e.target.value)
                      }
                      className="col-span-7 px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-semibold"
                    />
                  </div>
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 text-xs font-bold text-slate-700">
                      Evening (Jam) *
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={24}
                      disabled={isReadOnly}
                      value={workHoursEvening}
                      onChange={(e) =>
                        handleShiftHoursChange('evening', e.target.value)
                      }
                      className="col-span-7 px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-semibold"
                    />
                  </div>
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 text-xs font-bold text-slate-700">
                      Minimal Working Hours
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={24}
                      disabled={isReadOnly}
                      value={minWorkingHours}
                      onChange={(e) => setMinWorkingHours(e.target.value)}
                      className="col-span-7 px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-extrabold text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 text-xs font-bold text-slate-700">
                      Start Working Hours
                    </label>
                    <input
                      type="time"
                      disabled={isReadOnly}
                      value={startWorkingTime}
                      onChange={(e) => setStartWorkingTime(e.target.value)}
                      className="col-span-7 px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 text-xs font-bold text-slate-700">
                      End Working Hours
                    </label>
                    <input
                      type="time"
                      disabled={isReadOnly}
                      value={endWorkingTime}
                      onChange={(e) => setEndWorkingTime(e.target.value)}
                      className="col-span-7 px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: UoM, Multiplier & 4 Split Hourly Rates */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide">
                    Unit of Measure (UoM), Multiplier & 4 Split Hourly Rates
                  </span>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleAutoDeriveFromOrderLine}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      Auto-Hitung dari Order Line ÷ Multiplier
                    </button>
                  )}
                </div>

                <div className="p-4 space-y-4 bg-white">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Master UoM
                      </label>
                      <select
                        disabled={isReadOnly}
                        value={uomId}
                        onChange={(e) => handleSelectUom(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold"
                      >
                        <option value="">-- Pilih UoM --</option>
                        {uoms.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.code} — {u.name} (×{u.hoursMultiplier})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Multiplier (Hours / Period) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        disabled={isReadOnly}
                        value={rateMultiplier}
                        onChange={(e) => setRateMultiplier(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-xs font-extrabold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Charge Rule (Rumus Tagihan)
                      </label>
                      <select
                        disabled={isReadOnly}
                        value={chargeRule}
                        onChange={(e) =>
                          setChargeRule(e.target.value as ChargeRule)
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold"
                      >
                        {CHARGE_RULES.map((rule) => (
                          <option key={rule} value={rule}>
                            {rule === 'ACTUAL_HOURS'
                              ? 'Actual Hours (Normal + OT)'
                              : rule === 'MIN_CHARGE_GUARANTEE'
                                ? 'Min-Charge Guarantee (MAX + OT)'
                                : 'Fixed Contract (No Timesheet)'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 4 Split Rates */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Equipment Rate / Hr (IDR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={isReadOnly}
                        value={equipmentRate}
                        onChange={(e) => setEquipmentRate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-bold text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Equipment OT Rate / Hr (IDR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={isReadOnly}
                        value={equipmentOtRate}
                        onChange={(e) => setEquipmentOtRate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-bold text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Operator Rate / Hr (IDR)
                        {isDryRental && (
                          <span className="ml-1 text-[10px] text-amber-600">
                            (DRY = 0)
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={isReadOnly || isDryRental}
                        value={isDryRental ? '0' : operatorRate}
                        onChange={(e) => setOperatorRate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-bold text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Operator OT Rate / Hr (IDR)
                        {isDryRental && (
                          <span className="ml-1 text-[10px] text-amber-600">
                            (DRY = 0)
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={isReadOnly || isDryRental}
                        value={isDryRental ? '0' : operatorOtRate}
                        onChange={(e) => setOperatorOtRate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-sm font-bold text-right"
                      />
                    </div>
                  </div>

                  {/* Live Combined Rate Summary */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">
                        Combined Hourly Rate (Diwariskan ke Timesheet setelah DO)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Normal = Equipment Rate + Operator Rate · Overtime =
                        Equipment OT + Operator OT
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Normal / Hr
                        </p>
                        <p className="text-sm font-extrabold text-slate-900">
                          {formatIdr(combinedHourly.normalHourlyRate)}
                        </p>
                      </div>
                      <div className="text-right pl-4 border-l border-slate-200">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Overtime / Hr
                        </p>
                        <p className="text-sm font-extrabold text-emerald-700">
                          {formatIdr(combinedHourly.overtimeHourlyRate)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Location & Audit Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <p className="font-bold text-slate-900">Site Location</p>
                  <p className="text-slate-600">
                    {siteLocation || 'Belum diisi'}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Order Number :</span>
                    <strong>{salesOrder.soNo}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Created By :</span>
                    <strong>{salesOrder.createdBy}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Confirmed By :</span>
                    <strong>
                      {salesOrder.confirmedBy ?? '-'}
                      {salesOrder.confirmedAt
                        ? ` (${formatDisplayDate(salesOrder.confirmedAt)})`
                        : ''}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>

        <aside
          className={
            soHasWorkflow
              ? 'lg:col-span-4 lg:sticky lg:top-4 self-start'
              : 'hidden'
          }
        >
          <ApprovalWorkflowPanel
            module="SALES_ORDER"
            documentId={salesOrder.id}
            documentStatus={salesOrder.status}
            initialState={salesOrder.approvalState}
            initialMatrixActive={initialMatrixActive}
            variant="vertical"
            canSubmit={salesOrder.status === 'DRAFT'}
            submitLabel="Submit SO Confirmation Approval"
            onStateLoaded={(s) => {
              setSoMatrixActive(s.matrixActive);
              setSoHasWorkflow(s.matrixActive || Boolean(s.activeRequest));
            }}
            onWorkflowChanged={onApprovalChanged}
          />
        </aside>
      </div>

      <ReferenceRateSlidePanel
        open={ratePanelOpen}
        rates={rates}
        onClose={() => setRatePanelOpen(false)}
        onApplyRate={handleApplyReferenceRate}
      />

      {pickerRowIndex !== null && equipmentPeriods[pickerRowIndex] && (
        <UnitAvailabilityPickerModal
          open={pickerRowIndex !== null}
          categoryId={equipmentPeriods[pickerRowIndex].categoryId}
          categoryName={equipmentPeriods[pickerRowIndex].equipmentType}
          capacity={equipmentPeriods[pickerRowIndex].capacity}
          startDate={equipmentPeriods[pickerRowIndex].startDate}
          endDate={equipmentPeriods[pickerRowIndex].endDate}
          onClose={() => setPickerRowIndex(null)}
          onSelectUnit={(unit) => handleUnitPicked(unit)}
        />
      )}
      <LinkedDocumentsModal
        kind={linkedModalKind}
        salesOrderNo={salesOrder.soNo}
        deliveryOrders={linkedDeliveryOrders}
        timesheets={linkedTimesheets}
        invoices={linkedInvoices}
        onClose={() => setLinkedModalKind(null)}
        onOpenDeliveryOrder={onOpenDeliveryOrder}
        onOpenTimesheet={onOpenTimesheet}
        onOpenInvoice={onOpenInvoice}
      />
    </section>
  );
}
