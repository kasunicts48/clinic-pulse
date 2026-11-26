import { Consultation, PrescriptionItem } from '@prisma/client';
import { mapPrescriptionItem } from '../prescriptions/prescriptions.mapper';

type ConsultationWithItems = Consultation & {
  prescriptionItems: PrescriptionItem[];
};

function parseVitals(value: unknown) {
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

export function mapConsultation(consultation: ConsultationWithItems) {
  return {
    id: consultation.id,
    tenant_id: consultation.tenantId,
    queueEntryId: consultation.queueEntryId,
    patientId: consultation.patientId,
    doctorName: consultation.doctorName,
    slmcNumber: consultation.slmcNumber,
    createdAt: consultation.createdAt.toISOString(),
    chiefComplaint: consultation.chiefComplaint,
    examinationNotes: consultation.examinationNotes,
    diagnosis: consultation.diagnosis,
    additionalDiagnoses: consultation.additionalDiagnoses ?? [],
    vitals: parseVitals(consultation.vitals),
    items: consultation.prescriptionItems
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => mapPrescriptionItem(item, consultation.tenantId)),
    advice: consultation.advice ?? undefined,
    followUpDate: consultation.followUpDate
      ? consultation.followUpDate.toISOString().slice(0, 10)
      : undefined,
  };
}
