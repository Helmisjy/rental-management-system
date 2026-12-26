import type { DetailRevenueBillingStatusFilter } from '@apexfleet/shared-types';
import { Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../auth/auth.decorators';
import { AccountingService } from './accounting.service';
import { DetailRevenueService } from './detail-revenue.service';

@Controller('accounting')
export class AccountingController {
  constructor(
    private readonly accountingService: AccountingService,
    private readonly detailRevenueService: DetailRevenueService,
  ) {}

  @Get('coa')
  @RequirePermission('accounting', 'VIEW')
  findAllCoa() {
    return this.accountingService.findAllCoa();
  }

  @Get('periods')
  @RequirePermission('accounting', 'VIEW')
  findAllPeriods() {
    return this.accountingService.findAllPeriods();
  }

  @Post('periods/:id/toggle-status')
  @RequirePermission('accounting', 'APPROVE')
  togglePeriodStatus(
    @Param('id') id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.accountingService.togglePeriodStatus(id, actor?.fullName);
  }

  @Get('journals')
  @RequirePermission('accounting', 'VIEW')
  findAllJournals(@Query('sourceId') sourceId?: string) {
    return this.accountingService.findAllJournals(sourceId);
  }

  @Get('reports/detail-revenue')
  @RequirePermission('detail_revenue', 'VIEW')
  getDetailRevenueReport(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('customerId') customerId?: string,
    @Query('billingStatus') billingStatus?: DetailRevenueBillingStatusFilter,
  ) {
    return this.detailRevenueService.getDetailRevenueReport({
      startDate,
      endDate,
      customerId,
      billingStatus,
    });
  }

  @Get('reports/detail-revenue/export')
  @RequirePermission('detail_revenue', 'VIEW')
  async exportDetailRevenueExcel(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('customerId') customerId: string | undefined,
    @Query('billingStatus')
    billingStatus: DetailRevenueBillingStatusFilter | undefined,
    @Res() res: Response,
  ) {
    const { buffer, filename } =
      await this.detailRevenueService.exportDetailRevenueExcel({
        startDate,
        endDate,
        customerId,
        billingStatus,
      });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(buffer);
  }
}
