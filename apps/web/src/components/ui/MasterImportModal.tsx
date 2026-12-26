'use client';

import type {
  MasterImportResultDto,
  MasterImportTarget,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  downloadMasterImportTemplate,
  uploadMasterImportFile,
} from '@/lib/api/import.api';

interface MasterImportModalProps {
  target: MasterImportTarget | null;
  onClose: () => void;
  onImported: (
    target: MasterImportTarget,
    result: MasterImportResultDto,
  ) => Promise<void>;
}

const TARGET_META: Record<
  MasterImportTarget,
  { title: string; subtitle: string; hint: string }
> = {
  equipment: {
    title: 'Import Equipment Master',
    subtitle: 'Unggah data unit alat berat secara massal (.xlsx / .csv)',
    hint: 'Sebelum mengimport data equipment, pastikan Anda mengunduh template resmi terlebih dahulu agar kolom wajib (code, model, category, location, acquisition_cost) sesuai format.',
  },
  parties: {
    title: 'Import Customers & Vendors',
    subtitle: 'Unggah data mitra Customer / Vendor secara massal (.xlsx / .csv)',
    hint: 'Sebelum mengimport data mitra, pastikan Anda mengunduh template resmi terlebih dahulu agar kolom wajib (code, name, party_type: CUSTOMER / VENDOR / BOTH) sesuai format.',
  },
};

export function MasterImportModal({
  target,
  onClose,
  onImported,
}: MasterImportModalProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MasterImportResultDto | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (target) {
      setSelectedFile(null);
      setUpdateExisting(false);
      setErrorMsg(null);
      setResult(null);
      setIsDragging(false);
    }
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, importing, onClose]);

  if (!target || !mounted) return null;

  const meta = TARGET_META[target];

  const handlePickFile = (file: File | null) => {
    setErrorMsg(null);
    setResult(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      setErrorMsg('Format file harus Excel (.xlsx) atau CSV (.csv).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran file maksimal 5 MB.');
      return;
    }
    setSelectedFile(file);
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMsg(null);
    try {
      await downloadMasterImportTemplate(target);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunduh template.',
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleImportSubmit = async () => {
    if (!selectedFile) {
      setErrorMsg('Pilih file Excel (.xlsx) atau CSV (.csv) terlebih dahulu.');
      return;
    }
    setImporting(true);
    setErrorMsg(null);
    try {
      const importResult = await uploadMasterImportFile(
        target,
        selectedFile,
        updateExisting,
      );
      setResult(importResult);
      await onImported(target, importResult);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat import.',
      );
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold tracking-tight truncate">
                {meta.title}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Small Instruction Notice + Download Template Link */}
          <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200/80 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 space-y-2">
              <p className="text-[11px] text-sky-900 leading-relaxed">
                {meta.hint}
              </p>
              <button
                type="button"
                disabled={downloadingTemplate}
                onClick={() => void handleDownloadTemplate()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-sky-100/70 border border-sky-200 text-sky-800 text-[11px] font-bold shadow-xs transition-colors disabled:opacity-50"
              >
                {downloadingTemplate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download Template Master (.xlsx)
              </button>
            </div>
          </div>

          {/* Drag & Drop File Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = e.dataTransfer.files?.[0] ?? null;
              handlePickFile(dropped);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-slate-900 bg-slate-100/80'
                : selectedFile
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
            />

            {selectedFile ? (
              <div className="space-y-1.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <p className="text-xs font-extrabold text-slate-900 break-all">
                  {selectedFile.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Klik untuk ganti
                  file
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center mx-auto shadow-xs">
                  <Upload className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-800">
                  Klik untuk pilih file atau drag &amp; drop ke sini
                </p>
                <p className="text-[11px] text-slate-400">
                  Mendukung Excel (.xlsx) &amp; CSV (.csv) · Maksimal 5 MB
                </p>
              </div>
            )}
          </div>

          {/* Duplicate Handling Option */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={updateExisting}
              onChange={(e) => setUpdateExisting(e.target.checked)}
              disabled={importing}
              className="mt-0.5 rounded border-slate-300 accent-slate-900"
            />
            <div className="text-xs">
              <p className="font-bold text-slate-800">
                Update data yang sudah ada jika Code duplikat
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Jika tidak dicentang (default), baris dengan Code yang sudah
                terdaftar akan dilewati agar data lama tetap aman.
              </p>
            </div>
          </label>

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Import Result Summary */}
          {result && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>
                  Import Selesai ({result.totalRows} baris diproses)
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">
                    Created
                  </p>
                  <p className="text-base font-extrabold text-emerald-800">
                    {result.createdCount}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-sky-50 border border-sky-200">
                  <p className="text-[10px] font-bold uppercase text-sky-700">
                    Updated
                  </p>
                  <p className="text-base font-extrabold text-sky-800">
                    {result.updatedCount}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-amber-50 border border-amber-200">
                  <p className="text-[10px] font-bold uppercase text-amber-700">
                    Skipped
                  </p>
                  <p className="text-base font-extrabold text-amber-800">
                    {result.skippedCount}
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200">
                  <p className="text-[10px] font-bold uppercase text-rose-700">
                    Error
                  </p>
                  <p className="text-base font-extrabold text-rose-800">
                    {result.errorCount}
                  </p>
                </div>
              </div>

              {result.autoCreatedCategories &&
                result.autoCreatedCategories.length > 0 && (
                  <p className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5 font-medium">
                    Kategori baru otomatis dibuat:{' '}
                    <strong>{result.autoCreatedCategories.join(', ')}</strong>
                  </p>
                )}

              {result.issues.length > 0 && (
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100 text-[11px]">
                  {result.issues.map((issue, idx) => (
                    <div
                      key={`${issue.rowNumber}-${idx}`}
                      className="px-2.5 py-1.5 flex items-start gap-2"
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                          issue.action === 'ERROR'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Baris {issue.rowNumber}
                      </span>
                      <span className="font-mono font-bold text-slate-800 shrink-0">
                        {issue.code}
                      </span>
                      <span className="text-slate-600">{issue.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              {result ? 'Tutup' : 'Batal'}
            </button>
            <button
              type="button"
              disabled={!selectedFile || importing}
              onClick={() => void handleImportSubmit()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shadow-sm"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {importing ? 'Mengimport...' : 'Import Sekarang'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
