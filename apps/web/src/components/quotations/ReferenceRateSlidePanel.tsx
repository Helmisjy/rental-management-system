'use client';

import type { ReferenceRateDto } from '@apexfleet/shared-types';
import { Check, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { formatIdr } from '@/lib/constants/formatters';

interface ReferenceRateSlidePanelProps {
  open: boolean;
  rates: ReferenceRateDto[];
  onClose: () => void;
  onApplyRate: (rate: ReferenceRateDto) => void;
}

/**
 * Slide-over Reference Rate drawer rendered via Portal into document.body
 * so parent transforms (e.g. animate-fade-in-up) or scroll containers never clip fixed positioning.
 */
export function ReferenceRateSlidePanel({
  open,
  rates,
  onClose,
  onApplyRate,
}: ReferenceRateSlidePanelProps) {
  const [search, setSearch] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const filtered = rates.filter((rate) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      rate.categoryName.toLowerCase().includes(q) ||
      rate.uom.toLowerCase().includes(q) ||
      rate.notes.toLowerCase().includes(q)
    );
  });

  if (!mounted) {
    return null;
  }

  return createPortal(
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] z-[60] transition-opacity duration-300 ease-out ${
          open
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      />
      <aside
        aria-hidden={!open}
        className={`fixed top-0 right-0 z-[65] h-screen w-full max-w-lg bg-white border-l border-slate-200 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Reference Rate Catalog
              </h3>
              <p className="text-[11px] text-slate-500">
                Klik Apply untuk mengisi MoM, kuota jam (mis. 200 hrs/mo) &
                tarif ke item
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Reference Rate drawer"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kategori atau MoM (Monthly / Hours)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:border-slate-400"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-8">
              Tidak ada Reference Rate yang cocok.
            </p>
          ) : (
            filtered.map((rate) => (
              <div
                key={rate.id}
                className="p-4 rounded-2xl border border-slate-200 hover:border-slate-300 bg-white space-y-3 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <EquipmentThumbnail
                      category={rate.categoryName}
                      photoUrl={rate.categoryPhotoUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {rate.categoryName}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {rate.uom}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {rate.standardHoursPerMonth} hrs/month
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onApplyRate(rate)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Apply
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div>
                    <p className="text-slate-400">Base Rate</p>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {formatIdr(rate.baseRate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Overtime/Hr</p>
                    <p className="font-semibold text-slate-700 mt-0.5">
                      {formatIdr(rate.overtimeRate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Mob/Demob</p>
                    <p className="font-semibold text-slate-700 mt-0.5">
                      {formatIdr(rate.mobDemobFee)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </>,
    document.body,
  );
}
