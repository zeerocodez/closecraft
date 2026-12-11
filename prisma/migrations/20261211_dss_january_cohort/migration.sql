-- DSS January-cohort readiness system (11 Dec 2026). Additive only,
-- idempotent: safe in the Supabase SQL editor or prisma migrate deploy.
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "programme" TEXT;
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "cap" INTEGER NOT NULL DEFAULT 45;
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "applicationDeadline" TIMESTAMP(3);
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'OPEN';
ALTER TABLE "Cohort" ADD COLUMN IF NOT EXISTS "sponsoredSeats" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "DssPod" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "coachName" TEXT,
    "coachUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    CONSTRAINT "DssPod_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DssPod_organizationId_idx" ON "DssPod"("organizationId");
CREATE INDEX IF NOT EXISTS "DssPod_cohortId_idx" ON "DssPod"("cohortId");

ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "podId" TEXT;
ALTER TABLE "Enrollment" ADD COLUMN IF NOT EXISTS "funding" TEXT NOT NULL DEFAULT 'SELF';

CREATE TABLE IF NOT EXISTS "DssReadinessCheck" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "leadId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "result" TEXT NOT NULL,
    "supportFlags" TEXT NOT NULL DEFAULT '[]',
    "answers" TEXT NOT NULL DEFAULT '{}',
    "sponsoredInterest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssReadinessCheck_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DssReadinessCheck_organizationId_idx" ON "DssReadinessCheck"("organizationId");
CREATE INDEX IF NOT EXISTS "DssReadinessCheck_email_idx" ON "DssReadinessCheck"("email");

CREATE TABLE IF NOT EXISTS "DssCoachFeedback" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "sessionId" TEXT NOT NULL,
    "studentUserId" TEXT NOT NULL,
    "coachUserId" TEXT,
    "coachName" TEXT,
    "notes" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssCoachFeedback_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssCoachFeedback_sessionId_key" ON "DssCoachFeedback"("sessionId");
CREATE INDEX IF NOT EXISTS "DssCoachFeedback_organizationId_idx" ON "DssCoachFeedback"("organizationId");
CREATE INDEX IF NOT EXISTS "DssCoachFeedback_studentUserId_idx" ON "DssCoachFeedback"("studentUserId");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DssPod_cohortId_fkey') THEN
        ALTER TABLE "DssPod" ADD CONSTRAINT "DssPod_cohortId_fkey"
            FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Enrollment_podId_fkey') THEN
        ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_podId_fkey"
            FOREIGN KEY ("podId") REFERENCES "DssPod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- Weekend live masterclass per cohort (Emmanuel, 11 Dec 2026).
CREATE TABLE IF NOT EXISTS "DssLiveSession" (
    "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "cohortId" TEXT,
    "title" TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL,
    "joinUrl" TEXT, "replayUrl" TEXT, "hostName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DssLiveSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DssLiveSession_organizationId_idx" ON "DssLiveSession"("organizationId");
CREATE INDEX IF NOT EXISTS "DssLiveSession_cohortId_idx" ON "DssLiveSession"("cohortId");
CREATE INDEX IF NOT EXISTS "DssLiveSession_startsAt_idx" ON "DssLiveSession"("startsAt");
CREATE TABLE IF NOT EXISTS "DssLiveQuestion" (
    "id" TEXT NOT NULL, "organizationId" TEXT, "sessionId" TEXT NOT NULL,
    "studentUserId" TEXT NOT NULL, "studentName" TEXT, "question" TEXT NOT NULL,
    "answered" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssLiveQuestion_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DssLiveQuestion_sessionId_idx" ON "DssLiveQuestion"("sessionId");
CREATE TABLE IF NOT EXISTS "DssLiveAttendance" (
    "id" TEXT NOT NULL, "sessionId" TEXT NOT NULL, "studentUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssLiveAttendance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssLiveAttendance_sessionId_studentUserId_key" ON "DssLiveAttendance"("sessionId", "studentUserId");
CREATE INDEX IF NOT EXISTS "DssLiveAttendance_sessionId_idx" ON "DssLiveAttendance"("sessionId");
