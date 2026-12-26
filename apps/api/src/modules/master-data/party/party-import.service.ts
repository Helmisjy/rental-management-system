import {
  CREDIT_TIERS,
  PARTY_TYPES,
  type CreditTier,
  type MasterImportResultDto,
  type MasterImportRowIssueDto,
  type PartyType,
} from '@apexfleet/shared-types';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CreditTier as PrismaCreditTier,
  PartyType as PrismaPartyType,
  Prisma,
} from '@prisma/client';
import * as ExcelJS from 'exceljs';
import {
  parseBooleanCell,
  parseNumberCell,
  parseSpreadsheetRows,
  pickFirstValue,
  styleTemplateHeader,
} from '../../../common/spreadsheet-import.util';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class PartyImportService {
  constructor(private readonly prisma: PrismaService) {}

  async buildTemplateWorkbook(): Promise<{ buffer: Buffer; filename: string }> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ApexFleet RMS';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Partner_Data', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.addRow([
      'code*',
      'name*',
      'party_type*',
      'npwp',
      'pic_name',
      'email',
      'phone',
      'address',
      'payment_terms_days',
      'credit_limit',
      'credit_tier',
      'payment_score',
      'credit_hold',
      'vendor_specializations',
    ]);

    sheet.addRow([
      'CUST-101',
      'PT Pembangunan Perumahan (Persero) Tbk',
      'CUSTOMER',
      '01.234.567.8-091.000',
      'Budi Santoso',
      'procurement@ptpp.co.id',
      '021-8403883',
      'Jl. TB Simatupang No. 57, Jakarta Timur',
      30,
      2500000000,
      'TIER_A_EXCELLENT',
      95,
      'FALSE',
      '',
    ]);

    sheet.addRow([
      'VEND-101',
      'PT Trakindo Utama',
      'VENDOR',
      '01.300.456.7-092.000',
      'Hendra Wijaya',
      'sales@trakindo.co.id',
      '021-7822373',
      'Jl. Cilandak KKO No. 1, Jakarta Selatan',
      30,
      0,
      'TIER_B_GOOD',
      85,
      'FALSE',
      'Heavy Equipment Dealer, Hydraulic Parts, Undercarriage',
    ]);

    styleTemplateHeader(sheet, [
      14, 34, 14, 22, 18, 24, 16, 36, 18, 16, 20, 14, 12, 34,
    ]);

    [2, 3].forEach((rIdx) => {
      const row = sheet.getRow(rIdx);
      row.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
      row.getCell(10).numFmt = '#,##0';
    });

    const guide = workbook.addWorksheet('Panduan');
    guide.addRow(['Kolom', 'Wajib?', 'Keterangan & Nilai Valid']);
    guide.addRow(['code*', 'WAJIB', 'Kode unik partner (otomatis huruf besar, mis. CUST-101 / VEND-101).']);
    guide.addRow(['name*', 'WAJIB', 'Nama resmi perusahaan / mitra bisnis.']);
    guide.addRow(['party_type*', 'WAJIB', 'Pilih salah satu: CUSTOMER | VENDOR | BOTH.']);
    guide.addRow(['npwp', 'Opsional', 'Nomor NPWP perusahaan (untuk Faktur Pajak PPN/PPh 23).']);
    guide.addRow(['pic_name', 'Opsional', 'Nama Person in Charge (PIC).']);
    guide.addRow(['email', 'Opsional', 'Email kontak billing / procurement.']);
    guide.addRow(['phone', 'Opsional', 'Nomor telepon / WhatsApp PIC.']);
    guide.addRow(['address', 'Opsional', 'Alamat penagihan / kantor pusat.']);
    guide.addRow(['payment_terms_days', 'Opsional', 'TOP dalam hari (angka, default: 30).']);
    guide.addRow(['credit_limit', 'Opsional', 'Batas kredit piutang IDR (angka, default: 0).']);
    guide.addRow(['credit_tier', 'Opsional', 'TIER_A_EXCELLENT | TIER_B_GOOD | TIER_C_WATCHLIST | CREDIT_HOLD (default: TIER_B_GOOD).']);
    guide.addRow(['payment_score', 'Opsional', 'Skor ketepatan bayar 0–100 (default: 85).']);
    guide.addRow(['credit_hold', 'Opsional', 'TRUE atau FALSE (default: FALSE).']);
    guide.addRow(['vendor_specializations', 'Opsional', 'Khusus Vendor/Both: pisahkan dengan koma (mis. Hydraulic Parts, Crane Dealer).']);
    styleTemplateHeader(guide, [24, 12, 72]);

    const arr = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(arr),
      filename: 'Template_Import_Partners.xlsx',
    };
  }

  async importFromFile(
    buffer: Buffer,
    originalName: string,
    updateExisting: boolean,
  ): Promise<MasterImportResultDto> {
    const parsedRows = await parseSpreadsheetRows(buffer, originalName);
    if (parsedRows.length === 0) {
      throw new BadRequestException(
        'File tidak berisi baris data (hanya header atau kosong).',
      );
    }

    const existingParties = await this.prisma.mstParty.findMany({
      select: { id: true, code: true, deletedAt: true },
    });
    const partyByCode = new Map(
      existingParties.map((p) => [p.code.toUpperCase(), p]),
    );

    const issues: MasterImportRowIssueDto[] = [];
    const seenCodesInFile = new Set<string>();

    interface ValidatedPartyRow {
      code: string;
      name: string;
      partyType: PrismaPartyType;
      npwp: string;
      picName: string;
      email: string;
      phone: string;
      address: string;
      paymentTermsDays: number;
      creditLimit: number;
      creditTier: PrismaCreditTier;
      paymentScore: number;
      creditHold: boolean;
      vendorSpecializations: string[];
      existingId: string | null;
    }

    const validRows: ValidatedPartyRow[] = [];

    for (const row of parsedRows) {
      const code = pickFirstValue(row.values, [
        'code',
        'partner_code',
        'customer_code',
        'kode',
      ]).toUpperCase();
      const name = pickFirstValue(row.values, [
        'name',
        'partner_name',
        'company_name',
        'nama',
      ]);
      const rawType = pickFirstValue(row.values, [
        'party_type',
        'type',
        'tipe',
      ]).toUpperCase();

      if (!code || !name || !rawType) {
        issues.push({
          rowNumber: row.rowNumber,
          code: code || '-',
          action: 'ERROR',
          message: 'Kolom wajib (code, name, party_type) tidak boleh kosong.',
        });
        continue;
      }

      if (!PARTY_TYPES.includes(rawType as PartyType)) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'ERROR',
          message: `party_type "${rawType}" tidak valid. Gunakan CUSTOMER, VENDOR, atau BOTH.`,
        });
        continue;
      }

      if (seenCodesInFile.has(code)) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'SKIPPED',
          message: 'Kode duplikat di dalam file import yang sama.',
        });
        continue;
      }
      seenCodesInFile.add(code);

      const existing = partyByCode.get(code);
      if (existing && !updateExisting) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'SKIPPED',
          message: 'Code sudah terdaftar di Customers & Vendors (Skip Duplikat).',
        });
        continue;
      }

      const rawTier = pickFirstValue(row.values, ['credit_tier']).toUpperCase();
      const creditTier: PrismaCreditTier = CREDIT_TIERS.includes(
        rawTier as CreditTier,
      )
        ? (rawTier as PrismaCreditTier)
        : PrismaCreditTier.TIER_B_GOOD;

      const paymentTermsDays = Math.max(
        0,
        Math.round(
          parseNumberCell(
            pickFirstValue(row.values, ['payment_terms_days', 'top']),
            30,
          ),
        ),
      );
      const creditLimit = Math.max(
        0,
        parseNumberCell(pickFirstValue(row.values, ['credit_limit']), 0),
      );
      const paymentScore = Math.min(
        100,
        Math.max(
          0,
          Math.round(
            parseNumberCell(pickFirstValue(row.values, ['payment_score']), 85),
          ),
        ),
      );
      const creditHold =
        parseBooleanCell(pickFirstValue(row.values, ['credit_hold']), false) ||
        creditTier === PrismaCreditTier.CREDIT_HOLD;

      const rawSpecs = pickFirstValue(row.values, [
        'vendor_specializations',
        'specializations',
      ]);
      const vendorSpecializations = rawSpecs
        ? rawSpecs
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      validRows.push({
        code: code.slice(0, 32),
        name: name.slice(0, 160),
        partyType: rawType as PrismaPartyType,
        npwp: pickFirstValue(row.values, ['npwp']).slice(0, 32),
        picName: pickFirstValue(row.values, ['pic_name', 'pic']).slice(0, 120),
        email: pickFirstValue(row.values, ['email']).slice(0, 120),
        phone: pickFirstValue(row.values, ['phone', 'telepon', 'hp']).slice(0, 40),
        address: pickFirstValue(row.values, ['address', 'alamat']),
        paymentTermsDays,
        creditLimit,
        creditTier,
        paymentScore,
        creditHold,
        vendorSpecializations,
        existingId: existing?.id ?? null,
      });
    }

    const toCreate: Prisma.MstPartyCreateManyInput[] = [];
    const toUpdate: ValidatedPartyRow[] = [];

    for (const vr of validRows) {
      if (vr.existingId) {
        toUpdate.push(vr);
      } else {
        toCreate.push({
          code: vr.code,
          name: vr.name,
          partyType: vr.partyType,
          npwp: vr.npwp,
          picName: vr.picName,
          email: vr.email,
          phone: vr.phone,
          address: vr.address,
          paymentTermsDays: vr.paymentTermsDays,
          creditLimit: vr.creditLimit,
          creditTier: vr.creditTier,
          paymentScore: vr.paymentScore,
          creditHold: vr.creditHold,
          vendorSpecializations: vr.vendorSpecializations,
        });
      }
    }

    let createdCount = 0;
    if (toCreate.length > 0) {
      const res = await this.prisma.mstParty.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      createdCount = res.count;
    }

    let updatedCount = 0;
    if (toUpdate.length > 0) {
      const chunkSize = 10;
      for (let i = 0; i < toUpdate.length; i += chunkSize) {
        const chunk = toUpdate.slice(i, i + chunkSize);
        await Promise.all(
          chunk.map((item) =>
            this.prisma.mstParty.update({
              where: { id: item.existingId as string },
              data: {
                name: item.name,
                partyType: item.partyType,
                npwp: item.npwp,
                picName: item.picName,
                email: item.email,
                phone: item.phone,
                address: item.address,
                paymentTermsDays: item.paymentTermsDays,
                creditLimit: item.creditLimit,
                creditTier: item.creditTier,
                paymentScore: item.paymentScore,
                creditHold: item.creditHold,
                vendorSpecializations: item.vendorSpecializations,
                deletedAt: null,
              },
            }),
          ),
        );
        updatedCount += chunk.length;
      }
    }

    const skippedCount = issues.filter((i) => i.action === 'SKIPPED').length;
    const errorCount = issues.filter((i) => i.action === 'ERROR').length;

    return {
      target: 'parties',
      totalRows: parsedRows.length,
      createdCount,
      updatedCount,
      skippedCount,
      errorCount,
      issues,
    };
  }
}
