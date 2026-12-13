-- Ads Manager Phase 1 — see and steer (13 Dec 2026).
-- Additive only; no existing table is altered. Idempotent so it can be
-- run safely from the Supabase SQL editor as well as
-- `prisma migrate deploy`. Until it runs, the application is
-- failure-isolated: the Ads dashboard reads live from Meta, shows a
-- setup notice, and spend-increasing writes (resume / budget edit)
-- are refused because they must be audit-logged first. Pausing a
-- campaign (stopping spend) still works and reports that the audit
-- row could not be written.
--
-- Paste the whole file into Supabase -> SQL Editor -> Run. It is safe
-- to run more than once.

CREATE TABLE IF NOT EXISTS "AdsActionLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorType" TEXT NOT NULL DEFAULT 'USER',
    "actorId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "action" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "campaignName" TEXT,
    "before" JSONB,
    "after" JSONB,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "executedAt" TIMESTAMP(3),
    CONSTRAINT "AdsActionLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AdsActionLog_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AdsActionLog_organizationId_createdAt_idx"
    ON "AdsActionLog" ("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "AdsActionLog_organizationId_adAccountId_idx"
    ON "AdsActionLog" ("organizationId", "adAccountId");
CREATE INDEX IF NOT EXISTS "AdsActionLog_organizationId_campaignId_idx"
    ON "AdsActionLog" ("organizationId", "campaignId");

CREATE TABLE IF NOT EXISTS "MetaCampaignSnapshot" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "objective" TEXT,
    "status" TEXT NOT NULL,
    "effectiveStatus" TEXT,
    "dailyBudgetMinor" BIGINT,
    "lifetimeBudgetMinor" BIGINT,
    "budgetLevel" TEXT,
    "budgetTargetId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MetaCampaignSnapshot_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MetaCampaignSnapshot_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "MetaCampaignSnapshot_organizationId_campaignId_key"
    ON "MetaCampaignSnapshot" ("organizationId", "campaignId");
CREATE INDEX IF NOT EXISTS "MetaCampaignSnapshot_organizationId_adAccountId_idx"
    ON "MetaCampaignSnapshot" ("organizationId", "adAccountId");

CREATE TABLE IF NOT EXISTS "MetaInsightsDaily" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL DEFAULT '',
    "date" DATE NOT NULL,
    "spendMinor" BIGINT NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "metaLeads" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MetaInsightsDaily_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MetaInsightsDaily_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "MetaInsightsDaily_org_account_campaign_date_key"
    ON "MetaInsightsDaily" ("organizationId", "adAccountId", "campaignId", "date");
CREATE INDEX IF NOT EXISTS "MetaInsightsDaily_organizationId_adAccountId_date_idx"
    ON "MetaInsightsDaily" ("organizationId", "adAccountId", "date");
