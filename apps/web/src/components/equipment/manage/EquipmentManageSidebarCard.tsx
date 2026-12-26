'use client';

import type { EquipmentDto } from '@apexfleet/shared-types';
import { Activity, ShieldCheck } from 'lucide-react';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import {
  getDaysUntilSiaExpiry,
  getStatusBadgeStyle,
} from '@/lib/constants/equipment-ui';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

interface EquipmentManageSidebarCardProps {
  unit: EquipmentDto;
}

export function EquipmentManageSidebarCard({
  unit,
}: EquipmentManageSidebarCardProps) {
  const statusStyle = getStatusBadgeStyle(unit.status);
  const daysRemaining = getDaysUntilSiaExpiry(unit.siaExpiry);
  const actualRevenueIdr = unit.actualInvoicedRevenueIdr ?? 0;

  return (
    <div className="space-y-4">
      {/* Asset Identity Summary Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-start gap-3.5">
          <EquipmentThumbnail
            category={unit.category}
            photoUrl={unit.categoryPhotoUrl}
            size="lg"
            statusBadge={unit.status}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle.pillClass}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${statusStyle.dotClass}`}
                />
                {statusStyle.label}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                {unit.category}
              </span>
            </div>
            <h2 className="text-base font-extrabold text-slate-900 leading-snug truncate">
              {unit.model}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {unit.code} · SN : {unit.serialNo || '-'}
            </p>
          </div>
        </div>

        {/* SIA / SILO Countdown Highlight Banner (Real Today) */}
        <div
          className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold ${
            daysRemaining > 30
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
              : daysRemaining > 0
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            Masa Berlaku SIA/SILO
          </span>
          <span className="shrink-0">
            {daysRemaining > 0 ? `H-${daysRemaining} Hari` : 'Expired'}
          </span>
        </div>

        {/* Key Metadata List */}
        <div className="space-y-2.5 pt-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Kategori Alat :</span>
            <strong className="text-slate-900 text-right">
              {unit.category}
              {unit.capacity ? ` · ${unit.capacity}` : ''}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Lokasi / Site Aktif :</span>
            <strong
              className="text-slate-900 text-right truncate max-w-[180px]"
              title={unit.location}
            >
              {unit.location}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Hour Meter :</span>
            <strong className="text-slate-900">
              {unit.hourMeter.toLocaleString('en-US')} hrs
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">SIA Expiry :</span>
            <strong
              className={
                daysRemaining > 30
                  ? 'text-emerald-700'
                  : daysRemaining > 0
                    ? 'text-amber-700'
                    : 'text-rose-700'
              }
            >
              {formatDisplayDate(unit.siaExpiry)}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Atomic Lock :</span>
            <strong
              className="text-slate-900 text-right truncate max-w-[180px]"
              title={unit.lockedBy}
            >
              {unit.lockedBy}
            </strong>
          </div>
        </div>
      </div>

      {/* Operational & Actual Billing Snapshot Card (IDR) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Ringkasan Operasional & Penagihan
            </h3>
            <p className="text-[11px] text-slate-500">
              Data aktual kontrak aktif & invoice terbit (IDR)
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Actual Invoiced Revenue (IDR)
          </p>
          <p className="text-lg font-extrabold text-slate-900 mt-0.5">
            {formatIdr(actualRevenueIdr)}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Active Project / Booking
          </p>
          <p className="text-xs font-bold text-slate-900 mt-1 break-words">
            {unit.activeProjectSummary ?? 'Ready in Yard (Belum ada kontrak aktif)'}
          </p>
        </div>
      </div>
    </div>
  );
}
