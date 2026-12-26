import type { ApprovalModule } from '@apexfleet/shared-types';
import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../auth/auth.decorators';
import { ApprovalService } from './approval.service';
import {
  ApproveStepDto,
  RejectStepDto,
  SaveApprovalConfigDto,
  SubmitApprovalDto,
} from './dto/approval.dto';

@Controller('approvals')
export class ApprovalController {
  constructor(private readonly approvalService: ApprovalService) {}

  @Get('configs')
  getAllConfigs() {
    return this.approvalService.getAllConfigs();
  }

  @Put('configs/:module')
  @RequirePermission('roles', 'EDIT')
  saveConfig(
    @Param('module') module: ApprovalModule,
    @Body() dto: SaveApprovalConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.approvalService.saveConfig(module, dto, actor.fullName);
  }

  @Get('pending-mine')
  getPendingForMe(@CurrentUser() actor: AuthenticatedUser) {
    return this.approvalService.getPendingForUser(actor);
  }

  @Get('document/:module/:documentId')
  getDocumentState(
    @Param('module') module: ApprovalModule,
    @Param('documentId') documentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.approvalService.getDocumentApprovalState(
      module,
      documentId,
      actor,
    );
  }

  @Post('submit')
  submit(
    @Body() dto: SubmitApprovalDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.approvalService.submitDocument(dto, actor);
  }

  @Post('requests/:id/approve')
  approveStep(
    @Param('id') id: string,
    @Body() dto: ApproveStepDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.approvalService.approveStep(id, dto, actor);
  }

  @Post('requests/:id/reject')
  rejectStep(
    @Param('id') id: string,
    @Body() dto: RejectStepDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.approvalService.rejectStep(id, dto, actor);
  }
}
