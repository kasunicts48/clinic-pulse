import {
  MasterDrugCatalogItem,
  Subscription,
  SubscriptionPlan,
} from '@prisma/client';
import { mapPlan, mapSubscription } from '../subscriptions/subscriptions.mapper';

export function mapDrugCatalogItem(item: MasterDrugCatalogItem) {
  return {
    id: item.id,
    genericName: item.genericName,
    brandName: item.brandName,
    strength: item.strength,
    dosageForm: item.dosageForm,
    packUnit: item.packUnit,
    looseUnit: item.looseUnit,
    looseUnitsPerPack: item.looseUnitsPerPack,
    defaultReorderLevelLoose: item.defaultReorderLevelLoose,
    suggestedUnitCostPerLoose: Number(item.suggestedUnitCostPerLoose),
    suggestedSellingPricePerLoose: Number(item.suggestedSellingPricePerLoose),
    isActive: item.isActive,
    catalogNote: item.catalogNote ?? undefined,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export type TenantDirectoryRow = {
  id: string;
  name: string;
  slug: string;
  address: string;
  phone: string;
  slmcNumber: string;
  defaultConsultationFee: { toNumber(): number } | number;
  restrictAssistantRevenue: boolean;
  isActive: boolean;
  subscriptions: Array<Subscription & { plan: SubscriptionPlan }>;
  _count: { patients: number; visitRecords: number };
};

/**
 * Metadata-only tenant projection — never includes clinical notes,
 * prescriptions, vitals, or patient PII beyond aggregate counts.
 */
export function mapTenantDirectoryEntry(tenant: TenantDirectoryRow) {
  const subscription = tenant.subscriptions[0];
  const fee =
    typeof tenant.defaultConsultationFee === 'number'
      ? tenant.defaultConsultationFee
      : tenant.defaultConsultationFee.toNumber();
  return {
    tenant_id: tenant.id,
    clinicName: tenant.name,
    slug: tenant.slug,
    address: tenant.address,
    phone: tenant.phone,
    slmcNumber: tenant.slmcNumber,
    defaultConsultationFee: fee,
    restrictAssistantRevenue: tenant.restrictAssistantRevenue,
    isActive: tenant.isActive,
    subscription: subscription
      ? {
          id: subscription.id,
          status: subscription.status,
          planId: subscription.planId,
          planCode: subscription.plan.code,
          planName: subscription.plan.name,
          currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
          trialEndsAt: subscription.trialEndsAt?.toISOString(),
          gracePeriodEndsAt: subscription.gracePeriodEndsAt?.toISOString(),
          suspendedAt: subscription.suspendedAt?.toISOString(),
        }
      : null,
    aggregates: {
      patientCount: tenant._count.patients,
      visitCount: tenant._count.visitRecords,
    },
  };
}

export { mapPlan, mapSubscription };
