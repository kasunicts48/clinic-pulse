import {
  DispenseSource,
  MealTiming,
  PrescriptionFrequency,
  PrescriptionItem,
  PrescriptionTemplate,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrescriptionItemDto } from './dto/prescription-item.dto';

export type TemplateItemDraft = {
  medicineName: string;
  genericName?: string;
  strength?: string;
  dosage: string;
  frequency: PrescriptionFrequency;
  customFrequency?: string;
  durationDays: number;
  mealTiming: MealTiming;
  dispenseSource: DispenseSource;
  quantityToDispense: number;
  instructions?: string;
};

export function mapPrescriptionItem(
  item: PrescriptionItem,
  tenantId: string,
) {
  return {
    id: item.id,
    tenant_id: tenantId,
    medicineName: item.medicineName,
    genericName: item.genericName ?? undefined,
    strength: item.strength ?? undefined,
    dosage: item.dosage,
    frequency: item.frequency,
    customFrequency: item.customFrequency ?? undefined,
    durationDays: item.durationDays,
    mealTiming: item.mealTiming,
    dispenseSource: item.dispenseSource,
    quantityToDispense: item.quantityToDispense,
    instructions: item.instructions ?? undefined,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function parseTemplateItems(raw: unknown): TemplateItemDraft[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.map((entry) => {
    const item = isRecord(entry) ? entry : {};
    return {
      medicineName:
        typeof item.medicineName === 'string' ? item.medicineName : 'Unknown',
      genericName:
        typeof item.genericName === 'string' ? item.genericName : undefined,
      strength: typeof item.strength === 'string' ? item.strength : undefined,
      dosage: typeof item.dosage === 'string' ? item.dosage : '1',
      frequency: asEnum(
        item.frequency,
        Object.values(PrescriptionFrequency),
        PrescriptionFrequency.OD,
      ),
      customFrequency:
        typeof item.customFrequency === 'string'
          ? item.customFrequency
          : undefined,
      durationDays:
        typeof item.durationDays === 'number' ? item.durationDays : 5,
      mealTiming: asEnum(
        item.mealTiming,
        Object.values(MealTiming),
        MealTiming.AFTER_MEAL,
      ),
      dispenseSource: asEnum(
        item.dispenseSource,
        Object.values(DispenseSource),
        DispenseSource.IN_HOUSE,
      ),
      quantityToDispense:
        typeof item.quantityToDispense === 'number'
          ? item.quantityToDispense
          : 1,
      instructions:
        typeof item.instructions === 'string' ? item.instructions : undefined,
    };
  });
}

export function serializeTemplateItems(items: PrescriptionItemDto[]) {
  return items.map((item) => ({
    medicineName: item.medicineName.trim(),
    genericName: item.genericName?.trim() || undefined,
    strength: item.strength?.trim() || undefined,
    dosage: item.dosage.trim(),
    frequency: item.frequency,
    customFrequency: item.customFrequency?.trim() || undefined,
    durationDays: item.durationDays,
    mealTiming: item.mealTiming,
    dispenseSource: item.dispenseSource,
    quantityToDispense: item.quantityToDispense,
    instructions: item.instructions?.trim() || undefined,
  }));
}

export function mapPrescriptionTemplate(template: PrescriptionTemplate) {
  return {
    id: template.id,
    tenant_id: template.tenantId,
    name: template.name,
    conditionTag: template.conditionTag,
    defaultDiagnosis: template.defaultDiagnosis,
    items: parseTemplateItems(template.items),
  };
}

export function materializeTemplateItems(
  tenantId: string,
  drafts: TemplateItemDraft[],
) {
  return drafts.map((draft) => ({
    ...draft,
    id: randomUUID(),
    tenant_id: tenantId,
  }));
}
