'use client';

import {
  calculateMobDemobSplitAmount,
  RETURN_CONDITIONS,
  type CreateDeliveryOrderPayload,
  type DeliverOrderPayload,
  type DeliveryOrderDto,
  type DryRentalBilledRange,
  type EquipmentDto,
  type InvoiceDto,
  type ReturnCondition,
  type ReturnOrderPayload,
  type SalesOrderDto,
} from '@apexfleet/shared-types';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ExternalLink,
  Info,
  RotateCcw,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { ApprovalWorkflowPanel } from '@/components/approvals/ApprovalWorkflowPanel';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/SearchableSelect';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

interface CreateDoModalProps {
  open: boolean;
  salesOrders: SalesOrderDto[];
  fleet: EquipmentDto[];
  deliveryOrders: DeliveryOrderDto[];
  initialSalesOrderId?: string | null;
  initialSequenceNo?: number | null;
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateDeliveryOrderPayload) => Promise<void>;
}

/**
 * 2-Column Enterprise DO Modal mirroring DO05545 layout with:
 * - SearchableSelect (typing search engine) for Order Reference, Ordered Equipment, & Equipment Number
 * - Smart Cascading Filter: SO -> Equipment & Period -> Ready/Available + Booked units in same Category
 * - Live "Overlapping Delivery" guard & Unit Swap auto-release notice before submit
 */
export function CreateDeliveryOrderModal({
  open,
  salesOrders,
  fleet,
  deliveryOrders,
  initialSalesOrderId = null,
  initialSequenceNo = null,
  submitting,
  onClose,
  onCreate,
}: CreateDoModalProps) {
  const eligibleSos = useMemo(
    () =>
      salesOrders.filter(
        (s) => s.status === 'CONFIRMED' || s.status === 'ACTIVE',
      ),
    [salesOrders],
  );
  const [salesOrderId, setSalesOrderId] = useState('');
  const [sequenceNo, setSequenceNo] = useState('');
  const [orderedEquipment, setOrderedEquipment] = useState('');
  const [equipmentId, setEquipmentId] = useState('');
  const [sourceLocation, setSourceLocation] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [riggerCount, setRiggerCount] = useState('0');
  const [helperCount, setHelperCount] = useState('0');
  const [steelPlateCount, setSteelPlateCount] = useState('0');
  const [driverName, setDriverName] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [chargeMobOnDelivery, setChargeMobOnDelivery] = useState(false);
  const [mobSplitPct, setMobSplitPct] = useState('50');
  const [chargeDemobOnReturn, setChargeDemobOnReturn] = useState(false);
  const [demobSplitPct, setDemobSplitPct] = useState('50');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedSo = useMemo(
    () => eligibleSos.find((s) => s.id === salesOrderId) ?? null,
    [eligibleSos, salesOrderId],
  );

  // Set of equipmentIds currently on-site (DELIVERED and not yet RETURNED)
  const unreturnedDeliveredEqIds = useMemo(
    () =>
      new Set(
        deliveryOrders
          .filter((d) => d.status === 'DELIVERED')
          .map((d) => d.equipmentId),
      ),
    [deliveryOrders],
  );

  const selectedPeriod = useMemo(() => {
    if (!selectedSo || !sequenceNo) return null;
    const seqNum = Number(sequenceNo);
    if (!seqNum) return null;
    return (
      selectedSo.equipmentPeriods.find((p) => p.sequence === seqNum) ??
      selectedSo.equipmentPeriods[seqNum - 1] ??
      null
    );
  }, [selectedSo, sequenceNo]);

  // Filtered Equipment Number options: same Category + AVAILABLE (or booked for this SO), excluding UNDER_REPAIR & unreturned DELIVERED
  const filteredEquipmentOptions = useMemo<SearchableSelectOption[]>(() => {
    const bookedEqId = selectedPeriod?.equipmentId ?? '';
    const targetCategoryId = selectedPeriod?.categoryId ?? '';
    const targetCategoryName = (
      selectedPeriod?.equipmentType ?? ''
    ).toLowerCase();

    const eligibleUnits = fleet.filter((u) => {
      if (u.status === 'UNDER_REPAIR') return false;
      if (unreturnedDeliveredEqIds.has(u.id)) return false;

      const isBookedForThisSo = bookedEqId && u.id === bookedEqId;
      const matchesCategory =
        (!targetCategoryId && !targetCategoryName) ||
        (targetCategoryId && u.categoryId === targetCategoryId) ||
        (targetCategoryName && u.category.toLowerCase() === targetCategoryName);

      if (!matchesCategory && !isBookedForThisSo) return false;
      return u.status === 'AVAILABLE' || isBookedForThisSo;
    });

    return eligibleUnits
      .sort((a, b) => {
        if (a.id === bookedEqId) return -1;
        if (b.id === bookedEqId) return 1;
        return a.code.localeCompare(b.code);
      })
      .map((u) => {
        const isBooked = bookedEqId && u.id === bookedEqId;
        return {
          value: u.id,
          label: `${u.code} / ${u.model}`,
          sublabel: `${u.category}${u.capacity ? ` · ${u.capacity}` : ''} · ${u.location}`,
          badge: isBooked ? 'Booked for SO' : u.capacity || 'READY',
          badgeTone: isBooked ? 'sky' : 'emerald',
          searchText: `${u.code} ${u.model} ${u.category} ${u.capacity} ${u.location}`,
        };
      });
  }, [fleet, selectedPeriod, unreturnedDeliveredEqIds]);

  const soOptions = useMemo<SearchableSelectOption[]>(
    () =>
      eligibleSos.map((so) => ({
        value: so.id,
        label: so.soNo,
        sublabel: `${so.customerName} · ${so.projectName}`,
        badge: so.rentalScheme,
        badgeTone: so.rentalScheme === 'WET' ? 'emerald' : 'sky',
        searchText: `${so.soNo} ${so.customerName} ${so.projectName}`,
      })),
    [eligibleSos],
  );

  const orderedEquipmentOptions = useMemo<SearchableSelectOption[]>(() => {
    if (!selectedSo) return [];
    const periods = selectedSo.equipmentPeriods;
    if (periods.length === 0) {
      return [
        {
          value: '1',
          label: '1. Equipment Rental',
          sublabel: 'Default sequence',
        },
      ];
    }
    return periods.map((p, idx) => {
      const seq = p.sequence || idx + 1;
      const label = `${seq}. ${p.equipmentType} ${p.capacity}`.trim();
      return {
        value: String(seq),
        label,
        sublabel: `${formatDisplayDate(p.startDate)} s.d ${formatDisplayDate(p.endDate)}${p.equipmentCode ? ` · Booked: ${p.equipmentCode}` : ''}`,
        badge: p.equipmentCode ? 'Booked' : p.capacity || `#${seq}`,
        badgeTone: p.equipmentCode ? 'sky' : 'slate',
        searchText: `${seq} ${p.equipmentType} ${p.capacity} ${p.equipmentCode ?? ''}`,
      };
    });
  }, [selectedSo]);

  // Live "Overlapping Delivery" check in UI before submit
  const overlapWarning = useMemo(() => {
    if (!equipmentId) return null;
    const reqStart = startDate || deliveryDate;
    const reqEnd = endDate || reqStart;
    for (const other of deliveryOrders) {
      if (other.equipmentId !== equipmentId) continue;
      if (other.status === 'DELIVERED') {
        return `Overlapping Delivery: Unit ${other.equipmentCode} masih aktif dikirim pada ${other.doNo} (belum RETURNED). Selesaikan Return In terlebih dahulu atau pilih unit lain.`;
      }
      if (other.status === 'DRAFT' && reqStart) {
        const otherStart = other.startDate || other.deliveryDate;
        const otherEnd = other.endDate || otherStart;
        if (
          otherStart &&
          otherEnd &&
          reqStart <= otherEnd &&
          (reqEnd || reqStart) >= otherStart
        ) {
          return `Overlapping Delivery: Jadwal unit ${other.equipmentCode} bentrok dengan ${other.doNo} (${formatDisplayDate(otherStart)} s.d ${formatDisplayDate(otherEnd)}, status PENDING DISPATCH).`;
        }
      }
    }
    return null;
  }, [equipmentId, deliveryOrders, startDate, endDate, deliveryDate]);

  function applyPeriodSelection(so: SalesOrderDto, seq: number) {
    const period =
      so.equipmentPeriods.find((p) => p.sequence === seq) ??
      so.equipmentPeriods[seq - 1];

    const bookedEqId = period?.equipmentId ?? '';
    const bookedUnit = bookedEqId
      ? fleet.find(
          (f) =>
            f.id === bookedEqId &&
            f.status !== 'UNDER_REPAIR' &&
            !unreturnedDeliveredEqIds.has(f.id),
        )
      : undefined;

    setSequenceNo(String(seq));
    setOrderedEquipment(
      period
        ? `${seq}. ${period.equipmentType} ${period.capacity}`.trim()
        : `${seq}. Equipment Rental`,
    );
    // Only auto-fill Equipment Number when booked from Quotation/SO
    setEquipmentId(bookedUnit?.id ?? '');
    setSourceLocation(bookedUnit?.location || 'Jakarta Main Yard');
    setStartDate(period?.startDate ?? '');
    setEndDate(period?.endDate ?? '');
    setRiggerCount(String(period?.rigger ?? 0));
    setHelperCount(String(period?.helper ?? 0));
    setSteelPlateCount(String(period?.steelPlate ?? 0));
  }

  function handleSelectSo(nextSoId: string) {
    setSalesOrderId(nextSoId);
    const nextSo = eligibleSos.find((s) => s.id === nextSoId);
    if (!nextSo) {
      setSequenceNo('');
      setOrderedEquipment('');
      setEquipmentId('');
      setSourceLocation('');
      setSiteLocation('');
      setDeliveryDate('');
      setStartDate('');
      setEndDate('');
      setRiggerCount('0');
      setHelperCount('0');
      setSteelPlateCount('0');
      setChargeMobOnDelivery(false);
      setChargeDemobOnReturn(false);
      return;
    }

    const hasMobDemob =
      nextSo.items.some(
        (it) =>
          it.mobDemobFee > 0 ||
          (it.productLabel ?? '').toLowerCase().includes('mob'),
      ) || nextSo.charges.some((c) => c.chargeType === 'MOB_DEMOB');

    setSiteLocation(nextSo.siteLocation);
    setSourceLocation('Jakarta Main Yard');
    setDeliveryDate(new Date().toISOString().slice(0, 10));
    setChargeMobOnDelivery(hasMobDemob);
    setChargeDemobOnReturn(hasMobDemob);
    setMobSplitPct('50');
    setDemobSplitPct('50');

    // If SO has exactly 1 equipment line AND it was booked in Quotation -> auto-fill everything!
    // Otherwise leave Ordered Equipment & Equipment Number blank for user selection.
    if (
      nextSo.equipmentPeriods.length === 1 &&
      Boolean(nextSo.equipmentPeriods[0]?.equipmentId)
    ) {
      applyPeriodSelection(nextSo, nextSo.equipmentPeriods[0].sequence || 1);
    } else {
      setSequenceNo('');
      setOrderedEquipment('');
      setEquipmentId('');
      setStartDate('');
      setEndDate('');
      setRiggerCount('0');
      setHelperCount('0');
      setSteelPlateCount('0');
    }
  }

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setDriverName('');
    setOperatorName('');

    if (initialSalesOrderId) {
      const targetSo = eligibleSos.find((s) => s.id === initialSalesOrderId);
      if (targetSo) {
        const hasMobDemob =
          targetSo.items.some(
            (it) =>
              it.mobDemobFee > 0 ||
              (it.productLabel ?? '').toLowerCase().includes('mob'),
          ) || targetSo.charges.some((c) => c.chargeType === 'MOB_DEMOB');
        setSalesOrderId(targetSo.id);
        setSiteLocation(targetSo.siteLocation);
        setSourceLocation('Jakarta Main Yard');
        setDeliveryDate(new Date().toISOString().slice(0, 10));
        setChargeMobOnDelivery(hasMobDemob);
        setChargeDemobOnReturn(hasMobDemob);
        setMobSplitPct('50');
        setDemobSplitPct('50');
        applyPeriodSelection(targetSo, initialSequenceNo || 1);
        return;
      }
    }

    // Start completely blank until user picks Order Reference (SO)
    setSalesOrderId('');
    setSequenceNo('');
    setOrderedEquipment('');
    setEquipmentId('');
    setSourceLocation('');
    setSiteLocation('');
    setDeliveryDate('');
    setStartDate('');
    setEndDate('');
    setRiggerCount('0');
    setHelperCount('0');
    setSteelPlateCount('0');
    setChargeMobOnDelivery(false);
    setMobSplitPct('50');
    setChargeDemobOnReturn(false);
    setDemobSplitPct('50');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSalesOrderId, initialSequenceNo]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    if (!salesOrderId) {
      setErrorMsg('Pilih Order Reference (Sales Order) terlebih dahulu.');
      return;
    }
    if (!sequenceNo) {
      setErrorMsg('Pilih Ordered Equipment terlebih dahulu.');
      return;
    }
    if (!equipmentId) {
      setErrorMsg('Pilih Equipment Number yang tersedia terlebih dahulu.');
      return;
    }
    if (overlapWarning) {
      setErrorMsg(overlapWarning);
      return;
    }
    try {
      await onCreate({
        salesOrderId,
        equipmentId,
        sequenceNo: Number(sequenceNo) || 1,
        orderedEquipment: orderedEquipment.trim(),
        sourceLocation: sourceLocation.trim(),
        siteLocation: siteLocation.trim() || selectedSo?.siteLocation,
        deliveryDate: deliveryDate || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        riggerCount: Number(riggerCount) || 0,
        helperCount: Number(helperCount) || 0,
        steelPlateCount: Number(steelPlateCount) || 0,
        driverName: driverName.trim(),
        operatorName: operatorName.trim(),
        chargeMobOnDelivery,
        mobSplitPct: Number(mobSplitPct) || 0,
        chargeDemobOnReturn,
        demobSplitPct: Number(demobSplitPct) || 0,
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal membuat Delivery Order.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-20">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Delivery Order · Auto-Number DO00001
            </p>
            <h2 className="text-lg font-extrabold text-slate-900">
              Create Delivery Order (Mobilization)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {selectedPeriod?.conflictNote && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{selectedPeriod.conflictNote}</span>
            </div>
          )}

          {selectedPeriod?.equipmentId &&
            equipmentId &&
            selectedPeriod.equipmentId !== equipmentId && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600" />
                <span>
                  <strong>Unit Swap:</strong> Marketing sebelumnya merekomendasikan{' '}
                  <strong>{selectedPeriod.equipmentCode}</strong>. Saat DO ini
                  dibuat, Hard Booking lama pada {selectedPeriod.equipmentCode}{' '}
                  otomatis dilepas kembali ke Booking Calendar.
                </span>
              </div>
            )}

          {overlapWarning && !errorMsg && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{overlapWarning}</span>
            </div>
          )}

          {eligibleSos.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              Belum ada Sales Order berstatus <strong>CONFIRMED / ACTIVE</strong>.
              Lakukan <strong>Confirm SO</strong> terlebih dahulu agar kontrak
              masuk ke antrean pembuatan DO oleh tim Asset/Operations.
            </div>
          ) : (
            <>
              {/* Clean 2-Column DO05545 Layout (Aligned Colons + Cascading Searchable Dropdowns) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-xs">
                {/* LEFT COLUMN */}
                <div className="space-y-3 min-w-0">
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>To (Customer)</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <p className="col-span-7 font-bold text-slate-900 truncate">
                      {selectedSo?.customerName ?? '-'}
                    </p>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Order Reference *</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <div className="col-span-7 min-w-0">
                      <SearchableSelect
                        value={salesOrderId}
                        options={soOptions}
                        placeholder="Pilih Sales Order..."
                        searchPlaceholder="Ketik No. SO / Customer / Proyek..."
                        onChange={(nextId) => handleSelectSo(nextId)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Ordered Equipment *</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <div className="col-span-7 min-w-0">
                      <SearchableSelect
                        value={sequenceNo}
                        options={orderedEquipmentOptions}
                        placeholder={
                          selectedSo
                            ? 'Pilih alat dari SO...'
                            : 'Pilih Order Reference dulu...'
                        }
                        searchPlaceholder="Ketik tipe / kapasitas alat..."
                        emptyText="Pilih Order Reference (SO) terlebih dahulu."
                        onChange={(nextSeq) => {
                          if (!selectedSo) return;
                          applyPeriodSelection(
                            selectedSo,
                            Number(nextSeq) || 1,
                          );
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Equipment Number *</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <div className="col-span-7 min-w-0">
                      <SearchableSelect
                        value={equipmentId}
                        options={filteredEquipmentOptions}
                        placeholder={
                          sequenceNo
                            ? 'Pilih unit ready...'
                            : 'Pilih Ordered Equipment dulu...'
                        }
                        searchPlaceholder="Ketik kode / model / lokasi unit..."
                        emptyText="Tidak ada unit AVAILABLE di kategori ini."
                        onChange={(nextEqId) => {
                          setEquipmentId(nextEqId);
                          const unit = fleet.find((f) => f.id === nextEqId);
                          if (unit) setSourceLocation(unit.location);
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2 pt-1">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Charge option</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <div className="col-span-7 flex items-center gap-2 min-w-0">
                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chargeMobOnDelivery}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setChargeMobOnDelivery(checked);
                            setChargeDemobOnReturn(checked);
                          }}
                          className="rounded border-slate-300"
                        />
                        Mob {mobSplitPct}% / Demob {demobSplitPct}%
                      </label>
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN */}
                <div className="space-y-3 min-w-0">
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Project</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <p className="col-span-7 font-semibold text-slate-900 truncate">
                      {selectedSo?.projectName ?? '-'}
                    </p>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Source Location</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <input
                      value={sourceLocation}
                      onChange={(e) => setSourceLocation(e.target.value)}
                      placeholder="CMC Yard / Jakarta Main Yard"
                      className="col-span-7 w-full min-w-0 px-3 py-1.5 rounded-xl border border-slate-200"
                    />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Delivery Location</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <input
                      value={siteLocation}
                      onChange={(e) => setSiteLocation(e.target.value)}
                      placeholder="Lokasi Site Proyek"
                      className="col-span-7 w-full min-w-0 px-3 py-1.5 rounded-xl border border-slate-200"
                    />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Delivery Date</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <input
                      type="date"
                      value={deliveryDate}
                      onChange={(e) => setDeliveryDate(e.target.value)}
                      className="col-span-7 w-full min-w-0 px-3 py-1.5 rounded-xl border border-slate-200"
                    />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>Start Date</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="col-span-7 w-full min-w-0 px-3 py-1.5 rounded-xl border border-slate-200"
                    />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-5 font-bold text-slate-700 flex items-center justify-between">
                      <span>End Date</span>
                      <span className="text-slate-400">:</span>
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="col-span-7 w-full min-w-0 px-3 py-1.5 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Strip: Rigger / Helper / Steel Plate + Driver / Operator */}
              <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Rigger
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={riggerCount}
                    onChange={(e) => setRiggerCount(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Helper
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={helperCount}
                    onChange={(e) => setHelperCount(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Steel Plate
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={steelPlateCount}
                    onChange={(e) => setSteelPlateCount(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Driver / Trailer
                  </label>
                  <input
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Supir"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    Operator SIO
                  </label>
                  <input
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Operator"
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            {eligibleSos.length > 0 && (
              <button
                type="submit"
                disabled={submitting || Boolean(overlapWarning)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {submitting ? 'Creating...' : 'Create DO Draft'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

interface DetailDoModalProps {
  target: DeliveryOrderDto | null;
  invoices?: InvoiceDto[];
  onClose: () => void;
  onOpenDeliver: (item: DeliveryOrderDto) => void;
  onOpenReturn: (item: DeliveryOrderDto) => void;
  onOpenInvoice?: (invoice: InvoiceDto) => void;
  onApprovalChanged?: () => Promise<void> | void;
}

/**
 * Clean Read-Only 2-Column Detail Modal matching DO05545 screenshot verbatim.
 */
export function DeliveryOrderDetailModal({
  target,
  invoices = [],
  onClose,
  onOpenDeliver,
  onOpenReturn,
  onOpenInvoice,
  onApprovalChanged,
}: DetailDoModalProps) {
  const computeDoMatrixLocked = (doItem: DeliveryOrderDto | null) =>
    Boolean(
      doItem?.approvalState?.matrixActive &&
        doItem.approvalState.activeRequest?.status !== 'APPROVED',
    );
  const [doMatrixLocked, setDoMatrixLocked] = useState<boolean>(() =>
    computeDoMatrixLocked(target),
  );

  useEffect(() => {
    setDoMatrixLocked(computeDoMatrixLocked(target));
  }, [target]);
  const dryBilledRanges = useMemo<DryRentalBilledRange[]>(() => {
    if (!target || target.rentalScheme !== 'DRY') return [];
    const ranges: DryRentalBilledRange[] = [];
    for (const inv of invoices) {
      if (inv.status === 'VOID') continue;
      for (const line of inv.lines) {
        if (
          line.sourceType === 'FIXED_CONTRACT' &&
          line.sourceId === target.id &&
          line.periodStart &&
          line.periodEnd
        ) {
          ranges.push({
            invoiceId: inv.id,
            invoiceNo: inv.invoiceNo,
            status: inv.status,
            periodStart: line.periodStart,
            periodEnd: line.periodEnd,
            amount: line.lineSubtotal,
          });
        }
      }
    }
    return ranges.sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  }, [target, invoices]);

  if (!target || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Delivery Order Document · {target.rentalScheme} RENTAL · {target.status}
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {target.doNo}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-xs">
          {/* Exact 2-Column DO05545 Layout with Aligned Colons & DD MMM YYYY Dates */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2">
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>To</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-bold text-sky-700">
                  {target.customerName}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Order Reference</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-mono text-sm font-extrabold text-sky-700">
                  {target.salesOrderNo}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Ordered Equipment</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-semibold text-sky-700">
                  {target.orderedEquipment}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Equipment Number</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-semibold text-sky-700">
                  {target.equipmentCode} / {target.equipmentModel}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Charge option</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 inline-flex items-center gap-2 font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    readOnly
                    checked={
                      target.chargeMobOnDelivery || target.chargeDemobOnReturn
                    }
                    className="rounded border-slate-300"
                  />
                  {target.chargeMobOnDelivery || target.chargeDemobOnReturn
                    ? `Active (Mob ${target.mobSplitPct}% / Demob ${target.demobSplitPct}%)`
                    : 'Not Charged'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Sales PIC</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span
                  className="col-span-7 font-bold text-slate-900"
                  title={target.salesPicEmail || target.salesPicName}
                >
                  {target.salesPicName || 'Unassigned'}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Project</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-semibold text-sky-700">
                  {target.projectName}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Source Location</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-medium text-slate-900">
                  {target.sourceLocation}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Delivery Location</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-medium text-slate-900">
                  {target.deliveryLocation}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Delivery Date</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {formatDisplayDate(target.deliveryDate, 'Belum dikirim')}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>Start Date</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {formatDisplayDate(target.startDate)}
                </span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-5 font-bold text-slate-600 flex justify-between">
                  <span>End Date</span>
                  <span className="text-slate-400">:</span>
                </span>
                <span className="col-span-7 font-semibold text-slate-900">
                  {formatDisplayDate(target.endDate)}
                </span>
              </div>
            </div>
          </div>

          {/* Support Crew & Mob/Demob Recognition Summary */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Rigger
                </p>
                <p className="text-base font-extrabold text-slate-900">
                  {target.riggerCount}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Helper
                </p>
                <p className="text-base font-extrabold text-slate-900">
                  {target.helperCount}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Steel Plate
                </p>
                <p className="text-base font-extrabold text-slate-900">
                  {target.steelPlateCount}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1">
              <div className="flex justify-between">
                <span className="text-emerald-800 font-semibold">
                  Mob/Demob Contract (CoA {target.incomeAccountCode})
                </span>
                <strong className="text-emerald-950">
                  {formatIdr(target.mobDemobContractAmount)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-700">
                  Recognized Mob / Demob
                </span>
                <strong className="text-emerald-900">
                  {formatIdr(target.recognizedMobAmount)} /{' '}
                  {formatIdr(target.recognizedDemobAmount)}
                </strong>
              </div>
            </div>
          </div>

          {target.rentalScheme === 'DRY' && (
            <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2.5">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sky-950">
                    Skema DRY Rental — Penagihan Langsung via Sales Invoice
                  </p>
                  <p className="text-[11px] text-sky-800 mt-0.5">
                    DO kontrak DRY tidak memerlukan Timesheet. Setelah berstatus{' '}
                    <strong>DELIVERED / RETURNED</strong>, penagihan sewa
                    bulanan atau prorata dilakukan langsung di menu{' '}
                    <strong>Sales Invoices</strong>.
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-sky-200/80 space-y-1.5">
                <p className="text-[11px] font-bold text-sky-900 flex items-center gap-1.5">
                  <CalendarRange className="w-3.5 h-3.5 text-sky-600" />
                  Riwayat Periode Sudah Ditagihkan ({dryBilledRanges.length})
                </p>
                {dryBilledRanges.length === 0 ? (
                  <p className="text-[11px] text-sky-700/80 italic">
                    Belum ada periode sewa DRY yang ditagihkan untuk DO ini.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {dryBilledRanges.map((r, idx) => {
                      const matchedInv = invoices.find(
                        (inv) => inv.id === r.invoiceId,
                      );
                      return (
                        <div
                          key={`${r.invoiceId}-${idx}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-sky-200/80 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="font-semibold text-slate-800">
                              {formatDisplayDate(r.periodStart)} –{' '}
                              {formatDisplayDate(r.periodEnd)}
                            </span>
                            {matchedInv && onOpenInvoice ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenInvoice(matchedInv);
                                }}
                                className="inline-flex items-center gap-1 font-mono font-bold text-sky-700 hover:text-sky-900 hover:underline"
                              >
                                {r.invoiceNo}
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            ) : (
                              <span className="font-mono font-bold text-sky-700">
                                {r.invoiceNo}
                              </span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                                r.status === 'DRAFT'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                          <strong className="text-slate-900 shrink-0 font-mono">
                            {formatIdr(r.amount)}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <ApprovalWorkflowPanel
            module="DELIVERY_ORDER"
            documentId={target.id}
            documentStatus={target.status}
            initialState={target.approvalState}
            initialMatrixActive={Boolean(target.approvalState?.matrixActive)}
            canSubmit={target.status === 'DRAFT'}
            submitLabel="Submit Dispatch Approval"
            onStateLoaded={(s) =>
              setDoMatrixLocked(
                s.matrixActive && s.activeRequest?.status !== 'APPROVED',
              )
            }
            onWorkflowChanged={onApprovalChanged}
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Close
            </button>
            {target.status === 'DRAFT' && (
              <button
                type="button"
                disabled={doMatrixLocked}
                title={
                  doMatrixLocked
                    ? 'Selesaikan Approval Matrix DO terlebih dahulu sebelum Mark Delivered'
                    : 'Konfirmasi pengiriman alat'
                }
                onClick={() => {
                  onClose();
                  onOpenDeliver(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
              >
                <Truck className="w-3.5 h-3.5" />
                {doMatrixLocked ? 'Menunggu Approval DO' : 'Mark Delivered'}
              </button>
            )}
            {target.status === 'DELIVERED' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReturn(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Process Return In
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface DeliverModalProps {
  target: DeliveryOrderDto | null;
  submitting: boolean;
  onClose: () => void;
  onConfirmDeliver: (id: string, payload: DeliverOrderPayload) => Promise<void>;
}

export function DeliverOrderModal({
  target,
  submitting,
  onClose,
  onConfirmDeliver,
}: DeliverModalProps) {
  const [deliveryDate, setDeliveryDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sourceLocation, setSourceLocation] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [hmStart, setHmStart] = useState('0');
  const [bastOutNo, setBastOutNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [chargeMobOnDelivery, setChargeMobOnDelivery] = useState(true);
  const [mobSplitPct, setMobSplitPct] = useState('50');
  const [chargeDemobOnReturn, setChargeDemobOnReturn] = useState(true);
  const [demobSplitPct, setDemobSplitPct] = useState('50');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setErrorMsg(null);
    const today = new Date().toISOString().slice(0, 10);
    setDeliveryDate(target.deliveryDate || today);
    setStartDate(target.startDate || today);
    setEndDate(target.endDate || '');
    setSourceLocation(target.sourceLocation || 'Jakarta Main Yard');
    setSiteLocation(target.deliveryLocation || '');
    setHmStart(String(target.hmStart));
    setBastOutNo(`BAST-OUT-${target.doNo.slice(-5)}`);
    setDriverName(target.driverName);
    setOperatorName(target.operatorName);
    setChargeMobOnDelivery(target.chargeMobOnDelivery);
    setMobSplitPct(String(target.mobSplitPct));
    setChargeDemobOnReturn(target.chargeDemobOnReturn);
    setDemobSplitPct(String(target.demobSplitPct));
  }, [target]);

  if (!target) return null;

  const isSiaExpired = target.equipmentSiaExpiry < deliveryDate;
  const previewMobRevenue = calculateMobDemobSplitAmount(
    target.mobDemobContractAmount,
    chargeMobOnDelivery,
    Number(mobSplitPct) || 0,
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    setErrorMsg(null);
    try {
      await onConfirmDeliver(target.id, {
        deliveryDate,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sourceLocation: sourceLocation.trim(),
        siteLocation: siteLocation.trim(),
        hmStart: Number(hmStart) || 0,
        bastOutNo: bastOutNo.trim(),
        driverName: driverName.trim(),
        operatorName: operatorName.trim(),
        chargeMobOnDelivery,
        mobSplitPct: Number(mobSplitPct) || 0,
        chargeDemobOnReturn,
        demobSplitPct: Number(demobSplitPct) || 0,
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal memproses Delivery.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-600" />
              Mark Delivered — {target.doNo}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {target.orderedEquipment} · {target.equipmentCode} (
              {target.customerName})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {isSiaExpired && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <p className="font-bold">K3 Hard-Gate Warning: SIA Expired!</p>
                <p className="mt-0.5">
                  SIA unit {target.equipmentCode} berakhir pada{' '}
                  <strong>{target.equipmentSiaExpiry}</strong>. Perpanjang SIA
                  terlebih dahulu sebelum pengiriman.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Source Location
              </label>
              <input
                value={sourceLocation}
                onChange={(e) => setSourceLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Delivery Location
              </label>
              <input
                value={siteLocation}
                onChange={(e) => setSiteLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Delivery Date *
              </label>
              <input
                type="date"
                required
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Start Date (Timesheet)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                End Date (Timesheet)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                HM Awal *
              </label>
              <input
                type="number"
                min={0}
                required
                value={hmStart}
                onChange={(e) => setHmStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                BAST Out No *
              </label>
              <input
                required
                value={bastOutNo}
                onChange={(e) => setBastOutNo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Driver
              </label>
              <input
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Operator SIO
              </label>
              <input
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          {/* Charge Option — PSAK 72 Live Preview */}
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-950">
                Charge Option — Mob/Demob (CoA {target.incomeAccountCode})
              </span>
              <span className="font-extrabold text-emerald-900">
                Kontrak: {formatIdr(target.mobDemobContractAmount)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={chargeMobOnDelivery}
                    onChange={(e) => setChargeMobOnDelivery(e.target.checked)}
                  />
                  Charge Mobilization (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!chargeMobOnDelivery}
                  value={mobSplitPct}
                  onChange={(e) => setMobSplitPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={chargeDemobOnReturn}
                    onChange={(e) => setChargeDemobOnReturn(e.target.checked)}
                  />
                  Charge Demob nanti (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!chargeDemobOnReturn}
                  value={demobSplitPct}
                  onChange={(e) => setDemobSplitPct(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-bold"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between">
              <span className="text-emerald-800 font-semibold">
                Diakui Sah Saat Delivered (Billable Milestone):
              </span>
              <span className="text-sm font-extrabold text-emerald-900">
                {formatIdr(previewMobRevenue)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submitting ? 'Processing...' : 'Confirm Delivered'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ReturnModalProps {
  target: DeliveryOrderDto | null;
  submitting: boolean;
  onClose: () => void;
  onConfirmReturn: (id: string, payload: ReturnOrderPayload) => Promise<void>;
}

export function ReturnOrderModal({
  target,
  submitting,
  onClose,
  onConfirmReturn,
}: ReturnModalProps) {
  const [returnDate, setReturnDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [hmEnd, setHmEnd] = useState('0');
  const [bastInNo, setBastInNo] = useState('');
  const [returnCondition, setReturnCondition] =
    useState<ReturnCondition>('GOOD');
  const [returnNotes, setReturnNotes] = useState('');
  const [chargeDemobOnReturn, setChargeDemobOnReturn] = useState(true);
  const [demobSplitPct, setDemobSplitPct] = useState('50');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setErrorMsg(null);
    setReturnDate(new Date().toISOString().slice(0, 10));
    setHmEnd(String(target.hmStart + 170));
    setBastInNo(`BAST-IN-${target.doNo.slice(-5)}`);
    setReturnCondition('GOOD');
    setReturnNotes('');
    setChargeDemobOnReturn(target.chargeDemobOnReturn);
    setDemobSplitPct(String(target.demobSplitPct));
  }, [target]);

  if (!target) return null;

  const previewDemobRevenue = calculateMobDemobSplitAmount(
    target.mobDemobContractAmount,
    chargeDemobOnReturn,
    Number(demobSplitPct) || 0,
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!target) return;
    setErrorMsg(null);
    try {
      await onConfirmReturn(target.id, {
        returnDate,
        hmEnd: Number(hmEnd) || 0,
        bastInNo: bastInNo.trim(),
        returnCondition,
        returnNotes: returnNotes.trim(),
        chargeDemobOnReturn,
        demobSplitPct: Number(demobSplitPct) || 0,
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal memproses Return In.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-sky-600" />
              Process Return In (Demobilization) — {target.doNo}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {target.equipmentCode} · HM Awal: {target.hmStart}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Return Date *
              </label>
              <input
                type="date"
                required
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                HM Akhir *
              </label>
              <input
                type="number"
                min={target.hmStart}
                required
                value={hmEnd}
                onChange={(e) => setHmEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                BAST In No *
              </label>
              <input
                required
                value={bastInNo}
                onChange={(e) => setBastInNo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Kondisi Unit Saat Kembali *
            </label>
            <select
              value={returnCondition}
              onChange={(e) =>
                setReturnCondition(e.target.value as ReturnCondition)
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
            >
              {RETURN_CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond === 'GOOD'
                    ? 'GOOD — Kembali ke Yard (Status → AVAILABLE)'
                    : 'NEEDS REPAIR — Masuk Workshop (Status → UNDER_REPAIR)'}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sky-950">
                Demobilization Revenue Recognition (CoA{' '}
                {target.incomeAccountCode})
              </span>
              <span className="font-semibold text-sky-800">
                Mob Sudah Diakui: {formatIdr(target.recognizedMobAmount)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 font-semibold text-sky-900">
                <input
                  type="checkbox"
                  checked={chargeDemobOnReturn}
                  onChange={(e) => setChargeDemobOnReturn(e.target.checked)}
                />
                Charge Demobilization (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!chargeDemobOnReturn}
                value={demobSplitPct}
                onChange={(e) => setDemobSplitPct(e.target.value)}
                className="w-24 px-2.5 py-1 rounded-lg border border-sky-200 bg-white text-xs font-bold"
              />
            </div>
            <div className="pt-2 border-t border-sky-200/80 flex items-center justify-between">
              <span className="text-sky-900 font-semibold">
                Diakui Sah Saat Returned:
              </span>
              <span className="text-sm font-extrabold text-sky-950">
                {formatIdr(previewDemobRevenue)}
              </span>
            </div>
          </div>

          <textarea
            rows={2}
            value={returnNotes}
            onChange={(e) => setReturnNotes(e.target.value)}
            placeholder="Catatan inspeksi pengembalian unit..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {submitting ? 'Processing...' : 'Confirm Returned'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
