-- Client offer check (grade + redo) stored with the teardown/audit (additive, idempotent).
ALTER TABLE "LeadLeakAudit" ADD COLUMN IF NOT EXISTS "offerGrade" JSONB NOT NULL DEFAULT '{}'::jsonb;
