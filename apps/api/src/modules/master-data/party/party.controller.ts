import type {
  MasterImportResultDto,
  PartyDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { RequirePermission } from '../../auth/auth.decorators';
import {
  CreatePartyDto,
  QueryPartyDto,
  UpdatePartyDto,
} from './dto/party.dto';
import { PartyImportService } from './party-import.service';
import { PartyService } from './party.service';

@Controller('parties')
export class PartyController {
  constructor(
    private readonly partyService: PartyService,
    private readonly partyImportService: PartyImportService,
  ) {}

  @Get()
  @RequirePermission('parties', 'VIEW')
  findAll(@Query() query: QueryPartyDto): Promise<PartyDto[]> {
    return this.partyService.findAll(query);
  }

  @Get('import/template')
  @RequirePermission('parties', 'VIEW')
  async downloadImportTemplate(@Res() res: Response): Promise<void> {
    const { buffer, filename } =
      await this.partyImportService.buildTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.send(buffer);
  }

  @Post('import')
  @RequirePermission('parties', 'CREATE')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  importParties(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('updateExisting') updateExisting?: string,
  ): Promise<MasterImportResultDto> {
    if (!file) {
      throw new BadRequestException(
        'File Excel (.xlsx) atau CSV (.csv) wajib diunggah.',
      );
    }
    return this.partyImportService.importFromFile(
      file.buffer,
      file.originalname,
      updateExisting === 'true',
    );
  }

  @Post()
  @RequirePermission('parties', 'CREATE')
  create(@Body() dto: CreatePartyDto): Promise<PartyDto> {
    return this.partyService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('parties', 'EDIT')
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePartyDto,
  ): Promise<PartyDto> {
    return this.partyService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('parties', 'DELETE')
  remove(
    @Param('id') id: string,
  ): Promise<{ id: string; code: string; deletedAt: string }> {
    return this.partyService.softDelete(id);
  }
}
