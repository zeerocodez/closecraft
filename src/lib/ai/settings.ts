/**
 * Per-workspace AI settings (AI-3b).
 *
 * Stored as JSON on Organization.aiSettings (null = defaults). Three
 * toggles, all default ON so an existing workspace sees no behaviour
 * change until someone flips a switch in Settings:
 *
 *   qualification — Revenue Engine AI lead qualification. Off (or over
 *                   the plan's AI_QUALIFICATIONS limit) → the engine
 *                   uses the deterministic extractor fallback instead;
 *                   a lead is never blocked or lost.
 *   draftReplies  — "Draft with AI" / "Personalise with AI" drafting.
 *   leadBriefs    — the Inbox "Conversation Brief" card.
 *   leadRecoveryAgent — AG-1 Lead Recovery Agent (first response +
 *                   follow-up cadence, Tier 3 act-with-approval).
 *                   DEFAULT OFF (unlike the three above): the agent is
 *                   activated per workspace on purpose, after review of
 *                   its approval queue behaviour. Off = kill switch:
 *                   no new agent actions, pending ones are cancelled.
 *
 * Reads are defensive: any failure (including the window before the
 * aiSettings migration is applied to a database) returns the defaults
 * rather than throwing into a request or ingestion path. Writes are
 * NOT defensive — a failed save must surface to the person flipping
 * the switch, never pretend to have saved.
 */
import { db } from '@/lib/db';

export interface AiSettings {
  qualification: boolean;
  draftReplies: boolean;
  leadBriefs: boolean;
  leadRecoveryAgent: boolean;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  qualification: true,
  draftReplies: true,
  leadBriefs: true,
  // AG-1: deliberately default OFF — the Lead Recovery Agent is enabled
  // per workspace as an explicit activation step (see AGENTIC plan §5.8
  // runbook), never as a silent default.
  leadRecoveryAgent: false,
};

const KEYS = Object.keys(DEFAULT_AI_SETTINGS) as (keyof AiSettings)[];

/** Merge a stored/unknown value over the defaults; booleans only. */
export function parseAiSettings(raw: unknown): AiSettings {
  const out: AiSettings = { ...DEFAULT_AI_SETTINGS };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    for (const key of KEYS) {
      if (typeof obj[key] === 'boolean') {
        out[key] = obj[key] as boolean;
      }
    }
  }
  return out;
}

export async function getAiSettings(organizationId: string): Promise<AiSettings> {
  try {
    const org = (await db.organization.findUnique({
      where: { id: organizationId },
    })) as { aiSettings?: unknown } | null;
    return parseAiSettings(org?.aiSettings);
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export async function updateAiSettings(
  organizationId: string,
  patch: Partial<AiSettings>
): Promise<AiSettings> {
  const current = await getAiSettings(organizationId);
  const merged: AiSettings = { ...current };
  for (const key of KEYS) {
    if (typeof patch[key] === 'boolean') {
      merged[key] = patch[key] as boolean;
    }
  }
  // Preserve sibling keys stored in the same JSON (booking settings
  // live under aiSettings.booking; see src/lib/booking/service.ts).
  // Writing only the AI toggles would silently wipe them.
  const org = (await db.organization.findUnique({
    where: { id: organizationId },
  })) as { aiSettings?: unknown } | null;
  const existing =
    org?.aiSettings && typeof org.aiSettings === 'object' && !Array.isArray(org.aiSettings)
      ? (org.aiSettings as Record<string, unknown>)
      : {};
  // The generated Prisma client picks up aiSettings from the schema
  // (prebuild runs `prisma generate`); the cast keeps older generated
  // clients type-checking during the rollout window.
  await db.organization.update({
    where: { id: organizationId },
    data: { aiSettings: { ...existing, ...merged } } as never,
  });
  return merged;
}
