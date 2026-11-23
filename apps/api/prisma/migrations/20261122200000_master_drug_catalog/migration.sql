-- CreateTable
CREATE TABLE "master_drug_catalog_items" (
    "id" TEXT NOT NULL,
    "generic_name" TEXT NOT NULL,
    "brand_name" TEXT NOT NULL,
    "strength" TEXT NOT NULL,
    "dosage_form" TEXT NOT NULL,
    "pack_unit" "InventoryUnit" NOT NULL,
    "loose_unit" "InventoryUnit" NOT NULL,
    "loose_units_per_pack" INTEGER NOT NULL,
    "default_reorder_level_loose" INTEGER NOT NULL DEFAULT 0,
    "suggested_unit_cost_per_loose" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "suggested_selling_price_per_loose" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "catalog_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "master_drug_catalog_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "master_drug_catalog_items_brand_name_strength_dosage_form_key"
  ON "master_drug_catalog_items"("brand_name", "strength", "dosage_form");
CREATE INDEX "master_drug_catalog_items_generic_name_idx"
  ON "master_drug_catalog_items"("generic_name");
CREATE INDEX "master_drug_catalog_items_is_active_brand_name_idx"
  ON "master_drug_catalog_items"("is_active", "brand_name");
