-- Per-assistant revenue visibility (replaces clinic-wide toggle for UI).
ALTER TABLE "users" ADD COLUMN "restrict_revenue" BOOLEAN NOT NULL DEFAULT true;

-- Backfill assistants from the previous tenant-level setting.
UPDATE "users" AS u
SET "restrict_revenue" = t."restrict_assistant_revenue"
FROM "tenants" AS t
WHERE u."tenant_id" = t."id"
  AND u."role" = 'CLINIC_ASSISTANT';

-- Non-assistants do not use this flag.
UPDATE "users"
SET "restrict_revenue" = false
WHERE "role" <> 'CLINIC_ASSISTANT';
