-- AG-1 Lead Recovery Agent: structured payload on RevenueAction.
-- Holds the agent's draft (never overwritten), channel, cadence state,
-- human decision record and idempotency send key for agent-owned actions.
-- Additive only; existing rows keep payload = NULL and are unaffected.
-- Idempotent so it can be run safely from the Supabase SQL editor as
-- well as `prisma migrate deploy`.
ALTER TABLE "RevenueAction" ADD COLUMN IF NOT EXISTS "payload" JSONB;
