-- Soft-archive flags for patients and inventory batches.
ALTER TABLE "patients" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "patients_tenant_id_is_active_idx" ON "patients"("tenant_id", "is_active");

ALTER TABLE "inventory_items" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX "inventory_items_tenant_id_is_active_idx" ON "inventory_items"("tenant_id", "is_active");

-- Audit actions for archive/restore.
ALTER TYPE "AuditAction" ADD VALUE 'DEACTIVATE_PATIENT';
ALTER TYPE "AuditAction" ADD VALUE 'ACTIVATE_PATIENT';
ALTER TYPE "AuditAction" ADD VALUE 'DEACTIVATE_INVENTORY';
ALTER TYPE "AuditAction" ADD VALUE 'ACTIVATE_INVENTORY';
