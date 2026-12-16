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
import { AdminService } from '../admin/admin.service';
import { ImportCatalogDto } from '../admin/dto/import-catalog.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import * as AuthUser from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { CreateInventoryItemsBatchDto } from './dto/create-inventory-items-batch.dto';
import { CreateSubstitutionLogDto } from './dto/create-substitution-log.dto';
import { ReceiveStockDto } from './dto/receive-stock.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import { InventoryService } from './inventory.service';

@Controller('inventory')
@Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
export class InventoryController {
  constructor(
    private readonly inventoryService: InventoryService,
    private readonly adminService: AdminService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('includeInactive') includeInactive: string | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.list(
      tenantId,
      includeInactive === 'true' || includeInactive === '1',
    );
  }

  @Get('search')
  search(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('q') q: string | undefined,
    @Query('includeInactive') includeInactive: string | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.search(
      tenantId,
      q,
      includeInactive === 'true' || includeInactive === '1',
    );
  }

  @Get('low-stock')
  lowStock(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.listLowStock(tenantId);
  }

  @Get('expiring')
  expiring(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('withinDays') withinDays: string | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    const days = withinDays ? Number(withinDays) : 90;
    return this.inventoryService.listExpiring(
      tenantId,
      Number.isFinite(days) ? days : 90,
    );
  }

  @Get('drug-catalog')
  listDrugCatalog(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('q') q: string | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    // Tenant binding still required for clinic context; catalog itself is global.
    requireTenantId(user, tenantHeader);
    return this.adminService.listDrugCatalog({ q, includeInactive: false });
  }

  @Post('drug-catalog/import')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  importDrugCatalog(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: ImportCatalogDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.adminService.importCatalogToTenant(tenantId, dto);
  }

  @Get('substitutions')
  listSubstitutions(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Query('consultationId') consultationId: string | undefined,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.listSubstitutionLogs(tenantId, consultationId);
  }

  @Post('substitutions')
  createSubstitution(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: CreateSubstitutionLogDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.logSubstitution(tenantId, dto, user.id, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Get(':inventoryItemId')
  getById(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('inventoryItemId') inventoryItemId: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.getById(tenantId, inventoryItemId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: CreateInventoryItemDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.create(tenantId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post('batch')
  createBatch(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: CreateInventoryItemsBatchDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.createBatch(tenantId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Patch(':inventoryItemId')
  update(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('inventoryItemId') inventoryItemId: string,
    @Body() dto: UpdateInventoryItemDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.update(tenantId, inventoryItemId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':inventoryItemId/receive')
  receive(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('inventoryItemId') inventoryItemId: string,
    @Body() dto: ReceiveStockDto,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.receiveStock(tenantId, inventoryItemId, dto, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':inventoryItemId/deactivate')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  deactivate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('inventoryItemId') inventoryItemId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.deactivate(tenantId, inventoryItemId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }

  @Post(':inventoryItemId/activate')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  activate(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('inventoryItemId') inventoryItemId: string,
    @Req() req: Request,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.inventoryService.activate(tenantId, inventoryItemId, {
      userId: user.id,
      role: user.role,
      ipAddress: req.ip,
    });
  }
}
