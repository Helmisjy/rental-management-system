'use client';

import type {
  DeliveryOrderDto,
  GenerateTimesheetPayload,
} from '@apexfleet/shared-types';
import { CalendarPlus, Info, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/SearchableSelect';

interface GenerateTimesheetModalProps {
  open: boolean;
  deliveryOrders: DeliveryOrderDto[];
  submitting: boolean;
  onClose: () => void;
  onGenerate: (payload: GenerateTimesheetPayload) => Promise<void>;
}

export function GenerateTimesheetModal({
  open,
  deliveryOrders,
  submitting,
  onClose,
  onGenerate,
}: GenerateTimesheetModalProps) {
  const eligibleDos = useMemo(
    () =>
      deliveryOrders.filter(
        (d) =>
          (d.status === 'DELIVERED' || d.status === 'RETURNED') &&
          d.rentalScheme === 'WET',
      ),
    [deliveryOrders],
  );

  const activeDryDoCount = useMemo(
    () =>
      deliveryOrders.filter(
        (d) =>
          (d.status === 'DELIVERED' || d.status === 'RETURNED') &&
          d.rentalScheme === 'DRY',
      ).length,
    [deliveryOrders],
  );

  const [deliveryOrderId, setDeliveryOrderId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [autoFillWeekdays, setAutoFillWeekdays] = useState(true);
  const [operatorName, setOperatorName] = useState('');
  const [employeeTitle, setEmployeeTitle] = useState('Operator Alat Berat');
  const [timesheetRef, setTimesheetRef] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDo = useMemo(
    () => eligibleDos.find((d) => d.id === deliveryOrderId) ?? null,
    [eligibleDos, deliveryOrderId],
  );

  const doOptions = useMemo<SearchableSelectOption[]>(
    () =>
      eligibleDos.map((d) => ({
        value: d.id,
        label: `${d.doNo} — ${d.salesOrderNo}`,
        sublabel: `${d.equipmentCode} (${d.orderedEquipment}) · ${d.customerName}`,
        badge: d.rentalScheme,
        badgeTone: d.rentalScheme === 'WET' ? 'emerald' : 'sky',
        searchText: `${d.doNo} ${d.salesOrderNo} ${d.equipmentCode} ${d.customerName} ${d.projectName}`,
      })),
    [eligibleDos],
  );

  function hydrateDatesFromDo(doItem: DeliveryOrderDto | undefined) {
    if (!doItem) return;
    const baseStart =
      doItem.startDate ||
      doItem.deliveryDate ||
      new Date().toISOString().slice(0, 10);
    const startObj = new Date(`${baseStart}T00:00:00.000Z`);
    const endObj = new Date(startObj.getTime() + 29 * 24 * 60 * 60 * 1000);
    setStartDate(baseStart);
    setEndDate(endObj.toISOString().slice(0, 10));
    setOperatorName(doItem.operatorName || '');
  }

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const first = eligibleDos[0];
    setDeliveryOrderId(first?.id ?? '');
    setAutoFillWeekdays(true);
    setEmployeeTitle('Operator Alat Berat');
    setTimesheetRef('');
    hydrateDatesFromDo(first);
  }, [open, eligibleDos]);

  if (!open || typeof document === 'undefined') return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    if (!deliveryOrderId) {
      setErrorMsg('Pilih Delivery Order WET (DELIVERED / RETURNED) terlebih dahulu.');
      return;
    }
    try {
      await onGenerate({
        deliveryOrderId,
        startDate,
        endDate,
        autoFillWeekdays,
        operatorName: operatorName.trim(),
        employeeTitle: employeeTitle.trim(),
        timesheetRef: timesheetRef.trim(),
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Gagal meng-generate Timesheet.',
      );
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              WET Rental Only · Auto-Fill dari DO + SO · Nomor TS00001
            </p>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-slate-900" />
              Generate Monthly Timesheet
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

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {activeDryDoCount > 0 && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-start gap-2.5 text-[11px] text-sky-900">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  {activeDryDoCount} DO Kontrak DRY Rental Disembunyikan Otomatis
                </p>
                <p className="text-sky-800/90 mt-0.5">
                  Kontrak <strong>DRY Rental</strong> tidak memerlukan Timesheet.
                  Penagihan sewa DRY dilakukan langsung di menu{' '}
                  <strong>Sales Invoices</strong>.
                </p>
              </div>
            </div>
          )}

          {eligibleDos.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Belum ada Delivery Order skema <strong>WET</strong> berstatus{' '}
              <strong>DELIVERED</strong> atau <strong>RETURNED</strong>.
              Selesaikan pengiriman alat WET di menu{' '}
              <strong>Delivery Orders</strong> terlebih dahulu.
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Delivery Order / Sales Order *
                </label>
                <SearchableSelect
                  value={deliveryOrderId}
                  options={doOptions}
                  placeholder="Cari DO00001, No. SO, Unit, atau Customer..."
                  searchPlaceholder="Ketik DO / SO / Unit / Customer..."
                  onChange={(nextId) => {
                    setDeliveryOrderId(nextId);
                    hydrateDatesFromDo(
                      eligibleDos.find((d) => d.id === nextId),
                    );
                  }}
                />
              </div>

              {selectedDo && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 font-semibold">Client</span>
                    <p className="font-bold text-slate-900 truncate">
                      {selectedDo.customerName}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">
                      Equipment
                    </span>
                    <p className="font-bold text-slate-900 truncate">
                      {selectedDo.equipmentCode} · {selectedDo.equipmentModel}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">
                      Project
                    </span>
                    <p className="font-semibold text-slate-700 truncate">
                      {selectedDo.projectName}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">
                      Location
                    </span>
                    <p className="font-semibold text-slate-700 truncate">
                      {selectedDo.deliveryLocation}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Period Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Period End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Operator Name
                  </label>
                  <input
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Nama operator SIO"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Timesheet Reference (BAP / Slip)
                  </label>
                  <input
                    value={timesheetRef}
                    onChange={(e) => setTimesheetRef(e.target.value)}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={autoFillWeekdays}
                  onChange={(e) => setAutoFillWeekdays(e.target.checked)}
                  className="mt-0.5 rounded border-emerald-300"
                />
                <div>
                  <p className="font-bold text-emerald-950">
                    Auto-Fill Jam Kerja Standar (Senin–Sabtu 4h + 4h = 8h)
                  </p>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    Hari Minggu otomatis merah (00:00) & seluruh jam tetap dapat
                    di-adjust manual setelah di-generate.
                  </p>
                </div>
              </label>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            {eligibleDos.length > 0 && (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
              >
                {submitting ? 'Generating...' : 'Generate Timesheet'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
