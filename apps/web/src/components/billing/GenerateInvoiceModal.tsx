'use client';

import {
  calculateDryRentalPeriodAmount,
  dateRangesOverlap,
  splitAmountByCalendarDays,
  suggestNextUnbilledDryPeriod,
  type DeliveryOrderDto,
  type DryRentalBilledRange,
  type DryRentalBillingItemInput,
  type GenerateInvoicePayload,
  type InvoiceDto,
  type SalesOrderDto,
  type TimesheetHeaderDto,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  AlertTriangle,
  CalendarRange,
  Info,
  Receipt,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@/components/ui/SearchableSelect';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

interface GenerateInvoiceModalProps {
  open: boolean;
  salesOrders: SalesOrderDto[];
  timesheets: TimesheetHeaderDto[];
  deliveryOrders: DeliveryOrderDto[];
  invoices: InvoiceDto[];
  submitting: boolean;
  onClose: () => void;
  onGenerate: (payload: GenerateInvoicePayload) => Promise<void>;
}

interface DryDoDraftRow {
  selected: boolean;
  periodStart: string;
  periodEnd: string;
  amountInput: string;
  isManualOverride: boolean;
  notes: string;
}

function resolveSoRateForDo(
  so: SalesOrderDto | null,
  doItem: DeliveryOrderDto,
): { unitRate: number; uom: string } {
  if (!so || so.items.length === 0) return { unitRate: 0, uom: 'MONTHLY' };
  const seqItems = so.items.filter((l) => l.sequenceNo === doItem.sequenceNo);
  const matched =
    seqItems.find(
      (l) => !l.requiresTimesheet && !/mob|demob/i.test(l.productLabel),
    ) ??
    seqItems.find((l) => !/mob|demob/i.test(l.productLabel)) ??
    so.items.find(
      (l) => !l.requiresTimesheet && !/mob|demob/i.test(l.productLabel),
    ) ??
    so.items[0];

  return {
    unitRate: Number(matched?.unitRate ?? 0),
    uom: matched?.uom ?? 'MONTHLY',
  };
}

export function GenerateInvoiceModal({
  open,
  salesOrders,
  timesheets,
  deliveryOrders,
  invoices,
  submitting,
  onClose,
  onGenerate,
}: GenerateInvoiceModalProps) {
  const eligibleSos = useMemo(
    () =>
      salesOrders.filter(
        (s) =>
          s.status === 'CONFIRMED' ||
          s.status === 'ACTIVE' ||
          s.status === 'COMPLETED',
      ),
    [salesOrders],
  );

  const [salesOrderId, setSalesOrderId] = useState('');
  const [issueDate, setIssueDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [dueDate, setDueDate] = useState('');
  const [selectedTsIds, setSelectedTsIds] = useState<string[]>([]);
  const [selectedDoIds, setSelectedDoIds] = useState<string[]>([]);
  const [dryDrafts, setDryDrafts] = useState<Record<string, DryDoDraftRow>>({});
  const [includeAdditionalCharges, setIncludeAdditionalCharges] =
    useState(false);
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const selectedSo = useMemo(
    () => eligibleSos.find((s) => s.id === salesOrderId) ?? null,
    [eligibleSos, salesOrderId],
  );

  const isDrySo = selectedSo?.rentalScheme === 'DRY';

  const billableTimesheets = useMemo(
    () =>
      timesheets.filter(
        (t) => t.salesOrderId === salesOrderId && t.status === 'APPROVED',
      ),
    [timesheets, salesOrderId],
  );

  const dryEligibleDos = useMemo(
    () =>
      deliveryOrders.filter(
        (d) =>
          d.salesOrderId === salesOrderId &&
          (d.status === 'DELIVERED' || d.status === 'RETURNED'),
      ),
    [deliveryOrders, salesOrderId],
  );

  const dryDraftStatusDoCount = useMemo(
    () =>
      deliveryOrders.filter(
        (d) => d.salesOrderId === salesOrderId && d.status === 'DRAFT',
      ).length,
    [deliveryOrders, salesOrderId],
  );

  const billedRangesByDo = useMemo(() => {
    const map = new Map<string, DryRentalBilledRange[]>();
    if (!salesOrderId) return map;
    for (const inv of invoices) {
      if (inv.status === 'VOID' || inv.salesOrderId !== salesOrderId) continue;
      for (const line of inv.lines) {
        if (
          line.sourceType === 'FIXED_CONTRACT' &&
          line.sourceId &&
          line.periodStart &&
          line.periodEnd
        ) {
          const list = map.get(line.sourceId) ?? [];
          list.push({
            invoiceId: inv.id,
            invoiceNo: inv.invoiceNo,
            status: inv.status,
            periodStart: line.periodStart,
            periodEnd: line.periodEnd,
            amount: line.lineSubtotal,
          });
          map.set(line.sourceId, list);
        }
      }
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.periodStart.localeCompare(b.periodStart));
      map.set(k, list);
    }
    return map;
  }, [invoices, salesOrderId]);

  const billableDos = useMemo(
    () =>
      deliveryOrders.filter(
        (d) =>
          d.salesOrderId === salesOrderId && d.totalRecognizedMobDemob > 0,
      ),
    [deliveryOrders, salesOrderId],
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const today = new Date();
    const due = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
    setIssueDate(today.toISOString().slice(0, 10));
    setDueDate(due.toISOString().slice(0, 10));
    const firstSo = eligibleSos[0];
    setSalesOrderId(firstSo?.id ?? '');
    setSelectedTsIds([]);
    setSelectedDoIds([]);
    setDryDrafts({});
    setIncludeAdditionalCharges(false);
    setNotes('');
  }, [open, eligibleSos]);

  useEffect(() => {
    if (!salesOrderId) return;
    setErrorMsg(null);
    setSelectedTsIds(isDrySo ? [] : billableTimesheets.map((t) => t.id));
    setSelectedDoIds(billableDos.map((d) => d.id));

    if (isDrySo) {
      const nextDrafts: Record<string, DryDoDraftRow> = {};
      for (const d of dryEligibleDos) {
        const billedRanges = billedRangesByDo.get(d.id) ?? [];
        const suggested = suggestNextUnbilledDryPeriod(
          d.startDate ?? d.deliveryDate,
          d.returnDate ?? d.endDate,
          billedRanges,
        );
        const { unitRate, uom } = resolveSoRateForDo(selectedSo, d);
        const calc = calculateDryRentalPeriodAmount(
          unitRate,
          uom,
          suggested.periodStart,
          suggested.periodEnd,
        );
        nextDrafts[d.id] = {
          selected: true,
          periodStart: suggested.periodStart,
          periodEnd: suggested.periodEnd,
          amountInput: String(calc.amount),
          isManualOverride: false,
          notes: '',
        };
      }
      setDryDrafts(nextDrafts);
    } else {
      setDryDrafts({});
    }
  }, [
    salesOrderId,
    isDrySo,
    selectedSo,
    billableTimesheets,
    billableDos,
    dryEligibleDos,
    billedRangesByDo,
  ]);

  const issueYmKey = useMemo(() => {
    const clean = issueDate.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return 0;
    const [y, m] = clean.split('-').map(Number);
    return y * 100 + m;
  }, [issueDate]);

  // Compute live validation & preview for selected DRY rows
  const dryEvaluations = useMemo(() => {
    const result = new Map<
      string,
      {
        unitRate: number;
        uom: string;
        calc: ReturnType<typeof calculateDryRentalPeriodAmount>;
        finalAmount: number;
        overlapConflict: DryRentalBilledRange | null;
        invalidDates: boolean;
        outOfContractWarning: string | null;
        buckets: ReturnType<typeof splitAmountByCalendarDays>;
      }
    >();

    if (!isDrySo) return result;

    for (const d of dryEligibleDos) {
      const row = dryDrafts[d.id];
      if (!row) continue;

      const { unitRate, uom } = resolveSoRateForDo(selectedSo, d);
      const invalidDates =
        !row.periodStart || !row.periodEnd || row.periodEnd < row.periodStart;
      const calc = calculateDryRentalPeriodAmount(
        unitRate,
        uom,
        row.periodStart,
        row.periodEnd,
      );
      const finalAmount = row.isManualOverride
        ? Math.max(0, Math.round(Number(row.amountInput) || 0))
        : calc.amount;

      const billed = billedRangesByDo.get(d.id) ?? [];
      const overlapConflict = !invalidDates
        ? (billed.find((b) =>
            dateRangesOverlap(
              row.periodStart,
              row.periodEnd,
              b.periodStart,
              b.periodEnd,
            ),
          ) ?? null)
        : null;

      let outOfContractWarning: string | null = null;
      if (!invalidDates) {
        const warnings: string[] = [];
        if (d.startDate && row.periodStart < d.startDate) {
          warnings.push(
            `Start Date lebih awal dari Start DO (${formatDisplayDate(d.startDate)})`,
          );
        }
        const refEnd = d.returnDate || d.endDate;
        if (refEnd && row.periodEnd > refEnd) {
          warnings.push(
            `End Date melewati estimasi akhir DO (${formatDisplayDate(refEnd)}) — perpanjangan / extend`,
          );
        }
        if (warnings.length > 0) {
          outOfContractWarning = warnings.join(' · ');
        }
      }

      const buckets =
        !invalidDates && finalAmount > 0
          ? splitAmountByCalendarDays(finalAmount, row.periodStart, row.periodEnd)
          : [];

      result.set(d.id, {
        unitRate,
        uom,
        calc,
        finalAmount,
        overlapConflict,
        invalidDates,
        outOfContractWarning,
        buckets,
      });
    }

    return result;
  }, [isDrySo, dryEligibleDos, dryDrafts, selectedSo, billedRangesByDo]);

  const hasDryBlockingError = useMemo(() => {
    if (!isDrySo) return false;
    for (const d of dryEligibleDos) {
      const row = dryDrafts[d.id];
      if (!row?.selected) continue;
      const ev = dryEvaluations.get(d.id);
      if (!ev || ev.invalidDates || ev.overlapConflict || ev.finalAmount <= 0) {
        return true;
      }
    }
    return false;
  }, [isDrySo, dryEligibleDos, dryDrafts, dryEvaluations]);

  // Live grand total preview
  const previewTotals = useMemo(() => {
    let dpp = 0;

    if (isDrySo) {
      for (const d of dryEligibleDos) {
        const row = dryDrafts[d.id];
        if (!row?.selected) continue;
        dpp += dryEvaluations.get(d.id)?.finalAmount ?? 0;
      }
    } else {
      for (const ts of billableTimesheets) {
        if (selectedTsIds.includes(ts.id)) {
          dpp += ts.amountTotal;
        }
      }
    }

    for (const d of billableDos) {
      if (selectedDoIds.includes(d.id)) {
        dpp += d.totalRecognizedMobDemob;
      }
    }

    if (includeAdditionalCharges && selectedSo) {
      for (const c of selectedSo.charges) {
        dpp += c.lineSubtotal;
      }
    }

    const ppnRate = selectedSo?.ppnRate ?? 11;
    const ppn = Math.round((dpp * ppnRate) / 100);
    return { dpp, ppnRate, ppn, grandTotal: dpp + ppn };
  }, [
    isDrySo,
    dryEligibleDos,
    dryDrafts,
    dryEvaluations,
    billableTimesheets,
    selectedTsIds,
    billableDos,
    selectedDoIds,
    includeAdditionalCharges,
    selectedSo,
  ]);

  if (!open || typeof document === 'undefined') return null;

  function toggleId(list: string[], id: string, setter: (v: string[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  function updateDryRow(
    doItem: DeliveryOrderDto,
    patch: Partial<DryDoDraftRow>,
  ) {
    setDryDrafts((prev) => {
      const current = prev[doItem.id];
      if (!current) return prev;
      const next: DryDoDraftRow = { ...current, ...patch };
      if (
        !next.isManualOverride &&
        (patch.periodStart !== undefined || patch.periodEnd !== undefined)
      ) {
        const { unitRate, uom } = resolveSoRateForDo(selectedSo, doItem);
        const calc = calculateDryRentalPeriodAmount(
          unitRate,
          uom,
          next.periodStart,
          next.periodEnd,
        );
        next.amountInput = String(calc.amount);
      }
      return { ...prev, [doItem.id]: next };
    });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    if (!salesOrderId) {
      setErrorMsg('Pilih Sales Order terlebih dahulu.');
      return;
    }

    const dryRentalItems: DryRentalBillingItemInput[] = [];
    if (isDrySo) {
      for (const d of dryEligibleDos) {
        const row = dryDrafts[d.id];
        if (!row?.selected) continue;
        const ev = dryEvaluations.get(d.id);
        if (!ev || ev.invalidDates) {
          setErrorMsg(`Periode tanggal untuk ${d.doNo} tidak valid.`);
          return;
        }
        if (ev.overlapConflict) {
          setErrorMsg(
            `Periode ${d.doNo} bentrok dengan ${ev.overlapConflict.invoiceNo} (${formatDisplayDate(ev.overlapConflict.periodStart)} – ${formatDisplayDate(ev.overlapConflict.periodEnd)}).`,
          );
          return;
        }
        if (ev.finalAmount <= 0) {
          setErrorMsg(`Nominal tagihan ${d.doNo} harus lebih besar dari Rp 0.`);
          return;
        }
        dryRentalItems.push({
          deliveryOrderId: d.id,
          periodStart: row.periodStart,
          periodEnd: row.periodEnd,
          ...(row.isManualOverride ? { amountOverride: ev.finalAmount } : {}),
          ...(row.notes.trim() ? { notes: row.notes.trim() } : {}),
        });
      }
    }

    try {
      await onGenerate({
        salesOrderId,
        issueDate,
        dueDate,
        timesheetIds: isDrySo ? [] : selectedTsIds,
        deliveryOrderIds: selectedDoIds,
        dryRentalItems: isDrySo ? dryRentalItems : undefined,
        includeAdditionalCharges,
        notes: notes.trim(),
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal membuat Invoice.',
      );
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PSAK 72 Cross-Period Revenue Split · PPN 11% · PPh 23 (2%)
            </p>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-slate-900" />
              Generate Sales Invoice
              {selectedSo && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isDrySo
                      ? 'bg-sky-100 text-sky-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {selectedSo.rentalScheme} RENTAL
                </span>
              )}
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
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Sales Order *
            </label>
            <SearchableSelect
              value={salesOrderId}
              options={soOptions}
              placeholder="Pilih Sales Order..."
              searchPlaceholder="Ketik No. SO / Customer / Proyek..."
              onChange={(nextId) => setSalesOrderId(nextId)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Invoice Issue Date *
              </label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          {/* SECTION 1: WET Timesheets OR DRY Fixed Rental per DO */}
          {isDrySo ? (
            <div className="p-4 rounded-xl bg-sky-50/50 border border-sky-200 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-sky-950 flex items-center gap-1.5">
                    <CalendarRange className="w-4 h-4 text-sky-600" />
                    1. DRY Fixed Rental per Delivery Order (CoA 4101 · Tanpa
                    Timesheet)
                  </p>
                  <p className="text-[11px] text-sky-800 mt-0.5">
                    Mendukung <strong>Advance Billing</strong> (→ 2103 Unearned
                    Revenue) maupun <strong>Arrears / Cross-Period</strong> (→
                    1106 Unbilled / 4101 Revenue) dengan prorata hari kalender
                    otomatis.
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-white border border-sky-200 text-[10px] font-bold text-sky-800 shrink-0">
                  {dryEligibleDos.length} DO Ready
                </span>
              </div>

              {dryDraftStatusDoCount > 0 && (
                <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                  <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    Ada <strong>{dryDraftStatusDoCount} DO</strong> yang masih
                    berstatus <strong>DRAFT</strong>. Selesaikan{' '}
                    <em>Mark Delivered</em> terlebih dahulu sebagai Proof of
                    Delivery (PSAK 72).
                  </span>
                </div>
              )}

              {dryEligibleDos.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic bg-white p-3 rounded-lg border border-slate-200">
                  Belum ada Delivery Order berstatus <strong>DELIVERED</strong>{' '}
                  atau <strong>RETURNED</strong> untuk Sales Order DRY ini.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {dryEligibleDos.map((d) => {
                    const row = dryDrafts[d.id];
                    const ev = dryEvaluations.get(d.id);
                    const billedRanges = billedRangesByDo.get(d.id) ?? [];
                    if (!row || !ev) return null;

                    return (
                      <div
                        key={d.id}
                        className={`p-3 rounded-xl bg-white border transition-colors space-y-2.5 ${
                          row.selected && ev.overlapConflict
                            ? 'border-rose-300 ring-1 ring-rose-200'
                            : row.selected
                              ? 'border-sky-300 shadow-xs'
                              : 'border-slate-200 opacity-70'
                        }`}
                      >
                        {/* DO Header */}
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={(e) =>
                                updateDryRow(d, { selected: e.target.checked })
                              }
                              className="mt-0.5 rounded border-slate-300"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-extrabold text-slate-900">
                                  {d.doNo}
                                </span>
                                <span className="font-semibold text-slate-700">
                                  {d.equipmentCode} · {d.orderedEquipment}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                                    d.status === 'DELIVERED'
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {d.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Kontrak DO:{' '}
                                {formatDisplayDate(d.startDate ?? d.deliveryDate)}{' '}
                                – {formatDisplayDate(d.returnDate ?? d.endDate)}{' '}
                                · Tarif SO:{' '}
                                <strong className="text-slate-700">
                                  {formatIdr(ev.unitRate)} / {ev.uom}
                                </strong>
                              </p>
                            </div>
                          </label>
                          {row.selected && (
                            <strong className="text-sm font-extrabold text-slate-900 shrink-0 font-mono">
                              {formatIdr(ev.finalAmount)}
                            </strong>
                          )}
                        </div>

                        {/* Billed Ranges History */}
                        {billedRanges.length > 0 && (
                          <div className="pl-6 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Sudah Ditagih:
                            </span>
                            {billedRanges.map((b, idx) => (
                              <span
                                key={`${b.invoiceId}-${idx}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10.5px] text-slate-700"
                              >
                                <span className="font-semibold">
                                  {formatDisplayDate(b.periodStart)} –{' '}
                                  {formatDisplayDate(b.periodEnd)}
                                </span>
                                <span className="font-mono text-sky-700 font-bold">
                                  {b.invoiceNo}
                                </span>
                                <span className="text-[9.5px] uppercase text-slate-400">
                                  ({b.status})
                                </span>
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Editable Period & Amount Controls */}
                        {row.selected && (
                          <div className="pl-6 space-y-2 pt-1 border-t border-slate-100">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                                  Period Start *
                                </label>
                                <input
                                  type="date"
                                  required={row.selected}
                                  value={row.periodStart}
                                  onChange={(e) =>
                                    updateDryRow(d, {
                                      periodStart: e.target.value,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10.5px] font-bold text-slate-600 mb-1">
                                  Period End *
                                </label>
                                <input
                                  type="date"
                                  required={row.selected}
                                  value={row.periodEnd}
                                  onChange={(e) =>
                                    updateDryRow(d, {
                                      periodEnd: e.target.value,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="text-[10.5px] font-bold text-slate-600">
                                    Nominal DPP (Rp) *
                                  </label>
                                  {row.isManualOverride && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateDryRow(d, {
                                          isManualOverride: false,
                                          amountInput: String(ev.calc.amount),
                                        })
                                      }
                                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700 hover:underline"
                                    >
                                      <RotateCcw className="w-2.5 h-2.5" />
                                      Auto
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={row.amountInput}
                                  onChange={(e) =>
                                    updateDryRow(d, {
                                      amountInput: e.target.value,
                                      isManualOverride: true,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono font-bold text-right"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span>
                                Basis:{' '}
                                <strong className="text-slate-700">
                                  {row.isManualOverride
                                    ? `Manual Override (Auto: ${formatIdr(ev.calc.amount)} · ${ev.calc.basisSummary})`
                                    : ev.calc.basisSummary}
                                </strong>
                              </span>
                            </div>

                            {/* Overlap Hard-Block */}
                            {ev.overlapConflict && (
                              <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-semibold flex items-start gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>
                                  Bentrok (Anti-Double-Billing) dengan{' '}
                                  <strong>{ev.overlapConflict.invoiceNo}</strong>{' '}
                                  ({formatDisplayDate(ev.overlapConflict.periodStart)}{' '}
                                  – {formatDisplayDate(ev.overlapConflict.periodEnd)}
                                  ). Ubah tanggal agar tidak tumpang tindih.
                                </span>
                              </div>
                            )}

                            {/* Extend / Early Warning (Non-blocking) */}
                            {!ev.overlapConflict && ev.outOfContractWarning && (
                              <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                  {ev.outOfContractWarning}. Tetap dapat
                                  ditagihkan jika merupakan perpanjangan sewa.
                                </span>
                              </div>
                            )}

                            {/* PSAK 72 Monthly Split Preview */}
                            {!ev.overlapConflict && ev.buckets.length > 0 && (
                              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Preview Pengakuan Pendapatan PSAK 72 (
                                  {ev.buckets.length} Bulan)
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {ev.buckets.map((b) => {
                                    const bYm = b.year * 100 + b.month;
                                    const acctBadge =
                                      issueYmKey > 0 && bYm < issueYmKey
                                        ? {
                                            label: '1106 Unbilled',
                                            cls: 'bg-amber-100 text-amber-800',
                                          }
                                        : issueYmKey > 0 && bYm > issueYmKey
                                          ? {
                                              label: '2103 Unearned',
                                              cls: 'bg-indigo-100 text-indigo-800',
                                            }
                                          : {
                                              label: '4101 Revenue',
                                              cls: 'bg-emerald-100 text-emerald-800',
                                            };
                                    return (
                                      <span
                                        key={`${b.year}-${b.month}`}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10.5px]"
                                      >
                                        <span className="font-bold text-slate-800">
                                          {b.periodLabel}
                                        </span>
                                        <span className="text-slate-400">
                                          ({b.daysInMonth}h)
                                        </span>
                                        <span className="font-mono font-bold text-slate-900">
                                          {formatIdr(b.amount)}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold ${acctBadge.cls}`}
                                        >
                                          {acctBadge.label}
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <p className="font-bold text-slate-900">
                1. Approved Timesheets Ready to Bill ({billableTimesheets.length})
              </p>
              {billableTimesheets.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Tidak ada Timesheet berstatus APPROVED untuk SO ini.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {billableTimesheets.map((ts) => (
                    <label
                      key={ts.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedTsIds.includes(ts.id)}
                          onChange={() =>
                            toggleId(selectedTsIds, ts.id, setSelectedTsIds)
                          }
                        />
                        <span className="font-mono font-bold text-slate-900">
                          {ts.tsNo}
                        </span>
                        <span className="text-slate-500 truncate">
                          {ts.equipmentCode} · {formatDisplayDate(ts.startDate)}{' '}
                          s.d {formatDisplayDate(ts.endDate)}
                        </span>
                      </span>
                      <strong className="text-slate-900 shrink-0">
                        {formatIdr(ts.amountTotal)}
                      </strong>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Delivery Order Mob/Demob Milestones */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <p className="font-bold text-slate-900">
              2. Recognized Mob/Demob Milestones (DO — CoA 4102) (
              {billableDos.length})
            </p>
            {billableDos.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                Belum ada milestone Mob/Demob yang diakui pada DO SO ini.
              </p>
            ) : (
              <div className="space-y-1.5">
                {billableDos.map((d) => (
                  <label
                    key={d.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedDoIds.includes(d.id)}
                        onChange={() =>
                          toggleId(selectedDoIds, d.id, setSelectedDoIds)
                        }
                      />
                      <span className="font-mono font-bold text-slate-900">
                        {d.doNo}
                      </span>
                      <span className="text-slate-500 truncate">
                        {d.equipmentCode} · Mob {formatIdr(d.recognizedMobAmount)}{' '}
                        + Demob {formatIdr(d.recognizedDemobAmount)}
                      </span>
                    </span>
                    <strong className="text-slate-900 shrink-0">
                      {formatIdr(d.totalRecognizedMobDemob)}
                    </strong>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Optional Additional Charges */}
          {selectedSo && selectedSo.charges.length > 0 && (
            <label className="flex items-center gap-2 p-3 rounded-xl bg-sky-50/70 border border-sky-200 text-xs font-semibold text-sky-900 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAdditionalCharges}
                onChange={(e) => setIncludeAdditionalCharges(e.target.checked)}
              />
              Sertakan Additional Charges dari SO ({selectedSo.charges.length}{' '}
              item: Manpower / Mess / Steel Plate)
            </label>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Catatan Invoice
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pembayaran ditransfer ke rekening BCA PT ApexFleet..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          {/* Live Summary Bar */}
          <div className="p-3.5 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4 flex-wrap">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Estimasi DPP
                </span>
                <strong className="font-mono text-sm">
                  {formatIdr(previewTotals.dpp)}
                </strong>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  PPN ({previewTotals.ppnRate}%)
                </span>
                <strong className="font-mono text-sm text-slate-200">
                  {formatIdr(previewTotals.ppn)}
                </strong>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase tracking-wider text-emerald-300 block">
                Estimasi Grand Total
              </span>
              <strong className="font-mono text-base font-extrabold text-emerald-300">
                {formatIdr(previewTotals.grandTotal)}
              </strong>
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
              disabled={submitting || hasDryBlockingError || previewTotals.dpp <= 0}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {submitting ? 'Generating...' : 'Generate Draft Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
