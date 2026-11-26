-- AlterTable
ALTER TABLE "visit_records" ADD COLUMN "additional_diagnoses" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "consultations" ADD COLUMN "additional_diagnoses" TEXT[] DEFAULT ARRAY[]::TEXT[];
