'use client';

import type {
  AccountingPeriodDto,
  CoaDto,
  JournalEntryDto,
} from '@apexfleet/shared-types';
import { BookOpen, CalendarClock, Lock, Unlock } from 'lucide-react';
import { useState } from 'react';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

interface AccountingJournalViewProps {
  journals: JournalEntryDto[];
  coas: CoaDto[];
  periods: AccountingPeriodDto[];
  onTogglePeriod: (period: AccountingPeriodDto) => Promise<void>;
}

export function AccountingJournalView({
  journals,
  coas,
  periods,
  onTogglePeriod,
}: AccountingJournalViewProps) {
  const { can } = useAuth();
  const { t } = useI18n();
  const canTogglePeriod = can('accounting', 'APPROVE');
  const [tab, setTab] = useState<'journals' | 'coa' | 'periods'>('journals');

  const journalsPagination = usePagination(journals, 15, 'journals');
  const coasPagination = usePagination(coas, 15, 'coa');
  const periodsPagination = usePagination(periods, 15, 'periods');

  return (
    <section className="space-y-5 animate-fade-in-up">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
          {t('accounting.title')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          {t('accounting.subtitle')}
        </p>
      </div>

      <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 gap-1 shadow-sm">
        {(
          [
            { key: 'journals', label: `General Ledger (${journals.length})` },
            { key: 'coa', label: `Chart of Accounts (${coas.length})` },
            { key: 'periods', label: `Period Lock (${periods.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              tab === t.key
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'journals' && (
        <div className="space-y-4">
          {journals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400">
              <BookOpen className="w-7 h-7 mx-auto mb-2 text-slate-300" />
              Belum ada jurnal yang terposting. Approve sebuah Sales Invoice
              untuk melihat Auto-Journal PSAK 72 muncul di sini secara otomatis.
            </div>
          ) : (
            journalsPagination.pageItems.map((j) => (
              <div
                key={j.id}
                className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs"
              >
                <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-extrabold">
                      {j.journalNo}
                    </span>{' '}
                    · <span>{formatDisplayDate(j.entryDate)}</span> ·{' '}
                    <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold">
                      {j.periodLabel}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-300">
                    {j.description}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2 font-bold text-slate-600">
                          CoA
                        </th>
                        <th className="px-4 py-2 font-bold text-slate-600">
                          Unit Tag
                        </th>
                        <th className="px-4 py-2 font-bold text-slate-600">
                          Description
                        </th>
                        <th className="px-4 py-2 font-bold text-slate-600 text-right">
                          Debit
                        </th>
                        <th className="px-4 py-2 font-bold text-slate-600 text-right">
                          Credit
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {j.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2 font-semibold text-slate-900">
                            <span className="font-mono font-extrabold">
                              {l.coaCode}
                            </span>{' '}
                            — {l.coaName}
                          </td>
                          <td className="px-4 py-2 font-mono text-slate-500">
                            {l.equipmentCode ?? '-'}
                          </td>
                          <td className="px-4 py-2 text-slate-600">
                            {l.description}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-bold">
                            {l.debit > 0 ? formatIdr(l.debit) : '-'}
                          </td>
                          <td className="px-4 py-2 text-right font-mono font-bold">
                            {l.credit > 0 ? formatIdr(l.credit) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200 font-mono font-extrabold">
                      <tr>
                        <td colSpan={3} className="px-4 py-2 text-right">
                          TOTAL (DEBIT === KREDIT)
                        </td>
                        <td className="px-4 py-2 text-right text-emerald-700">
                          {formatIdr(j.totalDebit)}
                        </td>
                        <td className="px-4 py-2 text-right text-emerald-700">
                          {formatIdr(j.totalCredit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ))
          )}
          {journals.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <PaginationBar
                page={journalsPagination.page}
                totalPages={journalsPagination.totalPages}
                totalItems={journalsPagination.totalItems}
                pageSize={journalsPagination.pageSize}
                onPageChange={journalsPagination.setPage}
                onPageSizeChange={journalsPagination.setPageSize}
              />
            </div>
          )}
        </div>
      )}

      {tab === 'coa' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">Code</th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Account Name
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">Type</th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Normal Balance
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coasPagination.pageItems.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono font-extrabold text-slate-900">
                    {c.code}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">
                    {c.name}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {c.accountType}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-slate-600">
                    {c.normalBalance}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationBar
            page={coasPagination.page}
            totalPages={coasPagination.totalPages}
            totalItems={coasPagination.totalItems}
            pageSize={coasPagination.pageSize}
            onPageChange={coasPagination.setPage}
            onPageSizeChange={coasPagination.setPageSize}
          />
        </div>
      )}

      {tab === 'periods' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/60 text-xs text-slate-600 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-slate-500" />
            Jika suatu bulan di-<strong>CLOSED</strong>, jurnal cut-off lintas
            bulan untuk bulan tsb otomatis bergeser ke tanggal 1 bulan{' '}
            <strong>OPEN</strong> terdekat.
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">Period</th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  Status
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  Closed By
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {periodsPagination.pageItems.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-extrabold text-slate-900">
                    {p.label}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                        p.status === 'OPEN'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {p.closedBy ?? '-'}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {canTogglePeriod ? (
                      <button
                        type="button"
                        onClick={() => void onTogglePeriod(p)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold ${
                          p.status === 'OPEN'
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                        }`}
                      >
                        {p.status === 'OPEN' ? (
                          <>
                            <Lock className="w-3.5 h-3.5" /> Close Period
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" /> Re-Open
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        View Only
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationBar
            page={periodsPagination.page}
            totalPages={periodsPagination.totalPages}
            totalItems={periodsPagination.totalItems}
            pageSize={periodsPagination.pageSize}
            onPageChange={periodsPagination.setPage}
            onPageSizeChange={periodsPagination.setPageSize}
          />
        </div>
      )}
    </section>
  );
}
