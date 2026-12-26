import type { SalesOrderDto } from '@apexfleet/shared-types';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../../auth/auth.decorators';
import { UpdateSalesOrderDto } from './dto/sales-order.dto';
import { SalesOrderService } from './sales-order.service';

@Controller('sales-orders')
export class SalesOrderController {
  constructor(private readonly salesOrderService: SalesOrderService) {}

  @Get()
  @RequirePermission('sales_orders', 'VIEW')
  findAll(@CurrentUser() actor?: AuthenticatedUser): Promise<SalesOrderDto[]> {
    return this.salesOrderService.findAll(actor);
  }

  @Get(':id')
  @RequirePermission('sales_orders', 'VIEW')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    return this.salesOrderService.findOne(id, actor);
  }

  @Post('from-quotation/:quotationId')
  @RequirePermission('sales_orders', 'CREATE')
  convertFromQuotation(
    @Param('quotationId', new ParseUUIDPipe({ version: '4' }))
    quotationId: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    return this.salesOrderService.convertFromQuotation(quotationId, actor);
  }

  @Patch(':id')
  @RequirePermission('sales_orders', 'EDIT')
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateSalesOrderDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    return this.salesOrderService.update(id, dto, actor);
  }

  @Post(':id/confirm')
  @RequirePermission('sales_orders', 'APPROVE')
  confirm(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<SalesOrderDto> {
    return this.salesOrderService.confirm(id, actor?.fullName);
  }
}
