import {
  buildPermissionKey,
  type AuthMeDto,
  type AuthSessionDto,
  type PermissionKey,
  type RbacAction,
  type RbacModule,
  type RoleDto,
  type UserDto,
  type UserStatus,
  type VerifyInviteDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserStatus as PrismaUserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from './auth.decorators';
import {
  generateInviteToken,
  hashPassword,
  hashToken,
  signJwt,
  verifyJwt,
  verifyPassword,
} from './crypto.util';
import type {
  AcceptInviteDto,
  ChangePasswordDto,
  CreateRoleDto,
  CreateUserDto,
  InviteUserDto,
  LoginDto,
  ResetPasswordDto,
  UpdateRoleDto,
  UpdateUserDto,
} from './dto/auth.dto';
import { MailService } from './mail.service';
import { ensureDefaultRbacSeed } from './rbac-presets';

const USER_INCLUDE = {
  role: {
    include: {
      permissions: true,
    },
  },
} as const;

type UserWithRole = Prisma.SysUserGetPayload<{ include: typeof USER_INCLUDE }>;

const ROLE_INCLUDE = {
  permissions: {
    orderBy: [{ module: 'asc' as const }, { action: 'asc' as const }],
  },
  _count: {
    select: {
      users: { where: { deletedAt: null } },
    },
  },
};

type RoleWithMeta = Prisma.SysRoleGetPayload<{ include: typeof ROLE_INCLUDE }>;

const AUTH_CACHE_TTL_MS = 15_000;
const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly userCache = new Map<
    string,
    { user: AuthenticatedUser; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (
      process.env.NODE_ENV === 'production' &&
      !this.configService.get<string>('JWT_SECRET')?.trim()
    ) {
      this.logger.warn(
        'SECURITY WARNING: JWT_SECRET is not set in production environment! Set a strong 64+ char JWT_SECRET in apps/api/.env before exposing to public internet.',
      );
    }
    try {
      await ensureDefaultRbacSeed(this.prisma);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `RBAC default seed skipped on startup (will retry once DB is ready): ${msg}`,
      );
    }
  }

  private getJwtSecret(): string {
    return (
      this.configService.get<string>('JWT_SECRET')?.trim() ||
      'apexfleet-rms-dev-jwt-secret-change-in-production'
    );
  }

  invalidateAuthCache(userId?: string): void {
    if (userId) {
      this.userCache.delete(userId);
    } else {
      this.userCache.clear();
    }
  }

  /**
   * Resolves & caches AuthenticatedUser from a Bearer JWT token for JwtAuthGuard.
   */
  async resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
    const decoded = verifyJwt(token, this.getJwtSecret());
    if (!decoded) return null;

    const now = Date.now();
    const cached = this.userCache.get(decoded.sub);
    if (cached && cached.expiresAt > now) {
      return cached.user;
    }

    const record = await this.prisma.sysUser.findFirst({
      where: {
        id: decoded.sub,
        deletedAt: null,
        status: PrismaUserStatus.ACTIVE,
        role: { isActive: true },
      },
      include: USER_INCLUDE,
    });
    if (!record) {
      this.userCache.delete(decoded.sub);
      return null;
    }

    const authUser = this.toAuthenticatedUser(record);
    this.userCache.set(decoded.sub, {
      user: authUser,
      expiresAt: now + AUTH_CACHE_TTL_MS,
    });
    return authUser;
  }

  // ==================== AUTH ====================

  async login(dto: LoginDto): Promise<AuthSessionDto> {
    const email = dto.email.trim().toLowerCase();
    const record = await this.prisma.sysUser.findFirst({
      where: { email, deletedAt: null },
      include: USER_INCLUDE,
    });

    if (!record) {
      throw new UnauthorizedException('Email atau password salah.');
    }

    if (record.status === PrismaUserStatus.INVITED) {
      throw new UnauthorizedException(
        'Akun Anda belum diaktivasi. Silakan klik tautan undangan di email Anda untuk membuat password terlebih dahulu.',
      );
    }

    if (record.status !== PrismaUserStatus.ACTIVE) {
      throw new UnauthorizedException(
        'Akun Anda sedang nonaktif. Hubungi Super Admin untuk mengaktifkan kembali.',
      );
    }

    if (!record.role.isActive) {
      throw new UnauthorizedException(
        `Role "${record.role.name}" sedang nonaktif. Hubungi Super Admin.`,
      );
    }

    if (!verifyPassword(dto.password, record.passwordHash)) {
      throw new UnauthorizedException('Email atau password salah.');
    }

    const updated = await this.prisma.sysUser.update({
      where: { id: record.id },
      data: { lastLoginAt: new Date() },
      include: USER_INCLUDE,
    });

    const authUser = this.toAuthenticatedUser(updated);
    this.userCache.set(updated.id, {
      user: authUser,
      expiresAt: Date.now() + AUTH_CACHE_TTL_MS,
    });

    const accessToken = signJwt(
      {
        sub: updated.id,
        email: updated.email,
        roleCode: updated.role.code,
      },
      this.getJwtSecret(),
    );

    return {
      accessToken,
      user: this.mapUserToDto(updated),
      permissions: authUser.permissions,
    };
  }

  async getMe(userId: string): Promise<AuthMeDto> {
    const record = await this.prisma.sysUser.findFirst({
      where: {
        id: userId,
        deletedAt: null,
        status: PrismaUserStatus.ACTIVE,
      },
      include: USER_INCLUDE,
    });
    if (!record) {
      throw new UnauthorizedException('Sesi tidak valid atau akun nonaktif.');
    }
    const authUser = this.toAuthenticatedUser(record);
    return {
      user: this.mapUserToDto(record),
      permissions: authUser.permissions,
    };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ success: boolean }> {
    const record = await this.prisma.sysUser.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!record) {
      throw new NotFoundException('User tidak ditemukan.');
    }
    if (!verifyPassword(dto.currentPassword, record.passwordHash)) {
      throw new BadRequestException('Password saat ini tidak sesuai.');
    }
    await this.prisma.sysUser.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(dto.newPassword) },
    });
    return { success: true };
  }

  // ==================== INVITE ACCEPTANCE (PUBLIC) ====================

  async verifyInviteToken(rawToken: string): Promise<VerifyInviteDto> {
    const clean = (rawToken ?? '').trim();
    if (!clean) {
      throw new BadRequestException('Token undangan tidak ditemukan.');
    }
    const tokenHash = hashToken(clean);
    const user = await this.prisma.sysUser.findFirst({
      where: {
        inviteTokenHash: tokenHash,
        status: PrismaUserStatus.INVITED,
        deletedAt: null,
      },
      include: { role: true },
    });

    if (!user) {
      throw new BadRequestException(
        'Tautan undangan tidak valid atau akun sudah diaktivasi sebelumnya.',
      );
    }

    if (!user.inviteExpiresAt || user.inviteExpiresAt < new Date()) {
      throw new BadRequestException(
        'Tautan undangan sudah kedaluwarsa (lebih dari 72 jam). Minta Admin untuk mengirim ulang undangan.',
      );
    }

    return {
      valid: true,
      fullName: user.fullName,
      email: user.email,
      roleName: user.role.name,
      jobTitle: user.jobTitle,
      expiresAt: user.inviteExpiresAt.toISOString(),
    };
  }

  async acceptInvite(dto: AcceptInviteDto): Promise<AuthSessionDto> {
    const clean = dto.token.trim();
    const tokenHash = hashToken(clean);
    const user = await this.prisma.sysUser.findFirst({
      where: {
        inviteTokenHash: tokenHash,
        status: PrismaUserStatus.INVITED,
        deletedAt: null,
      },
      include: USER_INCLUDE,
    });

    if (!user) {
      throw new BadRequestException(
        'Tautan undangan tidak valid atau sudah digunakan.',
      );
    }

    if (!user.inviteExpiresAt || user.inviteExpiresAt < new Date()) {
      throw new BadRequestException(
        'Tautan undangan sudah kedaluwarsa. Minta Admin mengirim ulang undangan.',
      );
    }

    const updated = await this.prisma.sysUser.update({
      where: { id: user.id },
      data: {
        fullName: dto.fullName?.trim() || user.fullName,
        passwordHash: hashPassword(dto.password),
        status: PrismaUserStatus.ACTIVE,
        inviteTokenHash: null,
        inviteExpiresAt: null,
        lastLoginAt: new Date(),
      },
      include: USER_INCLUDE,
    });

    const authUser = this.toAuthenticatedUser(updated);
    this.userCache.set(updated.id, {
      user: authUser,
      expiresAt: Date.now() + AUTH_CACHE_TTL_MS,
    });

    const accessToken = signJwt(
      {
        sub: updated.id,
        email: updated.email,
        roleCode: updated.role.code,
      },
      this.getJwtSecret(),
    );

    return {
      accessToken,
      user: this.mapUserToDto(updated),
      permissions: authUser.permissions,
    };
  }

  // ==================== USER MANAGEMENT ====================

  async findAllUsers(): Promise<UserDto[]> {
    const records = await this.prisma.sysUser.findMany({
      where: { deletedAt: null },
      include: USER_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
    });
    return records.map((r) => this.mapUserToDto(r));
  }

  async createUser(dto: CreateUserDto): Promise<UserDto> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.sysUser.findUnique({ where: { email } });
    if (existing && !existing.deletedAt) {
      throw new ConflictException(`Email "${email}" sudah terdaftar.`);
    }

    const role = await this.prisma.sysRole.findUnique({
      where: { id: dto.roleId },
    });
    if (!role || !role.isActive) {
      throw new BadRequestException('Role tidak ditemukan atau nonaktif.');
    }

    const created = existing
      ? await this.prisma.sysUser.update({
          where: { id: existing.id },
          data: {
            fullName: dto.fullName.trim(),
            passwordHash: hashPassword(dto.password),
            jobTitle: dto.jobTitle?.trim() ?? '',
            department: dto.department?.trim() ?? '',
            roleId: role.id,
            status: PrismaUserStatus.ACTIVE,
            inviteTokenHash: null,
            inviteExpiresAt: null,
            deletedAt: null,
          },
          include: USER_INCLUDE,
        })
      : await this.prisma.sysUser.create({
          data: {
            fullName: dto.fullName.trim(),
            email,
            passwordHash: hashPassword(dto.password),
            jobTitle: dto.jobTitle?.trim() ?? '',
            department: dto.department?.trim() ?? '',
            roleId: role.id,
            status: PrismaUserStatus.ACTIVE,
          },
          include: USER_INCLUDE,
        });

    this.invalidateAuthCache(created.id);
    return this.mapUserToDto(created);
  }

  async inviteUser(
    dto: InviteUserDto,
    actorName: string,
  ): Promise<{ user: UserDto; message: string }> {
    // 1. Validate SMTP config FIRST before mutating database (Strict SMTP mode)
    const smtpCfg = this.mailService.getSmtpConfigOrThrow();

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.sysUser.findUnique({ where: { email } });
    if (existing && !existing.deletedAt) {
      throw new ConflictException(`Email "${email}" sudah terdaftar di sistem.`);
    }

    const role = await this.prisma.sysRole.findUnique({
      where: { id: dto.roleId },
    });
    if (!role || !role.isActive) {
      throw new BadRequestException('Role tidak ditemukan atau nonaktif.');
    }

    const { rawToken, tokenHash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const inviteUrl = `${smtpCfg.appWebUrl}/accept-invite?token=${rawToken}`;

    // 2. Send email via SMTP BEFORE finalizing user creation (if SMTP fails, DB stays clean)
    await this.mailService.sendUserInviteEmail({
      toEmail: email,
      fullName: dto.fullName.trim(),
      roleName: role.name,
      invitedBy: actorName,
      inviteUrl,
      expiresAtIso: expiresAt.toISOString(),
    });

    const invited = existing
      ? await this.prisma.sysUser.update({
          where: { id: existing.id },
          data: {
            fullName: dto.fullName.trim(),
            passwordHash: null,
            jobTitle: dto.jobTitle?.trim() ?? '',
            department: dto.department?.trim() ?? '',
            roleId: role.id,
            status: PrismaUserStatus.INVITED,
            inviteTokenHash: tokenHash,
            inviteExpiresAt: expiresAt,
            invitedBy: actorName,
            deletedAt: null,
          },
          include: USER_INCLUDE,
        })
      : await this.prisma.sysUser.create({
          data: {
            fullName: dto.fullName.trim(),
            email,
            passwordHash: null,
            jobTitle: dto.jobTitle?.trim() ?? '',
            department: dto.department?.trim() ?? '',
            roleId: role.id,
            status: PrismaUserStatus.INVITED,
            inviteTokenHash: tokenHash,
            inviteExpiresAt: expiresAt,
            invitedBy: actorName,
          },
          include: USER_INCLUDE,
        });

    this.invalidateAuthCache(invited.id);
    return {
      user: this.mapUserToDto(invited),
      message: `Undangan email berhasil dikirim ke ${email}.`,
    };
  }

  async resendInvite(
    id: string,
    actorName: string,
  ): Promise<{ user: UserDto; message: string }> {
    const smtpCfg = this.mailService.getSmtpConfigOrThrow();

    const user = await this.prisma.sysUser.findFirst({
      where: { id, deletedAt: null },
      include: USER_INCLUDE,
    });
    if (!user) {
      throw new NotFoundException('User tidak ditemukan.');
    }
    if (user.status !== PrismaUserStatus.INVITED) {
      throw new BadRequestException(
        'Hanya user berstatus INVITED yang dapat dikirimi ulang undangan email.',
      );
    }

    const { rawToken, tokenHash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const inviteUrl = `${smtpCfg.appWebUrl}/accept-invite?token=${rawToken}`;

    await this.mailService.sendUserInviteEmail({
      toEmail: user.email,
      fullName: user.fullName,
      roleName: user.role.name,
      invitedBy: actorName,
      inviteUrl,
      expiresAtIso: expiresAt.toISOString(),
    });

    const updated = await this.prisma.sysUser.update({
      where: { id: user.id },
      data: {
        inviteTokenHash: tokenHash,
        inviteExpiresAt: expiresAt,
        invitedBy: actorName,
      },
      include: USER_INCLUDE,
    });

    return {
      user: this.mapUserToDto(updated),
      message: `Undangan email berhasil dikirim ulang ke ${user.email}.`,
    };
  }

  async updateUser(id: string, dto: UpdateUserDto): Promise<UserDto> {
    const existing = await this.prisma.sysUser.findFirst({
      where: { id, deletedAt: null },
      include: USER_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('User tidak ditemukan.');
    }

    let nextRoleCode = existing.role.code;
    if (dto.roleId && dto.roleId !== existing.roleId) {
      const nextRole = await this.prisma.sysRole.findUnique({
        where: { id: dto.roleId },
      });
      if (!nextRole || !nextRole.isActive) {
        throw new BadRequestException('Role target tidak valid atau nonaktif.');
      }
      nextRoleCode = nextRole.code;
    }

    const nextStatus = dto.status ?? (existing.status as UserStatus);

    // Anti-Lockout Guard: never allow removing/deactivating the last active SUPER_ADMIN
    const isCurrentlyActiveSuperAdmin =
      existing.role.code === 'SUPER_ADMIN' &&
      existing.status === PrismaUserStatus.ACTIVE;
    const willRemainActiveSuperAdmin =
      nextRoleCode === 'SUPER_ADMIN' && nextStatus === 'ACTIVE';

    if (isCurrentlyActiveSuperAdmin && !willRemainActiveSuperAdmin) {
      await this.assertNotLastActiveSuperAdmin(existing.id);
    }

    const updated = await this.prisma.sysUser.update({
      where: { id: existing.id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle.trim() } : {}),
        ...(dto.department !== undefined
          ? { department: dto.department.trim() }
          : {}),
        ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
        ...(dto.status !== undefined
          ? { status: dto.status as PrismaUserStatus }
          : {}),
      },
      include: USER_INCLUDE,
    });

    this.invalidateAuthCache(updated.id);
    return this.mapUserToDto(updated);
  }

  async resetUserPassword(
    id: string,
    dto: ResetPasswordDto,
  ): Promise<{ success: boolean }> {
    const existing = await this.prisma.sysUser.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('User tidak ditemukan.');
    }

    await this.prisma.sysUser.update({
      where: { id: existing.id },
      data: {
        passwordHash: hashPassword(dto.newPassword),
        status:
          existing.status === PrismaUserStatus.INVITED
            ? PrismaUserStatus.ACTIVE
            : existing.status,
        inviteTokenHash: null,
        inviteExpiresAt: null,
      },
    });
    this.invalidateAuthCache(existing.id);
    return { success: true };
  }

  async deleteUser(id: string): Promise<{ id: string; deletedAt: string }> {
    const existing = await this.prisma.sysUser.findFirst({
      where: { id, deletedAt: null },
      include: USER_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('User tidak ditemukan.');
    }

    if (
      existing.role.code === 'SUPER_ADMIN' &&
      existing.status === PrismaUserStatus.ACTIVE
    ) {
      await this.assertNotLastActiveSuperAdmin(existing.id);
    }

    const now = new Date();
    await this.prisma.sysUser.update({
      where: { id: existing.id },
      data: {
        status: PrismaUserStatus.INACTIVE,
        deletedAt: now,
        inviteTokenHash: null,
      },
    });
    this.invalidateAuthCache(existing.id);
    return { id: existing.id, deletedAt: now.toISOString() };
  }

  // ==================== ROLES & PERMISSION MATRIX ====================

  async findAllRoles(): Promise<RoleDto[]> {
    const records = await this.prisma.sysRole.findMany({
      include: ROLE_INCLUDE,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return records.map((r) => this.mapRoleToDto(r));
  }

  async createRole(dto: CreateRoleDto): Promise<RoleDto> {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.sysRole.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Kode role "${code}" sudah digunakan.`);
    }

    const created = await this.prisma.sysRole.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? '',
        isSystem: false,
        isActive: true,
        permissions: {
          createMany: {
            data: dto.permissions.map((p) => ({
              module: p.module,
              action: p.action,
            })),
            skipDuplicates: true,
          },
        },
      },
      include: ROLE_INCLUDE,
    });

    return this.mapRoleToDto(created);
  }

  async updateRole(id: string, dto: UpdateRoleDto): Promise<RoleDto> {
    const existing = await this.prisma.sysRole.findUnique({
      where: { id },
      include: ROLE_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Role tidak ditemukan.');
    }

    if (existing.code === 'SUPER_ADMIN') {
      if (dto.isActive === false) {
        throw new BadRequestException(
          'Role SUPER_ADMIN tidak boleh dinonaktifkan.',
        );
      }
      if (dto.permissions) {
        const hasUsersManage =
          dto.permissions.some(
            (p) => p.module === 'users' && p.action === 'VIEW',
          ) &&
          dto.permissions.some(
            (p) => p.module === 'roles' && p.action === 'EDIT',
          );
        if (!hasUsersManage) {
          throw new BadRequestException(
            'Role SUPER_ADMIN wajib mempertahankan akses Users & Roles agar sistem tidak terkunci (Anti-Lockout).',
          );
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.permissions) {
        await tx.sysRolePermission.deleteMany({ where: { roleId: id } });
        if (dto.permissions.length > 0) {
          await tx.sysRolePermission.createMany({
            data: dto.permissions.map((p) => ({
              roleId: id,
              module: p.module,
              action: p.action,
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.sysRole.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: ROLE_INCLUDE,
      });
    });

    // Clear auth cache so all logged-in users with this role immediately get updated permissions
    this.invalidateAuthCache();
    return this.mapRoleToDto(updated);
  }

  async deleteRole(id: string): Promise<{ id: string }> {
    const existing = await this.prisma.sysRole.findUnique({
      where: { id },
      include: ROLE_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Role tidak ditemukan.');
    }
    if (existing.isSystem) {
      throw new BadRequestException(
        `Role bawaan sistem "${existing.name}" tidak dapat dihapus.`,
      );
    }
    if (existing._count.users > 0) {
      throw new BadRequestException(
        `Role "${existing.name}" masih digunakan oleh ${existing._count.users} user. Pindahkan user ke role lain terlebih dahulu.`,
      );
    }

    await this.prisma.sysRole.delete({ where: { id } });
    return { id };
  }

  // ==================== HELPERS ====================

  private async assertNotLastActiveSuperAdmin(excludeUserId: string): Promise<void> {
    const otherActiveAdmins = await this.prisma.sysUser.count({
      where: {
        id: { not: excludeUserId },
        deletedAt: null,
        status: PrismaUserStatus.ACTIVE,
        role: { code: 'SUPER_ADMIN', isActive: true },
      },
    });
    if (otherActiveAdmins === 0) {
      throw new BadRequestException(
        'Tidak dapat menonaktifkan, menghapus, atau mengubah role Super Admin aktif terakhir (Anti-Lockout).',
      );
    }
  }

  private toAuthenticatedUser(record: UserWithRole): AuthenticatedUser {
    const permissions: PermissionKey[] = record.role.permissions.map((p) =>
      buildPermissionKey(p.module as RbacModule, p.action as RbacAction),
    );
    return {
      id: record.id,
      fullName: record.fullName,
      email: record.email,
      jobTitle: record.jobTitle,
      department: record.department,
      roleId: record.roleId,
      roleCode: record.role.code,
      roleName: record.role.name,
      permissions,
    };
  }

  private mapUserToDto(record: UserWithRole): UserDto {
    return {
      id: record.id,
      fullName: record.fullName,
      email: record.email,
      jobTitle: record.jobTitle,
      department: record.department,
      status: record.status as UserStatus,
      roleId: record.roleId,
      roleCode: record.role.code,
      roleName: record.role.name,
      invitedBy: record.invitedBy,
      inviteExpiresAt: record.inviteExpiresAt
        ? record.inviteExpiresAt.toISOString()
        : null,
      lastLoginAt: record.lastLoginAt ? record.lastLoginAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  private mapRoleToDto(record: RoleWithMeta): RoleDto {
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      description: record.description,
      isSystem: record.isSystem,
      isActive: record.isActive,
      userCount: record._count.users,
      permissions: record.permissions.map((p) => ({
        module: p.module as RbacModule,
        action: p.action as RbacAction,
      })),
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
