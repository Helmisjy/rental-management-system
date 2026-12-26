'use client';

import type { EquipmentDto } from '@apexfleet/shared-types';
import { AlertTriangle } from 'lucide-react';

interface DeleteEquipmentDialogProps {
  unit: EquipmentDto | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: (unit: EquipmentDto) => Promise<void>;
}

export function DeleteEquipmentDialog({
  unit,
  deleting,
  onCancel,
  onConfirm,
}: DeleteEquipmentDialogProps) {
  if (!unit) {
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
              Archive Equipment {unit.code}?
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Unit <strong>{unit.model}</strong> akan dinonaktifkan (soft
              delete) dari daftar aktif Master Equipment, namun tetap aman di
              database untuk jejak audit.
            </p>
          </div>
        </div>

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
            onClick={() => void onConfirm(unit)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
          >
            {deleting ? 'Archiving...' : 'Yes, Archive Unit'}
          </button>
        </div>
      </div>
    </div>
  );
}
