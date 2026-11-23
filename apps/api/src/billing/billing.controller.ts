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
import { BillingService } from './billing.service';
import { CreateBillDto } from './dto/create-bill.dto';
import { FinalizeDispenseAndBillDto } from './dto/finalize-dispense-and-bill.dto';
import { SubstituteDispenseItemDto } from './dto/substitute-dispense-item.dto';

@Controller('billing')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('dispensing/ready')
  listReady(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.listReadyForDispensing(tenantId);
  }

  @Post('dispensing/substitute')
  substitute(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: SubstituteDispenseItemDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.substituteDispenseItem(tenantId, dto, user.id, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post('finalize-dispense')
  finalizeDispenseAndBill(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: FinalizeDispenseAndBillDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.finalizeDispenseAndBill(tenantId, dto, user.id, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post('bills')
  createBill(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: CreateBillDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.createBill(tenantId, dto);
  }

  @Get('bills')
  listBills(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('patientId') patientId: string | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.listBills(tenantId, patientId);
  }

  @Get('bills/:billId')
  getBill(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('billId') billId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.getBill(tenantId, billId);
  }

  @Get('summary')
  summary(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('period') period: 'DAILY' | 'WEEKLY' | 'MONTHLY' | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    const resolved =
      period === 'WEEKLY' || period === 'MONTHLY' || period === 'DAILY'
        ? period
        : 'DAILY';
    return this.billingService.getClinicSummary(tenantId, resolved);
  }

  @Get('staff-settings')
  staffSettings(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.getStaffSettings(tenantId);
  }

  @Patch('staff-settings')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  updateStaffSettings(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() body: { restrictAssistantRevenue?: boolean },
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.billingService.updateStaffSettings(tenantId, body);
  }
}
