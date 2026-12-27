'use client';

import type { InvoiceDto } from '@apexfleet/shared-types';
import {
  Boxes,
  Building2,
  CheckCircle2,
  Printer,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCompanySettings } from '@/lib/company/company-settings-context';
import { type CompanyProfileConfig } from '@/lib/constants/company-profile';
import {
  formatDisplayDate,
  formatIdr,
  numberToIndonesianWords,
} from '@/lib/constants/formatters';

interface InvoicePrintPreviewModalProps {
  invoice: InvoiceDto | null;
  companyProfile?: CompanyProfileConfig;
  onClose: () => void;
}

export function InvoicePrintPreviewModal({
  invoice,
  companyProfile: companyProfileProp,
  onClose,
}: InvoicePrintPreviewModalProps) {
  const { companyProfile: liveCompanyProfile } = useCompanySettings();
  const companyProfile = companyProfileProp ?? liveCompanyProfile;
  const [selectedBankId, setSelectedBankId] = useState(
    companyProfile.bankAccounts[0]?.id ?? '',
  );
  const [signatoryName, setSignatoryName] = useState(
    companyProfile.defaultSignatoryName,
  );
  const [signatoryTitle, setSignatoryTitle] = useState(
    companyProfile.defaultSignatoryTitle,
  );
  const [showPph23Info, setShowPph23Info] = useState(true);
  const [showOptionsBar, setShowOptionsBar] = useState(true);

  useEffect(() => {
    if (!invoice) return;
    setSelectedBankId(companyProfile.bankAccounts[0]?.id ?? '');
    setSignatoryName(
      invoice.approvedBy && invoice.approvedBy !== 'Finance Controller'
        ? invoice.approvedBy
        : companyProfile.defaultSignatoryName,
    );
    setSignatoryTitle(companyProfile.defaultSignatoryTitle);
    setShowPph23Info(true);
  }, [invoice, companyProfile]);

  // Activate isolated A4 print portal mode while this preview is open
  useEffect(() => {
    if (!invoice || typeof document === 'undefined') return;
    document.body.classList.add('printing-document');
    return () => {
      document.body.classList.remove('printing-document');
    };
  }, [invoice]);

  if (!invoice || typeof document === 'undefined') return null;

  const selectedBank =
    companyProfile.bankAccounts.find((b) => b.id === selectedBankId) ??
    companyProfile.bankAccounts[0];

  const isDraft = invoice.status === 'DRAFT';
  const isPaid = invoice.status === 'PAID';
  const netTransferEst = Math.max(0, invoice.grandTotal - invoice.pph23Estimated);
  const terbilangText = numberToIndonesianWords(invoice.grandTotal);

  function handlePrint() {
    if (!invoice) return;
    const prevTitle = document.title;
    const safeNo = invoice.invoiceNo.replace(/[/\\:*?"<>|]/g, '-');
    document.title = `${safeNo} - ${invoice.customerName}`;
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
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-[860px] max-h-[94vh] flex flex-col overflow-hidden print:border-0 print:rounded-none print:shadow-none print:max-w-none print:max-h-none print:overflow-visible">
        {/* Top Action Toolbar (Hidden when printing) */}
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 print:hidden space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <span>Print Preview — {invoice.invoiceNo}</span>
                {isDraft && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    DRAFT (Watermark Aktif)
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500">
                Commercial Invoice · Format A4 Portrait · Siap Cetak / Save as
                PDF
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOptionsBar((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  showOptionsBar
                    ? 'bg-white border-slate-300 text-slate-900'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Opsi Cetak
              </button>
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
                title="Tutup preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showOptionsBar && (
            <div className="pt-2.5 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-[11px] items-end">
              <div className="sm:col-span-4">
                <label className="block font-bold text-slate-600 mb-1">
                  Rekening Transfer Bank
                </label>
                <select
                  value={selectedBankId}
                  onChange={(e) => setSelectedBankId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                >
                  {companyProfile.bankAccounts.map((bank) => (
                    <option key={bank.id} value={bank.id}>
                      {bank.bankName} — {bank.accountNumber}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block font-bold text-slate-600 mb-1">
                  Nama Penandatangan
                </label>
                <input
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  placeholder="Nama penandatangan"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-bold text-slate-600 mb-1">
                  Jabatan
                </label>
                <input
                  value={signatoryTitle}
                  onChange={(e) => setSignatoryTitle(e.target.value)}
                  placeholder="Finance Controller"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                />
              </div>
              <div className="sm:col-span-2 pb-1">
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPph23Info}
                    onChange={(e) => setShowPph23Info(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Info PPh 23
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Printable A4 Document Canvas */}
        <div className="relative p-6 sm:p-9 overflow-y-auto bg-white text-slate-900 space-y-5 print:p-2 print:overflow-visible">
          {/* DRAFT Diagonal Watermark */}
          {isDraft && (
            <div
              aria-hidden="true"
              className="pointer-events-none select-none fixed sm:absolute inset-0 flex items-center justify-center overflow-hidden z-0"
            >
              <div className="-rotate-30 border-4 border-rose-300/50 rounded-2xl px-8 py-3 text-center">
                <p className="text-4xl sm:text-5xl font-black tracking-[0.22em] text-rose-400/25 uppercase">
                  DRAFT
                </p>
                <p className="text-xs sm:text-sm font-extrabold tracking-[0.28em] text-rose-400/30 uppercase mt-1">
                  NOT FOR PAYMENT
                </p>
              </div>
            </div>
          )}

          <div className="relative z-10 space-y-5">
            {/* 1. Formal Company Letterhead */}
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
                  <p className="text-base sm:text-lg font-black tracking-tight text-slate-900 leading-tight">
                    {companyProfile.legalName}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {companyProfile.tagline}
                  </p>
                  <p className="text-[10.5px] text-slate-500 leading-snug pt-0.5">
                    {companyProfile.addressLine1}, {companyProfile.addressLine2}
                  </p>
                  <p className="text-[10.5px] text-slate-500 font-mono">
                    NPWP: {companyProfile.npwp} · Tel: {companyProfile.phone} ·{' '}
                    {companyProfile.email}
                  </p>
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-slate-400">
                  COMMERCIAL INVOICE
                </p>
                <p className="text-lg sm:text-xl font-mono font-black text-slate-900 mt-0.5">
                  {invoice.invoiceNo}
                </p>
                <div className="mt-1.5 flex sm:justify-end items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                      invoice.rentalScheme === 'DRY'
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {invoice.rentalScheme} RENTAL
                  </span>
                  {isPaid && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      LUNAS / PAID
                    </span>
                  )}
                  {isDraft && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                      DRAFT
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Billing & Invoice Metadata (2 Columns, Aligned Colons) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 text-xs">
              {/* Bill To */}
              <div className="sm:col-span-6 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-1">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Bill To / Ditagihkan Kepada
                </p>
                <p className="text-sm font-extrabold text-slate-900">
                  {invoice.customerName}
                </p>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {invoice.customerAddress || '-'}
                </p>
                <div className="pt-1 space-y-0.5 text-[11px]">
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-4 font-bold text-slate-500 flex justify-between">
                      <span>NPWP</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-8 font-mono font-semibold text-slate-800">
                      {invoice.customerNpwp || '-'}
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5">
                    <span className="col-span-4 font-bold text-slate-500 flex justify-between">
                      <span>Project</span>
                      <span>:</span>
                    </span>
                    <span className="col-span-8 font-bold text-slate-900">
                      {invoice.projectName}
                    </span>
                  </div>
                </div>
              </div>

              {/* Invoice Metadata */}
              <div className="sm:col-span-6 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-1 text-[11px]">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Invoice Details
                </p>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Issue Date</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-bold text-slate-900">
                    {formatDisplayDate(invoice.issueDate)}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Due Date</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-bold text-rose-700">
                    {formatDisplayDate(invoice.dueDate)}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Order Reference</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-mono font-bold text-slate-900">
                    {invoice.salesOrderNo}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>PO Reference</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-mono font-semibold text-slate-800">
                    {invoice.customerPoNo || '-'}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <span className="col-span-5 font-bold text-slate-500 flex justify-between">
                    <span>Payment Term</span>
                    <span>:</span>
                  </span>
                  <span className="col-span-7 font-semibold text-slate-800">
                    {invoice.paymentTerm || 'NET 30'}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Clean Customer Line Items Table (No Internal CoA) */}
            <div className="border border-slate-300 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead className="bg-slate-900 text-white">
                  <tr>
                    <th className="px-3 py-2.5 font-bold text-center w-10">
                      No
                    </th>
                    <th className="px-3 py-2.5 font-bold">
                      Description &amp; Rental Period
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right w-28">
                      Qty / Unit
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right w-32">
                      Unit Rate (IDR)
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right w-36">
                      Amount (IDR)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoice.lines.map((line, index) => {
                    const hasRange =
                      Boolean(line.periodStart) && Boolean(line.periodEnd);
                    const sameDay =
                      hasRange && line.periodStart === line.periodEnd;

                    return (
                      <tr key={line.id} className="align-top">
                        <td className="px-3 py-2.5 text-center font-bold text-slate-500">
                          {index + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900 leading-snug">
                            {line.description}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5 text-[10.5px] text-slate-500">
                            {line.equipmentCode && (
                              <span>
                                Unit:{' '}
                                <strong className="font-mono text-slate-700">
                                  {line.equipmentCode}
                                </strong>
                              </span>
                            )}
                            {hasRange && (
                              <span>
                                {sameDay
                                  ? `Tanggal: ${formatDisplayDate(line.periodStart)}`
                                  : `Periode: ${formatDisplayDate(line.periodStart)} – ${formatDisplayDate(line.periodEnd)}`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                          {Number(line.quantity).toLocaleString('id-ID', {
                            maximumFractionDigits: 4,
                          })}{' '}
                          <span className="font-sans text-[10.5px] text-slate-500">
                            {line.unitLabel}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                          {formatIdr(line.unitRate)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-extrabold text-slate-900 whitespace-nowrap">
                          {formatIdr(line.lineSubtotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 4. Terbilang, Bank Transfer & Tax Summary (Avoid page break inside) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start print-avoid-break">
              {/* Left: Terbilang + Bank Info + Notes */}
              <div className="sm:col-span-7 space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Terbilang (Amount in Words)
                  </p>
                  <p className="text-[11.5px] font-bold italic text-slate-900 mt-1 leading-snug">
                    &ldquo;# {terbilangText} #&rdquo;
                  </p>
                </div>

                {selectedBank && (
                  <div className="p-3 rounded-xl bg-sky-50/50 border border-sky-200/90 space-y-1 text-[11px]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-800 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-sky-600" />
                      Instruksi Pembayaran (Bank Transfer)
                    </p>
                    <div className="grid grid-cols-12 gap-1">
                      <span className="col-span-4 text-slate-600 font-semibold flex justify-between">
                        <span>Bank</span>
                        <span>:</span>
                      </span>
                      <span className="col-span-8 font-bold text-slate-900">
                        {selectedBank.bankName} ({selectedBank.branch})
                      </span>
                    </div>
                    <div className="grid grid-cols-12 gap-1">
                      <span className="col-span-4 text-slate-600 font-semibold flex justify-between">
                        <span>No. Rekening</span>
                        <span>:</span>
                      </span>
                      <span className="col-span-8 font-mono text-xs font-extrabold text-slate-900">
                        {selectedBank.accountNumber} ({selectedBank.currency})
                      </span>
                    </div>
                    <div className="grid grid-cols-12 gap-1">
                      <span className="col-span-4 text-slate-600 font-semibold flex justify-between">
                        <span>Atas Nama</span>
                        <span>:</span>
                      </span>
                      <span className="col-span-8 font-bold text-slate-900">
                        {selectedBank.accountHolder}
                      </span>
                    </div>
                    <p className="text-[10px] text-sky-800/90 pt-0.5">
                      Mohon cantumkan nomor invoice{' '}
                      <strong className="font-mono">{invoice.invoiceNo}</strong>{' '}
                      pada berita transfer.
                    </p>
                  </div>
                )}

                {invoice.notes && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 text-[11px]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Notes / Catatan
                    </p>
                    <p className="text-slate-700 mt-0.5 whitespace-pre-line">
                      {invoice.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Right: Official Totals + PPh 23 Info Box */}
              <div className="sm:col-span-5 space-y-2.5 text-xs">
                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <div className="p-3 space-y-1.5 bg-white">
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="text-slate-600 font-semibold">
                        Subtotal / DPP
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatIdr(invoice.dppAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="text-slate-600 font-semibold">
                        PPN ({invoice.ppnRate}%)
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatIdr(invoice.ppnAmount)}
                      </span>
                    </div>
                  </div>
                  <div className="px-3 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2">
                    <span className="font-extrabold uppercase tracking-wide text-[11px]">
                      Grand Total
                    </span>
                    <span className="font-mono text-base font-black">
                      {formatIdr(invoice.grandTotal)}
                    </span>
                  </div>
                </div>

                {showPph23Info && invoice.pph23Estimated > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1 text-[11px]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900">
                      Informasi Potongan PPh Pasal 23 (2%)
                    </p>
                    <div className="flex items-center justify-between text-amber-900">
                      <span>Est. PPh 23 (2% Objek Sewa/Jasa)</span>
                      <span className="font-mono font-bold">
                        -{formatIdr(invoice.pph23Estimated)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-amber-200/80 text-amber-950 font-extrabold">
                      <span>Est. Net Transfer Customer</span>
                      <span className="font-mono">
                        {formatIdr(netTransferEst)}
                      </span>
                    </div>
                    <p className="text-[9.5px] text-amber-800 leading-snug pt-0.5">
                      *Grand Total resmi mengacu pada DPP + PPN sesuai Faktur
                      Pajak. Bukti Potong PPh 23 harap dikirim ke{' '}
                      {companyProfile.email}.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* 5. Signatory & Legal Footer (Avoid page break inside) */}
            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-6 items-end print-avoid-break">
              <div className="sm:col-span-7 text-[10px] text-slate-500 space-y-1 leading-relaxed">
                <p className="font-bold text-slate-700 uppercase tracking-wider">
                  Ketentuan Pembayaran
                </p>
                <p>
                  1. Pembayaran dianggap sah apabila dana telah diterima secara
                  efektif pada rekening resmi {companyProfile.legalName}.
                </p>
                <p>
                  2. Klaim atau koreksi atas faktur ini harap disampaikan
                  maksimal 7 (tujuh) hari kalender sejak tanggal penerbitan
                  invoice.
                </p>
                <p>
                  3. Dokumen ini diterbitkan secara resmi oleh{' '}
                  {companyProfile.shortName || companyProfile.legalName}
                  {companyProfile.website ? ` (${companyProfile.website})` : ''}.
                </p>
              </div>

              <div className="sm:col-span-5 text-center text-xs">
                <p className="text-[11px] text-slate-600">
                  {companyProfile.city}, {formatDisplayDate(invoice.issueDate)}
                </p>
                <p className="font-extrabold text-slate-900 mt-0.5">
                  {companyProfile.legalName}
                </p>
                <div className="h-20 flex items-center justify-center">
                  <span className="px-3 py-1 rounded border border-dashed border-slate-300 text-[9.5px] text-slate-400 print:border-transparent print:text-transparent">
                    Tanda Tangan &amp; Materai / Stempel
                  </span>
                </div>
                <div className="border-b border-slate-800 w-52 mx-auto" />
                <p className="font-extrabold text-slate-900 mt-1.5">
                  {signatoryName || companyProfile.defaultSignatoryName}
                </p>
                <p className="text-[11px] text-slate-500">
                  {signatoryTitle || companyProfile.defaultSignatoryTitle}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
