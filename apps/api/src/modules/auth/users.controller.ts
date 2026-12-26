import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from './auth.decorators';
import { AuthService } from './auth.service';
import {
  CreateUserDto,
  InviteUserDto,
  ResetPasswordDto,
  UpdateUserDto,
} from './dto/auth.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  @RequirePermission('users', 'VIEW')
  findAll() {
    return this.authService.findAllUsers();
  }

  @Post()
  @RequirePermission('users', 'CREATE')
  create(@Body() dto: CreateUserDto) {
    return this.authService.createUser(dto);
  }

  @Post('invite')
  @RequirePermission('users', 'CREATE')
  invite(
    @Body() dto: InviteUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.authService.inviteUser(dto, actor.fullName);
  }

  @Post(':id/resend-invite')
  @RequirePermission('users', 'CREATE')
  resendInvite(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.authService.resendInvite(id, actor.fullName);
  }

  @Patch(':id')
  @RequirePermission('users', 'EDIT')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.authService.updateUser(id, dto);
  }

  @Post(':id/reset-password')
  @RequirePermission('users', 'EDIT')
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.authService.resetUserPassword(id, dto);
  }

  @Delete(':id')
  @RequirePermission('users', 'DELETE')
  remove(@Param('id') id: string) {
    return this.authService.deleteUser(id);
  }
}
