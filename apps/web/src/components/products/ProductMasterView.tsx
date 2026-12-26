'use client';

import type { ProductDto } from '@apexfleet/shared-types';
import { BookOpen, Package, Plus, Receipt, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useI18n } from '@/lib/i18n/i18n-context';

interface ProductMasterViewProps {
  products: ProductDto[];
  onOpenAddModal: () => void;
  onEdit: (product: ProductDto) => void;
  onDelete: (product: ProductDto) => void;
}

const ROLE_BADGE: Record<string, string> = {
  EQUIPMENT_RENTAL: 'bg-slate-900 text-white border-slate-900',
  EQUIPMENT_OT: 'bg-sky-50 text-sky-700 border-sky-200',
  MOB_DEMOB: 'bg-amber-50 text-amber-800 border-amber-200',
  OPERATOR_RATE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OPERATOR_OT: 'bg-teal-50 text-teal-700 border-teal-200',
  ADDITIONAL_CHARGE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export function ProductMasterView({
  products,
  onOpenAddModal,
  onEdit,
  onDelete,
}: ProductMasterViewProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.incomeAccountCode.toLowerCase().includes(q) ||
        p.incomeAccountName.toLowerCase().includes(q),
    );
  }, [products, search]);

  const distinctCoa = new Set(products.map((p) => p.incomeAccountCode)).size;
  const pph23Count = products.filter((p) => p.isPph23Object).length;
  const pagination = usePagination(filtered, 15, search);

  return (
    <section className="space-y-5 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('products.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('products.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t('products.add')}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Products
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {products.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Mapped Income CoA
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">
              {distinctCoa} Akun
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Objek PPh 23 (2%)
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {pph23Count} / {products.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk atau kode CoA (mis. 4101, 4102)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {filtered.length} produk
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">Code</th>
                <th className="px-4 py-3 font-bold text-slate-600">Product</th>
                <th className="px-4 py-3 font-bold text-slate-600">Role</th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Income Account (CoA)
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  Tax Flags
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-extrabold text-slate-900">
                    {p.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{p.name}</p>
                    {p.description && (
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                        {p.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                        ROLE_BADGE[p.productRole] ??
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {p.productRole.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                      <span className="font-mono font-extrabold text-slate-900">
                        {p.incomeAccountCode}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>{p.incomeAccountName}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex items-center gap-1">
                      {p.isPpnApplicable && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                          PPN 11%
                        </span>
                      )}
                      {p.isPph23Object && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                          PPh 23
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <ActionMenuDropdown
                      onEdit={() => onEdit(p)}
                      onDelete={() => onDelete(p)}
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
    </section>
  );
}
