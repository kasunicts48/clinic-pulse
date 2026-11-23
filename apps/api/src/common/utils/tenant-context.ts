import { ForbiddenException } from '@nestjs/common';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

export function requireTenantId(
  user: AuthenticatedUser | undefined,
  explicitTenantId?: string,
): string {
  if (!user) {
    throw new ForbiddenException('Authentication required');
  }

  const tenantId = explicitTenantId ?? user.tenantId ?? undefined;
  if (!tenantId) {
    throw new ForbiddenException('tenant_id is required');
  }

  if (
    user.tenantId &&
    explicitTenantId &&
    user.tenantId !== explicitTenantId &&
    user.role !== 'SUPER_ADMIN'
  ) {
    throw new ForbiddenException(
      'tenant_id does not match the authenticated clinic context',
    );
  }

  if (user.role !== 'SUPER_ADMIN' && user.tenantId && user.tenantId !== tenantId) {
    throw new ForbiddenException(
      'tenant_id does not match the authenticated clinic context',
    );
  }

  return tenantId;
}
