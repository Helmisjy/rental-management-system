import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountingModule } from './modules/accounting/accounting.module';
import { ApprovalModule } from './modules/approval/approval.module';
import { AuthModule } from './modules/auth/auth.module';
import { DashboardModule } from './modules/bi-analytics/dashboard.module';
import { CompanySettingsModule } from './modules/company/company-settings.module';
import { InvoiceModule } from './modules/billing/invoice/invoice.module';
import { QuotationModule } from './modules/commercial/quotation/quotation.module';
import { SalesOrderModule } from './modules/commercial/sales-order/sales-order.module';
import { AllocationModule } from './modules/fleet-ops/allocation/allocation.module';
import { DeliveryOrderModule } from './modules/fleet-ops/delivery-order/delivery-order.module';
import { TimesheetModule } from './modules/fleet-ops/timesheet/timesheet.module';
import { EquipmentModule } from './modules/master-data/equipment/equipment.module';
import { EquipmentCategoryModule } from './modules/master-data/equipment-category/equipment-category.module';
import { PartyModule } from './modules/master-data/party/party.module';
import { ProductModule } from './modules/master-data/product/product.module';
import { ReferenceRateModule } from './modules/master-data/reference-rate/reference-rate.module';
import { UomModule } from './modules/master-data/uom/uom.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    AuthModule,
    EquipmentCategoryModule,
    EquipmentModule,
    PartyModule,
    ReferenceRateModule,
    UomModule,
    ProductModule,
    QuotationModule,
    SalesOrderModule,
    AllocationModule,
    DeliveryOrderModule,
    TimesheetModule,
    AccountingModule,
    InvoiceModule,
    ApprovalModule,
    DashboardModule,
    CompanySettingsModule,
  ],
})
export class AppModule {}
