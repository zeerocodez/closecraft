-- Public Teardown/Audit intake -> admin audit workspace link (additive, idempotent).
ALTER TABLE "LeadLeakAudit" ADD COLUMN IF NOT EXISTS "leadId" TEXT;
CREATE INDEX IF NOT EXISTS "LeadLeakAudit_leadId_idx" ON "LeadLeakAudit"("leadId");
