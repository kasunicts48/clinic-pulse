import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SkipSubscriptionCheck } from '../common/decorators/skip-subscription.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ReviewBankTransferDto } from '../subscriptions/dto/review-bank-transfer.dto';
import { AdminService } from './admin.service';
import { CreateDrugCatalogItemDto } from './dto/create-drug-catalog-item.dto';
import { ExtendTrialDto } from './dto/extend-trial.dto';
import { ImportCatalogDto } from './dto/import-catalog.dto';
import { UpdateDrugCatalogItemDto } from './dto/update-drug-catalog-item.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@Controller('admin')
@Roles(UserRole.SUPER_ADMIN)
@SkipSubscriptionCheck()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('tenants')
  listTenants() {
    return this.adminService.listTenants();
  }

  @Get('plans')
  listPlans() {
    return this.adminService.listPlans();
  }

  @Patch('plans/:planId')
  updatePlan(@Param('planId') planId: string, @Body() dto: UpdatePlanDto) {
    return this.adminService.updatePlan(planId, dto);
  }

  @Post('tenants/:tenantId/extend-trial')
  extendTrial(
    @Param('tenantId') tenantId: string,
    @Body() dto: ExtendTrialDto,
  ) {
    return this.adminService.extendTrial(tenantId, dto.days);
  }

  @Post('tenants/:tenantId/suspend')
  suspendTenant(@Param('tenantId') tenantId: string) {
    return this.adminService.suspendTenant(tenantId);
  }

  @Post('tenants/:tenantId/activate')
  activateTenant(@Param('tenantId') tenantId: string) {
    return this.adminService.activateTenant(tenantId);
  }

  @Get('pending-transfers')
  pendingTransfers() {
    return this.adminService.listPendingBankTransfers();
  }

  @Post('payments/:paymentId/review')
  reviewTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: ReviewBankTransferDto,
  ) {
    return this.adminService.reviewBankTransfer(paymentId, dto, user.id);
  }

  @Get('drug-catalog')
  listDrugCatalog(
    @Query('q') q?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.adminService.listDrugCatalog({
      q,
      includeInactive:
        includeInactive === 'true' || includeInactive === '1',
    });
  }

  @Post('drug-catalog')
  createDrugCatalogItem(@Body() dto: CreateDrugCatalogItemDto) {
    return this.adminService.createDrugCatalogItem(dto);
  }

  @Patch('drug-catalog/:id')
  updateDrugCatalogItem(
    @Param('id') id: string,
    @Body() dto: UpdateDrugCatalogItemDto,
  ) {
    return this.adminService.updateDrugCatalogItem(id, dto);
  }

  @Post('drug-catalog/:id/deactivate')
  deactivateDrugCatalogItem(@Param('id') id: string) {
    return this.adminService.deactivateDrugCatalogItem(id);
  }

  @Post('tenants/:tenantId/import-catalog')
  importCatalogToTenant(
    @Param('tenantId') tenantId: string,
    @Body() dto: ImportCatalogDto,
  ) {
    return this.adminService.importCatalogToTenant(tenantId, dto);
  }
}
