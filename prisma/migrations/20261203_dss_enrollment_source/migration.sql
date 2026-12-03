-- DSS Phase 1: audit marker distinguishing admin-granted COMP (₦0)
-- enrolments from enrolments written by the billing path (PAID).
-- Additive only; existing rows default to PAID, which matches the billing
-- path being their only writer to date. Idempotent so it can be run
-- safely from the Supabase SQL editor as well as `prisma migrate deploy`.
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'PAID';
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "grantedById" TEXT;
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "grantedAt" TIMESTAMP(3);
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "grantReason" TEXT;
