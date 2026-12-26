import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { RequirePermission } from './auth.decorators';
import { AuthService } from './auth.service';
import { CreateRoleDto, UpdateRoleDto } from './dto/auth.dto';

@Controller('roles')
export class RolesController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  @RequirePermission('roles', 'VIEW')
  findAll() {
    return this.authService.findAllRoles();
  }

  @Post()
  @RequirePermission('roles', 'CREATE')
  create(@Body() dto: CreateRoleDto) {
    return this.authService.createRole(dto);
  }

  @Patch(':id')
  @RequirePermission('roles', 'EDIT')
  update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.authService.updateRole(id, dto);
  }

  @Delete(':id')
  @RequirePermission('roles', 'DELETE')
  remove(@Param('id') id: string) {
    return this.authService.deleteRole(id);
  }
}
