import type { ReferenceRateDto } from '@apexfleet/shared-types';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { RequirePermission } from '../../auth/auth.decorators';
import {
  CreateReferenceRateDto,
  UpdateReferenceRateDto,
} from './dto/reference-rate.dto';
import { ReferenceRateService } from './reference-rate.service';

@Controller('reference-rates')
export class ReferenceRateController {
  constructor(private readonly rateService: ReferenceRateService) {}

  @Get()
  @RequirePermission('rates', 'VIEW')
  findAll(): Promise<ReferenceRateDto[]> {
    return this.rateService.findAll();
  }

  @Post()
  @RequirePermission('rates', 'CREATE')
  create(@Body() dto: CreateReferenceRateDto): Promise<ReferenceRateDto> {
    return this.rateService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('rates', 'EDIT')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateReferenceRateDto,
  ): Promise<ReferenceRateDto> {
    return this.rateService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('rates', 'DELETE')
  remove(@Param('id') id: string): Promise<{ id: string; deletedAt: string }> {
    return this.rateService.softDelete(id);
  }
}
