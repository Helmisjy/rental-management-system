import type {
  AccountType,
  AccountingPeriodDto,
  AccountingPeriodStatus,
  CoaDto,
  JournalEntryDto,
  NormalBalance,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountingPeriodStatus as PrismaPeriodStatus,
  JournalStatus as PrismaJournalStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const JOURNAL_INCLUDE = {
  period: true,
  lines: {
    include: {
      coa: true,
      equipment: true,
    },
    orderBy: { createdAt: 'asc' as const },
  },
};

type JournalWithRelations = Prisma.AccJournalEntryGetPayload<{
  include: typeof JOURNAL_INCLUDE;
}>;

export interface PostJournalLineInput {
  coaCode: string;
  equipmentId?: string | null;
  description: string;
  debit: number;
  credit: number;
}

export interface PostJournalInput {
  entryDate: Date;
  sourceModule: string;
  sourceId?: string | null;
  referenceNo: string;
  description: string;
  createdBy?: string;
  lines: PostJournalLineInput[];
}

@Injectable()
export class AccountingService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllCoa(): Promise<CoaDto[]> {
    const records = await this.prisma.accCoa.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
    return records.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      accountType: r.accountType as AccountType,
      normalBalance: r.normalBalance as NormalBalance,
      isSystem: r.isSystem,
      isActive: r.isActive,
    }));
  }

  async findAllPeriods(): Promise<AccountingPeriodDto[]> {
    const records = await this.prisma.accPeriod.findMany({
      orderBy: [{ year: 'asc' }, { month: 'asc' }],
    });
    return records.map((p) => ({
      id: p.id,
      year: p.year,
      month: p.month,
      label: p.label,
      status: p.status as AccountingPeriodStatus,
      closedBy: p.closedBy,
      closedAt: p.closedAt ? p.closedAt.toISOString() : null,
    }));
  }

  async togglePeriodStatus(
    id: string,
    actorName?: string,
  ): Promise<AccountingPeriodDto> {
    const existing = await this.prisma.accPeriod.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Accounting Period tidak ditemukan.');
    }
    const nextStatus =
      existing.status === PrismaPeriodStatus.OPEN
        ? PrismaPeriodStatus.CLOSED
        : PrismaPeriodStatus.OPEN;

    const updated = await this.prisma.accPeriod.update({
      where: { id },
      data: {
        status: nextStatus,
        closedBy:
          nextStatus === PrismaPeriodStatus.CLOSED
            ? actorName || 'Finance Controller'
            : null,
        closedAt: nextStatus === PrismaPeriodStatus.CLOSED ? new Date() : null,
      },
    });

    return {
      id: updated.id,
      year: updated.year,
      month: updated.month,
      label: updated.label,
      status: updated.status as AccountingPeriodStatus,
      closedBy: updated.closedBy,
      closedAt: updated.closedAt ? updated.closedAt.toISOString() : null,
    };
  }

  async findAllJournals(sourceId?: string): Promise<JournalEntryDto[]> {
    const records = await this.prisma.accJournalEntry.findMany({
      where: sourceId ? { sourceId } : undefined,
      include: JOURNAL_INCLUDE,
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
    return records.map((r) => this.mapJournalToDto(r));
  }

  /**
   * Resolves an OPEN Accounting Period for the target date.
   * If the target month is CLOSED (Period Lock!), shifts forward to the 1st day of the nearest OPEN month
   * so closed books are NEVER mutated (strict PSAK / audit integrity).
   */
  async resolveOpenPeriodForDate(
    tx: Prisma.TransactionClient,
    targetDate: Date,
  ): Promise<{ periodId: string; effectiveDate: Date; shiftedFromClosed: boolean }> {
    let year = targetDate.getUTCFullYear();
    let month = targetDate.getUTCMonth() + 1;
    let shiftedFromClosed = false;

    for (let step = 0; step < 24; step += 1) {
      let period = await tx.accPeriod.findUnique({
        where: { year_month: { year, month } },
      });
      if (!period) {
        period = await tx.accPeriod.create({
          data: {
            year,
            month,
            label: `${MONTH_SHORT[month - 1]} ${year}`,
            status: PrismaPeriodStatus.OPEN,
          },
        });
      }

      if (period.status === PrismaPeriodStatus.OPEN) {
        const effectiveDate = shiftedFromClosed
          ? new Date(Date.UTC(year, month - 1, 1))
          : targetDate;
        return { periodId: period.id, effectiveDate, shiftedFromClosed };
      }

      shiftedFromClosed = true;
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }

    throw new BadRequestException(
      'Tidak ada Accounting Period berstatus OPEN untuk memposting jurnal.',
    );
  }

  /**
   * Deterministic Double-Entry Auto-Journal Poster.
   * Enforces SUM(Debit) === SUM(Credit) strictly inside the caller's Prisma transaction.
   */
  async postJournalTx(
    tx: Prisma.TransactionClient,
    input: PostJournalInput,
  ): Promise<{ id: string; journalNo: string }> {
    const filteredLines = input.lines.filter(
      (l) => Math.round(l.debit) > 0 || Math.round(l.credit) > 0,
    );
    if (filteredLines.length < 2) {
      throw new BadRequestException(
        'Jurnal double-entry wajib memiliki minimal 2 baris.',
      );
    }

    const totalDebit = filteredLines.reduce(
      (sum, l) => sum + Math.round(l.debit),
      0,
    );
    const totalCredit = filteredLines.reduce(
      (sum, l) => sum + Math.round(l.credit),
      0,
    );
    if (totalDebit !== totalCredit || totalDebit <= 0) {
      throw new BadRequestException(
        `Jurnal tidak seimbang: Total Debit (${totalDebit}) !== Total Kredit (${totalCredit}).`,
      );
    }

    const { periodId, effectiveDate, shiftedFromClosed } =
      await this.resolveOpenPeriodForDate(tx, input.entryDate);

    const coaCodes = Array.from(new Set(filteredLines.map((l) => l.coaCode)));
    const coaRecords = await tx.accCoa.findMany({
      where: { code: { in: coaCodes } },
    });
    const coaMap = new Map(coaRecords.map((c) => [c.code, c.id]));

    for (const code of coaCodes) {
      if (!coaMap.has(code)) {
        throw new BadRequestException(
          `Kode akun CoA "${code}" belum terdaftar di acc_coa.`,
        );
      }
    }

    const count = await tx.accJournalEntry.count();
    let seq = count + 1;
    const yyyy = effectiveDate.getUTCFullYear();
    const mm = String(effectiveDate.getUTCMonth() + 1).padStart(2, '0');
    let journalNo = `JRN/${yyyy}/${mm}/${String(seq).padStart(4, '0')}`;
    while (
      await tx.accJournalEntry.findUnique({
        where: { journalNo },
        select: { id: true },
      })
    ) {
      seq += 1;
      journalNo = `JRN/${yyyy}/${mm}/${String(seq).padStart(4, '0')}`;
    }

    const finalDesc = shiftedFromClosed
      ? `[Prior-Period Cut-Off Shifted] ${input.description}`
      : input.description;

    const created = await tx.accJournalEntry.create({
      data: {
        journalNo,
        entryDate: effectiveDate,
        periodId,
        sourceModule: input.sourceModule,
        sourceId: input.sourceId ?? null,
        referenceNo: input.referenceNo,
        description: finalDesc,
        status: PrismaJournalStatus.POSTED,
        totalDebit,
        totalCredit,
        createdBy: input.createdBy ?? 'Auto-Journal Engine',
        lines: {
          create: filteredLines.map((l) => ({
            coaId: coaMap.get(l.coaCode)!,
            equipmentId: l.equipmentId ?? null,
            description: l.description,
            debit: Math.round(l.debit),
            credit: Math.round(l.credit),
          })),
        },
      },
      select: { id: true, journalNo: true },
    });

    return created;
  }

  private mapJournalToDto(record: JournalWithRelations): JournalEntryDto {
    return {
      id: record.id,
      journalNo: record.journalNo,
      entryDate: record.entryDate.toISOString().slice(0, 10),
      periodId: record.periodId,
      periodLabel: record.period.label,
      sourceModule: record.sourceModule,
      sourceId: record.sourceId,
      referenceNo: record.referenceNo,
      description: record.description,
      status: record.status as 'POSTED' | 'REVERSED',
      totalDebit: Number(record.totalDebit),
      totalCredit: Number(record.totalCredit),
      createdBy: record.createdBy,
      createdAt: record.createdAt.toISOString(),
      lines: record.lines.map((l) => ({
        id: l.id,
        coaId: l.coaId,
        coaCode: l.coa.code,
        coaName: l.coa.name,
        equipmentId: l.equipmentId,
        equipmentCode: l.equipment?.code ?? null,
        description: l.description,
        debit: Number(l.debit),
        credit: Number(l.credit),
      })),
    };
  }
}
