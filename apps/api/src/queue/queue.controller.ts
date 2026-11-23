import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import * as AuthUser from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import { AddToQueueDto } from './dto/add-to-queue.dto';
import { UpdateQueueStatusDto } from './dto/update-queue-status.dto';
import { UpdateQueueVitalsDto } from './dto/update-queue-vitals.dto';
import { QueueService } from './queue.service';

@Controller('queue')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get('clinic-profile')
  clinicProfile(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.queueService.getClinicProfile(tenantId);
  }

  @Get('today')
  today(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.queueService.getTodayQueue(tenantId);
  }

  @Post()
  add(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: AddToQueueDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.queueService.addToQueue(tenantId, dto);
  }

  @Patch(':queueEntryId/status')
  updateStatus(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('queueEntryId') queueEntryId: string,
    @Body() dto: UpdateQueueStatusDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.queueService.updateStatus(tenantId, queueEntryId, dto.status);
  }

  @Patch(':queueEntryId/vitals')
  updateVitals(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('queueEntryId') queueEntryId: string,
    @Body() dto: UpdateQueueVitalsDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.queueService.updateVitals(tenantId, queueEntryId, dto.vitals);
  }
}
