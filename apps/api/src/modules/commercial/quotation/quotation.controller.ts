import type { QuotationDto } from '@apexfleet/shared-types';
import {
  Body,
  Controller,
  Delete,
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
import {
  CreateQuotationDto,
  UpdateQuotationDto,
} from './dto/quotation.dto';
import { QuotationService } from './quotation.service';

@Controller('quotations')
export class QuotationController {
  constructor(private readonly quotationService: QuotationService) {}

  @Get()
  @RequirePermission('quotations', 'VIEW')
  findAll(@CurrentUser() actor?: AuthenticatedUser): Promise<QuotationDto[]> {
    return this.quotationService.findAll(actor);
  }

  @Get(':id')
  @RequirePermission('quotations', 'VIEW')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    return this.quotationService.findOne(id, actor);
  }

  @Post()
  @RequirePermission('quotations', 'CREATE')
  create(
    @Body() dto: CreateQuotationDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    return this.quotationService.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermission('quotations', 'EDIT')
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateQuotationDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    return this.quotationService.update(id, dto, actor);
  }

  @Post(':id/submit')
  @RequirePermission('quotations', 'EDIT')
  submit(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    return this.quotationService.submitForApproval(id, actor);
  }

  @Post(':id/approve')
  @RequirePermission('quotations', 'APPROVE')
  approve(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<QuotationDto> {
    return this.quotationService.approve(id, actor?.fullName);
  }

  @Post(':id/reject')
  @RequirePermission('quotations', 'APPROVE')
  reject(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<QuotationDto> {
    return this.quotationService.reject(id);
  }

  @Delete(':id')
  @RequirePermission('quotations', 'DELETE')
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ): Promise<{ id: string; quotationNo: string; deletedAt: string }> {
    return this.quotationService.softDelete(id, actor);
  }
}
