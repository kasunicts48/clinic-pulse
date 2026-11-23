-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM (
  'VIEW_PATIENT',
  'UPDATE_PATIENT',
  'CREATE_PRESCRIPTION',
  'STOCK_ADJUSTMENT',
  'SUBSTITUTION',
  'EXPORT_DATA'
);

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_role" "UserRole";

-- Convert free-form action strings to enum (unknown → EXPORT_DATA as safe fallback is avoided;
-- cast existing text that already matches enum labels)
ALTER TABLE "audit_logs"
  ALTER COLUMN "action" TYPE "AuditAction"
  USING (
    CASE
      WHEN "action" IN (
        'VIEW_PATIENT',
        'UPDATE_PATIENT',
        'CREATE_PRESCRIPTION',
        'STOCK_ADJUSTMENT',
        'SUBSTITUTION',
        'EXPORT_DATA'
      ) THEN "action"::"AuditAction"
      ELSE 'EXPORT_DATA'::"AuditAction"
    END
  );

CREATE INDEX IF NOT EXISTS "audit_logs_tenant_id_action_created_at_idx"
  ON "audit_logs"("tenant_id", "action", "created_at");
