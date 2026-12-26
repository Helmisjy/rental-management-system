'use client';

import type {
  DeliveryOrderDto,
  InvoiceDto,
  TimesheetHeaderDto,
} from '@apexfleet/shared-types';
import {
  ArrowUpRight,
  Clock,
  FileText,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

export type LinkedDocumentKind = 'DO' | 'TS' | 'INV';

interface LinkedDocumentsModalProps {
  kind: LinkedDocumentKind | null;
  salesOrderNo: string;
  deliveryOrders: DeliveryOrderDto[];
  timesheets: TimesheetHeaderDto[];
  invoices: InvoiceDto[];
  onClose: () => void;
  onOpenDeliveryOrder: (item: DeliveryOrderDto) => void;
  onOpenTimesheet: (item: TimesheetHeaderDto) => void;
  onOpenInvoice: (item: InvoiceDto) => void;
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-amber-50 text-amber-800 border-amber-200',
  SUBMITTED: 'bg-sky-50 text-sky-700 border-sky-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RETURNED: 'bg-sky-50 text-sky-700 border-sky-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  BILLED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PARTIALLY_PAID: 'bg-sky-50 text-sky-700 border-sky-200',
  PAID: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  VOID: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function LinkedDocumentsModal({
  kind,
  salesOrderNo,
  deliveryOrders,
  timesheets,
  invoices,
  onClose,
  onOpenDeliveryOrder,
  onOpenTimesheet,
  onOpenInvoice,
}: LinkedDocumentsModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!kind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onClose]);

  if (!kind || !mounted) return null;

  const meta =
    kind === 'DO'
      ? {
          title: `Delivery Orders (${deliveryOrders.length})`,
          subtitle: `Klik nomor DO untuk melihat detail pop-up mobilisasi/return milik ${salesOrderNo}`,
          icon: <Truck className="w-4 h-4 text-emerald-400" />,
        }
      : kind === 'TS'
        ? {
            title: `Timesheets (${timesheets.length})`,
            subtitle: `Klik nomor TS untuk langsung membuka Timesheet Summary milik ${salesOrderNo}`,
            icon: <Clock className="w-4 h-4 text-sky-400" />,
          }
        : {
            title: `Sales Invoices (${invoices.length})`,
            subtitle: `Klik nomor Invoice untuk langsung membuka Sales Invoice milik ${salesOrderNo}`,
            icon: <FileText className="w-4 h-4 text-amber-400" />,
          };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              {meta.icon}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight truncate">
                {meta.title}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[65vh] overflow-y-auto divide-y divide-slate-100">
          {kind === 'DO' &&
            deliveryOrders.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeliveryOrder(item);
                }}
                className="w-full py-3 px-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 text-left group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-mono font-extrabold text-sky-700 group-hover:underline">
                      {item.doNo}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                        STATUS_BADGE[item.status] ??
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {item.status === 'DRAFT' ? 'PENDING DISPATCH' : item.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                    {item.equipmentCode} · {item.orderedEquipment || item.equipmentModel}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Periode : {formatDisplayDate(item.startDate)} s.d{' '}
                    {formatDisplayDate(item.endDate)} · Mob/Demob :{' '}
                    {formatIdr(item.totalRecognizedMobDemob)}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 group-hover:bg-slate-900 group-hover:text-white text-[11px] font-bold text-slate-700 shrink-0 transition-colors">
                  Pop-up Detail
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}

          {kind === 'TS' &&
            timesheets.map((ts) => (
              <button
                key={ts.id}
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTimesheet(ts);
                }}
                className="w-full py-3 px-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 text-left group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-mono font-extrabold text-sky-700 group-hover:underline">
                      {ts.tsNo}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">
                      ({ts.deliveryOrderNo})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                        STATUS_BADGE[ts.status] ??
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {ts.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                    {ts.equipmentCode} · {ts.equipmentModel}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {formatDisplayDate(ts.startDate)} s.d{' '}
                    {formatDisplayDate(ts.endDate)} · {ts.totalHours.toFixed(1)}h
                    {' · '}
                    <strong className="text-slate-800">
                      {formatIdr(ts.amountTotal)}
                    </strong>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 group-hover:bg-slate-900 group-hover:text-white text-[11px] font-bold text-slate-700 shrink-0 transition-colors">
                  Buka TS
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}

          {kind === 'INV' &&
            invoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInvoice(inv);
                }}
                className="w-full py-3 px-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 text-left group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-mono font-extrabold text-sky-700 group-hover:underline">
                      {inv.invoiceNo}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                        STATUS_BADGE[inv.status] ??
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5">
                    Issue : {formatDisplayDate(inv.issueDate)} · Due :{' '}
                    {formatDisplayDate(inv.dueDate)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    DPP: {formatIdr(inv.dppAmount)} · Grand Total:{' '}
                    <strong className="text-slate-900">
                      {formatIdr(inv.grandTotal)}
                    </strong>
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 group-hover:bg-slate-900 group-hover:text-white text-[11px] font-bold text-slate-700 shrink-0 transition-colors">
                  Buka Invoice
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
