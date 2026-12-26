export const RBAC_MODULES = [
  'dashboard',
  'equipment',
  'categories',
  'parties',
  'rates',
  'uoms',
  'products',
  'bookings',
  'quotations',
  'sales_orders',
  'delivery_orders',
  'timesheets',
  'invoices',
  'accounting',
  'detail_revenue',
  'users',
  'roles',
] as const;

export type RbacModule = (typeof RBAC_MODULES)[number];

export const RBAC_ACTIONS = [
  'VIEW',
  'VIEW_OWN',
  'CREATE',
  'EDIT',
  'DELETE',
  'APPROVE',
] as const;

export type RbacAction = (typeof RBAC_ACTIONS)[number];

export const OWN_SCOPED_MODULES: readonly RbacModule[] = [
  'quotations',
  'sales_orders',
  'delivery_orders',
  'timesheets',
] as const;

export const USER_STATUSES = ['ACTIVE', 'INVITED', 'INACTIVE'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export type PermissionKey = `${RbacModule}:${RbacAction}`;

export interface RbacModuleMeta {
  key: RbacModule;
  label: string;
  group:
    | 'Overview'
    | 'Master Data'
    | 'Commercial'
    | 'Operations'
    | 'Finance & Accounting'
    | 'Administration';
  actions: RbacAction[];
}

export const RBAC_MODULE_CATALOG: RbacModuleMeta[] = [
  {
    key: 'dashboard',
    label: 'Executive Dashboard',
    group: 'Overview',
    actions: ['VIEW'],
  },
  {
    key: 'equipment',
    label: 'Equipment Master & Maintenance',
    group: 'Master Data',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'categories',
    label: 'Equipment Categories',
    group: 'Master Data',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'parties',
    label: 'Customers & Vendors',
    group: 'Master Data',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'rates',
    label: 'Reference Rates',
    group: 'Master Data',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'uoms',
    label: 'Unit of Measure (UoM)',
    group: 'Master Data',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'products',
    label: 'Products & CoA',
    group: 'Master Data',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'bookings',
    label: 'Booking Calendar',
    group: 'Operations',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'quotations',
    label: 'Quotations',
    group: 'Commercial',
    actions: ['VIEW', 'VIEW_OWN', 'CREATE', 'EDIT', 'DELETE', 'APPROVE'],
  },
  {
    key: 'sales_orders',
    label: 'Sales Orders',
    group: 'Commercial',
    actions: ['VIEW', 'VIEW_OWN', 'CREATE', 'EDIT', 'APPROVE'],
  },
  {
    key: 'delivery_orders',
    label: 'Delivery Orders (Mob/Demob)',
    group: 'Operations',
    actions: ['VIEW', 'VIEW_OWN', 'CREATE', 'EDIT', 'APPROVE'],
  },
  {
    key: 'timesheets',
    label: 'Timesheets',
    group: 'Operations',
    actions: ['VIEW', 'VIEW_OWN', 'CREATE', 'EDIT', 'DELETE', 'APPROVE'],
  },
  {
    key: 'invoices',
    label: 'Sales Invoices',
    group: 'Finance & Accounting',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE'],
  },
  {
    key: 'accounting',
    label: 'Accounting & Period Lock',
    group: 'Finance & Accounting',
    actions: ['VIEW', 'APPROVE'],
  },
  {
    key: 'detail_revenue',
    label: 'Detail Revenue Report',
    group: 'Finance & Accounting',
    actions: ['VIEW'],
  },
  {
    key: 'users',
    label: 'User Management & Invites',
    group: 'Administration',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
  {
    key: 'roles',
    label: 'Roles & Permission Matrix',
    group: 'Administration',
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
  },
];

export interface RolePermissionDto {
  module: RbacModule;
  action: RbacAction;
}

export interface RoleDto {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
  permissions: RolePermissionDto[];
  createdAt: string;
  updatedAt: string;
}

export interface UserDto {
  id: string;
  fullName: string;
  email: string;
  jobTitle: string;
  department: string;
  status: UserStatus;
  roleId: string;
  roleCode: string;
  roleName: string;
  invitedBy: string | null;
  inviteExpiresAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionDto {
  accessToken: string;
  user: UserDto;
  permissions: PermissionKey[];
}

export interface AuthMeDto {
  user: UserDto;
  permissions: PermissionKey[];
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface CreateUserPayload {
  fullName: string;
  email: string;
  password: string;
  roleId: string;
  jobTitle?: string;
  department?: string;
}

export interface InviteUserPayload {
  fullName: string;
  email: string;
  roleId: string;
  jobTitle?: string;
  department?: string;
}

export interface UpdateUserPayload {
  fullName?: string;
  jobTitle?: string;
  department?: string;
  roleId?: string;
  status?: UserStatus;
}

export interface ResetPasswordPayload {
  newPassword: string;
}

export interface VerifyInviteDto {
  valid: boolean;
  fullName: string;
  email: string;
  roleName: string;
  jobTitle: string;
  expiresAt: string;
}

export interface AcceptInvitePayload {
  token: string;
  password: string;
  fullName?: string;
}

export interface CreateRolePayload {
  code: string;
  name: string;
  description?: string;
  permissions: RolePermissionDto[];
}

export interface UpdateRolePayload {
  name?: string;
  description?: string;
  isActive?: boolean;
  permissions?: RolePermissionDto[];
}

export function buildPermissionKey(
  module: RbacModule,
  action: RbacAction,
): PermissionKey {
  return `${module}:${action}`;
}

export function hasPermissionKey(
  permissions: readonly PermissionKey[],
  module: RbacModule,
  action: RbacAction,
): boolean {
  return permissions.includes(buildPermissionKey(module, action));
}

export function hasAnyViewPermission(
  permissions: readonly PermissionKey[],
  module: RbacModule,
): boolean {
  return (
    permissions.includes(buildPermissionKey(module, 'VIEW')) ||
    permissions.includes(buildPermissionKey(module, 'VIEW_OWN'))
  );
}

export function isOwnLeadsRestricted(
  permissions: readonly PermissionKey[],
  module: RbacModule,
): boolean {
  return (
    permissions.includes(buildPermissionKey(module, 'VIEW_OWN')) &&
    !permissions.includes(buildPermissionKey(module, 'VIEW'))
  );
}
