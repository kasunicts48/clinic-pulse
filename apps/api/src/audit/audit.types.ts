import { AuditAction, UserRole } from '@prisma/client';

export type AuditRecordInput = {
  tenantId: string;
  actorUserId?: string | null;
  actorRole?: UserRole | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
};

export { AuditAction };
