import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import * as AuthUser from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import { ListPatientsDto } from './dto/list-patients.dto';
import { RegisterPatientDto } from './dto/register-patient.dto';
import { SearchPatientsDto } from './dto/search-patients.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { PatientsService } from './patients.service';

@Controller('patients')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query() query: ListPatientsDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.list(tenantId, {
      q: query.q,
      page: query.page,
      pageSize: query.pageSize,
      includeInactive: query.includeInactive,
    });
  }

  @Get('search')
  search(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query() query: SearchPatientsDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.search(
      tenantId,
      query.q,
      Boolean(query.includeInactive),
    );
  }

  @Post()
  register(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: RegisterPatientDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.register(tenantId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Patch(':patientId')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  update(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Body() dto: UpdatePatientDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.update(tenantId, patientId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':patientId/deactivate')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  deactivate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.deactivate(tenantId, patientId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':patientId/activate')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  activate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.activate(tenantId, patientId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Get(':patientId/visits')
  visitHistory(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.getVisitHistory(tenantId, patientId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Get(':patientId/profile')
  profile(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.getProfile(tenantId, patientId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Get(':patientId')
  getById(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.patientsService.getById(tenantId, patientId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }
}
