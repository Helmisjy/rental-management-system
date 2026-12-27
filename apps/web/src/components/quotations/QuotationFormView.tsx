'use client';

import {
  BILLING_UOMS,
  calculateCombinedHourlyRates,
  calculateQuotationChargeSubtotal,
  calculateQuotationLineSubtotal,
  calculateQuotationTotals,
  CHARGE_RULES,
  CHARGE_TYPES,
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  deriveHourlyRateFromContract,
  RENTAL_SCHEMES,
  resolveConditionTemplate,
  type BillingUom,
  type ChargeRule,
  type ChargeType,
  type CreateAllocationPayload,
  type CreateQuotationPayload,
  type EquipmentAvailabilityOptionDto,
  type EquipmentCategoryDto,
  type EquipmentDto,
  type PartyDto,
  type ProductDto,
  type QuotationChargeInput,
  type QuotationDto,
  type QuotationEquipmentPeriodDto,
  type QuotationResponsibilityDto,
  type ReferenceRateDto,
  type RentalScheme,
  type ResponsibilityOwner,
  type SalesOrderDto,
  type UomDto,
  type UpdateQuotationPayload,
} from '@apexfleet/shared-types';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightCircle,
  ArrowRightLeft,
  ArrowUpRight,
  Calculator,
  CalendarSearch,
  CheckCircle2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApprovalWorkflowPanel } from '@/components/approvals/ApprovalWorkflowPanel';
import { UnitAvailabilityPickerModal } from '@/components/booking/UnitAvailabilityPickerModal';
import { useAuth } from '@/lib/auth/auth-context';
import { useCompanySettings } from '@/lib/company/company-settings-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { ReferenceRateSlidePanel } from './ReferenceRateSlidePanel';

type NotebookTab =
  | 'equipment_period'
  | 'order_lines'
  | 'responsibility'
  | 'condition'
  | 'other_info';

interface QuotationFormViewProps {
  editingQuotation: QuotationDto | null;
  linkedSalesOrder?: SalesOrderDto | null;
  customers: PartyDto[];
  categories: EquipmentCategoryDto[];
  fleet: EquipmentDto[];
  rates: ReferenceRateDto[];
  uoms: UomDto[];
  products: ProductDto[];
  submitting: boolean;
  onCancel: () => void;
  onCreate: (payload: CreateQuotationPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateQuotationPayload) => Promise<void>;
  onCreateAllocation?: (payload: CreateAllocationPayload) => Promise<void>;
  onSubmitApproval?: (quotation: QuotationDto) => Promise<void>;
  onApprove?: (quotation: QuotationDto) => Promise<void>;
  onReject?: (quotation: QuotationDto) => Promise<void>;
  onConvertToSalesOrder?: (quotation: QuotationDto) => Promise<void>;
  onOpenSalesOrder?: (so: SalesOrderDto) => void;
  onPrintPreview?: (quotation: QuotationDto) => void;
  initialMatrixActive?: boolean;
  onApprovalChanged?: () => Promise<void> | void;
}

interface EditableItemRow {
  rowKey: string;
  sequenceNo: number;
  productId: string;
  productLabel: string;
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

function buildInitialOrderLine(
  categories: EquipmentCategoryDto[],
  rates: ReferenceRateDto[],
  products: ProductDto[],
): EditableItemRow {
  const firstCatId = categories[0]?.id ?? '';
  const defaultRate = rates.find(
    (r) => r.categoryId === firstCatId && r.uom === 'MONTHLY',
  );
  const rentProd = products.find((p) => p.productRole === 'EQUIPMENT_RENTAL');
  return {
    rowKey: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sequenceNo: 1,
    productId: rentProd?.id ?? '',
    productLabel: `1. ${rentProd?.name ?? 'Equipment Rental'}`,
    categoryId: firstCatId,
    equipmentId: '',
    uom: defaultRate?.uom ?? 'MONTHLY',
    quantity: 1,
    duration: 1,
    refHoursPerMonth: defaultRate?.standardHoursPerMonth ?? 200,
    unitRate: defaultRate?.baseRate ?? 0,
    overtimeRate: defaultRate?.overtimeRate ?? 0,
    mobDemobFee: defaultRate?.mobDemobFee ?? 0,
  };
}

function buildInitialPeriodRow(
  sequence: number,
  categories: EquipmentCategoryDto[],
): QuotationEquipmentPeriodDto {
  const firstCat = categories[0];
  return {
    sequence,
    categoryId: firstCat?.id ?? '',
    equipmentType: firstCat?.name ?? 'Excavator',
    capacity: '20t',
    startDate: '2027-01-01',
    endDate: '2027-06-30',
    rigger: 0,
    helper: 0,
    steelPlate: 0,
    status: 'Depnaker',
  };
}

export function QuotationFormView({
  editingQuotation,
  linkedSalesOrder,
  customers,
  categories,
  fleet,
  rates,
  uoms,
  products,
  submitting,
  onCancel,
  onCreate,
  onUpdate,
  onCreateAllocation,
  onSubmitApproval,
  onApprove,
  onReject,
  onConvertToSalesOrder,
  onOpenSalesOrder,
  onPrintPreview,
  initialMatrixActive = false,
  onApprovalChanged,
}: QuotationFormViewProps) {
  const { can, isOwnOnly, user } = useAuth();
  const canApproveQuotation = can('quotations', 'APPROVE');
  const [qtMatrixActive, setQtMatrixActive] = useState(
    editingQuotation?.approvalState?.matrixActive ?? initialMatrixActive,
  );
  const [qtHasWorkflow, setQtHasWorkflow] = useState(
    Boolean(
      editingQuotation?.approvalState?.matrixActive ||
        editingQuotation?.approvalState?.activeRequest ||
        (editingQuotation && initialMatrixActive),
    ),
  );
  const isNotOwnerInOwnMode = Boolean(
    editingQuotation &&
      isOwnOnly('quotations') &&
      editingQuotation.salesPicId !== user?.id,
  );
  const isReadOnly =
    isNotOwnerInOwnMode ||
    editingQuotation?.status === 'APPROVED' ||
    editingQuotation?.status === 'PENDING_APPROVAL' ||
    editingQuotation?.status === 'CONVERTED_TO_SO';
  const resolvedSalesPicName = editingQuotation
    ? editingQuotation.salesPicName || 'Unassigned'
    : user?.fullName || '-';
  const resolvedSalesPicEmail = editingQuotation
    ? editingQuotation.salesPicEmail
    : user?.email || '';

  const { settings: companySettings, loading: companySettingsLoading } =
    useCompanySettings();
  const companyDisplayShort =
    companySettings.shortName || companySettings.companyName;
  const responsibilitiesDirtyRef = useRef(false);
  const notesDirtyRef = useRef(false);

  const initialCustomer =
    customers.find((c) => c.id === editingQuotation?.customerId) ??
    customers[0] ??
    null;

  const [customerId, setCustomerId] = useState(
    editingQuotation?.customerId ?? initialCustomer?.id ?? '',
  );
  const [picName, setPicName] = useState(
    editingQuotation?.picName ?? initialCustomer?.picName ?? '',
  );
  const [projectName, setProjectName] = useState(
    editingQuotation?.projectName ?? '',
  );
  const [siteLocation, setSiteLocation] = useState(
    editingQuotation?.siteLocation ?? '',
  );
  const [salesOrderRef, setSalesOrderRef] = useState(
    editingQuotation?.salesOrderRef ?? '',
  );
  const [pricelistLabel, setPricelistLabel] = useState(
    editingQuotation?.pricelistLabel ?? 'Public Pricelist (IDR)',
  );
  const [quotationDate, setQuotationDate] = useState(
    editingQuotation?.quotationDate ?? new Date().toISOString().slice(0, 10),
  );
  const [validUntil, setValidUntil] = useState(
    editingQuotation?.validUntil ?? '2027-01-31',
  );
  const [paymentTerm, setPaymentTerm] = useState(
    editingQuotation?.paymentTerm ??
      `${initialCustomer?.paymentTermsDays ?? 30} Days from ${companyDisplayShort} invoice issuing date`,
  );
  const [workingType, setWorkingType] = useState(
    editingQuotation?.workingType ?? 'Lifting Service',
  );
  const [budgetHours, setBudgetHours] = useState(
    String(editingQuotation?.budgetHours ?? 0),
  );
  const [budgetAmount, setBudgetAmount] = useState(
    String(editingQuotation?.budgetAmount ?? 0),
  );
  const [rentalScheme, setRentalScheme] = useState<RentalScheme>(
    editingQuotation?.rentalScheme ?? 'WET',
  );
  const [discountAmount, setDiscountAmount] = useState(
    String(editingQuotation?.discountAmount ?? 0),
  );
  const [ppnRate, setPpnRate] = useState(
    String(editingQuotation?.ppnRate ?? 11),
  );
  const [notes, setNotes] = useState(() => {
    if (editingQuotation) return editingQuotation.notes ?? '';
    return resolveConditionTemplate(
      companySettings.conditionTemplate,
      companyDisplayShort,
    );
  });

  // Sync Company Condition template once loaded for new quotations
  // (never overrides user edits or existing quotation snapshots)
  useEffect(() => {
    if (editingQuotation || companySettingsLoading || notesDirtyRef.current) {
      return;
    }
    if (companySettings.conditionTemplate.trim()) {
      setNotes(
        resolveConditionTemplate(
          companySettings.conditionTemplate,
          companyDisplayShort,
        ),
      );
    }
  }, [
    editingQuotation,
    companySettingsLoading,
    companySettings.conditionTemplate,
    companyDisplayShort,
  ]);

  // Other Information — Working Hours, Master UoM, Multiplier, Charge Rule & 4 Split Hourly Rates
  const defaultUom =
    uoms.find((u) => u.id === editingQuotation?.uomId) ??
    uoms.find((u) => u.code === 'MO-200H') ??
    uoms[0] ??
    null;

  const [uomId, setUomId] = useState(
    editingQuotation?.uomId ?? defaultUom?.id ?? '',
  );
  const [rateMultiplier, setRateMultiplier] = useState(
    String(
      editingQuotation?.rateMultiplier ?? defaultUom?.hoursMultiplier ?? 200,
    ),
  );
  const [chargeRule, setChargeRule] = useState<ChargeRule>(
    editingQuotation?.chargeRule ??
      defaultUom?.defaultChargeRule ??
      'ACTUAL_HOURS',
  );
  const [workHoursMorning, setWorkHoursMorning] = useState(
    String(editingQuotation?.workHoursMorning ?? 4),
  );
  const [workHoursAfternoon, setWorkHoursAfternoon] = useState(
    String(editingQuotation?.workHoursAfternoon ?? 4),
  );
  const [workHoursEvening, setWorkHoursEvening] = useState(
    String(editingQuotation?.workHoursEvening ?? 0),
  );
  const [minWorkingHours, setMinWorkingHours] = useState(
    String(editingQuotation?.minWorkingHours ?? 8),
  );
  const [startWorkingTime, setStartWorkingTime] = useState(
    editingQuotation?.startWorkingTime ?? '08:00',
  );
  const [endWorkingTime, setEndWorkingTime] = useState(
    editingQuotation?.endWorkingTime ?? '16:00',
  );
  const [equipmentRate, setEquipmentRate] = useState(
    String(editingQuotation?.equipmentRate ?? 0),
  );
  const [equipmentOtRate, setEquipmentOtRate] = useState(
    String(editingQuotation?.equipmentOtRate ?? 0),
  );
  const [operatorRate, setOperatorRate] = useState(
    String(
      (editingQuotation?.rentalScheme ?? 'WET') === 'DRY'
        ? 0
        : (editingQuotation?.operatorRate ?? 0),
    ),
  );
  const [operatorOtRate, setOperatorOtRate] = useState(
    String(
      (editingQuotation?.rentalScheme ?? 'WET') === 'DRY'
        ? 0
        : (editingQuotation?.operatorOtRate ?? 0),
    ),
  );

  const [equipmentPeriods, setEquipmentPeriods] = useState<
    QuotationEquipmentPeriodDto[]
  >(() =>
    editingQuotation && editingQuotation.equipmentPeriods.length > 0
      ? editingQuotation.equipmentPeriods
      : [buildInitialPeriodRow(1, categories)],
  );

  const [items, setItems] = useState<EditableItemRow[]>(() =>
    editingQuotation && editingQuotation.items.length > 0
      ? editingQuotation.items.map((item) => ({
          rowKey: item.id,
          sequenceNo: item.sequenceNo || 1,
          productId: item.productId ?? '',
          productLabel:
            item.productLabel || `${item.sequenceNo || 1}. Equipment Rental`,
          categoryId: item.categoryId,
          equipmentId: item.equipmentId ?? '',
          uom: item.uom,
          quantity: item.quantity,
          duration: item.duration,
          refHoursPerMonth: item.refHoursPerMonth,
          unitRate: item.unitRate,
          overtimeRate: item.overtimeRate,
          mobDemobFee: item.mobDemobFee,
        }))
      : [buildInitialOrderLine(categories, rates, products)],
  );

  const [responsibilities, setResponsibilities] = useState<
    QuotationResponsibilityDto[]
  >(() => {
    if (editingQuotation && editingQuotation.responsibilities.length > 0) {
      return editingQuotation.responsibilities;
    }
    const tpl =
      companySettings.responsibilityTemplates.length > 0
        ? companySettings.responsibilityTemplates
        : DEFAULT_QUOTATION_RESPONSIBILITIES;
    return tpl.map((r) => ({ ...r }));
  });

  // Sync Company Responsibility template once loaded for new quotations
  // (never overrides user edits or existing quotation snapshots)
  useEffect(() => {
    if (
      editingQuotation ||
      companySettingsLoading ||
      responsibilitiesDirtyRef.current
    ) {
      return;
    }
    if (companySettings.responsibilityTemplates.length > 0) {
      setResponsibilities(
        companySettings.responsibilityTemplates.map((r) => ({ ...r })),
      );
    }
  }, [
    editingQuotation,
    companySettingsLoading,
    companySettings.responsibilityTemplates,
  ]);

  const [charges, setCharges] = useState<QuotationChargeInput[]>(() =>
    editingQuotation && editingQuotation.charges.length > 0
      ? editingQuotation.charges.map((c) => ({
          chargeType: c.chargeType,
          description: c.description,
          quantity: c.quantity,
          unitLabel: c.unitLabel,
          unitRate: c.unitRate,
        }))
      : [],
  );

  const [activeTab, setActiveTab] = useState<NotebookTab>('equipment_period');
  const [ratePanelOpen, setRatePanelOpen] = useState(false);
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const [pickerRowIndex, setPickerRowIndex] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedCustomer =
    customers.find((c) => c.id === customerId) ?? null;

  const custDigits = (selectedCustomer?.code ?? '001')
    .replace(/\D/g, '')
    .slice(-3)
    .padStart(3, '0');
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  const previewQuotationNo = `${rentalScheme}-XXX-${custDigits}-${currentMonth}`;

  const allFleetCapacities = Array.from(
    new Set(fleet.map((u) => u.capacity.trim()).filter(Boolean)),
  );

  function getCapacityOptionsForCategory(categoryId: string): string[] {
    const byCategory = Array.from(
      new Set(
        fleet
          .filter((u) => u.categoryId === categoryId)
          .map((u) => u.capacity.trim())
          .filter(Boolean),
      ),
    );
    return byCategory.length > 0 ? byCategory : allFleetCapacities;
  }

  const totals = calculateQuotationTotals(
    items,
    Number(discountAmount) || 0,
    Number(ppnRate) || 0,
    charges,
  );

  function handleCustomerChange(nextId: string) {
    setCustomerId(nextId);
    const nextCustomer = customers.find((c) => c.id === nextId);
    if (nextCustomer) {
      setPicName(nextCustomer.picName);
      setPaymentTerm(
        `${nextCustomer.paymentTermsDays} Days from BAP invoice issuing date`,
      );
    }
  }

  function updateOrderRow(index: number, patch: Partial<EditableItemRow>) {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  const isDryRental = rentalScheme === 'DRY';
  const combinedHourly = calculateCombinedHourlyRates(
    {
      equipmentRate: Number(equipmentRate) || 0,
      equipmentOtRate: Number(equipmentOtRate) || 0,
      operatorRate: Number(operatorRate) || 0,
      operatorOtRate: Number(operatorOtRate) || 0,
    },
    rentalScheme,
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

  function updatePeriodRow(
    index: number,
    patch: Partial<QuotationEquipmentPeriodDto>,
  ) {
    setEquipmentPeriods((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  function syncPeriodsToOrderLines() {
    if (equipmentPeriods.length === 0) return;
    const eqRentProd = products.find((p) => p.productRole === 'EQUIPMENT_RENTAL');
    const eqOtProd = products.find((p) => p.productRole === 'EQUIPMENT_OT');
    const mobProd = products.find((p) => p.productRole === 'MOB_DEMOB');
    const opRateProd = products.find((p) => p.productRole === 'OPERATOR_RATE');
    const opOtProd = products.find((p) => p.productRole === 'OPERATOR_OT');

    const mult = Math.max(1, Number(rateMultiplier) || 200);
    const defaultOpRate = isDryRental ? 0 : Number(operatorRate) || 65000;
    const defaultOpOt = isDryRental ? 0 : Number(operatorOtRate) || defaultOpRate;
    const ts = Date.now();

    const synced: EditableItemRow[] = [];

    equipmentPeriods.forEach((period, idx) => {
      const seq = idx + 1;
      const catId = period.categoryId || categories[0]?.id || '';
      const matchedRate = rates.find(
        (r) => r.categoryId === catId && r.uom === 'MONTHLY',
      );
      const baseMonthly = matchedRate?.baseRate ?? 0;
      const otHourly =
        matchedRate?.overtimeRate ??
        (baseMonthly > 0 ? Math.round(baseMonthly / mult) : 0);
      const mobFee = matchedRate?.mobDemobFee ?? 0;

      // 1. N. Equipment Rental
      synced.push({
        rowKey: `sync-${seq}-rent-${ts}`,
        sequenceNo: seq,
        productId: eqRentProd?.id ?? '',
        productLabel: `${seq}. ${eqRentProd?.name ?? 'Equipment Rental'}`,
        categoryId: catId,
        equipmentId: period.equipmentId ?? '',
        uom: matchedRate?.uom ?? 'MONTHLY',
        quantity: 1,
        duration: 1,
        refHoursPerMonth: matchedRate?.standardHoursPerMonth ?? mult,
        unitRate: baseMonthly,
        overtimeRate: otHourly,
        mobDemobFee: 0,
      });

      if (!isDryRental) {
        // 2. N. Rental OT (Qty = 0 rate-only so base contract total is not inflated)
        synced.push({
          rowKey: `sync-${seq}-ot-${ts}`,
          sequenceNo: seq,
          productId: eqOtProd?.id ?? '',
          productLabel: `${seq}. ${eqOtProd?.name ?? 'Rental OT'}`,
          categoryId: catId,
          equipmentId: period.equipmentId ?? '',
          uom: 'HOURS',
          quantity: 0,
          duration: 1,
          refHoursPerMonth: 1,
          unitRate: otHourly,
          overtimeRate: otHourly,
          mobDemobFee: 0,
        });
      }

      // 3. N. Mob/Demob (Separate billable product linked to DO 50%/50% recognition)
      synced.push({
        rowKey: `sync-${seq}-mob-${ts}`,
        sequenceNo: seq,
        productId: mobProd?.id ?? '',
        productLabel: `${seq}. ${mobProd?.name ?? 'Mob/Demob'}`,
        categoryId: catId,
        equipmentId: period.equipmentId ?? '',
        uom: 'LUMPSUM',
        quantity: 1,
        duration: 1,
        refHoursPerMonth: 1,
        unitRate: mobFee,
        overtimeRate: 0,
        mobDemobFee: 0,
      });

      if (!isDryRental) {
        // 4. N. Operator Rate
        synced.push({
          rowKey: `sync-${seq}-op-${ts}`,
          sequenceNo: seq,
          productId: opRateProd?.id ?? '',
          productLabel: `${seq}. ${opRateProd?.name ?? 'Operator Rate'}`,
          categoryId: catId,
          equipmentId: period.equipmentId ?? '',
          uom: 'HOURS',
          quantity: mult,
          duration: 1,
          refHoursPerMonth: mult,
          unitRate: defaultOpRate,
          overtimeRate: defaultOpOt,
          mobDemobFee: 0,
        });

        // 5. N. Operator OT (Qty = 0 rate-only)
        synced.push({
          rowKey: `sync-${seq}-opot-${ts}`,
          sequenceNo: seq,
          productId: opOtProd?.id ?? '',
          productLabel: `${seq}. ${opOtProd?.name ?? 'Operator OT'}`,
          categoryId: catId,
          equipmentId: period.equipmentId ?? '',
          uom: 'HOURS',
          quantity: 0,
          duration: 1,
          refHoursPerMonth: 1,
          unitRate: defaultOpOt,
          overtimeRate: defaultOpOt,
          mobDemobFee: 0,
        });
      }
    });

    setItems(synced);
    setActiveTab('order_lines');
  }

  async function handleUnitPicked(
    unit: EquipmentAvailabilityOptionDto,
    shouldSoftBook: boolean,
  ) {
    if (pickerRowIndex === null) return;
    const row = equipmentPeriods[pickerRowIndex];
    updatePeriodRow(pickerRowIndex, {
      equipmentId: unit.equipmentId,
      equipmentCode: unit.code,
      capacity: unit.capacity || row?.capacity || '',
    });

    if (shouldSoftBook && onCreateAllocation && row) {
      try {
        await onCreateAllocation({
          equipmentId: unit.equipmentId,
          quotationId: editingQuotation?.id ?? null,
          referenceNo: editingQuotation?.quotationNo ?? previewQuotationNo,
          customerName: selectedCustomer?.name ?? 'Prospect Customer',
          projectName: projectName.trim() || 'Draft Project',
          siteLocation: siteLocation.trim(),
          marketingPic: 'Alex Morgan',
          allocationType: 'SOFT_BOOKING',
          reservedFrom: row.startDate,
          reservedTo: row.endDate,
          expiresAt: validUntil,
        });
      } catch {
        // Error toast already handled by workspace handler
      }
    }
    setPickerRowIndex(null);
  }

  function handleApplyReferenceRate(rate: ReferenceRateDto) {
    const targetIdx =
      activeRowIndex !== null && activeRowIndex < items.length
        ? activeRowIndex
        : items.length - 1;

    if (targetIdx >= 0) {
      updateOrderRow(targetIdx, {
        categoryId: rate.categoryId,
        equipmentId: '',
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isReadOnly) return;
    setErrorMsg(null);

    if (!customerId) {
      setErrorMsg('Pilih Customer terlebih dahulu.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Minimal harus ada 1 baris pada Order Lines.');
      return;
    }

    const payload: CreateQuotationPayload = {
      customerId,
      picName: picName.trim(),
      projectName: projectName.trim(),
      siteLocation: siteLocation.trim() || projectName.trim(),
      salesOrderRef: salesOrderRef.trim(),
      pricelistLabel: pricelistLabel.trim(),
      quotationDate,
      validUntil,
      paymentTerm: paymentTerm.trim(),
      workingType: workingType.trim(),
      budgetHours: Number(budgetHours) || 0,
      budgetAmount: Number(budgetAmount) || 0,
      rentalScheme,
      discountAmount: Number(discountAmount) || 0,
      ppnRate: Number(ppnRate) || 0,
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
        sequenceNo: row.sequenceNo || 1,
        productId: row.productId || null,
        productLabel: row.productLabel.trim(),
        categoryId: row.categoryId,
        equipmentId: row.equipmentId || null,
        uom: row.uom,
        requiresTimesheet: rentalScheme === 'WET',
        quantity: Math.max(0, Number(row.quantity) || 0),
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
    };

    try {
      if (editingQuotation) {
        await onUpdate(editingQuotation.id, payload);
      } else {
        await onCreate(payload);
      }
      onCancel();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan Quotation.',
      );
    }
  }

  const currentStatus = editingQuotation?.status ?? 'DRAFT';

  return (
    <section className="space-y-3 animate-fade-in-up">
      {/* Top Action & Status Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quotations
          </button>

          {!isReadOnly && (
            <button
              type="submit"
              form="quotation-sheet-form"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              {submitting
                ? 'Saving...'
                : editingQuotation
                  ? 'Save Changes'
                  : 'Save Draft'}
            </button>
          )}

          {editingQuotation &&
            !qtMatrixActive &&
            (editingQuotation.status === 'DRAFT' ||
              editingQuotation.status === 'REJECTED') &&
            onSubmitApproval && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void onSubmitApproval(editingQuotation)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                Submit Approval
              </button>
            )}

          {editingQuotation &&
            !qtMatrixActive &&
            editingQuotation.status === 'PENDING_APPROVAL' &&
            canApproveQuotation && (
              <>
                {onApprove && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onApprove(editingQuotation)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                )}
                {onReject && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onReject(editingQuotation)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                )}
              </>
            )}

          {editingQuotation?.status === 'APPROVED' && onConvertToSalesOrder && (
            <button
              type="button"
              onClick={() => void onConvertToSalesOrder(editingQuotation)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
            >
              <ArrowRightCircle className="w-3.5 h-3.5" />
              Create Sales Order
            </button>
          )}

          {editingQuotation && onPrintPreview && (
            <button
              type="button"
              onClick={() => onPrintPreview(editingQuotation)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Preview
            </button>
          )}
        </div>

        {/* Status Pipeline Ribbon */}
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm self-start md:self-auto text-[11px] font-bold">
          {(['DRAFT', 'PENDING_APPROVAL', 'APPROVED'] as const).map((step) => {
            const active = currentStatus === step;
            return (
              <span
                key={step}
                className={`px-2.5 py-0.5 rounded-lg transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-400'
                }`}
              >
                {step.replace(/_/g, ' ')}
              </span>
            );
          })}
          {currentStatus === 'REJECTED' && (
            <span className="px-2.5 py-0.5 rounded-lg bg-rose-600 text-white">
              REJECTED
            </span>
          )}
        </div>
      </div>

      {/* Adaptive 2/3 Document + 1/3 Sticky Workflow Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          id="quotation-sheet-form"
          onSubmit={(e) => void handleSubmit(e)}
          className={`${
            editingQuotation && qtHasWorkflow
              ? 'lg:col-span-8'
              : 'lg:col-span-12'
          } min-w-0 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden`}
        >
        {errorMsg && (
          <div className="mx-5 mt-4 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Sheet Header: Document Number (Left) + Action / Linked SO (Right) */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Rental Quotation Sheet · {rentalScheme} RENTAL
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 mt-0.5">
              {editingQuotation
                ? editingQuotation.quotationNo
                : previewQuotationNo}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {linkedSalesOrder && onOpenSalesOrder && (
              <button
                type="button"
                onClick={() => onOpenSalesOrder(linkedSalesOrder)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold transition-colors"
              >
                <span>Open Sales Order:</span>
                <span className="font-mono">{linkedSalesOrder.soNo}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => {
                  setActiveRowIndex(items.length - 1);
                  setRatePanelOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Reference Rate
              </button>
            )}
          </div>
        </div>

        {/* 2-Column Structured Key-Value Header Form (Compact Odoo Density + Aligned Colons) */}
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2 border-b border-slate-200">
          {/* Left Column */}
          <div className="space-y-2">
            {/* Quotation Type Radio Button (WET / DRY) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Quotation Type *</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8 flex items-center gap-2">
                {RENTAL_SCHEMES.map((scheme) => {
                  const checked = rentalScheme === scheme;
                  return (
                    <label
                      key={scheme}
                      className={`flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        checked
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      } ${isReadOnly ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="radio"
                        name="quotationType"
                        value={scheme}
                        disabled={isReadOnly}
                        checked={checked}
                        onChange={() => setRentalScheme(scheme)}
                        className="accent-slate-900"
                      />
                      <span>{scheme}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-start">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 sm:pt-1.5 flex items-center justify-between">
                <span>Customer *</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8 space-y-1">
                <select
                  required
                  disabled={isReadOnly}
                  value={customerId}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-500"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                {selectedCustomer && (
                  <div className="space-y-1">
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 leading-snug">
                      <p>{selectedCustomer.address || 'Alamat belum diisi'}</p>
                      <p className="font-mono text-slate-500 mt-0.5">
                        NPWP: {selectedCustomer.npwp || '-'}
                      </p>
                    </div>
                    {(selectedCustomer.creditHold ||
                      selectedCustomer.creditTier === 'CREDIT_HOLD' ||
                      selectedCustomer.creditTier === 'TIER_C_WATCHLIST') && (
                      <div
                        className={`px-2.5 py-1.5 rounded-lg border flex items-start gap-2 text-[11px] font-semibold ${
                          selectedCustomer.creditHold ||
                          selectedCustomer.creditTier === 'CREDIT_HOLD'
                            ? 'bg-rose-50 border-rose-200 text-rose-700'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          {selectedCustomer.creditHold ||
                          selectedCustomer.creditTier === 'CREDIT_HOLD'
                            ? `CREDIT HOLD: Customer ini sedang ditahan (Score ${selectedCustomer.paymentScore}). Konversi ke Sales Order memerlukan otorisasi Finance/VP.`
                            : `WATCHLIST (${selectedCustomer.creditTier.replace(/_/g, ' ')}): Rata-rata keterlambatan bayar ${selectedCustomer.avgPaymentDelayDays} hari (Score ${selectedCustomer.paymentScore}). Pertimbangkan DP sebelum mobilisasi.`}
                        </span>
                      </div>
                    )}
                  </div>
                )}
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
                  placeholder="Nama PIC Customer"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-start">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 sm:pt-1.5 flex items-center justify-between">
                <span>Project *</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8 space-y-1">
                <input
                  required
                  disabled={isReadOnly}
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. 009 PMC VPA3 Timika"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs font-semibold focus:outline-none focus:border-slate-500"
                />
                <input
                  required
                  disabled={isReadOnly}
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                  placeholder="Lokasi Site Proyek (e.g. Penajam Paser Utara)"
                  className="w-full px-2.5 py-1 rounded-lg border border-slate-200 disabled:bg-slate-50 text-[11px] text-slate-600 focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-4 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Sales Order Reference</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-8">
                {linkedSalesOrder && onOpenSalesOrder ? (
                  <button
                    type="button"
                    onClick={() => onOpenSalesOrder(linkedSalesOrder)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 font-mono text-sm font-extrabold text-sky-700 hover:underline transition-colors"
                  >
                    {linkedSalesOrder.soNo}
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                ) : (
                  <input
                    disabled={isReadOnly}
                    value={salesOrderRef}
                    onChange={(e) => setSalesOrderRef(e.target.value)}
                    placeholder="Diisi otomatis saat convert ke SO (opsional)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs focus:outline-none focus:border-slate-500"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Sales PIC</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <div
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 flex items-center justify-between gap-2"
                  title={resolvedSalesPicEmail || resolvedSalesPicName}
                >
                  <span className="truncate">{resolvedSalesPicName}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 shrink-0">
                    Auto
                  </span>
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
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Quotation Date *</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                {isReadOnly ? (
                  <div className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                    {formatDisplayDate(quotationDate)}
                  </div>
                ) : (
                  <input
                    type="date"
                    required
                    value={quotationDate}
                    onChange={(e) => setQuotationDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-500"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Expiration Date *</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                {isReadOnly ? (
                  <div className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900">
                    {formatDisplayDate(validUntil)}
                  </div>
                ) : (
                  <input
                    type="date"
                    required
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-500"
                  />
                )}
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
                  placeholder="30 Days from BAP invoice issuing date"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs focus:outline-none focus:border-slate-500"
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
                  placeholder="e.g. Lifting Service / Earthwork"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Budget Hours</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <input
                  type="number"
                  min={0}
                  disabled={isReadOnly}
                  value={budgetHours}
                  onChange={(e) => setBudgetHours(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
              <label className="sm:col-span-5 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>Budget (IDR)</span>
                <span className="text-slate-400">:</span>
              </label>
              <div className="sm:col-span-7">
                <input
                  type="number"
                  min={0}
                  disabled={isReadOnly}
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 5-Tab Notebook Navigation */}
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
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.key
                  ? 'border-slate-900 text-slate-900 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Notebook Tab Body */}
        <div className="p-4 sm:p-5">
          {/* TAB 1: EQUIPMENT AND PERIOD */}
          {activeTab === 'equipment_period' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Rincian tipe alat, kapasitas, periode kontrak, dan kebutuhan
                  pendukung lapangan (Rigger, Helper, Steel Plate, Status K3).
                </p>
                {!isReadOnly && (
                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={syncPeriodsToOrderLines}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                      title="Salin daftar alat ini ke Order Lines dengan tarif otomatis dari Reference Rate"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Sync ke Order Lines
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEquipmentPeriods((prev) => [
                          ...prev,
                          buildInitialPeriodRow(prev.length + 1, categories),
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Line
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Seq
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Equipment Type
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Capacity
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Unit Code (Booking)
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Start Date
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Ending Date
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600 text-center">
                        Rigger
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600 text-center">
                        Helper
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600 text-center">
                        Steel Plate
                      </th>
                      <th className="px-3 py-2.5 font-bold text-slate-600">
                        Status
                      </th>
                      {!isReadOnly && <th className="px-2 py-2.5" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {equipmentPeriods.map((row, idx) => (
                      <tr key={`ep-${idx}`} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-bold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 min-w-[160px]">
                          <select
                            disabled={isReadOnly}
                            value={row.categoryId}
                            onChange={(e) => {
                              const nextCatId = e.target.value;
                              const cat = categories.find(
                                (c) => c.id === nextCatId,
                              );
                              const nextCaps =
                                getCapacityOptionsForCategory(nextCatId);
                              updatePeriodRow(idx, {
                                categoryId: nextCatId,
                                equipmentType: cat?.name ?? row.equipmentType,
                                capacity: nextCaps[0] ?? row.capacity,
                              });
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold"
                          >
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 min-w-[110px]">
                          {(() => {
                            const capOptions = getCapacityOptionsForCategory(
                              row.categoryId,
                            );
                            const optionsWithCurrent =
                              row.capacity && !capOptions.includes(row.capacity)
                                ? [row.capacity, ...capOptions]
                                : capOptions;
                            return (
                              <select
                                disabled={isReadOnly}
                                value={row.capacity}
                                onChange={(e) =>
                                  updatePeriodRow(idx, {
                                    capacity: e.target.value,
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold"
                              >
                                <option value="">- Pilih -</option>
                                {optionsWithCurrent.map((cap) => (
                                  <option key={cap} value={cap}>
                                    {cap}
                                  </option>
                                ))}
                              </select>
                            );
                          })()}
                        </td>
                        <td className="px-3 py-2 min-w-[140px]">
                          <button
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => setPickerRowIndex(idx)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                              row.equipmentCode
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            } disabled:opacity-60`}
                          >
                            <CalendarSearch className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {row.equipmentCode || 'Check & Pick'}
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="date"
                            disabled={isReadOnly}
                            value={row.startDate}
                            onChange={(e) =>
                              updatePeriodRow(idx, {
                                startDate: e.target.value,
                              })
                            }
                            className="px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="date"
                            disabled={isReadOnly}
                            value={row.endDate}
                            onChange={(e) =>
                              updatePeriodRow(idx, { endDate: e.target.value })
                            }
                            className="px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 w-20">
                          <input
                            type="number"
                            min={0}
                            disabled={isReadOnly}
                            value={row.rigger}
                            onChange={(e) =>
                              updatePeriodRow(idx, {
                                rigger: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs text-center"
                          />
                        </td>
                        <td className="px-3 py-2 w-20">
                          <input
                            type="number"
                            min={0}
                            disabled={isReadOnly}
                            value={row.helper}
                            onChange={(e) =>
                              updatePeriodRow(idx, {
                                helper: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs text-center"
                          />
                        </td>
                        <td className="px-3 py-2 w-24">
                          <input
                            type="number"
                            min={0}
                            disabled={isReadOnly}
                            value={row.steelPlate}
                            onChange={(e) =>
                              updatePeriodRow(idx, {
                                steelPlate: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs text-center"
                          />
                        </td>
                        <td className="px-3 py-2 w-32">
                          <input
                            disabled={isReadOnly}
                            value={row.status}
                            onChange={(e) =>
                              updatePeriodRow(idx, { status: e.target.value })
                            }
                            placeholder="Depnaker"
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                          />
                        </td>
                        {!isReadOnly && (
                          <td className="px-2 py-2 text-right">
                            {equipmentPeriods.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEquipmentPeriods((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                                className="p-1 rounded-lg text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: ORDER LINES (PRICING, MoM, REFERENCE RATE, DPP & PPN) */}
          {activeTab === 'order_lines' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-bold text-slate-900">
                    1. Equipment Lines
                  </p>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      rentalScheme === 'WET'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}
                  >
                    {rentalScheme}
                  </span>
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        buildInitialOrderLine(categories, rates, products),
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold self-start sm:self-auto"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Equipment Line
                  </button>
                )}
              </div>

              {/* Compact 1-Line Equipment Order Lines Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">
                        Product (Seq)
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">
                        Category
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">
                        Unit
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600">
                        MoM
                      </th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">
                        Qty
                      </th>
                      <th className="px-2 py-2.5 font-bold text-slate-600 text-center">
                        Dur
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">
                        Unit Rate (IDR)
                      </th>
                      <th className="px-2.5 py-2.5 font-bold text-slate-600 text-right">
                        Line Subtotal
                      </th>
                      {!isReadOnly && (
                        <th className="px-2 py-2.5 text-right font-bold text-slate-600">
                          Act
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((row, idx) => {
                      const matchingUnits = fleet.filter(
                        (u) => u.categoryId === row.categoryId,
                      );
                      const matchedProd = products.find(
                        (p) => p.id === row.productId,
                      );
                      const lineSub = calculateQuotationLineSubtotal(row);

                      return (
                        <tr key={row.rowKey} className="hover:bg-slate-50/70">
                          <td className="px-2 py-2 min-w-[175px]">
                            <input
                              disabled={isReadOnly}
                              value={row.productLabel}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  productLabel: e.target.value,
                                })
                              }
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs font-bold text-slate-900"
                            />
                            {matchedProd && (
                              <p className="text-[10px] font-mono text-slate-400 mt-0.5 px-1">
                                CoA {matchedProd.incomeAccountCode}
                              </p>
                            )}
                          </td>
                          <td className="px-2 py-2 min-w-[130px]">
                            <select
                              disabled={isReadOnly}
                              value={row.categoryId}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  categoryId: e.target.value,
                                  equipmentId: '',
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs font-semibold"
                            >
                              {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2 min-w-[125px]">
                            <select
                              disabled={isReadOnly}
                              value={row.equipmentId}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  equipmentId: e.target.value,
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs"
                            >
                              <option value="">Any Unit</option>
                              {matchingUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.code} ({u.capacity || u.model})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2 min-w-[92px]">
                            <select
                              disabled={isReadOnly}
                              value={row.uom}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  uom: e.target.value as BillingUom,
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs font-semibold"
                            >
                              {BILLING_UOMS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-1.5 py-2 w-16">
                            <input
                              type="number"
                              min={0}
                              disabled={isReadOnly}
                              value={row.quantity}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  quantity: Math.max(
                                    0,
                                    Number(e.target.value) || 0,
                                  ),
                                })
                              }
                              className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs text-center"
                            />
                          </td>
                          <td className="px-1.5 py-2 w-16">
                            <input
                              type="number"
                              min={1}
                              disabled={isReadOnly}
                              value={row.duration}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  duration: Number(e.target.value) || 1,
                                })
                              }
                              className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs text-center"
                            />
                          </td>
                          <td className="px-2 py-2 min-w-[120px]">
                            <input
                              type="number"
                              min={0}
                              disabled={isReadOnly}
                              value={row.unitRate}
                              onChange={(e) =>
                                updateOrderRow(idx, {
                                  unitRate: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-xs text-right font-semibold"
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right font-extrabold text-slate-900 whitespace-nowrap">
                            {formatIdr(lineSub)}
                          </td>
                          {!isReadOnly && (
                            <td className="px-2 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveRowIndex(idx);
                                    setRatePanelOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                                  title="Pick Reference Rate"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                                {items.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setItems((prev) =>
                                        prev.filter((_, i) => i !== idx),
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                                    title="Remove line"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 2. Additional Charges Section (Manpower, Mess Operator, Steel Plate, Mob/Demob) */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      2. Additional Charges (Manpower, Mess Operator, Steel Plate, dll.)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Biaya tambahan non-alat yang langsung masuk penagihan tanpa Timesheet alat
                    </p>
                  </div>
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold self-start sm:self-auto"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Charge
                    </button>
                  )}
                </div>

                {charges.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                    Belum ada Additional Charges (Manpower, Mess Operator, Steel Plate). Klik &ldquo;Add Charge&rdquo; jika diperlukan.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 font-bold text-slate-600">Type</th>
                          <th className="px-3 py-2 font-bold text-slate-600">Description</th>
                          <th className="px-3 py-2 font-bold text-slate-600 w-20">Qty</th>
                          <th className="px-3 py-2 font-bold text-slate-600 w-28">Unit</th>
                          <th className="px-3 py-2 font-bold text-slate-600 w-36">Rate (IDR)</th>
                          <th className="px-3 py-2 font-bold text-slate-600 text-right">Subtotal</th>
                          {!isReadOnly && <th className="px-2 py-2" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {charges.map((charge, idx) => (
                          <tr key={`chg-${idx}`}>
                            <td className="px-3 py-2">
                              <select
                                disabled={isReadOnly}
                                value={charge.chargeType}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? {
                                            ...c,
                                            chargeType: e.target
                                              .value as ChargeType,
                                          }
                                        : c,
                                    ),
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold"
                              >
                                {CHARGE_TYPES.map((ct) => (
                                  <option key={ct} value={ct}>
                                    {ct.replace(/_/g, ' ')}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 min-w-[200px]">
                              <input
                                disabled={isReadOnly}
                                value={charge.description}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? { ...c, description: e.target.value }
                                        : c,
                                    ),
                                  )
                                }
                                placeholder="e.g. Sewa Steel Plate 2x6m / Mess Operator"
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min={1}
                                disabled={isReadOnly}
                                value={charge.quantity}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? {
                                            ...c,
                                            quantity: Number(e.target.value) || 1,
                                          }
                                        : c,
                                    ),
                                  )
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                disabled={isReadOnly}
                                value={charge.unitLabel ?? 'Unit'}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? { ...c, unitLabel: e.target.value }
                                        : c,
                                    ),
                                  )
                                }
                                placeholder="Lembar/Bln"
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min={0}
                                disabled={isReadOnly}
                                value={charge.unitRate}
                                onChange={(e) =>
                                  setCharges((prev) =>
                                    prev.map((c, i) =>
                                      i === idx
                                        ? {
                                            ...c,
                                            unitRate: Number(e.target.value) || 0,
                                          }
                                        : c,
                                    ),
                                  )
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs text-right"
                              />
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
                              {formatIdr(calculateQuotationChargeSubtotal(charge))}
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

              {/* Financial Summary Footer */}
              <div className="flex justify-end pt-2">
                <div className="w-full max-w-sm p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Subtotal</span>
                    <span className="font-bold text-slate-900">
                      {formatIdr(totals.subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Diskon (IDR)</span>
                    <input
                      type="number"
                      min={0}
                      disabled={isReadOnly}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(e.target.value)}
                      className="w-36 px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 text-right font-semibold"
                    />
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200">
                    <span className="font-semibold text-slate-700">DPP</span>
                    <span className="font-bold text-slate-900">
                      {formatIdr(totals.dppAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">PPN ({ppnRate}%)</span>
                    <span className="font-semibold text-slate-900">
                      {formatIdr(totals.ppnAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2.5 border-t-2 border-slate-900 text-sm font-extrabold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatIdr(totals.grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: RESPONSIBILITY MATRIX */}
          {activeTab === 'responsibility' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Pembagian tanggung jawab operasional antara Owner (
                  {companySettings.shortName || companySettings.companyName})
                  dan Customer selama masa sewa.
                </p>
                {!isReadOnly && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        responsibilitiesDirtyRef.current = true;
                        const tpl =
                          companySettings.responsibilityTemplates.length > 0
                            ? companySettings.responsibilityTemplates
                            : DEFAULT_QUOTATION_RESPONSIBILITIES;
                        setResponsibilities(tpl.map((r) => ({ ...r })));
                      }}
                      title="Muat ulang default Responsibility dari Company Settings"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Muat Template Company
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        responsibilitiesDirtyRef.current = true;
                        setResponsibilities((prev) => [
                          ...prev,
                          { item: '', borneBy: 'CUSTOMER', notes: '' },
                        ]);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Item
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-bold text-slate-600">
                        Item Tanggung Jawab
                      </th>
                      <th className="px-4 py-2.5 font-bold text-slate-600">
                        Ditanggung Oleh
                      </th>
                      <th className="px-4 py-2.5 font-bold text-slate-600">
                        Keterangan
                      </th>
                      {!isReadOnly && <th className="px-2 py-2.5" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {responsibilities.map((row, idx) => (
                      <tr key={`resp-${idx}`} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 min-w-[220px]">
                          <input
                            disabled={isReadOnly}
                            value={row.item}
                            onChange={(e) => {
                              responsibilitiesDirtyRef.current = true;
                              setResponsibilities((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, item: e.target.value } : r,
                                ),
                              );
                            }}
                            placeholder="Nama item tanggung jawab"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs font-semibold"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                            {(['OWNER', 'CUSTOMER', 'SHARED'] as const).map(
                              (opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={isReadOnly}
                                  onClick={() => {
                                    responsibilitiesDirtyRef.current = true;
                                    setResponsibilities((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              borneBy:
                                                opt as ResponsibilityOwner,
                                            }
                                          : r,
                                      ),
                                    );
                                  }}
                                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-colors ${
                                    row.borneBy === opt
                                      ? 'bg-slate-900 text-white shadow-xs'
                                      : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ),
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 min-w-[220px]">
                          <input
                            disabled={isReadOnly}
                            value={row.notes}
                            onChange={(e) => {
                              responsibilitiesDirtyRef.current = true;
                              setResponsibilities((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, notes: e.target.value }
                                    : r,
                                ),
                              );
                            }}
                            placeholder="Catatan tambahan"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 text-xs"
                          />
                        </td>
                        {!isReadOnly && (
                          <td className="px-2 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                responsibilitiesDirtyRef.current = true;
                                setResponsibilities((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                );
                              }}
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
            </div>
          )}

          {/* TAB 4: CONDITION (TERMS & CONDITIONS) */}
          {activeTab === 'condition' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Syarat &amp; Ketentuan Penawaran (Terms &amp; Conditions)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Otomatis terisi dari Company Settings saat membuat Quotation
                    baru. Anda dapat menyesuaikan khusus untuk penawaran ini.
                  </p>
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      notesDirtyRef.current = true;
                      setNotes(
                        resolveConditionTemplate(
                          companySettings.conditionTemplate,
                          companyDisplayShort,
                        ),
                      );
                    }}
                    title="Muat ulang default Condition dari Company Settings"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Muat Template Company
                  </button>
                )}
              </div>
              <textarea
                rows={12}
                disabled={isReadOnly}
                value={notes}
                onChange={(e) => {
                  notesDirtyRef.current = true;
                  setNotes(e.target.value);
                }}
                placeholder="1. Harga belum termasuk PPN 11%.\n2. Pajak PPh Pasal 23 (2%) atas sewa alat berat dipotong sesuai ketentuan perpajakan Indonesia.\n3. Minimum charge 200 jam/bulan sesuai Reference Rate."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 disabled:bg-slate-50 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-slate-500"
              />
            </div>
          )}

          {/* TAB 5: OTHER INFORMATION (Working Hours, UoM Multiplier & 4 Split Hourly Rates) */}
          {activeTab === 'other_info' && (
            <div className="space-y-6">
              {/* Section 1: Working Hours */}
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
                        Combined Hourly Rate (Otomatis dikunci ke Sales Order & Timesheet)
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

              {/* Section 3: Commercial, Tax & Audit Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-3.5 p-4 rounded-2xl border border-slate-200 bg-white">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Commercial & Tax Settings
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Rental Scheme
                      </label>
                      <select
                        disabled={isReadOnly}
                        value={rentalScheme}
                        onChange={(e) =>
                          setRentalScheme(e.target.value as RentalScheme)
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 text-xs font-semibold"
                      >
                        {RENTAL_SCHEMES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        PPN Rate (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        disabled={isReadOnly}
                        value={ppnRate}
                        onChange={(e) => setPpnRate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Audit & Governance Metadata
                  </p>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Created By</span>
                    <strong className="text-slate-900">
                      {editingQuotation?.createdBy ?? 'Alex Morgan'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Approved By</span>
                  <strong className="text-slate-900">
                    {editingQuotation?.approvedBy ?? '-'}
                  </strong>
                </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Approved At</span>
                    <strong className="text-slate-900">
                      {editingQuotation?.approvedAt
                        ? editingQuotation.approvedAt.slice(0, 10)
                        : '-'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>

        {editingQuotation && (
          <aside
            className={
              qtHasWorkflow
                ? 'lg:col-span-4 lg:sticky lg:top-4 self-start'
                : 'hidden'
            }
          >
            <ApprovalWorkflowPanel
              module="QUOTATION"
              documentId={editingQuotation.id}
              documentStatus={editingQuotation.status}
              initialState={editingQuotation.approvalState}
              initialMatrixActive={initialMatrixActive}
              variant="vertical"
              canSubmit={
                editingQuotation.status === 'DRAFT' ||
                editingQuotation.status === 'REJECTED' ||
                editingQuotation.status === 'PENDING_APPROVAL'
              }
              submitLabel="Submit Quotation Approval"
              onStateLoaded={(s) => {
                setQtMatrixActive(s.matrixActive);
                setQtHasWorkflow(s.matrixActive || Boolean(s.activeRequest));
              }}
              onWorkflowChanged={onApprovalChanged}
            />
          </aside>
        )}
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
          onSelectUnit={(unit, softBook) =>
            void handleUnitPicked(unit, softBook)
          }
        />
      )}
    </section>
  );
}
