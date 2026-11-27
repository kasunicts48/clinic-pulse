import type {
  AuditAction,
  DispenseSource,
  PaymentMode,
  PaymentStatus,
  QueueStatus,
  SubscriptionPaymentMethod,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
  UserRole,
  VisitType,
} from '../types/clinic'

/** Turn SCREAMING_SNAKE / camelCase into sentence-style copy. */
export function humanizeCode(value: string): string {
  const spaced = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase()
  if (!spaced) return value
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

const QUEUE_STATUS_LABELS: Record<QueueStatus, string> = {
  WAITING: 'Waiting',
  IN_CONSULTATION: 'In consultation',
  READY_FOR_DISPENSING: 'Ready for dispensing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

/** Short labels for compact filters / KPI chips. */
const QUEUE_STATUS_SHORT: Record<QueueStatus, string> = {
  WAITING: 'Waiting',
  IN_CONSULTATION: 'In consult',
  READY_FOR_DISPENSING: 'Dispensing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

const VISIT_TYPE_LABELS: Record<VisitType, string> = {
  WALK_IN: 'Walk-in',
  APPOINTMENT: 'Appointment',
}

const DISPENSE_SOURCE_LABELS: Record<DispenseSource, string> = {
  IN_HOUSE: 'In-house',
  OUTSIDE_PHARMACY: 'Outside pharmacy',
}

const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  VIEW_PATIENT: 'Viewed patient',
  UPDATE_PATIENT: 'Updated patient',
  CREATE_PRESCRIPTION: 'Created prescription',
  STOCK_ADJUSTMENT: 'Stock adjustment',
  SUBSTITUTION: 'Substitution',
  EXPORT_DATA: 'Exported clinic data',
  CREATE_STAFF: 'Created staff account',
  DEACTIVATE_STAFF: 'Deactivated staff account',
  ACTIVATE_STAFF: 'Activated staff account',
}

const USER_ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  CLINIC_DOCTOR: 'Doctor',
  CLINIC_ASSISTANT: 'Assistant',
}

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PAID: 'Paid',
  PENDING: 'Pending',
  PARTIAL: 'Partial',
}

const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  LANKA_QR: 'LankaQR',
}

const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  TRIAL: 'Trial',
  ACTIVE: 'Active',
  GRACE_PERIOD: 'Grace period',
  EXPIRED: 'Expired',
  SUSPENDED: 'Suspended',
}

const SUBSCRIPTION_PAYMENT_METHOD_LABELS: Record<
  SubscriptionPaymentMethod,
  string
> = {
  BANK_TRANSFER: 'Bank transfer',
  CARD_GATEWAY: 'Card gateway',
  MANUAL_ADJUSTMENT: 'Manual adjustment',
}

const SUBSCRIPTION_PAYMENT_STATUS_LABELS: Record<
  SubscriptionPaymentStatus,
  string
> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
}

function lookup<T extends string>(
  map: Record<T, string>,
  value: string | null | undefined,
): string {
  if (!value) return '—'
  if (value in map) return map[value as T]
  return humanizeCode(value)
}

export function queueStatusLabel(status: QueueStatus | string): string {
  return lookup(QUEUE_STATUS_LABELS, status)
}

export function queueStatusShortLabel(status: QueueStatus | string): string {
  return lookup(QUEUE_STATUS_SHORT, status)
}

export function visitTypeLabel(visitType: VisitType | string): string {
  return lookup(VISIT_TYPE_LABELS, visitType)
}

export function dispenseSourceLabel(source: DispenseSource | string): string {
  return lookup(DISPENSE_SOURCE_LABELS, source)
}

export function auditActionLabel(action: AuditAction | string): string {
  return lookup(AUDIT_ACTION_LABELS, action)
}

export function userRoleLabel(role: UserRole | string): string {
  return lookup(USER_ROLE_LABELS, role)
}

export function paymentStatusLabel(status: PaymentStatus | string): string {
  return lookup(PAYMENT_STATUS_LABELS, status)
}

export function paymentModeLabel(mode: PaymentMode | string): string {
  return lookup(PAYMENT_MODE_LABELS, mode)
}

export function subscriptionStatusLabel(
  status: SubscriptionStatus | string,
): string {
  return lookup(SUBSCRIPTION_STATUS_LABELS, status)
}

export function subscriptionPaymentMethodLabel(
  method: SubscriptionPaymentMethod | string,
): string {
  return lookup(SUBSCRIPTION_PAYMENT_METHOD_LABELS, method)
}

export function subscriptionPaymentStatusLabel(
  status: SubscriptionPaymentStatus | string,
): string {
  return lookup(SUBSCRIPTION_PAYMENT_STATUS_LABELS, status)
}

/** Soften Prisma/entity type names for audit rows. */
export function entityTypeLabel(entityType: string | null | undefined): string {
  if (!entityType) return 'record'
  return humanizeCode(entityType)
}
