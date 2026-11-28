-- AlterTable
-- AI-3b: per-workspace AI feature toggles, stored as JSON on the
-- organization (null = defaults, every AI feature on). Parsed and
-- defaulted by src/lib/ai/settings.ts. Idempotent so it can be run
-- safely from the Supabase SQL editor as well as `prisma migrate deploy`.
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "aiSettings" JSONB;
