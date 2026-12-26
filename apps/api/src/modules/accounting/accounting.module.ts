import { Module } from '@nestjs/common';
import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';
import { DetailRevenueService } from './detail-revenue.service';

@Module({
  controllers: [AccountingController],
  providers: [AccountingService, DetailRevenueService],
  exports: [AccountingService, DetailRevenueService],
})
export class AccountingModule {}
