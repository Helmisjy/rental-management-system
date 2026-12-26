'use client';

import type { DeliveryOrderDto, SalesOrderDto } from '@apexfleet/shared-types';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coins,
  Eye,
  GitBranch,
  Plus,
  RotateCcw,
  Search,
  Truck,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ApprovalStatusSubBadge } from '@/components/approvals/ApprovalWorkflowPanel';
import { PaginationBar, usePagination } from '@/components/ui/PaginationBar';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';
import { useI18n } from '@/lib/i18n/i18n-context';

export type DoQueueTab = 'ALL' | 'PENDING_DISPATCH' | 'DELIVERED' | 'RETURNED';

interface DeliveryOrderListViewProps {
  deliveryOrders: DeliveryOrderDto[];
  salesOrders?: SalesOrderDto[];
  initialQueueTab?: DoQueueTab;
  onOpenCreate: () => void;
  onOpenCreateForSo?: (salesOrderId: string, sequenceNo: number) => void;
  onOpenDetail: (doItem: DeliveryOrderDto) => void;
  onOpenDeliver: (doItem: DeliveryOrderDto) => void;
  onOpenReturn: (doItem: DeliveryOrderDto) => void;
}

const DO_STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-amber-50 text-amber-800 border-amber-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RETURNED: 'bg-sky-50 text-sky-700 border-sky-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function DeliveryOrderListView({
  deliveryOrders,
  salesOrders = [],
  initialQueueTab = 'ALL',
  onOpenCreate,
  onOpenCreateForSo,
  onOpenDetail,
  onOpenDeliver,
  onOpenReturn,
}: DeliveryOrderListViewProps) {
  const { can, isOwnOnly } = useAuth();
  const { t, tStatus } = useI18n();
  const canCreateDo = can('delivery_orders', 'CREATE');
  const ownLeadsMode = isOwnOnly('delivery_orders');
  const [search, setSearch] = useState('');
  const [queueTab, setQueueTab] = useState<DoQueueTab>(initialQueueTab);
  const [salesPicFilter, setSalesPicFilter] = useState<string>('ALL');

  useEffect(() => {
    setQueueTab(initialQueueTab);
  }, [initialQueueTab]);

  const salesPicOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of deliveryOrders) {
      if (d.salesPicId && d.salesPicName) {
        map.set(d.salesPicId, d.salesPicName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [deliveryOrders]);

  const pendingCount = deliveryOrders.filter((d) => d.status === 'DRAFT').length;
  const deliveredCount = deliveryOrders.filter(
    (d) => d.status === 'DELIVERED',
  ).length;
  const returnedCount = deliveryOrders.filter(
    (d) => d.status === 'RETURNED',
  ).length;
  const totalRecognizedMobDemob = deliveryOrders.reduce(
    (sum, d) => sum + d.totalRecognizedMobDemob,
    0,
  );

  // Two-Layer Handoff Queue: Confirmed/Active SOs whose equipment periods don't have an active DO yet (0 extra queries!)
  const readyForDispatchRows = useMemo(() => {
    const activeDoKeys = new Set(
      deliveryOrders
        .filter((d) => d.status !== 'CANCELLED')
        .map((d) => `${d.salesOrderId}:${d.sequenceNo}`),
    );
    const rows: Array<{
      soId: string;
      soNo: string;
      customerName: string;
      projectName: string;
      salesPicName: string;
      sequenceNo: number;
      equipmentType: string;
      capacity: string;
      recommendedCode: string | null;
      startDate: string;
      endDate: string;
      needsUnitAssignment: boolean;
      conflictNote?: string;
    }> = [];

    for (const so of salesOrders) {
      if (so.status !== 'CONFIRMED' && so.status !== 'ACTIVE') continue;
      for (let idx = 0; idx < so.equipmentPeriods.length; idx += 1) {
        const p = so.equipmentPeriods[idx];
        const seq = p.sequence || idx + 1;
        if (activeDoKeys.has(`${so.id}:${seq}`)) continue;
        rows.push({
          soId: so.id,
          soNo: so.soNo,
          customerName: so.customerName,
          projectName: so.projectName,
          salesPicName: so.salesPicName,
          sequenceNo: seq,
          equipmentType: p.equipmentType,
          capacity: p.capacity,
          recommendedCode: p.equipmentCode || null,
          startDate: p.startDate,
          endDate: p.endDate,
          needsUnitAssignment:
            !p.equipmentId || p.status === 'PENDING_UNIT_ASSIGNMENT',
          conflictNote: p.conflictNote,
        });
      }
    }
    return rows;
  }, [salesOrders, deliveryOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deliveryOrders.filter((d) => {
      if (queueTab === 'PENDING_DISPATCH' && d.status !== 'DRAFT') return false;
      if (queueTab === 'DELIVERED' && d.status !== 'DELIVERED') return false;
      if (queueTab === 'RETURNED' && d.status !== 'RETURNED') return false;
      if (salesPicFilter !== 'ALL') {
        if (salesPicFilter === 'UNASSIGNED') {
          if (d.salesPicId) return false;
        } else if (d.salesPicId !== salesPicFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        d.doNo.toLowerCase().includes(q) ||
        d.salesOrderNo.toLowerCase().includes(q) ||
        d.orderedEquipment.toLowerCase().includes(q) ||
        d.equipmentCode.toLowerCase().includes(q) ||
        d.customerName.toLowerCase().includes(q) ||
        d.salesPicName.toLowerCase().includes(q)
      );
    });
  }, [deliveryOrders, search, queueTab, salesPicFilter]);

  const pagination = usePagination(
    filtered,
    15,
    `${search}|${queueTab}|${salesPicFilter}`,
  );

  return (
    <section className="space-y-5 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              {t('deliveryOrders.title')}
            </h1>
            {ownLeadsMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                <UserCheck className="w-3 h-3" />
                {t('common.ownLeadsMode')}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('deliveryOrders.subtitle')}
          </p>
        </div>

        {canCreateDo && (
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t('deliveryOrders.create')}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
              {t('deliveryOrders.kpi.pending')}
            </p>
            <p className="text-2xl font-extrabold text-amber-700 mt-1">
              {pendingCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('deliveryOrders.kpi.delivered')}
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {deliveredCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('deliveryOrders.kpi.returned')}
            </p>
            <p className="text-2xl font-extrabold text-sky-700 mt-1">
              {returnedCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('deliveryOrders.kpi.mobDemob')}
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-1">
              {formatIdr(totalRecognizedMobDemob)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Two-Layer Handoff Panel: Confirmed SOs Waiting for Manual DO Creation by Asset/Ops */}
      {readyForDispatchRows.length > 0 && (
        <div className="bg-white border border-sky-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-sky-50/80 border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  {t('deliveryOrders.readyQueueTitle')} ({readyForDispatchRows.length})
                </h2>
                <p className="text-[11px] text-slate-600">
                  {t('deliveryOrders.readyQueueDesc')}
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {readyForDispatchRows.map((row) => (
              <div
                key={`${row.soId}-${row.sequenceNo}`}
                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-extrabold text-slate-900">
                      {row.soNo}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-bold text-slate-800">
                      #{row.sequenceNo} {row.equipmentType}{' '}
                      {row.capacity ? `(${row.capacity})` : ''}
                    </span>
                    {row.needsUnitAssignment ? (
                      <span
                        title={
                          row.conflictNote ||
                          'Unit belum ditetapkan / bentrok — pilih unit ready saat Create DO'
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Pending Unit Assignment
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                        Rekomendasi : {row.recommendedCode}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {row.customerName} — {row.projectName} · Jadwal Kontrak :{' '}
                    <strong className="text-slate-700">
                      {formatDisplayDate(row.startDate)} s.d{' '}
                      {formatDisplayDate(row.endDate)}
                    </strong>
                    {row.salesPicName ? ` · PIC : ${row.salesPicName}` : ''}
                  </p>
                </div>

                {canCreateDo && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCreateForSo
                        ? onOpenCreateForSo(row.soId, row.sequenceNo)
                        : onOpenCreate()
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold shrink-0 self-start sm:self-center"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create DO
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Work Queue Tabs + Search */}
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1 overflow-x-auto">
            {(
              [
                { key: 'ALL', label: `${t('deliveryOrders.tab.all')} (${deliveryOrders.length})` },
                {
                  key: 'PENDING_DISPATCH',
                  label: `${t('deliveryOrders.tab.pending')} (${pendingCount})`,
                },
                {
                  key: 'DELIVERED',
                  label: `${t('deliveryOrders.tab.delivered')} (${deliveredCount})`,
                },
                { key: 'RETURNED', label: `${t('deliveryOrders.tab.returned')} (${returnedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setQueueTab(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  queueTab === tab.key
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!ownLeadsMode && (
              <select
                value={salesPicFilter}
                onChange={(e) => setSalesPicFilter(e.target.value)}
                aria-label="Filter Sales PIC"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:border-slate-400 focus:outline-none"
              >
                <option value="ALL">{t('common.allSalesPic')}</option>
                {salesPicOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    PIC : {name}
                  </option>
                ))}
                <option value="UNASSIGNED">{t('common.unassigned')}</option>
              </select>
            )}
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('deliveryOrders.searchPlaceholder')}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('deliveryOrders.col.doSo')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('deliveryOrders.col.equipment')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('deliveryOrders.col.location')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('common.salesPic')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('deliveryOrders.col.schedule')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600">
                  {t('deliveryOrders.col.charge')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-center">
                  {t('common.status')}
                </th>
                <th className="px-4 py-3 font-bold text-slate-600 text-right">
                  {t('common.action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item)}
                      className="text-[15px] leading-snug font-mono font-extrabold text-sky-700 hover:text-sky-900 hover:underline tracking-tight"
                    >
                      {item.doNo}
                    </button>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                      SO: {item.salesOrderNo}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">
                      {item.orderedEquipment}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.equipmentCode} · {item.equipmentModel}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {item.customerName}
                    </p>
                    <p className="text-[11px] text-slate-500 line-clamp-1">
                      {item.sourceLocation} → {item.deliveryLocation}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {item.salesPicName ? (
                      <div
                        className="inline-flex items-center gap-1.5"
                        title={item.salesPicEmail || item.salesPicName}
                      >
                        <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[9.5px] font-bold inline-flex items-center justify-center shrink-0">
                          {item.salesPicName
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((p) => p[0]?.toUpperCase() ?? '')
                            .join('')}
                        </span>
                        <span className="text-xs font-semibold text-slate-800">
                          {item.salesPicName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">
                        Unassigned
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-600 whitespace-nowrap">
                    <p>Deliv : {formatDisplayDate(item.deliveryDate, 'Pending')}</p>
                    <p>
                      Period : {formatDisplayDate(item.startDate)} s.d{' '}
                      {formatDisplayDate(item.endDate)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-extrabold text-slate-900">
                      {formatIdr(item.totalRecognizedMobDemob)}{' '}
                      <span className="font-normal text-slate-400">
                        / {formatIdr(item.mobDemobContractAmount)}
                      </span>
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                      {item.chargeMobOnDelivery || item.chargeDemobOnReturn
                        ? `Mob ${item.mobSplitPct}% · Demob ${item.demobSplitPct}%`
                        : 'Charge Option Off'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex flex-col items-center">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] font-bold ${
                          DO_STATUS_BADGE[item.status] ??
                          'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.status === 'DRAFT'
                          ? tStatus('PENDING_DISPATCH')
                          : tStatus(item.status)}
                      </span>
                      <ApprovalStatusSubBadge
                        state={item.approvalState}
                        showNeedsSubmit={item.status === 'DRAFT'}
                        showApproved={item.status === 'DRAFT'}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {(() => {
                      const doNeedsApproval =
                        item.status === 'DRAFT' &&
                        Boolean(
                          item.approvalState?.matrixActive &&
                            item.approvalState.activeRequest?.status !==
                              'APPROVED',
                        );
                      return (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(item)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title={`${t('common.viewDetails')} ${item.doNo}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {item.status === 'DRAFT' && !doNeedsApproval && (
                            <button
                              type="button"
                              onClick={() => onOpenDeliver(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              {t('deliveryOrders.deliver')}
                            </button>
                          )}
                          {item.status === 'DRAFT' && doNeedsApproval && (
                            <button
                              type="button"
                              onClick={() => onOpenDetail(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              {item.approvalState?.activeRequest?.status ===
                              'PENDING'
                                ? t('deliveryOrders.reviewApproval')
                                : t('deliveryOrders.submitApproval')}
                            </button>
                          )}
                          {item.status === 'DELIVERED' && (
                            <button
                              type="button"
                              onClick={() => onOpenReturn(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              {t('deliveryOrders.return')}
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-400 text-xs"
                  >
                    Tidak ada Delivery Order pada antrean ini. Draft DO otomatis
                    muncul begitu Sales Order di-Confirm.
                  </td>
                </tr>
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
