import { Bill } from '@prisma/client';

export function mapBill(bill: Bill) {
  return {
    id: bill.id,
    tenant_id: bill.tenantId,
    consultationId: bill.consultationId,
    patientId: bill.patientId,
    consultationFee: Number(bill.consultationFee),
    procedureCharges: Number(bill.procedureCharges),
    medicineSubtotal: Number(bill.medicineSubtotal),
    totalAmount: Number(bill.totalAmount),
    paymentStatus: bill.paymentStatus,
    paymentMode: bill.paymentMode,
    paidAmount: Number(bill.paidAmount),
    createdAt: bill.createdAt.toISOString(),
  };
}
