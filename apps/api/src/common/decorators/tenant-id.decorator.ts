import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Resolves the active tenant id from (in order):
 * route params, query, body, or `x-tenant-id` header.
 */
export const RequestTenantId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<{
      params?: Record<string, string>;
      query?: Record<string, string>;
      body?: Record<string, unknown>;
      headers?: Record<string, string | string[] | undefined>;
    }>();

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
  },
);
