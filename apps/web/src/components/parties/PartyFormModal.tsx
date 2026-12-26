'use client';

import {
  CREDIT_TIERS,
  PARTY_TYPES,
  type CreatePartyPayload,
  type CreditTier,
  type PartyDto,
  type PartyType,
  type UpdatePartyPayload,
} from '@apexfleet/shared-types';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface PartyFormModalProps {
  open: boolean;
  editingParty: PartyDto | null;
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreatePartyPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdatePartyPayload) => Promise<void>;
}

interface FormState {
  code: string;
  name: string;
  partyType: PartyType;
  npwp: string;
  picName: string;
  email: string;
  phone: string;
  address: string;
  paymentTermsDays: string;
  creditLimit: string;
  creditTier: CreditTier;
  paymentScore: string;
  creditHold: boolean;
  vendorSpecializationsText: string;
}

const DEFAULT_STATE: FormState = {
  code: '',
  name: '',
  partyType: 'CUSTOMER',
  npwp: '',
  picName: '',
  email: '',
  phone: '',
  address: '',
  paymentTermsDays: '30',
  creditLimit: '1000000000',
  creditTier: 'TIER_B_GOOD',
  paymentScore: '85',
  creditHold: false,
  vendorSpecializationsText: '',
};

export function PartyFormModal({
  open,
  editingParty,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: PartyFormModalProps) {
  const [form, setForm] = useState<FormState>(DEFAULT_STATE);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingParty) {
      setForm({
        code: editingParty.code,
        name: editingParty.name,
        partyType: editingParty.partyType,
        npwp: editingParty.npwp,
        picName: editingParty.picName,
        email: editingParty.email,
        phone: editingParty.phone,
        address: editingParty.address,
        paymentTermsDays: String(editingParty.paymentTermsDays),
        creditLimit: String(editingParty.creditLimit),
        creditTier: editingParty.creditTier,
        paymentScore: String(editingParty.paymentScore),
        creditHold: editingParty.creditHold,
        vendorSpecializationsText: editingParty.vendorSpecializations.join(', '),
      });
    } else {
      setForm(DEFAULT_STATE);
    }
  }, [open, editingParty]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        partyType: form.partyType,
        npwp: form.npwp.trim(),
        picName: form.picName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        paymentTermsDays: Number(form.paymentTermsDays) || 30,
        creditLimit: Number(form.creditLimit) || 0,
        creditTier: form.creditTier,
        paymentScore: Number(form.paymentScore) || 85,
        creditHold: form.creditHold,
        vendorSpecializations: form.vendorSpecializationsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
      if (editingParty) {
        await onUpdate(editingParty.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan partner.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in-up">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingParty
                ? `Edit Partner — ${editingParty.code}`
                : 'Register New Customer / Vendor'}
            </h3>
            <p className="text-xs text-slate-500">
              Data identitas pajak NPWP dan syarat pembayaran mitra bisnis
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
          className="p-5 space-y-3.5 overflow-y-auto"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Partner Code *
              </label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. CUST-004"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Partner Type *
              </label>
              <select
                value={form.partyType}
                onChange={(e) =>
                  setForm({ ...form, partyType: e.target.value as PartyType })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-500"
              >
                {PARTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. PT Hutama Karya (Persero)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NPWP
              </label>
              <input
                value={form.npwp}
                onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                placeholder="01.234.567.8-093.000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PIC Name
              </label>
              <input
                value={form.picName}
                onChange={(e) => setForm({ ...form, picName: e.target.value })}
                placeholder="Nama kontak utama"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="pic@company.co.id"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone
              </label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+62 21 ..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Terms (Days)
              </label>
              <input
                type="number"
                min={0}
                value={form.paymentTermsDays}
                onChange={(e) =>
                  setForm({ ...form, paymentTermsDays: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Credit Limit (IDR)
              </label>
              <input
                type="number"
                min={0}
                value={form.creditLimit}
                onChange={(e) =>
                  setForm({ ...form, creditLimit: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Credit Rating / Tier
              </label>
              <select
                value={form.creditTier}
                onChange={(e) =>
                  setForm({ ...form, creditTier: e.target.value as CreditTier })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-slate-500"
              >
                {CREDIT_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Score (0–100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.paymentScore}
                onChange={(e) =>
                  setForm({ ...form, paymentScore: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-2">
              <input
                id="creditHoldCheckbox"
                type="checkbox"
                checked={form.creditHold}
                onChange={(e) =>
                  setForm({ ...form, creditHold: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              <label
                htmlFor="creditHoldCheckbox"
                className="text-xs font-semibold text-rose-700"
              >
                Credit Hold (Tampilkan peringatan keras di Quotation & blokir SO baru)
              </label>
            </div>

            {form.partyType !== 'CUSTOMER' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vendor Specializations (pisahkan dengan koma — untuk PR → PO Insight)
                </label>
                <input
                  value={form.vendorSpecializationsText}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      vendorSpecializationsText: e.target.value,
                    })
                  }
                  placeholder="e.g. Heavy Equipment Dealer, Hydraulic Parts, Undercarriage"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Billing Address
              </label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Alamat lengkap penagihan / kantor"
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
                : editingParty
                  ? 'Update Partner'
                  : 'Save Partner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
