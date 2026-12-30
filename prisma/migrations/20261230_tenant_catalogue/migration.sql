-- Tenant catalogue (30 Dec 2026): each workspace's own products/services
-- with price + photo/video, sent from the Inbox as WhatsApp media.
-- Additive, idempotent — safe in Supabase SQL editor.
CREATE TABLE IF NOT EXISTS "CatalogueItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "price" DOUBLE PRECISION,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "mediaType" TEXT,
    "mediaId" TEXT,
    "mediaUrl" TEXT,
    "mediaFileName" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CatalogueItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CatalogueItem_organizationId_active_idx" ON "CatalogueItem"("organizationId", "active");
ALTER TABLE "CatalogueItem" ENABLE ROW LEVEL SECURITY;
