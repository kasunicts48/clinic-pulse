import { User } from '@prisma/client';

export function mapStaffMember(user: User) {
  return {
    id: user.id,
    tenant_id: user.tenantId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    restrictRevenue: user.restrictRevenue,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}
