import type { EquipmentCategoryDto } from '@apexfleet/shared-types';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { RequirePermission } from '../../auth/auth.decorators';
import { CreateEquipmentCategoryDto } from './dto/create-equipment-category.dto';
import { UpdateEquipmentCategoryDto } from './dto/update-equipment-category.dto';
import { EquipmentCategoryService } from './equipment-category.service';

const CATEGORY_UPLOAD_DIR = join(process.cwd(), 'uploads', 'categories');
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

@Controller('equipment-categories')
export class EquipmentCategoryController {
  constructor(
    private readonly categoryService: EquipmentCategoryService,
  ) {}

  @Get()
  @RequirePermission('categories', 'VIEW')
  findAll(): Promise<EquipmentCategoryDto[]> {
    return this.categoryService.findAll();
  }

  @Post('upload')
  @RequirePermission('categories', 'CREATE')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          mkdirSync(CATEGORY_UPLOAD_DIR, { recursive: true });
          callback(null, CATEGORY_UPLOAD_DIR);
        },
        filename: (_req, file, callback) => {
          const safeExt = extname(file.originalname).toLowerCase() || '.jpg';
          const uniqueName = `cat-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;
          callback(null, uniqueName);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
          callback(
            new BadRequestException(
              'Format file harus JPG, PNG, atau WebP (maks. 5MB).',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  uploadPhoto(
    @UploadedFile() file: Express.Multer.File | undefined,
  ): { photoUrl: string } {
    if (!file) {
      throw new BadRequestException('File gambar wajib diunggah.');
    }
    const apiPort = process.env.API_PORT ?? '3001';
    const baseUrl =
      process.env.API_PUBLIC_URL ?? `http://localhost:${apiPort}`;
    return {
      photoUrl: `${baseUrl}/uploads/categories/${file.filename}`,
    };
  }

  @Post()
  @RequirePermission('categories', 'CREATE')
  create(
    @Body() dto: CreateEquipmentCategoryDto,
  ): Promise<EquipmentCategoryDto> {
    return this.categoryService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('categories', 'EDIT')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEquipmentCategoryDto,
  ): Promise<EquipmentCategoryDto> {
    return this.categoryService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('categories', 'DELETE')
  remove(
    @Param('id') id: string,
  ): Promise<{ id: string; name: string; deletedAt: string }> {
    return this.categoryService.softDelete(id);
  }
}
