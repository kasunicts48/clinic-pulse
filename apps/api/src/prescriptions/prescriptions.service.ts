import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePrescriptionTemplateDto } from './dto/create-prescription-template.dto';
import { UpdatePrescriptionTemplateDto } from './dto/update-prescription-template.dto';
import {
  mapPrescriptionItem,
  mapPrescriptionTemplate,
  materializeTemplateItems,
  parseTemplateItems,
  serializeTemplateItems,
} from './prescriptions.mapper';

@Injectable()
export class PrescriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listTemplates(tenantId: string) {
    const templates = await this.prisma.prescriptionTemplate.findMany({
      where: { tenantId },
      orderBy: [{ conditionTag: 'asc' }, { name: 'asc' }],
    });
    return templates.map(mapPrescriptionTemplate);
  }

  async getTemplate(tenantId: string, templateId: string) {
    const template = await this.findTemplateOrThrow(tenantId, templateId);
    return mapPrescriptionTemplate(template);
  }

  async createTemplate(tenantId: string, dto: CreatePrescriptionTemplateDto) {
    const template = await this.prisma.prescriptionTemplate.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        conditionTag: dto.conditionTag.trim(),
        defaultDiagnosis: dto.defaultDiagnosis.trim(),
        items: serializeTemplateItems(dto.items) as Prisma.InputJsonValue,
      },
    });
    return mapPrescriptionTemplate(template);
  }

  async updateTemplate(
    tenantId: string,
    templateId: string,
    dto: UpdatePrescriptionTemplateDto,
  ) {
    await this.findTemplateOrThrow(tenantId, templateId);
    const template = await this.prisma.prescriptionTemplate.update({
      where: { id: templateId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.conditionTag !== undefined
          ? { conditionTag: dto.conditionTag.trim() }
          : {}),
        ...(dto.defaultDiagnosis !== undefined
          ? { defaultDiagnosis: dto.defaultDiagnosis.trim() }
          : {}),
        ...(dto.items !== undefined
          ? {
              items: serializeTemplateItems(dto.items) as Prisma.InputJsonValue,
            }
          : {}),
      },
    });
    return mapPrescriptionTemplate(template);
  }

  async deleteTemplate(tenantId: string, templateId: string) {
    await this.findTemplateOrThrow(tenantId, templateId);
    await this.prisma.prescriptionTemplate.delete({ where: { id: templateId } });
    return { deleted: true, id: templateId };
  }

  async applyTemplate(tenantId: string, templateId: string) {
    const template = await this.findTemplateOrThrow(tenantId, templateId);
    const drafts = parseTemplateItems(template.items);
    return {
      templateId: template.id,
      name: template.name,
      diagnosis: template.defaultDiagnosis,
      items: materializeTemplateItems(tenantId, drafts),
    };
  }

  async listPrescriptionHistoryForPatient(
    tenantId: string,
    patientId: string,
    take = 10,
  ) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      select: { id: true },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${patientId}' was not found`);
    }

    const limit = Math.min(Math.max(take, 1), 20);
    const consultations = await this.prisma.consultation.findMany({
      where: {
        tenantId,
        patientId,
        prescriptionItems: { some: {} },
      },
      include: {
        prescriptionItems: {
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return consultations
      .filter((consultation) => consultation.prescriptionItems.length > 0)
      .map((consultation) => ({
        id: consultation.id,
        patientId,
        tenant_id: tenantId,
        visitDate: consultation.createdAt.toISOString().slice(0, 10),
        diagnosis: consultation.diagnosis,
        items: consultation.prescriptionItems.map((item) =>
          mapPrescriptionItem(item, tenantId),
        ),
      }));
  }

  async getLastPrescriptionForPatient(tenantId: string, patientId: string) {
    const history = await this.listPrescriptionHistoryForPatient(
      tenantId,
      patientId,
      1,
    );
    if (history[0]) {
      const latest = history[0];
      return {
        patientId: latest.patientId,
        tenant_id: latest.tenant_id,
        visitDate: latest.visitDate,
        diagnosis: latest.diagnosis,
        items: latest.items,
      };
    }

    const latestVisit = await this.prisma.visitRecord.findFirst({
      where: { tenantId, patientId },
      orderBy: { visitDate: 'desc' },
    });

    if (!latestVisit || latestVisit.prescriptionsSummary.length === 0) {
      return null;
    }

    const drafts = latestVisit.prescriptionsSummary.map((summary) => ({
      medicineName: summary.trim().split(/\s+/)[0] ?? summary,
      dosage: '1 tab',
      frequency: 'OD' as const,
      durationDays: 5,
      mealTiming: 'AFTER_MEAL' as const,
      dispenseSource: 'IN_HOUSE' as const,
      quantityToDispense: 10,
      instructions: `Repeated from ${latestVisit.visitDate
        .toISOString()
        .slice(0, 10)}: ${summary}`,
      genericName: undefined,
      strength: undefined,
      customFrequency: undefined,
    }));

    return {
      patientId,
      tenant_id: tenantId,
      visitDate: latestVisit.visitDate.toISOString().slice(0, 10),
      diagnosis: latestVisit.diagnosis,
      items: materializeTemplateItems(tenantId, drafts),
    };
  }

  private async findTemplateOrThrow(tenantId: string, templateId: string) {
    const template = await this.prisma.prescriptionTemplate.findFirst({
      where: { id: templateId, tenantId },
    });
    if (!template) {
      throw new NotFoundException(
        `Prescription template '${templateId}' was not found`,
      );
    }
    return template;
  }
}
