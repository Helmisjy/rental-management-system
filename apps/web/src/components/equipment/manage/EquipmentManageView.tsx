'use client';

import type {
  EquipmentAllocationDto,
  EquipmentDocumentDto,
  EquipmentDto,
  EquipmentLifecycleEventDto,
} from '@apexfleet/shared-types';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CalendarRange,
  FileCheck2,
  Gauge,
  GitCommitHorizontal,
  Hash,
  LayoutGrid,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Truck,
  Unlock,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import {
  fetchEquipmentDocuments,
  fetchEquipmentLifecycle,
} from '@/lib/api/equipment.api';
import { formatDisplayDate } from '@/lib/constants/formatters';
import { EquipmentManageDocumentVaultCard } from './EquipmentManageDocumentVaultCard';
import { EquipmentManageLifecycleCard } from './EquipmentManageLifecycleCard';
import { EquipmentManageSidebarCard } from './EquipmentManageSidebarCard';

type ManageSectionTab =
  | 'all'
  | 'profile'
  | 'bookings'
  | 'lifecycle'
  | 'documents';
type ProfileSubTab = 'identity' | 'operations' | 'compliance';

interface EquipmentManageViewProps {
  unit: EquipmentDto;
  allocations: EquipmentAllocationDto[];
  renewingSia: boolean;
  onBack: () => void;
  onEdit: (unit: EquipmentDto) => void;
  onDelete: (unit: EquipmentDto) => void;
  onRenewSia: (unit: EquipmentDto) => Promise<void>;
  onReleaseAllocation: (id: string, reason: string) => Promise<void>;
  onEquipmentUpdated?: (unit: EquipmentDto) => void;
  onNotifyInfo: (message: string, variant?: 'success' | 'error') => void;
}

export function EquipmentManageView({
  unit,
  allocations,
  renewingSia,
  onBack,
  onEdit,
  onDelete,
  onRenewSia,
  onReleaseAllocation,
  onEquipmentUpdated,
  onNotifyInfo,
}: EquipmentManageViewProps) {
  const [sectionTab, setSectionTab] = useState<ManageSectionTab>('all');
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>('identity');

  const [lifecycleEvents, setLifecycleEvents] = useState<
    EquipmentLifecycleEventDto[]
  >([]);
  const [loadingLifecycle, setLoadingLifecycle] = useState(true);
  const [documents, setDocuments] = useState<EquipmentDocumentDto[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(true);

  const unitBookings = allocations.filter((a) => a.equipmentId === unit.id);

  useEffect(() => {
    let cancelled = false;
    setLoadingLifecycle(true);
    setLoadingDocuments(true);

    void Promise.all([
      fetchEquipmentLifecycle(unit.id)
        .then((events) => {
          if (!cancelled) setLifecycleEvents(events);
        })
        .catch(() => {
          if (!cancelled) setLifecycleEvents([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingLifecycle(false);
        }),
      fetchEquipmentDocuments(unit.id)
        .then((docs) => {
          if (!cancelled) setDocuments(docs);
        })
        .catch(() => {
          if (!cancelled) setDocuments([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingDocuments(false);
        }),
    ]);

    return () => {
      cancelled = true;
    };
  }, [unit.id, unitBookings.length]);

  const sectionTabs: Array<{
    key: ManageSectionTab;
    label: string;
    icon: ReactNode;
  }> = [
    {
      key: 'all',
      label: 'Semua Bagian',
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      key: 'profile',
      label: 'Profil & Teknis',
      icon: <Truck className="w-3.5 h-3.5" />,
    },
    {
      key: 'bookings',
      label: `Booking Schedule (${unitBookings.length})`,
      icon: <CalendarRange className="w-3.5 h-3.5" />,
    },
    {
      key: 'lifecycle',
      label: `Equipment Lifecycle (${lifecycleEvents.length})`,
      icon: <GitCommitHorizontal className="w-3.5 h-3.5" />,
    },
    {
      key: 'documents',
      label: `Document Vault (${documents.length})`,
      icon: <FileCheck2 className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Top Module Bar with Back Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
              Manage Equipment — {unit.code}
            </h1>
            <p className="text-xs text-slate-500">
              {unit.model} · Profil aset, lifecycle operasional aktual, dan
              arsip dokumen SIA (PDF)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={renewingSia}
            onClick={() => void onRenewSia(unit)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${renewingSia ? 'animate-spin' : ''}`}
            />
            <span>{renewingSia ? 'Renewing...' : 'Renew SIA (+1 Yr)'}</span>
          </button>

          <div className="bg-white border border-slate-200 rounded-xl p-0.5 shadow-sm">
            <ActionMenuDropdown
              onEdit={() => onEdit(unit)}
              onDelete={() => onDelete(unit)}
              ariaLabel={`Actions for ${unit.code}`}
            />
          </div>
        </div>
      </div>

      {/* 2-Column Enterprise Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-4 xl:sticky xl:top-0">
          <EquipmentManageSidebarCard unit={unit} />
        </div>

        {/* RIGHT COLUMN */}
        <div className="xl:col-span-8 space-y-5">
          {/* Top Pill-Tab Navigation Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-2 shadow-sm flex items-center gap-1.5 overflow-x-auto">
            {sectionTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSectionTab(tab.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  sectionTab === tab.key
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Section 1: Equipment Profile & Technical Specifications */}
          {(sectionTab === 'all' || sectionTab === 'profile') && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Equipment Identity, Technical & Compliance Profile
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Identitas unit, penempatan operasional, dan sertifikasi
                    kepatuhan K3 (SIA/SILO).
                  </p>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 self-start lg:self-auto">
                  {(
                    [
                      { key: 'identity', label: 'Identitas' },
                      { key: 'operations', label: 'Operasional' },
                      { key: 'compliance', label: 'Kepatuhan SIA' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => setProfileSubTab(sub.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        profileSubTab === sub.key
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {profileSubTab === 'identity' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <InfoFieldCard
                    icon={<Truck className="w-4 h-4" />}
                    label="Brand & Model"
                    value={unit.model}
                    subtext={`Code : ${unit.code}`}
                  />
                  <InfoFieldCard
                    icon={<Tag className="w-4 h-4" />}
                    label="Equipment Category"
                    value={
                      unit.capacity
                        ? `${unit.category} · ${unit.capacity}`
                        : unit.category
                    }
                  />
                  <InfoFieldCard
                    icon={<Hash className="w-4 h-4" />}
                    label="Serial Number"
                    value={unit.serialNo || '-'}
                  />
                  <InfoFieldCard
                    icon={<Calendar className="w-4 h-4" />}
                    label="Registered Date"
                    value={formatDisplayDate(unit.createdAt)}
                  />
                </div>
              )}

              {profileSubTab === 'operations' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <InfoFieldCard
                    icon={<MapPin className="w-4 h-4" />}
                    label="Current Location / Site"
                    value={unit.location}
                  />
                  <InfoFieldCard
                    icon={<Gauge className="w-4 h-4" />}
                    label="Hour Meter Reading"
                    value={`${unit.hourMeter.toLocaleString('en-US')} hrs`}
                  />
                  <InfoFieldCard
                    icon={<ShieldCheck className="w-4 h-4" />}
                    label="Atomic Lock Record"
                    value={unit.lockedBy}
                  />
                  <InfoFieldCard
                    icon={<Building2 className="w-4 h-4" />}
                    label="Operational Status"
                    value={unit.status.replace(/_/g, ' ')}
                  />
                </div>
              )}

              {profileSubTab === 'compliance' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <InfoFieldCard
                    icon={<ShieldCheck className="w-4 h-4" />}
                    label="SIA Certificate Number"
                    value={unit.siaNumber || 'Not Registered'}
                  />
                  <InfoFieldCard
                    icon={<Building2 className="w-4 h-4" />}
                    label="Issuing Authority"
                    value={unit.siaIssuer || 'Disnaker'}
                  />
                  <InfoFieldCard
                    icon={<Calendar className="w-4 h-4" />}
                    label="SIA Expiry Date"
                    value={formatDisplayDate(unit.siaExpiry)}
                    subtext={
                      unit.siloOk
                        ? 'Status : Valid & Compliant'
                        : 'Status : Expiring Soon / Expired — Renewal Required'
                    }
                  />
                  <InfoFieldCard
                    icon={<Hash className="w-4 h-4" />}
                    label="Record Version (Optimistic Lock)"
                    value={`v${unit.version}`}
                  />
                </div>
              )}
            </div>
          )}

          {/* Section 1.5: Booking & Allocation Schedule */}
          {(sectionTab === 'all' || sectionTab === 'bookings') && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <CalendarRange className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Booking & Allocation Schedule
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Jadwal pemakaian unit (Soft Booking Quotation, Hard Booking
                    SO, & Maintenance Block) beserta PIC Marketing.
                  </p>
                </div>
              </div>

              {unitBookings.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                  Belum ada jadwal booking aktif untuk unit {unit.code}. Unit
                  terbuka penuh untuk penawaran Marketing.
                </div>
              ) : (
                <div className="space-y-3">
                  {unitBookings.map((booking) => {
                    const siaExpiresMidContract =
                      unit.siaExpiry < booking.reservedTo;
                    return (
                      <div
                        key={booking.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                booking.allocationType === 'HARD_BOOKING'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : booking.allocationType === 'SOFT_BOOKING'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-900 text-white border-slate-900'
                              }`}
                            >
                              {booking.allocationType.replace(/_/g, ' ')}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900">
                              {booking.referenceNo}
                            </span>
                            <span className="text-xs text-slate-500">
                              {formatDisplayDate(booking.reservedFrom)} s.d{' '}
                              {formatDisplayDate(booking.reservedTo)}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-800">
                            {booking.customerName} — {booking.projectName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            PIC Marketing :{' '}
                            <strong>{booking.marketingPic}</strong>
                            {booking.expiresAt
                              ? ` · Auto-Release Hold : ${formatDisplayDate(booking.expiresAt)}`
                              : ''}
                          </p>
                          {siaExpiresMidContract && (
                            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                              Proactive K3 Alert: SIA unit habis pada{' '}
                              {formatDisplayDate(unit.siaExpiry)} (di tengah
                              periode booking!)
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void onReleaseAllocation(
                              booking.id,
                              `Released / Maintenance Override from Equipment Master (${unit.code})`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold shrink-0 self-start sm:self-center"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Release / Override
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Section 2: Real Equipment Lifecycle Timeline */}
          {(sectionTab === 'all' || sectionTab === 'lifecycle') && (
            <EquipmentManageLifecycleCard
              events={lifecycleEvents}
              loading={loadingLifecycle}
            />
          )}

          {/* Section 3: Real SIA PDF Document Vault */}
          {(sectionTab === 'all' || sectionTab === 'documents') && (
            <EquipmentManageDocumentVaultCard
              unit={unit}
              documents={documents}
              loading={loadingDocuments}
              onUploaded={(doc, updatedUnit) => {
                setDocuments((prev) => [doc, ...prev]);
                onEquipmentUpdated?.(updatedUnit);
              }}
              onDeleted={(docId) => {
                setDocuments((prev) => prev.filter((d) => d.id !== docId));
              }}
              onNotify={onNotifyInfo}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function InfoFieldCard({
  icon,
  label,
  value,
  subtext,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  subtext?: string;
}) {
  return (
    <div className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/40 flex items-start gap-3">
      <span className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center shrink-0 shadow-xs">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <p className="text-sm font-bold text-slate-900 mt-0.5 break-words">
          {value}
        </p>
        {subtext && (
          <p className="text-[11px] text-slate-500 mt-0.5">{subtext}</p>
        )}
      </div>
    </div>
  );
}
