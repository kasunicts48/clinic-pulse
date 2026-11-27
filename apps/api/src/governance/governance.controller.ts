import {
  Controller,
  Get,
  Headers,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SkipSubscriptionCheck } from '../common/decorators/skip-subscription.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import {
  ExportFormat,
  GovernanceService,
} from './governance.service';

@Controller('governance')
export class GovernanceController {
  constructor(private readonly governanceService: GovernanceService) {}

  /**
   * Full clinic data ownership export (patients, visits, inventory, billing).
   * Allowed during subscription expiry via /export path bypass + explicit skip.
   */
  @Get('export')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  @SkipSubscriptionCheck()
  async export(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
    @Query('format') formatRaw?: string,
    @Query('embed') embedRaw?: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    const format = this.resolveFormat(formatRaw);
    const embed =
      embedRaw === '1' || embedRaw === 'true' || embedRaw === 'yes';
    const file = await this.governanceService.exportTenantData(
      tenantId,
      format,
      {
        userId: user.id,
        role: user.role,
        ipAddress: req.ip,
      },
      { embed },
    );

    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      embed
        ? `inline; filename="${file.filename}"`
        : `attachment; filename="${file.filename}"`,
    );
    return new StreamableFile(file.body);
  }

  @Get('audit-logs')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  listAuditLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('take') takeRaw?: string,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    const take = takeRaw ? Number(takeRaw) : 50;
    return this.governanceService.listAuditLogs(
      tenantId,
      Number.isFinite(take) ? take : 50,
    );
  }

  private resolveFormat(formatRaw?: string): ExportFormat {
    const normalized = (formatRaw ?? 'csv').trim().toLowerCase();
    if (normalized === 'pdf') return 'pdf';
    if (normalized === 'html' || normalized === 'printable') return 'html';
    return 'csv';
  }
}
