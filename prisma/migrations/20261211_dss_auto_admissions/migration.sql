-- DSS automatic admissions settings (11 Dec 2026). Additive, idempotent.
ALTER TABLE "PlatformSettings" ADD COLUMN IF NOT EXISTS "dssAutoAccept" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PlatformSettings" ADD COLUMN IF NOT EXISTS "dssAutoScholarship" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "PlatformSettings" ADD COLUMN IF NOT EXISTS "dssReadinessThreshold" TEXT NOT NULL DEFAULT 'READY_WITH_SUPPORT';
