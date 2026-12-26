import type {
  DashboardSummaryDto,
  OperationalNotificationDto,
} from '@apexfleet/shared-types';
import { Controller, Get } from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../auth/auth.decorators';
import { EquipmentService } from '../master-data/equipment/equipment.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly equipmentService: EquipmentService) {}

  @Get('summary')
  @RequirePermission('dashboard', 'VIEW')
  getSummary(): Promise<DashboardSummaryDto> {
    return this.equipmentService.getDashboardSummary();
  }

  @Get('notifications')
  getOperationalNotifications(
    @CurrentUser() actor: AuthenticatedUser | undefined,
  ): Promise<OperationalNotificationDto[]> {
    return this.equipmentService.getOperationalNotifications(actor);
  }
}
