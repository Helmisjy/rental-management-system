import {
  APPROVAL_MODULES,
  type ApprovalApproverType,
  type ApprovalConfigDto,
  type ApprovalModule,
  type ApprovalRequestDto,
  type ApprovalRequestStatus,
  type ApprovalStepStatus,
  type DocumentApprovalStateDto,
  type PendingApprovalAlertDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  ApprovalApproverType as PrismaApproverType,
  ApprovalModule as PrismaApprovalModule,
  ApprovalRequestStatus as PrismaReqStatus,
  ApprovalStepStatus as PrismaStepStatus,
  DeliveryOrderStatus as PrismaDoStatus,
  InvoiceStatus as PrismaInvStatus,
  Prisma,
  QuotationStatus as PrismaQtStatus,
  SalesOrderStatus as PrismaSoStatus,
  TimesheetStatus as PrismaTsStatus,
  UserStatus as PrismaUserStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.decorators';
import { InvoiceService } from '../billing/invoice/invoice.service';
import { QuotationService } from '../commercial/quotation/quotation.service';
import { SalesOrderService } from '../commercial/sales-order/sales-order.service';
import { TimesheetService } from '../fleet-ops/timesheet/timesheet.service';
import type {
  ApproveStepDto,
  RejectStepDto,
  SaveApprovalConfigDto,
  SubmitApprovalDto,
} from './dto/approval.dto';

const CONFIG_INCLUDE = {
  steps: {
    include: {
      role: { select: { id: true, code: true, name: true } },
      user: { select: { id: true, fullName: true, email: true } },
    },
    orderBy: { stepOrder: 'asc' as const },
  },
};

type ConfigWithSteps = Prisma.SysApprovalConfigGetPayload<{
  include: typeof CONFIG_INCLUDE;
}>;

const REQUEST_INCLUDE = {
  steps: {
    orderBy: { stepOrder: 'asc' as const },
  },
};

type RequestWithSteps = Prisma.SysApprovalRequestGetPayload<{
  include: typeof REQUEST_INCLUDE;
}>;

const DEFAULT_TEMPLATE_STEPS: Record<
  ApprovalModule,
  Array<{ label: string; roleCode: string }>
> = {
  QUOTATION: [
    { label: 'Review Commercial / Executive', roleCode: 'EXECUTIVE_VIEWER' },
    { label: 'Otorisasi Akhir Management', roleCode: 'SUPER_ADMIN' },
  ],
  SALES_ORDER: [
    { label: 'Verifikasi Sales Order', roleCode: 'MARKETING_SALES' },
    { label: 'Konfirmasi & Lock Hard Booking', roleCode: 'SUPER_ADMIN' },
  ],
  DELIVERY_ORDER: [
    { label: 'Verifikasi Kesiapan Fleet & K3', roleCode: 'FLEET_OPS' },
    { label: 'Otorisasi Mobilisasi Unit', roleCode: 'SUPER_ADMIN' },
  ],
  TIMESHEET: [
    { label: 'Verifikasi Finance & Billing', roleCode: 'FINANCE_BILLING' },
  ],
  INVOICE: [
    { label: 'Review Finance Controller', roleCode: 'FINANCE_BILLING' },
    { label: 'Otorisasi Posting GL', roleCode: 'SUPER_ADMIN' },
  ],
};

@Injectable()
export class ApprovalService implements OnModuleInit {
  private readonly logger = new Logger(ApprovalService.name);
  private configsSeeded = false;
  private configCache = new Map<ApprovalModule, ConfigWithSteps>();
  private configCacheLoaded = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => QuotationService))
    private readonly quotationService: QuotationService,
    @Inject(forwardRef(() => SalesOrderService))
    private readonly salesOrderService: SalesOrderService,
    @Inject(forwardRef(() => TimesheetService))
    private readonly timesheetService: TimesheetService,
    @Inject(forwardRef(() => InvoiceService))
    private readonly invoiceService: InvoiceService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultConfigsSeeded();
      await this.warmConfigCache();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Approval Matrix default seed skipped: ${msg}`);
    }
  }

  private async warmConfigCache(): Promise<void> {
    const records = await this.prisma.sysApprovalConfig.findMany({
      include: CONFIG_INCLUDE,
    });
    this.configCache.clear();
    for (const r of records) {
      this.configCache.set(r.module as ApprovalModule, r);
    }
    this.configCacheLoaded = true;
  }

  private async getCachedConfig(
    module: ApprovalModule,
  ): Promise<ConfigWithSteps | null> {
    if (!this.configsSeeded) {
      await this.ensureDefaultConfigsSeeded();
    }
    if (!this.configCacheLoaded) {
      await this.warmConfigCache();
    }
    return this.configCache.get(module) ?? null;
  }

  private async ensureDefaultConfigsSeeded(): Promise<void> {
    if (this.configsSeeded) return;
    const existingAll = await this.prisma.sysApprovalConfig.findMany({
      select: { module: true },
    });
    const existingSet = new Set(existingAll.map((c) => c.module));
    const missingModules = APPROVAL_MODULES.filter(
      (mod) => !existingSet.has(mod as PrismaApprovalModule),
    );
    if (missingModules.length === 0) {
      this.configsSeeded = true;
      return;
    }

    const roles = await this.prisma.sysRole.findMany({
      select: { id: true, code: true },
    });
    const roleIdByCode = new Map(roles.map((r) => [r.code, r.id]));
    const fallbackAdminId = roleIdByCode.get('SUPER_ADMIN') ?? roles[0]?.id ?? null;

    for (const mod of missingModules) {
      const template = DEFAULT_TEMPLATE_STEPS[mod] ?? [];
      await this.prisma.sysApprovalConfig.create({
        data: {
          module: mod as PrismaApprovalModule,
          isActive: false,
          allowSelfApproval: false,
          steps: {
            create: template.map((tpl, idx) => ({
              stepOrder: idx + 1,
              label: tpl.label,
              approverType: PrismaApproverType.ROLE,
              roleId: roleIdByCode.get(tpl.roleCode) ?? fallbackAdminId,
              userId: null,
            })),
          },
        },
      });
    }
    this.configsSeeded = true;
    this.configCacheLoaded = false;
  }

  // ==================== MATRIX CONFIGURATION ====================

  async getAllConfigs(): Promise<ApprovalConfigDto[]> {
    await this.ensureDefaultConfigsSeeded();
    if (!this.configCacheLoaded) {
      await this.warmConfigCache();
    }
    const records = Array.from(this.configCache.values());
    const order = new Map(APPROVAL_MODULES.map((m, i) => [m, i]));
    records.sort(
      (a, b) =>
        (order.get(a.module as ApprovalModule) ?? 99) -
        (order.get(b.module as ApprovalModule) ?? 99),
    );
    return records.map((r) => this.mapConfigToDto(r));
  }

  async saveConfig(
    module: ApprovalModule,
    dto: SaveApprovalConfigDto,
    actorName: string,
  ): Promise<ApprovalConfigDto> {
    if (!APPROVAL_MODULES.includes(module)) {
      throw new BadRequestException(`Modul approval "${module}" tidak valid.`);
    }
    if (dto.isActive && dto.steps.length === 0) {
      throw new BadRequestException(
        'Minimal 1 step approval wajib dikonfigurasi sebelum mengaktifkan Matrix Approval.',
      );
    }

    const roleIds = Array.from(
      new Set(
        dto.steps
          .filter((s) => s.approverType === 'ROLE' && s.roleId)
          .map((s) => s.roleId as string),
      ),
    );
    const userIds = Array.from(
      new Set(
        dto.steps
          .filter((s) => s.approverType === 'USER' && s.userId)
          .map((s) => s.userId as string),
      ),
    );

    const [validRoles, validUsers] = await Promise.all([
      roleIds.length > 0
        ? this.prisma.sysRole.findMany({
            where: { id: { in: roleIds }, isActive: true },
            select: { id: true },
          })
        : Promise.resolve([]),
      userIds.length > 0
        ? this.prisma.sysUser.findMany({
            where: {
              id: { in: userIds },
              deletedAt: null,
              status: { not: PrismaUserStatus.INACTIVE },
            },
            select: { id: true },
          })
        : Promise.resolve([]),
    ]);

    const roleSet = new Set(validRoles.map((r) => r.id));
    const userSet = new Set(validUsers.map((u) => u.id));

    for (let i = 0; i < dto.steps.length; i += 1) {
      const s = dto.steps[i];
      if (s.approverType === 'ROLE') {
        if (!s.roleId || !roleSet.has(s.roleId)) {
          throw new BadRequestException(
            `Step ${i + 1} ("${s.label}"): pilih Role yang valid & aktif.`,
          );
        }
      } else {
        if (!s.userId || !userSet.has(s.userId)) {
          throw new BadRequestException(
            `Step ${i + 1} ("${s.label}"): pilih User yang valid & aktif.`,
          );
        }
      }
    }

    const saved = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.sysApprovalConfig.upsert({
        where: { module: module as PrismaApprovalModule },
        update: {
          isActive: dto.isActive,
          allowSelfApproval: dto.allowSelfApproval,
          updatedBy: actorName,
        },
        create: {
          module: module as PrismaApprovalModule,
          isActive: dto.isActive,
          allowSelfApproval: dto.allowSelfApproval,
          updatedBy: actorName,
        },
      });

      await tx.sysApprovalConfigStep.deleteMany({
        where: { configId: existing.id },
      });

      if (dto.steps.length > 0) {
        await tx.sysApprovalConfigStep.createMany({
          data: dto.steps.map((s, idx) => ({
            configId: existing.id,
            stepOrder: idx + 1,
            label: s.label.trim(),
            approverType: s.approverType as PrismaApproverType,
            roleId: s.approverType === 'ROLE' ? (s.roleId ?? null) : null,
            userId: s.approverType === 'USER' ? (s.userId ?? null) : null,
          })),
        });
      }

      return tx.sysApprovalConfig.findUniqueOrThrow({
        where: { id: existing.id },
        include: CONFIG_INCLUDE,
      });
    });

    this.configCache.set(module, saved);
    this.configCacheLoaded = true;
    return this.mapConfigToDto(saved);
  }

  // ==================== DOCUMENT WORKFLOW ====================

  async getDocumentApprovalState(
    module: ApprovalModule,
    documentId: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentApprovalStateDto> {
    const [config, requests] = await Promise.all([
      this.getCachedConfig(module),
      this.prisma.sysApprovalRequest.findMany({
        where: {
          module: module as PrismaApprovalModule,
          documentId,
        },
        include: REQUEST_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const matrixActive = Boolean(config?.isActive && config.steps.length > 0);
    const allowSelfApproval = Boolean(config?.allowSelfApproval);
    const activeRequest =
      requests.find((r) => r.status === PrismaReqStatus.PENDING) ??
      requests[0] ??
      null;

    const { canAct, blockedReason } = activeRequest
      ? this.evaluateUserActionEligibility(activeRequest, actor, allowSelfApproval)
      : { canAct: false, blockedReason: null };

    return {
      module,
      documentId,
      matrixActive,
      allowSelfApproval,
      configuredStepsCount: config?.steps.length ?? 0,
      activeRequest: activeRequest ? this.mapRequestToDto(activeRequest) : null,
      history: requests.map((r) => this.mapRequestToDto(r)),
      canCurrentUserAct: canAct,
      blockedReason,
    };
  }

  /**
   * 1-Hop Parallel Eager Loader for List endpoints:
   * Fetches all approval requests for a module in a single query (flying in parallel with the
   * main list query via Promise.all) and returns a builder fn to resolve any documentId in O(1).
   */
  async buildModuleApprovalStateResolver(
    module: ApprovalModule,
    actor?: AuthenticatedUser,
  ): Promise<(documentId: string) => DocumentApprovalStateDto> {
    const [config, allRequests] = await Promise.all([
      this.getCachedConfig(module),
      this.prisma.sysApprovalRequest.findMany({
        where: { module: module as PrismaApprovalModule },
        include: REQUEST_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const matrixActive = Boolean(config?.isActive && config.steps.length > 0);
    const allowSelfApproval = Boolean(config?.allowSelfApproval);
    const configuredStepsCount = config?.steps.length ?? 0;

    const byDocId = new Map<string, RequestWithSteps[]>();
    for (const req of allRequests) {
      const list = byDocId.get(req.documentId) ?? [];
      list.push(req);
      byDocId.set(req.documentId, list);
    }

    return (documentId: string): DocumentApprovalStateDto => {
      const reqs = byDocId.get(documentId) ?? [];
      const activeRequest =
        reqs.find((r) => r.status === PrismaReqStatus.PENDING) ??
        reqs[0] ??
        null;
      const { canAct, blockedReason } =
        activeRequest && actor
          ? this.evaluateUserActionEligibility(
              activeRequest,
              actor,
              allowSelfApproval,
            )
          : { canAct: false, blockedReason: null };

      return {
        module,
        documentId,
        matrixActive,
        allowSelfApproval,
        configuredStepsCount,
        activeRequest: activeRequest
          ? this.mapRequestToDto(activeRequest)
          : null,
        history: reqs.map((r) => this.mapRequestToDto(r)),
        canCurrentUserAct: canAct,
        blockedReason,
      };
    };
  }

  /**
   * Single-document state loader safe to run in parallel with findActiveOrThrow(id).
   */
  async getDocumentApprovalStateSafe(
    module: ApprovalModule,
    documentId: string,
    actor?: AuthenticatedUser,
  ): Promise<DocumentApprovalStateDto | undefined> {
    if (!actor) return undefined;
    return this.getDocumentApprovalState(module, documentId, actor);
  }

  async submitDocument(
    dto: SubmitApprovalDto,
    actor: AuthenticatedUser,
  ): Promise<DocumentApprovalStateDto> {
    const config = await this.getCachedConfig(dto.module);

    if (!config || !config.isActive || config.steps.length === 0) {
      throw new BadRequestException(
        `Matrix Approval untuk modul ${dto.module} belum diaktifkan. Aktifkan di menu Users & Access Control → Approval Matrix.`,
      );
    }

    const existingPending = await this.prisma.sysApprovalRequest.findFirst({
      where: {
        module: dto.module as PrismaApprovalModule,
        documentId: dto.documentId,
        status: PrismaReqStatus.PENDING,
      },
    });
    if (existingPending) {
      throw new BadRequestException(
        `Dokumen ${existingPending.documentNo} sedang dalam proses Approval (Step ${existingPending.currentStepOrder}/${existingPending.totalSteps}).`,
      );
    }

    const docMeta = await this.resolveAndValidateDocumentForSubmit(
      dto.module,
      dto.documentId,
    );

    await this.prisma.$transaction(async (tx) => {
      // Transition Quotation / Timesheet to pending/submitted status so document locks from casual edits
      if (
        dto.module === 'QUOTATION' &&
        docMeta.needsStatusTransition
      ) {
        await tx.comQuotation.update({
          where: { id: dto.documentId },
          data: { status: PrismaQtStatus.PENDING_APPROVAL },
        });
      } else if (
        dto.module === 'TIMESHEET' &&
        docMeta.needsStatusTransition
      ) {
        await tx.opsTimesheetHeader.update({
          where: { id: dto.documentId },
          data: { status: PrismaTsStatus.SUBMITTED },
        });
      }

      await tx.sysApprovalRequest.create({
        data: {
          module: dto.module as PrismaApprovalModule,
          documentId: dto.documentId,
          documentNo: docMeta.documentNo,
          documentSummary: docMeta.documentSummary,
          submittedById: actor.id,
          submittedByName: actor.fullName,
          status: PrismaReqStatus.PENDING,
          currentStepOrder: 1,
          totalSteps: config.steps.length,
          steps: {
            create: config.steps.map((s) => ({
              stepOrder: s.stepOrder,
              label: s.label,
              approverType: s.approverType,
              roleId: s.roleId,
              roleName: s.role?.name ?? null,
              userId: s.userId,
              userName: s.user?.fullName ?? null,
              status: PrismaStepStatus.PENDING,
            })),
          },
        },
      });
    });

    return this.getDocumentApprovalState(dto.module, dto.documentId, actor);
  }

  async approveStep(
    requestId: string,
    dto: ApproveStepDto,
    actor: AuthenticatedUser,
  ): Promise<DocumentApprovalStateDto> {
    const request = await this.prisma.sysApprovalRequest.findUnique({
      where: { id: requestId },
      include: REQUEST_INCLUDE,
    });
    if (!request) {
      throw new NotFoundException('Permintaan approval tidak ditemukan.');
    }
    if (request.status !== PrismaReqStatus.PENDING) {
      throw new BadRequestException(
        `Permintaan approval sudah berstatus ${request.status}.`,
      );
    }

    const config = await this.prisma.sysApprovalConfig.findUnique({
      where: { module: request.module },
      select: { allowSelfApproval: true },
    });
    const allowSelfApproval = Boolean(config?.allowSelfApproval);

    const { canAct, blockedReason, currentStep } =
      this.evaluateUserActionEligibility(request, actor, allowSelfApproval);
    if (!canAct || !currentStep) {
      throw new ForbiddenException(
        blockedReason || 'Anda tidak memiliki wewenang untuk menyetujui step ini.',
      );
    }

    const isFinalStep = request.currentStepOrder >= request.totalSteps;
    const now = new Date();
    const comment = dto.comment?.trim() ?? '';

    if (isFinalStep) {
      // Execute the target module's final action FIRST so any business error (e.g. Credit Hold)
      // aborts cleanly without leaving the approval request stuck in APPROVED!
      await this.executeModuleFinalApproval(
        request.module as ApprovalModule,
        request.documentId,
        actor.fullName,
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.sysApprovalRequestStep.update({
          where: { id: currentStep.id },
          data: {
            status: PrismaStepStatus.APPROVED,
            actedById: actor.id,
            actedByName: actor.fullName,
            actedAt: now,
            comment,
          },
        });
        await tx.sysApprovalRequest.update({
          where: { id: request.id },
          data: {
            status: PrismaReqStatus.APPROVED,
            completedAt: now,
          },
        });
      });
    } else {
      await this.prisma.$transaction(async (tx) => {
        await tx.sysApprovalRequestStep.update({
          where: { id: currentStep.id },
          data: {
            status: PrismaStepStatus.APPROVED,
            actedById: actor.id,
            actedByName: actor.fullName,
            actedAt: now,
            comment,
          },
        });
        await tx.sysApprovalRequest.update({
          where: { id: request.id },
          data: {
            currentStepOrder: request.currentStepOrder + 1,
          },
        });
      });
    }

    return this.getDocumentApprovalState(
      request.module as ApprovalModule,
      request.documentId,
      actor,
    );
  }

  async rejectStep(
    requestId: string,
    dto: RejectStepDto,
    actor: AuthenticatedUser,
  ): Promise<DocumentApprovalStateDto> {
    const request = await this.prisma.sysApprovalRequest.findUnique({
      where: { id: requestId },
      include: REQUEST_INCLUDE,
    });
    if (!request) {
      throw new NotFoundException('Permintaan approval tidak ditemukan.');
    }
    if (request.status !== PrismaReqStatus.PENDING) {
      throw new BadRequestException(
        `Permintaan approval sudah berstatus ${request.status}.`,
      );
    }

    const config = await this.prisma.sysApprovalConfig.findUnique({
      where: { module: request.module },
      select: { allowSelfApproval: true },
    });
    const allowSelfApproval = Boolean(config?.allowSelfApproval);

    const { canAct, blockedReason, currentStep } =
      this.evaluateUserActionEligibility(request, actor, allowSelfApproval);
    if (!canAct || !currentStep) {
      throw new ForbiddenException(
        blockedReason || 'Anda tidak memiliki wewenang untuk menolak step ini.',
      );
    }

    const reason = dto.reason.trim();
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.sysApprovalRequestStep.update({
        where: { id: currentStep.id },
        data: {
          status: PrismaStepStatus.REJECTED,
          actedById: actor.id,
          actedByName: actor.fullName,
          actedAt: now,
          comment: reason,
        },
      });

      await tx.sysApprovalRequestStep.updateMany({
        where: {
          requestId: request.id,
          stepOrder: { gt: currentStep.stepOrder },
        },
        data: { status: PrismaStepStatus.SKIPPED },
      });

      await tx.sysApprovalRequest.update({
        where: { id: request.id },
        data: {
          status: PrismaReqStatus.REJECTED,
          rejectionReason: reason,
          completedAt: now,
        },
      });

      // Return document to revisable state where applicable
      if (request.module === PrismaApprovalModule.QUOTATION) {
        await tx.comQuotation.updateMany({
          where: {
            id: request.documentId,
            status: PrismaQtStatus.PENDING_APPROVAL,
          },
          data: {
            status: PrismaQtStatus.REJECTED,
            approvedBy: null,
            approvedAt: null,
          },
        });
      } else if (request.module === PrismaApprovalModule.TIMESHEET) {
        await tx.opsTimesheetHeader.updateMany({
          where: {
            id: request.documentId,
            status: PrismaTsStatus.SUBMITTED,
          },
          data: {
            status: PrismaTsStatus.DRAFT,
            approvedBy: null,
            approvedAt: null,
          },
        });
      }
    });

    return this.getDocumentApprovalState(
      request.module as ApprovalModule,
      request.documentId,
      actor,
    );
  }

  /**
   * Lists all PENDING approval requests currently awaiting the logged-in user's action (for TopHeader Bell).
   */
  async getPendingForUser(
    actor: AuthenticatedUser,
  ): Promise<PendingApprovalAlertDto[]> {
    const [configs, pendingRequests] = await Promise.all([
      this.prisma.sysApprovalConfig.findMany({
        select: { module: true, allowSelfApproval: true },
      }),
      this.prisma.sysApprovalRequest.findMany({
        where: { status: PrismaReqStatus.PENDING },
        include: REQUEST_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const selfApprovalByMod = new Map(
      configs.map((c) => [c.module, c.allowSelfApproval]),
    );

    const alerts: PendingApprovalAlertDto[] = [];
    for (const req of pendingRequests) {
      const allowSelf = selfApprovalByMod.get(req.module) ?? false;
      const { canAct, currentStep } = this.evaluateUserActionEligibility(
        req,
        actor,
        allowSelf,
      );
      if (canAct && currentStep) {
        alerts.push({
          requestId: req.id,
          module: req.module as ApprovalModule,
          documentId: req.documentId,
          documentNo: req.documentNo,
          documentSummary: req.documentSummary,
          currentStepOrder: req.currentStepOrder,
          totalSteps: req.totalSteps,
          currentStepLabel: currentStep.label,
          submittedByName: req.submittedByName,
          submittedAt: req.createdAt.toISOString(),
        });
      }
    }

    return alerts;
  }

  // ==================== INTERNAL HELPERS ====================

  private async resolveAndValidateDocumentForSubmit(
    module: ApprovalModule,
    documentId: string,
  ): Promise<{
    documentNo: string;
    documentSummary: string;
    needsStatusTransition: boolean;
  }> {
    switch (module) {
      case 'QUOTATION': {
        const q = await this.prisma.comQuotation.findFirst({
          where: { id: documentId, deletedAt: null },
          include: { customer: { select: { name: true } } },
        });
        if (!q) throw new NotFoundException('Quotation tidak ditemukan.');
        if (
          q.status !== PrismaQtStatus.DRAFT &&
          q.status !== PrismaQtStatus.REJECTED &&
          q.status !== PrismaQtStatus.PENDING_APPROVAL
        ) {
          throw new BadRequestException(
            `Quotation ${q.quotationNo} berstatus ${q.status} dan tidak dapat diajukan approval.`,
          );
        }
        return {
          documentNo: q.quotationNo,
          documentSummary: `${q.customer.name} · ${q.projectName}`,
          needsStatusTransition: q.status !== PrismaQtStatus.PENDING_APPROVAL,
        };
      }

      case 'SALES_ORDER': {
        const so = await this.prisma.comSalesOrder.findFirst({
          where: { id: documentId, deletedAt: null },
          include: { customer: { select: { name: true } } },
        });
        if (!so) throw new NotFoundException('Sales Order tidak ditemukan.');
        if (so.status !== PrismaSoStatus.DRAFT) {
          throw new BadRequestException(
            `Sales Order ${so.soNo} berstatus ${so.status}. Hanya SO DRAFT yang perlu approval konfirmasi.`,
          );
        }
        return {
          documentNo: so.soNo,
          documentSummary: `${so.customer.name} · ${so.projectName}`,
          needsStatusTransition: false,
        };
      }

      case 'DELIVERY_ORDER': {
        const d = await this.prisma.opsDeliveryOrder.findFirst({
          where: { id: documentId, deletedAt: null },
          include: {
            equipment: { select: { code: true } },
            salesOrder: {
              include: { customer: { select: { name: true } } },
            },
          },
        });
        if (!d) throw new NotFoundException('Delivery Order tidak ditemukan.');
        if (d.status !== PrismaDoStatus.DRAFT) {
          throw new BadRequestException(
            `Delivery Order ${d.doNo} berstatus ${d.status}. Hanya DO DRAFT yang perlu approval mobilisasi.`,
          );
        }
        const alreadyApproved = await this.prisma.sysApprovalRequest.findFirst({
          where: {
            module: PrismaApprovalModule.DELIVERY_ORDER,
            documentId: d.id,
            status: PrismaReqStatus.APPROVED,
          },
        });
        if (alreadyApproved) {
          throw new BadRequestException(
            `Delivery Order ${d.doNo} sudah disetujui untuk mobilisasi. Silakan klik Mark Delivered.`,
          );
        }
        return {
          documentNo: d.doNo,
          documentSummary: `${d.equipment.code} · ${d.salesOrder.customer.name}`,
          needsStatusTransition: false,
        };
      }

      case 'TIMESHEET': {
        const ts = await this.prisma.opsTimesheetHeader.findFirst({
          where: { id: documentId, deletedAt: null },
          include: {
            equipment: { select: { code: true } },
            salesOrder: {
              include: { customer: { select: { name: true } } },
            },
          },
        });
        if (!ts) throw new NotFoundException('Timesheet tidak ditemukan.');
        if (
          ts.status !== PrismaTsStatus.DRAFT &&
          ts.status !== PrismaTsStatus.SUBMITTED
        ) {
          throw new BadRequestException(
            `Timesheet ${ts.tsNo} berstatus ${ts.status} dan tidak dapat diajukan approval.`,
          );
        }
        return {
          documentNo: ts.tsNo,
          documentSummary: `${ts.equipment.code} · ${ts.salesOrder.customer.name}`,
          needsStatusTransition: ts.status !== PrismaTsStatus.SUBMITTED,
        };
      }

      case 'INVOICE': {
        const inv = await this.prisma.bilInvoice.findFirst({
          where: { id: documentId, deletedAt: null },
          include: { customer: { select: { name: true } } },
        });
        if (!inv) throw new NotFoundException('Sales Invoice tidak ditemukan.');
        if (inv.status !== PrismaInvStatus.DRAFT) {
          throw new BadRequestException(
            `Invoice ${inv.invoiceNo} berstatus ${inv.status}. Hanya Invoice DRAFT yang perlu approval.`,
          );
        }
        return {
          documentNo: inv.invoiceNo,
          documentSummary: `${inv.customer.name} · Rp ${Math.round(Number(inv.grandTotal)).toLocaleString('id-ID')}`,
          needsStatusTransition: false,
        };
      }
    }
  }

  private async executeModuleFinalApproval(
    module: ApprovalModule,
    documentId: string,
    actorName: string,
  ): Promise<void> {
    switch (module) {
      case 'QUOTATION':
        await this.quotationService.approve(documentId, actorName, true);
        return;
      case 'SALES_ORDER':
        await this.salesOrderService.confirm(documentId, actorName, true);
        return;
      case 'DELIVERY_ORDER':
        // Approval unlocks Mark Delivered; no auto-deliver because BAST Out / HM Start must be entered on site
        return;
      case 'TIMESHEET':
        await this.timesheetService.approve(documentId, actorName, true);
        return;
      case 'INVOICE':
        await this.invoiceService.approve(documentId, actorName, true);
        return;
    }
  }

  private evaluateUserActionEligibility(
    request: RequestWithSteps,
    actor: AuthenticatedUser,
    allowSelfApproval: boolean,
  ): {
    canAct: boolean;
    blockedReason: string | null;
    currentStep: RequestWithSteps['steps'][number] | null;
  } {
    if (request.status !== PrismaReqStatus.PENDING) {
      return { canAct: false, blockedReason: null, currentStep: null };
    }

    const currentStep =
      request.steps.find((s) => s.stepOrder === request.currentStepOrder) ??
      null;
    if (!currentStep || currentStep.status !== PrismaStepStatus.PENDING) {
      return { canAct: false, blockedReason: null, currentStep: null };
    }

    const matchesApprover =
      currentStep.approverType === PrismaApproverType.ROLE
        ? currentStep.roleId === actor.roleId
        : currentStep.userId === actor.id;

    if (!matchesApprover) {
      const targetLabel =
        currentStep.approverType === PrismaApproverType.ROLE
          ? `Role ${currentStep.roleName ?? '-'}`
          : `User ${currentStep.userName ?? '-'}`;
      return {
        canAct: false,
        blockedReason: `Step ${currentStep.stepOrder} ("${currentStep.label}") menunggu persetujuan ${targetLabel}.`,
        currentStep,
      };
    }

    if (
      !allowSelfApproval &&
      request.submittedById &&
      request.submittedById === actor.id
    ) {
      return {
        canAct: false,
        blockedReason:
          'Segregation of Duties (SoD): Pengaju dokumen tidak diperkenankan menyetujui dokumennya sendiri (Self-Approval = OFF).',
        currentStep,
      };
    }

    return { canAct: true, blockedReason: null, currentStep };
  }

  private mapConfigToDto(record: ConfigWithSteps): ApprovalConfigDto {
    return {
      id: record.id,
      module: record.module as ApprovalModule,
      isActive: record.isActive,
      allowSelfApproval: record.allowSelfApproval,
      updatedBy: record.updatedBy,
      updatedAt: record.updatedAt.toISOString(),
      steps: record.steps.map((s) => ({
        id: s.id,
        stepOrder: s.stepOrder,
        label: s.label,
        approverType: s.approverType as ApprovalApproverType,
        roleId: s.roleId,
        roleCode: s.role?.code ?? null,
        roleName: s.role?.name ?? null,
        userId: s.userId,
        userName: s.user?.fullName ?? null,
        userEmail: s.user?.email ?? null,
      })),
    };
  }

  private mapRequestToDto(record: RequestWithSteps): ApprovalRequestDto {
    return {
      id: record.id,
      module: record.module as ApprovalModule,
      documentId: record.documentId,
      documentNo: record.documentNo,
      documentSummary: record.documentSummary,
      submittedById: record.submittedById,
      submittedByName: record.submittedByName,
      status: record.status as ApprovalRequestStatus,
      currentStepOrder: record.currentStepOrder,
      totalSteps: record.totalSteps,
      rejectionReason: record.rejectionReason,
      completedAt: record.completedAt ? record.completedAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      steps: record.steps.map((s) => ({
        id: s.id,
        stepOrder: s.stepOrder,
        label: s.label,
        approverType: s.approverType as ApprovalApproverType,
        roleId: s.roleId,
        roleName: s.roleName,
        userId: s.userId,
        userName: s.userName,
        status: s.status as ApprovalStepStatus,
        actedById: s.actedById,
        actedByName: s.actedByName,
        actedAt: s.actedAt ? s.actedAt.toISOString() : null,
        comment: s.comment,
      })),
    };
  }
}
