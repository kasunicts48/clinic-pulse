import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma, QueueStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuditActor } from '../common/types/audit-actor';
import {
  FOLLOW_UP_DATE_MUST_BE_FUTURE,
  tomorrowLocalDateOnly,
} from '../common/utils/date-only';
import { PrismaService } from '../prisma/prisma.service';
import { PrescriptionItemDto } from '../prescriptions/dto/prescription-item.dto';
import { mapConsultation } from './consultations.mapper';
import { SaveConsultationDto } from './dto/save-consultation.dto';

@Injectable()
export class ConsultationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getById(tenantId: string, consultationId: string) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { id: consultationId, tenantId },
      include: {
        prescriptionItems: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!consultation) {
      throw new NotFoundException(
        `Consultation '${consultationId}' was not found`,
      );
    }
    return mapConsultation(consultation);
  }

  async getByQueueEntry(tenantId: string, queueEntryId: string) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { tenantId, queueEntryId },
      include: {
        prescriptionItems: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!consultation) {
      throw new NotFoundException(
        `Consultation for queue entry '${queueEntryId}' was not found`,
      );
    }
    return mapConsultation(consultation);
  }

  async save(
    tenantId: string,
    dto: SaveConsultationDto,
    doctorUserId?: string,
    actor?: AuditActor,
  ) {
    const queueEntry = await this.prisma.queueEntry.findFirst({
      where: { id: dto.queueEntryId, tenantId },
      include: { patient: true },
    });
    if (!queueEntry) {
      throw new NotFoundException(
        `Queue entry '${dto.queueEntryId}' was not found`,
      );
    }
    if (queueEntry.patientId !== dto.patientId) {
      throw new BadRequestException(
        'patientId does not match the queue entry patient',
      );
    }

    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, tenantId },
      select: { id: true },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${dto.patientId}' was not found`);
    }

    if (dto.followUpDate && dto.followUpDate < tomorrowLocalDateOnly()) {
      throw new BadRequestException(FOLLOW_UP_DATE_MUST_BE_FUTURE);
    }

    const vitalsJson = this.toJsonVitals(dto.vitals);
    const followUpDate = dto.followUpDate
      ? new Date(`${dto.followUpDate}T00:00:00.000Z`)
      : null;
    const now = new Date();
    const primaryDiagnosis = dto.diagnosis.trim();
    const additionalDiagnoses = this.normalizeAdditionalDiagnoses(
      dto.additionalDiagnoses,
      primaryDiagnosis,
    );
    const summary = dto.items.map((item) =>
      [item.medicineName, item.strength, item.frequency, item.dispenseSource]
        .filter(Boolean)
        .join(' '),
    );

    const consultation = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.consultation.findFirst({
        where: { tenantId, queueEntryId: dto.queueEntryId },
        select: { id: true },
      });

      const consultationRecord = existing
        ? await tx.consultation.update({
            where: { id: existing.id },
            data: {
              doctorUserId: doctorUserId ?? null,
              doctorName: dto.doctorName.trim(),
              slmcNumber: dto.slmcNumber.trim(),
              chiefComplaint: dto.chiefComplaint.trim(),
              examinationNotes: dto.examinationNotes.trim(),
              diagnosis: primaryDiagnosis,
              additionalDiagnoses,
              vitals: vitalsJson,
              advice: dto.advice?.trim() || null,
              followUpDate,
              finalizedAt: now,
            },
          })
        : await tx.consultation.create({
            data: {
              tenantId,
              queueEntryId: dto.queueEntryId,
              patientId: dto.patientId,
              doctorUserId: doctorUserId ?? null,
              doctorName: dto.doctorName.trim(),
              slmcNumber: dto.slmcNumber.trim(),
              chiefComplaint: dto.chiefComplaint.trim(),
              examinationNotes: dto.examinationNotes.trim(),
              diagnosis: primaryDiagnosis,
              additionalDiagnoses,
              vitals: vitalsJson,
              advice: dto.advice?.trim() || null,
              followUpDate,
              finalizedAt: now,
            },
          });

      await tx.prescriptionItem.deleteMany({
        where: { tenantId, consultationId: consultationRecord.id },
      });

      if (dto.items.length > 0) {
        await tx.prescriptionItem.createMany({
          data: dto.items.map((item, index) =>
            this.toPrescriptionCreateData(
              tenantId,
              consultationRecord.id,
              item,
              index,
            ),
          ),
        });
      }

      const existingVisit = await tx.visitRecord.findFirst({
        where: { tenantId, queueEntryId: dto.queueEntryId },
        select: { id: true },
      });

      if (existingVisit) {
        await tx.visitRecord.update({
          where: { id: existingVisit.id },
          data: {
            consultationId: consultationRecord.id,
            visitDate: now,
            chiefComplaint: dto.chiefComplaint.trim(),
            diagnosis: primaryDiagnosis,
            additionalDiagnoses,
            clinicalNotes: dto.examinationNotes.trim(),
            vitals: vitalsJson,
            prescriptionsSummary: summary,
          },
        });
      } else {
        await tx.visitRecord.create({
          data: {
            tenantId,
            patientId: dto.patientId,
            queueEntryId: dto.queueEntryId,
            consultationId: consultationRecord.id,
            visitDate: now,
            chiefComplaint: dto.chiefComplaint.trim(),
            diagnosis: primaryDiagnosis,
            additionalDiagnoses,
            clinicalNotes: dto.examinationNotes.trim(),
            vitals: vitalsJson,
            prescriptionsSummary: summary,
          },
        });
      }

      await tx.queueEntry.update({
        where: { id: dto.queueEntryId },
        data: { status: QueueStatus.READY_FOR_DISPENSING },
      });

      return tx.consultation.findFirstOrThrow({
        where: { id: consultationRecord.id, tenantId },
        include: {
          prescriptionItems: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      });
    });

    if (dto.items.length > 0) {
      await this.audit.record({
        tenantId,
        actorUserId: actor?.userId ?? doctorUserId,
        actorRole: actor?.role,
        action: AuditAction.CREATE_PRESCRIPTION,
        entityType: 'Consultation',
        entityId: consultation.id,
        metadata: {
          patientId: dto.patientId,
          itemCount: dto.items.length,
        },
        ipAddress: actor?.ipAddress,
      });
    }

    return mapConsultation(consultation);
  }

  private toPrescriptionCreateData(
    tenantId: string,
    consultationId: string,
    item: PrescriptionItemDto,
    sortOrder: number,
  ) {
    return {
      tenantId,
      consultationId,
      medicineName: item.medicineName.trim(),
      genericName: item.genericName?.trim() || null,
      strength: item.strength?.trim() || null,
      dosage: item.dosage.trim(),
      frequency: item.frequency,
      customFrequency: item.customFrequency?.trim() || null,
      durationDays: item.durationDays,
      mealTiming: item.mealTiming,
      dispenseSource: item.dispenseSource,
      quantityToDispense: item.quantityToDispense,
      instructions: item.instructions?.trim() || null,
      sortOrder,
    };
  }

  private normalizeAdditionalDiagnoses(
    values: string[] | undefined,
    primaryDiagnosis: string,
  ): string[] {
    if (!values?.length) {
      return [];
    }
    const primaryKey = primaryDiagnosis.toLowerCase();
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of values) {
      const trimmed = raw.trim();
      if (!trimmed) {
        continue;
      }
      const key = trimmed.toLowerCase();
      if (key === primaryKey || seen.has(key)) {
        continue;
      }
      seen.add(key);
      result.push(trimmed);
      if (result.length >= 12) {
        break;
      }
    }
    return result;
  }

  private toJsonVitals(vitals: SaveConsultationDto['vitals']): Prisma.InputJsonObject {
    return {
      bp: vitals.bp,
      pulse: vitals.pulse,
      weightKg: vitals.weightKg,
      tempC: vitals.tempC,
      bloodSugar: vitals.bloodSugar,
    };
  }
}
