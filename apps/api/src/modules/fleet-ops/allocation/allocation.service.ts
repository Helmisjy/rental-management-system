import {
  isSiaCertificateCompliant,
  type AllocationStatus,
  type AllocationType,
  type AvailabilityState,
  type EquipmentAllocationDto,
  type EquipmentAvailabilityOptionDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AllocationStatus as PrismaAllocationStatus,
  AllocationType as PrismaAllocationType,
  DeliveryOrderStatus as PrismaDoStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CheckAvailabilityQueryDto,
  CreateAllocationDto,
  ReleaseAllocationDto,
} from './dto/allocation.dto';

const ALLOCATION_INCLUDE = {
  equipment: true,
};

type AllocationWithEquipment = Prisma.OpsEquipmentAllocationGetPayload<{
  include: typeof ALLOCATION_INCLUDE;
}>;

@Injectable()
export class AllocationService {
  private lastCleanupAtMs = 0;
  private static readonly CLEANUP_TTL_MS = 60_000;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Auto-expires overdue SOFT_BOOKINGs and auto-releases any SOFT_BOOKING
   * superseded by an active HARD_BOOKING, MAINTENANCE_BLOCK, or DELIVERED DO.
   * Throttled on read endpoints (60s TTL) to avoid 5 extra DB round-trips per GET.
   */
  private async expireOverdueSoftBookings(force = false): Promise<void> {
    const nowMs = Date.now();
    if (!force && nowMs - this.lastCleanupAtMs < AllocationService.CLEANUP_TTL_MS) {
      return;
    }
    this.lastCleanupAtMs = nowMs;
    await this.prisma.opsEquipmentAllocation.updateMany({
      where: {
        allocationType: PrismaAllocationType.SOFT_BOOKING,
        status: PrismaAllocationStatus.ACTIVE,
        expiresAt: { lt: new Date() },
      },
      data: {
        status: PrismaAllocationStatus.EXPIRED,
        releaseReason: 'Auto-expired (Hold period ended)',
      },
    });

    const [activeSofts, activeHards, deliveredDos] = await Promise.all([
      this.prisma.opsEquipmentAllocation.findMany({
        where: {
          allocationType: PrismaAllocationType.SOFT_BOOKING,
          status: PrismaAllocationStatus.ACTIVE,
        },
        select: {
          id: true,
          equipmentId: true,
          reservedFrom: true,
          reservedTo: true,
        },
      }),
      this.prisma.opsEquipmentAllocation.findMany({
        where: {
          allocationType: {
            in: [
              PrismaAllocationType.HARD_BOOKING,
              PrismaAllocationType.MAINTENANCE_BLOCK,
            ],
          },
          status: PrismaAllocationStatus.ACTIVE,
        },
        select: {
          equipmentId: true,
          referenceNo: true,
          reservedFrom: true,
          reservedTo: true,
        },
      }),
      this.prisma.opsDeliveryOrder.findMany({
        where: {
          deletedAt: null,
          status: PrismaDoStatus.DELIVERED,
        },
        select: {
          doNo: true,
          equipmentId: true,
          deliveryDate: true,
          startDate: true,
          endDate: true,
        },
      }),
    ]);

    if (activeSofts.length === 0) return;

    const supersededIds: string[] = [];
    for (const soft of activeSofts) {
      const blockedByHard = activeHards.some(
        (h) =>
          h.equipmentId === soft.equipmentId &&
          h.reservedFrom <= soft.reservedTo &&
          h.reservedTo >= soft.reservedFrom,
      );
      if (blockedByHard) {
        supersededIds.push(soft.id);
        continue;
      }

      const blockedByDo = deliveredDos.some((d) => {
        if (d.equipmentId !== soft.equipmentId) return false;
        const doStart = d.startDate ?? d.deliveryDate;
        const doEnd = d.endDate ?? doStart;
        if (!doStart || !doEnd) return true;
        return doStart <= soft.reservedTo && doEnd >= soft.reservedFrom;
      });
      if (blockedByDo) {
        supersededIds.push(soft.id);
      }
    }

    if (supersededIds.length > 0) {
      await this.prisma.opsEquipmentAllocation.updateMany({
        where: { id: { in: supersededIds } },
        data: {
          status: PrismaAllocationStatus.RELEASED,
          releaseReason:
            'Auto-released (Superseded by Hard Booking / Delivered unit)',
          releasedBy: 'Auto-Booking Engine',
        },
      });
    }
  }

  async findAll(
    equipmentId?: string,
    fromDate?: string,
    toDate?: string,
  ): Promise<EquipmentAllocationDto[]> {
    await this.expireOverdueSoftBookings(false);

    const parsedFrom =
      fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)
        ? new Date(`${fromDate}T00:00:00.000Z`)
        : undefined;
    const parsedTo =
      toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)
        ? new Date(`${toDate}T00:00:00.000Z`)
        : undefined;

    const records = await this.prisma.opsEquipmentAllocation.findMany({
      where: {
        ...(equipmentId ? { equipmentId } : {}),
        status: PrismaAllocationStatus.ACTIVE,
        // Windowed overlap filter when Booking Calendar passes ?from=...&to=...
        ...(parsedTo ? { reservedFrom: { lte: parsedTo } } : {}),
        ...(parsedFrom ? { reservedTo: { gte: parsedFrom } } : {}),
      },
      include: ALLOCATION_INCLUDE,
      orderBy: [{ reservedFrom: 'asc' }, { createdAt: 'desc' }],
    });
    return records.map((record) => this.mapToDto(record));
  }

  async checkAvailability(
    query: CheckAvailabilityQueryDto,
  ): Promise<EquipmentAvailabilityOptionDto[]> {
    await this.expireOverdueSoftBookings(false);

    const startDate = new Date(query.startDate);
    const endDate = new Date(query.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new BadRequestException('Tanggal mulai dan selesai tidak valid.');
    }
    if (endDate < startDate) {
      throw new BadRequestException(
        'Ending Date tidak boleh lebih awal dari Start Date.',
      );
    }

    const units = await this.prisma.mstEquipment.findMany({
      where: {
        deletedAt: null,
        ...(query.categoryId && query.categoryId !== 'ALL'
          ? { categoryId: query.categoryId }
          : {}),
        ...(query.capacity?.trim()
          ? { capacity: { equals: query.capacity.trim(), mode: 'insensitive' } }
          : {}),
      },
      include: {
        allocations: {
          where: {
            status: PrismaAllocationStatus.ACTIVE,
            // Date range overlap check: existing.from <= reqEnd AND existing.to >= reqStart
            reservedFrom: { lte: endDate },
            reservedTo: { gte: startDate },
          },
          include: ALLOCATION_INCLUDE,
          orderBy: { reservedFrom: 'asc' },
        },
        deliveryOrders: {
          where: {
            deletedAt: null,
            status: { in: ['DRAFT', 'DELIVERED'] },
          },
          include: {
            salesOrder: {
              include: {
                customer: { select: { name: true } },
                salesPic: { select: { fullName: true } },
              },
            },
          },
        },
      },
      orderBy: { code: 'asc' },
    });

    return units.map((unit) => {
      const siaExpiryIso = unit.siaExpiry.toISOString().slice(0, 10);
      const siloOk = isSiaCertificateCompliant(siaExpiryIso);
      const siaExpiresDuringBooking = unit.siaExpiry < endDate;

      const conflicts = unit.allocations.map((alloc) => this.mapToDto(alloc));

      // Cross-check active DRAFT/DELIVERED Delivery Orders so units assigned by Asset Control
      // are immediately recognized as reserved without creating duplicate HARD_BOOKING rows
      for (const d of unit.deliveryOrders) {
        const dStart = d.startDate ?? d.deliveryDate;
        const dEnd = d.endDate ?? dStart;
        const overlaps =
          d.status === 'DELIVERED' ||
          !dStart ||
          !dEnd ||
          (dStart <= endDate && dEnd >= startDate);
        if (!overlaps) continue;
        const alreadyCovered = conflicts.some(
          (c) =>
            c.allocationType === 'HARD_BOOKING' &&
            c.referenceNo === d.salesOrder.soNo,
        );
        if (alreadyCovered) continue;
        conflicts.push({
          id: `do-${d.id}`,
          equipmentId: unit.id,
          equipmentCode: unit.code,
          equipmentModel: unit.model,
          equipmentCategory: unit.category,
          equipmentCapacity: unit.capacity,
          quotationId: null,
          referenceNo: `${d.doNo} (${d.salesOrder.soNo})`,
          customerName: d.salesOrder.customer.name,
          projectName: d.salesOrder.projectName,
          siteLocation: d.siteLocation || d.salesOrder.siteLocation,
          marketingPic:
            d.salesOrder.salesPic?.fullName || d.salesOrder.createdBy,
          allocationType: 'HARD_BOOKING',
          status: 'ACTIVE',
          reservedFrom: (dStart ?? startDate).toISOString().slice(0, 10),
          reservedTo: (dEnd ?? endDate).toISOString().slice(0, 10),
          expiresAt: null,
          releaseReason: null,
          releasedBy: null,
          createdAt: d.createdAt.toISOString(),
        });
      }

      const hasHardBlock = conflicts.some(
        (c) =>
          c.allocationType === 'HARD_BOOKING' ||
          c.allocationType === 'MAINTENANCE_BLOCK',
      );
      const hasSoftHold = conflicts.some(
        (c) => c.allocationType === 'SOFT_BOOKING',
      );

      let availabilityState: AvailabilityState = 'AVAILABLE';
      if (hasHardBlock) {
        availabilityState = 'HARD_BOOKED';
      } else if (unit.status === 'UNDER_REPAIR') {
        availabilityState = 'UNDER_REPAIR';
      } else if (hasSoftHold) {
        availabilityState = 'SOFT_BOOKED';
      }

      return {
        equipmentId: unit.id,
        code: unit.code,
        model: unit.model,
        categoryId: unit.categoryId,
        category: unit.category,
        capacity: unit.capacity,
        location: unit.location,
        physicalStatus: unit.status,
        siaExpiry: siaExpiryIso,
        siloOk,
        siaExpiresDuringBooking,
        availabilityState,
        conflictingAllocations: conflicts,
      };
    });
  }

  async create(
    dto: CreateAllocationDto,
    actorName?: string,
  ): Promise<EquipmentAllocationDto> {
    await this.expireOverdueSoftBookings(true);

    const fromDate = new Date(dto.reservedFrom);
    const toDate = new Date(dto.reservedTo);
    if (toDate < fromDate) {
      throw new BadRequestException(
        'Tanggal akhir booking tidak boleh lebih awal dari tanggal mulai.',
      );
    }

    const equipment = await this.prisma.mstEquipment.findFirst({
      where: { id: dto.equipmentId, deletedAt: null },
    });
    if (!equipment) {
      throw new NotFoundException('Unit equipment tidak ditemukan.');
    }

    // Hard Booking & Maintenance Block cannot overlap with another active Hard Booking
    if (
      dto.allocationType === 'HARD_BOOKING' ||
      dto.allocationType === 'MAINTENANCE_BLOCK'
    ) {
      const hardConflict = await this.prisma.opsEquipmentAllocation.findFirst({
        where: {
          equipmentId: dto.equipmentId,
          status: PrismaAllocationStatus.ACTIVE,
          allocationType: {
            in: [
              PrismaAllocationType.HARD_BOOKING,
              PrismaAllocationType.MAINTENANCE_BLOCK,
            ],
          },
          reservedFrom: { lte: toDate },
          reservedTo: { gte: fromDate },
        },
      });
      if (hardConflict) {
        throw new ConflictException(
          `Unit ${equipment.code} sudah terkunci (${hardConflict.referenceNo}) pada rentang tanggal tersebut.`,
        );
      }
    }

    // Default auto-release for SOFT_BOOKING: max 7 days from now (or provided expiresAt if earlier)
    let computedExpiresAt: Date | null = null;
    if (dto.allocationType === 'SOFT_BOOKING') {
      const maxSevenDays = new Date();
      maxSevenDays.setDate(maxSevenDays.getDate() + 7);
      if (dto.expiresAt) {
        const requested = new Date(dto.expiresAt);
        computedExpiresAt =
          requested < maxSevenDays ? requested : maxSevenDays;
      } else {
        computedExpiresAt = maxSevenDays;
      }
    }

    let resolvedMarketingPic = dto.marketingPic?.trim() || actorName || '';
    if (!resolvedMarketingPic && dto.quotationId) {
      const q = await this.prisma.comQuotation.findFirst({
        where: { id: dto.quotationId },
        select: { createdBy: true, salesPic: { select: { fullName: true } } },
      });
      resolvedMarketingPic = q?.salesPic?.fullName || q?.createdBy || '';
    }

    const created = await this.prisma.opsEquipmentAllocation.create({
      data: {
        equipmentId: dto.equipmentId,
        quotationId: dto.quotationId || null,
        referenceNo: dto.referenceNo.trim(),
        customerName: dto.customerName.trim(),
        projectName: dto.projectName.trim(),
        siteLocation: dto.siteLocation?.trim() ?? '',
        marketingPic: resolvedMarketingPic || 'Marketing Team',
        allocationType: dto.allocationType as PrismaAllocationType,
        status: PrismaAllocationStatus.ACTIVE,
        reservedFrom: fromDate,
        reservedTo: toDate,
        expiresAt: computedExpiresAt,
      },
      include: ALLOCATION_INCLUDE,
    });

    if (
      dto.allocationType === 'HARD_BOOKING' ||
      dto.allocationType === 'MAINTENANCE_BLOCK'
    ) {
      await this.prisma.opsEquipmentAllocation.updateMany({
        where: {
          id: { not: created.id },
          equipmentId: dto.equipmentId,
          status: PrismaAllocationStatus.ACTIVE,
          allocationType: PrismaAllocationType.SOFT_BOOKING,
          reservedFrom: { lte: toDate },
          reservedTo: { gte: fromDate },
        },
        data: {
          status: PrismaAllocationStatus.RELEASED,
          releaseReason: `Superseded by ${dto.allocationType} ${dto.referenceNo.trim()}`,
          releasedBy: 'Auto-Booking Engine',
        },
      });
    }

    return this.mapToDto(created);
  }

  async release(
    id: string,
    dto: ReleaseAllocationDto,
  ): Promise<EquipmentAllocationDto> {
    const existing = await this.prisma.opsEquipmentAllocation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Data booking tidak ditemukan.');
    }

    const updated = await this.prisma.opsEquipmentAllocation.update({
      where: { id },
      data: {
        status: PrismaAllocationStatus.RELEASED,
        releaseReason:
          dto.reason?.trim() || 'Released by Asset / Fleet Operations',
        releasedBy: dto.releasedBy?.trim() || 'Fleet Ops Manager',
      },
      include: ALLOCATION_INCLUDE,
    });

    return this.mapToDto(updated);
  }

  private mapToDto(record: AllocationWithEquipment): EquipmentAllocationDto {
    return {
      id: record.id,
      equipmentId: record.equipmentId,
      equipmentCode: record.equipment.code,
      equipmentModel: record.equipment.model,
      equipmentCategory: record.equipment.category,
      equipmentCapacity: record.equipment.capacity,
      quotationId: record.quotationId,
      referenceNo: record.referenceNo,
      customerName: record.customerName,
      projectName: record.projectName,
      siteLocation: record.siteLocation,
      marketingPic: record.marketingPic,
      allocationType: record.allocationType as AllocationType,
      status: record.status as AllocationStatus,
      reservedFrom: record.reservedFrom.toISOString().slice(0, 10),
      reservedTo: record.reservedTo.toISOString().slice(0, 10),
      expiresAt: record.expiresAt
        ? record.expiresAt.toISOString().slice(0, 10)
        : null,
      releaseReason: record.releaseReason,
      releasedBy: record.releasedBy,
      createdAt: record.createdAt.toISOString(),
    };
  }
}
