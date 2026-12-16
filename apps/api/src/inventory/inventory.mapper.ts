import { InventoryItem, SubstitutionLog } from '@prisma/client';

export function mapInventoryItem(item: InventoryItem) {
  return {
    id: item.id,
    tenant_id: item.tenantId,
    genericName: item.genericName,
    brandName: item.brandName,
    strength: item.strength,
    dosageForm: item.dosageForm,
    batchNumber: item.batchNumber,
    expiryDate: item.expiryDate.toISOString().slice(0, 10),
    packUnit: item.packUnit,
    looseUnit: item.looseUnit,
    looseUnitsPerPack: item.looseUnitsPerPack,
    packQuantity: item.packQuantity,
    looseStockQuantity: item.looseStockQuantity,
    reorderLevelLoose: item.reorderLevelLoose,
    unitCostPerLoose: Number(item.unitCostPerLoose),
    sellingPricePerLoose: Number(item.sellingPricePerLoose),
    isActive: item.isActive,
  };
}

export function mapSubstitutionLog(log: SubstitutionLog) {
  return {
    id: log.id,
    tenant_id: log.tenantId,
    consultationId: log.consultationId,
    originalMedicine: log.originalMedicine,
    substitutedMedicine: log.substitutedMedicine,
    reason: log.reason,
    substitutedByRole: log.substitutedByRole,
    createdAt: log.createdAt.toISOString(),
  };
}
