import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../../auth/auth.decorators';
import {
  CreateDeliveryOrderDto,
  DeliverOrderDto,
  ReturnOrderDto,
} from './dto/delivery-order.dto';
import { DeliveryOrderService } from './delivery-order.service';

@Controller('delivery-orders')
export class DeliveryOrderController {
  constructor(private readonly deliveryOrderService: DeliveryOrderService) {}

  @Get()
  @RequirePermission('delivery_orders', 'VIEW')
  findAll(@CurrentUser() actor?: AuthenticatedUser) {
    return this.deliveryOrderService.findAll(actor);
  }

  @Get(':id')
  @RequirePermission('delivery_orders', 'VIEW')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.deliveryOrderService.findOne(id, actor);
  }

  @Post()
  @RequirePermission('delivery_orders', 'CREATE')
  create(
    @Body() dto: CreateDeliveryOrderDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.deliveryOrderService.create(dto, actor);
  }

  @Post(':id/deliver')
  @RequirePermission('delivery_orders', 'APPROVE')
  markDelivered(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: DeliverOrderDto,
  ) {
    return this.deliveryOrderService.markDelivered(id, dto);
  }

  @Post(':id/return')
  @RequirePermission('delivery_orders', 'APPROVE')
  markReturned(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReturnOrderDto,
  ) {
    return this.deliveryOrderService.markReturned(id, dto);
  }
}
