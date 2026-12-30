-- Lead Leak Teardown / Audit (30 Dec 2026): operator prospect audits
-- behind /admin/audits (SUPER_ADMIN/OPERATOR only, enforced in the
-- server actions). Internal records, not tenant data. Additive only,
-- idempotent — safe to run in the Supabase SQL editor as-is.
CREATE TABLE IF NOT EXISTS "LeadLeakAudit" (
    "id" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'TEARDOWN',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "business" TEXT NOT NULL,
    "contact" TEXT NOT NULL DEFAULT '',
    "windowLabel" TEXT NOT NULL DEFAULT '',
    "ticketNgn" INTEGER,
    "adSpendNgn" INTEGER,
    "scores" JSONB NOT NULL DEFAULT '{}',
    "evidence" JSONB NOT NULL DEFAULT '{}',
    "fitGate" JSONB NOT NULL DEFAULT '{}',
    "funnel" JSONB NOT NULL DEFAULT '{}',
    "overallScore" INTEGER,
    "verdictKind" TEXT,
    "report" TEXT,
    "nextStep" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT NOT NULL,
    "deliveredAt" TIMESTAMP(3),
    "creditAppliedAt" TIMESTAMP(3),
    "convertedTo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeadLeakAudit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "LeadLeakAudit_status_createdAt_idx"
    ON "LeadLeakAudit"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "LeadLeakAudit_mode_createdAt_idx"
    ON "LeadLeakAudit"("mode", "createdAt");
CREATE INDEX IF NOT EXISTS "LeadLeakAudit_createdById_idx"
    ON "LeadLeakAudit"("createdById");
-- Match the 14 Dec 2026 RLS lockdown: no anon/authenticated API access;
-- the app reaches this table through its own database connection.
ALTER TABLE "LeadLeakAudit" ENABLE ROW LEVEL SECURITY;
