import { Body, Controller, Get, Headers, Param, Post, Req } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import * as AuthUser from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import { ConsultationsService } from './consultations.service';
import { SaveConsultationDto } from './dto/save-consultation.dto';

@Controller('consultations')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
export class ConsultationsController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Get('by-queue/:queueEntryId')
  getByQueueEntry(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('queueEntryId') queueEntryId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.consultationsService.getByQueueEntry(tenantId, queueEntryId);
  }

  @Get(':consultationId')
  getById(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('consultationId') consultationId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.consultationsService.getById(tenantId, consultationId);
  }

  @Post()
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  save(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: SaveConsultationDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.consultationsService.save(tenantId, dto, user.id, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }
}
