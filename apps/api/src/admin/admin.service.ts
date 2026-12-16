import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SubscriptionStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewBankTransferDto } from '../subscriptions/dto/review-bank-transfer.dto';
import { PLAN_CODES } from '../subscriptions/subscription.constants';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  mapDrugCatalogItem,
  mapPlan,
  mapTenantDirectoryEntry,
} from './admin.mapper';
import { CreateDrugCatalogItemDto } from './dto/create-drug-catalog-item.dto';
import { AssignTenantPlanDto } from './dto/assign-tenant-plan.dto';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { ImportCatalogDto } from './dto/import-catalog.dto';
import { UpdateDrugCatalogItemDto } from './dto/update-drug-catalog-item.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { DEFAULT_SRI_LANKAN_DRUGS } from './drug-catalog.defaults';

const CATALOG_BATCH_PREFIX = 'CATALOG';
const BCRYPT_ROUNDS = 12;

const TENANT_DIRECTORY_SELECT = {
  id: true,
  name: true,
  slug: true,
  phone: true,
  slmcNumber: true,
  isActive: true,
  address: true,
  defaultConsultationFee: true,
  restrictAssistantRevenue: true,
  createdAt: true,
  updatedAt: true,
  subscriptions: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: { plan: true },
  },
  _count: {
    select: {
      patients: true,
      visitRecords: true,
    },
  },
} satisfies Prisma.TenantSelect;

@Injectable()
export class AdminService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaultDrugCatalog();
  }

  async ensureDefaultDrugCatalog() {
    for (const drug of DEFAULT_SRI_LANKAN_DRUGS) {
      await this.prisma.masterDrugCatalogItem.upsert({
        where: {
          brandName_strength_dosageForm: {
            brandName: drug.brandName,
            strength: drug.strength,
            dosageForm: drug.dosageForm,
          },
        },
        create: {
          genericName: drug.genericName,
          brandName: drug.brandName,
          strength: drug.strength,
          dosageForm: drug.dosageForm,
          packUnit: drug.packUnit,
          looseUnit: drug.looseUnit,
          looseUnitsPerPack: drug.looseUnitsPerPack,
          defaultReorderLevelLoose: drug.defaultReorderLevelLoose,
          suggestedUnitCostPerLoose: drug.suggestedUnitCostPerLoose,
          suggestedSellingPricePerLoose: drug.suggestedSellingPricePerLoose,
          catalogNote: drug.catalogNote,
          isActive: true,
        },
        update: {
          genericName: drug.genericName,
          packUnit: drug.packUnit,
          looseUnit: drug.looseUnit,
          looseUnitsPerPack: drug.looseUnitsPerPack,
          defaultReorderLevelLoose: drug.defaultReorderLevelLoose,
          suggestedUnitCostPerLoose: drug.suggestedUnitCostPerLoose,
          suggestedSellingPricePerLoose: drug.suggestedSellingPricePerLoose,
          catalogNote: drug.catalogNote,
          isActive: true,
        },
      });
    }
  }

  async listTenants() {
    const tenants = await this.prisma.tenant.findMany({
      orderBy: { name: 'asc' },
      select: TENANT_DIRECTORY_SELECT,
    });

    return tenants.map(mapTenantDirectoryEntry);
  }

  async createTenant(dto: CreateTenantDto) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const trialDays = Number(this.config.get<string>('TRIAL_DAYS') ?? '14');
    const graceDays = Number(
      this.config.get<string>('SUBSCRIPTION_GRACE_DAYS') ?? '7',
    );
    const now = new Date();
    const trialEndsAt = new Date(
      now.getTime() + trialDays * 24 * 60 * 60 * 1000,
    );
    const gracePeriodEndsAt = new Date(
      trialEndsAt.getTime() + graceDays * 24 * 60 * 60 * 1000,
    );
    const slug = await this.buildUniqueSlug(dto.clinicName);

    const tenantId = await this.prisma.$transaction(async (tx) => {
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
          trialDays,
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

      await tx.subscription.create({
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

      await tx.user.create({
        data: {
          tenantId: tenant.id,
          email,
          passwordHash,
          fullName: dto.doctorFullName.trim(),
          role: UserRole.CLINIC_DOCTOR,
          slmcNumber: dto.slmcNumber.trim(),
          isActive: true,
        },
      });

      return tenant.id;
    });

    return this.getTenantDirectoryEntry(tenantId);
  }

  async updateTenant(tenantId: string, dto: UpdateTenantDto) {
    await this.requireTenant(tenantId);

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(dto.clinicName !== undefined
          ? { name: dto.clinicName.trim() }
          : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.slmcNumber !== undefined
          ? { slmcNumber: dto.slmcNumber.trim() }
          : {}),
        ...(dto.defaultConsultationFee !== undefined
          ? { defaultConsultationFee: dto.defaultConsultationFee }
          : {}),
        ...(dto.restrictAssistantRevenue !== undefined
          ? { restrictAssistantRevenue: dto.restrictAssistantRevenue }
          : {}),
      },
    });

    return this.getTenantDirectoryEntry(tenantId);
  }

  async deactivateTenant(tenantId: string) {
    await this.requireTenant(tenantId);
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { isActive: false },
    });
    return this.getTenantDirectoryEntry(tenantId);
  }

  async reactivateTenant(tenantId: string) {
    await this.requireTenant(tenantId);
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { isActive: true },
    });
    return this.getTenantDirectoryEntry(tenantId);
  }

  async assignTenantPlan(tenantId: string, dto: AssignTenantPlanDto) {
    await this.requireTenant(tenantId);

    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: dto.planId },
    });
    if (!plan || !plan.isActive) {
      throw new NotFoundException(`Plan '${dto.planId}' was not found`);
    }

    const subscription = await this.subscriptionsService.refreshLifecycle(
      tenantId,
    );

    const now = new Date();
    const isTrialPlan = plan.code === PLAN_CODES.TRIAL;
    const trialDays = Math.max(plan.trialDays || 14, 1);
    const trialEndsAt = new Date(
      now.getTime() + trialDays * 24 * 60 * 60 * 1000,
    );
    const periodEnd = new Date(now);
    periodEnd.setDate(periodEnd.getDate() + (isTrialPlan ? trialDays : 30));

    await this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        planId: plan.id,
        status: isTrialPlan
          ? SubscriptionStatus.TRIAL
          : SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        trialEndsAt: isTrialPlan ? trialEndsAt : null,
        gracePeriodEndsAt: null,
        suspendedAt: null,
        cancelledAt: null,
      },
    });

    return this.getTenantDirectoryEntry(tenantId);
  }

  async listPlans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    return plans.map(mapPlan);
  }

  async updatePlan(planId: string, dto: UpdatePlanDto) {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });
    if (!existing) {
      throw new NotFoundException(`Plan '${planId}' was not found`);
    }

    const updated = await this.prisma.subscriptionPlan.update({
      where: { id: planId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.priceMonthly !== undefined
          ? { priceMonthly: dto.priceMonthly }
          : {}),
        ...(dto.currency !== undefined
          ? { currency: dto.currency.trim().toUpperCase() }
          : {}),
        ...(dto.maxUsers !== undefined ? { maxUsers: dto.maxUsers } : {}),
        ...(dto.maxPatients !== undefined
          ? { maxPatients: dto.maxPatients }
          : {}),
        ...(dto.maxAssistantAccounts !== undefined
          ? { maxAssistantAccounts: dto.maxAssistantAccounts }
          : {}),
        ...(dto.trialDays !== undefined ? { trialDays: dto.trialDays } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.features !== undefined
          ? { features: dto.features as Prisma.InputJsonValue }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    return mapPlan(updated);
  }

  /**
   * Adjust trial length. Positive `days` extends; negative reduces.
   * Reduced end is clamped to now so the period cannot end in the past.
   */
  async extendTrial(tenantId: string, days: number) {
    if (!Number.isInteger(days) || days === 0) {
      throw new BadRequestException(
        'days must be a non-zero integer between -365 and 365',
      );
    }
    await this.requireTenant(tenantId);
    const subscription = await this.subscriptionsService.refreshLifecycle(
      tenantId,
    );

    const now = new Date();
    const baseEnd =
      subscription.trialEndsAt && subscription.trialEndsAt > now
        ? subscription.trialEndsAt
        : subscription.currentPeriodEnd > now
          ? subscription.currentPeriodEnd
          : now;
    let nextEnd = new Date(baseEnd.getTime() + days * 24 * 60 * 60 * 1000);
    if (nextEnd.getTime() < now.getTime()) {
      nextEnd = now;
    }

    const updated = await this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.TRIAL,
        trialEndsAt: nextEnd,
        currentPeriodStart: now,
        currentPeriodEnd: nextEnd,
        gracePeriodEndsAt: null,
        suspendedAt: null,
        cancelledAt: null,
      },
      include: { plan: true },
    });

    return {
      tenant_id: tenantId,
      extendedByDays: days,
      subscription: {
        id: updated.id,
        status: updated.status,
        trialEndsAt: updated.trialEndsAt?.toISOString(),
        currentPeriodEnd: updated.currentPeriodEnd.toISOString(),
        planCode: updated.plan.code,
        planName: updated.plan.name,
      },
    };
  }

  listPendingBankTransfers() {
    return this.subscriptionsService.listPendingBankTransfers();
  }

  reviewBankTransfer(
    paymentId: string,
    dto: ReviewBankTransferDto,
    reviewerUserId: string,
  ) {
    return this.subscriptionsService.reviewBankTransfer(
      paymentId,
      dto,
      reviewerUserId,
    );
  }

  suspendTenant(tenantId: string) {
    return this.subscriptionsService.suspendSubscription(tenantId);
  }

  activateTenant(tenantId: string) {
    return this.subscriptionsService.unsuspendSubscription(tenantId);
  }

  async listDrugCatalog(options?: { includeInactive?: boolean; q?: string }) {
    const normalized = options?.q?.trim() ?? '';
    const items = await this.prisma.masterDrugCatalogItem.findMany({
      where: {
        ...(options?.includeInactive ? {} : { isActive: true }),
        ...(normalized
          ? {
              OR: [
                { genericName: { contains: normalized, mode: 'insensitive' } },
                { brandName: { contains: normalized, mode: 'insensitive' } },
                { strength: { contains: normalized, mode: 'insensitive' } },
                { dosageForm: { contains: normalized, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ brandName: 'asc' }, { strength: 'asc' }],
    });
    return items.map(mapDrugCatalogItem);
  }

  async createDrugCatalogItem(dto: CreateDrugCatalogItemDto) {
    try {
      const item = await this.prisma.masterDrugCatalogItem.create({
        data: {
          genericName: dto.genericName.trim(),
          brandName: dto.brandName.trim(),
          strength: dto.strength.trim(),
          dosageForm: dto.dosageForm.trim(),
          packUnit: dto.packUnit,
          looseUnit: dto.looseUnit,
          looseUnitsPerPack: dto.looseUnitsPerPack,
          defaultReorderLevelLoose: dto.defaultReorderLevelLoose ?? 0,
          suggestedUnitCostPerLoose: dto.suggestedUnitCostPerLoose ?? 0,
          suggestedSellingPricePerLoose: dto.suggestedSellingPricePerLoose ?? 0,
          isActive: dto.isActive ?? true,
          catalogNote: dto.catalogNote?.trim() || null,
        },
      });
      return mapDrugCatalogItem(item);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'A catalog item with this brand/strength/form already exists',
        );
      }
      throw error;
    }
  }

  async updateDrugCatalogItem(id: string, dto: UpdateDrugCatalogItemDto) {
    await this.requireCatalogItem(id);
    try {
      const item = await this.prisma.masterDrugCatalogItem.update({
        where: { id },
        data: {
          ...(dto.genericName !== undefined
            ? { genericName: dto.genericName.trim() }
            : {}),
          ...(dto.brandName !== undefined
            ? { brandName: dto.brandName.trim() }
            : {}),
          ...(dto.strength !== undefined
            ? { strength: dto.strength.trim() }
            : {}),
          ...(dto.dosageForm !== undefined
            ? { dosageForm: dto.dosageForm.trim() }
            : {}),
          ...(dto.packUnit !== undefined ? { packUnit: dto.packUnit } : {}),
          ...(dto.looseUnit !== undefined ? { looseUnit: dto.looseUnit } : {}),
          ...(dto.looseUnitsPerPack !== undefined
            ? { looseUnitsPerPack: dto.looseUnitsPerPack }
            : {}),
          ...(dto.defaultReorderLevelLoose !== undefined
            ? { defaultReorderLevelLoose: dto.defaultReorderLevelLoose }
            : {}),
          ...(dto.suggestedUnitCostPerLoose !== undefined
            ? { suggestedUnitCostPerLoose: dto.suggestedUnitCostPerLoose }
            : {}),
          ...(dto.suggestedSellingPricePerLoose !== undefined
            ? {
                suggestedSellingPricePerLoose:
                  dto.suggestedSellingPricePerLoose,
              }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.catalogNote !== undefined
            ? {
                catalogNote:
                  dto.catalogNote === null
                    ? null
                    : dto.catalogNote.trim() || null,
              }
            : {}),
        },
      });
      return mapDrugCatalogItem(item);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'A catalog item with this brand/strength/form already exists',
        );
      }
      throw error;
    }
  }

  async deactivateDrugCatalogItem(id: string) {
    await this.requireCatalogItem(id);
    const item = await this.prisma.masterDrugCatalogItem.update({
      where: { id },
      data: { isActive: false },
    });
    return mapDrugCatalogItem(item);
  }

  async activateDrugCatalogItem(id: string) {
    await this.requireCatalogItem(id);
    const item = await this.prisma.masterDrugCatalogItem.update({
      where: { id },
      data: { isActive: true },
    });
    return mapDrugCatalogItem(item);
  }

  /**
   * Imports catalog rows into a tenant inventory as zero-stock baseline SKUs.
   * Skips duplicates on (tenantId, brandName, batchNumber). Never copies clinical data.
   */
  async importCatalogToTenant(tenantId: string, dto: ImportCatalogDto) {
    await this.requireTenant(tenantId);
    const uniqueIds = [...new Set(dto.catalogItemIds.map((id) => id.trim()))];
    const catalogItems = await this.prisma.masterDrugCatalogItem.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
    });
    if (catalogItems.length === 0) {
      throw new BadRequestException('No active catalog items matched the request');
    }

    const foundIds = new Set(catalogItems.map((item) => item.id));
    const failedCatalogIds = uniqueIds.filter((id) => !foundIds.has(id));

    const batchNumber = (dto.batchNumber?.trim() || CATALOG_BATCH_PREFIX).slice(
      0,
      60,
    );
    const expiryDate = dto.expiryDate
      ? new Date(`${dto.expiryDate}T00:00:00.000Z`)
      : new Date('2099-12-31T00:00:00.000Z');

    const created: string[] = [];
    const skipped: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      for (const catalog of catalogItems) {
        const existing = await tx.inventoryItem.findFirst({
          where: {
            tenantId,
            brandName: catalog.brandName,
            batchNumber,
          },
        });
        if (existing) {
          skipped.push(catalog.id);
          continue;
        }

        const item = await tx.inventoryItem.create({
          data: {
            tenantId,
            genericName: catalog.genericName,
            brandName: catalog.brandName,
            strength: catalog.strength,
            dosageForm: catalog.dosageForm,
            batchNumber,
            expiryDate,
            packUnit: catalog.packUnit,
            looseUnit: catalog.looseUnit,
            looseUnitsPerPack: catalog.looseUnitsPerPack,
            packQuantity: 0,
            looseStockQuantity: 0,
            reorderLevelLoose: catalog.defaultReorderLevelLoose,
            unitCostPerLoose: catalog.suggestedUnitCostPerLoose,
            sellingPricePerLoose: catalog.suggestedSellingPricePerLoose,
          },
        });
        created.push(item.id);
      }
    });

    return {
      tenant_id: tenantId,
      requested: uniqueIds.length,
      imported: created.length,
      skipped: skipped.length,
      failed: failedCatalogIds.length,
      createdInventoryIds: created,
      skippedCatalogIds: skipped,
      failedCatalogIds,
      batchNumber,
      expiryDate: expiryDate.toISOString().slice(0, 10),
    };
  }

  private async requireTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant '${tenantId}' was not found`);
    }
    return tenant;
  }

  private async getTenantDirectoryEntry(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: TENANT_DIRECTORY_SELECT,
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant '${tenantId}' was not found`);
    }
    return mapTenantDirectoryEntry(tenant);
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

  private async requireCatalogItem(id: string) {
    const item = await this.prisma.masterDrugCatalogItem.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!item) {
      throw new NotFoundException(`Catalog item '${id}' was not found`);
    }
    return item;
  }
}
