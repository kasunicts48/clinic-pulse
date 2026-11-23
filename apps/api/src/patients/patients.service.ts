import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuditActor } from '../common/types/audit-actor';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterPatientDto } from './dto/register-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { mapPatient, mapVisitRecord } from './patients.mapper';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async search(tenantId: string, query?: string) {
    const normalized = query?.trim() ?? '';
    const where: Prisma.PatientWhereInput = {
      tenantId,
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

    const patients = await this.prisma.patient.findMany({
      where,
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
