import { Global, Module } from '@nestjs/common';
import { InvoiceModule } from '../billing/invoice/invoice.module';
import { QuotationModule } from '../commercial/quotation/quotation.module';
import { SalesOrderModule } from '../commercial/sales-order/sales-order.module';
import { TimesheetModule } from '../fleet-ops/timesheet/timesheet.module';
import { ApprovalController } from './approval.controller';
import { ApprovalService } from './approval.service';

@Global()
@Module({
  imports: [
    QuotationModule,
    SalesOrderModule,
    TimesheetModule,
    InvoiceModule,
  ],
  controllers: [ApprovalController],
  providers: [ApprovalService],
  exports: [ApprovalService],
})
export class ApprovalModule {}
