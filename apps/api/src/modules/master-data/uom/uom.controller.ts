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
import { CreateUomDto, UpdateUomDto } from './dto/uom.dto';
import { UomService } from './uom.service';

@Controller('uoms')
export class UomController {
  constructor(private readonly uomService: UomService) {}

  @Get()
  @RequirePermission('uoms', 'VIEW')
  findAll() {
    return this.uomService.findAll();
  }

  @Post()
  @RequirePermission('uoms', 'CREATE')
  create(@Body() dto: CreateUomDto) {
    return this.uomService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('uoms', 'EDIT')
  update(@Param('id') id: string, @Body() dto: UpdateUomDto) {
    return this.uomService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('uoms', 'DELETE')
  remove(@Param('id') id: string) {
    return this.uomService.softDelete(id);
  }
}
