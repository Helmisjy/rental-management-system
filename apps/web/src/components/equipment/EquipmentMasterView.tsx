'use client';

import type {
  EquipmentAllocationDto,
  EquipmentCategoryDto,
  EquipmentDto,
  EquipmentStatus,
} from '@apexfleet/shared-types';
import {
  Boxes,
  CheckCircle2,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { getStatusBadgeStyle } from '@/lib/constants/equipment-ui';
import { useI18n } from '@/lib/i18n/i18n-context';
import { EquipmentCard } from './EquipmentCard';

export type EquipmentStatusFilter = EquipmentStatus | 'ALL';

const STATUS_PILLS: Array<{ value: EquipmentStatusFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'ON_RENTAL', label: 'On Rental' },
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'UNDER_REPAIR', label: 'Under Repair' },
];

interface EquipmentMasterViewProps {
  fleet: EquipmentDto[];
  categories: EquipmentCategoryDto[];
  allocations: EquipmentAllocationDto[];
  searchQuery: string;
  categoryFilter: string;
  statusFilter: EquipmentStatusFilter;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onStatusChange: (value: EquipmentStatusFilter) => void;
  onViewDetails: (unit: EquipmentDto) => void;
  onManage: (unit: EquipmentDto) => void;
  onEdit: (unit: EquipmentDto) => void;
  onDelete: (unit: EquipmentDto) => void;
  onOpenAddModal: () => void;
  onOpenImportModal: () => void;
}

export function EquipmentMasterView({
  fleet,
  categories,
  allocations,
  searchQuery,
  categoryFilter,
  statusFilter,
  onSearchChange,
  onCategoryChange,
  onStatusChange,
  onViewDetails,
  onManage,
  onEdit,
  onDelete,
  onOpenAddModal,
  onOpenImportModal,
}: EquipmentMasterViewProps) {
  const { t, tStatus } = useI18n();
  const [layoutMode, setLayoutMode] = useState<'card' | 'table'>('card');

  const filteredFleet = fleet.filter((unit) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      unit.code.toLowerCase().includes(query) ||
      unit.model.toLowerCase().includes(query) ||
      unit.serialNo.toLowerCase().includes(query) ||
      unit.location.toLowerCase().includes(query);
    const matchesCategory =
      categoryFilter === 'ALL' || unit.category === categoryFilter;
    const matchesStatus =
      statusFilter === 'ALL' || unit.status === statusFilter;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const pagination = usePagination(
    filteredFleet,
    15,
    `${searchQuery}|${categoryFilter}|${statusFilter}`,
  );

  const totalUnits = fleet.length;
  const rentedUnits = fleet.filter((u) => u.status === 'ON_RENTAL').length;
  const availableUnits = fleet.filter((u) => u.status === 'AVAILABLE').length;
  const validSiaUnits = fleet.filter((u) => u.siloOk).length;
  const expiringSiaUnits = totalUnits - validSiaUnits;

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Module Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('equipment.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('equipment.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
          >
            <Upload className="w-4 h-4 text-slate-600" />
            <span>{t('common.import')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>{t('equipment.addUnit')}</span>
          </button>
        </div>
      </div>

      {/* Summary Widgets */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Fleet
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {totalUnits}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Registered heavy units
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              On Rental
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {rentedUnits}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Active at project sites
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Available
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">
              {availableUnits}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Ready for allocation
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </span>
        </div>

        <button
          type="button"
          onClick={() => onStatusChange('ALL')}
          className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3 text-left hover:border-amber-300 transition-colors"
          title="SIA Compliance Overview"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              SIA Compliance
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {validSiaUnits}/{totalUnits}
            </p>
            <p
              className={`text-[11px] font-semibold mt-0.5 ${
                expiringSiaUnits > 0 ? 'text-amber-600' : 'text-emerald-600'
              }`}
            >
              {expiringSiaUnits > 0
                ? `${expiringSiaUnits} expiring soon`
                : 'All SIA certificates valid'}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
        </button>
      </div>

      {/* Filter & Layout Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={t('equipment.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-400 focus:outline-none text-sm transition-colors"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(event) => onCategoryChange(event.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-400 focus:outline-none text-sm font-medium text-slate-700"
          >
            <option value="ALL">All Categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.name}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STATUS_PILLS.map((pill) => (
              <button
                key={pill.value}
                type="button"
                onClick={() => onStatusChange(pill.value)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                  statusFilter === pill.value
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pill.value === 'ALL' ? t('common.all') : tStatus(pill.value)}
              </button>
            ))}
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMode('card')}
              className={`p-1.5 rounded-lg ${
                layoutMode === 'card'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('table')}
              className={`p-1.5 rounded-lg ${
                layoutMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Equipment List */}
      {layoutMode === 'card' ? (
        filteredFleet.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-sm text-slate-500">
            No equipment matches your current filter.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {pagination.pageItems.map((unit) => (
                <EquipmentCard
                  key={unit.id}
                  unit={unit}
                  allocations={allocations}
                  onViewDetails={onViewDetails}
                  onManage={onManage}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <PaginationBar
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Equipment
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Location / Site
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                    Hour Meter
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Active Project / Booking
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFleet.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-sm text-slate-500"
                    >
                      No equipment matches your current filter.
                    </td>
                  </tr>
                ) : (
                  pagination.pageItems.map((unit) => {
                    const statusStyle = getStatusBadgeStyle(unit.status);
                    const nextBooking = allocations.find(
                      (a) => a.equipmentId === unit.id,
                    );
                    const activeLabel =
                      unit.activeProjectSummary ??
                      (nextBooking
                        ? `${nextBooking.customerName || 'Booked'} · ${nextBooking.referenceNo}`
                        : null);

                    return (
                      <tr
                        key={unit.id}
                        onClick={() => onViewDetails(unit)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <EquipmentThumbnail
                              category={unit.category}
                              photoUrl={unit.categoryPhotoUrl}
                              size="sm"
                            />
                            <div>
                              <p className="text-sm font-bold text-slate-900">
                                {unit.model}
                              </p>
                              <p className="text-xs text-slate-500">
                                {unit.code} · {unit.category} · SN :{' '}
                                {unit.serialNo || '-'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">
                          {unit.location}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyle.pillClass}`}
                          >
                            {statusStyle.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700 text-right">
                          {unit.hourMeter.toLocaleString('en-US')} hrs
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          {activeLabel ? (
                            <span
                              className={
                                unit.status === 'ON_RENTAL'
                                  ? 'text-emerald-700'
                                  : 'text-slate-800'
                              }
                            >
                              {activeLabel}
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              Ready in Yard
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div
                            className="inline-flex items-center gap-1.5"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => onManage(unit)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                            >
                              Manage
                            </button>
                            <ActionMenuDropdown
                              onEdit={() => onEdit(unit)}
                              onDelete={() => onDelete(unit)}
                              ariaLabel={`Actions for ${unit.code}`}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
          />
        </div>
      )}
    </section>
  );
}
