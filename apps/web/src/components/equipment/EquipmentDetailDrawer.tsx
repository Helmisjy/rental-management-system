'use client';

import type { EquipmentDto } from '@apexfleet/shared-types';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { getDaysUntilSiaExpiry } from '@/lib/constants/equipment-ui';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

export type DrawerTabKey = 'overview' | 'projects' | 'repairs' | 'compliance';

const DRAWER_TABS: Array<{ key: DrawerTabKey; label: string }> = [
  { key: 'overview', label: 'Operational Overview' },
  { key: 'compliance', label: 'Compliance & Lock' },
];

interface EquipmentDetailDrawerProps {
  unit: EquipmentDto | null;
  activeTab: DrawerTabKey;
  renewingSia: boolean;
  onChangeTab: (tab: DrawerTabKey) => void;
  onClose: () => void;
  onEdit: (unit: EquipmentDto) => void;
  onDelete: (unit: EquipmentDto) => void;
  onRenewSia: (unit: EquipmentDto) => Promise<void>;
}

export function EquipmentDetailDrawer({
  unit,
  activeTab,
  renewingSia,
  onChangeTab,
  onClose,
  onEdit,
  onDelete,
  onRenewSia,
}: EquipmentDetailDrawerProps) {
  const [renderedUnit, setRenderedUnit] = useState<EquipmentDto | null>(unit);
  const isOpen = unit !== null;

  useEffect(() => {
    if (unit) {
      setRenderedUnit(unit);
    }
  }, [unit]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeUnit = unit ?? renderedUnit;
  const resolvedTab: DrawerTabKey =
    activeTab === 'compliance' ? 'compliance' : 'overview';
  const daysRemaining = activeUnit
    ? getDaysUntilSiaExpiry(activeUnit.siaExpiry)
    : 0;

  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-slate-900/30 backdrop-blur-[2px] z-50 transition-opacity duration-300 ease-out ${
          isOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      />

      <aside
        aria-hidden={!isOpen}
        className={`fixed top-0 right-0 z-50 h-screen w-full max-w-2xl bg-white border-l border-slate-200 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {activeUnit && (
          <>
            {/* Header */}
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
              <div className="flex items-center gap-3.5 min-w-0">
                <EquipmentThumbnail
                  category={activeUnit.category}
                  photoUrl={activeUnit.categoryPhotoUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 truncate">
                    {activeUnit.model}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeUnit.code} · {activeUnit.category} · SN :{' '}
                    {activeUnit.serialNo || '-'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <ActionMenuDropdown
                  onEdit={() => onEdit(activeUnit)}
                  onDelete={() => onDelete(activeUnit)}
                  ariaLabel={`Actions for ${activeUnit.code}`}
                />
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
                  aria-label="Close drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="px-5 border-b border-slate-200 flex items-center gap-5 overflow-x-auto bg-white">
              {DRAWER_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onChangeTab(tab.key)}
                  className={`py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                    resolvedTab === tab.key
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {resolvedTab === 'overview' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Actual Invoiced Revenue (IDR)
                      </p>
                      <p className="text-lg font-extrabold text-emerald-950 mt-1">
                        {formatIdr(activeUnit.actualInvoicedRevenueIdr ?? 0)}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Active Project / Booking
                      </p>
                      <p className="text-sm font-extrabold text-slate-900 mt-1.5 break-words">
                        {activeUnit.activeProjectSummary ?? 'Ready in Yard'}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5 text-sm">
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-5 text-slate-500 flex justify-between">
                        <span>Current Location</span>
                        <span>:</span>
                      </span>
                      <strong className="col-span-7 text-slate-900">
                        {activeUnit.location}
                      </strong>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-5 text-slate-500 flex justify-between">
                        <span>Capacity</span>
                        <span>:</span>
                      </span>
                      <strong className="col-span-7 text-slate-900">
                        {activeUnit.capacity || '-'}
                      </strong>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-5 text-slate-500 flex justify-between">
                        <span>Hour Meter</span>
                        <span>:</span>
                      </span>
                      <strong className="col-span-7 text-slate-900">
                        {activeUnit.hourMeter.toLocaleString('en-US')} hrs
                      </strong>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-5 text-slate-500 flex justify-between">
                        <span>SIA Expiry</span>
                        <span>:</span>
                      </span>
                      <strong
                        className={`col-span-7 ${
                          daysRemaining > 30
                            ? 'text-emerald-700'
                            : daysRemaining > 0
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {formatDisplayDate(activeUnit.siaExpiry)} (
                        {daysRemaining > 0 ? `H-${daysRemaining} hari` : 'Expired'}
                        )
                      </strong>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-5 text-slate-500 flex justify-between">
                        <span>Active Lock</span>
                        <span>:</span>
                      </span>
                      <strong className="col-span-7 text-slate-900">
                        {activeUnit.lockedBy}
                      </strong>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <span className="col-span-5 text-slate-500 flex justify-between">
                        <span>Registered At</span>
                        <span>:</span>
                      </span>
                      <strong className="col-span-7 text-slate-900">
                        {formatDisplayDate(activeUnit.createdAt)}
                      </strong>
                    </div>
                  </div>
                </>
              )}

              {resolvedTab === 'compliance' && (
                <>
                  <div
                    className={`p-4 rounded-2xl border ${
                      daysRemaining > 30
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : daysRemaining > 0
                          ? 'border-amber-200 bg-amber-50/70'
                          : 'border-rose-200 bg-rose-50/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p
                          className={`text-xs font-bold uppercase tracking-wider ${
                            daysRemaining > 30
                              ? 'text-emerald-700'
                              : daysRemaining > 0
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          SIA / SILO K3 Certificate
                        </p>
                        <p className="text-base font-extrabold text-slate-900 mt-1">
                          {daysRemaining > 30
                            ? 'Valid & Compliant'
                            : daysRemaining > 0
                              ? `Expiring Soon (H-${daysRemaining} Hari)`
                              : 'Expired — Renewal Required'}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Expiry Date :{' '}
                          <strong>{formatDisplayDate(activeUnit.siaExpiry)}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={renewingSia}
                        onClick={() => void onRenewSia(activeUnit)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm shrink-0 transition-colors"
                      >
                        {renewingSia ? 'Renewing...' : 'Renew SIA (+1 Yr)'}
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      SIA Certificate Details
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          SIA Number
                        </p>
                        <p className="text-xs font-bold text-slate-900 mt-1">
                          {activeUnit.siaNumber || 'Not Registered'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Issuing Authority
                        </p>
                        <p className="text-xs font-bold text-slate-900 mt-1">
                          {activeUnit.siaIssuer || 'Disnaker'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Single Atomic Lock Record
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      {activeUnit.lockedBy}
                    </p>
                    <p className="text-xs text-slate-500">
                      Status transitions are logged immutably to prevent ghost
                      equipment or double-booking.
                    </p>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}
