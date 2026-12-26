import {
  buildPermissionKey,
  hasAnyViewPermission,
} from '@apexfleet/shared-types';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  REQUIRED_PERMISSION_KEY,
  type AuthenticatedUser,
  type RequiredPermissionMeta,
} from './auth.decorators';
import { AuthService } from './auth.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<{
      headers?: { authorization?: string };
      user?: AuthenticatedUser;
    }>();
    const authHeader = req.headers?.authorization ?? '';
    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException(
        'Sesi login diperlukan. Silakan masuk terlebih dahulu.',
      );
    }

    const user = await this.authService.resolveUserFromToken(token.trim());
    if (!user) {
      throw new UnauthorizedException(
        'Sesi login tidak valid atau telah berakhir. Silakan login kembali.',
      );
    }

    req.user = user;
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<RequiredPermissionMeta>(
      REQUIRED_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;

    const req = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
    }>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException('Autentikasi diperlukan.');
    }

    const allowed =
      required.action === 'VIEW'
        ? hasAnyViewPermission(user.permissions, required.module)
        : user.permissions.includes(
            buildPermissionKey(required.module, required.action),
          );
    if (!allowed) {
      throw new ForbiddenException(
        `Akses ditolak: Role "${user.roleName}" tidak memiliki izin ${required.action} pada modul ${required.module}.`,
      );
    }

    return true;
  }
}
