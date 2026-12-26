import type {
  EquipmentAllocationDto,
  EquipmentAvailabilityOptionDto,
} from '@apexfleet/shared-types';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../../auth/auth.decorators';
import {
  CheckAvailabilityQueryDto,
  CreateAllocationDto,
  ReleaseAllocationDto,
} from './dto/allocation.dto';
import { AllocationService } from './allocation.service';

@Controller('allocations')
export class AllocationController {
  constructor(private readonly allocationService: AllocationService) {}

  @Get()
  @RequirePermission('bookings', 'VIEW')
  findAll(
    @Query('equipmentId') equipmentId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<EquipmentAllocationDto[]> {
    return this.allocationService.findAll(equipmentId, from, to);
  }

  @Get('check-availability')
  @RequirePermission('bookings', 'VIEW')
  checkAvailability(
    @Query() query: CheckAvailabilityQueryDto,
  ): Promise<EquipmentAvailabilityOptionDto[]> {
    return this.allocationService.checkAvailability(query);
  }

  @Post()
  @RequirePermission('bookings', 'CREATE')
  create(
    @Body() dto: CreateAllocationDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<EquipmentAllocationDto> {
    return this.allocationService.create(dto, actor?.fullName);
  }

  @Post(':id/release')
  @RequirePermission('bookings', 'EDIT')
  release(
    @Param('id') id: string,
    @Body() dto: ReleaseAllocationDto,
  ): Promise<EquipmentAllocationDto> {
    return this.allocationService.release(id, dto);
  }
}
