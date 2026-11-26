import { BadRequestException, NotFoundException } from '@nestjs/common';
import { QueueStatus } from '@prisma/client';
import { QueueService } from './queue.service';

describe('QueueService status transitions', () => {
  const tenantId = 'tenant_1';
  const queueEntryId = 'queue_1';
  const patientId = 'patient_1';
  const queueDate = new Date('2026-11-26T00:00:00.000Z');

  const baseEntryRow = {
    id: queueEntryId,
    tenantId,
    patientId,
    queueDate,
    tokenNumber: 'T-01',
    visitType: 'WALK_IN' as const,
    status: QueueStatus.WAITING,
    vitals: {
      bp: '',
      pulse: 0,
      weightKg: 0,
      tempC: 0,
      bloodSugar: '',
    },
    createdAt: new Date('2026-11-26T08:00:00.000Z'),
    updatedAt: new Date('2026-11-26T08:00:00.000Z'),
    patient: {
      id: patientId,
      tenantId,
      clinicPatientCode: 'CP-001',
      fullName: 'Test Patient',
      nic: null,
      age: 30,
      dateOfBirth: null,
      gender: 'MALE' as const,
      phone: '0770000000',
      address: 'Colombo',
      allergies: [],
      chronicConditions: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      visitRecords: [],
    },
  };

  function createService(overrides?: {
    consultation?: { id: string; finalizedAt: Date | null } | null;
    otherInConsultation?: { id: string; tokenNumber: string } | null;
    entryStatus?: QueueStatus;
  }) {
    let currentStatus: QueueStatus =
      overrides?.entryStatus ?? QueueStatus.WAITING;
    const consultation =
      overrides && 'consultation' in overrides
        ? overrides.consultation
        : null;
    const otherInConsultation =
      overrides && 'otherInConsultation' in overrides
        ? overrides.otherInConsultation
        : null;

    const prisma = {
      queueEntry: {
        findFirst: jest.fn(
          async (args?: {
            where?: {
              status?: QueueStatus;
              id?: string | { not?: string };
            };
            select?: Record<string, boolean>;
          }) => {
            const where = args?.where;
            const isOtherActiveLookup =
              where?.status === QueueStatus.IN_CONSULTATION &&
              typeof where.id === 'object' &&
              where.id?.not !== undefined;

            if (isOtherActiveLookup) {
              return otherInConsultation;
            }

            if (where?.id === 'missing' || where?.id === undefined) {
              // not found path handled by returning null when id is missing string
            }

            return {
              id: queueEntryId,
              queueDate,
              status: currentStatus,
            };
          },
        ),
        update: jest.fn(async ({ data }: { data: { status: QueueStatus } }) => {
          currentStatus = data.status;
          return {
            ...baseEntryRow,
            status: currentStatus,
          };
        }),
      },
      consultation: {
        findFirst: jest.fn(async () => consultation),
      },
    };

    const service = new QueueService(prisma as never);
    return { service, prisma, getStatus: () => currentStatus };
  }

  it('allows WAITING → IN_CONSULTATION when no finalized consultation exists', async () => {
    const { service, prisma } = createService({ consultation: null });

    const result = await service.updateStatus(
      tenantId,
      queueEntryId,
      QueueStatus.IN_CONSULTATION,
    );

    expect(result.status).toBe(QueueStatus.IN_CONSULTATION);
    expect(prisma.consultation.findFirst).toHaveBeenCalled();
    expect(prisma.queueEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: QueueStatus.IN_CONSULTATION },
      }),
    );
  });

  it('supports WAITING → IN_CONSULTATION → READY_FOR_DISPENSING → COMPLETED', async () => {
    const { service, prisma, getStatus } = createService({
      consultation: null,
    });

    await service.updateStatus(
      tenantId,
      queueEntryId,
      QueueStatus.IN_CONSULTATION,
    );
    expect(getStatus()).toBe(QueueStatus.IN_CONSULTATION);

    await service.updateStatus(
      tenantId,
      queueEntryId,
      QueueStatus.READY_FOR_DISPENSING,
    );
    expect(getStatus()).toBe(QueueStatus.READY_FOR_DISPENSING);

    await service.updateStatus(tenantId, queueEntryId, QueueStatus.COMPLETED);
    expect(getStatus()).toBe(QueueStatus.COMPLETED);
    expect(prisma.queueEntry.update).toHaveBeenCalledTimes(3);
  });

  it('rejects a second IN_CONSULTATION for the same clinic/day', async () => {
    const { service, prisma } = createService({
      consultation: null,
      otherInConsultation: { id: 'queue_other', tokenNumber: 'T-02' },
    });

    await expect(
      service.updateStatus(
        tenantId,
        queueEntryId,
        QueueStatus.IN_CONSULTATION,
      ),
    ).rejects.toThrow(/Finish or park the current consultation first/i);

    expect(prisma.queueEntry.update).not.toHaveBeenCalled();
  });

  it('allows re-asserting IN_CONSULTATION for the same active visit', async () => {
    const { service, prisma } = createService({
      consultation: null,
      entryStatus: QueueStatus.IN_CONSULTATION,
      otherInConsultation: { id: 'queue_other', tokenNumber: 'T-02' },
    });

    const result = await service.updateStatus(
      tenantId,
      queueEntryId,
      QueueStatus.IN_CONSULTATION,
    );

    expect(result.status).toBe(QueueStatus.IN_CONSULTATION);
    expect(prisma.queueEntry.update).toHaveBeenCalled();
  });

  it('rejects READY_FOR_DISPENSING → IN_CONSULTATION after consultation is finalized', async () => {
    const { service, prisma } = createService({
      consultation: {
        id: 'consult_1',
        finalizedAt: new Date('2026-11-26T09:00:00.000Z'),
      },
      entryStatus: QueueStatus.READY_FOR_DISPENSING,
    });

    await expect(
      service.updateStatus(
        tenantId,
        queueEntryId,
        QueueStatus.IN_CONSULTATION,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.queueEntry.update).not.toHaveBeenCalled();
  });

  it('rejects COMPLETED → IN_CONSULTATION after consultation is finalized', async () => {
    const { service, prisma } = createService({
      consultation: {
        id: 'consult_1',
        finalizedAt: new Date('2026-11-26T09:00:00.000Z'),
      },
      entryStatus: QueueStatus.COMPLETED,
    });

    await expect(
      service.updateStatus(
        tenantId,
        queueEntryId,
        QueueStatus.IN_CONSULTATION,
      ),
    ).rejects.toThrow(/finalized consultation/i);

    expect(prisma.queueEntry.update).not.toHaveBeenCalled();
  });

  it('allows IN_CONSULTATION when a draft consultation exists but is not finalized', async () => {
    const { service } = createService({
      consultation: { id: 'consult_draft', finalizedAt: null },
    });

    const result = await service.updateStatus(
      tenantId,
      queueEntryId,
      QueueStatus.IN_CONSULTATION,
    );

    expect(result.status).toBe(QueueStatus.IN_CONSULTATION);
  });

  it('throws NotFound when queue entry is missing', async () => {
    const prisma = {
      queueEntry: {
        findFirst: jest.fn(async () => null),
        update: jest.fn(),
      },
      consultation: {
        findFirst: jest.fn(),
      },
    };
    const service = new QueueService(prisma as never);

    await expect(
      service.updateStatus(
        tenantId,
        'missing',
        QueueStatus.IN_CONSULTATION,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
