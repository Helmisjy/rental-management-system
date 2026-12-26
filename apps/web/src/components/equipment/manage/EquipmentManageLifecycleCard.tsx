'use client';

import type {
  EquipmentLifecycleEventDto,
  EquipmentLifecycleEventType,
} from '@apexfleet/shared-types';
import { GitCommitHorizontal, Loader2 } from 'lucide-react';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { formatDisplayDate } from '@/lib/constants/formatters';

interface EquipmentManageLifecycleCardProps {
  events: EquipmentLifecycleEventDto[];
  loading: boolean;
}

const EVENT_STYLE: Record<
  EquipmentLifecycleEventType,
  { badgeClass: string; dotClass: string }
> = {
  UNIT_CREATED: {
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  SOFT_BOOKING: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-400',
  },
  HARD_BOOKING: {
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-600',
  },
  MAINTENANCE_BLOCK: {
    badgeClass: 'bg-slate-800 text-white border-slate-900',
    dotClass: 'bg-slate-800',
  },
  ALLOCATION_RELEASED: {
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  DO_CREATED: {
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  DO_DELIVERED: {
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-600',
  },
  DO_RETURNED: {
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
};

export function EquipmentManageLifecycleCard({
  events,
  loading,
}: EquipmentManageLifecycleCardProps) {
  const pagination = usePagination(events, 5, String(events.length));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
          <GitCommitHorizontal className="w-5 h-5" />
        </span>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-extrabold text-slate-900">
              Equipment Lifecycle & Operational Timeline
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
              {events.length} Events
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Riwayat aktual unit berdasarkan registrasi master, booking
            (Soft/Hard), dan Delivery Order (Mobilisasi & Return).
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
          <span>Memuat riwayat lifecycle aktual...</span>
        </div>
      ) : events.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
          Belum ada aktivitas operasional tercatat untuk unit ini.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[9px] before:top-3 before:bottom-3 before:w-[2px] before:bg-slate-200">
            {pagination.pageItems.map((item) => {
              const style = EVENT_STYLE[item.eventType] ?? EVENT_STYLE.UNIT_CREATED;
              return (
                <div key={item.id} className="relative">
                  <span
                    className={`absolute -left-6 top-4 w-5 h-5 rounded-full ${style.dotClass} border-4 border-white shadow-sm`}
                  />
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 hover:bg-white hover:border-slate-300 transition-colors space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${style.badgeClass}`}
                        >
                          {item.badgeLabel}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {formatDisplayDate(item.occurredAt)}
                        </span>
                      </div>
                      {item.referenceNo && (
                        <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {item.referenceNo}
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">
                      {item.title}
                    </h4>

                    <div>
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-[11px] font-semibold text-slate-700">
                        {item.transitionLabel}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationBar
            compact
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            pageSizeOptions={[5, 10, 20]}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      )}
    </div>
  );
}
