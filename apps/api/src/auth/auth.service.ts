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
          createdAt: true,
        },
      });

      return { tenant, subscription, user };
    });

    const accessToken = await this.signAccessToken({
      sub: result.user.id,
      email: result.user.email,
      role: result.user.role,
      tenantId: result.user.tenantId,
    });

    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN') ?? '30m',
      user: result.user,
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
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });

    return {
      accessToken,
      tokenType: 'Bearer' as const,
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN') ?? '30m',
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        tenantId: user.tenantId,
        slmcNumber: user.slmcNumber,
      },
    };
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

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      await tx.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: new Date() },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });
    });

    return { message: 'Password has been reset successfully' };
  }

  private async signAccessToken(payload: JwtPayload): Promise<string> {
    const expiresIn = this.config.get<string>('JWT_EXPIRES_IN') ?? '30m';
    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}`,
    });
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
