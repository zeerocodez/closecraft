-- DSS pricing ladder (11 Dec 2026): 3-instalment bundle plans + starter
-- credit. Additive only; idempotent for prisma migrate deploy / SQL editor.
ALTER TABLE "DssTuitionPlan" ADD COLUMN IF NOT EXISTS "instalmentCount" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "DssTuitionPlan" ADD COLUMN IF NOT EXISTS "instalment3Kobo" INTEGER;
ALTER TABLE "DssTuitionPlan" ADD COLUMN IF NOT EXISTS "secondPaidAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "DssStarterCredit" (
    "id" TEXT NOT NULL,
    "learnerEmail" TEXT NOT NULL,
    "amountKobo" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "sourceOrderReference" TEXT NOT NULL,
    "reservedOrderReference" TEXT,
    "appliedProductSlug" TEXT,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DssStarterCredit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssStarterCredit_sourceOrderReference_key" ON "DssStarterCredit"("sourceOrderReference");
CREATE UNIQUE INDEX IF NOT EXISTS "DssStarterCredit_reservedOrderReference_key" ON "DssStarterCredit"("reservedOrderReference");
CREATE INDEX IF NOT EXISTS "DssStarterCredit_learnerEmail_status_idx" ON "DssStarterCredit"("learnerEmail", "status");
