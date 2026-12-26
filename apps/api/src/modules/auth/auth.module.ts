import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { JwtAuthGuard, PermissionsGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { MailService } from './mail.service';
import { RolesController } from './roles.controller';
import { UsersController } from './users.controller';

@Global()
@Module({
  controllers: [AuthController, UsersController, RolesController],
  providers: [
    AuthService,
    MailService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
  exports: [AuthService, MailService],
})
export class AuthModule {}
