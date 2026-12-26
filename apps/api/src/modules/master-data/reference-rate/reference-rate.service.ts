import type { BillingUom, ReferenceRateDto } from '@apexfleet/shared-types';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BillingUom as PrismaBillingUom, Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreateReferenceRateDto,
  UpdateReferenceRateDto,
} from './dto/reference-rate.dto';

@Injectable()
export class ReferenceRateService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<ReferenceRateDto[]> {
    const records = await this.prisma.mstReferenceRate.findMany({
      where: { deletedAt: null },
      include: { category: true },
      orderBy: [{ category: { name: 'asc' } }, { uom: 'asc' }],
    });

    return records.map((record) => this.mapToDto(record));
  }

  async create(dto: CreateReferenceRateDto): Promise<ReferenceRateDto> {
    await this.assertCategoryExists(dto.categoryId);

    const created = await this.prisma.mstReferenceRate.create({
      data: {
        categoryId: dto.categoryId,
        uom: dto.uom as PrismaBillingUom,
        standardHoursPerMonth: dto.standardHoursPerMonth ?? 200,
        baseRate: dto.baseRate,
        overtimeRate: dto.overtimeRate ?? 0,
        standbyRate: dto.standbyRate ?? 0,
        mobDemobFee: dto.mobDemobFee ?? 0,
        notes: dto.notes?.trim() ?? '',
      },
      include: { category: true },
    });

    return this.mapToDto(created);
  }

  async update(
    id: string,
    dto: UpdateReferenceRateDto,
  ): Promise<ReferenceRateDto> {
    await this.findActiveOrThrow(id);
    if (dto.categoryId) {
      await this.assertCategoryExists(dto.categoryId);
    }

    const updated = await this.prisma.mstReferenceRate.update({
      where: { id },
      data: {
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.uom !== undefined ? { uom: dto.uom as PrismaBillingUom } : {}),
        ...(dto.standardHoursPerMonth !== undefined
          ? { standardHoursPerMonth: dto.standardHoursPerMonth }
          : {}),
        ...(dto.baseRate !== undefined ? { baseRate: dto.baseRate } : {}),
        ...(dto.overtimeRate !== undefined
          ? { overtimeRate: dto.overtimeRate }
          : {}),
        ...(dto.standbyRate !== undefined
          ? { standbyRate: dto.standbyRate }
          : {}),
        ...(dto.mobDemobFee !== undefined
          ? { mobDemobFee: dto.mobDemobFee }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
      },
      include: { category: true },
    });

    return this.mapToDto(updated);
  }

  async softDelete(id: string): Promise<{ id: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    const now = new Date();
    await this.prisma.mstReferenceRate.update({
      where: { id },
      data: { deletedAt: now },
    });
    return { id: existing.id, deletedAt: now.toISOString() };
  }

  private async findActiveOrThrow(id: string) {
    const record = await this.prisma.mstReferenceRate.findFirst({
      where: { id, deletedAt: null },
    });
    if (!record) {
      throw new NotFoundException(
        `Reference Rate dengan ID "${id}" tidak ditemukan.`,
      );
    }
    return record;
  }

  private async assertCategoryExists(categoryId: string): Promise<void> {
    const category = await this.prisma.mstEquipmentCategory.findFirst({
      where: { id: categoryId, deletedAt: null },
      select: { id: true },
    });
    if (!category) {
      throw new BadRequestException('Kategori alat tidak ditemukan.');
    }
  }

  private mapToDto(record: {
    id: string;
    categoryId: string;
    uom: PrismaBillingUom;
    standardHoursPerMonth: number;
    baseRate: Prisma.Decimal;
    overtimeRate: Prisma.Decimal;
    standbyRate: Prisma.Decimal;
    mobDemobFee: Prisma.Decimal;
    notes: string;
    createdAt: Date;
    updatedAt: Date;
    category: { name: string; photoUrl: string };
  }): ReferenceRateDto {
    return {
      id: record.id,
      categoryId: record.categoryId,
      categoryName: record.category.name,
      categoryPhotoUrl: record.category.photoUrl,
      uom: record.uom as BillingUom,
      standardHoursPerMonth: record.standardHoursPerMonth,
      baseRate: Number(record.baseRate),
      overtimeRate: Number(record.overtimeRate),
      standbyRate: Number(record.standbyRate),
      mobDemobFee: Number(record.mobDemobFee),
      notes: record.notes,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
