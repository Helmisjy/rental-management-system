'use client';

import {
  PRODUCT_ROLES,
  type CreateProductPayload,
  type ProductDto,
  type ProductRole,
  type UomDto,
  type UpdateProductPayload,
} from '@apexfleet/shared-types';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: ProductDto | null;
  uoms: UomDto[];
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateProductPayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdateProductPayload) => Promise<void>;
}

const COA_PRESETS: Array<{ code: string; name: string }> = [
  { code: '4101', name: 'Pendapatan Sewa Alat Berat' },
  { code: '4102', name: 'Pendapatan Mobilisasi & Demobilisasi' },
  { code: '4104', name: 'Pendapatan Jasa Operator' },
  { code: '4105', name: 'Pendapatan Jasa Pendukung Proyek' },
];

export function ProductFormModal({
  open,
  editingProduct,
  uoms,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: ProductFormModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [productRole, setProductRole] =
    useState<ProductRole>('EQUIPMENT_RENTAL');
  const [defaultUomId, setDefaultUomId] = useState('');
  const [incomeAccountCode, setIncomeAccountCode] = useState('4101');
  const [incomeAccountName, setIncomeAccountName] = useState(
    'Pendapatan Sewa Alat Berat',
  );
  const [isPpnApplicable, setIsPpnApplicable] = useState(true);
  const [isPph23Object, setIsPph23Object] = useState(true);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingProduct) {
      setCode(editingProduct.code);
      setName(editingProduct.name);
      setProductRole(editingProduct.productRole);
      setDefaultUomId(editingProduct.defaultUomId ?? '');
      setIncomeAccountCode(editingProduct.incomeAccountCode);
      setIncomeAccountName(editingProduct.incomeAccountName);
      setIsPpnApplicable(editingProduct.isPpnApplicable);
      setIsPph23Object(editingProduct.isPph23Object);
      setDescription(editingProduct.description);
      setIsActive(editingProduct.isActive);
    } else {
      setCode('');
      setName('');
      setProductRole('EQUIPMENT_RENTAL');
      setDefaultUomId(uoms[0]?.id ?? '');
      setIncomeAccountCode('4101');
      setIncomeAccountName('Pendapatan Sewa Alat Berat');
      setIsPpnApplicable(true);
      setIsPph23Object(true);
      setDescription('');
      setIsActive(true);
    }
  }, [open, editingProduct, uoms]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    const payload: CreateProductPayload = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      productRole,
      defaultUomId: defaultUomId || null,
      incomeAccountCode: incomeAccountCode.trim(),
      incomeAccountName: incomeAccountName.trim(),
      isPpnApplicable,
      isPph23Object,
      description: description.trim(),
      isActive,
    };

    try {
      if (editingProduct) {
        await onUpdate(editingProduct.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan Product.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {editingProduct
                ? 'Edit Product & CoA Mapping'
                : 'Add Product / Service'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mengatur produk komersial, Income Account (CoA), dan objek pajak
              PPN/PPh 23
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
                placeholder="PRD-EQP-RENT"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Product Name *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Equipment Rental"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Product Role *
              </label>
              <select
                value={productRole}
                onChange={(e) => setProductRole(e.target.value as ProductRole)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                {PRODUCT_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Default UoM
              </label>
              <select
                value={defaultUomId}
                onChange={(e) => setDefaultUomId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="">-- Optional --</option>
                {uoms.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Accounting CoA Mapping */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Accounting Income Account (CoA PSAK)
              </p>
              <div className="flex items-center gap-1">
                {COA_PRESETS.map((p) => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => {
                      setIncomeAccountCode(p.code);
                      setIncomeAccountName(p.name);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                      incomeAccountCode === p.code
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {p.code}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <input
                required
                value={incomeAccountCode}
                onChange={(e) => setIncomeAccountCode(e.target.value)}
                placeholder="4101"
                className="col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono font-bold"
              />
              <input
                required
                value={incomeAccountName}
                onChange={(e) => setIncomeAccountName(e.target.value)}
                placeholder="Pendapatan Sewa Alat Berat"
                className="col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
          </div>

          {/* Tax & Active Flags */}
          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPpnApplicable}
                onChange={(e) => setIsPpnApplicable(e.target.checked)}
                className="rounded border-slate-300"
              />
              Objek PPN (11%)
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPph23Object}
                onChange={(e) => setIsPph23Object(e.target.checked)}
                className="rounded border-slate-300"
              />
              Objek PPh 23 (2%)
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300"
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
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
                : editingProduct
                  ? 'Save Changes'
                  : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
