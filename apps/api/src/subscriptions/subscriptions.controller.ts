import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SkipSubscriptionCheck } from '../common/decorators/skip-subscription.decorator';
import * as AuthUser from '../common/interfaces/authenticated-user.interface';
import { requireTenantId } from '../common/utils/tenant-context';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { GatewayWebhookDto } from './dto/gateway-webhook.dto';
import { ReviewBankTransferDto } from './dto/review-bank-transfer.dto';
import { SubmitBankTransferDto } from './dto/submit-bank-transfer.dto';
import { SubscriptionsService } from './subscriptions.service';

@Controller('subscriptions')
@SkipSubscriptionCheck()
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  listPlans() {
    return this.subscriptionsService.listPlans();
  }

  @Get('current')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  current(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.subscriptionsService.getCurrentSubscription(tenantId);
  }

  @Get('payments')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  payments(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.subscriptionsService.listPayments(tenantId);
  }

  @Get('invoices')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.CLINIC_ASSISTANT, UserRole.SUPER_ADMIN)
  invoices(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.subscriptionsService.listInvoices(tenantId);
  }

  @Post('bank-transfer')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  submitBankTransfer(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: SubmitBankTransferDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.subscriptionsService.submitBankTransfer(tenantId, dto);
  }

  @Post('checkout')
  @Roles(UserRole.CLINIC_DOCTOR, UserRole.SUPER_ADMIN)
  createCheckout(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Body() dto: CreateCheckoutDto,
    @Headers('x-tenant-id') tenantHeader?: string,
  ) {
    const tenantId = requireTenantId(user, tenantHeader);
    return this.subscriptionsService.createCheckout(tenantId, dto);
  }

  @Public()
  @Post('webhooks/gateway')
  gatewayWebhook(@Body() dto: GatewayWebhookDto) {
    return this.subscriptionsService.handleGatewayWebhook(dto);
  }

  @Get('admin/pending-transfers')
  @Roles(UserRole.SUPER_ADMIN)
  pendingTransfers() {
    return this.subscriptionsService.listPendingBankTransfers();
  }

  @Post('admin/payments/:paymentId/review')
  @Roles(UserRole.SUPER_ADMIN)
  reviewTransfer(
    @CurrentUser() user: AuthUser.AuthenticatedUser,
    @Param('paymentId') paymentId: string,
    @Body() dto: ReviewBankTransferDto,
  ) {
    return this.subscriptionsService.reviewBankTransfer(
      paymentId,
      dto,
      user.id,
    );
  }

  @Post('admin/tenants/:tenantId/suspend')
  @Roles(UserRole.SUPER_ADMIN)
  suspend(@Param('tenantId') tenantId: string) {
    return this.subscriptionsService.suspendSubscription(tenantId);
  }

  @Post('admin/tenants/:tenantId/unsuspend')
  @Roles(UserRole.SUPER_ADMIN)
  unsuspend(@Param('tenantId') tenantId: string) {
    return this.subscriptionsService.unsuspendSubscription(tenantId);
  }
}
