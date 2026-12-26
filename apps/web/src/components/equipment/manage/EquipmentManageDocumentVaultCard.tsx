'use client';

import type {
  EquipmentDocumentDto,
  EquipmentDto,
} from '@apexfleet/shared-types';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  deleteEquipmentDocument,
  fetchEquipmentDocumentBlob,
  uploadEquipmentSiaDocument,
} from '@/lib/api/equipment.api';
import { useAuth } from '@/lib/auth/auth-context';
import { getDaysUntilSiaExpiry } from '@/lib/constants/equipment-ui';
import { formatDisplayDate } from '@/lib/constants/formatters';

interface EquipmentManageDocumentVaultCardProps {
  unit: EquipmentDto;
  documents: EquipmentDocumentDto[];
  loading: boolean;
  onUploaded: (doc: EquipmentDocumentDto, updatedUnit: EquipmentDto) => void;
  onDeleted: (docId: string) => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

const MAX_PDF_BYTES = 5 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function EquipmentManageDocumentVaultCard({
  unit,
  documents,
  loading,
  onUploaded,
  onDeleted,
  onNotify,
}: EquipmentManageDocumentVaultCardProps) {
  const { can } = useAuth();
  const canEditEquipment = can('equipment', 'EDIT');
  const [mounted, setMounted] = useState(false);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docNumber, setDocNumber] = useState(unit.siaNumber);
  const [issuer, setIssuer] = useState(unit.siaIssuer);
  const [expiryDate, setExpiryDate] = useState(unit.siaExpiry);
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Preview modal state
  const [previewDoc, setPreviewDoc] = useState<EquipmentDocumentDto | null>(
    null,
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function openUploadModal() {
    setSelectedFile(null);
    setDocNumber(unit.siaNumber || '');
    setIssuer(unit.siaIssuer || 'Disnaker');
    setExpiryDate(unit.siaExpiry || '');
    setTitle('');
    setUploadError(null);
    setUploadOpen(true);
  }

  function handleFileChange(file: File | null) {
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setUploadError('Hanya file PDF (.pdf) yang diizinkan untuk dokumen SIA.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setUploadError('Ukuran file melebihi batas maksimal 5 MB.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  async function handleUploadSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Silakan pilih file PDF SIA terlebih dahulu.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const res = await uploadEquipmentSiaDocument(unit.id, {
        file: selectedFile,
        title: title.trim() || undefined,
        docNumber: docNumber.trim() || undefined,
        issuer: issuer.trim() || undefined,
        expiryDate: expiryDate.trim() || undefined,
      });
      onUploaded(res.document, res.equipment);
      setUploadOpen(false);
      onNotify(
        `Dokumen SIA "${res.document.fileName}" berhasil diunggah & disimpan.`,
        'success',
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal mengunggah dokumen SIA.',
      );
    } finally {
      setUploading(false);
    }
  }

  async function handlePreview(doc: EquipmentDocumentDto) {
    setBusyDocId(doc.id);
    try {
      const blob = await fetchEquipmentDocumentBlob(unit.id, doc.id, false);
      const url = URL.createObjectURL(blob);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(url);
      setPreviewDoc(doc);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memuat preview PDF.',
        'error',
      );
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleDownload(doc: EquipmentDocumentDto) {
    setBusyDocId(doc.id);
    try {
      const blob = await fetchEquipmentDocumentBlob(unit.id, doc.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengunduh PDF.',
        'error',
      );
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleDelete(doc: EquipmentDocumentDto) {
    const ok = window.confirm(
      `Hapus dokumen SIA "${doc.fileName}" dari Document Vault?`,
    );
    if (!ok) return;
    setBusyDocId(doc.id);
    try {
      await deleteEquipmentDocument(unit.id, doc.id);
      onDeleted(doc.id);
      onNotify(`Dokumen "${doc.fileName}" berhasil dihapus.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menghapus dokumen.',
        'error',
      );
    } finally {
      setBusyDocId(null);
    }
  }

  function closePreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewDoc(null);
  }

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-extrabold text-slate-900">
                  Equipment Document Vault (SIA PDF)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
                  {documents.length} PDF
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Arsip resmi sertifikat SIA/SILO K3 Disnaker (khusus format PDF,
                maks. 5 MB). Riwayat versi sebelumnya tetap tersimpan.
              </p>
            </div>
          </div>

          {canEditEquipment && (
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-all active:scale-[0.98] self-start sm:self-auto shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload SIA (PDF)</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
            <span>Memuat arsip dokumen SIA...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-700">
              Belum ada dokumen SIA (PDF) yang diunggah untuk unit {unit.code}.
            </p>
            <p className="text-[11px] text-slate-500">
              Unggah scan sertifikat SIA/SILO Disnaker (PDF) agar dapat
              di-preview dan diunduh tim operasional & customer.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Dokumen SIA
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    File Info
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    SIA Expiry
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc, idx) => {
                  const daysLeft = doc.expiryDate
                    ? getDaysUntilSiaExpiry(doc.expiryDate)
                    : null;
                  const isBusy = busyDocId === doc.id;

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                            {doc.docType}
                          </span>
                          {idx === 0 && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              Terbaru
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-900 mt-1">
                          {doc.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          No : {doc.docNumber || '-'} · {doc.issuer || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p
                          className="text-xs font-medium text-slate-800 truncate max-w-[180px]"
                          title={doc.fileName}
                        >
                          {doc.fileName}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {formatFileSize(doc.fileSize)} · Diunggah{' '}
                          {formatDisplayDate(doc.createdAt)} oleh{' '}
                          {doc.uploadedBy}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 font-semibold whitespace-nowrap">
                        {doc.expiryDate
                          ? formatDisplayDate(doc.expiryDate)
                          : '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {daysLeft === null ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-slate-100 text-slate-700 border-slate-200">
                            Stored
                          </span>
                        ) : daysLeft > 30 ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                            Valid (H-{daysLeft})
                          </span>
                        ) : daysLeft > 0 ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                            Expiring (H-{daysLeft})
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-rose-50 text-rose-700 border-rose-200">
                            Expired
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePreview(doc)}
                            title="Preview PDF"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDownload(doc)}
                            title="Download PDF"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canEditEquipment && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(doc)}
                              title="Hapus Dokumen"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload SIA PDF Modal */}
      {mounted &&
        uploadOpen &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-fade-in-up">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Upload Dokumen SIA (PDF Only) — {unit.code}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Unggah sertifikat SIA/SILO K3. Mengubah nomor/tanggal
                    expired otomatis memperbarui status SIA unit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleUploadSubmit(e)}
                className="p-5 space-y-4 text-xs"
              >
                {uploadError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {/* PDF Picker */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    File Sertifikat SIA (PDF, maks. 5 MB) *
                  </label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-xl p-5 text-center cursor-pointer bg-slate-50/50 transition-colors"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) =>
                        handleFileChange(e.target.files?.[0] ?? null)
                      }
                    />
                    {selectedFile ? (
                      <div className="flex items-center justify-center gap-2 text-emerald-700 font-bold">
                        <FileText className="w-5 h-5 shrink-0" />
                        <span className="truncate max-w-xs">
                          {selectedFile.name}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          ({formatFileSize(selectedFile.size)})
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="font-semibold text-slate-700">
                          Klik untuk memilih file PDF SIA
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Hanya format .pdf · Ukuran maksimal 5 MB
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Metadata fields (pre-filled from unit) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nomor SIA / SILO
                    </label>
                    <input
                      type="text"
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="SIA-DISNAKER-..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      SIA Expiry Date
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Instansi Penerbit (Issuer)
                    </label>
                    <input
                      type="text"
                      value={issuer}
                      onChange={(e) => setIssuer(e.target.value)}
                      placeholder="Disnaker DKI Jakarta"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Judul Dokumen (Opsional)
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Sertifikat SIA/SILO K3"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-slate-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setUploadOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={uploading || !selectedFile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold shadow-sm"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Mengunggah...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Simpan Dokumen SIA
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* PDF Preview Modal */}
      {mounted &&
        previewDoc &&
        previewUrl &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-4xl h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden animate-fade-in-up">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900 truncate">
                    {previewDoc.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {previewDoc.fileName} · No : {previewDoc.docNumber || '-'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka Tab Baru
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDownload(previewDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={closePreview}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <iframe
                src={previewUrl}
                title={previewDoc.fileName}
                className="flex-1 w-full bg-slate-100"
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
