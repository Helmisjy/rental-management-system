import {
  Body,
  Controller,
  Delete,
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
import { GenerateInvoiceDto } from './dto/invoice.dto';
import { InvoiceService } from './invoice.service';

@Controller('invoices')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @Get()
  @RequirePermission('invoices', 'VIEW')
  findAll(@CurrentUser() actor?: AuthenticatedUser) {
    return this.invoiceService.findAll(actor);
  }

  @Get(':id')
  @RequirePermission('invoices', 'VIEW')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.invoiceService.findOne(id, actor);
  }

  @Post('generate')
  @RequirePermission('invoices', 'CREATE')
  generate(
    @Body() dto: GenerateInvoiceDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.invoiceService.generate(dto, actor?.fullName);
  }

  @Post(':id/approve')
  @RequirePermission('invoices', 'APPROVE')
  approve(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.invoiceService.approve(id, actor?.fullName);
  }

  @Delete(':id')
  @RequirePermission('invoices', 'DELETE')
  remove(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.invoiceService.softDelete(id);
  }
}
