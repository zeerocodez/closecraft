// Tenant-approved objection library.
//
// Source of truth: the workspace's own SalesPlaybook rows. Only playbooks
// the tenant has approved (status ACTIVE) contribute responses. Draft or
// merely reviewed playbooks never surface, and when nothing is approved
// the library is honestly empty — CloseCraft does not invent rebuttals
// in the client's voice.

export interface ObjectionEntry {
  objection: string;
  response: string;
  playbookTitle: string;
}

export interface PlaybookLike {
  title: string;
  status: string; // DRAFT, REVIEWED, ACTIVE, ARCHIVED
  commonObjections: unknown; // Json: [{objection, response}] or ["text", ...]
}

export const APPROVED_PLAYBOOK_STATUS = 'ACTIVE';

function parseEntries(playbook: PlaybookLike): ObjectionEntry[] {
  const raw = playbook.commonObjections;
  if (!Array.isArray(raw)) return [];
  const out: ObjectionEntry[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      // A bare objection string has no tenant-approved response — skip it
      // rather than fabricate one.
      continue;
    }
    if (item && typeof item === 'object') {
      const o = (item as Record<string, unknown>).objection;
      const r = (item as Record<string, unknown>).response;
      if (typeof o === 'string' && o.trim() && typeof r === 'string' && r.trim()) {
        out.push({ objection: o.trim(), response: r.trim(), playbookTitle: playbook.title });
      }
    }
  }
  return out;
}

export function approvedObjectionLibrary(playbooks: PlaybookLike[]): ObjectionEntry[] {
  return playbooks
    .filter((p) => p.status === APPROVED_PLAYBOOK_STATUS)
    .flatMap(parseEntries);
}

export const EMPTY_LIBRARY_NOTE =
  'No tenant-approved objection responses yet. Approve a Sales Playbook (status: Active) with objection/response pairs and they will appear here. CloseCraft will not invent responses in your voice.';

/** Deterministic keyword match of library entries against call context text. */
export function matchObjections(library: ObjectionEntry[], contextText: string, limit = 3): ObjectionEntry[] {
  const hay = contextText.toLowerCase();
  const scored = library.map((entry) => {
    const words = entry.objection.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
    const score = words.filter((w) => hay.includes(w)).length;
    return { entry, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}
