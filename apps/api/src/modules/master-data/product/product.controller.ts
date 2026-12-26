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
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';
import { ProductService } from './product.service';

@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get()
  @RequirePermission('products', 'VIEW')
  findAll() {
    return this.productService.findAll();
  }

  @Post()
  @RequirePermission('products', 'CREATE')
  create(@Body() dto: CreateProductDto) {
    return this.productService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('products', 'EDIT')
  update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.productService.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('products', 'DELETE')
  remove(@Param('id') id: string) {
    return this.productService.softDelete(id);
  }
}
