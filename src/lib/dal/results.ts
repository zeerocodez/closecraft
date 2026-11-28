import { db } from "@/lib/db";
import { firstReplyMinutes, median } from "@/lib/results/metrics";

// STRICT TENANT ISOLATION: organizationId comes from the session and is
// enforced on every query below.
//
// Results summary (Phase 4): the enquiry loop's outcomes over the last
// 30 days, computed only from real records —
//   enquiries received  = Lead rows created in the window
//   first reply         = first PROSPECT message -> first outbound reply
//                         (HUMAN or AI) in the same conversation
//   replies sent        = HUMAN messages in the window (inbox replies and
//                         Follow-ups quick-sends both land as HUMAN)
//   deals closed        = leads currently WON whose record last changed
//                         in the window. Lead has no wonAt timestamp, so
//                         updatedAt is the closest honest proxy.
//   value closed        = estimatedValue of those leads (NGN only)

export type ResultsSource = 'WHATSAPP' | 'META_ADS' | 'WEB' | 'OTHER';

export interface ResultsSummary {
  periodDays: number;
  enquiries: { total: number; bySource: Record<ResultsSource, number> };
  firstReply: { medianMinutes: number | null; answered: number; conversations: number };
  repliesSent: number;
  dealsClosed: { count: number; valueNgn: number };
}

const PERIOD_DAYS = 30;

// Source-only classification using the same rules as the Unified Inbox
// (getEnquirySource in InboxClient.tsx, which additionally falls back to
// the conversation channel and phone presence). For aggregate counts the
// recorded Lead.source is the honest signal; unclassifiable leads are
// OTHER rather than guessed.
function classifySource(source: string | null | undefined): ResultsSource {
  const s = String(source || '').toUpperCase();
  if (s.includes('FACEBOOK') || s.includes('META') || s.includes('INSTAGRAM')) return 'META_ADS';
  if (s.includes('WEBSITE') || s.includes('WEB') || s.includes('PUBLIC')) return 'WEB';
  if (s.includes('WHATSAPP')) return 'WHATSAPP';
  return 'OTHER';
}

export async function getResultsSummary(
  organizationId: string,
  now: Date = new Date()
): Promise<ResultsSummary> {
  const start = new Date(now.getTime() - PERIOD_DAYS * 24 * 60 * 60 * 1000);

  const [periodLeads, wonLeads, repliesSent, conversations] = await Promise.all([
    db.lead.findMany({
      where: { organizationId, isArchived: false, createdAt: { gte: start } },
      select: { source: true },
    }),
    db.lead.findMany({
      where: { organizationId, status: 'WON', updatedAt: { gte: start } },
      select: { estimatedValue: true, currency: true },
    }),
    db.message.count({
      where: {
        senderType: 'HUMAN',
        createdAt: { gte: start },
        conversation: { organizationId },
      },
    }),
    db.conversation.findMany({
      where: {
        organizationId,
        messages: { some: { senderType: 'PROSPECT', createdAt: { gte: start } } },
      },
      select: {
        messages: {
          where: { createdAt: { gte: start } },
          orderBy: { createdAt: 'asc' },
          take: 100,
          select: { senderType: true, createdAt: true },
        },
      },
    }),
  ]);

  const bySource: Record<ResultsSource, number> = { WHATSAPP: 0, META_ADS: 0, WEB: 0, OTHER: 0 };
  for (const lead of periodLeads) bySource[classifySource(lead.source)] += 1;

  const valueNgn = wonLeads.reduce((sum, lead) => {
    if (lead.estimatedValue == null) return sum;
    if (lead.currency != null && lead.currency !== 'NGN') return sum;
    return sum + lead.estimatedValue;
  }, 0);

  const replyTimes: number[] = [];
  for (const conversation of conversations) {
    const minutes = firstReplyMinutes(conversation.messages);
    if (minutes !== null) replyTimes.push(minutes);
  }

  return {
    periodDays: PERIOD_DAYS,
    enquiries: { total: periodLeads.length, bySource },
    firstReply: {
      medianMinutes: median(replyTimes),
      answered: replyTimes.length,
      conversations: conversations.length,
    },
    repliesSent,
    dealsClosed: { count: wonLeads.length, valueNgn },
  };
}
