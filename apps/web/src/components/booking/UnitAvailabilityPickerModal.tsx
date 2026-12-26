'use client';

import type { EquipmentAvailabilityOptionDto } from '@apexfleet/shared-types';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { checkEquipmentAvailability } from '@/lib/api/booking.api';

interface UnitAvailabilityPickerModalProps {
  open: boolean;
  categoryId: string;
  categoryName: string;
  capacity: string;
  startDate: string;
  endDate: string;
  onClose: () => void;
  onSelectUnit: (
    unit: EquipmentAvailabilityOptionDto,
    createSoftBooking: boolean,
  ) => void;
}

export function UnitAvailabilityPickerModal({
  open,
  categoryId,
  categoryName,
  capacity,
  startDate,
  endDate,
  onClose,
  onSelectUnit,
}: UnitAvailabilityPickerModalProps) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [options, setOptions] = useState<EquipmentAvailabilityOptionDto[]>([]);
  const [autoSoftBook, setAutoSoftBook] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !startDate || !endDate) return;
    setLoading(true);
    setErrorMsg(null);
    checkEquipmentAvailability({
      categoryId,
      capacity,
      startDate,
      endDate,
    })
      .then((res) => setOptions(res))
      .catch((err) =>
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal mengecek ketersediaan.',
        ),
      )
      .finally(() => setLoading(false));
  }, [open, categoryId, capacity, startDate, endDate]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-fade-in-up">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Check & Pick Unit — {categoryName}{' '}
              {capacity ? `(${capacity})` : ''}
            </h3>
            <p className="text-[11px] text-slate-500">
              Periode proyek: <strong>{startDate}</strong> s.d{' '}
              <strong>{endDate}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/40 flex items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSoftBook}
              onChange={(e) => setAutoSoftBook(e.target.checked)}
              className="rounded border-slate-300"
            />
            Langsung buat SOFT BOOKING (Hold maks. 7 hari) saat memilih unit
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="py-10 text-center space-y-2">
              <RefreshCw className="w-5 h-5 text-slate-400 animate-spin mx-auto" />
              <p className="text-xs text-slate-500">
                Mengecek jadwal ketersediaan armada...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {errorMsg}
            </div>
          ) : options.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
              Tidak ada unit yang cocok dengan kategori/kapasitas ini di
              Equipment Master.
            </div>
          ) : (
            options.map((unit) => {
              const isHardBlocked = unit.availabilityState === 'HARD_BOOKED';
              const isSoftBooked = unit.availabilityState === 'SOFT_BOOKED';
              const isRepair = unit.availabilityState === 'UNDER_REPAIR';

              return (
                <div
                  key={unit.equipmentId}
                  className={`p-4 rounded-2xl border transition-colors ${
                    isHardBlocked
                      ? 'bg-rose-50/30 border-rose-200 opacity-75'
                      : isSoftBooked
                        ? 'bg-amber-50/30 border-amber-200'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-slate-900">
                          {unit.code}
                        </span>
                        {unit.capacity && (
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                            {unit.capacity}
                          </span>
                        )}
                        {unit.availabilityState === 'AVAILABLE' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            AVAILABLE
                          </span>
                        )}
                        {isSoftBooked && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            SOFT BOOKED (Bisa Antri)
                          </span>
                        )}
                        {isHardBlocked && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                            <Lock className="w-3 h-3" />
                            HARD BOOKED (Terkunci)
                          </span>
                        )}
                        {isRepair && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-bold">
                            <Wrench className="w-3 h-3" />
                            UNDER REPAIR
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600">
                        {unit.model} · Lokasi saat ini: {unit.location}
                      </p>

                      {unit.siaExpiresDuringBooking && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 mt-1">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          Proactive K3 Warning: SIA habis pada {unit.siaExpiry}{' '}
                          (sebelum kontrak berakhir {endDate})
                        </p>
                      )}

                      {unit.conflictingAllocations.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {unit.conflictingAllocations.map((c) => (
                            <p
                              key={c.id}
                              className="text-[11px] text-slate-600 flex items-center gap-1.5"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                              <span>
                                <strong>{c.referenceNo}</strong> (
                                {c.customerName}) · {c.reservedFrom} s.d{' '}
                                {c.reservedTo} · PIC: {c.marketingPic}
                              </span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isHardBlocked}
                      onClick={() => onSelectUnit(unit, autoSoftBook)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                        isHardBlocked
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isHardBlocked ? 'Locked' : 'Pilih Unit'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
