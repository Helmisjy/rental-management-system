import type {
  ChargeRule,
  UomBillingBasis,
  UomDto,
} from '@apexfleet/shared-types';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChargeRule as PrismaChargeRule,
  type MstUom,
  UomBillingBasis as PrismaUomBillingBasis,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateUomDto, UpdateUomDto } from './dto/uom.dto';

@Injectable()
export class UomService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<UomDto[]> {
    const records = await this.prisma.mstUom.findMany({
      where: { deletedAt: null },
      orderBy: [{ hoursMultiplier: 'asc' }, { code: 'asc' }],
    });
    return records.map((r) => this.mapToDto(r));
  }

  async create(dto: CreateUomDto): Promise<UomDto> {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.mstUom.findFirst({
      where: { code: normalizedCode, deletedAt: null },
    });
    if (existing) {
      throw new ConflictException(
        `Kode UoM "${normalizedCode}" sudah terdaftar.`,
      );
    }

    const created = await this.prisma.mstUom.create({
      data: {
        code: normalizedCode,
        name: dto.name.trim(),
        billingBasis: dto.billingBasis as PrismaUomBillingBasis,
        hoursMultiplier: dto.hoursMultiplier,
        requiresTimesheet: dto.requiresTimesheet,
        defaultChargeRule: dto.defaultChargeRule as PrismaChargeRule,
        description: dto.description?.trim() ?? '',
        isActive: dto.isActive ?? true,
      },
    });
    return this.mapToDto(created);
  }

  async update(id: string, dto: UpdateUomDto): Promise<UomDto> {
    const existing = await this.findActiveOrThrow(id);
    const nextCode = dto.code?.trim().toUpperCase();

    if (nextCode && nextCode !== existing.code) {
      const duplicate = await this.prisma.mstUom.findFirst({
        where: { code: nextCode, deletedAt: null, id: { not: id } },
      });
      if (duplicate) {
        throw new ConflictException(`Kode UoM "${nextCode}" sudah digunakan.`);
      }
    }

    const updated = await this.prisma.mstUom.update({
      where: { id },
      data: {
        ...(nextCode ? { code: nextCode } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.billingBasis
          ? { billingBasis: dto.billingBasis as PrismaUomBillingBasis }
          : {}),
        ...(dto.hoursMultiplier !== undefined
          ? { hoursMultiplier: dto.hoursMultiplier }
          : {}),
        ...(dto.requiresTimesheet !== undefined
          ? { requiresTimesheet: dto.requiresTimesheet }
          : {}),
        ...(dto.defaultChargeRule
          ? { defaultChargeRule: dto.defaultChargeRule as PrismaChargeRule }
          : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    return this.mapToDto(updated);
  }

  async softDelete(
    id: string,
  ): Promise<{ id: string; code: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    const now = new Date();
    await this.prisma.mstUom.update({
      where: { id },
      data: {
        deletedAt: now,
        isActive: false,
        code: `${existing.code}__DEL_${now.getTime().toString().slice(-5)}`,
      },
    });
    return {
      id: existing.id,
      code: existing.code,
      deletedAt: now.toISOString(),
    };
  }

  private async findActiveOrThrow(id: string): Promise<MstUom> {
    const record = await this.prisma.mstUom.findFirst({
      where: { id, deletedAt: null },
    });
    if (!record) {
      throw new NotFoundException(`UoM dengan ID "${id}" tidak ditemukan.`);
    }
    return record;
  }

  private mapToDto(record: MstUom): UomDto {
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      billingBasis: record.billingBasis as UomBillingBasis,
      hoursMultiplier: record.hoursMultiplier,
      requiresTimesheet: record.requiresTimesheet,
      defaultChargeRule: record.defaultChargeRule as ChargeRule,
      description: record.description,
      isActive: record.isActive,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
