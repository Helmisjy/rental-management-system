import {
  EQUIPMENT_STATUSES,
  type EquipmentStatus,
  type MasterImportResultDto,
  type MasterImportRowIssueDto,
} from '@apexfleet/shared-types';
import { BadRequestException, Injectable } from '@nestjs/common';
import { EquipmentStatus as PrismaEquipmentStatus, Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import {
  parseDateCell,
  parseNumberCell,
  parseSpreadsheetRows,
  pickFirstValue,
  styleTemplateHeader,
} from '../../../common/spreadsheet-import.util';
import { PrismaService } from '../../../prisma/prisma.service';

const DEFAULT_CATEGORY_PHOTO =
  'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=400&q=80';

@Injectable()
export class EquipmentImportService {
  constructor(private readonly prisma: PrismaService) {}

  async buildTemplateWorkbook(): Promise<{ buffer: Buffer; filename: string }> {
    const categories = await this.prisma.mstEquipmentCategory.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
      select: { name: true },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'ApexFleet RMS';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Equipment_Data', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.addRow([
      'code*',
      'model*',
      'category*',
      'capacity',
      'serial_no',
      'location*',
      'status',
      'hour_meter',
      'acquisition_cost*',
      'repair_budget',
      'sia_number',
      'sia_issuer',
      'sia_expiry',
    ]);

    const sampleCat1 = categories[0]?.name ?? 'Excavator';
    const sampleCat2 = categories[1]?.name ?? 'Crawler Crane';

    sheet.addRow([
      'EXC-101',
      'Komatsu PC200-8MO',
      sampleCat1,
      '20t',
      'KMT-PC200-8891',
      'Jakarta Main Yard',
      'AVAILABLE',
      1250,
      1850000000,
      220000000,
      'SIA-DISNAKER-2026-0101',
      'Disnaker DKI Jakarta',
      '2028-12-31',
    ]);
    sheet.addRow([
      'CRN-102',
      'Kobelco CKE900G-2',
      sampleCat2,
      '90t',
      'KBL-CKE900-4412',
      'Balikpapan Yard',
      'AVAILABLE',
      840,
      6200000000,
      740000000,
      'SIA-DISNAKER-2026-0102',
      'Disnaker Kaltim',
      '2028-06-30',
    ]);

    styleTemplateHeader(sheet, [
      14, 24, 18, 12, 18, 22, 15, 13, 18, 16, 24, 22, 14,
    ]);

    [2, 3].forEach((rIdx) => {
      const row = sheet.getRow(rIdx);
      row.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
      row.getCell(9).numFmt = '#,##0';
      row.getCell(10).numFmt = '#,##0';
    });

    const guide = workbook.addWorksheet('Panduan');
    guide.addRow(['Kolom', 'Wajib?', 'Keterangan & Contoh']);
    guide.addRow(['code*', 'WAJIB', 'Kode unik unit alat berat (otomatis huruf besar, mis. EXC-101).']);
    guide.addRow(['model*', 'WAJIB', 'Merek & tipe unit (mis. Komatsu PC200-8MO).']);
    guide.addRow(['category*', 'WAJIB', 'Nama kategori alat. Jika belum ada di sistem, otomatis dibuatkan kategori baru.']);
    guide.addRow(['capacity', 'Opsional', 'Kapasitas unit (mis. 20t, 50t, 26m).']);
    guide.addRow(['serial_no', 'Opsional', 'Nomor seri mesin/rangka. Jika kosong otomatis di-generate.']);
    guide.addRow(['location*', 'WAJIB', 'Lokasi yard atau site proyek saat ini.']);
    guide.addRow(['status', 'Opsional', 'AVAILABLE | ON_RENTAL | UNDER_REPAIR (default: AVAILABLE).']);
    guide.addRow(['hour_meter', 'Opsional', 'Angka Hour Meter saat ini (default: 0).']);
    guide.addRow(['acquisition_cost*', 'WAJIB', 'Nilai perolehan aset (angka >= 1000, tanpa teks).']);
    guide.addRow(['repair_budget', 'Opsional', 'Anggaran perbaikan tahunan (default: 12% dari acquisition_cost).']);
    guide.addRow(['sia_number', 'Opsional', 'Nomor sertifikat SIA/SILO Disnaker.']);
    guide.addRow(['sia_issuer', 'Opsional', 'Penerbit SIA (default: Disnaker DKI Jakarta).']);
    guide.addRow(['sia_expiry', 'Opsional', 'Format YYYY-MM-DD (mis. 2028-12-31).']);
    guide.addRow([]);
    guide.addRow([
      'Kategori Terdaftar Saat Ini',
      '',
      categories.map((c) => c.name).join(', ') || '(Belum ada kategori)',
    ]);
    styleTemplateHeader(guide, [24, 12, 68]);

    const arr = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(arr),
      filename: 'Template_Import_Equipment.xlsx',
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

    const [existingEquipments, existingCategories] = await Promise.all([
      this.prisma.mstEquipment.findMany({
        select: { id: true, code: true, deletedAt: true },
      }),
      this.prisma.mstEquipmentCategory.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true },
      }),
    ]);

    const eqByCode = new Map(
      existingEquipments.map((e) => [e.code.toUpperCase(), e]),
    );
    const catByLowerName = new Map(
      existingCategories.map((c) => [c.name.trim().toLowerCase(), c]),
    );

    const issues: MasterImportRowIssueDto[] = [];
    const seenCodesInFile = new Set<string>();
    const missingCategoryNames = new Map<string, string>(); // lower -> original casing

    interface ValidatedEquipmentRow {
      rowNumber: number;
      code: string;
      model: string;
      categoryName: string;
      capacity: string;
      serialNo: string;
      location: string;
      status: PrismaEquipmentStatus;
      hourMeter: number;
      acquisitionCost: number;
      repairBudget: number;
      siaNumber: string;
      siaIssuer: string;
      siaExpiry: Date;
      existingId: string | null;
    }

    const validRows: ValidatedEquipmentRow[] = [];

    for (const row of parsedRows) {
      const code = pickFirstValue(row.values, [
        'code',
        'equipment_code',
        'eq_code',
        'kode',
      ]).toUpperCase();
      const model = pickFirstValue(row.values, ['model', 'unit_model', 'nama_alat']);
      const categoryName = pickFirstValue(row.values, [
        'category',
        'kategori',
        'eq_type',
      ]);
      const location = pickFirstValue(row.values, ['location', 'lokasi', 'yard']);
      const rawCost = pickFirstValue(row.values, [
        'acquisition_cost',
        'harga_perolehan',
        'cost',
      ]);
      const acquisitionCost = parseNumberCell(rawCost, 0);

      if (!code || !model || !categoryName || !location) {
        issues.push({
          rowNumber: row.rowNumber,
          code: code || '-',
          action: 'ERROR',
          message: 'Kolom wajib (code, model, category, location) tidak boleh kosong.',
        });
        continue;
      }

      if (code.length > 32) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'ERROR',
          message: 'Panjang code maksimal 32 karakter.',
        });
        continue;
      }

      if (acquisitionCost < 1000) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'ERROR',
          message: 'acquisition_cost wajib angka minimal 1000.',
        });
        continue;
      }

      if (seenCodesInFile.has(code)) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'SKIPPED',
          message: 'Kode duplikat di dalam file import yang sama (baris pertama yang dipakai).',
        });
        continue;
      }
      seenCodesInFile.add(code);

      const existing = eqByCode.get(code);
      if (existing && !updateExisting) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'SKIPPED',
          message: 'Code sudah terdaftar di Equipment Master (Skip Duplikat).',
        });
        continue;
      }

      const rawStatus = pickFirstValue(row.values, ['status']).toUpperCase();
      const status: PrismaEquipmentStatus = EQUIPMENT_STATUSES.includes(
        rawStatus as EquipmentStatus,
      )
        ? (rawStatus as PrismaEquipmentStatus)
        : PrismaEquipmentStatus.AVAILABLE;

      const hourMeter = Math.max(
        0,
        Math.round(parseNumberCell(pickFirstValue(row.values, ['hour_meter', 'hm']), 0)),
      );
      const rawRepairBudget = pickFirstValue(row.values, ['repair_budget']);
      const repairBudget = rawRepairBudget
        ? Math.max(0, parseNumberCell(rawRepairBudget, 0))
        : Math.round(acquisitionCost * 0.12);

      const rawSiaExpiry = pickFirstValue(row.values, ['sia_expiry', 'silo_expiry']);
      const parsedExpiry = parseDateCell(rawSiaExpiry);
      if (rawSiaExpiry && !parsedExpiry) {
        issues.push({
          rowNumber: row.rowNumber,
          code,
          action: 'ERROR',
          message: `Format sia_expiry "${rawSiaExpiry}" tidak valid (gunakan YYYY-MM-DD).`,
        });
        continue;
      }

      const catLower = categoryName.trim().toLowerCase();
      if (!catByLowerName.has(catLower) && !missingCategoryNames.has(catLower)) {
        missingCategoryNames.set(catLower, categoryName.trim().slice(0, 64));
      }

      const suffix = `${Date.now().toString().slice(-4)}${row.rowNumber}`;
      validRows.push({
        rowNumber: row.rowNumber,
        code,
        model: model.slice(0, 120),
        categoryName: categoryName.trim().slice(0, 64),
        capacity: pickFirstValue(row.values, ['capacity', 'kapasitas']).slice(0, 32),
        serialNo:
          pickFirstValue(row.values, ['serial_no', 'sn']).slice(0, 64) ||
          `SN-${suffix}`,
        location: location.slice(0, 160),
        status,
        hourMeter,
        acquisitionCost,
        repairBudget,
        siaNumber:
          pickFirstValue(row.values, ['sia_number', 'sia_no']).slice(0, 64) ||
          `SIA-DISNAKER-2026-${suffix.slice(-4)}`,
        siaIssuer:
          pickFirstValue(row.values, ['sia_issuer']).slice(0, 120) ||
          'Disnaker DKI Jakarta',
        siaExpiry: parsedExpiry ?? new Date('2028-12-31T00:00:00.000Z'),
        existingId: existing?.id ?? null,
      });
    }

    // 1. Auto-create missing categories in 1 bulk query
    const autoCreatedCategories: string[] = [];
    if (missingCategoryNames.size > 0) {
      const namesToCreate = Array.from(missingCategoryNames.values());
      await this.prisma.mstEquipmentCategory.createMany({
        data: namesToCreate.map((name) => ({
          name,
          photoUrl: DEFAULT_CATEGORY_PHOTO,
        })),
        skipDuplicates: true,
      });
      const reloadedCats = await this.prisma.mstEquipmentCategory.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true },
      });
      for (const c of reloadedCats) {
        const lower = c.name.trim().toLowerCase();
        if (!catByLowerName.has(lower)) {
          autoCreatedCategories.push(c.name);
        }
        catByLowerName.set(lower, c);
      }
    }

    const toCreate: Prisma.MstEquipmentCreateManyInput[] = [];
    const toUpdate: ValidatedEquipmentRow[] = [];

    for (const vr of validRows) {
      const cat = catByLowerName.get(vr.categoryName.toLowerCase());
      const resolvedCatId = cat?.id ?? null;
      const resolvedCatName = cat?.name ?? vr.categoryName;

      if (vr.existingId) {
        toUpdate.push({ ...vr, categoryName: resolvedCatName });
      } else {
        toCreate.push({
          code: vr.code,
          model: vr.model,
          capacity: vr.capacity,
          categoryId: resolvedCatId,
          category: resolvedCatName,
          serialNo: vr.serialNo,
          location: vr.location,
          status: vr.status,
          hourMeter: vr.hourMeter,
          acquisitionCost: vr.acquisitionCost,
          repairBudget: vr.repairBudget,
          siaNumber: vr.siaNumber,
          siaIssuer: vr.siaIssuer,
          siaExpiry: vr.siaExpiry,
          lockedBy:
            vr.status === PrismaEquipmentStatus.UNDER_REPAIR
              ? 'Workshop Maintenance Hold'
              : 'Unlocked (Ready for Allocation)',
        });
      }
    }

    // 2. Bulk insert all new equipment in 1 query (zero N+1!)
    let createdCount = 0;
    if (toCreate.length > 0) {
      const res = await this.prisma.mstEquipment.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      createdCount = res.count;
    }

    // 3. Batch update existing equipment when updateExisting=true
    let updatedCount = 0;
    if (toUpdate.length > 0) {
      const chunkSize = 10;
      for (let i = 0; i < toUpdate.length; i += chunkSize) {
        const chunk = toUpdate.slice(i, i + chunkSize);
        await Promise.all(
          chunk.map((item) => {
            const cat = catByLowerName.get(item.categoryName.toLowerCase());
            return this.prisma.mstEquipment.update({
              where: { id: item.existingId as string },
              data: {
                model: item.model,
                capacity: item.capacity,
                categoryId: cat?.id ?? null,
                category: cat?.name ?? item.categoryName,
                serialNo: item.serialNo,
                location: item.location,
                status: item.status,
                hourMeter: item.hourMeter,
                acquisitionCost: item.acquisitionCost,
                repairBudget: item.repairBudget,
                siaNumber: item.siaNumber,
                siaIssuer: item.siaIssuer,
                siaExpiry: item.siaExpiry,
                deletedAt: null,
              },
            });
          }),
        );
        updatedCount += chunk.length;
      }
    }

    const skippedCount = issues.filter((i) => i.action === 'SKIPPED').length;
    const errorCount = issues.filter((i) => i.action === 'ERROR').length;

    return {
      target: 'equipment',
      totalRows: parsedRows.length,
      createdCount,
      updatedCount,
      skippedCount,
      errorCount,
      autoCreatedCategories,
      issues,
    };
  }
}
