-- AlterTable
ALTER TABLE "subscription_plans" ADD COLUMN "max_assistant_accounts" INTEGER;

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'CREATE_STAFF';
ALTER TYPE "AuditAction" ADD VALUE 'DEACTIVATE_STAFF';

-- Backfill plan seat caps
UPDATE "subscription_plans" SET "max_assistant_accounts" = 2 WHERE "code" = 'TRIAL';
UPDATE "subscription_plans" SET "max_assistant_accounts" = 1 WHERE "code" = 'BASIC_SOLO';
UPDATE "subscription_plans" SET "max_assistant_accounts" = 5 WHERE "code" = 'PRO_CLINIC';
