import { Patient, QueueEntry, VisitRecord } from '@prisma/client';
import { mapPatient } from '../patients/patients.mapper';
import { VitalsDto } from './dto/vitals.dto';

type QueueEntryWithPatient = QueueEntry & {
  patient: Patient & { visitRecords?: VisitRecord[] };
};

function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function parseVitals(value: unknown): VitalsDto {
  if (!value || typeof value !== 'object') {
    return { bp: '', pulse: 0, weightKg: 0, tempC: 0, bloodSugar: '' };
  }
  const raw = value as Record<string, unknown>;
  return {
    bp: typeof raw.bp === 'string' ? raw.bp : '',
    pulse: typeof raw.pulse === 'number' ? raw.pulse : Number(raw.pulse ?? 0) || 0,
    weightKg:
      typeof raw.weightKg === 'number'
        ? raw.weightKg
        : Number(raw.weightKg ?? 0) || 0,
    tempC:
      typeof raw.tempC === 'number' ? raw.tempC : Number(raw.tempC ?? 0) || 0,
    bloodSugar: typeof raw.bloodSugar === 'string' ? raw.bloodSugar : '',
  };
}

export function emptyVitals(): VitalsDto {
  return { bp: '', pulse: 0, weightKg: 0, tempC: 0, bloodSugar: '' };
}

export function mapQueueEntry(entry: QueueEntryWithPatient) {
  return {
    id: entry.id,
    tenant_id: entry.tenantId,
    patientId: entry.patientId,
    patient: mapPatient(entry.patient),
    queueDate: toDateOnly(entry.queueDate),
    tokenNumber: entry.tokenNumber,
    visitType: entry.visitType,
    status: entry.status,
    vitals: parseVitals(entry.vitals),
    createdAt: entry.createdAt.toISOString(),
  };
}

export function mapClinicProfile(tenant: {
  id: string;
  name: string;
  address: string;
  phone: string;
  slmcNumber: string;
  defaultConsultationFee: { toNumber(): number } | number;
}) {
  const fee =
    typeof tenant.defaultConsultationFee === 'number'
      ? tenant.defaultConsultationFee
      : tenant.defaultConsultationFee.toNumber();

  return {
    id: tenant.id,
    tenant_id: tenant.id,
    name: tenant.name,
    address: tenant.address,
    phone: tenant.phone,
    slmcNumber: tenant.slmcNumber,
    defaultConsultationFee: fee,
  };
}
