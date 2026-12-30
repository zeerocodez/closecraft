-- Inbound customer media for the Inbox (30 Dec 2026): customer
-- photos/videos/voice notes/documents display in the thread.
-- Additive, idempotent — safe in Supabase SQL editor.
CREATE TABLE IF NOT EXISTS "MessageMedia" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "metaMediaId" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MessageMedia_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MessageMedia_messageId_key" ON "MessageMedia"("messageId");
CREATE INDEX IF NOT EXISTS "MessageMedia_organizationId_createdAt_idx" ON "MessageMedia"("organizationId", "createdAt");
ALTER TABLE "MessageMedia" ENABLE ROW LEVEL SECURITY;
