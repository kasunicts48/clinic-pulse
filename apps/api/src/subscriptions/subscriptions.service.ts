import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Prisma,
  SubscriptionInvoiceType,
  SubscriptionPaymentMethod,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { GatewayWebhookDto } from './dto/gateway-webhook.dto';
import { ReviewBankTransferDto } from './dto/review-bank-transfer.dto';
import { SubmitBankTransferDto } from './dto/submit-bank-transfer.dto';
import { DEFAULT_PLANS, PLAN_CODES } from './subscription.constants';
import {
  isWriteAccessAllowed,
  mapInvoice,
  mapPayment,
  mapPlan,
  mapSubscription,
} from './subscriptions.mapper';

@Injectable()
export class SubscriptionsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaultPlans();
  }

  async ensureDefaultPlans() {
    for (const plan of DEFAULT_PLANS) {
      await this.prisma.subscriptionPlan.upsert({
        where: { code: plan.code },
        create: {
          code: plan.code,
          name: plan.name,
          description: plan.description,
          priceMonthly: plan.priceMonthly,
          currency: plan.currency,
          maxUsers: plan.maxUsers,
          maxPatients: plan.maxPatients,
          maxAssistantAccounts: plan.maxAssistantAccounts,
          trialDays: plan.trialDays,
          sortOrder: plan.sortOrder,
          features: plan.features as Prisma.InputJsonValue,
          isActive: true,
        },
        update: {
          name: plan.name,
          description: plan.description,
          priceMonthly: plan.priceMonthly,
          currency: plan.currency,
          maxUsers: plan.maxUsers,
          maxPatients: plan.maxPatients,
          maxAssistantAccounts: plan.maxAssistantAccounts,
          trialDays: plan.trialDays,
          sortOrder: plan.sortOrder,
          features: plan.features as Prisma.InputJsonValue,
          isActive: true,
        },
      });
    }
  }

  async listPlans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    return plans.map(mapPlan);
  }

  async getCurrentSubscription(tenantId: string) {
    const subscription = await this.refreshLifecycle(tenantId);
    return mapSubscription(subscription);
  }

  /**
   * Transitions TRIAL/ACTIVE past period end into GRACE_PERIOD, then EXPIRED.
   */
  async refreshLifecycle(tenantId: string) {
    const graceDays = Number(
      this.config.get<string>('SUBSCRIPTION_GRACE_DAYS') ?? '7',
    );
    const now = new Date();

    let subscription = await this.prisma.subscription.findFirst({
      where: { tenantId },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!subscription) {
      throw new NotFoundException(
        `No subscription found for tenant '${tenantId}'`,
      );
    }

    if (subscription.status === SubscriptionStatus.SUSPENDED) {
      return subscription;
    }

    let nextStatus = subscription.status;
    let gracePeriodEndsAt = subscription.gracePeriodEndsAt;

    if (
      (subscription.status === SubscriptionStatus.TRIAL ||
        subscription.status === SubscriptionStatus.ACTIVE) &&
      now > subscription.currentPeriodEnd
    ) {
      nextStatus = SubscriptionStatus.GRACE_PERIOD;
      gracePeriodEndsAt = new Date(
        subscription.currentPeriodEnd.getTime() +
          graceDays * 24 * 60 * 60 * 1000,
      );
    }

    if (subscription.status === SubscriptionStatus.GRACE_PERIOD) {
      const endsAt =
        subscription.gracePeriodEndsAt ??
        new Date(
          subscription.currentPeriodEnd.getTime() +
            graceDays * 24 * 60 * 60 * 1000,
        );
      gracePeriodEndsAt = endsAt;
      if (now > endsAt) {
        nextStatus = SubscriptionStatus.EXPIRED;
      }
    }

    if (
      nextStatus !== subscription.status ||
      (gracePeriodEndsAt?.getTime() ?? 0) !==
        (subscription.gracePeriodEndsAt?.getTime() ?? 0)
    ) {
      subscription = await this.prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          status: nextStatus,
          gracePeriodEndsAt,
        },
        include: { plan: true },
      });
    }

    return subscription;
  }

  async submitBankTransfer(tenantId: string, dto: SubmitBankTransferDto) {
    const subscription = await this.refreshLifecycle(tenantId);
    const plan = await this.findPlanByCode(dto.planCode);

    if (plan.code === PLAN_CODES.TRIAL) {
      throw new BadRequestException('Trial plan does not require payment');
    }

    const expected = Number(plan.priceMonthly);
    if (Math.abs(dto.amount - expected) > 0.01) {
      throw new BadRequestException(
        `Amount must match plan price (${expected} ${plan.currency})`,
      );
    }

    const payment = await this.prisma.subscriptionPayment.create({
      data: {
        tenantId,
        subscriptionId: subscription.id,
        planId: plan.id,
        method: SubscriptionPaymentMethod.BANK_TRANSFER,
        status: SubscriptionPaymentStatus.PENDING,
        amount: dto.amount,
        currency: plan.currency,
        bankReference: dto.bankReference.trim(),
        slipUrl: dto.slipUrl?.trim() || null,
        payerNote: dto.payerNote?.trim() || null,
      },
    });

    const invoice = await this.createInvoiceRecord({
      tenantId,
      subscriptionId: subscription.id,
      paymentId: payment.id,
      type: SubscriptionInvoiceType.INVOICE,
      amount: dto.amount,
      currency: plan.currency,
      planName: plan.name,
      notes: `Bank transfer submitted · ref ${dto.bankReference.trim()}`,
    });

    return {
      payment: mapPayment(payment),
      invoice: mapInvoice(invoice),
      subscription: mapSubscription(subscription),
    };
  }

  async listPayments(tenantId: string) {
    const payments = await this.prisma.subscriptionPayment.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return payments.map(mapPayment);
  }

  async listPendingBankTransfers() {
    const payments = await this.prisma.subscriptionPayment.findMany({
      where: {
        method: SubscriptionPaymentMethod.BANK_TRANSFER,
        status: SubscriptionPaymentStatus.PENDING,
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return payments.map(mapPayment);
  }

  async reviewBankTransfer(
    paymentId: string,
    dto: ReviewBankTransferDto,
    reviewerUserId: string,
  ) {
    const payment = await this.prisma.subscriptionPayment.findUnique({
      where: { id: paymentId },
      include: {
        plan: true,
        subscription: { include: { plan: true } },
      },
    });
    if (!payment) {
      throw new NotFoundException(`Payment '${paymentId}' was not found`);
    }
    if (payment.method !== SubscriptionPaymentMethod.BANK_TRANSFER) {
      throw new BadRequestException('Only bank transfers can be reviewed here');
    }
    if (payment.status !== SubscriptionPaymentStatus.PENDING) {
      throw new BadRequestException('Payment is not pending review');
    }

    if (!dto.approve) {
      const rejected = await this.prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: SubscriptionPaymentStatus.REJECTED,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          reviewNote: dto.reviewNote?.trim() || 'Rejected by admin',
        },
      });
      return { payment: mapPayment(rejected) };
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const approved = await tx.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: SubscriptionPaymentStatus.APPROVED,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          reviewNote: dto.reviewNote?.trim() || 'Approved by admin',
        },
      });

      const activated = await this.activateSubscriptionInTx(
        tx,
        payment.subscriptionId,
        payment.planId,
      );

      const receipt = await this.createInvoiceRecordInTx(tx, {
        tenantId: payment.tenantId,
        subscriptionId: payment.subscriptionId,
        paymentId: payment.id,
        type: SubscriptionInvoiceType.RECEIPT,
        amount: Number(payment.amount),
        currency: payment.currency,
        planName: payment.plan.name,
        notes: `Bank transfer approved · ref ${payment.bankReference ?? ''}`,
        paidAt: new Date(),
      });

      return { payment: approved, subscription: activated, receipt };
    });

    return {
      payment: mapPayment(result.payment),
      subscription: mapSubscription(result.subscription),
      receipt: mapInvoice(result.receipt),
    };
  }

  async createCheckout(tenantId: string, dto: CreateCheckoutDto) {
    const subscription = await this.refreshLifecycle(tenantId);
    const plan = await this.findPlanByCode(dto.planCode);
    if (plan.code === PLAN_CODES.TRIAL) {
      throw new BadRequestException('Trial plan does not require checkout');
    }

    const checkoutId = `chk_${randomBytes(12).toString('hex')}`;
    const baseUrl =
      this.config.get<string>('PAYMENT_GATEWAY_BASE_URL') ??
      'https://payments.example.local';
    const successUrl =
      dto.successUrl ??
      this.config.get<string>('PAYMENT_GATEWAY_SUCCESS_URL') ??
      'http://localhost:5173/?billing=success';
    const cancelUrl =
      dto.cancelUrl ??
      this.config.get<string>('PAYMENT_GATEWAY_CANCEL_URL') ??
      'http://localhost:5173/?billing=cancel';

    const payment = await this.prisma.subscriptionPayment.create({
      data: {
        tenantId,
        subscriptionId: subscription.id,
        planId: plan.id,
        method: SubscriptionPaymentMethod.CARD_GATEWAY,
        status: SubscriptionPaymentStatus.PENDING,
        amount: plan.priceMonthly,
        currency: plan.currency,
        gatewayCheckoutId: checkoutId,
        gatewayPayload: {
          successUrl,
          cancelUrl,
          planCode: plan.code,
        },
      },
    });

    await this.createInvoiceRecord({
      tenantId,
      subscriptionId: subscription.id,
      paymentId: payment.id,
      type: SubscriptionInvoiceType.INVOICE,
      amount: Number(plan.priceMonthly),
      currency: plan.currency,
      planName: plan.name,
      notes: `Gateway checkout ${checkoutId}`,
    });

    return {
      checkoutId,
      checkoutUrl: `${baseUrl}/checkout/${checkoutId}`,
      payment: mapPayment(payment),
      subscription: mapSubscription(subscription),
    };
  }

  async handleGatewayWebhook(dto: GatewayWebhookDto) {
    const payment = await this.prisma.subscriptionPayment.findFirst({
      where: { gatewayCheckoutId: dto.checkoutId },
      include: { plan: true },
    });
    if (!payment) {
      throw new NotFoundException(
        `Checkout '${dto.checkoutId}' was not found`,
      );
    }

    const success =
      dto.event === 'checkout.completed' ||
      dto.status === 'paid' ||
      dto.status === 'succeeded';

    if (!success) {
      const failed = await this.prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: SubscriptionPaymentStatus.FAILED,
          gatewayPaymentId: dto.paymentId ?? payment.gatewayPaymentId,
          gatewayPayload: dto.payload as Prisma.InputJsonValue,
        },
      });
      return { payment: mapPayment(failed), activated: false };
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const completed = await tx.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          status: SubscriptionPaymentStatus.COMPLETED,
          gatewayPaymentId: dto.paymentId ?? `pay_${randomBytes(8).toString('hex')}`,
          gatewayPayload: dto.payload as Prisma.InputJsonValue,
          reviewedAt: new Date(),
          reviewNote: `Gateway webhook ${dto.event}`,
        },
      });

      const activated = await this.activateSubscriptionInTx(
        tx,
        payment.subscriptionId,
        payment.planId,
      );

      const receipt = await this.createInvoiceRecordInTx(tx, {
        tenantId: payment.tenantId,
        subscriptionId: payment.subscriptionId,
        paymentId: payment.id,
        type: SubscriptionInvoiceType.RECEIPT,
        amount: Number(payment.amount),
        currency: payment.currency,
        planName: payment.plan.name,
        notes: `Gateway payment completed · ${dto.checkoutId}`,
        paidAt: new Date(),
      });

      return { payment: completed, subscription: activated, receipt };
    });

    return {
      payment: mapPayment(result.payment),
      subscription: mapSubscription(result.subscription),
      receipt: mapInvoice(result.receipt),
      activated: true,
    };
  }

  async suspendSubscription(tenantId: string) {
    const subscription = await this.refreshLifecycle(tenantId);
    const updated = await this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status: SubscriptionStatus.SUSPENDED,
        suspendedAt: new Date(),
      },
      include: { plan: true },
    });
    return mapSubscription(updated);
  }

  async unsuspendSubscription(tenantId: string) {
    const subscription = await this.prisma.subscription.findFirst({
      where: { tenantId },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!subscription) {
      throw new NotFoundException(
        `No subscription found for tenant '${tenantId}'`,
      );
    }
    if (subscription.status !== SubscriptionStatus.SUSPENDED) {
      throw new BadRequestException('Subscription is not suspended');
    }

    const now = new Date();
    const stillInPeriod = now <= subscription.currentPeriodEnd;
    const inGrace =
      subscription.gracePeriodEndsAt && now <= subscription.gracePeriodEndsAt;

    const status = stillInPeriod
      ? SubscriptionStatus.ACTIVE
      : inGrace
        ? SubscriptionStatus.GRACE_PERIOD
        : SubscriptionStatus.EXPIRED;

    const updated = await this.prisma.subscription.update({
      where: { id: subscription.id },
      data: {
        status,
        suspendedAt: null,
      },
      include: { plan: true },
    });
    return mapSubscription(updated);
  }

  async listInvoices(tenantId: string) {
    const invoices = await this.prisma.subscriptionInvoice.findMany({
      where: { tenantId },
      orderBy: { issuedAt: 'desc' },
      take: 50,
    });
    return invoices.map(mapInvoice);
  }

  evaluateWriteAccess(subscription: { status: SubscriptionStatus }) {
    return isWriteAccessAllowed(subscription);
  }

  private async findPlanByCode(code: string) {
    const plan = await this.prisma.subscriptionPlan.findFirst({
      where: { code, isActive: true },
    });
    if (!plan) {
      throw new NotFoundException(`Plan '${code}' was not found`);
    }
    return plan;
  }

  private async activateSubscriptionInTx(
    tx: Prisma.TransactionClient,
    subscriptionId: string,
    planId: string,
  ) {
    const plan = await tx.subscriptionPlan.findUniqueOrThrow({
      where: { id: planId },
    });
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setDate(periodEnd.getDate() + 30);

    return tx.subscription.update({
      where: { id: subscriptionId },
      data: {
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        gracePeriodEndsAt: null,
        suspendedAt: null,
        cancelledAt: null,
      },
      include: { plan: true },
    });
  }

  private async createInvoiceRecord(input: {
    tenantId: string;
    subscriptionId: string;
    paymentId?: string;
    type: SubscriptionInvoiceType;
    amount: number;
    currency: string;
    planName: string;
    notes?: string;
    paidAt?: Date;
  }) {
    return this.prisma.$transaction((tx) =>
      this.createInvoiceRecordInTx(tx, input),
    );
  }

  private async createInvoiceRecordInTx(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      subscriptionId: string;
      paymentId?: string;
      type: SubscriptionInvoiceType;
      amount: number;
      currency: string;
      planName: string;
      notes?: string;
      paidAt?: Date;
    },
  ) {
    const prefix = input.type === SubscriptionInvoiceType.RECEIPT ? 'RCP' : 'INV';
    const number = `${prefix}-${Date.now()}-${randomBytes(3).toString('hex').toUpperCase()}`;

    return tx.subscriptionInvoice.create({
      data: {
        tenantId: input.tenantId,
        subscriptionId: input.subscriptionId,
        paymentId: input.paymentId,
        type: input.type,
        number,
        amount: input.amount,
        currency: input.currency,
        paidAt: input.paidAt ?? null,
        lineItems: [
          {
            description: `${input.planName} subscription`,
            quantity: 1,
            unitAmount: input.amount,
            total: input.amount,
          },
        ],
        notes: input.notes,
      },
    });
  }
}
