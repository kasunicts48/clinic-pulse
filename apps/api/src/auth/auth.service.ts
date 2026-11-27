import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SubscriptionStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { PasswordResetConfirmDto } from './dto/password-reset-confirm.dto';
import { PasswordResetRequestDto } from './dto/password-reset-request.dto';
import { RegisterDoctorDto } from './dto/register.dto';
import { JwtPayload } from '../common/interfaces/jwt-payload.interface';
import { PLAN_CODES } from '../subscriptions/subscription.constants';

const BCRYPT_ROUNDS = 12;
const DEFAULT_ACCESS_TTL = '30m';
const DEFAULT_REFRESH_IDLE_DAYS = 3;
const DEFAULT_REFRESH_MAX_DAYS = 14;

type AuthUserSnapshot = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  tenantId: string | null;
  slmcNumber: string | null;
  restrictRevenue: boolean;
  createdAt?: Date;
};

function mapAuthUser(user: AuthUserSnapshot) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    tenantId: user.tenantId,
    slmcNumber: user.slmcNumber,
    restrictRevenue: user.restrictRevenue,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async registerDoctor(dto: RegisterDoctorDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const trialDays = Number(this.config.get<string>('TRIAL_DAYS') ?? '14');
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
    const slug = await this.buildUniqueSlug(dto.clinicName);

    const result = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.subscriptionPlan.upsert({
        where: { code: PLAN_CODES.TRIAL },
        create: {
          code: PLAN_CODES.TRIAL,
          name: 'Trial',
          description: '14-day trial for new clinics',
          priceMonthly: 0,
          currency: 'LKR',
          maxUsers: 3,
          maxPatients: 200,
          maxAssistantAccounts: 2,
          trialDays: trialDays,
          sortOrder: 1,
          isActive: true,
        },
        update: {},
      });

      const tenant = await tx.tenant.create({
        data: {
          name: dto.clinicName.trim(),
          slug,
          address: dto.address.trim(),
          phone: dto.phone.trim(),
          slmcNumber: dto.slmcNumber.trim(),
          defaultConsultationFee: dto.defaultConsultationFee ?? 0,
          restrictAssistantRevenue: true,
          isActive: true,
        },
      });

      const graceDays = Number(
        this.config.get<string>('SUBSCRIPTION_GRACE_DAYS') ?? '7',
      );
      const gracePeriodEndsAt = new Date(
        trialEndsAt.getTime() + graceDays * 24 * 60 * 60 * 1000,
      );

      const subscription = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: SubscriptionStatus.TRIAL,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt,
          trialEndsAt,
          gracePeriodEndsAt,
        },
      });

      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email: dto.email.toLowerCase().trim(),
          passwordHash,
          fullName: dto.doctorFullName.trim(),
          role: UserRole.CLINIC_DOCTOR,
          slmcNumber: (dto.doctorSlmcNumber ?? dto.slmcNumber).trim(),
          isActive: true,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          tenantId: true,
          slmcNumber: true,
          restrictRevenue: true,
          createdAt: true,
        },
      });

      return { tenant, subscription, user };
    });

    const tokens = await this.issueTokenPair(result.user);

    return {
      ...tokens,
      user: mapAuthUser(result.user),
      tenant: {
        id: result.tenant.id,
        name: result.tenant.name,
        slug: result.tenant.slug,
      },
      subscription: {
        id: result.subscription.id,
        status: result.subscription.status,
        trialEndsAt: result.subscription.trialEndsAt,
        currentPeriodEnd: result.subscription.currentPeriodEnd,
      },
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
      include: {
        tenant: {
          select: { id: true, isActive: true },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.tenantId && user.tenant && !user.tenant.isActive) {
      throw new UnauthorizedException(
        'This clinic is deactivated. Contact platform support.',
      );
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokenPair({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tenantId: user.tenantId,
      slmcNumber: user.slmcNumber,
      restrictRevenue: user.restrictRevenue,
    });

    return {
      ...tokens,
      user: mapAuthUser({
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        tenantId: user.tenantId,
        slmcNumber: user.slmcNumber,
        restrictRevenue: user.restrictRevenue,
      }),
    };
  }

  async refresh(refreshTokenRaw: string) {
    const now = new Date();
    const tokenHash = this.hashToken(refreshTokenRaw);

    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            tenantId: true,
            slmcNumber: true,
            restrictRevenue: true,
            isActive: true,
            tenant: {
              select: { isActive: true },
            },
          },
        },
      },
    });

    if (
      !existing ||
      existing.revokedAt ||
      existing.expiresAt <= now ||
      existing.absoluteExpiresAt <= now ||
      !existing.user.isActive ||
      (existing.user.tenantId &&
        existing.user.tenant &&
        !existing.user.tenant.isActive)
    ) {
      if (existing && !existing.revokedAt) {
        await this.prisma.refreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: now },
        });
      }
      throw new UnauthorizedException(
        'Your session expired. Please sign in again.',
      );
    }

    const accessToken = await this.signAccessToken({
      sub: existing.user.id,
      email: existing.user.email,
      role: existing.user.role,
      tenantId: existing.user.tenantId,
    });
    const accessTtl = this.accessTokenTtl();
    const accessTokenExpiresAt = new Date(now.getTime() + accessTtl.ms);

    const nextIdleExpiry = new Date(
      now.getTime() + this.refreshIdleMs(),
    );
    const refreshExpiresAt =
      nextIdleExpiry < existing.absoluteExpiresAt
        ? nextIdleExpiry
        : existing.absoluteExpiresAt;

    const rawRefresh = randomBytes(48).toString('hex');
    const nextHash = this.hashToken(rawRefresh);

    await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          tokenHash: nextHash,
          expiresAt: refreshExpiresAt,
          absoluteExpiresAt: existing.absoluteExpiresAt,
          lastUsedAt: now,
        },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: now,
          lastUsedAt: now,
          replacedByTokenId: created.id,
        },
      });
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      tokenType: 'Bearer' as const,
      expiresIn: accessTtl.raw,
      accessTokenExpiresAt: accessTokenExpiresAt.toISOString(),
      refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
      user: mapAuthUser({
        id: existing.user.id,
        email: existing.user.email,
        fullName: existing.user.fullName,
        role: existing.user.role,
        tenantId: existing.user.tenantId,
        slmcNumber: existing.user.slmcNumber,
        restrictRevenue: existing.user.restrictRevenue,
      }),
    };
  }

  async logout(refreshTokenRaw?: string) {
    if (!refreshTokenRaw) {
      return { message: 'Signed out' };
    }

    const tokenHash = this.hashToken(refreshTokenRaw);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { message: 'Signed out' };
  }

  async requestPasswordReset(dto: PasswordResetRequestDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // Always return the same shape to avoid account enumeration.
    const generic = {
      message:
        'If an account exists for that email, a password reset token has been issued.',
    };

    if (!user || !user.isActive) {
      return generic;
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const ttlMinutes = Number(
      this.config.get<string>('PASSWORD_RESET_TOKEN_TTL_MINUTES') ?? '30',
    );
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const includeToken =
      (this.config.get<string>('NODE_ENV') ?? 'development') !== 'production';

    return {
      ...generic,
      ...(includeToken ? { resetToken: rawToken, expiresAt } : {}),
    };
  }

  async confirmPasswordReset(dto: PasswordResetConfirmDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    const tokenHash = this.hashToken(dto.token);
    const reset = await this.prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!reset) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      await tx.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      // Invalidate all refresh sessions after password change.
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    return { message: 'Password has been reset successfully' };
  }

  private async issueTokenPair(user: AuthUserSnapshot) {
    const now = new Date();
    const accessTtl = this.accessTokenTtl();
    const accessTokenExpiresAt = new Date(now.getTime() + accessTtl.ms);
    const absoluteExpiresAt = new Date(now.getTime() + this.refreshMaxMs());
    const refreshExpiresAt = new Date(
      Math.min(
        now.getTime() + this.refreshIdleMs(),
        absoluteExpiresAt.getTime(),
      ),
    );

    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });

    const rawRefresh = randomBytes(48).toString('hex');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(rawRefresh),
        expiresAt: refreshExpiresAt,
        absoluteExpiresAt,
        lastUsedAt: now,
      },
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      tokenType: 'Bearer' as const,
      expiresIn: accessTtl.raw,
      accessTokenExpiresAt: accessTokenExpiresAt.toISOString(),
      refreshTokenExpiresAt: refreshExpiresAt.toISOString(),
    };
  }

  private async signAccessToken(payload: JwtPayload): Promise<string> {
    const expiresIn = this.accessTokenTtl().raw;
    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}`,
    });
  }

  private accessTokenTtl(): { raw: string; ms: number } {
    const raw =
      this.config.get<string>('JWT_EXPIRES_IN')?.trim() || DEFAULT_ACCESS_TTL;
    return { raw, ms: this.parseDurationToMs(raw, 30 * 60 * 1000) };
  }

  private refreshIdleMs(): number {
    const days = Number(
      this.config.get<string>('REFRESH_TOKEN_IDLE_DAYS') ??
        DEFAULT_REFRESH_IDLE_DAYS,
    );
    const safeDays =
      Number.isFinite(days) && days > 0 ? days : DEFAULT_REFRESH_IDLE_DAYS;
    return safeDays * 24 * 60 * 60 * 1000;
  }

  private refreshMaxMs(): number {
    const days = Number(
      this.config.get<string>('REFRESH_TOKEN_MAX_DAYS') ??
        DEFAULT_REFRESH_MAX_DAYS,
    );
    const safeDays =
      Number.isFinite(days) && days > 0 ? days : DEFAULT_REFRESH_MAX_DAYS;
    return safeDays * 24 * 60 * 60 * 1000;
  }

  private parseDurationToMs(value: string, fallbackMs: number): number {
    const match = /^(\d+)(s|m|h|d)$/i.exec(value.trim());
    if (!match) return fallbackMs;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount <= 0) return fallbackMs;
    switch (match[2].toLowerCase()) {
      case 's':
        return amount * 1000;
      case 'm':
        return amount * 60 * 1000;
      case 'h':
        return amount * 60 * 60 * 1000;
      case 'd':
        return amount * 24 * 60 * 60 * 1000;
      default:
        return fallbackMs;
    }
  }

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private async buildUniqueSlug(clinicName: string): Promise<string> {
    const base = clinicName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);

    const seed = base.length > 0 ? base : 'clinic';
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const suffix = randomBytes(2).toString('hex');
      const slug = `${seed}-${suffix}`;
      const existing = await this.prisma.tenant.findUnique({ where: { slug } });
      if (!existing) {
        return slug;
      }
    }

    return `${seed}-${randomBytes(4).toString('hex')}`;
  }
}
