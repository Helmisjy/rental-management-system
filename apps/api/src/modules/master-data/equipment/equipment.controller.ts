import type {
  EquipmentDocumentDto,
  EquipmentDto,
  EquipmentLifecycleEventDto,
  MasterImportResultDto,
} from '@apexfleet/shared-types';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../../auth/auth.decorators';
import { CreateEquipmentDto } from './dto/create-equipment.dto';
import { QueryEquipmentDto } from './dto/query-equipment.dto';
import { UpdateEquipmentDto } from './dto/update-equipment.dto';
import { EquipmentImportService } from './equipment-import.service';
import { EquipmentService } from './equipment.service';

@Controller('equipment')
export class EquipmentController {
  constructor(
    private readonly equipmentService: EquipmentService,
    private readonly equipmentImportService: EquipmentImportService,
  ) {}

  @Get()
  @RequirePermission('equipment', 'VIEW')
  findAll(@Query() query: QueryEquipmentDto): Promise<EquipmentDto[]> {
    return this.equipmentService.findAll(query);
  }

  @Get('import/template')
  @RequirePermission('equipment', 'VIEW')
  async downloadImportTemplate(@Res() res: Response): Promise<void> {
    const { buffer, filename } =
      await this.equipmentImportService.buildTemplateWorkbook();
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
  @RequirePermission('equipment', 'CREATE')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  importEquipment(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('updateExisting') updateExisting?: string,
  ): Promise<MasterImportResultDto> {
    if (!file) {
      throw new BadRequestException(
        'File Excel (.xlsx) atau CSV (.csv) wajib diunggah.',
      );
    }
    return this.equipmentImportService.importFromFile(
      file.buffer,
      file.originalname,
      updateExisting === 'true',
    );
  }

  @Get(':id')
  @RequirePermission('equipment', 'VIEW')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<EquipmentDto> {
    return this.equipmentService.findOneById(id);
  }

  @Get(':id/lifecycle')
  @RequirePermission('equipment', 'VIEW')
  getLifecycle(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<EquipmentLifecycleEventDto[]> {
    return this.equipmentService.getLifecycle(id);
  }

  @Get(':id/documents')
  @RequirePermission('equipment', 'VIEW')
  listDocuments(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<EquipmentDocumentDto[]> {
    return this.equipmentService.listDocuments(id);
  }

  @Post(':id/documents')
  @RequirePermission('equipment', 'EDIT')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadSiaDocument(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('title') title: string | undefined,
    @Body('docNumber') docNumber: string | undefined,
    @Body('issuer') issuer: string | undefined,
    @Body('expiryDate') expiryDate: string | undefined,
    @CurrentUser() actor: AuthenticatedUser | undefined,
  ): Promise<{ document: EquipmentDocumentDto; equipment: EquipmentDto }> {
    if (!file) {
      throw new BadRequestException('File PDF SIA wajib diunggah.');
    }
    return this.equipmentService.uploadSiaDocument(
      id,
      file,
      { title, docNumber, issuer, expiryDate },
      actor?.fullName ?? 'System',
    );
  }

  @Get(':id/documents/:docId/file')
  @RequirePermission('equipment', 'VIEW')
  async downloadDocumentFile(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('docId', new ParseUUIDPipe({ version: '4' })) docId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const { fileName, mimeType, buffer } =
      await this.equipmentService.getDocumentFile(id, docId);
    const safeName = fileName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `${download === '1' ? 'attachment' : 'inline'}; filename="${safeName}"`,
    );
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Delete(':id/documents/:docId')
  @RequirePermission('equipment', 'EDIT')
  deleteDocument(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('docId', new ParseUUIDPipe({ version: '4' })) docId: string,
  ): Promise<{ id: string; deletedAt: string }> {
    return this.equipmentService.deleteDocument(id, docId);
  }

  @Post()
  @RequirePermission('equipment', 'CREATE')
  create(@Body() dto: CreateEquipmentDto): Promise<EquipmentDto> {
    return this.equipmentService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('equipment', 'EDIT')
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateEquipmentDto,
  ): Promise<EquipmentDto> {
    return this.equipmentService.update(id, dto);
  }

  @Patch(':id/renew-sia')
  @RequirePermission('equipment', 'EDIT')
  renewSia(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<EquipmentDto> {
    return this.equipmentService.renewSiaCertificate(id);
  }

  @Delete(':id')
  @RequirePermission('equipment', 'DELETE')
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<{ id: string; code: string; deletedAt: string }> {
    return this.equipmentService.softDelete(id);
  }
}
