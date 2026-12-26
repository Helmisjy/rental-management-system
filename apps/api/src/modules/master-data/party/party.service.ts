import type { CreditTier, PartyDto, PartyType } from '@apexfleet/shared-types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreditTier as PrismaCreditTier,
  PartyType as PrismaPartyType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  CreatePartyDto,
  QueryPartyDto,
  UpdatePartyDto,
} from './dto/party.dto';

@Injectable()
export class PartyService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryPartyDto): Promise<PartyDto[]> {
    const where: Prisma.MstPartyWhereInput = { deletedAt: null };

    if (query.partyType && query.partyType !== 'ALL') {
      if (query.partyType === 'CUSTOMER') {
        where.partyType = {
          in: [PrismaPartyType.CUSTOMER, PrismaPartyType.BOTH],
        };
      } else if (query.partyType === 'VENDOR') {
        where.partyType = {
          in: [PrismaPartyType.VENDOR, PrismaPartyType.BOTH],
        };
      } else if (
        Object.values(PrismaPartyType).includes(
          query.partyType as PrismaPartyType,
        )
      ) {
        where.partyType = query.partyType as PrismaPartyType;
      }
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { npwp: { contains: search, mode: 'insensitive' } },
        { picName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.mstParty.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return records.map((record) => this.mapToDto(record));
  }

  async create(dto: CreatePartyDto): Promise<PartyDto> {
    const normalizedCode = dto.code.trim().toUpperCase();
    await this.assertUniqueCode(normalizedCode);

    const created = await this.prisma.mstParty.create({
      data: {
        code: normalizedCode,
        name: dto.name.trim(),
        partyType: dto.partyType as PrismaPartyType,
        npwp: dto.npwp?.trim() ?? '',
        picName: dto.picName?.trim() ?? '',
        email: dto.email?.trim() ?? '',
        phone: dto.phone?.trim() ?? '',
        address: dto.address?.trim() ?? '',
        paymentTermsDays: dto.paymentTermsDays ?? 30,
        creditLimit: dto.creditLimit ?? 0,
        creditTier:
          (dto.creditTier as PrismaCreditTier | undefined) ??
          PrismaCreditTier.TIER_B_GOOD,
        paymentScore: dto.paymentScore ?? 85,
        creditHold: dto.creditHold ?? false,
        vendorSpecializations: dto.vendorSpecializations ?? [],
      },
    });

    return this.mapToDto(created);
  }

  async update(id: string, dto: UpdatePartyDto): Promise<PartyDto> {
    const existing = await this.findActiveOrThrow(id);
    const normalizedCode = dto.code?.trim().toUpperCase();

    if (normalizedCode && normalizedCode !== existing.code) {
      await this.assertUniqueCode(normalizedCode, id);
    }

    const updated = await this.prisma.mstParty.update({
      where: { id },
      data: {
        ...(normalizedCode ? { code: normalizedCode } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.partyType !== undefined
          ? { partyType: dto.partyType as PrismaPartyType }
          : {}),
        ...(dto.npwp !== undefined ? { npwp: dto.npwp.trim() } : {}),
        ...(dto.picName !== undefined ? { picName: dto.picName.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.paymentTermsDays !== undefined
          ? { paymentTermsDays: dto.paymentTermsDays }
          : {}),
        ...(dto.creditLimit !== undefined
          ? { creditLimit: dto.creditLimit }
          : {}),
        ...(dto.creditTier !== undefined
          ? { creditTier: dto.creditTier as PrismaCreditTier }
          : {}),
        ...(dto.paymentScore !== undefined
          ? { paymentScore: dto.paymentScore }
          : {}),
        ...(dto.creditHold !== undefined ? { creditHold: dto.creditHold } : {}),
        ...(dto.vendorSpecializations !== undefined
          ? { vendorSpecializations: dto.vendorSpecializations }
          : {}),
      },
    });

    return this.mapToDto(updated);
  }

  async softDelete(
    id: string,
  ): Promise<{ id: string; code: string; deletedAt: string }> {
    const existing = await this.findActiveOrThrow(id);
    const quotationCount = await this.prisma.comQuotation.count({
      where: { customerId: id, deletedAt: null },
    });

    if (quotationCount > 0) {
      throw new BadRequestException(
        `Partner "${existing.name}" masih memiliki ${quotationCount} Quotation aktif dan tidak dapat dihapus.`,
      );
    }

    const now = new Date();
    await this.prisma.mstParty.update({
      where: { id },
      data: {
        deletedAt: now,
        code: `${existing.code}__DEL_${now.getTime().toString().slice(-6)}`,
      },
    });

    return {
      id: existing.id,
      code: existing.code,
      deletedAt: now.toISOString(),
    };
  }

  private async findActiveOrThrow(id: string) {
    const record = await this.prisma.mstParty.findFirst({
      where: { id, deletedAt: null },
    });
    if (!record) {
      throw new NotFoundException(`Partner dengan ID "${id}" tidak ditemukan.`);
    }
    return record;
  }

  private async assertUniqueCode(
    code: string,
    excludeId?: string,
  ): Promise<void> {
    const duplicate = await this.prisma.mstParty.findFirst({
      where: {
        code,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(`Kode partner "${code}" sudah terdaftar.`);
    }
  }

  private mapToDto(record: {
    id: string;
    code: string;
    name: string;
    partyType: PrismaPartyType;
    npwp: string;
    picName: string;
    email: string;
    phone: string;
    address: string;
    paymentTermsDays: number;
    creditLimit: Prisma.Decimal;
    creditTier: PrismaCreditTier;
    paymentScore: number;
    avgPaymentDelayDays: number;
    creditHold: boolean;
    vendorSpecializations: string[];
    createdAt: Date;
    updatedAt: Date;
  }): PartyDto {
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      partyType: record.partyType as PartyType,
      npwp: record.npwp,
      picName: record.picName,
      email: record.email,
      phone: record.phone,
      address: record.address,
      paymentTermsDays: record.paymentTermsDays,
      creditLimit: Number(record.creditLimit),
      creditTier: record.creditTier as CreditTier,
      paymentScore: record.paymentScore,
      avgPaymentDelayDays: record.avgPaymentDelayDays,
      creditHold: record.creditHold,
      vendorSpecializations: record.vendorSpecializations ?? [],
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
