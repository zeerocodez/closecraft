-- TransactionalEmailLog (11 Dec 2026). Additive only, idempotent.
-- This model exists in prisma/schema.prisma but no migration ever
-- created the table, so /dss/admin/emails crashed on its unguarded
-- log query (ref 1167011925) and email deduplication writes fail.
-- Safe to run in Supabase SQL editor whether or not the table exists.
CREATE TABLE IF NOT EXISTS "TransactionalEmailLog" (
    "id" TEXT NOT NULL,
    "deduplicationKey" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "providerId" TEXT,
    "errorMessage" TEXT,
    "metadata" TEXT,
    "sentAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TransactionalEmailLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TransactionalEmailLog_deduplicationKey_key" ON "TransactionalEmailLog"("deduplicationKey");
CREATE INDEX IF NOT EXISTS "TransactionalEmailLog_recipient_idx" ON "TransactionalEmailLog"("recipient");
CREATE INDEX IF NOT EXISTS "TransactionalEmailLog_templateId_idx" ON "TransactionalEmailLog"("templateId");
CREATE INDEX IF NOT EXISTS "TransactionalEmailLog_status_idx" ON "TransactionalEmailLog"("status");
CREATE INDEX IF NOT EXISTS "TransactionalEmailLog_createdAt_idx" ON "TransactionalEmailLog"("createdAt");
