'use client';

import type { PartyDto, PartyType } from '@apexfleet/shared-types';
import { Building2, Plus, Search, Store, Upload, Users } from 'lucide-react';
import { useState } from 'react';
import { ActionMenuDropdown } from '@/components/ui/ActionMenuDropdown';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface PartyMasterViewProps {
  parties: PartyDto[];
  onOpenAddModal: () => void;
  onOpenImportModal: () => void;
  onEdit: (party: PartyDto) => void;
  onDelete: (party: PartyDto) => void;
}

type PartyFilterType = 'ALL' | PartyType;

const TYPE_PILLS: Array<{ value: PartyFilterType; label: string }> = [
  { value: 'ALL', label: 'All Partners' },
  { value: 'CUSTOMER', label: 'Customers' },
  { value: 'VENDOR', label: 'Vendors' },
  { value: 'BOTH', label: 'Both' },
];

export function PartyMasterView({
  parties,
  onOpenAddModal,
  onOpenImportModal,
  onEdit,
  onDelete,
}: PartyMasterViewProps) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<PartyFilterType>('ALL');

  const filtered = parties.filter((party) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      party.code.toLowerCase().includes(q) ||
      party.name.toLowerCase().includes(q) ||
      party.npwp.toLowerCase().includes(q) ||
      party.picName.toLowerCase().includes(q);
    const matchesType =
      typeFilter === 'ALL' ||
      party.partyType === typeFilter ||
      (typeFilter !== 'BOTH' && party.partyType === 'BOTH');
    return matchesQ && matchesType;
  });

  const pagination = usePagination(filtered, 15, `${searchQuery}|${typeFilter}`);

  const customerCount = parties.filter(
    (p) => p.partyType === 'CUSTOMER' || p.partyType === 'BOTH',
  ).length;
  const vendorCount = parties.filter(
    (p) => p.partyType === 'VENDOR' || p.partyType === 'BOTH',
  ).length;

  return (
    <section className="space-y-5 animate-fade-in-up">
      {/* Module Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            {t('parties.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('parties.subtitle')}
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
            <span>{t('parties.add')}</span>
          </button>
        </div>
      </div>

      {/* Summary Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Partners
            </p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {parties.length}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active Customers
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {customerCount}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active Vendors
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">
              {vendorCount}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <Store className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode, nama perusahaan, NPWP, atau PIC..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-slate-400 focus:outline-none text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {TYPE_PILLS.map((pill) => (
            <button
              key={pill.value}
              type="button"
              onClick={() => setTypeFilter(pill.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                typeFilter === pill.value
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {pill.label}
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
                  Partner
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Type
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  NPWP
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  PIC & Contact
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Terms & Rating / Tags
                </th>
                <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                  Credit Limit (IDR)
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
                    Belum ada data partner yang cocok.
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((party) => (
                  <tr key={party.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <p className="text-sm font-bold text-slate-900">
                        {party.name}
                      </p>
                      <p className="text-xs text-slate-500">{party.code}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          party.partyType === 'CUSTOMER'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : party.partyType === 'VENDOR'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {party.partyType}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-slate-700">
                      {party.npwp || '-'}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-900">
                        {party.picName || '-'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {party.email || party.phone || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-700">
                        NET {party.paymentTermsDays}
                      </p>
                      {party.partyType !== 'VENDOR' ? (
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              party.creditHold ||
                              party.creditTier === 'CREDIT_HOLD'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : party.creditTier === 'TIER_C_WATCHLIST'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : party.creditTier === 'TIER_A_EXCELLENT'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {party.creditHold
                              ? 'CREDIT HOLD'
                              : party.creditTier.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Score {party.paymentScore}
                          </span>
                        </div>
                      ) : (
                        <div className="mt-1 flex items-center gap-1 flex-wrap max-w-[220px]">
                          {party.vendorSpecializations.length === 0 ? (
                            <span className="text-[10px] text-slate-400">
                              No tags
                            </span>
                          ) : (
                            party.vendorSpecializations.map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {tag}
                              </span>
                            ))
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-bold text-slate-900 text-right whitespace-nowrap">
                      {party.creditLimit > 0 ? formatIdr(party.creditLimit) : '-'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <ActionMenuDropdown
                        onEdit={() => onEdit(party)}
                        onDelete={() => onDelete(party)}
                        ariaLabel={`Actions for ${party.name}`}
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
