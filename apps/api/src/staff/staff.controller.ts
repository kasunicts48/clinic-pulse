import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import { CreateAssistantDto } from './dto/create-assistant.dto';
import { UpdateAssistantDto } from './dto/update-assistant.dto';
import { UpdateAssistantRevenueDto } from './dto/update-assistant-revenue.dto';
import { StaffService } from './staff.service';

@Controller('staff')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.staffService.list(tenantId);
  }

  @Post('assistants')
  createAssistant(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAssistantDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.staffService.createAssistant(tenantId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':userId/deactivate')
  deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') userId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.staffService.deactivateAssistant(tenantId, userId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':userId/activate')
  activate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') userId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.staffService.activateAssistant(tenantId, userId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Patch(':userId/revenue-restriction')
  updateRevenueRestriction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() dto: UpdateAssistantRevenueDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.staffService.updateAssistantRevenue(
      tenantId,
      userId,
      dto.restrictRevenue,
    );
  }

  @Patch(':userId')
  updateAssistant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() dto: UpdateAssistantDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.staffService.updateAssistant(tenantId, userId, dto);
  }
}
