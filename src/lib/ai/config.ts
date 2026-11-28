/**
 * Central AI configuration (Phase AI-3a).
 *
 * Until now every AI call site hardcoded its model — gpt-4o-mini in
 * most services, gpt-4o for the DSS roleplay turns and assessor — so
 * changing a model meant hunting through eleven files. All call sites
 * now read from here:
 *
 * - `fast`    — high-volume, latency-sensitive work (qualification,
 *               drafting, briefs, extraction, practice, recovery).
 * - `quality` — the few places that carry a conversation or grade a
 *               student, where output quality matters more than cost.
 *
 * `hasOpenAiKey()` is the standard key gate the services share. Two
 * services (commitments, recovery) keep stricter service-specific
 * gates that also reject build/test placeholder keys — deliberately
 * not unified.
 */
export const AI_MODELS = {
  fast: 'gpt-4o-mini',
  quality: 'gpt-4o',
} as const;

export type AiModelTier = keyof typeof AI_MODELS;

export function hasOpenAiKey(): boolean {
  return Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 5);
}
