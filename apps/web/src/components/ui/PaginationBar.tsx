'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n/i18n-context';

export interface UsePaginationResult<T> {
  pageItems: T[];
  page: number;
  setPage: (next: number) => void;
  pageSize: number;
  setPageSize: (next: number) => void;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

/**
 * 0ms client-side pagination hook. Automatically clamps page within bounds
 * and resets to page 1 whenever `resetKey` or `pageSize` changes.
 */
export function usePagination<T>(
  items: T[],
  defaultPageSize = 15,
  resetKey?: string,
): UsePaginationResult<T> {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  return {
    pageItems,
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
  };
}

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  compact?: boolean;
  className?: string;
}

function buildPageNumbers(
  current: number,
  total: number,
): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  pageSizeOptions = [15, 30, 50, 100],
  onPageChange,
  onPageSizeChange,
  compact = false,
  className = '',
}: PaginationBarProps) {
  const { locale } = useI18n();

  if (totalItems === 0) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);
  const pageNumbers = buildPageNumbers(page, totalPages);

  const summaryText =
    locale === 'ja'
      ? `${totalItems}件中 ${start}–${end}件を表示`
      : locale === 'en'
        ? `Showing ${start}–${end} of ${totalItems}`
        : `Menampilkan ${start}–${end} dari ${totalItems}`;

  const perPageLabel =
    locale === 'ja' ? '表示:' : locale === 'en' ? 'Rows:' : 'Per hal.:';

  const prevLabel =
    locale === 'ja' ? '前へ' : locale === 'en' ? 'Prev' : 'Sebelumnya';
  const nextLabel =
    locale === 'ja' ? '次へ' : locale === 'en' ? 'Next' : 'Berikutnya';

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
        compact ? 'pt-3 border-t border-slate-100' : 'px-4 py-3 border-t border-slate-200 bg-slate-50/50'
      } ${className}`}
    >
      <div className="flex items-center gap-3 flex-wrap text-xs text-slate-600">
        <span className="font-medium">{summaryText}</span>
        <div className="inline-flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400 font-semibold">
            {perPageLabel}
          </span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label={perPageLabel}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 focus:border-slate-400 focus:outline-none"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-1 self-end sm:self-auto">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label={prevLabel}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-slate-700 transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{prevLabel}</span>
        </button>

        <div className="inline-flex items-center gap-1">
          {pageNumbers.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`el-${idx}`}
                className="px-1.5 text-xs font-bold text-slate-400 select-none"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-bold transition-colors ${
                  item === page
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label={nextLabel}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none text-xs font-semibold text-slate-700 transition-colors"
        >
          <span className="hidden sm:inline">{nextLabel}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
