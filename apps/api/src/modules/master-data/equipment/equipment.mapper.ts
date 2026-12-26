import {
  isSiaCertificateCompliant,
  type EquipmentDto,
  type EquipmentStatus,
} from '@apexfleet/shared-types';
import type {
  EqpProjectHistory,
  EqpRepairHistory,
  MstEquipment,
  MstEquipmentCategory,
} from '@prisma/client';

export type EquipmentWithRelations = MstEquipment & {
  categoryRef: MstEquipmentCategory | null;
  projects: EqpProjectHistory[];
  repairs: EqpRepairHistory[];
};

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function mapEquipmentToDto(
  record: EquipmentWithRelations,
): EquipmentDto {
  const siaExpiryIso = formatDateOnly(record.siaExpiry);
  const categoryName = record.categoryRef?.name ?? record.category;

  return {
    id: record.id,
    code: record.code,
    model: record.model,
    capacity: record.capacity,
    categoryId: record.categoryId,
    category: categoryName,
    categoryPhotoUrl: record.categoryRef?.photoUrl ?? '',
    serialNo: record.serialNo,
    location: record.location,
    status: record.status as EquipmentStatus,
    hourMeter: record.hourMeter,
    acquisitionCost: Number(record.acquisitionCost),
    lifetimeRevenue: Number(record.lifetimeRevenue),
    repairSpend: Number(record.repairSpend),
    repairBudget: Number(record.repairBudget),
    siloOk: isSiaCertificateCompliant(siaExpiryIso),
    siaNumber: record.siaNumber,
    siaIssuer: record.siaIssuer,
    siaExpiry: siaExpiryIso,
    lockedBy: record.lockedBy,
    version: record.version,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    projects: record.projects.map((project) => ({
      id: project.id,
      contractCode: project.contractCode,
      customerName: project.customerName,
      siteName: project.siteName,
      periodLabel: project.periodLabel,
      contractValue: Number(project.contractValue),
      status: project.status,
    })),
    repairs: record.repairs.map((repair) => ({
      id: repair.id,
      workOrderCode: repair.workOrderCode,
      repairDate: formatDateOnly(repair.repairDate),
      issueDescription: repair.issueDescription,
      cost: Number(repair.cost),
      status: repair.status,
    })),
  };
}
