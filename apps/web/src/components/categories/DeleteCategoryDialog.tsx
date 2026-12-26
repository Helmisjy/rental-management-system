'use client';

import type { EquipmentCategoryDto } from '@apexfleet/shared-types';
import { AlertTriangle } from 'lucide-react';

interface DeleteCategoryDialogProps {
  category: EquipmentCategoryDto | null;
  deleting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: (category: EquipmentCategoryDto) => Promise<void>;
}

export function DeleteCategoryDialog({
  category,
  deleting,
  errorMessage,
  onCancel,
  onConfirm,
}: DeleteCategoryDialogProps) {
  if (!category) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md p-5 space-y-4 animate-fade-in-up">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Delete Category &ldquo;{category.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Kategori akan dihapus dari daftar aktif. Penghapusan ditolak
              otomatis jika masih digunakan oleh unit equipment aktif.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {errorMessage}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void onConfirm(category)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
          >
            {deleting ? 'Deleting...' : 'Yes, Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
