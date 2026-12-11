-- DSS Stage 5 Live Practice & Placement (11 Dec 2026): placement
-- employers and graduate placements. Additive only: two new tables,
-- no changes to existing tables. The employer pays the extern
-- directly; these tables only record the placement and its terms.
-- Idempotent so it can run safely from the Supabase SQL editor as
-- well as `prisma migrate deploy`.
CREATE TABLE IF NOT EXISTS "PlacementEmployer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "type" TEXT NOT NULL DEFAULT 'EXTERNAL',
    "rolesNeeded" TEXT NOT NULL DEFAULT 'BOTH',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "PlacementEmployer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Placement" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "payAmount" DOUBLE PRECISION,
    "payCurrency" TEXT NOT NULL DEFAULT 'NGN',
    "payNote" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,

    CONSTRAINT "Placement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PlacementEmployer_organizationId_idx" ON "PlacementEmployer"("organizationId");
CREATE INDEX IF NOT EXISTS "PlacementEmployer_organizationId_status_idx" ON "PlacementEmployer"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "Placement_organizationId_idx" ON "Placement"("organizationId");
CREATE INDEX IF NOT EXISTS "Placement_studentId_idx" ON "Placement"("studentId");
CREATE INDEX IF NOT EXISTS "Placement_employerId_idx" ON "Placement"("employerId");
CREATE INDEX IF NOT EXISTS "Placement_organizationId_status_idx" ON "Placement"("organizationId", "status");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PlacementEmployer_organizationId_fkey') THEN
        ALTER TABLE "PlacementEmployer" ADD CONSTRAINT "PlacementEmployer_organizationId_fkey"
            FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Placement_organizationId_fkey') THEN
        ALTER TABLE "Placement" ADD CONSTRAINT "Placement_organizationId_fkey"
            FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Placement_studentId_fkey') THEN
        ALTER TABLE "Placement" ADD CONSTRAINT "Placement_studentId_fkey"
            FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Placement_employerId_fkey') THEN
        ALTER TABLE "Placement" ADD CONSTRAINT "Placement_employerId_fkey"
            FOREIGN KEY ("employerId") REFERENCES "PlacementEmployer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
