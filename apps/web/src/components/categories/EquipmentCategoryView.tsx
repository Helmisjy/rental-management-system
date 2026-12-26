'use client';

import type { EquipmentCategoryDto } from '@apexfleet/shared-types';
import {
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  Search,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { getFallbackImageUrl } from '@/lib/constants/equipment-ui';
import { useI18n } from '@/lib/i18n/i18n-context';

interface EquipmentCategoryViewProps {
  categories: EquipmentCategoryDto[];
  onOpenAddModal: () => void;
  onEdit: (category: EquipmentCategoryDto) => void;
  onDelete: (category: EquipmentCategoryDto) => void;
}

export function EquipmentCategoryView({
  categories,
  onOpenAddModal,
  onEdit,
  onDelete,
}: EquipmentCategoryViewProps) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [layoutMode, setLayoutMode] = useState<'card' | 'list'>('card');

  const filteredCategories = categories.filter((category) => {
    const query = searchQuery.trim().toLowerCase();
    return !query || category.name.toLowerCase().includes(query);
  });

  const pagination = usePagination(filteredCategories, 15, searchQuery);

  const totalUnitsAcrossCategories = categories.reduce(
    (sum, cat) => sum + cat.equipmentCount,
    0,
  );

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Module Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('categories.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('categories.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('categories.add')}</span>
        </button>
      </div>

      {/* Search & View Toggle Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari nama kategori alat..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-400 focus:outline-none text-sm transition-colors"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <p className="text-xs text-slate-500 font-medium">
            <strong className="text-slate-900">
              {filteredCategories.length}
            </strong>{' '}
            kategori ·{' '}
            <strong className="text-slate-900">
              {totalUnitsAcrossCategories}
            </strong>{' '}
            total unit
          </p>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMode('card')}
              className={`p-1.5 rounded-lg transition-colors ${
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
              onClick={() => setLayoutMode('list')}
              className={`p-1.5 rounded-lg transition-colors ${
                layoutMode === 'list'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Empty State / Card Grid / List Table */}
      {filteredCategories.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center space-y-2">
          <FolderKanban className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            {categories.length === 0
              ? 'Belum ada kategori alat berat'
              : 'Kategori tidak ditemukan'}
          </p>
          <p className="text-xs text-slate-500">
            {categories.length === 0
              ? 'Klik "Add Category" untuk menambahkan kategori pertama.'
              : 'Coba ubah kata kunci pencarian Anda.'}
          </p>
        </div>
      ) : layoutMode === 'card' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {pagination.pageItems.map((category) => (
              <div
                key={category.id}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 flex flex-col"
              >
                <div className="relative h-40 bg-slate-100 rounded-t-2xl overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={category.photoUrl || getFallbackImageUrl(category.name)}
                    alt={category.name}
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.src = getFallbackImageUrl(
                        category.name,
                      );
                    }}
                    className="w-full h-full object-cover object-center"
                  />
                  <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-sm text-white text-[11px] font-semibold">
                    <Truck className="w-3 h-3" />
                    {category.equipmentCount} unit
                  </span>
                </div>

                <div className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3
                      className="text-sm font-bold text-slate-900 truncate"
                      title={category.name}
                    >
                      {category.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {category.equipmentCount} unit terdaftar
                    </p>
                  </div>

                  <ActionMenuDropdown
                    onEdit={() => onEdit(category)}
                    onDelete={() => onDelete(category)}
                    ariaLabel={`Actions for ${category.name}`}
                  />
                </div>
              </div>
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
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-visible">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Category
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-center">
                    Total Units
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Photo Sync
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Last Updated
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.pageItems.map((category) => (
                  <tr key={category.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <EquipmentThumbnail
                          category={category.name}
                          photoUrl={category.photoUrl}
                          size="sm"
                        />
                        <p className="text-sm font-bold text-slate-900">
                          {category.name}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                          category.equipmentCount > 0
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        <Truck className="w-3 h-3" />
                        {category.equipmentCount} unit
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-emerald-700 font-semibold">
                      Auto-synced to Master Card
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {category.updatedAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <ActionMenuDropdown
                        onEdit={() => onEdit(category)}
                        onDelete={() => onDelete(category)}
                        ariaLabel={`Actions for ${category.name}`}
                      />
                    </td>
                  </tr>
                ))}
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
