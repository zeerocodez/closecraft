-- DSS first-cohort 50% scholarship drive (11 Dec 2026). Additive only,
-- idempotent: safe in the Supabase SQL editor or prisma migrate deploy.
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "scholarshipSeats" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "scholarshipOpen" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "DssScholarshipAward" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "cohortId" TEXT,
    "learnerEmail" TEXT NOT NULL,
    "learnerName" TEXT,
    "productSlug" TEXT NOT NULL,
    "percent" INTEGER NOT NULL DEFAULT 50,
    "fullTuitionNGN" INTEGER NOT NULL,
    "payableNGN" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACCEPTED',
    "orderReference" TEXT,
    "decidedBy" TEXT,
    "redeemedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssScholarshipAward_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssScholarshipAward_orderReference_key" ON "DssScholarshipAward"("orderReference");
CREATE INDEX IF NOT EXISTS "DssScholarshipAward_learnerEmail_productSlug_status_idx" ON "DssScholarshipAward"("learnerEmail", "productSlug", "status");
CREATE INDEX IF NOT EXISTS "DssScholarshipAward_cohortId_status_idx" ON "DssScholarshipAward"("cohortId", "status");
