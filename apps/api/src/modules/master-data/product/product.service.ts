import type { ProductDto, ProductRole } from '@apexfleet/shared-types';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductRole as PrismaProductRole } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateProductDto, UpdateProductDto } from './dto/product.dto';

const PRODUCT_INCLUDE = {
  defaultUom: true,
};

type ProductWithUom = Prisma.MstProductGetPayload<{
  include: typeof PRODUCT_INCLUDE;
}>;

@Injectable()
export class ProductService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<ProductDto[]> {
    const records = await this.prisma.mstProduct.findMany({
      where: { deletedAt: null },
      include: PRODUCT_INCLUDE,
      orderBy: [{ productRole: 'asc' }, { code: 'asc' }],
    });
    return records.map((r) => this.mapToDto(r));
  }

  async create(dto: CreateProductDto): Promise<ProductDto> {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.mstProduct.findFirst({
      where: { code: normalizedCode, deletedAt: null },
    });
    if (existing) {
      throw new ConflictException(
        `Kode Product "${normalizedCode}" sudah terdaftar.`,
      );
    }

    const created = await this.prisma.mstProduct.create({
      data: {
        code: normalizedCode,
        name: dto.name.trim(),
        productRole: dto.productRole as PrismaProductRole,
        defaultUomId: dto.defaultUomId || null,
        incomeAccountCode: dto.incomeAccountCode.trim(),
        incomeAccountName: dto.incomeAccountName.trim(),
        isPpnApplicable: dto.isPpnApplicable ?? true,
        isPph23Object: dto.isPph23Object ?? true,
        description: dto.description?.trim() ?? '',
        isActive: dto.isActive ?? true,
      },
      include: PRODUCT_INCLUDE,
    });
    return this.mapToDto(created);
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductDto> {
    const existing = await this.findActiveOrThrow(id);
    const nextCode = dto.code?.trim().toUpperCase();
    if (nextCode && nextCode !== existing.code) {
      const duplicate = await this.prisma.mstProduct.findFirst({
        where: { code: nextCode, deletedAt: null, id: { not: id } },
      });
      if (duplicate) {
        throw new ConflictException(
          `Kode Product "${nextCode}" sudah digunakan.`,
        );
      }
    }

    const updated = await this.prisma.mstProduct.update({
      where: { id },
      data: {
        ...(nextCode ? { code: nextCode } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.productRole
          ? { productRole: dto.productRole as PrismaProductRole }
          : {}),
        ...(dto.defaultUomId !== undefined
          ? { defaultUomId: dto.defaultUomId || null }
          : {}),
        ...(dto.incomeAccountCode !== undefined
          ? { incomeAccountCode: dto.incomeAccountCode.trim() }
          : {}),
        ...(dto.incomeAccountName !== undefined
          ? { incomeAccountName: dto.incomeAccountName.trim() }
          : {}),
        ...(dto.isPpnApplicable !== undefined
          ? { isPpnApplicable: dto.isPpnApplicable }
          : {}),
        ...(dto.isPph23Object !== undefined
          ? { isPph23Object: dto.isPph23Object }
          : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: PRODUCT_INCLUDE,
    });
    return this.mapToDto(updated);
  }

  async softDelete(
    id: string,
  ): Promise<{ id: string; code: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    const now = new Date();
    await this.prisma.mstProduct.update({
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

  private async findActiveOrThrow(id: string): Promise<ProductWithUom> {
    const record = await this.prisma.mstProduct.findFirst({
      where: { id, deletedAt: null },
      include: PRODUCT_INCLUDE,
    });
    if (!record) {
      throw new NotFoundException(`Product dengan ID "${id}" tidak ditemukan.`);
    }
    return record;
  }

  private mapToDto(record: ProductWithUom): ProductDto {
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      productRole: record.productRole as ProductRole,
      defaultUomId: record.defaultUomId,
      defaultUomCode: record.defaultUom?.code ?? null,
      defaultUomName: record.defaultUom?.name ?? null,
      incomeAccountCode: record.incomeAccountCode,
      incomeAccountName: record.incomeAccountName,
      isPpnApplicable: record.isPpnApplicable,
      isPph23Object: record.isPph23Object,
      description: record.description,
      isActive: record.isActive,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
