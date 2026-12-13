-- WhatsApp approved-template registry (13 Dec 2026).
-- One row per Meta message template per workspace + WhatsApp Business
-- Account (WABA). The Lead Recovery Agent may only send out-of-24h
-- WhatsApp touches from rows with status = 'APPROVED' and
-- purpose = 'LEAD_RECOVERY' whose wabaId matches the workspace's
-- connected WABA. Additive only; no existing table is altered.
-- Idempotent so it can be run safely from the Supabase SQL editor as
-- well as `prisma migrate deploy`. Until it runs, the application is
-- failure-isolated: the registry reads as empty (agent keeps its
-- email fallback) and Settings shows a setup notice.
CREATE TABLE IF NOT EXISTS "WhatsAppTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "wabaId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "purpose" TEXT NOT NULL DEFAULT 'GENERAL',
    "bodyText" TEXT,
    "bodyParams" JSONB,
    "metaTemplateId" TEXT,
    "rawMetaStatus" TEXT,
    "rejectionReason" TEXT,
    "syncSource" TEXT NOT NULL DEFAULT 'MANUAL',
    "lastSyncedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WhatsAppTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WhatsAppTemplate_organizationId_wabaId_name_language_key"
    ON "WhatsAppTemplate" ("organizationId", "wabaId", "name", "language");

CREATE INDEX IF NOT EXISTS "WhatsAppTemplate_organizationId_status_purpose_idx"
    ON "WhatsAppTemplate" ("organizationId", "status", "purpose");

CREATE INDEX IF NOT EXISTS "WhatsAppTemplate_organizationId_wabaId_idx"
    ON "WhatsAppTemplate" ("organizationId", "wabaId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'WhatsAppTemplate_organizationId_fkey'
    ) THEN
        ALTER TABLE "WhatsAppTemplate"
            ADD CONSTRAINT "WhatsAppTemplate_organizationId_fkey"
            FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
