import {
  Body,
  Controller,
  Delete,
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
import { CreatePrescriptionTemplateDto } from './dto/create-prescription-template.dto';
import { UpdatePrescriptionTemplateDto } from './dto/update-prescription-template.dto';
import { PrescriptionsService } from './prescriptions.service';

@Controller('prescriptions')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get('templates')
  listTemplates(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.listTemplates(tenantId);
  }

  @Get('templates/:templateId')
  getTemplate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('templateId') templateId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.getTemplate(tenantId, templateId);
  }

  @Post('templates')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  createTemplate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: CreatePrescriptionTemplateDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.createTemplate(tenantId, dto);
  }

  @Patch('templates/:templateId')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  updateTemplate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('templateId') templateId: string,
    @Body() dto: UpdatePrescriptionTemplateDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.updateTemplate(tenantId, templateId, dto);
  }

  @Delete('templates/:templateId')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  deleteTemplate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('templateId') templateId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.deleteTemplate(tenantId, templateId);
  }

  @Post('templates/:templateId/apply')
  applyTemplate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('templateId') templateId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.applyTemplate(tenantId, templateId);
  }

  @Get('patients/:patientId/history')
  prescriptionHistory(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.listPrescriptionHistoryForPatient(
      tenantId,
      patientId,
    );
  }

  @Get('patients/:patientId/last')
  lastPrescription(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.prescriptionsService.getLastPrescriptionForPatient(
      tenantId,
      patientId,
    );
  }
}
