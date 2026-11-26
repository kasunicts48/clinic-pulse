import { BadRequestException, NotFoundException } from '@nestjs/common';
import { QueueStatus } from '@prisma/client';
import { QueueService } from './queue.service';

describe('QueueService status transitions', () => {
  const tenantId = 'tenant_1';
  const queueEntryId = 'queue_1';
  const patientId = 'patient_1';

  const baseEntryRow = {
    id: queueEntryId,
    tenantId,
    patientId,
    queueDate: new Date('2026-11-26T00:00:00.000Z'),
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
  }) {
    let currentStatus: QueueStatus = QueueStatus.WAITING;
    const consultation =
      overrides && 'consultation' in overrides
        ? overrides.consultation
        : null;

    const prisma = {
      queueEntry: {
        findFirst: jest.fn(async ({ select }: { select?: { id?: boolean } }) => {
          if (select?.id) {
            return { id: queueEntryId };
          }
          return null;
        }),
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

    // Finalize consultation normally sets READY_FOR_DISPENSING; board/API may also set it.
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

  it('rejects READY_FOR_DISPENSING → IN_CONSULTATION after consultation is finalized', async () => {
    const { service, prisma } = createService({
      consultation: {
        id: 'consult_1',
        finalizedAt: new Date('2026-11-26T09:00:00.000Z'),
      },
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
