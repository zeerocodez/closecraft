-- DSS course builder (Emmanuel, 11 Dec 2026). Additive only, idempotent:
-- safe in the Supabase SQL editor or prisma migrate deploy.
CREATE TABLE IF NOT EXISTS "DssCourseCatalogue" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "tagline" TEXT,
    "outcome" TEXT,
    "durationWeeks" INTEGER,
    "level" TEXT NOT NULL DEFAULT 'Beginner',
    "instalmentOptions" TEXT NOT NULL DEFAULT '2',
    "catalogueOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssCourseCatalogue_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssCourseCatalogue_courseId_key" ON "DssCourseCatalogue"("courseId");
CREATE INDEX IF NOT EXISTS "DssCourseCatalogue_organizationId_status_idx" ON "DssCourseCatalogue"("organizationId", "status");
