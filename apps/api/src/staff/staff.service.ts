import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../audit/audit.service';
import type { AuditActor } from '../common/types/audit-actor';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssistantDto } from './dto/create-assistant.dto';
import { mapStaffMember } from './staff.mapper';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string) {
    const [members, activeAssistants, maxAssistantAccounts] = await Promise.all(
      [
        this.prisma.user.findMany({
          where: { tenantId },
          orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
        }),
        this.countActiveAssistants(tenantId),
        this.resolveMaxAssistantAccounts(tenantId),
      ],
    );

    return {
      members: members.map(mapStaffMember),
      activeAssistants,
      maxAssistantAccounts,
    };
  }

  async createAssistant(
    tenantId: string,
    dto: CreateAssistantDto,
    actor?: AuditActor,
  ) {
    const maxAssistantAccounts = await this.resolveMaxAssistantAccounts(tenantId);
    const activeAssistants = await this.countActiveAssistants(tenantId);
    if (activeAssistants >= maxAssistantAccounts) {
      throw new ForbiddenException(
        `Assistant seat limit reached (${activeAssistants} / ${maxAssistantAccounts}). Deactivate an assistant or upgrade the plan.`,
      );
    }

    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
      select: { restrictAssistantRevenue: true },
    });
    if (!tenant) {
      throw new NotFoundException(`Clinic '${tenantId}' was not found`);
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        tenantId,
        email,
        passwordHash,
        fullName: dto.fullName.trim(),
        role: UserRole.CLINIC_ASSISTANT,
        restrictRevenue: tenant.restrictAssistantRevenue,
        isActive: true,
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.CREATE_STAFF,
      entityType: 'User',
      entityId: user.id,
      metadata: {
        operation: 'createAssistant',
        email: user.email,
        role: user.role,
      },
      ipAddress: actor?.ipAddress,
    });

    return mapStaffMember(user);
  }

  async deactivateAssistant(
    tenantId: string,
    userId: string,
    actor?: AuditActor,
  ) {
    if (actor?.userId && actor.userId === userId) {
      throw new BadRequestException('You cannot deactivate your own account');
    }

    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
    });
    if (!user) {
      throw new NotFoundException(`Staff member '${userId}' was not found`);
    }
    if (user.role !== UserRole.CLINIC_ASSISTANT) {
      throw new BadRequestException('Only assistant accounts can be deactivated');
    }
    if (!user.isActive) {
      return mapStaffMember(user);
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { isActive: false },
      }),
      this.prisma.refreshToken.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.DEACTIVATE_STAFF,
      entityType: 'User',
      entityId: user.id,
      metadata: {
        operation: 'deactivateAssistant',
        email: user.email,
      },
      ipAddress: actor?.ipAddress,
    });

    return mapStaffMember(updated);
  }

  async updateAssistant(
    tenantId: string,
    userId: string,
    dto: { fullName?: string; email?: string },
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
    });
    if (!user) {
      throw new NotFoundException(`Staff member '${userId}' was not found`);
    }
    if (user.role !== UserRole.CLINIC_ASSISTANT) {
      throw new BadRequestException('Only assistant profiles can be updated');
    }

    const nextFullName =
      dto.fullName !== undefined ? dto.fullName.trim() : undefined;
    const nextEmail =
      dto.email !== undefined ? dto.email.trim().toLowerCase() : undefined;

    if (nextFullName === undefined && nextEmail === undefined) {
      throw new BadRequestException('Provide fullName and/or email to update');
    }

    if (nextEmail && nextEmail !== user.email.toLowerCase()) {
      const conflict = await this.prisma.user.findFirst({
        where: { email: nextEmail, NOT: { id: userId } },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException(
          `An account with email '${nextEmail}' already exists`,
        );
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(nextFullName !== undefined ? { fullName: nextFullName } : {}),
        ...(nextEmail !== undefined ? { email: nextEmail } : {}),
      },
    });

    return mapStaffMember(updated);
  }

  async updateAssistantRevenue(
    tenantId: string,
    userId: string,
    restrictRevenue: boolean,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
    });
    if (!user) {
      throw new NotFoundException(`Staff member '${userId}' was not found`);
    }
    if (user.role !== UserRole.CLINIC_ASSISTANT) {
      throw new BadRequestException(
        'Revenue restriction applies only to assistant accounts',
      );
    }

    if (user.restrictRevenue === restrictRevenue) {
      return mapStaffMember(user);
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { restrictRevenue },
    });

    return mapStaffMember(updated);
  }

  async activateAssistant(
    tenantId: string,
    userId: string,
    actor?: AuditActor,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
    });
    if (!user) {
      throw new NotFoundException(`Staff member '${userId}' was not found`);
    }
    if (user.role !== UserRole.CLINIC_ASSISTANT) {
      throw new BadRequestException('Only assistant accounts can be activated');
    }
    if (user.isActive) {
      return mapStaffMember(user);
    }

    const maxAssistantAccounts = await this.resolveMaxAssistantAccounts(tenantId);
    const activeAssistants = await this.countActiveAssistants(tenantId);
    if (activeAssistants >= maxAssistantAccounts) {
      throw new ForbiddenException(
        `Assistant seat limit reached (${activeAssistants} / ${maxAssistantAccounts}). Deactivate another assistant or upgrade the plan before reactivating.`,
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { isActive: true },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.ACTIVATE_STAFF,
      entityType: 'User',
      entityId: user.id,
      metadata: {
        operation: 'activateAssistant',
        email: user.email,
      },
      ipAddress: actor?.ipAddress,
    });

    return mapStaffMember(updated);
  }

  private async countActiveAssistants(tenantId: string): Promise<number> {
    return this.prisma.user.count({
      where: {
        tenantId,
        role: UserRole.CLINIC_ASSISTANT,
        isActive: true,
      },
    });
  }

  private async resolveMaxAssistantAccounts(tenantId: string): Promise<number> {
    const subscription = await this.prisma.subscription.findFirst({
      where: { tenantId },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    const max = subscription?.plan.maxAssistantAccounts;
    if (max === null || max === undefined) {
      return 0;
    }
    return Math.max(0, max);
  }
}
