import { Patient, VisitRecord } from '@prisma/client';

type PatientWithVisits = Patient & { visitRecords?: VisitRecord[] };

type VitalsShape = {
  bp: string;
  pulse: number;
  weightKg: number;
  tempC: number;
  bloodSugar: string;
};

function toDateOnly(value: Date | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  return value.toISOString().slice(0, 10);
}

function parseVitals(value: unknown): VitalsShape {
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

export function mapVisitRecord(visit: VisitRecord) {
  return {
    id: visit.id,
    tenant_id: visit.tenantId,
    visitDate: toDateOnly(visit.visitDate) ?? '',
    chiefComplaint: visit.chiefComplaint,
    diagnosis: visit.diagnosis,
    additionalDiagnoses: visit.additionalDiagnoses ?? [],
    clinicalNotes: visit.clinicalNotes,
    vitals: parseVitals(visit.vitals),
    prescriptionsSummary: visit.prescriptionsSummary,
  };
}

export function mapPatient(patient: PatientWithVisits) {
  const visits = [...(patient.visitRecords ?? [])].sort((a, b) =>
    b.visitDate.getTime() - a.visitDate.getTime(),
  );

  return {
    id: patient.id,
    tenant_id: patient.tenantId,
    clinicPatientCode: patient.clinicPatientCode,
    fullName: patient.fullName,
    nic: patient.nic ?? undefined,
    dob: toDateOnly(patient.dob),
    age: patient.age,
    gender: patient.gender,
    phone: patient.phone,
    address: patient.address,
    allergies: patient.allergies,
    chronicConditions: patient.chronicConditions,
    isActive: patient.isActive,
    visitHistory: visits.map(mapVisitRecord),
  };
}
