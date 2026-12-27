import {
  DEFAULT_QUOTATION_CONDITION_TEMPLATE,
  DEFAULT_QUOTATION_RESPONSIBILITIES,
  type CompanyBankAccountDto,
  type CompanySettingsDto,
  type QuotationResponsibilityDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { UpdateCompanySettingsDto } from './dto/update-company-settings.dto';

const SINGLETON_ID = 'default';
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_FAVICON_BYTES = 512 * 1024; // 512 KB

const ALLOWED_LOGO_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

const ALLOWED_FAVICON_MIMES = new Set([
  'image/png',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
  'image/webp',
]);

const DEFAULT_BANK_ACCOUNTS: CompanyBankAccountDto[] = [
  {
    id: 'bca-idr',
    bankName: 'Bank Central Asia (BCA)',
    branch: 'KCU Sudirman, Jakarta',
    accountNumber: '542-088-9910',
    accountHolder: 'PT APEXFLEET HEAVY EQUIPMENT',
    currency: 'IDR',
  },
  {
    id: 'mandiri-idr',
    bankName: 'Bank Mandiri (Persero) Tbk',
    branch: 'KC Jakarta SCBD',
    accountNumber: '102-00-0991827-4',
    accountHolder: 'PT APEXFLEET HEAVY EQUIPMENT',
    currency: 'IDR',
  },
];

const METADATA_SELECT = {
  id: true,
  companyName: true,
  shortName: true,
  tagline: true,
  npwp: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  phone: true,
  email: true,
  website: true,
  defaultSignatoryName: true,
  defaultSignatoryTitle: true,
  bankAccounts: true,
  responsibilityTemplates: true,
  conditionTemplate: true,
  logoMimeType: true,
  logoVersion: true,
  faviconMimeType: true,
  faviconVersion: true,
  updatedAt: true,
} as const;

type SettingsMetadataRow = Prisma.SysCompanySettingGetPayload<{
  select: typeof METADATA_SELECT;
}>;

@Injectable()
export class CompanySettingsService {
  private cached: { dto: CompanySettingsDto; expiresAt: number } | null = null;
  private static readonly CACHE_TTL_MS = 60_000;

  constructor(private readonly prisma: PrismaService) {}

  private invalidateCache(): void {
    this.cached = null;
  }

  private mapRowToDto(row: SettingsMetadataRow): CompanySettingsDto {
    const rawBanks = Array.isArray(row.bankAccounts)
      ? (row.bankAccounts as unknown as CompanyBankAccountDto[])
      : [];
    const rawResp = Array.isArray(row.responsibilityTemplates)
      ? (row.responsibilityTemplates as unknown as QuotationResponsibilityDto[])
      : [];

    return {
      id: row.id,
      companyName: row.companyName,
      shortName: row.shortName,
      tagline: row.tagline,
      npwp: row.npwp,
      addressLine1: row.addressLine1,
      addressLine2: row.addressLine2,
      city: row.city,
      phone: row.phone,
      email: row.email,
      website: row.website,
      defaultSignatoryName: row.defaultSignatoryName,
      defaultSignatoryTitle: row.defaultSignatoryTitle,
      bankAccounts: rawBanks.length > 0 ? rawBanks : DEFAULT_BANK_ACCOUNTS,
      responsibilityTemplates:
        rawResp.length > 0 ? rawResp : DEFAULT_QUOTATION_RESPONSIBILITIES,
      conditionTemplate: row.conditionTemplate ?? '',
      hasLogo: Boolean(row.logoMimeType && row.logoVersion > 0),
      logoVersion: row.logoVersion,
      hasFavicon: Boolean(row.faviconMimeType && row.faviconVersion > 0),
      faviconVersion: row.faviconVersion,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async ensureSingletonRow(): Promise<SettingsMetadataRow> {
    const existing = await this.prisma.sysCompanySetting.findUnique({
      where: { id: SINGLETON_ID },
      select: METADATA_SELECT,
    });
    if (existing) return existing;

    return this.prisma.sysCompanySetting.create({
      data: {
        id: SINGLETON_ID,
        bankAccounts: DEFAULT_BANK_ACCOUNTS as unknown as Prisma.InputJsonValue,
        responsibilityTemplates:
          DEFAULT_QUOTATION_RESPONSIBILITIES as unknown as Prisma.InputJsonValue,
        conditionTemplate: DEFAULT_QUOTATION_CONDITION_TEMPLATE,
      },
      select: METADATA_SELECT,
    });
  }

  async getSettings(): Promise<CompanySettingsDto> {
    if (this.cached && this.cached.expiresAt > Date.now()) {
      return this.cached.dto;
    }
    const row = await this.ensureSingletonRow();
    const dto = this.mapRowToDto(row);
    this.cached = {
      dto,
      expiresAt: Date.now() + CompanySettingsService.CACHE_TTL_MS,
    };
    return dto;
  }

  async updateSettings(
    dto: UpdateCompanySettingsDto,
  ): Promise<CompanySettingsDto> {
    await this.ensureSingletonRow();

    const sanitizedBanks =
      dto.bankAccounts !== undefined
        ? dto.bankAccounts
            .filter(
              (b) =>
                b &&
                typeof b.bankName === 'string' &&
                b.bankName.trim().length > 0,
            )
            .map((b, idx) => ({
              id: (b.id?.trim() || `bank-${idx + 1}`).slice(0, 48),
              bankName: b.bankName.trim().slice(0, 120),
              branch: (b.branch ?? '').trim().slice(0, 120),
              accountNumber: (b.accountNumber ?? '').trim().slice(0, 64),
              accountHolder: (b.accountHolder ?? '').trim().slice(0, 160),
              currency: b.currency === 'USD' ? 'USD' : 'IDR',
            }))
        : undefined;

    const sanitizedResp =
      dto.responsibilityTemplates !== undefined
        ? dto.responsibilityTemplates
            .filter(
              (r) =>
                r && typeof r.item === 'string' && r.item.trim().length > 0,
            )
            .map((r) => ({
              item: r.item.trim().slice(0, 160),
              borneBy:
                r.borneBy === 'CUSTOMER'
                  ? 'CUSTOMER'
                  : r.borneBy === 'SHARED'
                    ? 'SHARED'
                    : 'OWNER',
              notes: (r.notes ?? '').trim().slice(0, 255),
            }))
        : undefined;

    const updated = await this.prisma.sysCompanySetting.update({
      where: { id: SINGLETON_ID },
      data: {
        ...(dto.companyName !== undefined
          ? { companyName: dto.companyName.trim() }
          : {}),
        ...(dto.shortName !== undefined
          ? { shortName: dto.shortName.trim() }
          : {}),
        ...(dto.tagline !== undefined ? { tagline: dto.tagline.trim() } : {}),
        ...(dto.npwp !== undefined ? { npwp: dto.npwp.trim() } : {}),
        ...(dto.addressLine1 !== undefined
          ? { addressLine1: dto.addressLine1.trim() }
          : {}),
        ...(dto.addressLine2 !== undefined
          ? { addressLine2: dto.addressLine2.trim() }
          : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() } : {}),
        ...(dto.website !== undefined ? { website: dto.website.trim() } : {}),
        ...(dto.defaultSignatoryName !== undefined
          ? { defaultSignatoryName: dto.defaultSignatoryName.trim() }
          : {}),
        ...(dto.defaultSignatoryTitle !== undefined
          ? { defaultSignatoryTitle: dto.defaultSignatoryTitle.trim() }
          : {}),
        ...(sanitizedBanks !== undefined
          ? {
              bankAccounts: sanitizedBanks as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(sanitizedResp !== undefined
          ? {
              responsibilityTemplates:
                sanitizedResp as unknown as Prisma.InputJsonValue,
            }
          : {}),
        ...(dto.conditionTemplate !== undefined
          ? { conditionTemplate: dto.conditionTemplate.trim() }
          : {}),
      },
      select: METADATA_SELECT,
    });

    this.invalidateCache();
    return this.mapRowToDto(updated);
  }

  async uploadLogo(file: Express.Multer.File): Promise<CompanySettingsDto> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('File logo wajib diunggah.');
    }
    if (file.size > MAX_LOGO_BYTES) {
      throw new BadRequestException('Ukuran file logo maksimal 2 MB.');
    }
    if (!ALLOWED_LOGO_MIMES.has(file.mimetype)) {
      throw new BadRequestException(
        'Format logo harus PNG, JPG, WEBP, atau SVG.',
      );
    }

    await this.ensureSingletonRow();
    const updated = await this.prisma.sysCompanySetting.update({
      where: { id: SINGLETON_ID },
      data: {
        logoData: Buffer.from(file.buffer),
        logoMimeType: file.mimetype,
        logoVersion: { increment: 1 },
      },
      select: METADATA_SELECT,
    });

    this.invalidateCache();
    return this.mapRowToDto(updated);
  }

  async deleteLogo(): Promise<CompanySettingsDto> {
    await this.ensureSingletonRow();
    const updated = await this.prisma.sysCompanySetting.update({
      where: { id: SINGLETON_ID },
      data: {
        logoData: null,
        logoMimeType: null,
        logoVersion: 0,
      },
      select: METADATA_SELECT,
    });
    this.invalidateCache();
    return this.mapRowToDto(updated);
  }

  async uploadFavicon(file: Express.Multer.File): Promise<CompanySettingsDto> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('File favicon wajib diunggah.');
    }
    if (file.size > MAX_FAVICON_BYTES) {
      throw new BadRequestException('Ukuran file favicon maksimal 512 KB.');
    }
    const lowerName = file.originalname.toLowerCase();
    const effectiveMime =
      lowerName.endsWith('.ico') &&
      (file.mimetype === 'application/octet-stream' || !file.mimetype)
        ? 'image/x-icon'
        : file.mimetype;

    if (!ALLOWED_FAVICON_MIMES.has(effectiveMime)) {
      throw new BadRequestException(
        'Format favicon harus PNG, ICO, SVG, atau WEBP.',
      );
    }

    await this.ensureSingletonRow();
    const updated = await this.prisma.sysCompanySetting.update({
      where: { id: SINGLETON_ID },
      data: {
        faviconData: Buffer.from(file.buffer),
        faviconMimeType: effectiveMime,
        faviconVersion: { increment: 1 },
      },
      select: METADATA_SELECT,
    });

    this.invalidateCache();
    return this.mapRowToDto(updated);
  }

  async deleteFavicon(): Promise<CompanySettingsDto> {
    await this.ensureSingletonRow();
    const updated = await this.prisma.sysCompanySetting.update({
      where: { id: SINGLETON_ID },
      data: {
        faviconData: null,
        faviconMimeType: null,
        faviconVersion: 0,
      },
      select: METADATA_SELECT,
    });
    this.invalidateCache();
    return this.mapRowToDto(updated);
  }

  async getLogoBinary(): Promise<{ mimeType: string; buffer: Buffer }> {
    const row = await this.prisma.sysCompanySetting.findUnique({
      where: { id: SINGLETON_ID },
      select: { logoData: true, logoMimeType: true },
    });
    if (!row?.logoData || !row.logoMimeType) {
      throw new NotFoundException('Logo perusahaan belum diunggah.');
    }
    return { mimeType: row.logoMimeType, buffer: Buffer.from(row.logoData) };
  }

  async getFaviconBinary(): Promise<{ mimeType: string; buffer: Buffer }> {
    const row = await this.prisma.sysCompanySetting.findUnique({
      where: { id: SINGLETON_ID },
      select: { faviconData: true, faviconMimeType: true },
    });
    if (!row?.faviconData || !row.faviconMimeType) {
      throw new NotFoundException('Favicon perusahaan belum diunggah.');
    }
    return {
      mimeType: row.faviconMimeType,
      buffer: Buffer.from(row.faviconData),
    };
  }
}
