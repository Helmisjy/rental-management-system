'use client';

import {
  BILLING_UOMS,
  type BillingUom,
  type CreateReferenceRatePayload,
  type EquipmentCategoryDto,
  type ReferenceRateDto,
  type UpdateReferenceRatePayload,
} from '@apexfleet/shared-types';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface ReferenceRateFormModalProps {
  open: boolean;
  categories: EquipmentCategoryDto[];
  editingRate: ReferenceRateDto | null;
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateReferenceRatePayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateReferenceRatePayload) => Promise<void>;
}

export function ReferenceRateFormModal({
  open,
  categories,
  editingRate,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: ReferenceRateFormModalProps) {
  const [categoryId, setCategoryId] = useState('');
  const [uom, setUom] = useState<BillingUom>('MONTHLY');
  const [standardHoursPerMonth, setStandardHoursPerMonth] = useState('200');
  const [baseRate, setBaseRate] = useState('85000000');
  const [overtimeRate, setOvertimeRate] = useState('450000');
  const [standbyRate, setStandbyRate] = useState('250000');
  const [mobDemobFee, setMobDemobFee] = useState('12000000');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingRate) {
      setCategoryId(editingRate.categoryId);
      setUom(editingRate.uom);
      setStandardHoursPerMonth(String(editingRate.standardHoursPerMonth));
      setBaseRate(String(editingRate.baseRate));
      setOvertimeRate(String(editingRate.overtimeRate));
      setStandbyRate(String(editingRate.standbyRate));
      setMobDemobFee(String(editingRate.mobDemobFee));
      setNotes(editingRate.notes);
    } else {
      setCategoryId(categories[0]?.id ?? '');
      setUom('MONTHLY');
      setStandardHoursPerMonth('200');
      setBaseRate('85000000');
      setOvertimeRate('450000');
      setStandbyRate('250000');
      setMobDemobFee('12000000');
      setNotes('');
    }
  }, [open, editingRate, categories]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    try {
      const payload = {
        categoryId,
        uom,
        standardHoursPerMonth: Number(standardHoursPerMonth) || 200,
        baseRate: Number(baseRate) || 0,
        overtimeRate: Number(overtimeRate) || 0,
        standbyRate: Number(standbyRate) || 0,
        mobDemobFee: Number(mobDemobFee) || 0,
        notes: notes.trim(),
      };
      if (editingRate) {
        await onUpdate(editingRate.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan Reference Rate.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-fade-in-up">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingRate ? 'Edit Reference Rate' : 'Add Reference Rate'}
            </h3>
            <p className="text-xs text-slate-500">
              Acuan tarif standar IDR & kuota jam bulanan untuk kontrak sewa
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
          onSubmit={(e) => void handleSubmit(e)}
          className="p-5 space-y-3.5"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Equipment Category *
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-500"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                MoM / UoM *
              </label>
              <select
                value={uom}
                onChange={(e) => setUom(e.target.value as BillingUom)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-500"
              >
                {BILLING_UOMS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Standard Hours / Month *
              </label>
              <input
                type="number"
                required
                min={1}
                value={standardHoursPerMonth}
                onChange={(e) => setStandardHoursPerMonth(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Base Rate (IDR) *
              </label>
              <input
                type="number"
                required
                min={0}
                value={baseRate}
                onChange={(e) => setBaseRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Overtime Rate / Hr (IDR)
              </label>
              <input
                type="number"
                min={0}
                value={overtimeRate}
                onChange={(e) => setOvertimeRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mob / Demob Fee (IDR)
              </label>
              <input
                type="number"
                min={0}
                value={mobDemobFee}
                onChange={(e) => setMobDemobFee(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Standby Rate / Hr (IDR)
              </label>
              <input
                type="number"
                min={0}
                value={standbyRate}
                onChange={(e) => setStandbyRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notes
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Exclude BBM, min. charge 200 jam/bulan"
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
                : editingRate
                  ? 'Update Rate'
                  : 'Save Rate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
