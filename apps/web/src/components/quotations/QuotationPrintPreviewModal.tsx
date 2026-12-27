'use client';

import {
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  resolveConditionTemplate,
  type QuotationDto,
  type QuotationItemDto,
  type QuotationResponsibilityDto,
} from '@apexfleet/shared-types';
import { Boxes, Check, Printer, X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useCompanySettings } from '@/lib/company/company-settings-context';
import { type CompanyProfileConfig } from '@/lib/constants/company-profile';
import { formatDisplayDate, formatIdr } from '@/lib/constants/formatters';

interface QuotationPrintPreviewModalProps {
  quotation: QuotationDto | null;
  companyProfile?: CompanyProfileConfig;
  onClose: () => void;
}

function isMobDemobItem(item: QuotationItemDto): boolean {
  return (
    item.productRole === 'MOB_DEMOB' ||
    /mob\s*\/?\s*demob|mobilization|demobilization/i.test(
      `${item.productLabel} ${item.productName ?? ''}`,
    )
  );
}

function isOperatorItem(item: QuotationItemDto): boolean {
  return (
    item.productRole === 'OPERATOR_RATE' ||
    item.productRole === 'OPERATOR_OT' ||
    /\boperator\b/i.test(`${item.productLabel} ${item.productName ?? ''}`)
  );
}

export function QuotationPrintPreviewModal({
  quotation,
  companyProfile: companyProfileProp,
  onClose,
}: QuotationPrintPreviewModalProps) {
  const {
    companyProfile: liveCompanyProfile,
    settings: companySettings,
  } = useCompanySettings();
  const companyProfile = companyProfileProp ?? liveCompanyProfile;
  useEffect(() => {
    if (!quotation || typeof document === 'undefined') return;
    document.body.classList.add('printing-document');
    return () => {
      document.body.classList.remove('printing-document');
    };
  }, [quotation]);

  const breakdown = useMemo(() => {
    if (!quotation) {
      return {
        rentalAndOpItems: [] as QuotationItemDto[],
        mobDemobItems: [] as QuotationItemDto[],
        equipmentRentalTotal: 0,
        operatorFeeTotal: 0,
        mobDemobTotal: 0,
        otherChargesTotal: 0,
        monthlyRefRows: [] as Array<{
          key: string;
          label: string;
          capacity: string;
          eqMonthly: number;
          opMonthly: number;
        }>,
      };
    }

    const rentalAndOpItems: QuotationItemDto[] = [];
    const mobDemobItems: QuotationItemDto[] = [];
    let equipmentRentalTotal = 0;
    let operatorFeeTotal = 0;
    let mobDemobTotal = 0;

    for (const item of quotation.items) {
      if (isMobDemobItem(item)) {
        mobDemobItems.push(item);
        mobDemobTotal += item.lineSubtotal;
      } else if (isOperatorItem(item)) {
        rentalAndOpItems.push(item);
        operatorFeeTotal += item.lineSubtotal;
      } else {
        rentalAndOpItems.push(item);
        const legacyMob = Math.round(item.quantity * item.mobDemobFee);
        equipmentRentalTotal += Math.max(0, item.lineSubtotal - legacyMob);
        mobDemobTotal += legacyMob;
      }
    }

    const otherChargesTotal = (quotation.charges ?? []).reduce(
      (sum, c) => sum + c.lineSubtotal,
      0,
    );

    // Build Monthly Reference Rate table for WET contracts (per equipment sequence)
    const monthlyRefRows: Array<{
      key: string;
      label: string;
      capacity: string;
      eqMonthly: number;
      opMonthly: number;
    }> = [];

    if (quotation.rentalScheme === 'WET' && quotation.rateMultiplier > 0) {
      const mult = quotation.rateMultiplier;
      const periods = quotation.equipmentPeriods ?? [];
      if (periods.length > 0) {
        for (const ep of periods) {
          const seqItems = quotation.items.filter(
            (it) => it.sequenceNo === ep.sequence,
          );
          const eqLine = seqItems.find(
            (it) =>
              it.productRole === 'EQUIPMENT_RENTAL' ||
              (!isMobDemobItem(it) && !isOperatorItem(it)),
          );
          const opLine = seqItems.find(
            (it) =>
              it.productRole === 'OPERATOR_RATE' ||
              (isOperatorItem(it) && !/ot/i.test(it.productLabel)),
          );

          const eqMonthly = eqLine
            ? eqLine.uom === 'MONTHLY'
              ? eqLine.unitRate
              : Math.round(eqLine.unitRate * mult)
            : Math.round(quotation.equipmentRate * mult);

          const opMonthly = opLine
            ? opLine.uom === 'MONTHLY'
              ? opLine.unitRate
              : Math.round(opLine.unitRate * mult)
            : Math.round(quotation.operatorRate * mult);

          if (eqMonthly > 0 || opMonthly > 0) {
            monthlyRefRows.push({
              key: `mref-${ep.sequence}`,
              label: ep.equipmentType || eqLine?.categoryName || '-',
              capacity: ep.capacity || '-',
              eqMonthly,
              opMonthly,
            });
          }
        }
      } else if (quotation.equipmentRate > 0 || quotation.operatorRate > 0) {
        monthlyRefRows.push({
          key: 'mref-default',
          label: quotation.items[0]?.categoryName ?? 'Equipment',
          capacity: '-',
          eqMonthly: Math.round(quotation.equipmentRate * mult),
          opMonthly: Math.round(quotation.operatorRate * mult),
        });
      }
    }

    return {
      rentalAndOpItems,
      mobDemobItems,
      equipmentRentalTotal,
      operatorFeeTotal,
      mobDemobTotal,
      otherChargesTotal,
      monthlyRefRows,
    };
  }, [quotation]);

  const responsibilityPairs = useMemo(() => {
    if (!quotation) return [];
    const fallbackResp =
      companySettings.responsibilityTemplates.length > 0
        ? companySettings.responsibilityTemplates
        : DEFAULT_QUOTATION_RESPONSIBILITIES;
    const list: QuotationResponsibilityDto[] =
      quotation.responsibilities && quotation.responsibilities.length > 0
        ? quotation.responsibilities
        : fallbackResp;

    const half = Math.ceil(list.length / 2);
    const left = list.slice(0, half);
    const right = list.slice(half);
    return left.map((lItem, idx) => ({
      left: lItem,
      right: right[idx] ?? null,
    }));
  }, [quotation, companySettings.responsibilityTemplates]);

  if (!quotation || typeof document === 'undefined') return null;

  const isDraft =
    quotation.status !== 'APPROVED' && quotation.status !== 'CONVERTED_TO_SO';
  const isWet = quotation.rentalScheme === 'WET';
  const companyShortLabel =
    companyProfile.shortName || companyProfile.legalName;
  const resolvedConditionText = quotation.notes?.trim()
    ? resolveConditionTemplate(quotation.notes, companyShortLabel)
    : companySettings.conditionTemplate?.trim()
      ? resolveConditionTemplate(
          companySettings.conditionTemplate,
          companyShortLabel,
        )
      : '';

  function handlePrint() {
    if (!quotation) return;
    const prevTitle = document.title;
    const safeNo = quotation.quotationNo.replace(/[/\\:*?"<>|]/g, '-');
    document.title = `${safeNo} - ${quotation.customerName}`;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  }

  return createPortal(
    <div
      id="document-print-portal"
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-[2px] overflow-y-auto print:static print:inset-auto print:p-0 print:bg-white print:block"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-[880px] max-h-[94vh] flex flex-col overflow-hidden print:border-0 print:rounded-none print:shadow-none print:max-w-none print:max-h-none print:overflow-visible">
        {/* Toolbar (Hidden when printing) */}
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 print:hidden">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <span>Print Preview — {quotation.quotationNo}</span>
              {isDraft && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  {quotation.status.replace(/_/g, ' ')} (Watermark Aktif)
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              Quotation for Rental Service · 2 Halaman A4 Portrait (Hal. 1
              Penawaran &amp; Harga · Hal. 2 Responsibility &amp; Condition)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Canvas */}
        <div className="relative p-6 sm:p-8 overflow-y-auto bg-white text-slate-900 space-y-6 print:p-1 print:overflow-visible">
          {/* DRAFT Diagonal Watermark */}
          {isDraft && (
            <div
              aria-hidden="true"
              className="pointer-events-none select-none fixed sm:absolute inset-0 flex items-center justify-center overflow-hidden z-0"
            >
              <div className="-rotate-30 border-4 border-amber-300/45 rounded-2xl px-8 py-3 text-center">
                <p className="text-4xl sm:text-5xl font-black tracking-[0.22em] text-amber-400/20 uppercase">
                  DRAFT
                </p>
                <p className="text-xs font-extrabold tracking-[0.24em] text-amber-400/25 uppercase mt-1">
                  {quotation.status.replace(/_/g, ' ')}
                </p>
              </div>
            </div>
          )}

          {/* ==================== PAGE 1: QUOTATION & PRICING ==================== */}
          <div className="relative z-10 space-y-5">
            {/* Formal Letterhead */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
              <div className="flex items-start gap-3">
                {companyProfile.logoUrl ? (
                  <div className="w-12 h-12 rounded-xl border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={companyProfile.logoUrl}
                      alt={companyProfile.legalName}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Boxes className="w-6 h-6" />
                  </div>
                )}
                <div className="space-y-0.5">
                  <p className="text-base sm:text-lg font-black tracking-tight leading-tight">
                    {companyProfile.legalName}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {companyProfile.tagline}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {companyProfile.addressLine1}, {companyProfile.addressLine2}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono">
                    NPWP: {companyProfile.npwp} · Tel: {companyProfile.phone} ·{' '}
                    {companyProfile.email}
                  </p>
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-400">
                  QUOTATION FOR RENTAL SERVICE
                </p>
                <p className="text-base sm:text-lg font-mono font-black text-slate-900 mt-0.5">
                  {quotation.quotationNo}
                </p>
                <div className="mt-1 flex sm:justify-end items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                      isWet
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-sky-50 text-sky-800 border-sky-200'
                    }`}
                  >
                    {quotation.rentalScheme} RENTAL
                  </span>
                  <span className="text-[10.5px] text-slate-500">
                    Valid s.d{' '}
                    <strong className="text-slate-800">
                      {formatDisplayDate(quotation.validUntil)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* 2-Column Metadata (Aligned Colons) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 text-[11px]">
              <div className="sm:col-span-6 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-1">
                <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                  To / Client Information
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                  {quotation.customerName}
                </p>
                <p className="text-slate-600 leading-snug">
                  {quotation.customerAddress || '-'}
                </p>
                <div className="pt-1 space-y-0.5">
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-4 font-bold text-slate-500 flex justify-between">
                      <span>PIC</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-8 font-semibold text-slate-800">
                      {quotation.picName || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-4 font-bold text-slate-500 flex justify-between">
                      <span>NPWP</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-8 font-mono text-slate-700">
                      {quotation.customerNpwp || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-4 font-bold text-slate-500 flex justify-between">
                      <span>Project</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-8 font-bold text-slate-900">
                      {quotation.projectName}
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-4 font-bold text-slate-500 flex justify-between">
                      <span>Location</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-8 text-slate-700">
                      {quotation.siteLocation || '-'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-6 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-1">
                <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                  Quotation Details
                </p>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Quotation Date</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-bold text-slate-900">
                    {formatDisplayDate(quotation.quotationDate)}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Validity Date</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-bold text-slate-900">
                    {formatDisplayDate(quotation.validUntil)}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Marketing PIC</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-semibold text-slate-800">
                    {quotation.salesPicName || quotation.createdBy}
                  </span>
                </div>
                {quotation.salesPicEmail && (
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                      <span>Email PIC</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-7 text-slate-700 break-all">
                      {quotation.salesPicEmail}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Quotation Type</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-bold text-slate-900">
                    {quotation.rentalScheme}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Working Type</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 text-slate-800">
                    {quotation.workingType || '-'}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Payment Term</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 text-slate-800">
                    {quotation.paymentTerm || '-'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-600 italic">
              We are pleased to submit our rental quotation as follows:
            </p>

            {/* Section I: Equipment and Period */}
            {quotation.equipmentPeriods.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  I. Equipment and Period
                </h4>
                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="px-2.5 py-2 font-bold text-center w-9">
                          No
                        </th>
                        <th className="px-2.5 py-2 font-bold">
                          Equipment Type
                        </th>
                        <th className="px-2.5 py-2 font-bold">Capacity</th>
                        <th className="px-2.5 py-2 font-bold whitespace-nowrap">
                          Start Date
                        </th>
                        <th className="px-2.5 py-2 font-bold whitespace-nowrap">
                          End Date
                        </th>
                        <th className="px-2.5 py-2 font-bold text-center">
                          Rigger / Helper / Plate
                        </th>
                        <th className="px-2.5 py-2 font-bold">Certificate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {quotation.equipmentPeriods.map((ep) => (
                        <tr key={`pr-ep-${ep.sequence}`}>
                          <td className="px-2.5 py-2 text-center font-bold text-slate-500">
                            {ep.sequence}
                          </td>
                          <td className="px-2.5 py-2 font-bold text-slate-900">
                            {ep.equipmentType}
                            {ep.equipmentCode && (
                              <span className="ml-1.5 font-mono text-[10px] font-semibold text-slate-500">
                                ({ep.equipmentCode})
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2">{ep.capacity || '-'}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {formatDisplayDate(ep.startDate)}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {formatDisplayDate(ep.endDate)}
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono">
                            {ep.rigger} / {ep.helper} / {ep.steelPlate}
                          </td>
                          <td className="px-2.5 py-2 font-semibold text-slate-700">
                            {ep.status || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="text-[10px] italic text-slate-500">
                  *Above period is for reference; actual billing period follows
                  signed Delivery Order{isWet ? ' and original Timesheet' : ''}.
                </p>

                {isWet && (
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[10.5px] text-slate-700 space-y-0.5">
                    <p className="font-bold text-slate-900">
                      Remarks — Perhitungan Jam Kerja Sewa:
                    </p>
                    <p>
                      • Basis Kuota :{' '}
                      <strong>
                        {quotation.chargeRule === 'MIN_CHARGE_GUARANTEE'
                          ? `Minimum Charge ${quotation.rateMultiplier} Jam / Bulan`
                          : `Actual Hours (Ref. ${quotation.rateMultiplier} Jam / Bulan)`}
                      </strong>{' '}
                      · Jam Kerja Proyek :{' '}
                      <strong>
                        {quotation.startWorkingTime} – {quotation.endWorkingTime}{' '}
                        (Min. {quotation.minWorkingHours} Jam / Hari)
                      </strong>
                    </p>
                    <p>
                      • Pekerjaan di atas {quotation.minWorkingHours} jam/hari
                      atau pada hari Minggu dihitung sebagai{' '}
                      <strong>Overtime (OT)</strong> terpisah dari kuota jam
                      normal bulanan.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Section II: Detail Calculation (Smartly Grouped) */}
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                II. Detail Calculation
              </h4>

              {/* Sub-table A: Equipment Rental & Operator Fee */}
              <div className="border border-slate-300 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="px-3 py-2 font-bold">
                        Item / Equipment Description
                      </th>
                      <th className="px-2.5 py-2 font-bold text-center">UoM</th>
                      <th className="px-2.5 py-2 font-bold text-center">
                        Qty × Dur
                      </th>
                      <th className="px-2.5 py-2 font-bold text-right">
                        Unit Rate (IDR)
                      </th>
                      {isWet && (
                        <th className="px-2.5 py-2 font-bold text-right">
                          OT Rate / Hr
                        </th>
                      )}
                      <th className="px-3 py-2 font-bold text-right">
                        Subtotal (IDR)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {breakdown.rentalAndOpItems.map((item) => {
                      const legacyMob = Math.round(
                        item.quantity * item.mobDemobFee,
                      );
                      const cleanSub = Math.max(
                        0,
                        item.lineSubtotal - legacyMob,
                      );
                      return (
                        <tr key={item.id}>
                          <td className="px-3 py-2">
                            <p className="font-bold text-slate-900">
                              {item.productLabel || item.categoryName}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {item.categoryName}
                              {item.equipmentCode
                                ? ` · Unit: ${item.equipmentCode}`
                                : ''}
                            </p>
                          </td>
                          <td className="px-2.5 py-2 text-center font-semibold text-slate-700">
                            {item.uom}
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono">
                            {item.quantity} × {item.duration}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono whitespace-nowrap">
                            {formatIdr(item.unitRate)}
                          </td>
                          {isWet && (
                            <td className="px-2.5 py-2 text-right font-mono text-slate-600 whitespace-nowrap">
                              {item.overtimeRate > 0
                                ? formatIdr(item.overtimeRate)
                                : '-'}
                            </td>
                          )}
                          <td className="px-3 py-2 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                            {formatIdr(cleanSub)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Sub-table B: Mobilization & Demobilization (if present) */}
              {breakdown.mobDemobItems.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Mobilization &amp; Demobilization
                  </p>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-1.5 font-bold">Item</th>
                          <th className="px-2.5 py-1.5 font-bold text-center">
                            Qty
                          </th>
                          <th className="px-2.5 py-1.5 font-bold text-center">
                            UoM
                          </th>
                          <th className="px-3 py-1.5 font-bold text-right">
                            Mob / Demob Total (IDR)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {breakdown.mobDemobItems.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-1.5 font-semibold text-slate-900">
                              {item.productLabel || 'Mob / Demob'} —{' '}
                              {item.categoryName}
                            </td>
                            <td className="px-2.5 py-1.5 text-center font-mono">
                              {item.quantity}
                            </td>
                            <td className="px-2.5 py-1.5 text-center">
                              {item.uom}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono font-bold whitespace-nowrap">
                              {formatIdr(item.lineSubtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sub-table C: Additional Charges (if present) */}
              {quotation.charges && quotation.charges.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Additional Charges (Manpower, Mess, Steel Plate, &amp;
                    Services)
                  </p>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-1.5 font-bold">Type</th>
                          <th className="px-2.5 py-1.5 font-bold">
                            Description
                          </th>
                          <th className="px-2.5 py-1.5 font-bold text-center">
                            Qty
                          </th>
                          <th className="px-2.5 py-1.5 font-bold text-right">
                            Rate
                          </th>
                          <th className="px-3 py-1.5 font-bold text-right">
                            Subtotal
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {quotation.charges.map((charge) => (
                          <tr key={charge.id}>
                            <td className="px-3 py-1.5 font-semibold">
                              {charge.chargeType.replace(/_/g, ' ')}
                            </td>
                            <td className="px-2.5 py-1.5">
                              {charge.description}
                            </td>
                            <td className="px-2.5 py-1.5 text-center font-mono">
                              {charge.quantity} {charge.unitLabel}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono whitespace-nowrap">
                              {formatIdr(charge.unitRate)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono font-bold whitespace-nowrap">
                              {formatIdr(charge.lineSubtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Monthly Reference Rate Strip (WET Only) */}
              {breakdown.monthlyRefRows.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Monthly {quotation.rateMultiplier}H Rate Reference
                  </p>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-1.5 font-bold">Product</th>
                          <th className="px-2.5 py-1.5 font-bold">Capacity</th>
                          <th className="px-3 py-1.5 font-bold text-right">
                            Monthly {quotation.rateMultiplier}H Equipment
                          </th>
                          <th className="px-3 py-1.5 font-bold text-right">
                            Monthly {quotation.rateMultiplier}H Operator
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {breakdown.monthlyRefRows.map((row) => (
                          <tr key={row.key}>
                            <td className="px-3 py-1.5 font-semibold text-slate-900">
                              {row.label}
                            </td>
                            <td className="px-2.5 py-1.5">{row.capacity}</td>
                            <td className="px-3 py-1.5 text-right font-mono font-bold">
                              {formatIdr(row.eqMonthly)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono font-bold">
                              {formatIdr(row.opMonthly)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Section III: Total Price & Payment Term */}
            <div className="space-y-3 print-avoid-break">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                III. Total Price &amp; Payment Term
              </h4>

              {/* 5-Component Executive Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-300 rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-center text-[11px]">
                <div className="p-2.5 bg-slate-50/70">
                  <p className="text-[9.5px] font-bold uppercase text-slate-500">
                    Equipment Rental
                  </p>
                  <p className="font-mono font-extrabold text-slate-900 mt-1">
                    {formatIdr(breakdown.equipmentRentalTotal)}
                  </p>
                </div>
                <div className="p-2.5 bg-slate-50/70">
                  <p className="text-[9.5px] font-bold uppercase text-slate-500">
                    Operator Fee
                  </p>
                  <p className="font-mono font-extrabold text-slate-900 mt-1">
                    {formatIdr(breakdown.operatorFeeTotal)}
                  </p>
                </div>
                <div className="p-2.5 bg-slate-50/70">
                  <p className="text-[9.5px] font-bold uppercase text-slate-500">
                    Mob / Demob
                  </p>
                  <p className="font-mono font-extrabold text-slate-900 mt-1">
                    {formatIdr(breakdown.mobDemobTotal)}
                  </p>
                </div>
                <div className="p-2.5 bg-slate-50/70">
                  <p className="text-[9.5px] font-bold uppercase text-slate-500">
                    Other Charges
                  </p>
                  <p className="font-mono font-extrabold text-slate-900 mt-1">
                    {formatIdr(breakdown.otherChargesTotal)}
                  </p>
                </div>
                <div className="p-2.5 bg-slate-900 text-white col-span-2 sm:col-span-1">
                  <p className="text-[9.5px] font-bold uppercase text-slate-300">
                    Subtotal (DPP)
                  </p>
                  <p className="font-mono font-black mt-1">
                    {formatIdr(quotation.dppAmount)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start text-[11px]">
                <div className="sm:col-span-7 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-900">
                    Payment Term : {quotation.paymentTerm || '-'}
                  </p>
                  <p className="text-[10.5px] text-slate-600">
                    • Harga belum termasuk PPN ({quotation.ppnRate}%), sudah
                    termasuk objek PPh Pasal 23 (2%) sesuai peraturan perpajakan
                    Indonesia.
                  </p>
                  {isWet && (
                    <p className="text-[10.5px] text-slate-600">
                      • Biaya Overtime (OT) akan ditagihkan terpisah sesuai jam
                      lembur aktual pada Timesheet.
                    </p>
                  )}
                </div>

                <div className="sm:col-span-5 border border-slate-300 rounded-xl overflow-hidden">
                  <div className="p-2.5 space-y-1 bg-white">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Subtotal</span>
                      <span className="font-mono font-semibold">
                        {formatIdr(quotation.subtotal)}
                      </span>
                    </div>
                    {quotation.discountAmount > 0 && (
                      <div className="flex justify-between text-rose-600">
                        <span>Discount</span>
                        <span className="font-mono">
                          - {formatIdr(quotation.discountAmount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-1 border-t border-slate-200">
                      <span className="font-semibold text-slate-700">DPP</span>
                      <span className="font-mono font-bold">
                        {formatIdr(quotation.dppAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        PPN ({quotation.ppnRate}%)
                      </span>
                      <span className="font-mono font-semibold">
                        {formatIdr(quotation.ppnAmount)}
                      </span>
                    </div>
                  </div>
                  <div className="px-3 py-2 bg-slate-900 text-white flex justify-between items-center font-extrabold">
                    <span className="uppercase text-[10.5px]">Grand Total</span>
                    <span className="font-mono text-sm">
                      {formatIdr(quotation.grandTotal)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3-Column Signatures */}
              <div className="grid grid-cols-3 gap-6 pt-5 text-center text-[11px] print-avoid-break">
                <div>
                  <p className="text-slate-500">Prepared By,</p>
                  <p className="font-bold text-slate-700 text-[10px]">
                    {companyProfile.legalName}
                  </p>
                  <div className="h-14" />
                  <p className="font-extrabold text-slate-900 border-t border-slate-400 pt-1.5">
                    {quotation.salesPicName || quotation.createdBy}
                  </p>
                  <p className="text-[10px] text-slate-500">Marketing PIC</p>
                </div>

                <div>
                  <p className="text-slate-500">Approved By,</p>
                  <p className="font-bold text-slate-700 text-[10px]">
                    {companyProfile.legalName}
                  </p>
                  <div className="h-14" />
                  <p className="font-extrabold text-slate-900 border-t border-slate-400 pt-1.5">
                    {quotation.approvedBy || 'Management / Director'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Authorized Signatory
                  </p>
                </div>

                <div>
                  <p className="text-slate-500">Confirmed &amp; Accepted By,</p>
                  <p className="font-bold text-slate-700 text-[10px] truncate">
                    {quotation.customerName}
                  </p>
                  <div className="h-14" />
                  <p className="font-extrabold text-slate-900 border-t border-slate-400 pt-1.5">
                    {quotation.picName || 'Client Representative'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Name, Signature &amp; Stamp
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ==================== PAGE 2: RESPONSIBILITY & CONDITION ==================== */}
          <div className="relative z-10 pt-6 border-t-2 border-dashed border-slate-300 print:border-t-0 print:pt-0 print-break-before space-y-5">
            {/* Compact Page 2 Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-300 text-[10.5px]">
              <span className="font-extrabold text-slate-900">
                {companyProfile.legalName} — QUOTATION ATTACHMENT
              </span>
              <span className="font-mono font-bold text-slate-600">
                Ref : {quotation.quotationNo} · {quotation.customerName}
              </span>
            </div>

            {/* Section IV: Responsibility Matrix (2-Column Checkmark Table) */}
            <div className="space-y-2 print-avoid-break">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                IV. Responsibility
              </h4>
              <div className="border border-slate-300 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="px-3 py-2 font-bold">Responsibility</th>
                      <th className="px-2 py-2 font-bold text-center w-14">
                        Client
                      </th>
                      <th className="px-2 py-2 font-bold text-center w-16 border-r border-slate-700">
                        {companyShortLabel}
                      </th>
                      <th className="px-3 py-2 font-bold">Responsibility</th>
                      <th className="px-2 py-2 font-bold text-center w-14">
                        Client
                      </th>
                      <th className="px-2 py-2 font-bold text-center w-16">
                        {companyShortLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {responsibilityPairs.map((pair, idx) => (
                      <tr key={`resp-pair-${idx}`}>
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {pair.left.item}
                        </td>
                        <td className="px-2 py-2 text-center">
                          {(pair.left.borneBy === 'CUSTOMER' ||
                            pair.left.borneBy === 'SHARED') && (
                            <Check className="w-3.5 h-3.5 text-slate-900 mx-auto stroke-[3]" />
                          )}
                        </td>
                        <td className="px-2 py-2 text-center border-r border-slate-200">
                          {(pair.left.borneBy === 'OWNER' ||
                            pair.left.borneBy === 'SHARED') && (
                            <Check className="w-3.5 h-3.5 text-slate-900 mx-auto stroke-[3]" />
                          )}
                        </td>

                        {pair.right ? (
                          <>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {pair.right.item}
                            </td>
                            <td className="px-2 py-2 text-center">
                              {(pair.right.borneBy === 'CUSTOMER' ||
                                pair.right.borneBy === 'SHARED') && (
                                <Check className="w-3.5 h-3.5 text-slate-900 mx-auto stroke-[3]" />
                              )}
                            </td>
                            <td className="px-2 py-2 text-center">
                              {(pair.right.borneBy === 'OWNER' ||
                                pair.right.borneBy === 'SHARED') && (
                                <Check className="w-3.5 h-3.5 text-slate-900 mx-auto stroke-[3]" />
                              )}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-2" />
                            <td className="px-2 py-2" />
                            <td className="px-2 py-2" />
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-slate-500">
                *Jika kedua kolom tercentang (<Check className="w-3 h-3 inline" />
                ), maka menjadi tanggung jawab bersama (<em>Shared</em>).
              </p>
            </div>

            {/* Section V: Condition (Quotation Snapshot with Company Template Fallback) */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                V. Condition
              </h4>
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 text-[11px] text-slate-800 leading-relaxed">
                {resolvedConditionText ? (
                  <div className="whitespace-pre-line">
                    {resolvedConditionText}
                  </div>
                ) : (
                  <p className="italic text-slate-400">
                    Tidak ada syarat &amp; ketentuan tambahan yang dicantumkan
                    pada tab Condition.
                  </p>
                )}
              </div>
            </div>

            {/* Formal Document Footer */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-slate-500">
              <span className="font-semibold text-slate-700">
                {companyProfile.legalName}
                {companyProfile.npwp ? ` · NPWP: ${companyProfile.npwp}` : ''}
              </span>
              <span>
                {[
                  companyProfile.phone,
                  companyProfile.email,
                  companyProfile.website,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
