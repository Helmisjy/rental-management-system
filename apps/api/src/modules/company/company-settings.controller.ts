import type { CompanySettingsDto } from '@apexfleet/shared-types';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { Public, RequirePermission } from '../auth/auth.decorators';
import { CompanySettingsService } from './company-settings.service';
import { UpdateCompanySettingsDto } from './dto/update-company-settings.dto';

@Controller('company-settings')
export class CompanySettingsController {
  constructor(private readonly service: CompanySettingsService) {}

  @Public()
  @Get()
  getSettings(): Promise<CompanySettingsDto> {
    return this.service.getSettings();
  }

  @Public()
  @Get('logo')
  async getLogo(@Res() res: Response): Promise<void> {
    const { mimeType, buffer } = await this.service.getLogoBinary();
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Public()
  @Get('favicon')
  async getFavicon(@Res() res: Response): Promise<void> {
    const { mimeType, buffer } = await this.service.getFaviconBinary();
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  @Patch()
  @RequirePermission('roles', 'EDIT')
  updateSettings(
    @Body() dto: UpdateCompanySettingsDto,
  ): Promise<CompanySettingsDto> {
    return this.service.updateSettings(dto);
  }

  @Post('logo')
  @RequirePermission('roles', 'EDIT')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  uploadLogo(
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<CompanySettingsDto> {
    if (!file) {
      throw new BadRequestException('File logo wajib diunggah.');
    }
    return this.service.uploadLogo(file);
  }

  @Delete('logo')
  @RequirePermission('roles', 'EDIT')
  deleteLogo(): Promise<CompanySettingsDto> {
    return this.service.deleteLogo();
  }

  @Post('favicon')
  @RequirePermission('roles', 'EDIT')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 512 * 1024 },
    }),
  )
  uploadFavicon(
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<CompanySettingsDto> {
    if (!file) {
      throw new BadRequestException('File favicon wajib diunggah.');
    }
    return this.service.uploadFavicon(file);
  }

  @Delete('favicon')
  @RequirePermission('roles', 'EDIT')
  deleteFavicon(): Promise<CompanySettingsDto> {
    return this.service.deleteFavicon();
  }
}
