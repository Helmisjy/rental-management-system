'use client';

import {
  EQUIPMENT_STATUSES,
  type CreateEquipmentPayload,
  type EquipmentCategoryDto,
  type EquipmentDto,
  type EquipmentStatus,
  type UpdateEquipmentPayload,
} from '@apexfleet/shared-types';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { EquipmentThumbnail } from '@/components/ui/EquipmentThumbnail';

interface EquipmentFormModalProps {
  open: boolean;
  categories: EquipmentCategoryDto[];
  editingUnit: EquipmentDto | null;
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateEquipmentPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateEquipmentPayload) => Promise<void>;
}

interface FormState {
  code: string;
  categoryId: string;
  model: string;
  capacity: string;
  serialNo: string;
  location: string;
  status: EquipmentStatus;
  hourMeter: string;
  acquisitionCost: string;
  repairBudget: string;
  siaNumber: string;
  siaIssuer: string;
  siaExpiry: string;
}

const DEFAULT_FORM_STATE: FormState = {
  code: '',
  categoryId: '',
  model: '',
  capacity: '',
  serialNo: '',
  location: '',
  status: 'AVAILABLE',
  hourMeter: '0',
  acquisitionCost: '145000',
  repairBudget: '18000',
  siaNumber: '',
  siaIssuer: 'Disnaker DKI Jakarta',
  siaExpiry: '2028-12-31',
};

export function EquipmentFormModal({
  open,
  categories,
  editingUnit,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: EquipmentFormModalProps) {
  const [form, setForm] = useState<FormState>(DEFAULT_FORM_STATE);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMsg(null);
    if (editingUnit) {
      const matchedCategoryId =
        editingUnit.categoryId ??
        categories.find((c) => c.name === editingUnit.category)?.id ??
        categories[0]?.id ??
        '';
      setForm({
        code: editingUnit.code,
        categoryId: matchedCategoryId,
        model: editingUnit.model,
        capacity: editingUnit.capacity,
        serialNo: editingUnit.serialNo,
        location: editingUnit.location,
        status: editingUnit.status,
        hourMeter: String(editingUnit.hourMeter),
        acquisitionCost: String(editingUnit.acquisitionCost),
        repairBudget: String(editingUnit.repairBudget),
        siaNumber: editingUnit.siaNumber,
        siaIssuer: editingUnit.siaIssuer,
        siaExpiry: editingUnit.siaExpiry,
      });
    } else {
      setForm({
        ...DEFAULT_FORM_STATE,
        categoryId: categories[0]?.id ?? '',
      });
    }
  }, [open, editingUnit, categories]);

  if (!open) {
    return null;
  }

  const selectedCategory =
    categories.find((c) => c.id === form.categoryId) ?? categories[0] ?? null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);

    if (!selectedCategory) {
      setErrorMsg(
        'Belum ada kategori alat. Tambahkan kategori terlebih dahulu di menu Equipment Categories.',
      );
      return;
    }

    const acquisitionCost = Number(form.acquisitionCost);
    const repairBudget = Number(form.repairBudget);
    const hourMeter = Number(form.hourMeter);

    try {
      if (editingUnit) {
        await onUpdate(editingUnit.id, {
          code: form.code.trim().toUpperCase(),
          categoryId: selectedCategory.id,
          category: selectedCategory.name,
          model: form.model.trim(),
          capacity: form.capacity.trim(),
          serialNo: form.serialNo.trim(),
          location: form.location.trim(),
          status: form.status,
          hourMeter: Number.isNaN(hourMeter) ? 0 : hourMeter,
          acquisitionCost,
          repairBudget: Number.isNaN(repairBudget) ? 0 : repairBudget,
          siaNumber: form.siaNumber.trim(),
          siaIssuer: form.siaIssuer.trim(),
          siaExpiry: form.siaExpiry,
          version: editingUnit.version,
        });
      } else {
        await onCreate({
          code: form.code.trim().toUpperCase(),
          categoryId: selectedCategory.id,
          category: selectedCategory.name,
          model: form.model.trim(),
          capacity: form.capacity.trim() || undefined,
          serialNo: form.serialNo.trim() || undefined,
          location: form.location.trim(),
          status: form.status,
          hourMeter: Number.isNaN(hourMeter) ? 0 : hourMeter,
          acquisitionCost,
          repairBudget: Number.isNaN(repairBudget) ? undefined : repairBudget,
          siaNumber: form.siaNumber.trim() || undefined,
          siaIssuer: form.siaIssuer.trim() || undefined,
          siaExpiry: form.siaExpiry || undefined,
        });
      }
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan data.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in-up">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingUnit
                ? `Edit Equipment — ${editingUnit.code}`
                : 'Register New Equipment'}
            </h3>
            <p className="text-xs text-slate-500">
              {editingUnit
                ? 'Update asset details, operational status, and SIA compliance record'
                : 'Add a unit directly to Equipment Master 360°'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="p-5 space-y-4 overflow-y-auto"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Auto-synced Category Photo Preview */}
          {selectedCategory && (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <EquipmentThumbnail
                category={selectedCategory.name}
                photoUrl={selectedCategory.photoUrl}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">
                  Foto Kartu Otomatis: {selectedCategory.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  Foto diambil otomatis dari master Equipment Categories
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Equipment Code *
              </label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. EXC-015"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category *
              </label>
              <select
                required
                value={form.categoryId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    categoryId: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-500"
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Brand & Model *
              </label>
              <input
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="e.g. Komatsu PC200-8M0"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Capacity
              </label>
              <input
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                placeholder="e.g. 20t, 80t, 24m³"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Serial Number
              </label>
              <input
                value={form.serialNo}
                onChange={(e) => setForm({ ...form, serialNo: e.target.value })}
                placeholder="Auto-generated if empty"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Operational Status *
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value as EquipmentStatus,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-500"
              >
                {EQUIPMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Location / Yard *
              </label>
              <input
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Jakarta Main Yard"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hour Meter (hrs)
              </label>
              <input
                type="number"
                min={0}
                value={form.hourMeter}
                onChange={(e) =>
                  setForm({ ...form, hourMeter: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Acquisition Cost (USD) *
              </label>
              <input
                type="number"
                required
                min={1000}
                value={form.acquisitionCost}
                onChange={(e) =>
                  setForm({ ...form, acquisitionCost: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Annual Repair Budget (USD)
              </label>
              <input
                type="number"
                min={0}
                value={form.repairBudget}
                onChange={(e) =>
                  setForm({ ...form, repairBudget: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                SIA / SILO Compliance
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SIA Certificate Number
              </label>
              <input
                value={form.siaNumber}
                onChange={(e) =>
                  setForm({ ...form, siaNumber: e.target.value })
                }
                placeholder="Auto-generated if empty"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Issuing Authority
              </label>
              <input
                value={form.siaIssuer}
                onChange={(e) =>
                  setForm({ ...form, siaIssuer: e.target.value })
                }
                placeholder="e.g. Disnaker DKI Jakarta"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SIA Expiry Date
              </label>
              <input
                type="date"
                value={form.siaExpiry}
                onChange={(e) =>
                  setForm({ ...form, siaExpiry: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
            >
              {submitting
                ? 'Saving...'
                : editingUnit
                  ? 'Update Equipment'
                  : 'Save Equipment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
