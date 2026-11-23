import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      params?: Record<string, string>;
      query?: Record<string, string>;
      body?: Record<string, unknown>;
      headers?: Record<string, string | string[] | undefined>;
    }>();

    const user = request.user;
    // Public / unauthenticated routes are handled by JwtAuthGuard.
    if (!user) {
      return true;
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      return true;
    }

    if (!user.tenantId) {
      throw new ForbiddenException('Authenticated user is not bound to a tenant');
    }

    const targetTenantId = this.resolveTargetTenantId(request);
    if (!targetTenantId) {
      // No explicit tenant target — bind request context to the user's tenant.
      request.headers = {
        ...request.headers,
        'x-tenant-id': user.tenantId,
      };
      return true;
    }

    if (targetTenantId !== user.tenantId) {
      throw new ForbiddenException(
        'tenant_id does not match the authenticated clinic context',
      );
    }

    return true;
  }

  private resolveTargetTenantId(request: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, unknown>;
    headers?: Record<string, string | string[] | undefined>;
  }): string | undefined {
    const fromParams = request.params?.tenantId ?? request.params?.tenant_id;
    if (fromParams) {
      return fromParams;
    }

    const fromQuery = request.query?.tenantId ?? request.query?.tenant_id;
    if (fromQuery) {
      return fromQuery;
    }

    const bodyTenant = request.body?.tenantId ?? request.body?.tenant_id;
    if (typeof bodyTenant === 'string' && bodyTenant.length > 0) {
      return bodyTenant;
    }

    const header = request.headers?.['x-tenant-id'];
    if (typeof header === 'string' && header.length > 0) {
      return header;
    }

    return undefined;
  }
}
