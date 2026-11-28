-- W-4: deliverable quality record — the client's optional 1-5 rating
-- (+ optional comment) captured when they approve a delivery task or
-- sign off a concierge milestone, attributed to the worker who
-- delivered it. One review per deliverable (re-approval updates it).
-- Written idempotently so a re-run is harmless.

-- CreateTable: client quality record for deliverable work
CREATE TABLE IF NOT EXISTS "DeliverableReview" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceTitle" TEXT NOT NULL,
    "workerType" TEXT,
    "staffProfileId" TEXT,
    "professionalProfileId" TEXT,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "reviewerUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliverableReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "DeliverableReview_sourceType_sourceId_key" ON "DeliverableReview"("sourceType", "sourceId");
CREATE INDEX IF NOT EXISTS "DeliverableReview_organizationId_idx" ON "DeliverableReview"("organizationId");
CREATE INDEX IF NOT EXISTS "DeliverableReview_staffProfileId_idx" ON "DeliverableReview"("staffProfileId");
CREATE INDEX IF NOT EXISTS "DeliverableReview_professionalProfileId_idx" ON "DeliverableReview"("professionalProfileId");

-- AddForeignKey (guarded: re-running the migration must not fail)
DO $$ BEGIN
    ALTER TABLE "DeliverableReview" ADD CONSTRAINT "DeliverableReview_staffProfileId_fkey" FOREIGN KEY ("staffProfileId") REFERENCES "StaffProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "DeliverableReview" ADD CONSTRAINT "DeliverableReview_professionalProfileId_fkey" FOREIGN KEY ("professionalProfileId") REFERENCES "ProfessionalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
