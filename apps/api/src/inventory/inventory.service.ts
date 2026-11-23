import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuditActor } from '../common/types/audit-actor';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { CreateSubstitutionLogDto } from './dto/create-substitution-log.dto';
import { ReceiveStockDto } from './dto/receive-stock.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import {
  convertLooseUnitsToPacks,
  convertPacksToLooseUnits,
} from './inventory.math';
import { mapInventoryItem, mapSubstitutionLog } from './inventory.mapper';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string) {
    const items = await this.prisma.inventoryItem.findMany({
      where: { tenantId },
      orderBy: [{ brandName: 'asc' }, { expiryDate: 'asc' }],
    });
    return items.map(mapInventoryItem);
  }

  async search(tenantId: string, query?: string) {
    const normalized = query?.trim() ?? '';
    const where: Prisma.InventoryItemWhereInput = {
      tenantId,
      ...(normalized
        ? {
            OR: [
              { genericName: { contains: normalized, mode: 'insensitive' } },
              { brandName: { contains: normalized, mode: 'insensitive' } },
              { strength: { contains: normalized, mode: 'insensitive' } },
              { batchNumber: { contains: normalized, mode: 'insensitive' } },
              { dosageForm: { contains: normalized, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const items = await this.prisma.inventoryItem.findMany({
      where,
      orderBy: [{ brandName: 'asc' }],
      take: 100,
    });
    return items.map(mapInventoryItem);
  }

  async listLowStock(tenantId: string) {
    const items = await this.prisma.$queryRaw<
      Array<{
        id: string;
      }>
    >`
      SELECT id
      FROM inventory_items
      WHERE tenant_id = ${tenantId}
        AND loose_stock_quantity <= reorder_level_loose
    `;
    if (items.length === 0) {
      return [];
    }
    const full = await this.prisma.inventoryItem.findMany({
      where: { tenantId, id: { in: items.map((row) => row.id) } },
      orderBy: { looseStockQuantity: 'asc' },
    });
    return full.map(mapInventoryItem);
  }

  async listExpiring(tenantId: string, withinDays = 90) {
    const days = Math.max(1, Math.min(withinDays, 365));
    const cutoff = new Date();
    cutoff.setUTCHours(0, 0, 0, 0);
    cutoff.setUTCDate(cutoff.getUTCDate() + days);

    const items = await this.prisma.inventoryItem.findMany({
      where: {
        tenantId,
        expiryDate: { lte: cutoff },
      },
      orderBy: { expiryDate: 'asc' },
    });
    return items.map(mapInventoryItem);
  }

  async getById(tenantId: string, inventoryItemId: string) {
    const item = await this.findOrThrow(tenantId, inventoryItemId);
    return mapInventoryItem(item);
  }

  async create(
    tenantId: string,
    dto: CreateInventoryItemDto,
    actor?: AuditActor,
  ) {
    const packs = dto.initialPackQuantity ?? 0;
    const extraLoose = dto.initialLooseQuantity ?? 0;
    const looseFromPacks = convertPacksToLooseUnits(
      packs,
      dto.looseUnitsPerPack,
    );
    const looseStockQuantity = looseFromPacks + extraLoose;
    const packQuantity = convertLooseUnitsToPacks(
      looseStockQuantity,
      dto.looseUnitsPerPack,
    ).packs;

    const item = await this.prisma.inventoryItem.create({
      data: {
        tenantId,
        genericName: dto.genericName.trim(),
        brandName: dto.brandName.trim(),
        strength: dto.strength.trim(),
        dosageForm: dto.dosageForm.trim(),
        batchNumber: dto.batchNumber.trim(),
        expiryDate: new Date(`${dto.expiryDate}T00:00:00.000Z`),
        packUnit: dto.packUnit,
        looseUnit: dto.looseUnit,
        looseUnitsPerPack: dto.looseUnitsPerPack,
        packQuantity,
        looseStockQuantity,
        reorderLevelLoose: dto.reorderLevelLoose,
        unitCostPerLoose: dto.unitCostPerLoose,
        sellingPricePerLoose: dto.sellingPricePerLoose,
      },
    });

    if (looseStockQuantity !== 0 || packs !== 0) {
      await this.audit.record({
        tenantId,
        actorUserId: actor?.userId,
        actorRole: actor?.role,
        action: AuditAction.STOCK_ADJUSTMENT,
        entityType: 'InventoryItem',
        entityId: item.id,
        metadata: {
          operation: 'create',
          looseStockQuantity,
          packQuantity,
        },
        ipAddress: actor?.ipAddress,
      });
    }

    return mapInventoryItem(item);
  }

  async update(
    tenantId: string,
    inventoryItemId: string,
    dto: UpdateInventoryItemDto,
    actor?: AuditActor,
  ) {
    const item = await this.findOrThrow(tenantId, inventoryItemId);
    let looseStockQuantity = item.looseStockQuantity;

    const packsToAdd = dto.packsToAdd ?? 0;
    if (packsToAdd > 0) {
      looseStockQuantity += convertPacksToLooseUnits(
        packsToAdd,
        item.looseUnitsPerPack,
      );
    }

    const looseDelta = dto.looseDelta ?? 0;
    if (looseDelta !== 0) {
      const next = looseStockQuantity + looseDelta;
      if (next < 0) {
        throw new BadRequestException(
          `Insufficient stock for '${item.brandName}' (${item.looseStockQuantity} available)`,
        );
      }
      looseStockQuantity = next;
    }

    const packQuantity = convertLooseUnitsToPacks(
      looseStockQuantity,
      item.looseUnitsPerPack,
    ).packs;

    const updated = await this.prisma.inventoryItem.update({
      where: { id: item.id },
      data: {
        ...(dto.genericName !== undefined
          ? { genericName: dto.genericName.trim() }
          : {}),
        ...(dto.brandName !== undefined
          ? { brandName: dto.brandName.trim() }
          : {}),
        ...(dto.strength !== undefined ? { strength: dto.strength.trim() } : {}),
        ...(dto.dosageForm !== undefined
          ? { dosageForm: dto.dosageForm.trim() }
          : {}),
        ...(dto.batchNumber !== undefined
          ? { batchNumber: dto.batchNumber.trim() }
          : {}),
        ...(dto.expiryDate !== undefined
          ? { expiryDate: new Date(`${dto.expiryDate}T00:00:00.000Z`) }
          : {}),
        ...(dto.reorderLevelLoose !== undefined
          ? { reorderLevelLoose: dto.reorderLevelLoose }
          : {}),
        ...(dto.unitCostPerLoose !== undefined
          ? { unitCostPerLoose: dto.unitCostPerLoose }
          : {}),
        ...(dto.sellingPricePerLoose !== undefined
          ? { sellingPricePerLoose: dto.sellingPricePerLoose }
          : {}),
        looseStockQuantity,
        packQuantity,
      },
    });

    if (packsToAdd !== 0 || looseDelta !== 0) {
      await this.audit.record({
        tenantId,
        actorUserId: actor?.userId,
        actorRole: actor?.role,
        action: AuditAction.STOCK_ADJUSTMENT,
        entityType: 'InventoryItem',
        entityId: updated.id,
        metadata: {
          operation: 'update',
          packsToAdd,
          looseDelta,
          looseStockQuantity,
        },
        ipAddress: actor?.ipAddress,
      });
    }

    return mapInventoryItem(updated);
  }

  async receiveStock(
    tenantId: string,
    inventoryItemId: string,
    dto: ReceiveStockDto,
    actor?: AuditActor,
  ) {
    const item = await this.findOrThrow(tenantId, inventoryItemId);
    const addedLoose = convertPacksToLooseUnits(
      dto.packsReceived,
      item.looseUnitsPerPack,
    );
    const looseStockQuantity = item.looseStockQuantity + addedLoose;
    const packQuantity = convertLooseUnitsToPacks(
      looseStockQuantity,
      item.looseUnitsPerPack,
    ).packs;

    const updated = await this.prisma.inventoryItem.update({
      where: { id: item.id },
      data: {
        looseStockQuantity,
        packQuantity,
        ...(dto.batchNumber ? { batchNumber: dto.batchNumber.trim() } : {}),
        ...(dto.expiryDate
          ? { expiryDate: new Date(`${dto.expiryDate}T00:00:00.000Z`) }
          : {}),
        ...(dto.unitCostPerLoose !== undefined
          ? { unitCostPerLoose: dto.unitCostPerLoose }
          : {}),
        ...(dto.sellingPricePerLoose !== undefined
          ? { sellingPricePerLoose: dto.sellingPricePerLoose }
          : {}),
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.STOCK_ADJUSTMENT,
      entityType: 'InventoryItem',
      entityId: updated.id,
      metadata: {
        operation: 'receive',
        packsReceived: dto.packsReceived,
        looseStockQuantity,
      },
      ipAddress: actor?.ipAddress,
    });

    return mapInventoryItem(updated);
  }

  async logSubstitution(
    tenantId: string,
    dto: CreateSubstitutionLogDto,
    actorUserId?: string,
    actor?: AuditActor,
  ) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { id: dto.consultationId, tenantId },
      select: { id: true },
    });
    if (!consultation) {
      throw new NotFoundException(
        `Consultation '${dto.consultationId}' was not found`,
      );
    }

    const log = await this.prisma.substitutionLog.create({
      data: {
        tenantId,
        consultationId: dto.consultationId,
        substitutedByUserId: actorUserId ?? null,
        originalMedicine: dto.originalMedicine.trim(),
        substitutedMedicine: dto.substitutedMedicine.trim(),
        reason: dto.reason.trim(),
        substitutedByRole: dto.substitutedByRole,
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId ?? actorUserId,
      actorRole: actor?.role ?? dto.substitutedByRole,
      action: AuditAction.SUBSTITUTION,
      entityType: 'SubstitutionLog',
      entityId: log.id,
      metadata: {
        consultationId: dto.consultationId,
        originalMedicine: dto.originalMedicine.trim(),
        substitutedMedicine: dto.substitutedMedicine.trim(),
      },
      ipAddress: actor?.ipAddress,
    });

    return mapSubstitutionLog(log);
  }

  async listSubstitutionLogs(tenantId: string, consultationId?: string) {
    const logs = await this.prisma.substitutionLog.findMany({
      where: {
        tenantId,
        ...(consultationId ? { consultationId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return logs.map(mapSubstitutionLog);
  }

  async findMatchingInventory(
    tenantId: string,
    medicineName: string,
    genericName?: string | null,
  ) {
    const brand = medicineName.trim().toLowerCase();
    const generic = (genericName ?? '').trim().toLowerCase();
    const items = await this.prisma.inventoryItem.findMany({
      where: { tenantId },
      orderBy: [{ expiryDate: 'asc' }, { looseStockQuantity: 'desc' }],
    });
    return (
      items.find((item) => {
        const itemBrand = item.brandName.toLowerCase();
        const itemGeneric = item.genericName.toLowerCase();
        return (
          itemBrand === brand ||
          itemGeneric === brand ||
          (generic.length > 0 &&
            (itemGeneric === generic || itemBrand === generic))
        );
      }) ?? null
    );
  }

  private async findOrThrow(tenantId: string, inventoryItemId: string) {
    const item = await this.prisma.inventoryItem.findFirst({
      where: { id: inventoryItemId, tenantId },
    });
    if (!item) {
      throw new NotFoundException(
        `Inventory item '${inventoryItemId}' was not found`,
      );
    }
    return item;
  }
}
