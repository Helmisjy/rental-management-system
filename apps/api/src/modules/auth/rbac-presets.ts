import {
  RBAC_MODULE_CATALOG,
  type RbacAction,
  type RbacModule,
} from '@apexfleet/shared-types';
import { UserStatus, type PrismaClient } from '@prisma/client';
import { hashPassword } from './crypto.util';

export interface PresetRoleSeed {
  code: string;
  name: string;
  description: string;
  permissions: Array<{ module: RbacModule; action: RbacAction }>;
}

const ALL_PERMISSIONS: Array<{ module: RbacModule; action: RbacAction }> =
  RBAC_MODULE_CATALOG.flatMap((mod) =>
    mod.actions
      .filter((action) => action !== 'VIEW_OWN')
      .map((action) => ({ module: mod.key, action })),
  );

export const PRESET_ROLES: PresetRoleSeed[] = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description:
      'Akses penuh ke seluruh modul ERP, User Management, Access Control, dan Period Lock.',
    permissions: ALL_PERMISSIONS,
  },
  {
    code: 'MARKETING_SALES',
    name: 'Marketing & Sales',
    description:
      'Mengelola Customer, Reference Rates, Booking Calendar, Quotation, Sales Order, dan pantau Timesheet.',
    permissions: [
      { module: 'dashboard', action: 'VIEW' },
      { module: 'equipment', action: 'VIEW' },
      { module: 'categories', action: 'VIEW' },
      { module: 'parties', action: 'VIEW' },
      { module: 'parties', action: 'CREATE' },
      { module: 'parties', action: 'EDIT' },
      { module: 'rates', action: 'VIEW' },
      { module: 'uoms', action: 'VIEW' },
      { module: 'products', action: 'VIEW' },
      { module: 'bookings', action: 'VIEW' },
      { module: 'bookings', action: 'CREATE' },
      { module: 'bookings', action: 'EDIT' },
      { module: 'quotations', action: 'VIEW' },
      { module: 'quotations', action: 'CREATE' },
      { module: 'quotations', action: 'EDIT' },
      { module: 'quotations', action: 'DELETE' },
      { module: 'sales_orders', action: 'VIEW' },
      { module: 'sales_orders', action: 'CREATE' },
      { module: 'sales_orders', action: 'EDIT' },
      { module: 'delivery_orders', action: 'VIEW' },
      { module: 'timesheets', action: 'VIEW' },
    ],
  },
  {
    code: 'FLEET_OPS',
    name: 'Fleet Operations',
    description:
      'Mengelola Equipment Master, Maintenance, Booking Calendar, Delivery Order (Mob/Demob), dan Timesheet.',
    permissions: [
      { module: 'dashboard', action: 'VIEW' },
      { module: 'equipment', action: 'VIEW' },
      { module: 'equipment', action: 'CREATE' },
      { module: 'equipment', action: 'EDIT' },
      { module: 'categories', action: 'VIEW' },
      { module: 'categories', action: 'CREATE' },
      { module: 'categories', action: 'EDIT' },
      { module: 'parties', action: 'VIEW' },
      { module: 'bookings', action: 'VIEW' },
      { module: 'bookings', action: 'CREATE' },
      { module: 'bookings', action: 'EDIT' },
      { module: 'sales_orders', action: 'VIEW' },
      { module: 'delivery_orders', action: 'VIEW' },
      { module: 'delivery_orders', action: 'CREATE' },
      { module: 'delivery_orders', action: 'EDIT' },
      { module: 'delivery_orders', action: 'APPROVE' },
      { module: 'timesheets', action: 'VIEW' },
      { module: 'timesheets', action: 'CREATE' },
      { module: 'timesheets', action: 'EDIT' },
    ],
  },
  {
    code: 'FINANCE_BILLING',
    name: 'Finance & Billing',
    description:
      'Mengelola Approve Timesheet, Sales Invoices, Auto-Journal GL, Period Lock, dan Detail Revenue Report.',
    permissions: [
      { module: 'dashboard', action: 'VIEW' },
      { module: 'parties', action: 'VIEW' },
      { module: 'parties', action: 'CREATE' },
      { module: 'parties', action: 'EDIT' },
      { module: 'rates', action: 'VIEW' },
      { module: 'uoms', action: 'VIEW' },
      { module: 'products', action: 'VIEW' },
      { module: 'sales_orders', action: 'VIEW' },
      { module: 'delivery_orders', action: 'VIEW' },
      { module: 'timesheets', action: 'VIEW' },
      { module: 'timesheets', action: 'APPROVE' },
      { module: 'invoices', action: 'VIEW' },
      { module: 'invoices', action: 'CREATE' },
      { module: 'invoices', action: 'EDIT' },
      { module: 'invoices', action: 'DELETE' },
      { module: 'invoices', action: 'APPROVE' },
      { module: 'accounting', action: 'VIEW' },
      { module: 'accounting', action: 'APPROVE' },
      { module: 'detail_revenue', action: 'VIEW' },
    ],
  },
  {
    code: 'EXECUTIVE_VIEWER',
    name: 'Executive / Viewer',
    description:
      'Akses Read-Only seluruh operasional & laporan keuangan, dilengkapi hak Approve Quotation.',
    permissions: [
      { module: 'dashboard', action: 'VIEW' },
      { module: 'equipment', action: 'VIEW' },
      { module: 'categories', action: 'VIEW' },
      { module: 'parties', action: 'VIEW' },
      { module: 'rates', action: 'VIEW' },
      { module: 'bookings', action: 'VIEW' },
      { module: 'quotations', action: 'VIEW' },
      { module: 'quotations', action: 'APPROVE' },
      { module: 'sales_orders', action: 'VIEW' },
      { module: 'delivery_orders', action: 'VIEW' },
      { module: 'timesheets', action: 'VIEW' },
      { module: 'invoices', action: 'VIEW' },
      { module: 'accounting', action: 'VIEW' },
      { module: 'detail_revenue', action: 'VIEW' },
    ],
  },
];

export const DEFAULT_SUPER_ADMIN_EMAIL = 'admin@apexfleet.co.id';
export const DEFAULT_SUPER_ADMIN_PASSWORD =
  process.env.SEED_ADMIN_PASSWORD?.trim() || 'Admin123!';

/**
 * Ensures the 5 preset roles and at least 1 Super Admin account exist idempotently.
 */
export async function ensureDefaultRbacSeed(prisma: PrismaClient): Promise<void> {
  const [existingRoles, existingSuperAdmin] = await Promise.all([
    prisma.sysRole.findMany({
      where: { code: { in: PRESET_ROLES.map((p) => p.code) } },
      include: { _count: { select: { permissions: true } } },
    }),
    prisma.sysUser.findFirst({
      where: {
        deletedAt: null,
        status: UserStatus.ACTIVE,
        role: { code: 'SUPER_ADMIN' },
      },
      select: { id: true },
    }),
  ]);

  // Fast-path: all preset roles have permissions and an active Super Admin exists (1 round-trip!)
  const existingByCode = new Map(existingRoles.map((r) => [r.code, r]));
  const allRolesReady = PRESET_ROLES.every((p) => {
    const found = existingByCode.get(p.code);
    return found && found._count.permissions > 0;
  });
  if (allRolesReady && existingSuperAdmin) {
    return;
  }

  const roleMap = new Map<string, string>();
  for (const preset of PRESET_ROLES) {
    const existing = existingByCode.get(preset.code);
    if (!existing) {
      const created = await prisma.sysRole.create({
        data: {
          code: preset.code,
          name: preset.name,
          description: preset.description,
          isSystem: true,
          isActive: true,
          permissions: {
            createMany: {
              data: preset.permissions.map((p) => ({
                module: p.module,
                action: p.action,
              })),
              skipDuplicates: true,
            },
          },
        },
        select: { id: true },
      });
      roleMap.set(preset.code, created.id);
    } else {
      if (existing._count.permissions === 0) {
        await prisma.sysRolePermission.createMany({
          data: preset.permissions.map((p) => ({
            roleId: existing.id,
            module: p.module,
            action: p.action,
          })),
          skipDuplicates: true,
        });
      }
      roleMap.set(preset.code, existing.id);
    }
  }

  const superAdminRoleId = roleMap.get('SUPER_ADMIN');
  if (!superAdminRoleId || existingSuperAdmin) return;

  await prisma.sysUser.upsert({
    where: { email: DEFAULT_SUPER_ADMIN_EMAIL },
    update: {
      roleId: superAdminRoleId,
      status: UserStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      fullName: 'Alex Morgan',
      email: DEFAULT_SUPER_ADMIN_EMAIL,
      passwordHash: hashPassword(DEFAULT_SUPER_ADMIN_PASSWORD),
      jobTitle: 'VP Fleet & Operations',
      department: 'Executive Management',
      roleId: superAdminRoleId,
      status: UserStatus.ACTIVE,
    },
  });
}
