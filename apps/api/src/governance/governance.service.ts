import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, UserRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildCombinedCsv,
  buildPrintableHtml,
  buildSimplePdf,
  toCsv,
} from './governance.export';

export type ExportFormat = 'csv' | 'html' | 'pdf';

@Injectable()
export class GovernanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async exportTenantData(
    tenantId: string,
    format: ExportFormat,
    actor: { userId?: string; role?: UserRole; ipAddress?: string },
  ) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant '${tenantId}' was not found`);
    }

    const [patients, visits, inventory, bills] = await Promise.all([
      this.prisma.patient.findMany({
        where: { tenantId },
        orderBy: { fullName: 'asc' },
      }),
      this.prisma.visitRecord.findMany({
        where: { tenantId },
        orderBy: { visitDate: 'desc' },
      }),
      this.prisma.inventoryItem.findMany({
        where: { tenantId },
        orderBy: [{ brandName: 'asc' }, { batchNumber: 'asc' }],
      }),
      this.prisma.bill.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const generatedAt = new Date().toISOString();
    const stamp = generatedAt.slice(0, 10);

    const patientRows = patients.map((p) => ({
      id: p.id,
      clinicPatientCode: p.clinicPatientCode,
      fullName: p.fullName,
      nic: p.nic ?? '',
      dob: p.dob ? p.dob.toISOString().slice(0, 10) : '',
      age: p.age,
      gender: p.gender,
      phone: p.phone,
      address: p.address,
      allergies: p.allergies,
      chronicConditions: p.chronicConditions,
      createdAt: p.createdAt.toISOString(),
    }));

    const visitRows = visits.map((v) => ({
      id: v.id,
      patientId: v.patientId,
      visitDate: v.visitDate.toISOString().slice(0, 10),
      chiefComplaint: v.chiefComplaint,
      diagnosis: v.diagnosis,
      additionalDiagnoses: v.additionalDiagnoses ?? [],
      clinicalNotes: v.clinicalNotes,
      prescriptionsSummary: v.prescriptionsSummary,
      createdAt: v.createdAt.toISOString(),
    }));

    const inventoryRows = inventory.map((i) => ({
      id: i.id,
      genericName: i.genericName,
      brandName: i.brandName,
      strength: i.strength,
      dosageForm: i.dosageForm,
      batchNumber: i.batchNumber,
      expiryDate: i.expiryDate.toISOString().slice(0, 10),
      packUnit: i.packUnit,
      looseUnit: i.looseUnit,
      looseUnitsPerPack: i.looseUnitsPerPack,
      packQuantity: i.packQuantity,
      looseStockQuantity: i.looseStockQuantity,
      reorderLevelLoose: i.reorderLevelLoose,
      unitCostPerLoose: Number(i.unitCostPerLoose),
      sellingPricePerLoose: Number(i.sellingPricePerLoose),
    }));

    const billRows = bills.map((b) => ({
      id: b.id,
      patientId: b.patientId,
      consultationId: b.consultationId,
      consultationFee: Number(b.consultationFee),
      procedureCharges: Number(b.procedureCharges),
      medicineSubtotal: Number(b.medicineSubtotal),
      totalAmount: Number(b.totalAmount),
      paymentStatus: b.paymentStatus,
      paymentMode: b.paymentMode,
      paidAmount: Number(b.paidAmount),
      createdAt: b.createdAt.toISOString(),
    }));

    await this.audit.record({
      tenantId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: AuditAction.EXPORT_DATA,
      entityType: 'Tenant',
      entityId: tenantId,
      metadata: {
        format,
        patientCount: patients.length,
        visitCount: visits.length,
        inventoryCount: inventory.length,
        billCount: bills.length,
      },
      ipAddress: actor.ipAddress,
    });

    if (format === 'csv') {
      const csv = buildCombinedCsv([
        {
          name: 'patients',
          csv: toCsv(
            [
              'id',
              'clinicPatientCode',
              'fullName',
              'nic',
              'dob',
              'age',
              'gender',
              'phone',
              'address',
              'allergies',
              'chronicConditions',
              'createdAt',
            ],
            patientRows,
          ),
        },
        {
          name: 'visits',
          csv: toCsv(
            [
              'id',
              'patientId',
              'visitDate',
              'chiefComplaint',
              'diagnosis',
              'clinicalNotes',
              'prescriptionsSummary',
              'createdAt',
            ],
            visitRows,
          ),
        },
        {
          name: 'inventory',
          csv: toCsv(
            [
              'id',
              'genericName',
              'brandName',
              'strength',
              'dosageForm',
              'batchNumber',
              'expiryDate',
              'packUnit',
              'looseUnit',
              'looseUnitsPerPack',
              'packQuantity',
              'looseStockQuantity',
              'reorderLevelLoose',
              'unitCostPerLoose',
              'sellingPricePerLoose',
            ],
            inventoryRows,
          ),
        },
        {
          name: 'billing',
          csv: toCsv(
            [
              'id',
              'patientId',
              'consultationId',
              'consultationFee',
              'procedureCharges',
              'medicineSubtotal',
              'totalAmount',
              'paymentStatus',
              'paymentMode',
              'paidAmount',
              'createdAt',
            ],
            billRows,
          ),
        },
      ]);
      return {
        filename: `clinicpulse-export-${stamp}.csv`,
        contentType: 'text/csv; charset=utf-8',
        body: Buffer.from(csv, 'utf8'),
      };
    }

    const htmlSections = [
      {
        title: 'Patients',
        headers: [
          'Code',
          'Name',
          'NIC',
          'Phone',
          'Allergies',
          'Chronic',
        ],
        rows: patientRows.map((p) => [
          String(p.clinicPatientCode),
          String(p.fullName),
          String(p.nic),
          String(p.phone),
          Array.isArray(p.allergies) ? p.allergies.join('; ') : '',
          Array.isArray(p.chronicConditions)
            ? p.chronicConditions.join('; ')
            : '',
        ]),
      },
      {
        title: 'Visits',
        headers: [
          'Date',
          'Patient',
          'Complaint',
          'Primary diagnosis',
          'Additional diagnoses',
        ],
        rows: visitRows.map((v) => [
          String(v.visitDate),
          String(v.patientId),
          String(v.chiefComplaint),
          String(v.diagnosis),
          Array.isArray(v.additionalDiagnoses)
            ? v.additionalDiagnoses.join('; ')
            : '',
        ]),
      },
      {
        title: 'Inventory',
        headers: ['Brand', 'Generic', 'Batch', 'Expiry', 'Loose stock'],
        rows: inventoryRows.map((i) => [
          String(i.brandName),
          String(i.genericName),
          String(i.batchNumber),
          String(i.expiryDate),
          String(i.looseStockQuantity),
        ]),
      },
      {
        title: 'Billing',
        headers: ['Date', 'Patient', 'Total', 'Status', 'Mode'],
        rows: billRows.map((b) => [
          String(b.createdAt),
          String(b.patientId),
          String(b.totalAmount),
          String(b.paymentStatus),
          String(b.paymentMode),
        ]),
      },
    ];

    if (format === 'html') {
      const html = buildPrintableHtml({
        clinicName: tenant.name,
        tenantId,
        generatedAt,
        sections: htmlSections,
      });
      return {
        filename: `clinicpulse-export-${stamp}.html`,
        contentType: 'text/html; charset=utf-8',
        body: Buffer.from(html, 'utf8'),
      };
    }

    const pdfLines = [
      `ClinicPulse PDPA export — ${tenant.name}`,
      `tenant_id: ${tenantId}`,
      `generated: ${generatedAt}`,
      '',
      `Patients: ${patients.length}`,
      `Visits: ${visits.length}`,
      `Inventory items: ${inventory.length}`,
      `Bills: ${bills.length}`,
      '',
      ...patientRows
        .slice(0, 40)
        .map(
          (p) =>
            `P ${p.clinicPatientCode} ${p.fullName} ${p.phone}`.slice(0, 90),
        ),
      '',
      ...billRows
        .slice(0, 40)
        .map(
          (b) =>
            `B ${b.createdAt.slice(0, 10)} ${b.totalAmount} ${b.paymentStatus}`.slice(
              0,
              90,
            ),
        ),
    ];

    return {
      filename: `clinicpulse-export-${stamp}.pdf`,
      contentType: 'application/pdf',
      body: buildSimplePdf(pdfLines),
    };
  }

  listAuditLogs(tenantId: string, take?: number) {
    return this.audit.listRecent(tenantId, take);
  }
}
