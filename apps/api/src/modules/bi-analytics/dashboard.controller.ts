import type {
  DashboardSummaryDto,
  OperationalNotificationDto,
} from '@apexfleet/shared-types';
import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CurrentUser,
  Public,
  RequirePermission,
  type AuthenticatedUser,
} from '../auth/auth.decorators';
import { EquipmentService } from '../master-data/equipment/equipment.service';

@Controller()
export class DashboardController {
  constructor(
    private readonly equipmentService: EquipmentService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Get('health')
  async getHealth(): Promise<{
    status: 'ok' | 'degraded';
    db: 'connected' | 'disconnected';
    dbLatencyMs: number;
    uptimeSeconds: number;
    timestamp: string;
  }> {
    const t0 = Date.now();
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
      return {
        status: 'ok',
        db: 'connected',
        dbLatencyMs: Date.now() - t0,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        status: 'degraded',
        db: 'disconnected',
        dbLatencyMs: Date.now() - t0,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      };
    }
  }

  @Get('dashboard/summary')
  @RequirePermission('dashboard', 'VIEW')
  getSummary(): Promise<DashboardSummaryDto> {
    return this.equipmentService.getDashboardSummary();
  }

  @Get('dashboard/notifications')
  getOperationalNotifications(
    @CurrentUser() actor: AuthenticatedUser | undefined,
  ): Promise<OperationalNotificationDto[]> {
    return this.equipmentService.getOperationalNotifications(actor);
  }
}
