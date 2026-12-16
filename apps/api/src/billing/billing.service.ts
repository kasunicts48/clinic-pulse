import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  DispenseSource,
  PaymentStatus,
  Prisma,
  QueueStatus,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuditActor } from '../common/types/audit-actor';
import { mapConsultation } from '../consultations/consultations.mapper';
import {
  convertLooseUnitsToPacks,
} from '../inventory/inventory.math';
import { mapSubstitutionLog } from '../inventory/inventory.mapper';
import { mapQueueEntry } from '../queue/queue.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { mapBill } from './billing.mapper';
import { CreateBillDto } from './dto/create-bill.dto';
import {
  FinalizeDispenseAndBillDto,
  FinalizeSubstitutionDto,
} from './dto/finalize-dispense-and-bill.dto';
import { SubstituteDispenseItemDto } from './dto/substitute-dispense-item.dto';

type SummaryPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listReadyForDispensing(tenantId: string) {
    const entries = await this.prisma.queueEntry.findMany({
      where: { tenantId, status: QueueStatus.READY_FOR_DISPENSING },
      include: {
        patient: {
          include: {
            visitRecords: {
              orderBy: { visitDate: 'desc' },
              take: 25,
            },
          },
        },
        consultation: {
          include: {
            prescriptionItems: { orderBy: { sortOrder: 'asc' } },
            bill: { select: { id: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return entries
      .filter((entry) => entry.consultation)
      .map((entry) => {
        const consultation = entry.consultation!;
        return {
          queueEntry: mapQueueEntry(entry),
          consultation: mapConsultation(consultation),
          alreadyDispensed: Boolean(consultation.bill),
        };
      });
  }

  async substituteDispenseItem(
    tenantId: string,
    dto: SubstituteDispenseItemDto,
    actorUserId?: string,
    actor?: AuditActor,
  ) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { id: dto.consultationId, tenantId },
      include: {
        prescriptionItems: true,
        bill: { select: { id: true } },
      },
    });
    if (!consultation) {
      throw new NotFoundException(
        `Consultation '${dto.consultationId}' was not found`,
      );
    }
    if (consultation.bill) {
      throw new BadRequestException(
        'Cannot substitute after dispensing/billing is completed',
      );
    }

    const item = consultation.prescriptionItems.find(
      (entry) => entry.id === dto.prescriptionItemId,
    );
    if (!item) {
      throw new NotFoundException(
        `Prescription item '${dto.prescriptionItemId}' was not found`,
      );
    }
    if (item.dispenseSource !== DispenseSource.IN_HOUSE) {
      throw new BadRequestException(
        'Only IN_HOUSE items can be substituted at the dispensary',
      );
    }

    const action = dto.action ?? 'REPLACE_IN_STOCK';
    const originalMedicine = [
      item.medicineName,
      item.strength,
      item.genericName ? `(${item.genericName})` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    let substitutedMedicine: string;
    if (action === 'MARK_OUTSIDE') {
      substitutedMedicine = 'Outside pharmacy / take-out';
    } else if (action === 'REMOVE') {
      substitutedMedicine = 'Removed from dispensary list';
    } else {
      if (!dto.substitutedMedicineName?.trim()) {
        throw new BadRequestException(
          'substitutedMedicineName is required for in-stock replacement',
        );
      }
      substitutedMedicine = [
        dto.substitutedMedicineName,
        dto.substitutedStrength,
        dto.substitutedGenericName ? `(${dto.substitutedGenericName})` : '',
      ]
        .filter(Boolean)
        .join(' ')
        .trim();
    }

    const result = await this.prisma.$transaction(async (tx) => {
      if (action === 'REMOVE') {
        await tx.prescriptionItem.delete({ where: { id: item.id } });
      } else if (action === 'MARK_OUTSIDE') {
        await tx.prescriptionItem.update({
          where: { id: item.id },
          data: {
            dispenseSource: DispenseSource.OUTSIDE_PHARMACY,
            inventoryItemId: null,
          },
        });
      } else {
        await tx.prescriptionItem.update({
          where: { id: item.id },
          data: {
            medicineName: dto.substitutedMedicineName!.trim(),
            genericName:
              dto.substitutedGenericName?.trim() || item.genericName || null,
            strength: dto.substitutedStrength?.trim() || item.strength || null,
            dispenseSource: DispenseSource.IN_HOUSE,
            inventoryItemId: null,
          },
        });
      }

      const log = await tx.substitutionLog.create({
        data: {
          tenantId,
          consultationId: consultation.id,
          substitutedByUserId: actorUserId ?? null,
          originalMedicine,
          substitutedMedicine,
          reason: dto.reason.trim(),
          substitutedByRole: dto.substitutedByRole,
        },
      });

      const updated = await tx.consultation.findFirstOrThrow({
        where: { id: consultation.id, tenantId },
        include: {
          prescriptionItems: { orderBy: { sortOrder: 'asc' } },
        },
      });

      return { consultation: updated, log };
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId ?? actorUserId,
      actorRole: actor?.role ?? dto.substitutedByRole,
      action: AuditAction.SUBSTITUTION,
      entityType: 'SubstitutionLog',
      entityId: result.log.id,
      metadata: {
        consultationId: dto.consultationId,
        prescriptionItemId: dto.prescriptionItemId,
        action,
        reason: dto.reason.trim(),
        role: dto.substitutedByRole,
        originalMedicine,
        substitutedMedicine,
      },
      ipAddress: actor?.ipAddress,
    });

    return {
      consultation: mapConsultation(result.consultation),
      log: mapSubstitutionLog(result.log),
    };
  }

  /**
   * Atomic finalize: apply substitutions, validate/deduct IN_HOUSE loose stock
   * (race-safe), create Bill, mark queue COMPLETED. Any failure rolls back all.
   */
  async finalizeDispenseAndBill(
    tenantId: string,
    dto: FinalizeDispenseAndBillDto,
    actorUserId?: string,
    actor?: AuditActor,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const consultation = await tx.consultation.findFirst({
        where: { id: dto.consultationId, tenantId },
        include: {
          prescriptionItems: { orderBy: { sortOrder: 'asc' } },
          bill: { select: { id: true } },
          queueEntry: {
            select: { id: true, status: true },
          },
        },
      });

      if (!consultation) {
        throw new NotFoundException(
          `Consultation '${dto.consultationId}' was not found`,
        );
      }
      if (consultation.bill) {
        throw new BadRequestException(
          'This consultation has already been dispensed and billed',
        );
      }
      if (
        consultation.queueEntry.status !== QueueStatus.READY_FOR_DISPENSING
      ) {
        throw new BadRequestException(
          'Queue entry is not ready for dispensing',
        );
      }

      if (dto.substitutions?.length) {
        await this.applySubstitutionsInTx(
          tx,
          tenantId,
          consultation.id,
          dto.substitutions,
          actorUserId,
        );
      }

      const items = await tx.prescriptionItem.findMany({
        where: { tenantId, consultationId: consultation.id },
        orderBy: { sortOrder: 'asc' },
      });

      const deductions: Array<{
        medicineName: string;
        inventoryItemId: string;
        looseQuantity: number;
        remainingLoose: number;
      }> = [];

      let computedMedicineSubtotal = 0;

      for (const item of items) {
        if (item.dispenseSource !== DispenseSource.IN_HOUSE) {
          continue;
        }

        const inventory =
          (item.inventoryItemId
            ? await tx.inventoryItem.findFirst({
                where: { id: item.inventoryItemId, tenantId },
              })
            : null) ??
          (await this.matchInventoryInTx(
            tx,
            tenantId,
            item.medicineName,
            item.genericName,
          ));

        if (!inventory) {
          throw new BadRequestException(
            `No inventory match for IN_HOUSE medicine '${item.medicineName}'. Substitute to an in-stock brand first.`,
          );
        }

        const qty = item.quantityToDispense;
        const updated = await tx.inventoryItem.updateMany({
          where: {
            id: inventory.id,
            tenantId,
            looseStockQuantity: { gte: qty },
          },
          data: {
            looseStockQuantity: { decrement: qty },
          },
        });

        if (updated.count !== 1) {
          throw new BadRequestException(
            `Insufficient stock for '${inventory.brandName}' (need ${qty}, have ${inventory.looseStockQuantity}).`,
          );
        }

        const refreshed = await tx.inventoryItem.findFirstOrThrow({
          where: { id: inventory.id, tenantId },
        });
        const packQuantity = convertLooseUnitsToPacks(
          refreshed.looseStockQuantity,
          refreshed.looseUnitsPerPack,
        ).packs;

        await tx.inventoryItem.update({
          where: { id: refreshed.id },
          data: { packQuantity },
        });

        await tx.prescriptionItem.update({
          where: { id: item.id },
          data: { inventoryItemId: inventory.id },
        });

        computedMedicineSubtotal +=
          Number(refreshed.sellingPricePerLoose) * qty;

        deductions.push({
          medicineName: item.medicineName,
          inventoryItemId: inventory.id,
          looseQuantity: qty,
          remainingLoose: refreshed.looseStockQuantity,
        });
      }

      const consultationFee = dto.consultationFee;
      const procedureCharges = dto.procedureCharges ?? 0;
      const medicineSubtotal =
        dto.medicineSubtotal ?? computedMedicineSubtotal;
      const totalAmount =
        consultationFee + procedureCharges + medicineSubtotal;
      const paidAmount = dto.paidAmount ?? 0;
      const paymentStatus =
        dto.paymentStatus ??
        (paidAmount <= 0
          ? PaymentStatus.PENDING
          : paidAmount >= totalAmount
            ? PaymentStatus.PAID
            : PaymentStatus.PARTIAL);

      const bill = await tx.bill.create({
        data: {
          tenantId,
          consultationId: consultation.id,
          patientId: consultation.patientId,
          consultationFee,
          procedureCharges,
          medicineSubtotal,
          totalAmount,
          paymentStatus,
          paymentMode: dto.paymentMode,
          paidAmount,
        },
      });

      const queueEntry = await tx.queueEntry.update({
        where: { id: consultation.queueEntryId },
        data: { status: QueueStatus.COMPLETED },
        include: {
          // Finalize response only needs patient identity; history is loaded via patient APIs.
          patient: {
            include: {
              visitRecords: {
                orderBy: { visitDate: 'desc' },
                take: 10,
              },
            },
          },
        },
      });

      const finalizedConsultation = await tx.consultation.findFirstOrThrow({
        where: { id: consultation.id, tenantId },
        include: {
          prescriptionItems: { orderBy: { sortOrder: 'asc' } },
        },
      });

      return {
        bill: mapBill(bill),
        consultation: mapConsultation(finalizedConsultation),
        queueEntry: mapQueueEntry(queueEntry),
        deductions,
      };
    });

    if (dto.substitutions?.length) {
      await this.audit.record({
        tenantId,
        actorUserId: actor?.userId ?? actorUserId,
        actorRole: actor?.role,
        action: AuditAction.SUBSTITUTION,
        entityType: 'Consultation',
        entityId: dto.consultationId,
        metadata: {
          operation: 'finalize-substitutions',
          count: dto.substitutions.length,
        },
        ipAddress: actor?.ipAddress,
      });
    }

    if (result.deductions.length > 0) {
      await this.audit.record({
        tenantId,
        actorUserId: actor?.userId ?? actorUserId,
        actorRole: actor?.role,
        action: AuditAction.STOCK_ADJUSTMENT,
        entityType: 'Bill',
        entityId: result.bill.id,
        metadata: {
          operation: 'finalize-dispense-deduction',
          deductions: result.deductions,
        },
        ipAddress: actor?.ipAddress,
      });
    }

    return result;
  }

  async createBill(tenantId: string, dto: CreateBillDto) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { id: dto.consultationId, tenantId },
      include: { bill: { select: { id: true } } },
    });
    if (!consultation) {
      throw new NotFoundException(
        `Consultation '${dto.consultationId}' was not found`,
      );
    }
    if (consultation.patientId !== dto.patientId) {
      throw new BadRequestException(
        'patientId does not match the consultation patient',
      );
    }
    if (consultation.bill) {
      throw new BadRequestException('A bill already exists for this consultation');
    }

    const procedureCharges = dto.procedureCharges ?? 0;
    const totalAmount =
      dto.consultationFee + procedureCharges + dto.medicineSubtotal;
    const paidAmount = dto.paidAmount ?? 0;
    const paymentStatus =
      dto.paymentStatus ??
      (paidAmount <= 0
        ? PaymentStatus.PENDING
        : paidAmount >= totalAmount
          ? PaymentStatus.PAID
          : PaymentStatus.PARTIAL);

    const bill = await this.prisma.bill.create({
      data: {
        tenantId,
        consultationId: dto.consultationId,
        patientId: dto.patientId,
        consultationFee: dto.consultationFee,
        procedureCharges,
        medicineSubtotal: dto.medicineSubtotal,
        totalAmount,
        paymentStatus,
        paymentMode: dto.paymentMode,
        paidAmount,
      },
    });
    return mapBill(bill);
  }

  async listBills(tenantId: string, patientId?: string) {
    const bills = await this.prisma.bill.findMany({
      where: {
        tenantId,
        ...(patientId ? { patientId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return bills.map(mapBill);
  }

  async getBill(tenantId: string, billId: string) {
    const bill = await this.prisma.bill.findFirst({
      where: { id: billId, tenantId },
    });
    if (!bill) {
      throw new NotFoundException(`Bill '${billId}' was not found`);
    }
    return mapBill(bill);
  }

  async getClinicSummary(tenantId: string, period: SummaryPeriod) {
    const { start, end } = this.periodWindow(period);

    const [bills, consultations, inventory] = await Promise.all([
      this.prisma.bill.findMany({
        where: {
          tenantId,
          createdAt: { gte: start, lte: end },
        },
      }),
      this.prisma.consultation.findMany({
        where: {
          tenantId,
          createdAt: { gte: start, lte: end },
        },
        include: {
          prescriptionItems: true,
        },
      }),
      this.prisma.inventoryItem.findMany({ where: { tenantId } }),
    ]);

    const patientsSeen = new Set([
      ...bills.map((bill) => bill.patientId),
      ...consultations.map((consult) => consult.patientId),
    ]).size;

    const consultationRevenue = bills.reduce(
      (sum, bill) =>
        sum + Number(bill.consultationFee) + Number(bill.procedureCharges),
      0,
    );
    const medicineRevenue = bills.reduce(
      (sum, bill) => sum + Number(bill.medicineSubtotal),
      0,
    );

    const medicineCounts = new Map<string, number>();
    for (const consult of consultations) {
      for (const item of consult.prescriptionItems) {
        if (item.dispenseSource !== DispenseSource.IN_HOUSE) {
          continue;
        }
        const key = item.genericName?.trim() || item.medicineName.trim();
        medicineCounts.set(key, (medicineCounts.get(key) ?? 0) + 1);
      }
    }

    const topMedicines = [...medicineCounts.entries()]
      .map(([medicineName, prescriptionCount]) => ({
        medicineName,
        prescriptionCount,
      }))
      .sort((a, b) => b.prescriptionCount - a.prescriptionCount)
      .slice(0, 10);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const in30 = new Date(today);
    in30.setUTCDate(in30.getUTCDate() + 30);

    const lowStockAlerts = inventory
      .filter((item) => item.looseStockQuantity <= item.reorderLevelLoose)
      .map((item) => ({
        id: item.id,
        label: item.brandName,
        detail: `${item.looseStockQuantity} ${item.looseUnit} left (reorder at ${item.reorderLevelLoose})`,
      }));

    const expiringSoonAlerts = inventory
      .filter((item) => item.expiryDate <= in30)
      .map((item) => ({
        id: item.id,
        label: item.brandName,
        detail: `Expires ${item.expiryDate.toISOString().slice(0, 10)} · batch ${item.batchNumber}`,
      }));

    return {
      tenant_id: tenantId,
      period,
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
      patientsSeen,
      consultationRevenue,
      medicineRevenue,
      totalRevenue: consultationRevenue + medicineRevenue,
      lowStockAlerts,
      expiringSoonAlerts,
      topMedicines,
    };
  }

  async getStaffSettings(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
      select: { id: true, restrictAssistantRevenue: true },
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant '${tenantId}' was not found`);
    }
    return {
      tenant_id: tenant.id,
      restrictAssistantRevenue: tenant.restrictAssistantRevenue,
    };
  }

  async updateStaffSettings(
    tenantId: string,
    patch: { restrictAssistantRevenue?: boolean },
  ) {
    const tenant = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(patch.restrictAssistantRevenue !== undefined
          ? { restrictAssistantRevenue: patch.restrictAssistantRevenue }
          : {}),
      },
      select: { id: true, restrictAssistantRevenue: true },
    });
    return {
      tenant_id: tenant.id,
      restrictAssistantRevenue: tenant.restrictAssistantRevenue,
    };
  }

  private async applySubstitutionsInTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    consultationId: string,
    substitutions: FinalizeSubstitutionDto[],
    actorUserId?: string,
  ) {
    for (const sub of substitutions) {
      const item = await tx.prescriptionItem.findFirst({
        where: {
          id: sub.prescriptionItemId,
          tenantId,
          consultationId,
        },
      });
      if (!item) {
        throw new NotFoundException(
          `Prescription item '${sub.prescriptionItemId}' was not found`,
        );
      }
      if (item.dispenseSource !== DispenseSource.IN_HOUSE) {
        throw new BadRequestException(
          'Only IN_HOUSE items can be substituted at the dispensary',
        );
      }

      const originalMedicine = [
        item.medicineName,
        item.strength,
        item.genericName ? `(${item.genericName})` : '',
      ]
        .filter(Boolean)
        .join(' ')
        .trim();

      const substitutedMedicine = [
        sub.substitutedMedicineName,
        sub.substitutedStrength,
        sub.substitutedGenericName ? `(${sub.substitutedGenericName})` : '',
      ]
        .filter(Boolean)
        .join(' ')
        .trim();

      await tx.prescriptionItem.update({
        where: { id: item.id },
        data: {
          medicineName: sub.substitutedMedicineName.trim(),
          genericName:
            sub.substitutedGenericName?.trim() || item.genericName || null,
          strength: sub.substitutedStrength?.trim() || item.strength || null,
          inventoryItemId: null,
        },
      });

      await tx.substitutionLog.create({
        data: {
          tenantId,
          consultationId,
          substitutedByUserId: actorUserId ?? null,
          originalMedicine,
          substitutedMedicine,
          reason: sub.reason.trim(),
          substitutedByRole: sub.substitutedByRole,
        },
      });
    }
  }

  private async matchInventoryInTx(
    tx: Prisma.TransactionClient,
    tenantId: string,
    medicineName: string,
    genericName?: string | null,
  ) {
    const brand = medicineName.trim().toLowerCase();
    const generic = (genericName ?? '').trim().toLowerCase();
    const items = await tx.inventoryItem.findMany({
      where: { tenantId, isActive: true },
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

  private periodWindow(period: SummaryPeriod, now = new Date()) {
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    if (period === 'WEEKLY') {
      start.setDate(start.getDate() - 6);
    } else if (period === 'MONTHLY') {
      start.setDate(start.getDate() - 29);
    }
    return { start, end };
  }
}
