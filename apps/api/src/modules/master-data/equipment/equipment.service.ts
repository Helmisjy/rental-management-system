import {
  getDaysUntilSiaExpiry,
  hasAnyViewPermission,
  isSiaCertificateCompliant,
  type DashboardSummaryDto,
  type DashboardUnitRowDto,
  type EquipmentDocumentDto,
  type EquipmentDto,
  type EquipmentLifecycleEventDto,
  type OperationalNotificationDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AllocationStatus,
  DeliveryOrderStatus,
  EquipmentStatus,
  InvoiceStatus,
  Prisma,
  SalesOrderStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuthenticatedUser } from '../../auth/auth.decorators';
import type { CreateEquipmentDto } from './dto/create-equipment.dto';
import type { QueryEquipmentDto } from './dto/query-equipment.dto';
import type { UpdateEquipmentDto } from './dto/update-equipment.dto';
import { mapEquipmentToDto } from './equipment.mapper';

const EQUIPMENT_INCLUDE = {
  categoryRef: true,
  projects: { orderBy: { createdAt: 'desc' as const } },
  repairs: { orderBy: { repairDate: 'desc' as const } },
};

/**
 * Fallback IDR baseline (in Rupiah for totals, Juta Rp for chart series)
 * used ONLY for Repair Cost (module not yet built) or periods with zero invoices.
 */
const DASHBOARD_IDR_BASELINE = {
  Q4: {
    rev: 645_000_000,
    util: 78,
    repair: 72_500_000,
    profit: 572_500_000,
    labels: ['Oct', 'Nov', 'Dec'],
    revSeries: [195, 215, 235],
    repSeries: [22, 27.5, 23],
  },
  YTD: {
    rev: 2_180_000_000,
    util: 74,
    repair: 214_000_000,
    profit: 1_966_000_000,
    labels: ['Jan–Feb', 'Mar–Apr', 'May–Jun', 'Jul–Aug', 'Sep–Oct', 'Nov–Dec'],
    revSeries: [310, 345, 360, 375, 390, 400],
    repSeries: [31, 35, 36, 33, 39, 40],
  },
  ALL: {
    rev: 4_520_000_000,
    util: 76,
    repair: 438_000_000,
    profit: 4_082_000_000,
    labels: ['2024', '2025', '2026'],
    revSeries: [980, 1360, 2180],
    repSeries: [98, 126, 214],
  },
};

const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

interface UploadEquipmentDocMeta {
  title?: string;
  docNumber?: string;
  issuer?: string;
  expiryDate?: string;
}

interface StoredPeriodEntry {
  sequence?: number;
  equipmentType?: string;
  capacity?: string;
  equipmentCode?: string;
}

function formatDateOnly(date: Date | null | undefined): string | null {
  if (!date) return null;
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class EquipmentService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryEquipmentDto): Promise<EquipmentDto[]> {
    const where = this.buildFilterWhereClause(query);
    const [records, invoiceTotals, deliveredDos, activeAllocations] =
      await Promise.all([
        this.prisma.mstEquipment.findMany({
          where,
          include: EQUIPMENT_INCLUDE,
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.bilInvoiceLine.groupBy({
          by: ['equipmentId'],
          where: {
            equipmentId: { not: null },
            invoice: {
              deletedAt: null,
              status: { not: InvoiceStatus.VOID },
            },
          },
          _sum: { lineSubtotal: true },
        }),
        this.prisma.opsDeliveryOrder.findMany({
          where: {
            deletedAt: null,
            status: DeliveryOrderStatus.DELIVERED,
          },
          select: {
            equipmentId: true,
            doNo: true,
            salesOrder: {
              select: {
                soNo: true,
                customer: { select: { name: true } },
              },
            },
          },
          orderBy: { updatedAt: 'desc' },
        }),
        this.prisma.opsEquipmentAllocation.findMany({
          where: { status: AllocationStatus.ACTIVE },
          select: {
            equipmentId: true,
            allocationType: true,
            referenceNo: true,
            customerName: true,
          },
          orderBy: { reservedFrom: 'asc' },
        }),
      ]);

    const revenueMap = new Map<string, number>();
    for (const row of invoiceTotals) {
      if (row.equipmentId) {
        revenueMap.set(row.equipmentId, Number(row._sum.lineSubtotal ?? 0));
      }
    }

    const activeProjectMap = new Map<string, string>();
    for (const doItem of deliveredDos) {
      if (!activeProjectMap.has(doItem.equipmentId)) {
        const cust = doItem.salesOrder.customer?.name ?? 'Active Site';
        activeProjectMap.set(
          doItem.equipmentId,
          `${cust} · ${doItem.doNo}`,
        );
      }
    }
    for (const alloc of activeAllocations) {
      if (!activeProjectMap.has(alloc.equipmentId)) {
        activeProjectMap.set(
          alloc.equipmentId,
          `${alloc.customerName || 'Booked'} · ${alloc.referenceNo}`,
        );
      }
    }

    return records.map((record) => ({
      ...mapEquipmentToDto(record),
      actualInvoicedRevenueIdr: revenueMap.get(record.id) ?? 0,
      activeProjectSummary: activeProjectMap.get(record.id) ?? null,
    }));
  }

  async findOneById(id: string): Promise<EquipmentDto> {
    const [record, revAgg, activeDo, activeAlloc] = await Promise.all([
      this.findActiveRecordOrThrow(id),
      this.prisma.bilInvoiceLine.aggregate({
        where: {
          equipmentId: id,
          invoice: {
            deletedAt: null,
            status: { not: InvoiceStatus.VOID },
          },
        },
        _sum: { lineSubtotal: true },
      }),
      this.prisma.opsDeliveryOrder.findFirst({
        where: {
          equipmentId: id,
          deletedAt: null,
          status: DeliveryOrderStatus.DELIVERED,
        },
        select: {
          doNo: true,
          salesOrder: {
            select: { customer: { select: { name: true } } },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.opsEquipmentAllocation.findFirst({
        where: { equipmentId: id, status: AllocationStatus.ACTIVE },
        select: { customerName: true, referenceNo: true },
        orderBy: { reservedFrom: 'asc' },
      }),
    ]);

    const activeProjectSummary = activeDo
      ? `${activeDo.salesOrder.customer?.name ?? 'Active Site'} · ${activeDo.doNo}`
      : activeAlloc
        ? `${activeAlloc.customerName || 'Booked'} · ${activeAlloc.referenceNo}`
        : null;

    return {
      ...mapEquipmentToDto(record),
      actualInvoicedRevenueIdr: Number(revAgg._sum.lineSubtotal ?? 0),
      activeProjectSummary,
    };
  }

  async getLifecycle(id: string): Promise<EquipmentLifecycleEventDto[]> {
    const [unit, allocations, deliveryOrders] = await Promise.all([
      this.findActiveRecordOrThrow(id),
      this.prisma.opsEquipmentAllocation.findMany({
        where: { equipmentId: id },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.opsDeliveryOrder.findMany({
        where: { equipmentId: id, deletedAt: null },
        include: {
          salesOrder: {
            select: {
              soNo: true,
              projectName: true,
              customer: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const events: EquipmentLifecycleEventDto[] = [];

    // 1. Unit Registered (created_at)
    events.push({
      id: `created-${unit.id}`,
      eventType: 'UNIT_CREATED',
      badgeLabel: 'Unit Registered',
      occurredAt: unit.createdAt.toISOString(),
      title: `Registrasi Aset Baru — ${unit.model}`,
      transitionLabel: `Equipment Master · ${unit.code} (SN: ${unit.serialNo})`,
      description: `Unit ${unit.category}${unit.capacity ? ` (${unit.capacity})` : ''} terdaftar di sistem pada lokasi awal ${unit.location}.`,
      referenceNo: unit.code,
    });

    // 2. Bookings (Soft / Hard / Maintenance / Released)
    for (const alloc of allocations) {
      const fromIso = formatDateOnly(alloc.reservedFrom) ?? '-';
      const toIso = formatDateOnly(alloc.reservedTo) ?? '-';
      const eventType =
        alloc.allocationType === 'HARD_BOOKING'
          ? 'HARD_BOOKING'
          : alloc.allocationType === 'MAINTENANCE_BLOCK'
            ? 'MAINTENANCE_BLOCK'
            : 'SOFT_BOOKING';

      const badgeLabel =
        alloc.allocationType === 'HARD_BOOKING'
          ? 'Hard Booking (SO)'
          : alloc.allocationType === 'MAINTENANCE_BLOCK'
            ? 'Maintenance Block'
            : 'Soft Booking (QT)';

      events.push({
        id: `alloc-created-${alloc.id}`,
        eventType,
        badgeLabel,
        occurredAt: alloc.createdAt.toISOString(),
        title: `${badgeLabel} — ${alloc.referenceNo}`,
        transitionLabel: `${fromIso} s.d ${toIso} · ${alloc.customerName || 'Internal'}`,
        description: `${alloc.projectName || 'Booking unit'} · PIC Marketing: ${alloc.marketingPic} · Status: ${alloc.status}.`,
        referenceNo: alloc.referenceNo,
      });

      if (alloc.status === AllocationStatus.RELEASED) {
        events.push({
          id: `alloc-released-${alloc.id}`,
          eventType: 'ALLOCATION_RELEASED',
          badgeLabel: 'Booking Released',
          occurredAt: alloc.updatedAt.toISOString(),
          title: `Booking Dilepas — ${alloc.referenceNo}`,
          transitionLabel: `${alloc.customerName || 'Booking'} → Open / Available`,
          description:
            alloc.releaseReason ||
            `Alokasi dilepas oleh ${alloc.releasedBy || 'System'}.`,
          referenceNo: alloc.referenceNo,
        });
      }
    }

    // 3. Delivery Orders (Created, Delivered/Mobilized, Returned)
    for (const doItem of deliveryOrders) {
      const customerName = doItem.salesOrder.customer?.name ?? '-';
      const projectName = doItem.salesOrder.projectName ?? '';
      const soNo = doItem.salesOrder.soNo;

      events.push({
        id: `do-created-${doItem.id}`,
        eventType: 'DO_CREATED',
        badgeLabel: 'DO Created',
        occurredAt: doItem.createdAt.toISOString(),
        title: `Delivery Order Dibuat — ${doItem.doNo}`,
        transitionLabel: `SO: ${soNo} · ${doItem.sourceLocation} → ${doItem.siteLocation || '-'}`,
        description: `Draft DO untuk ${customerName}${projectName ? ` (${projectName})` : ''} dibuat oleh ${doItem.createdBy}.`,
        referenceNo: doItem.doNo,
      });

      if (
        doItem.status === DeliveryOrderStatus.DELIVERED ||
        doItem.status === DeliveryOrderStatus.RETURNED
      ) {
        const delivAt = doItem.deliveryDate
          ? new Date(
              `${doItem.deliveryDate.toISOString().slice(0, 10)}T08:00:00.000Z`,
            ).toISOString()
          : doItem.updatedAt.toISOString();

        events.push({
          id: `do-delivered-${doItem.id}`,
          eventType: 'DO_DELIVERED',
          badgeLabel: 'Mobilized / Delivered',
          occurredAt: delivAt,
          title: `Unit Dimobilisasi ke Site — ${doItem.doNo}`,
          transitionLabel: `${doItem.sourceLocation} → ${doItem.siteLocation || customerName}`,
          description: `Unit dikirim ke ${customerName}${doItem.bastOutNo ? ` · BAST Out: ${doItem.bastOutNo}` : ''}${doItem.hmStart ? ` · HM Awal: ${doItem.hmStart.toLocaleString('en-US')} hrs` : ''}.`,
          referenceNo: doItem.doNo,
        });
      }

      if (doItem.status === DeliveryOrderStatus.RETURNED) {
        const retAt = doItem.returnDate
          ? new Date(
              `${doItem.returnDate.toISOString().slice(0, 10)}T17:00:00.000Z`,
            ).toISOString()
          : doItem.updatedAt.toISOString();

        events.push({
          id: `do-returned-${doItem.id}`,
          eventType: 'DO_RETURNED',
          badgeLabel: 'Returned to Yard',
          occurredAt: retAt,
          title: `Unit Kembali ke Yard — ${doItem.doNo}`,
          transitionLabel: `${doItem.siteLocation || customerName} → ${doItem.sourceLocation}`,
          description: `Demobilisasi selesai${doItem.bastInNo ? ` · BAST In: ${doItem.bastInNo}` : ''}${doItem.hmEnd ? ` · HM Akhir: ${doItem.hmEnd.toLocaleString('en-US')} hrs` : ''}${doItem.returnCondition ? ` · Kondisi: ${doItem.returnCondition}` : ''}.`,
          referenceNo: doItem.doNo,
        });
      }
    }

    events.sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    );

    return events;
  }

  async listDocuments(equipmentId: string): Promise<EquipmentDocumentDto[]> {
    await this.findActiveRecordOrThrow(equipmentId);
    const docs = await this.prisma.mstEquipmentDocument.findMany({
      where: { equipmentId, deletedAt: null },
      select: {
        id: true,
        equipmentId: true,
        docType: true,
        title: true,
        docNumber: true,
        issuer: true,
        expiryDate: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        uploadedBy: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return docs.map((d) => ({
      id: d.id,
      equipmentId: d.equipmentId,
      docType: d.docType,
      title: d.title,
      docNumber: d.docNumber,
      issuer: d.issuer,
      expiryDate: formatDateOnly(d.expiryDate),
      fileName: d.fileName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      uploadedBy: d.uploadedBy,
      createdAt: d.createdAt.toISOString(),
    }));
  }

  async uploadSiaDocument(
    equipmentId: string,
    file: Express.Multer.File,
    meta: UploadEquipmentDocMeta,
    uploadedBy: string,
  ): Promise<{ document: EquipmentDocumentDto; equipment: EquipmentDto }> {
    const unit = await this.findActiveRecordOrThrow(equipmentId);

    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('File PDF SIA wajib diunggah.');
    }
    if (file.size > MAX_PDF_BYTES) {
      throw new BadRequestException('Ukuran file maksimal 5 MB.');
    }

    const lowerName = file.originalname.toLowerCase();
    const hasPdfMagic =
      file.buffer.length >= 5 &&
      file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (
      file.mimetype !== 'application/pdf' ||
      !lowerName.endsWith('.pdf') ||
      !hasPdfMagic
    ) {
      throw new BadRequestException(
        'Hanya file PDF (.pdf) yang diizinkan untuk dokumen SIA.',
      );
    }

    const nextSiaNumber = meta.docNumber?.trim() || unit.siaNumber;
    const nextSiaIssuer = meta.issuer?.trim() || unit.siaIssuer;
    let parsedExpiry: Date | null = null;
    if (meta.expiryDate?.trim()) {
      const dt = new Date(meta.expiryDate.trim());
      if (Number.isNaN(dt.getTime())) {
        throw new BadRequestException('Format tanggal SIA Expiry tidak valid.');
      }
      parsedExpiry = dt;
    }

    const effectiveExpiry = parsedExpiry ?? unit.siaExpiry;
    const title =
      meta.title?.trim() ||
      `Sertifikat SIA/SILO K3 — ${nextSiaNumber || unit.code}`;

    const shouldUpdateUnit =
      nextSiaNumber !== unit.siaNumber ||
      nextSiaIssuer !== unit.siaIssuer ||
      (parsedExpiry !== null &&
        formatDateOnly(parsedExpiry) !== formatDateOnly(unit.siaExpiry));

    const createdDoc = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.mstEquipmentDocument.create({
        data: {
          equipmentId,
          docType: 'SIA',
          title,
          docNumber: nextSiaNumber,
          issuer: nextSiaIssuer,
          expiryDate: effectiveExpiry,
          fileName: file.originalname.slice(0, 255),
          mimeType: 'application/pdf',
          fileSize: file.size,
          fileData: Buffer.from(file.buffer),
          uploadedBy: uploadedBy || 'System',
        },
        select: {
          id: true,
          equipmentId: true,
          docType: true,
          title: true,
          docNumber: true,
          issuer: true,
          expiryDate: true,
          fileName: true,
          mimeType: true,
          fileSize: true,
          uploadedBy: true,
          createdAt: true,
        },
      });

      if (shouldUpdateUnit) {
        await tx.mstEquipment.update({
          where: { id: equipmentId },
          data: {
            siaNumber: nextSiaNumber,
            siaIssuer: nextSiaIssuer,
            siaExpiry: effectiveExpiry,
            version: { increment: 1 },
          },
        });
      }

      return doc;
    });

    const refreshedUnit = await this.findOneById(equipmentId);

    return {
      document: {
        id: createdDoc.id,
        equipmentId: createdDoc.equipmentId,
        docType: createdDoc.docType,
        title: createdDoc.title,
        docNumber: createdDoc.docNumber,
        issuer: createdDoc.issuer,
        expiryDate: formatDateOnly(createdDoc.expiryDate),
        fileName: createdDoc.fileName,
        mimeType: createdDoc.mimeType,
        fileSize: createdDoc.fileSize,
        uploadedBy: createdDoc.uploadedBy,
        createdAt: createdDoc.createdAt.toISOString(),
      },
      equipment: refreshedUnit,
    };
  }

  async getDocumentFile(
    equipmentId: string,
    docId: string,
  ): Promise<{ fileName: string; mimeType: string; buffer: Buffer }> {
    const doc = await this.prisma.mstEquipmentDocument.findFirst({
      where: { id: docId, equipmentId, deletedAt: null },
      select: { fileName: true, mimeType: true, fileData: true },
    });

    if (!doc) {
      throw new NotFoundException('Dokumen SIA tidak ditemukan.');
    }

    return {
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      buffer: Buffer.from(doc.fileData),
    };
  }

  async deleteDocument(
    equipmentId: string,
    docId: string,
  ): Promise<{ id: string; deletedAt: string }> {
    const doc = await this.prisma.mstEquipmentDocument.findFirst({
      where: { id: docId, equipmentId, deletedAt: null },
      select: { id: true },
    });
    if (!doc) {
      throw new NotFoundException('Dokumen tidak ditemukan.');
    }
    const now = new Date();
    await this.prisma.mstEquipmentDocument.update({
      where: { id: docId },
      data: { deletedAt: now },
    });
    return { id: docId, deletedAt: now.toISOString() };
  }

  async create(dto: CreateEquipmentDto): Promise<EquipmentDto> {
    const normalizedCode = dto.code.trim().toUpperCase();
    await this.assertUniqueEquipmentCode(normalizedCode);

    const resolvedCategory = await this.resolveCategoryReference(
      dto.categoryId,
      dto.category,
    );

    const timestampSuffix = Date.now().toString().slice(-6);
    const defaultBudget = Math.round(dto.acquisitionCost * 0.12);
    const defaultSiaExpiry = dto.siaExpiry
      ? new Date(dto.siaExpiry)
      : new Date('2028-12-31');

    const created = await this.prisma.mstEquipment.create({
      data: {
        code: normalizedCode,
        model: dto.model.trim(),
        capacity: dto.capacity?.trim() ?? '',
        categoryId: resolvedCategory.id,
        category: resolvedCategory.name,
        serialNo: dto.serialNo?.trim() || `SN-${timestampSuffix}`,
        location: dto.location.trim(),
        status:
          (dto.status as EquipmentStatus | undefined) ??
          EquipmentStatus.AVAILABLE,
        hourMeter: dto.hourMeter ?? 0,
        acquisitionCost: dto.acquisitionCost,
        repairBudget: dto.repairBudget ?? defaultBudget,
        siaNumber:
          dto.siaNumber?.trim() ||
          `SIA-DISNAKER-2026-${timestampSuffix.slice(-4)}`,
        siaIssuer: dto.siaIssuer?.trim() || 'Disnaker DKI Jakarta',
        siaExpiry: defaultSiaExpiry,
        lockedBy: this.resolveDefaultLockLabel(
          (dto.status as EquipmentStatus | undefined) ??
            EquipmentStatus.AVAILABLE,
        ),
      },
      include: EQUIPMENT_INCLUDE,
    });

    return {
      ...mapEquipmentToDto(created),
      actualInvoicedRevenueIdr: 0,
      activeProjectSummary: null,
    };
  }

  async update(id: string, dto: UpdateEquipmentDto): Promise<EquipmentDto> {
    const existing = await this.findActiveRecordOrThrow(id);

    if (dto.version !== undefined && dto.version !== existing.version) {
      throw new ConflictException(
        'Data equipment telah diubah oleh pengguna lain. Silakan muat ulang dan coba lagi.',
      );
    }

    const normalizedCode = dto.code?.trim().toUpperCase();
    if (normalizedCode && normalizedCode !== existing.code) {
      await this.assertUniqueEquipmentCode(normalizedCode, id);
    }

    const nextStatus = dto.status as EquipmentStatus | undefined;
    const nextLockedBy =
      dto.lockedBy !== undefined
        ? dto.lockedBy.trim()
        : nextStatus && nextStatus !== existing.status
          ? this.resolveDefaultLockLabel(nextStatus)
          : undefined;

    const resolvedCategory =
      dto.categoryId !== undefined || dto.category !== undefined
        ? await this.resolveCategoryReference(dto.categoryId, dto.category)
        : null;

    await this.prisma.mstEquipment.update({
      where: { id },
      data: {
        ...(normalizedCode ? { code: normalizedCode } : {}),
        ...(dto.model !== undefined ? { model: dto.model.trim() } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity.trim() } : {}),
        ...(resolvedCategory
          ? {
              categoryId: resolvedCategory.id,
              category: resolvedCategory.name,
            }
          : {}),
        ...(dto.serialNo !== undefined ? { serialNo: dto.serialNo.trim() } : {}),
        ...(dto.location !== undefined ? { location: dto.location.trim() } : {}),
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(dto.hourMeter !== undefined ? { hourMeter: dto.hourMeter } : {}),
        ...(dto.acquisitionCost !== undefined
          ? { acquisitionCost: dto.acquisitionCost }
          : {}),
        ...(dto.repairBudget !== undefined
          ? { repairBudget: dto.repairBudget }
          : {}),
        ...(dto.siaNumber !== undefined
          ? { siaNumber: dto.siaNumber.trim() }
          : {}),
        ...(dto.siaIssuer !== undefined
          ? { siaIssuer: dto.siaIssuer.trim() }
          : {}),
        ...(dto.siaExpiry !== undefined
          ? { siaExpiry: new Date(dto.siaExpiry) }
          : {}),
        ...(nextLockedBy !== undefined ? { lockedBy: nextLockedBy } : {}),
        version: { increment: 1 },
      },
    });

    return this.findOneById(id);
  }

  async renewSiaCertificate(id: string): Promise<EquipmentDto> {
    const existing = await this.findActiveRecordOrThrow(id);
    const nextExpiry = new Date(existing.siaExpiry);
    nextExpiry.setFullYear(nextExpiry.getFullYear() + 1);

    await this.prisma.mstEquipment.update({
      where: { id },
      data: {
        siaExpiry: nextExpiry,
        version: { increment: 1 },
      },
    });

    return this.findOneById(id);
  }

  async softDelete(
    id: string,
  ): Promise<{ id: string; code: string; deletedAt: string }> {
    const existing = await this.findActiveRecordOrThrow(id);
    const now = new Date();

    await this.prisma.mstEquipment.update({
      where: { id },
      data: {
        deletedAt: now,
        code: `${existing.code}__DEL_${now.getTime().toString().slice(-6)}`,
        version: { increment: 1 },
      },
    });

    return {
      id: existing.id,
      code: existing.code,
      deletedAt: now.toISOString(),
    };
  }

  async getOperationalNotifications(
    user: AuthenticatedUser | undefined,
  ): Promise<OperationalNotificationDto[]> {
    if (!user) return [];

    const isSuperAdmin = user.roleCode === 'SUPER_ADMIN';
    const canViewDo =
      isSuperAdmin || hasAnyViewPermission(user.permissions, 'delivery_orders');
    const canViewEquipment =
      isSuperAdmin || hasAnyViewPermission(user.permissions, 'equipment');

    const alerts: OperationalNotificationDto[] = [];

    const [confirmedSos, activeDos, units] = await Promise.all([
      canViewDo
        ? this.prisma.comSalesOrder.findMany({
            where: {
              deletedAt: null,
              status: {
                in: [SalesOrderStatus.CONFIRMED, SalesOrderStatus.ACTIVE],
              },
            },
            select: {
              id: true,
              soNo: true,
              projectName: true,
              equipmentPeriods: true,
              customer: { select: { name: true } },
            },
            orderBy: { updatedAt: 'desc' },
          })
        : Promise.resolve([]),
      canViewDo
        ? this.prisma.opsDeliveryOrder.findMany({
            where: {
              deletedAt: null,
              status: { not: DeliveryOrderStatus.CANCELLED },
            },
            select: {
              id: true,
              doNo: true,
              salesOrderId: true,
              sequenceNo: true,
              status: true,
              siteLocation: true,
              equipment: { select: { code: true } },
              salesOrder: {
                select: { customer: { select: { name: true } } },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      canViewEquipment
        ? this.prisma.mstEquipment.findMany({
            where: { deletedAt: null },
            select: {
              id: true,
              code: true,
              model: true,
              siaExpiry: true,
            },
            orderBy: { siaExpiry: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    // 1. Confirmed SO awaiting manual DO creation (Two-Layer Dispatch Handoff)
    if (canViewDo) {
      const existingDoKeys = new Set(
        activeDos.map((d) => `${d.salesOrderId}:${d.sequenceNo}`),
      );

      for (const so of confirmedSos) {
        const periods = Array.isArray(so.equipmentPeriods)
          ? (so.equipmentPeriods as StoredPeriodEntry[])
          : [];
        let missingUnits = 0;
        for (let idx = 0; idx < periods.length; idx += 1) {
          const seq = periods[idx]?.sequence || idx + 1;
          if (!existingDoKeys.has(`${so.id}:${seq}`)) {
            missingUnits += 1;
          }
        }
        if (missingUnits > 0) {
          alerts.push({
            id: `so-awaiting-do-${so.id}`,
            type: 'SO_AWAITING_DO',
            title: `SO Menunggu DO — ${so.soNo} (${missingUnits} Unit)`,
            description: `${so.customer.name} · ${so.projectName}`,
            targetId: so.id,
            referenceNo: so.soNo,
            severity: 'info',
          });
        }
      }

      // 2. DO Draft waiting for physical Deliver (Pending Dispatch)
      for (const doItem of activeDos) {
        if (doItem.status === DeliveryOrderStatus.DRAFT) {
          alerts.push({
            id: `do-pending-${doItem.id}`,
            type: 'DO_PENDING_DISPATCH',
            title: `Perlu Dikirim — ${doItem.doNo} (${doItem.equipment.code})`,
            description: `${doItem.salesOrder.customer.name} · ${doItem.siteLocation || 'Pending Lokasi'}`,
            targetId: doItem.id,
            referenceNo: doItem.doNo,
            severity: 'warning',
          });
        }
      }
    }

    // 3. Real-date SIA/SILO expiring <= 30 days or expired
    if (canViewEquipment) {
      const today = new Date();
      for (const unit of units) {
        const siaExpiryIso = unit.siaExpiry.toISOString().slice(0, 10);
        const daysLeft = getDaysUntilSiaExpiry(siaExpiryIso, today);
        if (daysLeft <= 30) {
          const expired = daysLeft <= 0;
          alerts.push({
            id: `sia-${unit.id}`,
            type: 'SIA_EXPIRING',
            title: expired
              ? `SIA Expired — ${unit.code}`
              : `SIA Expiring (H-${daysLeft}) — ${unit.code}`,
            description: `${unit.model} · Exp: ${siaExpiryIso}`,
            targetId: unit.id,
            referenceNo: unit.code,
            severity: expired ? 'danger' : 'warning',
          });
        }
      }
    }

    return alerts;
  }

  async getDashboardSummary(): Promise<DashboardSummaryDto> {
    const today = new Date();
    const currentYear = today.getUTCFullYear();

    const [
      activeUnits,
      invoices,
      invoiceByUnit,
      deliveredDos,
      activeAllocations,
      activeContractsCount,
    ] = await Promise.all([
      this.prisma.mstEquipment.findMany({
        where: { deletedAt: null },
        include: { categoryRef: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.bilInvoice.findMany({
        where: {
          deletedAt: null,
          status: { not: InvoiceStatus.VOID },
        },
        select: {
          issueDate: true,
          dppAmount: true,
        },
      }),
      this.prisma.bilInvoiceLine.groupBy({
        by: ['equipmentId'],
        where: {
          equipmentId: { not: null },
          invoice: {
            deletedAt: null,
            status: { not: InvoiceStatus.VOID },
          },
        },
        _sum: { lineSubtotal: true },
      }),
      this.prisma.opsDeliveryOrder.findMany({
        where: {
          deletedAt: null,
          status: DeliveryOrderStatus.DELIVERED,
        },
        select: {
          equipmentId: true,
          doNo: true,
          salesOrder: {
            select: { customer: { select: { name: true } } },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.opsEquipmentAllocation.findMany({
        where: { status: AllocationStatus.ACTIVE },
        select: {
          equipmentId: true,
          referenceNo: true,
          customerName: true,
        },
        orderBy: { reservedFrom: 'asc' },
      }),
      this.prisma.comSalesOrder.count({
        where: {
          deletedAt: null,
          status: {
            in: [SalesOrderStatus.CONFIRMED, SalesOrderStatus.ACTIVE],
          },
        },
      }),
    ]);

    const totalFleet = activeUnits.length;
    const onRentalCount = activeUnits.filter(
      (unit) => unit.status === EquipmentStatus.ON_RENTAL,
    ).length;
    const availableCount = activeUnits.filter(
      (unit) => unit.status === EquipmentStatus.AVAILABLE,
    ).length;
    const underRepairCount = activeUnits.filter(
      (unit) => unit.status === EquipmentStatus.UNDER_REPAIR,
    ).length;
    const validSiaCount = activeUnits.filter((unit) =>
      isSiaCertificateCompliant(unit.siaExpiry.toISOString().slice(0, 10), today),
    ).length;

    const liveUtilization =
      totalFleet > 0 ? Math.round((onRentalCount / totalFleet) * 100) : 0;

    // Aggregate actual revenue per unit (IDR)
    const unitRevMap = new Map<string, number>();
    for (const row of invoiceByUnit) {
      if (row.equipmentId) {
        unitRevMap.set(row.equipmentId, Number(row._sum.lineSubtotal ?? 0));
      }
    }

    const activeContractMap = new Map<string, string>();
    for (const doItem of deliveredDos) {
      if (!activeContractMap.has(doItem.equipmentId)) {
        activeContractMap.set(
          doItem.equipmentId,
          `${doItem.salesOrder.customer.name} · ${doItem.doNo}`,
        );
      }
    }
    for (const alloc of activeAllocations) {
      if (!activeContractMap.has(alloc.equipmentId)) {
        activeContractMap.set(
          alloc.equipmentId,
          `${alloc.customerName || 'Booked'} · ${alloc.referenceNo}`,
        );
      }
    }

    const unitOperationalRows: DashboardUnitRowDto[] = activeUnits.map((u) => {
      const siaExpiryIso = u.siaExpiry.toISOString().slice(0, 10);
      const daysUntilSiaExpiry = getDaysUntilSiaExpiry(siaExpiryIso, today);
      return {
        id: u.id,
        code: u.code,
        model: u.model,
        category: u.categoryRef?.name ?? u.category,
        categoryPhotoUrl: u.categoryRef?.photoUrl ?? '',
        capacity: u.capacity,
        status: u.status as EquipmentStatus,
        location: u.location,
        siloOk: daysUntilSiaExpiry > 30,
        siaExpiry: siaExpiryIso,
        daysUntilSiaExpiry,
        activeContractLabel: activeContractMap.get(u.id) ?? null,
        actualInvoicedRevenueIdr: unitRevMap.get(u.id) ?? 0,
      };
    });

    // Aggregate actual IDR invoices for Hybrid Real + IDR periods
    const actualRevenueIdr = invoices.reduce(
      (sum, inv) => sum + Number(inv.dppAmount),
      0,
    );
    const hasRealRevenueData = actualRevenueIdr > 0;

    let q4ActualRev = 0;
    const q4Monthly = [0, 0, 0]; // Oct, Nov, Dec
    let ytdActualRev = 0;
    const ytdBimonthly = [0, 0, 0, 0, 0, 0];
    const yearlyBuckets = [0, 0, 0]; // [currentYear-2, currentYear-1, currentYear]

    for (const inv of invoices) {
      const amt = Number(inv.dppAmount);
      const y = inv.issueDate.getUTCFullYear();
      const m = inv.issueDate.getUTCMonth(); // 0..11

      if (y === currentYear) {
        ytdActualRev += amt;
        ytdBimonthly[Math.floor(m / 2)] += amt;
        if (m >= 9) {
          q4ActualRev += amt;
          q4Monthly[m - 9] += amt;
        }
      }
      const yearIdx = y - (currentYear - 2);
      if (yearIdx >= 0 && yearIdx <= 2) {
        yearlyBuckets[yearIdx] += amt;
      }
    }

    const toJuta = (val: number) => Math.round((val / 1_000_000) * 10) / 10;

    const q4Rev =
      q4ActualRev > 0 ? q4ActualRev : DASHBOARD_IDR_BASELINE.Q4.rev;
    const ytdRev =
      ytdActualRev > 0 ? ytdActualRev : DASHBOARD_IDR_BASELINE.YTD.rev;
    const allRev =
      actualRevenueIdr > 0 ? actualRevenueIdr : DASHBOARD_IDR_BASELINE.ALL.rev;

    return {
      totalFleet,
      onRentalCount,
      availableCount,
      underRepairCount,
      validSiaCount,
      expiringSiaCount: totalFleet - validSiaCount,
      actualRevenueIdr,
      activeContractsCount,
      hasRealRevenueData,
      unitOperationalRows,
      periods: {
        Q4: {
          rev: q4Rev,
          util: liveUtilization,
          repair: DASHBOARD_IDR_BASELINE.Q4.repair,
          profit: Math.max(0, q4Rev - DASHBOARD_IDR_BASELINE.Q4.repair),
          labels: DASHBOARD_IDR_BASELINE.Q4.labels,
          revSeries:
            q4ActualRev > 0
              ? q4Monthly.map(toJuta)
              : DASHBOARD_IDR_BASELINE.Q4.revSeries,
          repSeries: DASHBOARD_IDR_BASELINE.Q4.repSeries,
        },
        YTD: {
          rev: ytdRev,
          util: liveUtilization,
          repair: DASHBOARD_IDR_BASELINE.YTD.repair,
          profit: Math.max(0, ytdRev - DASHBOARD_IDR_BASELINE.YTD.repair),
          labels: DASHBOARD_IDR_BASELINE.YTD.labels,
          revSeries:
            ytdActualRev > 0
              ? ytdBimonthly.map(toJuta)
              : DASHBOARD_IDR_BASELINE.YTD.revSeries,
          repSeries: DASHBOARD_IDR_BASELINE.YTD.repSeries,
        },
        ALL: {
          rev: allRev,
          util: liveUtilization,
          repair: DASHBOARD_IDR_BASELINE.ALL.repair,
          profit: Math.max(0, allRev - DASHBOARD_IDR_BASELINE.ALL.repair),
          labels: [
            String(currentYear - 2),
            String(currentYear - 1),
            String(currentYear),
          ],
          revSeries:
            actualRevenueIdr > 0
              ? yearlyBuckets.map(toJuta)
              : DASHBOARD_IDR_BASELINE.ALL.revSeries,
          repSeries: DASHBOARD_IDR_BASELINE.ALL.repSeries,
        },
      },
    };
  }

  private buildFilterWhereClause(
    query: QueryEquipmentDto,
  ): Prisma.MstEquipmentWhereInput {
    const where: Prisma.MstEquipmentWhereInput = {
      deletedAt: null,
    };

    if (query.category && query.category !== 'ALL') {
      where.category = query.category;
    }

    if (
      query.status &&
      query.status !== 'ALL' &&
      Object.values(EquipmentStatus).includes(query.status as EquipmentStatus)
    ) {
      where.status = query.status as EquipmentStatus;
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' } },
        { model: { contains: search, mode: 'insensitive' } },
        { serialNo: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  private async findActiveRecordOrThrow(id: string) {
    const record = await this.prisma.mstEquipment.findFirst({
      where: { id, deletedAt: null },
      include: EQUIPMENT_INCLUDE,
    });

    if (!record) {
      throw new NotFoundException(`Equipment dengan ID "${id}" tidak ditemukan.`);
    }

    return record;
  }

  private async assertUniqueEquipmentCode(
    code: string,
    excludeId?: string,
  ): Promise<void> {
    const duplicate = await this.prisma.mstEquipment.findFirst({
      where: {
        code,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ConflictException(
        `Kode equipment "${code}" sudah terdaftar di Master Equipment.`,
      );
    }
  }

  private async resolveCategoryReference(
    categoryId?: string,
    categoryName?: string,
  ): Promise<{ id: string | null; name: string }> {
    if (categoryId) {
      const byId = await this.prisma.mstEquipmentCategory.findFirst({
        where: { id: categoryId, deletedAt: null },
      });
      if (!byId) {
        throw new BadRequestException('Kategori alat tidak ditemukan.');
      }
      return { id: byId.id, name: byId.name };
    }

    if (categoryName?.trim()) {
      const byName = await this.prisma.mstEquipmentCategory.findFirst({
        where: {
          deletedAt: null,
          name: { equals: categoryName.trim(), mode: 'insensitive' },
        },
      });
      if (byName) {
        return { id: byName.id, name: byName.name };
      }
      return { id: null, name: categoryName.trim() };
    }

    throw new BadRequestException('Kategori alat wajib dipilih.');
  }

  private resolveDefaultLockLabel(status: EquipmentStatus): string {
    if (status === EquipmentStatus.ON_RENTAL) {
      return 'Active Rental Allocation';
    }
    if (status === EquipmentStatus.UNDER_REPAIR) {
      return 'Workshop Maintenance Lock';
    }
    return 'Unlocked (Ready for Allocation)';
  }
}
