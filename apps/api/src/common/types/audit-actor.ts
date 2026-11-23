import { UserRole } from '@prisma/client';

export type AuditActor = {
  userId?: string;
  role?: UserRole;
  ipAddress?: string;
};
