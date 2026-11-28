-- W-2: fulfilment worker pay — per-milestone assignees, worker rates
-- snapshotted onto tasks/milestones, the per-service rate card, and the
-- worker payable ledger for delivery tasks + concierge milestones.
-- Written idempotently so a re-run is harmless.

-- AlterTable: worker rate snapshot on delivery tasks
ALTER TABLE "ServiceDeliveryTask" ADD COLUMN IF NOT EXISTS "workerRate" DOUBLE PRECISION;

-- AlterTable: per-milestone assignee + worker rate snapshot
ALTER TABLE "ProjectMilestone" ADD COLUMN IF NOT EXISTS "assignedPartnerId" TEXT;
ALTER TABLE "ProjectMilestone" ADD COLUMN IF NOT EXISTS "workerRate" DOUBLE PRECISION;

-- CreateTable: per-service worker rate card (operator-managed)
CREATE TABLE IF NOT EXISTS "WorkerRateCard" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerRateCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable: worker payables for tasks + milestones
CREATE TABLE IF NOT EXISTS "WorkerPayable" (
    "id" TEXT NOT NULL,
    "workerType" TEXT NOT NULL,
    "staffProfileId" TEXT,
    "professionalProfileId" TEXT,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceTitle" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "status" TEXT NOT NULL DEFAULT 'EARNED',
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "payoutReference" TEXT,
    "payoutDate" TIMESTAMP(3),
    "calculationBasis" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerPayable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "WorkerRateCard_scope_key_key" ON "WorkerRateCard"("scope", "key");
CREATE UNIQUE INDEX IF NOT EXISTS "WorkerPayable_sourceType_sourceId_key" ON "WorkerPayable"("sourceType", "sourceId");
CREATE INDEX IF NOT EXISTS "WorkerPayable_status_idx" ON "WorkerPayable"("status");
CREATE INDEX IF NOT EXISTS "WorkerPayable_staffProfileId_idx" ON "WorkerPayable"("staffProfileId");
CREATE INDEX IF NOT EXISTS "WorkerPayable_professionalProfileId_idx" ON "WorkerPayable"("professionalProfileId");
CREATE INDEX IF NOT EXISTS "ProjectMilestone_assignedPartnerId_idx" ON "ProjectMilestone"("assignedPartnerId");

-- AddForeignKey (guarded: re-running the migration must not fail)
DO $$ BEGIN
    ALTER TABLE "ProjectMilestone" ADD CONSTRAINT "ProjectMilestone_assignedPartnerId_fkey" FOREIGN KEY ("assignedPartnerId") REFERENCES "ProfessionalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "WorkerPayable" ADD CONSTRAINT "WorkerPayable_staffProfileId_fkey" FOREIGN KEY ("staffProfileId") REFERENCES "StaffProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "WorkerPayable" ADD CONSTRAINT "WorkerPayable_professionalProfileId_fkey" FOREIGN KEY ("professionalProfileId") REFERENCES "ProfessionalProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
