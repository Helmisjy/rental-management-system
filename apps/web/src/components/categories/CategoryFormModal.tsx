'use client';

import type {
  CreateEquipmentCategoryPayload,
  EquipmentCategoryDto,
  UpdateEquipmentCategoryPayload,
} from '@apexfleet/shared-types';
import { ImagePlus, Link2, Upload, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { uploadCategoryPhoto } from '@/lib/api/category.api';
import { getFallbackImageUrl } from '@/lib/constants/equipment-ui';

interface CategoryFormModalProps {
  open: boolean;
  editingCategory: EquipmentCategoryDto | null;
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateEquipmentCategoryPayload) => Promise<void>;
  onUpdate: (
    id: string,
    payload: UpdateEquipmentCategoryPayload,
  ) => Promise<void>;
}

export function CategoryFormModal({
  open,
  editingCategory,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: CategoryFormModalProps) {
  const [name, setName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrorMsg(null);
    if (editingCategory) {
      setName(editingCategory.name);
      setPhotoUrl(editingCategory.photoUrl);
    } else {
      setName('');
      setPhotoUrl('');
    }
  }, [open, editingCategory]);

  if (!open) {
    return null;
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setErrorMsg(null);
    setUploading(true);
    try {
      const uploadedUrl = await uploadCategoryPhoto(file);
      setPhotoUrl(uploadedUrl);
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal mengunggah gambar.',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg('Nama kategori wajib diisi.');
      return;
    }
    if (!photoUrl.trim()) {
      setErrorMsg('Silakan upload foto kategori atau masukkan URL gambar.');
      return;
    }

    try {
      if (editingCategory) {
        await onUpdate(editingCategory.id, {
          name: name.trim(),
          photoUrl: photoUrl.trim(),
        });
      } else {
        await onCreate({
          name: name.trim(),
          photoUrl: photoUrl.trim(),
        });
      }
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Gagal menyimpan kategori.',
      );
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fade-in-up">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {editingCategory
                ? `Edit Category — ${editingCategory.name}`
                : 'Add Equipment Category'}
            </h3>
            <p className="text-xs text-slate-500">
              Foto kategori otomatis dipakai di kartu Master Equipment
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
          className="p-5 space-y-4"
        >
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Category Name *
            </label>
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Tower Crane"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-slate-500"
            />
          </div>

          {/* Photo Preview & Upload */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              Category Photo *
            </label>

            <div className="relative h-40 rounded-2xl border border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center">
              {photoUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoUrl}
                    alt={name || 'Category preview'}
                    onError={(event) => {
                      event.currentTarget.src = getFallbackImageUrl(
                        name || 'Preview',
                      );
                    }}
                    className="w-full h-full object-cover object-center"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-900 text-white text-xs font-semibold shadow-sm transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Uploading...' : 'Change Photo'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-slate-800 p-4 transition-colors"
                >
                  <ImagePlus className="w-7 h-7 text-slate-400" />
                  <span className="text-xs font-semibold">
                    {uploading
                      ? 'Mengunggah gambar...'
                      : 'Klik untuk upload JPG / PNG / WebP'}
                  </span>
                  <span className="text-[10px] text-slate-400">Maksimal 5MB</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void handleFileChange(event)}
                className="hidden"
              />
            </div>

            <div className="relative">
              <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={photoUrl}
                onChange={(event) => setPhotoUrl(event.target.value)}
                placeholder="Atau paste URL gambar (https://...)"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
            >
              {submitting
                ? 'Saving...'
                : editingCategory
                  ? 'Update Category'
                  : 'Save Category'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
