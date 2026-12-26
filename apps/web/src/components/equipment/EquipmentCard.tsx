'use client';

import type {
  EquipmentAllocationDto,
  EquipmentDto,
} from '@apexfleet/shared-types';
import {
  CircleDot,
  Construction,
  Eye,
  Mountain,
  Pickaxe,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { getStatusBadgeStyle } from '@/lib/constants/equipment-ui';

interface EquipmentCardProps {
  unit: EquipmentDto;
  allocations?: EquipmentAllocationDto[];
  onViewDetails: (unit: EquipmentDto) => void;
  onManage: (unit: EquipmentDto) => void;
  onEdit: (unit: EquipmentDto) => void;
  onDelete: (unit: EquipmentDto) => void;
}

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case 'Excavator':
      return <Pickaxe className="w-3.5 h-3.5" />;
    case 'Bulldozer':
      return <Mountain className="w-3.5 h-3.5" />;
    case 'Mobile Crane':
      return <Construction className="w-3.5 h-3.5" />;
    case 'Vibratory Roller':
      return <CircleDot className="w-3.5 h-3.5" />;
    default:
      return <Truck className="w-3.5 h-3.5" />;
  }
}

export function EquipmentCard({
  unit,
  allocations = [],
  onViewDetails,
  onManage,
  onEdit,
  onDelete,
}: EquipmentCardProps) {
  const statusStyle = getStatusBadgeStyle(unit.status);
  const activeBookings = allocations.filter((a) => a.equipmentId === unit.id);
  const nextBooking = activeBookings[0] ?? null;

  const activeProjectLabel =
    unit.activeProjectSummary ??
    (nextBooking
      ? `${nextBooking.customerName || 'Booked'} · ${nextBooking.referenceNo}`
      : null);

  return (
    <div className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col">
      {/* Header Row */}
      <div className="flex items-start gap-3.5">
        <EquipmentThumbnail
          category={unit.category}
          photoUrl={unit.categoryPhotoUrl}
          size="lg"
          statusBadge={unit.status}
        />

        <div className="min-w-0 flex-1 pt-0.5">
          <h4
            className="text-base font-bold text-slate-900 leading-snug truncate"
            title={unit.model}
          >
            {unit.model}
          </h4>
          <p
            className="text-[11px] text-slate-500 mt-0.5 truncate"
            title={`Serial No: ${unit.serialNo}`}
          >
            SN : {unit.serialNo || '-'}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200/80">
              <CategoryIcon category={unit.category} />
              <span>{unit.category}</span>
            </span>
            {unit.capacity && (
              <span className="px-2 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold">
                {unit.capacity}
              </span>
            )}
          </div>
        </div>

        <ActionMenuDropdown
          onEdit={() => onEdit(unit)}
          onDelete={() => onDelete(unit)}
          ariaLabel={`Actions for ${unit.code}`}
        />
      </div>

      <div className="border-t border-dashed border-slate-200 my-4" />

      {/* 2-Column Metadata Grid (100% Actual Operational Data) */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 flex-1">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Equipment Code
          </p>
          <p className="text-sm font-bold text-slate-900 mt-0.5">{unit.code}</p>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Location / Site
          </p>
          <p
            className="text-sm font-bold text-slate-900 mt-0.5 truncate"
            title={unit.location}
          >
            {unit.location}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Operational Status
          </p>
          <div className="mt-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide border ${statusStyle.pillClass}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${statusStyle.dotClass}`}
              />
              {statusStyle.label}
            </span>
          </div>
          {nextBooking && (
            <p
              className={`text-[10px] font-bold mt-1 truncate ${
                nextBooking.allocationType === 'HARD_BOOKING'
                  ? 'text-rose-600'
                  : nextBooking.allocationType === 'SOFT_BOOKING'
                    ? 'text-amber-600'
                    : 'text-slate-600'
              }`}
              title={`${nextBooking.referenceNo}: ${nextBooking.reservedFrom} s.d ${nextBooking.reservedTo}`}
            >
              {nextBooking.allocationType === 'HARD_BOOKING'
                ? '🔒'
                : nextBooking.allocationType === 'SOFT_BOOKING'
                  ? '🟡'
                  : '🔧'}{' '}
              {nextBooking.referenceNo} ({activeBookings.length})
            </p>
          )}
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Compliance (SILO)
          </p>
          <div className="mt-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide border ${
                unit.siloOk
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  unit.siloOk ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {unit.siloOk ? 'VALID' : 'EXPIRING SOON'}
            </span>
          </div>
          <p
            className="text-[10px] text-slate-400 mt-1 truncate"
            title={unit.siaNumber}
          >
            SIA : {unit.siaNumber || '-'}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Active Project / Booking
          </p>
          {activeProjectLabel ? (
            <p
              className={`text-xs font-bold mt-1 truncate ${
                unit.status === 'ON_RENTAL'
                  ? 'text-emerald-700'
                  : 'text-slate-900'
              }`}
              title={activeProjectLabel}
            >
              {activeProjectLabel}
            </p>
          ) : (
            <p className="text-xs font-semibold text-slate-500 mt-1">
              Ready in Yard
            </p>
          )}
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Hour Meter
          </p>
          <p className="text-sm font-bold text-slate-900 mt-0.5">
            {unit.hourMeter.toLocaleString('en-US')} hrs
          </p>
        </div>
      </div>

      <div className="border-t border-dashed border-slate-200 my-4" />

      {/* Footer Actions */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onViewDetails(unit)}
          className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-all active:scale-[0.98]"
        >
          <Eye className="w-4 h-4" />
          <span>View Details</span>
        </button>

        <button
          type="button"
          onClick={() => onManage(unit)}
          className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Manage</span>
        </button>
      </div>
    </div>
  );
}
