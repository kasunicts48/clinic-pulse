-- Subscription lifecycle expansion (statuses, payments, invoices, plan fields)

CREATE TYPE "SubscriptionPaymentMethod" AS ENUM ('BANK_TRANSFER', 'CARD_GATEWAY', 'MANUAL_ADJUSTMENT');
CREATE TYPE "SubscriptionPaymentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'COMPLETED', 'FAILED');
CREATE TYPE "SubscriptionInvoiceType" AS ENUM ('INVOICE', 'RECEIPT');

-- Remap legacy enum values before altering SubscriptionStatus
ALTER TYPE "SubscriptionStatus" ADD VALUE IF NOT EXISTS 'GRACE_PERIOD';

UPDATE "subscriptions" SET status = 'GRACE_PERIOD' WHERE status = 'PAST_DUE';
UPDATE "subscriptions" SET status = 'EXPIRED' WHERE status = 'CANCELLED';

-- Recreate SubscriptionStatus enum without PAST_DUE / CANCELLED
CREATE TYPE "SubscriptionStatus_new" AS ENUM ('TRIAL', 'ACTIVE', 'GRACE_PERIOD', 'EXPIRED', 'SUSPENDED');
ALTER TABLE "subscriptions" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "subscriptions"
  ALTER COLUMN "status" TYPE "SubscriptionStatus_new"
  USING ("status"::text::"SubscriptionStatus_new");
ALTER TYPE "SubscriptionStatus" RENAME TO "SubscriptionStatus_old";
ALTER TYPE "SubscriptionStatus_new" RENAME TO "SubscriptionStatus";
DROP TYPE "SubscriptionStatus_old";
ALTER TABLE "subscriptions" ALTER COLUMN "status" SET DEFAULT 'TRIAL';

ALTER TABLE "subscription_plans"
  ADD COLUMN IF NOT EXISTS "trial_days" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "subscriptions"
  ADD COLUMN IF NOT EXISTS "grace_period_ends_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "suspended_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "gateway_customer_id" TEXT,
  ADD COLUMN IF NOT EXISTS "gateway_subscription_id" TEXT;

CREATE TABLE IF NOT EXISTS "subscription_payments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "subscription_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "method" "SubscriptionPaymentMethod" NOT NULL,
    "status" "SubscriptionPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "bank_reference" TEXT,
    "slip_url" TEXT,
    "payer_note" TEXT,
    "gateway_checkout_id" TEXT,
    "gateway_payment_id" TEXT,
    "gateway_payload" JSONB,
    "reviewed_by_user_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "subscription_payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "subscription_invoices" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "subscription_id" TEXT NOT NULL,
    "payment_id" TEXT,
    "type" "SubscriptionInvoiceType" NOT NULL DEFAULT 'INVOICE',
    "number" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'LKR',
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMP(3),
    "line_items" JSONB NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "subscription_invoices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "subscription_invoices_number_key" ON "subscription_invoices"("number");
CREATE INDEX IF NOT EXISTS "subscription_payments_tenant_id_status_idx" ON "subscription_payments"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "subscription_payments_subscription_id_created_at_idx" ON "subscription_payments"("subscription_id", "created_at");
CREATE INDEX IF NOT EXISTS "subscription_payments_gateway_checkout_id_idx" ON "subscription_payments"("gateway_checkout_id");
CREATE INDEX IF NOT EXISTS "subscription_invoices_tenant_id_issued_at_idx" ON "subscription_invoices"("tenant_id", "issued_at");
CREATE INDEX IF NOT EXISTS "subscription_invoices_subscription_id_type_idx" ON "subscription_invoices"("subscription_id", "type");
CREATE INDEX IF NOT EXISTS "subscription_invoices_payment_id_idx" ON "subscription_invoices"("payment_id");

ALTER TABLE "subscription_payments"
  ADD CONSTRAINT "subscription_payments_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_payments"
  ADD CONSTRAINT "subscription_payments_subscription_id_fkey"
  FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_payments"
  ADD CONSTRAINT "subscription_payments_plan_id_fkey"
  FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "subscription_invoices"
  ADD CONSTRAINT "subscription_invoices_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_invoices"
  ADD CONSTRAINT "subscription_invoices_subscription_id_fkey"
  FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_invoices"
  ADD CONSTRAINT "subscription_invoices_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "subscription_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
