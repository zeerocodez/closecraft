-- DSS instalments (approved by Emmanuel, 4 Dec 2026): a DSS enrolment-layer
-- record of a 2-instalment tuition plan — total payable, the two instalment
-- amounts, and which provider-verified payments have landed. Additive only:
-- one new table, no changes to existing tables. The Paystack webhook and
-- Inngest billing function remain the only writers of billing truth; this
-- table is reconciled by the DSS tuition service against Paystack's own
-- transaction records. Idempotent so it can be run safely from the Supabase
-- SQL editor as well as `prisma migrate deploy`.
CREATE TABLE IF NOT EXISTS "DssTuitionPlan" (
    "id" TEXT NOT NULL,
    "learnerEmail" TEXT NOT NULL,
    "learnerName" TEXT,
    "productSlug" TEXT NOT NULL,
    "programmeTitle" TEXT NOT NULL,
    "orderReference" TEXT NOT NULL,
    "balanceReference" TEXT,
    "totalPayableKobo" INTEGER NOT NULL,
    "instalment1Kobo" INTEGER NOT NULL,
    "instalment2Kobo" INTEGER NOT NULL,
    "discountCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AWAITING_FIRST_PAYMENT',
    "firstPaidAt" TIMESTAMP(3),
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DssTuitionPlan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DssTuitionPlan_orderReference_key" ON "DssTuitionPlan"("orderReference");
CREATE UNIQUE INDEX IF NOT EXISTS "DssTuitionPlan_balanceReference_key" ON "DssTuitionPlan"("balanceReference");
CREATE INDEX IF NOT EXISTS "DssTuitionPlan_learnerEmail_status_idx" ON "DssTuitionPlan"("learnerEmail", "status");
CREATE INDEX IF NOT EXISTS "DssTuitionPlan_orderReference_idx" ON "DssTuitionPlan"("orderReference");
