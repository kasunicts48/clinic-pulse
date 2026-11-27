import {
  Subscription,
  SubscriptionInvoice,
  SubscriptionPayment,
  SubscriptionPlan,
} from '@prisma/client';

export function mapPlan(plan: SubscriptionPlan) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description ?? undefined,
    priceMonthly: Number(plan.priceMonthly),
    currency: plan.currency,
    maxUsers: plan.maxUsers ?? undefined,
    maxPatients: plan.maxPatients ?? undefined,
    maxAssistantAccounts: plan.maxAssistantAccounts ?? undefined,
    trialDays: plan.trialDays,
    sortOrder: plan.sortOrder,
    features: plan.features,
    isActive: plan.isActive,
  };
}

export function mapSubscription(
  subscription: Subscription & { plan: SubscriptionPlan },
) {
  return {
    id: subscription.id,
    tenant_id: subscription.tenantId,
    status: subscription.status,
    currentPeriodStart: subscription.currentPeriodStart.toISOString(),
    currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
    trialEndsAt: subscription.trialEndsAt?.toISOString(),
    gracePeriodEndsAt: subscription.gracePeriodEndsAt?.toISOString(),
    suspendedAt: subscription.suspendedAt?.toISOString(),
    cancelledAt: subscription.cancelledAt?.toISOString(),
    gatewayCustomerId: subscription.gatewayCustomerId ?? undefined,
    gatewaySubscriptionId: subscription.gatewaySubscriptionId ?? undefined,
    plan: mapPlan(subscription.plan),
    writeAccessAllowed: isWriteAccessAllowed(subscription),
  };
}

export function isWriteAccessAllowed(subscription: {
  status: Subscription['status'];
}): boolean {
  return (
    subscription.status === 'TRIAL' ||
    subscription.status === 'ACTIVE' ||
    subscription.status === 'GRACE_PERIOD'
  );
}

export function mapPayment(payment: SubscriptionPayment) {
  return {
    id: payment.id,
    tenant_id: payment.tenantId,
    subscriptionId: payment.subscriptionId,
    planId: payment.planId,
    method: payment.method,
    status: payment.status,
    amount: Number(payment.amount),
    currency: payment.currency,
    bankReference: payment.bankReference ?? undefined,
    slipUrl: payment.slipUrl ?? undefined,
    payerNote: payment.payerNote ?? undefined,
    gatewayCheckoutId: payment.gatewayCheckoutId ?? undefined,
    gatewayPaymentId: payment.gatewayPaymentId ?? undefined,
    reviewedAt: payment.reviewedAt?.toISOString(),
    reviewNote: payment.reviewNote ?? undefined,
    createdAt: payment.createdAt.toISOString(),
  };
}

export function mapInvoice(invoice: SubscriptionInvoice) {
  return {
    id: invoice.id,
    tenant_id: invoice.tenantId,
    subscriptionId: invoice.subscriptionId,
    paymentId: invoice.paymentId ?? undefined,
    type: invoice.type,
    number: invoice.number,
    amount: Number(invoice.amount),
    currency: invoice.currency,
    issuedAt: invoice.issuedAt.toISOString(),
    paidAt: invoice.paidAt?.toISOString(),
    lineItems: invoice.lineItems,
    notes: invoice.notes ?? undefined,
  };
}
