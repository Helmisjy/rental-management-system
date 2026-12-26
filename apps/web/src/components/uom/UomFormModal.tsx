'use client';

import {
  CHARGE_RULES,
  UOM_BILLING_BASES,
  type ChargeRule,
  type CreateUomPayload,
  type UomBillingBasis,
  type UomDto,
  type UpdateUomPayload,
} from '@apexfleet/shared-types';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface UomFormModalProps {
  open: boolean;
  editingUom: UomDto | null;
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUomPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateUomPayload) => Promise<void>;
}

const BASIS_LABELS: Record<UomBillingBasis, string> = {
  HOURLY_TIMESHEET: 'Hourly / Shift (Timesheet)',
  MONTHLY_MIN_HOURS: 'Monthly + Hours Target (Timesheet)',
  FIXED_MONTHLY: 'Fixed Monthly (Dry / No Timesheet)',
  LUMPSUM: 'Lumpsum / Package (No Timesheet)',
};

const CHARGE_RULE_LABELS: Record<ChargeRule, string> = {
  ACTUAL_HOURS: 'Actual Hours (Normal × Rate + OT × OT Rate)',
  MIN_CHARGE_GUARANTEE: 'Min-Charge Guarantee (MAX(Normal, Multiplier) + OT)',
  FIXED: 'Fixed Contract Price (No Timesheet)',
};

export function UomFormModal({
  open,
  editingUom,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: UomFormModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [billingBasis, setBillingBasis] =
    useState<UomBillingBasis>('MONTHLY_MIN_HOURS');
  const [hoursMultiplier, setHoursMultiplier] = useState('200');
  const [requiresTimesheet, setRequiresTimesheet] = useState(true);
  const [defaultChargeRule, setDefaultChargeRule] =
    useState<ChargeRule>('ACTUAL_HOURS');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingUom) {
      setCode(editingUom.code);
      setName(editingUom.name);
      setBillingBasis(editingUom.billingBasis);
      setHoursMultiplier(String(editingUom.hoursMultiplier));
      setRequiresTimesheet(editingUom.requiresTimesheet);
      setDefaultChargeRule(editingUom.defaultChargeRule);
      setDescription(editingUom.description);
      setIsActive(editingUom.isActive);
    } else {
      setCode('');
      setName('');
      setBillingBasis('MONTHLY_MIN_HOURS');
      setHoursMultiplier('200');
      setRequiresTimesheet(true);
      setDefaultChargeRule('ACTUAL_HOURS');
      setDescription('');
      setIsActive(true);
    }
  }, [open, editingUom]);

  if (!open) return null;

  function handleBasisChange(nextBasis: UomBillingBasis) {
    setBillingBasis(nextBasis);
    if (nextBasis === 'FIXED_MONTHLY' || nextBasis === 'LUMPSUM') {
      setRequiresTimesheet(false);
      setDefaultChargeRule('FIXED');
      setHoursMultiplier('1');
    } else if (nextBasis === 'HOURLY_TIMESHEET') {
      setRequiresTimesheet(true);
      setDefaultChargeRule('ACTUAL_HOURS');
      if (hoursMultiplier === '200') setHoursMultiplier('1');
    } else {
      setRequiresTimesheet(true);
      setDefaultChargeRule('ACTUAL_HOURS');
      if (hoursMultiplier === '1') setHoursMultiplier('200');
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    const payload: CreateUomPayload = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      billingBasis,
      hoursMultiplier: Math.max(1, Number(hoursMultiplier) || 1),
      requiresTimesheet,
      defaultChargeRule,
      description: description.trim(),
      isActive,
    };

    try {
      if (editingUom) {
        await onUpdate(editingUom.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan UoM.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {editingUom ? 'Edit Unit of Measure' : 'Add Unit of Measure'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Master satuan penagihan & multiplier rumus sewa (seperti Odoo UoM)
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

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Code *
              </label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="MO-200H"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                UoM Name *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Monthly (200 Jam)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Billing Basis *
              </label>
              <select
                value={billingBasis}
                onChange={(e) =>
                  handleBasisChange(e.target.value as UomBillingBasis)
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                {UOM_BILLING_BASES.map((basis) => (
                  <option key={basis} value={basis}>
                    {BASIS_LABELS[basis]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Hours Multiplier *
              </label>
              <input
                type="number"
                min={1}
                required
                value={hoursMultiplier}
                onChange={(e) => setHoursMultiplier(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-right"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Default Charge Rule *
            </label>
            <select
              value={defaultChargeRule}
              onChange={(e) =>
                setDefaultChargeRule(e.target.value as ChargeRule)
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            >
              {CHARGE_RULES.map((rule) => (
                <option key={rule} value={rule}>
                  {CHARGE_RULE_LABELS[rule]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresTimesheet}
                onChange={(e) => setRequiresTimesheet(e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
              Requires Timesheet
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-slate-900"
              />
              Active
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan aturan pemakaian satuan ini..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
            >
              {submitting
                ? 'Saving...'
                : editingUom
                  ? 'Save Changes'
                  : 'Create UoM'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
