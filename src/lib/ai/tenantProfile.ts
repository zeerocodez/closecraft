/**
 * Tenant response profile — every business answers in its own voice.
 *
 * A clinic, a school and a fashion atelier must never receive the
 * same generic draft. The profile is assembled only from what the
 * tenant themselves set: their offer, catalogue (name + price),
 * qualification criteria + questions, tone, knowledge-base facts,
 * disqualifiers and guardrails (Settings → qualification config +
 * Settings → Catalogue). Nothing is invented to fill gaps: a tenant
 * who set nothing gets a short, honest draft that asks their first
 * qualification question — and the setup path is named in Settings.
 */
import { parseQualificationConfig } from '@/lib/capture/scoring';

export interface TenantCatalogueItem {
  name: string;
  description?: string | null;
  price?: number | null;
  currency?: string | null;
}

export interface TenantResponseProfile {
  businessName: string;
  offer: string;
  tone: string;
  knowledgeBase: string[];
  guardrails: string[];
  catalogue: TenantCatalogueItem[];
  criteria: Array<{ label: string; keywords: string[]; required: boolean }>;
  disqualifiers: Array<{ label: string; reason: string }>;
  questions: string[];
  /** True when the tenant set any of offer/catalogue/knowledge/tone. */
  tailored: boolean;
}

export function formatCataloguePrice(item: TenantCatalogueItem): string | null {
  if (item.price === null || item.price === undefined || !Number.isFinite(item.price)) return null;
  const currency = (item.currency || 'NGN').toUpperCase();
  const amount = Math.round(item.price).toLocaleString('en-NG');
  return currency === 'NGN' ? `₦${amount}` : `${currency} ${amount}`;
}

/** Pure builder — shared by loaders and tests. */
export function buildTenantResponseProfile(params: {
  businessName: string;
  qualificationPolicy?: string | null;
  catalogue?: TenantCatalogueItem[];
}): TenantResponseProfile {
  const config = parseQualificationConfig(params.qualificationPolicy);
  const catalogue = (params.catalogue || [])
    .filter((i) => i && typeof i.name === 'string' && i.name.trim())
    .slice(0, 30)
    .map((i) => ({
      name: i.name.trim().slice(0, 160),
      description: i.description?.trim().slice(0, 300) || null,
      price: typeof i.price === 'number' && Number.isFinite(i.price) ? i.price : null,
      currency: i.currency || 'NGN',
    }));
  return {
    businessName: params.businessName,
    offer: config.offer,
    tone: config.tone,
    knowledgeBase: config.knowledgeBase.slice(0, 30),
    guardrails: config.guardrails,
    catalogue,
    criteria: config.fitCriteria.map((c) => ({
      label: c.label, keywords: c.keywords, required: Boolean(c.required),
    })),
    disqualifiers: config.disqualifiers.map((d) => ({ label: d.label, reason: d.reason })),
    questions: config.questions,
    tailored: Boolean(config.offer || catalogue.length || config.knowledgeBase.length),
  };
}

/** Load one tenant's profile. Tenant-scoped; catalogue failure-isolated. */
export async function loadTenantResponseProfile(
  db: any,
  organizationId: string
): Promise<TenantResponseProfile> {
  const [org, catalogue] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, qualificationPolicy: true },
    }),
    db.catalogueItem.findMany({
      where: { organizationId, active: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      take: 30,
      select: { name: true, description: true, price: true, currency: true },
    }).catch(() => []),
  ]);
  return buildTenantResponseProfile({
    businessName: org?.name || 'our team',
    qualificationPolicy: org?.qualificationPolicy,
    catalogue,
  });
}

/**
 * The one question this tenant still needs answered, from their own
 * criteria/questions — or null when the conversation already covers
 * every required criterion. Pure.
 */
export function nextQualificationQuestion(
  profile: TenantResponseProfile,
  prospectText: string
): string | null {
  const text = ` ${String(prospectText || '').toLowerCase()} `;
  for (let i = 0; i < profile.criteria.length; i++) {
    const criterion = profile.criteria[i];
    if (!criterion.required) continue;
    const covered = criterion.keywords.some((k) => k && text.includes(k.toLowerCase()));
    if (!covered) return profile.questions[i] || profile.questions[0] || null;
  }
  return null;
}

/** Catalogue item the prospect is asking about, by name words. Pure. */
export function matchCatalogueItem(
  profile: TenantResponseProfile,
  prospectText: string
): TenantCatalogueItem | null {
  const text = String(prospectText || '').toLowerCase();
  if (!text.trim()) return null;
  let best: { item: TenantCatalogueItem; score: number } | null = null;
  for (const item of profile.catalogue) {
    const words = item.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    const score = words.filter((w) => text.includes(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best?.item ?? null;
}
