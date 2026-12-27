'use client';

import {
  DEFAULT_QUOTATION_CONDITION_TEMPLATE,
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  type CompanyBankAccountDto,
  type QuotationResponsibilityDto,
  type ResponsibilityOwner,
} from '@apexfleet/shared-types';
import {
  Boxes,
  Building2,
  CheckSquare,
  FileText,
  Globe,
  Image as ImageIcon,
  Landmark,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  deleteCompanyFavicon,
  deleteCompanyLogo,
  updateCompanySettings,
  uploadCompanyFavicon,
  uploadCompanyLogo,
} from '@/lib/api/company.api';
import { useAuth } from '@/lib/auth/auth-context';
import { useCompanySettings } from '@/lib/company/company-settings-context';
import { useErpWorkspace } from '@/lib/workspace/erp-workspace-context';

export function CompanySettingsView() {
  const { can } = useAuth();
  const canEdit = can('roles', 'EDIT');
  const { settings, logoUrl, faviconUrl, setSettings } = useCompanySettings();
  const { showToast } = useErpWorkspace();

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [shortName, setShortName] = useState(settings.shortName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [npwp, setNpwp] = useState(settings.npwp);
  const [addressLine1, setAddressLine1] = useState(settings.addressLine1);
  const [addressLine2, setAddressLine2] = useState(settings.addressLine2);
  const [city, setCity] = useState(settings.city);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [website, setWebsite] = useState(settings.website);
  const [defaultSignatoryName, setDefaultSignatoryName] = useState(
    settings.defaultSignatoryName,
  );
  const [defaultSignatoryTitle, setDefaultSignatoryTitle] = useState(
    settings.defaultSignatoryTitle,
  );
  const [bankAccounts, setBankAccounts] = useState<CompanyBankAccountDto[]>(
    settings.bankAccounts,
  );
  const [responsibilities, setResponsibilities] = useState<
    QuotationResponsibilityDto[]
  >(settings.responsibilityTemplates);
  const [conditionTemplate, setConditionTemplate] = useState(
    settings.conditionTemplate,
  );

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCompanyName(settings.companyName);
    setShortName(settings.shortName);
    setTagline(settings.tagline);
    setNpwp(settings.npwp);
    setAddressLine1(settings.addressLine1);
    setAddressLine2(settings.addressLine2);
    setCity(settings.city);
    setPhone(settings.phone);
    setEmail(settings.email);
    setWebsite(settings.website);
    setDefaultSignatoryName(settings.defaultSignatoryName);
    setDefaultSignatoryTitle(settings.defaultSignatoryTitle);
    setBankAccounts(settings.bankAccounts);
    setResponsibilities(settings.responsibilityTemplates);
    setConditionTemplate(settings.conditionTemplate);
  }, [settings]);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      const updated = await updateCompanySettings({
        companyName,
        shortName,
        tagline,
        npwp,
        addressLine1,
        addressLine2,
        city,
        phone,
        email,
        website,
        defaultSignatoryName,
        defaultSignatoryTitle,
        bankAccounts,
        responsibilityTemplates: responsibilities,
        conditionTemplate,
      });
      setSettings(updated);
      showToast(
        'Pengaturan perusahaan berhasil disimpan & langsung berlaku di seluruh aplikasi dan dokumen.',
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pengaturan perusahaan.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoSelect(file: File | null) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran logo maksimal 2 MB.', 'error');
      return;
    }
    setUploadingLogo(true);
    try {
      const updated = await uploadCompanyLogo(file);
      setSettings(updated);
      showToast('Logo perusahaan berhasil diperbarui.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah logo.',
        'error',
      );
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  }

  async function handleRemoveLogo() {
    setUploadingLogo(true);
    try {
      const updated = await deleteCompanyLogo();
      setSettings(updated);
      showToast('Logo dikembalikan ke ikon bawaan.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghapus logo.',
        'error',
      );
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleFaviconSelect(file: File | null) {
    if (!file) return;
    if (file.size > 512 * 1024) {
      showToast('Ukuran favicon maksimal 512 KB.', 'error');
      return;
    }
    setUploadingFavicon(true);
    try {
      const updated = await uploadCompanyFavicon(file);
      setSettings(updated);
      showToast('Favicon browser berhasil diperbarui.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah favicon.',
        'error',
      );
    } finally {
      setUploadingFavicon(false);
      if (faviconInputRef.current) faviconInputRef.current.value = '';
    }
  }

  async function handleRemoveFavicon() {
    setUploadingFavicon(true);
    try {
      const updated = await deleteCompanyFavicon();
      setSettings(updated);
      showToast('Favicon dikembalikan ke default.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghapus favicon.',
        'error',
      );
    } finally {
      setUploadingFavicon(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="space-y-5 animate-fade-in-up"
    >
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Pengaturan Perusahaan (Company Settings)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Atur identitas, logo, favicon, kop dokumen (Quotation, Invoice,
            Timesheet), rekening bank, serta template default Responsibility
            Quotation.
          </p>
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.98] self-start sm:self-auto shrink-0"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Simpan Pengaturan
              </>
            )}
          </button>
        )}
      </div>

      {/* 2-Column Enterprise Settings Layout (HRIS / HIRO Style) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Branding Assets & Live Document Header Preview */}
        <div className="xl:col-span-4 xl:sticky xl:top-0 space-y-5">
          {/* Logo & Favicon Upload Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Logo &amp; Favicon
                </h2>
                <p className="text-[11px] text-slate-500">
                  Otomatis diterapkan ke Sidebar, Login, Tab Browser, &amp;
                  Print Out
                </p>
              </div>
            </div>

            {/* Company Logo */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">
                  Logo Perusahaan
                </p>
                <span className="text-[10px] font-semibold text-slate-400">
                  PNG/JPG/WEBP/SVG · Maks 2 MB
                </span>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden p-2 shrink-0 shadow-xs">
                  {logoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={logoUrl}
                      alt={companyName}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Boxes className="w-7 h-7 text-slate-400" />
                  )}
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) =>
                        void handleLogoSelect(e.target.files?.[0] ?? null)
                      }
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {logoUrl ? 'Ganti Logo' : 'Upload Logo'}
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => void handleRemoveLogo()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Browser Favicon */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800">
                  Favicon Tab Browser
                </p>
                <span className="text-[10px] font-semibold text-slate-400">
                  PNG/ICO/SVG · Maks 512 KB
                </span>
              </div>

              {/* Simulated Browser Tab Preview */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-t-lg bg-white border border-slate-200 shadow-2xs max-w-[200px]">
                  {faviconUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={faviconUrl}
                      alt="Favicon"
                      className="w-4 h-4 object-contain shrink-0"
                    />
                  ) : (
                    <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-[11px] font-semibold text-slate-700 truncate">
                    {shortName || companyName}
                  </span>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={faviconInputRef}
                      type="file"
                      accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,image/webp,.ico"
                      className="hidden"
                      onChange={(e) =>
                        void handleFaviconSelect(e.target.files?.[0] ?? null)
                      }
                    />
                    <button
                      type="button"
                      disabled={uploadingFavicon}
                      onClick={() => faviconInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-semibold"
                    >
                      {uploadingFavicon ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Upload
                    </button>
                    {faviconUrl && (
                      <button
                        type="button"
                        disabled={uploadingFavicon}
                        onClick={() => void handleRemoveFavicon()}
                        title="Hapus Favicon"
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Letterhead Preview Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Live Preview Kop Dokumen (Print Out)
            </p>
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
              <div className="flex items-start gap-2.5 pb-3 border-b-2 border-slate-900">
                {logoUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={logoUrl}
                    alt="Preview Logo"
                    className="w-9 h-9 object-contain shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Boxes className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 leading-tight break-words">
                    {companyName || 'NAMA PERUSAHAAN'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 mt-0.5">
                    {tagline || 'Tagline perusahaan'}
                  </p>
                  <p className="text-[9.5px] text-slate-500 mt-0.5">
                    {addressLine1}
                    {addressLine2 ? `, ${addressLine2}` : ''}
                  </p>
                  <p className="text-[9px] font-mono text-slate-500 mt-0.5">
                    NPWP : {npwp || '-'} · Tel : {phone || '-'}
                  </p>
                </div>
              </div>
              <div className="pt-1 flex items-center justify-between text-[9px] text-slate-400">
                <span>{email || '-'}</span>
                <span>{website || '-'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: 3 Structured Settings Cards */}
        <div className="xl:col-span-8 space-y-5">
          {/* Card 1: Company Identity, NPWP & Address */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  1. Identitas Perusahaan, NPWP &amp; Alamat
                </h2>
                <p className="text-[11px] text-slate-500">
                  Digunakan sebagai kop surat, footer dokumen, &amp; label
                  perusahaan pada matriks Responsibility.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Resmi Perusahaan (Legal Name) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="PT APEXFLEET HEAVY EQUIPMENT"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Singkat / Brand (Sidebar &amp; Kolom Responsibility) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  placeholder="ApexFleet"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none font-semibold"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Tagline Perusahaan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Heavy Equipment Rental, Crane & Industrial Fleet Solutions"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  NPWP Perusahaan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={npwp}
                  onChange={(e) => setNpwp(e.target.value)}
                  placeholder="01.842.591.7-012.000"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Kota (Untuk Tanggal &amp; Tempat Tanda Tangan)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Jakarta"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Alamat Baris 1 (Jalan / Gedung)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Jl. Jend. Sudirman Kav. 52–53, SCBD Lot 18"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Alamat Baris 2 (Kecamatan / Kota / Kode Pos)
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={addressLine2}
                  onChange={(e) => setAddressLine2(e.target.value)}
                  placeholder="Kebayoran Baru, Jakarta Selatan 12190, Indonesia"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Telepon
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+62 21 5150 8890"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Email Resmi
                </label>
                <input
                  type="email"
                  disabled={!canEdit}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="billing@apexfleet.co.id"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Website
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="www.apexfleet.co.id"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Bank Accounts & Default Signatory */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Landmark className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    2. Rekening Bank &amp; Penandatangan Default
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Otomatis tampil pada kotak transfer &amp; tanda tangan Print
                    Out Invoice / Quotation.
                  </p>
                </div>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setBankAccounts((prev) => [
                      ...prev,
                      {
                        id: `bank-${Date.now()}`,
                        bankName: '',
                        branch: '',
                        accountNumber: '',
                        accountHolder: companyName,
                        currency: 'IDR',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Rekening
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs pb-3 border-b border-slate-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Penandatangan Default
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={defaultSignatoryName}
                  onChange={(e) => setDefaultSignatoryName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jabatan Penandatangan Default
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={defaultSignatoryTitle}
                  onChange={(e) => setDefaultSignatoryTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 focus:border-slate-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3">
              {bankAccounts.map((bank, idx) => (
                <div
                  key={bank.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-end"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Nama Bank
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bank.bankName}
                      onChange={(e) =>
                        setBankAccounts((prev) =>
                          prev.map((b, i) =>
                            i === idx ? { ...b, bankName: e.target.value } : b,
                          ),
                        )
                      }
                      placeholder="Bank BCA"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Cabang
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bank.branch}
                      onChange={(e) =>
                        setBankAccounts((prev) =>
                          prev.map((b, i) =>
                            i === idx ? { ...b, branch: e.target.value } : b,
                          ),
                        )
                      }
                      placeholder="KCU Sudirman"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      No. Rekening
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bank.accountNumber}
                      onChange={(e) =>
                        setBankAccounts((prev) =>
                          prev.map((b, i) =>
                            i === idx
                              ? { ...b, accountNumber: e.target.value }
                              : b,
                          ),
                        )
                      }
                      placeholder="542-088-9910"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Atas Nama
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bank.accountHolder}
                      onChange={(e) =>
                        setBankAccounts((prev) =>
                          prev.map((b, i) =>
                            i === idx
                              ? { ...b, accountHolder: e.target.value }
                              : b,
                          ),
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {canEdit && bankAccounts.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBankAccounts((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        title="Hapus Rekening"
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Card 3: Default Responsibility Template for New Quotations */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <CheckSquare className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    3. Template Default Responsibility Quotation (
                    {responsibilities.length} Item)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Otomatis terisi setiap kali user membuat Quotation baru
                    (tanpa perlu ketik ulang). Quotation lama tetap menyimpan
                    snapshot aslinya.
                  </p>
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setResponsibilities(DEFAULT_QUOTATION_RESPONSIBILITIES)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Standar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setResponsibilities((prev) => [
                        ...prev,
                        { item: '', borneBy: 'OWNER', notes: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Item
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 font-bold text-slate-600 w-10 text-center">
                      #
                    </th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">
                      Item Responsibility
                    </th>
                    <th className="px-3 py-2.5 font-bold text-slate-600 w-44">
                      Ditanggung Oleh
                    </th>
                    <th className="px-3 py-2.5 font-bold text-slate-600">
                      Catatan / Keterangan
                    </th>
                    <th className="px-3 py-2.5 font-bold text-slate-600 w-12 text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {responsibilities.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2 text-center font-mono text-slate-400 font-bold">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.item}
                          onChange={(e) =>
                            setResponsibilities((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, item: e.target.value } : r,
                              ),
                            )
                          }
                          placeholder="Mis. Mobilization / Fuel"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          disabled={!canEdit}
                          value={row.borneBy}
                          onChange={(e) =>
                            setResponsibilities((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      borneBy: e.target
                                        .value as ResponsibilityOwner,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800"
                        >
                          <option value="OWNER">
                            {shortName || 'Company'} (Owner)
                          </option>
                          <option value="CUSTOMER">Client (Customer)</option>
                          <option value="SHARED">Shared (Bersama)</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.notes}
                          onChange={(e) =>
                            setResponsibilities((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, notes: e.target.value } : r,
                              ),
                            )
                          }
                          placeholder="Keterangan singkat..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              setResponsibilities((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            title="Hapus Item"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Card 4: Default Condition Template (Terms & Conditions) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    4. Template Default Condition Quotation (Terms &amp;
                    Conditions)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Otomatis mengisi Tab Condition saat membuat Quotation baru
                    (WET maupun DRY) dan menjadi fallback saat Print Out jika
                    Quotation lama belum memiliki teks Condition.
                  </p>
                </div>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    setConditionTemplate(DEFAULT_QUOTATION_CONDITION_TEMPLATE)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Muat Contoh Standar
                </button>
              )}
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-sky-50/70 border border-sky-200/80 text-[11px] text-sky-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Gunakan variabel{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-sky-200 font-mono font-bold text-sky-950">
                  {'{{company}}'}
                </code>{' '}
                agar nama perusahaan otomatis terisi dengan Short Name Anda:
              </span>
              <span className="font-bold text-sky-950">
                {'{{company}}'} → {shortName || companyName || 'Company'}
              </span>
            </div>

            <textarea
              rows={12}
              disabled={!canEdit}
              value={conditionTemplate}
              onChange={(e) => setConditionTemplate(e.target.value)}
              placeholder="A. Operation&#10;a. Maintenance, spare-parts, and lubricants will be provided by {{company}}...&#10;&#10;B. Working Time, Overtime & Timesheet&#10;..."
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white disabled:bg-slate-50 text-xs leading-relaxed font-sans focus:border-slate-500 focus:outline-none"
            />

            <p className="text-[11px] text-slate-500">
              Quotation lama yang sudah menyimpan teks Condition sendiri tetap
              menjaga snapshot aslinya dan tidak akan berubah ketika template
              ini diedit.
            </p>
          </div>
        </div>
      </div>
    </form>
  );
}
