import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma, QueueStatus, UserRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { mapBill } from '../billing/billing.mapper';
import type { AuditActor } from '../common/types/audit-actor';
import { PrismaService } from '../prisma/prisma.service';
import { mapQueueEntry } from '../queue/queue.mapper';
import { RegisterPatientDto } from './dto/register-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { mapPatient, mapVisitRecord } from './patients.mapper';

const ACTIVE_QUEUE_STATUSES: QueueStatus[] = [
  QueueStatus.WAITING,
  QueueStatus.IN_CONSULTATION,
  QueueStatus.READY_FOR_DISPENSING,
];

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private searchWhere(
    tenantId: string,
    query?: string,
    includeInactive = false,
  ): Prisma.PatientWhereInput {
    const normalized = query?.trim() ?? '';
    return {
      tenantId,
      ...(includeInactive ? {} : { isActive: true }),
      ...(normalized
        ? {
            OR: [
              { fullName: { contains: normalized, mode: 'insensitive' } },
              { phone: { contains: normalized, mode: 'insensitive' } },
              {
                clinicPatientCode: {
                  contains: normalized,
                  mode: 'insensitive',
                },
              },
              { nic: { contains: normalized, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async search(
    tenantId: string,
    query?: string,
    includeInactive = false,
  ) {
    const patients = await this.prisma.patient.findMany({
      where: this.searchWhere(tenantId, query, includeInactive),
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
      orderBy: { fullName: 'asc' },
      take: 50,
    });

    return patients.map(mapPatient);
  }

  async list(
    tenantId: string,
    input: {
      q?: string;
      page?: number;
      pageSize?: number;
      includeInactive?: boolean;
    },
  ) {
    const page = Math.max(1, input.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, input.pageSize ?? 20));
    const where = this.searchWhere(
      tenantId,
      input.q,
      Boolean(input.includeInactive),
    );

    const [total, patients] = await this.prisma.$transaction([
      this.prisma.patient.count({ where }),
      this.prisma.patient.findMany({
        where,
        include: {
          visitRecords: {
            orderBy: { visitDate: 'desc' },
            take: 5,
          },
        },
        orderBy: { fullName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: patients.map(mapPatient),
      total,
      page,
      pageSize,
    };
  }

  async getProfile(tenantId: string, patientId: string, actor?: AuditActor) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });

    if (!patient) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }

    const today = this.todayDateOnly();
    const [queueEntry, bills] = await Promise.all([
      this.prisma.queueEntry.findFirst({
        where: {
          tenantId,
          patientId,
          queueDate: today,
          status: { not: QueueStatus.CANCELLED },
        },
        include: {
          patient: {
            include: {
              visitRecords: { orderBy: { visitDate: 'desc' } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.bill.findMany({
        where: { tenantId, patientId },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.VIEW_PATIENT,
      entityType: 'Patient',
      entityId: patient.id,
      metadata: { operation: 'profile' },
      ipAddress: actor?.ipAddress,
    });

    return {
      patient: mapPatient(patient),
      todayQueueEntry: queueEntry ? mapQueueEntry(queueEntry) : null,
      recentBills: bills.map(mapBill),
    };
  }

  private todayDateOnly(): Date {
    const iso = new Date().toISOString().slice(0, 10);
    return new Date(`${iso}T00:00:00.000Z`);
  }

  async register(tenantId: string, dto: RegisterPatientDto, actor?: AuditActor) {
    const clinicPatientCode =
      dto.clinicPatientCode?.trim() ||
      (await this.nextClinicPatientCode(tenantId));

    const existingCode = await this.prisma.patient.findFirst({
      where: { tenantId, clinicPatientCode },
      select: { id: true },
    });
    if (existingCode) {
      throw new ConflictException(
        `Patient code '${clinicPatientCode}' already exists for this clinic`,
      );
    }

    if (dto.nic?.trim()) {
      const existingNic = await this.prisma.patient.findFirst({
        where: { tenantId, nic: dto.nic.trim() },
        select: { id: true },
      });
      if (existingNic) {
        throw new ConflictException(
          `A patient with NIC '${dto.nic.trim()}' already exists for this clinic`,
        );
      }
    }

    const patient = await this.prisma.patient.create({
      data: {
        tenantId,
        clinicPatientCode,
        fullName: dto.fullName.trim(),
        nic: dto.nic?.trim() || null,
        dob: dto.dob ? new Date(`${dto.dob}T00:00:00.000Z`) : null,
        age: dto.age,
        gender: dto.gender,
        phone: dto.phone.trim(),
        address: dto.address.trim(),
        allergies: dto.allergies.map((item) => item.trim()).filter(Boolean),
        chronicConditions: dto.chronicConditions
          .map((item) => item.trim())
          .filter(Boolean),
      },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.UPDATE_PATIENT,
      entityType: 'Patient',
      entityId: patient.id,
      metadata: { operation: 'create' },
      ipAddress: actor?.ipAddress,
    });

    return mapPatient(patient);
  }

  async update(
    tenantId: string,
    patientId: string,
    dto: UpdatePatientDto,
    actor?: AuditActor,
  ) {
    const existing = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }

    const isAssistant = actor?.role === UserRole.CLINIC_ASSISTANT;
    if (
      isAssistant &&
      (dto.allergies !== undefined || dto.chronicConditions !== undefined)
    ) {
      throw new ForbiddenException(
        'Assistants cannot update allergies or chronic conditions',
      );
    }

    if (dto.nic !== undefined && dto.nic !== null && dto.nic.trim()) {
      const conflict = await this.prisma.patient.findFirst({
        where: {
          tenantId,
          nic: dto.nic.trim(),
          NOT: { id: patientId },
        },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException(
          `A patient with NIC '${dto.nic.trim()}' already exists for this clinic`,
        );
      }
    }

    const patient = await this.prisma.patient.update({
      where: { id: patientId },
      data: {
        ...(dto.fullName !== undefined
          ? { fullName: dto.fullName.trim() }
          : {}),
        ...(dto.nic !== undefined
          ? { nic: dto.nic === null ? null : dto.nic.trim() || null }
          : {}),
        ...(dto.dob !== undefined
          ? {
              dob:
                dto.dob === null || dto.dob === ''
                  ? null
                  : new Date(`${dto.dob}T00:00:00.000Z`),
            }
          : {}),
        ...(dto.age !== undefined ? { age: dto.age } : {}),
        ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.allergies !== undefined
          ? {
              allergies: dto.allergies
                .map((item) => item.trim())
                .filter(Boolean),
            }
          : {}),
        ...(dto.chronicConditions !== undefined
          ? {
              chronicConditions: dto.chronicConditions
                .map((item) => item.trim())
                .filter(Boolean),
            }
          : {}),
      },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.UPDATE_PATIENT,
      entityType: 'Patient',
      entityId: patient.id,
      metadata: { operation: 'update', fields: Object.keys(dto) },
      ipAddress: actor?.ipAddress,
    });

    return mapPatient(patient);
  }

  async deactivate(tenantId: string, patientId: string, actor?: AuditActor) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      select: { id: true, isActive: true },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }
    if (!patient.isActive) {
      return this.getById(tenantId, patientId);
    }

    const today = this.todayDateOnly();
    const activeQueue = await this.prisma.queueEntry.findFirst({
      where: {
        tenantId,
        patientId,
        queueDate: today,
        status: { in: ACTIVE_QUEUE_STATUSES },
      },
      select: { id: true, tokenNumber: true, status: true },
    });
    if (activeQueue) {
      throw new BadRequestException(
        `Cannot archive patient while they are on today's queue (token ${activeQueue.tokenNumber}, ${activeQueue.status}). Cancel or complete that visit first.`,
      );
    }

    const updated = await this.prisma.patient.update({
      where: { id: patientId },
      data: { isActive: false },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.DEACTIVATE_PATIENT,
      entityType: 'Patient',
      entityId: updated.id,
      metadata: { operation: 'deactivate' },
      ipAddress: actor?.ipAddress,
    });

    return mapPatient(updated);
  }

  async activate(tenantId: string, patientId: string, actor?: AuditActor) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      select: { id: true, isActive: true },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }
    if (patient.isActive) {
      return this.getById(tenantId, patientId);
    }

    const updated = await this.prisma.patient.update({
      where: { id: patientId },
      data: { isActive: true },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.ACTIVATE_PATIENT,
      entityType: 'Patient',
      entityId: updated.id,
      metadata: { operation: 'activate' },
      ipAddress: actor?.ipAddress,
    });

    return mapPatient(updated);
  }

  async getById(tenantId: string, patientId: string, actor?: AuditActor) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      include: {
        visitRecords: {
          orderBy: { visitDate: 'desc' },
        },
      },
    });

    if (!patient) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.VIEW_PATIENT,
      entityType: 'Patient',
      entityId: patient.id,
      metadata: { operation: 'getById' },
      ipAddress: actor?.ipAddress,
    });

    return mapPatient(patient);
  }

  async getVisitHistory(
    tenantId: string,
    patientId: string,
    actor?: AuditActor,
  ) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      select: { id: true },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }

    const visits = await this.prisma.visitRecord.findMany({
      where: { tenantId, patientId },
      orderBy: { visitDate: 'desc' },
    });

    await this.audit.record({
      tenantId,
      actorUserId: actor?.userId,
      actorRole: actor?.role,
      action: AuditAction.VIEW_PATIENT,
      entityType: 'Patient',
      entityId: patientId,
      metadata: { operation: 'visitHistory', visitCount: visits.length },
      ipAddress: actor?.ipAddress,
    });

    return visits.map(mapVisitRecord);
  }

  private async nextClinicPatientCode(tenantId: string): Promise<string> {
    const count = await this.prisma.patient.count({ where: { tenantId } });
    return `SW-${1001 + count}`;
  }
}
