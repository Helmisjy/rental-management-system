import {
  isOwnLeadsRestricted,
  type PermissionKey,
  type RbacAction,
  type RbacModule,
} from '@apexfleet/shared-types';
import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';

export const IS_PUBLIC_KEY = 'rbac:is_public';
export const REQUIRED_PERMISSION_KEY = 'rbac:required_permission';

export interface RequiredPermissionMeta {
  module: RbacModule;
  action: RbacAction;
}

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  jobTitle: string;
  department: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  permissions: PermissionKey[];
}

export function isUserOwnScoped(
  user: AuthenticatedUser | undefined,
  module: RbacModule,
): boolean {
  if (!user || user.roleCode === 'SUPER_ADMIN') return false;
  return isOwnLeadsRestricted(user.permissions, module);
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequirePermission = (module: RbacModule, action: RbacAction) =>
  SetMetadata(REQUIRED_PERMISSION_KEY, {
    module,
    action,
  } satisfies RequiredPermissionMeta);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    const req = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    return req.user;
  },
);
