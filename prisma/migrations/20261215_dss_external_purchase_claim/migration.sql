-- DSS external purchase claims (15 Dec 2026): Nestuge/Selar buyers
-- register at /dss/claim; admin verifies against the provider sale
-- record and approves to enrol once. Additive only, idempotent.
CREATE TABLE IF NOT EXISTS "DssExternalPurchaseClaim" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "orderReference" TEXT NOT NULL,
    "programmeSlug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "userId" TEXT,
    "enrollmentId" TEXT,
    "duplicateEnrolment" BOOLEAN NOT NULL DEFAULT false,
    "rejectionReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssExternalPurchaseClaim_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssExternalPurchaseClaim_provider_orderReference_key"
    ON "DssExternalPurchaseClaim"("provider", "orderReference");
CREATE INDEX IF NOT EXISTS "DssExternalPurchaseClaim_status_createdAt_idx"
    ON "DssExternalPurchaseClaim"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "DssExternalPurchaseClaim_email_idx"
    ON "DssExternalPurchaseClaim"("email");
-- Match the 14 Dec 2026 RLS lockdown: no anon/authenticated API access;
-- the app reaches this table through its own database connection.
ALTER TABLE "DssExternalPurchaseClaim" ENABLE ROW LEVEL SECURITY;
