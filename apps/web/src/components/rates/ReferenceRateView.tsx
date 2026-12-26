'use client';

import {
  BILLING_UOMS,
  type BillingUom,
  type EquipmentCategoryDto,
  type ReferenceRateDto,
} from '@apexfleet/shared-types';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface ReferenceRateViewProps {
  rates: ReferenceRateDto[];
  categories: EquipmentCategoryDto[];
  onOpenAddModal: () => void;
  onEdit: (rate: ReferenceRateDto) => void;
  onDelete: (rate: ReferenceRateDto) => void;
}

export function ReferenceRateView({
  rates,
  categories,
  onOpenAddModal,
  onEdit,
  onDelete,
}: ReferenceRateViewProps) {
  const { t } = useI18n();
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [uomFilter, setUomFilter] = useState<'ALL' | BillingUom>('ALL');

  const filtered = rates.filter((rate) => {
    const matchCat =
      categoryFilter === 'ALL' || rate.categoryId === categoryFilter;
    const matchUom = uomFilter === 'ALL' || rate.uom === uomFilter;
    return matchCat && matchUom;
  });

  const pagination = usePagination(
    filtered,
    15,
    `${categoryFilter}|${uomFilter}`,
  );

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Module Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('rates.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('rates.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('rates.add')}</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-400 focus:outline-none text-sm font-medium text-slate-700 max-w-xs"
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setUomFilter('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              uomFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All MoM
          </button>
          {BILLING_UOMS.map((uom) => (
            <button
              key={uom}
              type="button"
              onClick={() => setUomFilter(uom)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                uomFilter === uom
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {uom}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-visible">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Category
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  MoM / UoM
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Std Hours/Mo
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  Base Rate
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  Overtime / Hr
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  Mob / Demob
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    Belum ada Reference Rate untuk filter ini.
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((rate) => (
                  <tr key={rate.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <EquipmentThumbnail
                          category={rate.categoryName}
                          photoUrl={rate.categoryPhotoUrl}
                          size="sm"
                        />
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {rate.categoryName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {rate.notes || 'Standard tariff'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {rate.uom}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                      {rate.standardHoursPerMonth} hrs/mo
                    </td>
                    <td className="px-4 py-3.5 text-xs font-bold text-slate-900 text-right whitespace-nowrap">
                      {formatIdr(rate.baseRate)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 text-right whitespace-nowrap">
                      {formatIdr(rate.overtimeRate)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 text-right whitespace-nowrap">
                      {formatIdr(rate.mobDemobFee)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <ActionMenuDropdown
                        onEdit={() => onEdit(rate)}
                        onDelete={() => onDelete(rate)}
                        ariaLabel={`Actions for ${rate.categoryName}`}
                      />
                    </td>
                  </tr>
                ))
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
    </section>
  );
}
