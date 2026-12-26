import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermission,
  type AuthenticatedUser,
} from '../../auth/auth.decorators';
import {
  ExtendTimesheetDto,
  GenerateTimesheetDto,
  UpdateTimesheetDto,
} from './dto/timesheet.dto';
import { TimesheetService } from './timesheet.service';

@Controller('timesheets')
export class TimesheetController {
  constructor(private readonly timesheetService: TimesheetService) {}

  @Get()
  @RequirePermission('timesheets', 'VIEW')
  findAll(@CurrentUser() actor?: AuthenticatedUser) {
    return this.timesheetService.findAll(actor);
  }

  @Get(':id')
  @RequirePermission('timesheets', 'VIEW')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.findOne(id, actor);
  }

  @Post('generate')
  @RequirePermission('timesheets', 'CREATE')
  generate(
    @Body() dto: GenerateTimesheetDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.generate(dto, actor);
  }

  @Patch(':id')
  @RequirePermission('timesheets', 'EDIT')
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateTimesheetDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.update(id, dto, actor);
  }

  @Post(':id/extend')
  @RequirePermission('timesheets', 'EDIT')
  extendDate(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ExtendTimesheetDto,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.extendDate(id, dto, actor);
  }

  @Post(':id/submit')
  @RequirePermission('timesheets', 'EDIT')
  submit(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.submit(id, actor);
  }

  @Post(':id/approve')
  @RequirePermission('timesheets', 'APPROVE')
  approve(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.approve(id, actor?.fullName);
  }

  @Delete(':id')
  @RequirePermission('timesheets', 'DELETE')
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() actor?: AuthenticatedUser,
  ) {
    return this.timesheetService.softDelete(id, actor);
  }
}
