import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, QueueStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddToQueueDto } from './dto/add-to-queue.dto';
import { VitalsDto } from './dto/vitals.dto';
import { sortQueueEntriesByPriority } from './queue-order';
import {
  emptyVitals,
  mapClinicProfile,
  mapQueueEntry,
} from './queue.mapper';

@Injectable()
export class QueueService {
  constructor(private readonly prisma: PrismaService) {}

  async getClinicProfile(tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, isActive: true },
    });
    if (!tenant) {
      throw new NotFoundException(
        `Clinic profile not found for tenant '${tenantId}'`,
      );
    }
    return mapClinicProfile(tenant);
  }

  async getTodayQueue(tenantId: string) {
    const today = this.todayDateOnly();
    const entries = await this.prisma.queueEntry.findMany({
      where: {
        tenantId,
        queueDate: today,
      },
      include: {
        patient: {
          include: {
            visitRecords: {
              orderBy: { visitDate: 'desc' },
            },
          },
        },
      },
      // Fetch scoped to tenant + today; priority sort applied in memory.
      orderBy: [{ createdAt: 'asc' }],
    });

    return sortQueueEntriesByPriority(entries.map(mapQueueEntry));
  }

  async addToQueue(tenantId: string, dto: AddToQueueDto) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, tenantId },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${dto.patientId}' was not found`);
    }

    const today = this.todayDateOnly();
    const activeStatuses: Prisma.EnumQueueStatusFilter['in'] = [
      'WAITING',
      'IN_CONSULTATION',
      'READY_FOR_DISPENSING',
    ];

    const existingActive = await this.prisma.queueEntry.findFirst({
      where: {
        tenantId,
        patientId: patient.id,
        queueDate: today,
        status: { in: activeStatuses },
      },
      select: { id: true, tokenNumber: true },
    });
    if (existingActive) {
      throw new BadRequestException(
        `Patient is already in today's queue as ${existingActive.tokenNumber}`,
      );
    }

    const tokenNumber = await this.nextTokenNumber(tenantId, today);
    const vitals = this.toJsonVitals(dto.vitals ?? emptyVitals());

    const entry = await this.prisma.queueEntry.create({
      data: {
        tenantId,
        patientId: patient.id,
        queueDate: today,
        tokenNumber,
        visitType: dto.visitType,
        status: 'WAITING',
        vitals,
      },
      include: {
        patient: {
          include: {
            visitRecords: {
              orderBy: { visitDate: 'desc' },
            },
          },
        },
      },
    });

    return mapQueueEntry(entry);
  }

  async updateStatus(
    tenantId: string,
    queueEntryId: string,
    status: QueueStatus,
  ) {
    const entry = await this.findQueueEntryOrThrow(tenantId, queueEntryId);

    if (status === QueueStatus.IN_CONSULTATION) {
      await this.assertCanEnterConsultation(tenantId, entry);
    }

    const updated = await this.prisma.queueEntry.update({
      where: { id: entry.id },
      data: { status },
      include: {
        patient: {
          include: {
            visitRecords: {
              orderBy: { visitDate: 'desc' },
            },
          },
        },
      },
    });
    return mapQueueEntry(updated);
  }

  /**
   * Once a visit has a finalized consultation, it must not return to
   * IN_CONSULTATION (that clears/breaks dispensing). Staff should add a
   * new queue entry for a new visit.
   *
   * Also enforces a single IN_CONSULTATION visit per clinic/day.
   */
  private async assertCanEnterConsultation(
    tenantId: string,
    entry: { id: string; queueDate: Date; status: QueueStatus },
  ) {
    const consultation = await this.prisma.consultation.findFirst({
      where: { tenantId, queueEntryId: entry.id },
      select: { id: true, finalizedAt: true },
    });

    if (consultation?.finalizedAt) {
      throw new BadRequestException(
        'This visit already has a finalized consultation. Add the patient to the queue again for a new visit.',
      );
    }

    // Idempotent re-assert for the same visit is allowed.
    if (entry.status === QueueStatus.IN_CONSULTATION) {
      return;
    }

    const otherActive = await this.prisma.queueEntry.findFirst({
      where: {
        tenantId,
        queueDate: entry.queueDate,
        status: QueueStatus.IN_CONSULTATION,
        id: { not: entry.id },
      },
      select: { id: true, tokenNumber: true },
    });

    if (otherActive) {
      throw new BadRequestException(
        'Finish or park the current consultation first.',
      );
    }
  }

  async updateVitals(
    tenantId: string,
    queueEntryId: string,
    vitals: VitalsDto,
  ) {
    await this.findQueueEntryOrThrow(tenantId, queueEntryId);
    const updated = await this.prisma.queueEntry.update({
      where: { id: queueEntryId },
      data: { vitals: this.toJsonVitals(vitals) },
      include: {
        patient: {
          include: {
            visitRecords: {
              orderBy: { visitDate: 'desc' },
            },
          },
        },
      },
    });
    return mapQueueEntry(updated);
  }

  private toJsonVitals(vitals: VitalsDto): Prisma.InputJsonObject {
    return {
      bp: vitals.bp,
      pulse: vitals.pulse,
      weightKg: vitals.weightKg,
      tempC: vitals.tempC,
      bloodSugar: vitals.bloodSugar,
    };
  }

  private async findQueueEntryOrThrow(tenantId: string, queueEntryId: string) {
    const entry = await this.prisma.queueEntry.findFirst({
      where: { id: queueEntryId, tenantId },
      select: { id: true, queueDate: true, status: true },
    });
    if (!entry) {
      throw new NotFoundException(
        `Queue entry '${queueEntryId}' was not found`,
      );
    }
    return entry;
  }

  private async nextTokenNumber(
    tenantId: string,
    queueDate: Date,
  ): Promise<string> {
    const count = await this.prisma.queueEntry.count({
      where: { tenantId, queueDate },
    });
    return `T-${String(count + 1).padStart(2, '0')}`;
  }

  private todayDateOnly(): Date {
    const iso = new Date().toISOString().slice(0, 10);
    return new Date(`${iso}T00:00:00.000Z`);
  }
}
