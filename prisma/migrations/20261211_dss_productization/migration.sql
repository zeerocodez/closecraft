-- DSS productization (11 Dec 2026). Additive only, idempotent.
CREATE TABLE IF NOT EXISTS "DssClaimToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'CHECKOUT_CLAIM',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssClaimToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssClaimToken_tokenHash_key" ON "DssClaimToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "DssClaimToken_userId_idx" ON "DssClaimToken"("userId");

CREATE TABLE IF NOT EXISTS "DssEmailOptOut" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DssEmailOptOut_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DssEmailOptOut_email_key" ON "DssEmailOptOut"("email");
