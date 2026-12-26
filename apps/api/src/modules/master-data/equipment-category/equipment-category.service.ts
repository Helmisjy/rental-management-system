import type { EquipmentCategoryDto } from '@apexfleet/shared-types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateEquipmentCategoryDto } from './dto/create-equipment-category.dto';
import type { UpdateEquipmentCategoryDto } from './dto/update-equipment-category.dto';

@Injectable()
export class EquipmentCategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<EquipmentCategoryDto[]> {
    const records = await this.prisma.mstEquipmentCategory.findMany({
      where: { deletedAt: null },
      include: {
        _count: {
          select: {
            equipments: { where: { deletedAt: null } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return records.map((record) => ({
      id: record.id,
      name: record.name,
      photoUrl: record.photoUrl,
      equipmentCount: record._count.equipments,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    }));
  }

  async create(
    dto: CreateEquipmentCategoryDto,
  ): Promise<EquipmentCategoryDto> {
    const normalizedName = dto.name.trim();
    await this.assertUniqueName(normalizedName);

    const created = await this.prisma.mstEquipmentCategory.create({
      data: {
        name: normalizedName,
        photoUrl: dto.photoUrl.trim(),
      },
    });

    return {
      id: created.id,
      name: created.name,
      photoUrl: created.photoUrl,
      equipmentCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async update(
    id: string,
    dto: UpdateEquipmentCategoryDto,
  ): Promise<EquipmentCategoryDto> {
    const existing = await this.findActiveOrThrow(id);
    const nextName = dto.name?.trim();

    if (nextName && nextName.toLowerCase() !== existing.name.toLowerCase()) {
      await this.assertUniqueName(nextName, id);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.mstEquipmentCategory.update({
        where: { id },
        data: {
          ...(nextName ? { name: nextName } : {}),
          ...(dto.photoUrl !== undefined
            ? { photoUrl: dto.photoUrl.trim() }
            : {}),
        },
        include: {
          _count: {
            select: {
              equipments: { where: { deletedAt: null } },
            },
          },
        },
      });

      // Keep denormalized category label in sync on linked equipment records
      if (nextName && nextName !== existing.name) {
        await tx.mstEquipment.updateMany({
          where: { categoryId: id, deletedAt: null },
          data: { category: nextName },
        });
      }

      return saved;
    });

    return {
      id: updated.id,
      name: updated.name,
      photoUrl: updated.photoUrl,
      equipmentCount: updated._count.equipments,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async softDelete(
    id: string,
  ): Promise<{ id: string; name: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    const activeUsageCount = await this.prisma.mstEquipment.count({
      where: {
        deletedAt: null,
        OR: [{ categoryId: id }, { category: existing.name }],
      },
    });

    if (activeUsageCount > 0) {
      throw new BadRequestException(
        `Kategori "${existing.name}" masih digunakan oleh ${activeUsageCount} unit equipment aktif. Pindahkan atau arsipkan unit tersebut terlebih dahulu.`,
      );
    }

    const now = new Date();
    await this.prisma.mstEquipmentCategory.update({
      where: { id },
      data: {
        deletedAt: now,
        name: `${existing.name}__DEL_${now.getTime().toString().slice(-6)}`,
      },
    });

    return {
      id: existing.id,
      name: existing.name,
      deletedAt: now.toISOString(),
    };
  }

  private async findActiveOrThrow(id: string) {
    const record = await this.prisma.mstEquipmentCategory.findFirst({
      where: { id, deletedAt: null },
    });

    if (!record) {
      throw new NotFoundException(`Kategori dengan ID "${id}" tidak ditemukan.`);
    }

    return record;
  }

  private async assertUniqueName(
    name: string,
    excludeId?: string,
  ): Promise<void> {
    const duplicate = await this.prisma.mstEquipmentCategory.findFirst({
      where: {
        deletedAt: null,
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ConflictException(`Kategori "${name}" sudah terdaftar.`);
    }
  }
}
