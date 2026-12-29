-- Service-provider applications for foundation services (29 Dec 2026).
-- Public apply at /providers/apply; SUPER_ADMIN review queue at
-- /admin/providers. Additive only, idempotent.
CREATE TABLE IF NOT EXISTS "ServiceProviderApplication" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "city" TEXT,
    "timezone" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "secondaryCategories" TEXT NOT NULL DEFAULT '',
    "yearsExperience" INTEGER NOT NULL,
    "portfolioUrl" TEXT NOT NULL,
    "proofSummary" TEXT NOT NULL,
    "bestResult" TEXT NOT NULL,
    "referencesText" TEXT NOT NULL,
    "tools" TEXT NOT NULL,
    "rateExpectation" TEXT NOT NULL,
    "availabilityHoursPerWeek" INTEGER NOT NULL,
    "startAvailability" TEXT NOT NULL,
    "conflicts" TEXT NOT NULL,
    "dataHandling" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "scorecard" JSONB,
    "scoreTotal" INTEGER,
    "adminNotes" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServiceProviderApplication_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ServiceProviderApplication_status_createdAt_idx"
    ON "ServiceProviderApplication"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "ServiceProviderApplication_category_status_idx"
    ON "ServiceProviderApplication"("category", "status");
CREATE INDEX IF NOT EXISTS "ServiceProviderApplication_email_idx"
    ON "ServiceProviderApplication"("email");
-- Match the RLS lockdown: no anon/authenticated API access; the app
-- reaches this table through its own database connection.
ALTER TABLE "ServiceProviderApplication" ENABLE ROW LEVEL SECURITY;
