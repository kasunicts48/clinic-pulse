import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditRecordInput } from './audit.types';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Append-only write. Never updates or deletes audit rows.
   * Failures are logged and swallowed so clinical flows are not blocked.
   */
  async record(input: AuditRecordInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: input.tenantId,
          actorUserId: input.actorUserId ?? null,
          actorRole: input.actorRole ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          metadata: (input.metadata ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          ipAddress: input.ipAddress ?? null,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to append audit log ${input.action} for tenant ${input.tenantId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async listRecent(tenantId: string, take = 50) {
    const rows = await this.prisma.auditLog.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(take, 1), 200),
    });
    return rows.map((row) => ({
      id: row.id,
      tenant_id: row.tenantId,
      actorUserId: row.actorUserId ?? undefined,
      actorRole: row.actorRole ?? undefined,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId ?? undefined,
      metadata: row.metadata,
      ipAddress: row.ipAddress ?? undefined,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
