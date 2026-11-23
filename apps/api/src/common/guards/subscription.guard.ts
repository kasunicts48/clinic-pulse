import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SubscriptionStatus, UserRole } from '@prisma/client';
import { SKIP_SUBSCRIPTION_KEY } from '../decorators/skip-subscription.decorator';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const WRITE_ALLOWED: SubscriptionStatus[] = [
  SubscriptionStatus.TRIAL,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.GRACE_PERIOD,
];

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_SUBSCRIPTION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<{
      method?: string;
      user?: AuthenticatedUser;
      url?: string;
      path?: string;
      route?: { path?: string };
    }>();

    const method = (request.method ?? 'GET').toUpperCase();
    if (!WRITE_METHODS.has(method)) {
      return true;
    }

    // Export/download remain available even when writes are blocked.
    if (this.isExportPath(request)) {
      return true;
    }

    const user = request.user;
    if (!user) {
      return true;
    }

    if (user.role === UserRole.SUPER_ADMIN || !user.tenantId) {
      return true;
    }

    const subscription = await this.prisma.subscription.findFirst({
      where: { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
    });

    if (!subscription) {
      throw new ForbiddenException(
        'No subscription found for this clinic. Write operations are blocked.',
      );
    }

    // Soft lifecycle refresh for write checks.
    const effectiveStatus = this.resolveEffectiveStatus(subscription);

    if (effectiveStatus === SubscriptionStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Subscription is suspended. Read and export remain available.',
      );
    }

    if (effectiveStatus === SubscriptionStatus.EXPIRED) {
      throw new ForbiddenException(
        'Subscription has expired. Read and export remain available. Renew to restore writes.',
      );
    }

    if (!WRITE_ALLOWED.includes(effectiveStatus)) {
      throw new ForbiddenException(
        `Subscription status '${effectiveStatus}' does not allow write operations.`,
      );
    }

    return true;
  }

  private resolveEffectiveStatus(subscription: {
    status: SubscriptionStatus;
    currentPeriodEnd: Date;
    gracePeriodEndsAt: Date | null;
  }): SubscriptionStatus {
    if (subscription.status === SubscriptionStatus.SUSPENDED) {
      return SubscriptionStatus.SUSPENDED;
    }

    const now = Date.now();

    if (
      (subscription.status === SubscriptionStatus.TRIAL ||
        subscription.status === SubscriptionStatus.ACTIVE) &&
      now > subscription.currentPeriodEnd.getTime()
    ) {
      const graceEnds = subscription.gracePeriodEndsAt?.getTime();
      // Grace window not persisted yet → treat as GRACE_PERIOD until lifecycle refresh.
      if (!graceEnds || now <= graceEnds) {
        return SubscriptionStatus.GRACE_PERIOD;
      }
      return SubscriptionStatus.EXPIRED;
    }

    if (subscription.status === SubscriptionStatus.GRACE_PERIOD) {
      const graceEnds = subscription.gracePeriodEndsAt?.getTime();
      if (graceEnds && now > graceEnds) {
        return SubscriptionStatus.EXPIRED;
      }
      return SubscriptionStatus.GRACE_PERIOD;
    }

    return subscription.status;
  }

  private isExportPath(request: {
    url?: string;
    path?: string;
    route?: { path?: string };
  }): boolean {
    const candidates = [request.path, request.url, request.route?.path]
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.toLowerCase());

    return candidates.some(
      (path) => path.includes('/export') || path.includes('/download'),
    );
  }
}
