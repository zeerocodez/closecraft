-- DSS cohort Help Room (11 Dec 2026). Additive only: three new
-- tables, no changes to existing tables. Idempotent so it can run
-- safely from the Supabase SQL editor as well as prisma migrate deploy.
CREATE TABLE IF NOT EXISTS "HelpRoomPost" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    "authorStudentId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'QUESTION',
    "promptKey" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HelpRoomPost_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "HelpRoomReply" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorStudentId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'VISIBLE',
    "helpful" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HelpRoomReply_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "HelpRoomReport" (
    "id" TEXT NOT NULL,
    "postId" TEXT,
    "replyId" TEXT,
    "reporterStudentId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HelpRoomReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "HelpRoomPost_cohortId_createdAt_idx" ON "HelpRoomPost"("cohortId", "createdAt");
CREATE INDEX IF NOT EXISTS "HelpRoomPost_organizationId_idx" ON "HelpRoomPost"("organizationId");
CREATE INDEX IF NOT EXISTS "HelpRoomPost_authorStudentId_idx" ON "HelpRoomPost"("authorStudentId");
CREATE INDEX IF NOT EXISTS "HelpRoomReply_postId_createdAt_idx" ON "HelpRoomReply"("postId", "createdAt");
CREATE INDEX IF NOT EXISTS "HelpRoomReply_authorStudentId_helpful_idx" ON "HelpRoomReply"("authorStudentId", "helpful");
CREATE INDEX IF NOT EXISTS "HelpRoomReport_status_createdAt_idx" ON "HelpRoomReport"("status", "createdAt");
