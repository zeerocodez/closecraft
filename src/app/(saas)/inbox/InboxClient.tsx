'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { formatWhatsAppUrl } from '@/lib/whatsapp';
import { assignLeadToUser } from '@/app/(saas)/actions';
import { EmptyState } from '@/components/ui/EmptyState';
import { guidedNextStep, leadStatusLabel } from '@/lib/inbox/nextStep';
import { 
  MessageSquare, 
  Send, 
  Sparkles, 
  Clock, 
  User, 
  Phone, 
  Mail, 
  Globe, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight, 
  ExternalLink, 
  Bot, 
  UserCheck, 
  Pause, 
  Flame,
  Search,
  Check,
  CheckCheck,
  ShieldCheck,
  ChevronDown,
  Megaphone,
  PanelRight,
  RefreshCw,
  CalendarCheck,
  ListChecks,
  X
} from 'lucide-react';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface InboxClientProps {
  initialLeads: any[];
  teamMembers?: TeamMember[];
  currentUserId?: string;
  /** Lead named by a ?leadId= deep link, already scoped to this workspace. */
  initialLeadId?: string;
}

// Enquiry sources unified in this inbox. An enquiry's origin is recorded
// on Lead.source (e.g. WHATSAPP, FACEBOOK_LEAD_AD, WEBSITE_WIDGET); the
// conversation channel only records how replies go out, so it is used
// here purely as a fallback signal.
export type EnquirySource = 'WHATSAPP' | 'META_ADS' | 'WEB' | 'OTHER';

export function getEnquirySource(lead: any): EnquirySource {
  const s = String(lead?.source || '').toUpperCase();
  if (s.includes('FACEBOOK') || s.includes('META') || s.includes('INSTAGRAM')) return 'META_ADS';
  if (s.includes('WEBSITE') || s.includes('WEB') || s.includes('PUBLIC')) return 'WEB';
  if (s.includes('WHATSAPP')) return 'WHATSAPP';
  const channel = lead?.conversations?.[0]?.channel;
  if (channel === 'WHATSAPP') return 'WHATSAPP';
  if (channel === 'WEB') return 'WEB';
  return lead?.phone ? 'WHATSAPP' : 'OTHER';
}

export const ENQUIRY_SOURCE_LABEL: Record<EnquirySource, string> = {
  WHATSAPP: 'WhatsApp',
  META_ADS: 'Meta Ads',
  WEB: 'Web Capture',
  OTHER: 'Other',
};

/**
 * Unread inbound messages for one lead: PROSPECT messages nobody on the
 * team has opened yet. Inbound read-state lives on Message.readAt (for
 * PROSPECT messages that column means "read by the team"; WhatsApp
 * receipts only ever set it on outbound messages).
 */
function countUnreadMessages(lead: any): number {
  let count = 0;
  for (const conv of lead?.conversations || []) {
    for (const msg of conv?.messages || []) {
      if (msg.senderType === 'PROSPECT' && !msg.readAt) count += 1;
    }
  }
  return count;
}

export default function InboxClient({
  initialLeads,
  teamMembers = [],
  currentUserId,
  initialLeadId
}: InboxClientProps) {
  const router = useRouter();

  // Local leads state synced cleanly with live webhook refreshes
  const [leads, setLeads] = useState<any[]>(initialLeads);

  useEffect(() => {
    setLeads(initialLeads);
  }, [initialLeads]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        router.refresh();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [router]);

  // Filters & Navigation State
  const [activeChannelFilter, setActiveChannelFilter] = useState<'ALL' | 'WHATSAPP' | 'META_ADS' | 'WEB' | 'HANDOFF' | 'HOT'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLeadId, setActiveLeadId] = useState<string | null>(
    (initialLeadId && initialLeads.some((l) => l.id === initialLeadId) ? initialLeadId : initialLeads[0]?.id) || null
  );
  const [composerText, setComposerText] = useState('');
  const [internalNoteMode, setInternalNoteMode] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isDrafting, setIsDrafting] = useState(false);
  const [leadBrief, setLeadBrief] = useState<{
    summary: string;
    leadWants: string;
    blockers: string;
    nextStep: string;
    source: 'AI' | 'FALLBACK';
  } | null>(null);
  const [isBriefing, setIsBriefing] = useState(false);
  // A deep link names one enquiry — open its conversation on mobile too,
  // not the list the person would have to search through.
  const [mobileTab, setMobileTab] = useState<'LIST' | 'CHAT' | 'CONTEXT'>(initialLeadId ? 'CHAT' : 'LIST');
  const [isAssigning, startAssignTransition] = useTransition();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const composerRef = React.useRef<HTMLTextAreaElement>(null);

  // Human Takeover / AI Pause state per conversation
  const [pausedAiLeads, setPausedAiLeads] = useState<Record<string, boolean>>({});
  const [showInspector, setShowInspector] = useState(false);

  // Lead details stay closed until asked for — the conversation gets the
  // room. (Auto-opening the inspector on wide screens cramped the thread
  // into a third column; Emmanuel's trial run, 30 Dec 2026.)
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Quick Response Presets — shown contextually under the guided step so
  // the composer offers the words for the step the client is actually on.
  const quickTemplates = [
    { label: 'Book Demo 📅', text: 'Hi! Let’s schedule a brief 15-minute walkthrough to review your revenue targets. What time works best for you this week?' },
    { label: 'Send Scoped Quote 📄', text: 'Thanks for clarifying your requirements. I have prepared our verified scope and proposal for your review. Would you like me to share the link here?' },
    { label: 'Diagnose Objection 🎯', text: 'Completely understand your perspective. To make sure we address your exact hesitation, is your primary concern around implementation timeline or ROI velocity?' },
    { label: 'Request WhatsApp Call 📞', text: 'Are you available for a quick 5-minute WhatsApp audio call right now to align on next steps?' }
  ];

  // Enquiry counts per source, for the filter chips
  const sourceCounts: Record<EnquirySource, number> = { WHATSAPP: 0, META_ADS: 0, WEB: 0, OTHER: 0 };
  leads.forEach((l) => { sourceCounts[getEnquirySource(l)] += 1; });

  // 1. Filter Leads
  const filteredLeads = leads.filter((lead) => {
    const enquirySource = getEnquirySource(lead);
    if (activeChannelFilter === 'WHATSAPP' && enquirySource !== 'WHATSAPP') return false;
    if (activeChannelFilter === 'META_ADS' && enquirySource !== 'META_ADS') return false;
    if (activeChannelFilter === 'WEB' && enquirySource !== 'WEB') return false;
    if (activeChannelFilter === 'HOT') {
      const intent = lead.buyingIntent || 0;
      if (intent < 70) return false;
    }
    if (activeChannelFilter === 'HANDOFF') {
      const latestMsg = lead.conversations?.[0]?.messages?.[0];
      const needsHuman = lead.status === 'ENGAGED' || latestMsg?.senderType === 'PROSPECT';
      if (!needsHuman) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = lead.name?.toLowerCase().includes(q);
      const matchPhone = lead.phone?.toLowerCase().includes(q);
      const matchEmail = lead.email?.toLowerCase().includes(q);
      if (!matchName && !matchPhone && !matchEmail) return false;
    }

    return true;
  });

  // Ensure active lead exists
  let currentActiveId = activeLeadId;
  if (!filteredLeads.find((l) => l.id === currentActiveId)) {
    currentActiveId = filteredLeads[0]?.id || null;
  }

  const activeLead = filteredLeads.find((l) => l.id === currentActiveId);
  const activeConversation = activeLead?.conversations?.[0];

  // True read-state: opening a conversation marks its inbound messages as
  // read — optimistically here, persisted via /api/messages/read. If the
  // persist call fails, the next page load shows the true unread state
  // again rather than pretending the messages were read.
  const activeConversationId = activeConversation?.id;
  const activeUnreadCount = activeLead ? countUnreadMessages(activeLead) : 0;
  useEffect(() => {
    if (!activeConversationId || activeUnreadCount === 0) return;
    const readAt = new Date().toISOString();
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== activeLeadId) return l;
        return {
          ...l,
          conversations: (l.conversations || []).map((c: any) =>
            c.id !== activeConversationId
              ? c
              : {
                  ...c,
                  messages: (c.messages || []).map((m: any) =>
                    m.senderType === 'PROSPECT' && !m.readAt ? { ...m, readAt } : m
                  ),
                }
          ),
        };
      })
    );
    fetch('/api/messages/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: activeConversationId }),
    }).catch(() => {
      // Silent by design — see the comment above.
    });
  }, [activeConversationId, activeUnreadCount, activeLeadId]);
  const messages = activeConversation?.messages ? [...activeConversation.messages].reverse() : [];
  const activeDeal = activeLead?.deals?.[0];
  const activeDealAmount = activeDeal 
    ? `₦${(activeDeal.amount).toLocaleString()}` 
    : (activeLead?.estimatedValue ? `₦${activeLead.estimatedValue.toLocaleString()}` : 'No Deal Linked');
  const activeNextAction = activeLead?.revenueActions?.[0];

  const isAiPaused = activeLead ? Boolean(pausedAiLeads[activeLead.id]) : false;

  const toggleAiHandoff = () => {
    if (!activeLead) return;
    setPausedAiLeads((prev) => ({
      ...prev,
      [activeLead.id]: !prev[activeLead.id]
    }));
  };

  const handleSelectLead = (id: string) => {
    setActiveLeadId(id);
    setMobileTab('CHAT');
  };

  // Team Member Assignment Handler
  const handleAssignLead = (targetUserId: string) => {
    if (!activeLead) return;

    const assignedMember = teamMembers.find((m) => m.id === targetUserId);
    const assignedName = assignedMember?.name || 'Unassigned';

    // Optimistically update local state
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id === activeLead.id) {
          return {
            ...l,
            assignedUserId: targetUserId || null,
            assignedUser: assignedMember ? { id: assignedMember.id, name: assignedMember.name, email: assignedMember.email } : null,
          };
        }
        return l;
      })
    );

    startAssignTransition(async () => {
      try {
        if (targetUserId) {
          await assignLeadToUser(activeLead.id, targetUserId, assignedMember?.role);
          showToast(`✅ Lead assigned to ${assignedName}`);
        }
      } catch (err: any) {
        showToast(err.message || 'Failed to update assignment');
        router.refresh();
      }
    });
  };

  // AI Copilot (Phase AI-1): draft a reply from the conversation and the
  // lead's intel, and drop it into the composer. The human still edits
  // and sends — the draft is never sent automatically.
  const handleDraftWithAi = async () => {
    if (!activeLead || isDrafting) return;
    setIsDrafting(true);
    try {
      const res = await fetch('/api/ai/draft-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: activeLead.id, purpose: 'REPLY' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'draft failed');
      if (data.draft) {
        setComposerText(data.draft);
        showToast(
          data.source === 'AI'
            ? 'AI draft ready — edit it, then Send reply'
            : 'Template draft inserted (AI unavailable) — edit it, then Send reply'
        );
      }
    } catch (err) {
      showToast(err instanceof Error && err.message !== 'draft failed' ? err.message : 'Could not draft a reply — please try again');
    } finally {
      setIsDrafting(false);
    }
  };

  // AI lead brief (Phase AI-2): an on-demand structured summary in the
  // Lead Intel panel. A brief belongs to one lead — clear it on switch.
  useEffect(() => {
    setLeadBrief(null);
  }, [activeLead?.id]);

  const handleGenerateBrief = async () => {
    if (!activeLead || isBriefing) return;
    setIsBriefing(true);
    try {
      const res = await fetch('/api/ai/lead-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: activeLead.id }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'brief failed');
      setLeadBrief(data);
    } catch (err) {
      showToast(err instanceof Error && err.message !== 'brief failed' ? err.message : 'Could not generate a brief — please try again');
    } finally {
      setIsBriefing(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerText.trim() || !activeLead || isSending) return;

    setIsSending(true);
    const content = composerText.trim();

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConversation?.id,
          leadId: activeLead.id,
          content,
          senderType: 'HUMAN',
          internalNote: internalNoteMode,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setComposerText('');

        // Report the dispatch outcome truthfully: a WhatsApp reply is only
        // "sent" when Meta accepted it. Dry-run mode logs without sending.
        if (data.internalNote) {
          showToast('Internal note saved — not sent to the customer');
        } else if (data.dispatch?.deliveryStatus === 'SENT') {
          showToast('Message sent via WhatsApp');
        } else if (data.dispatch?.dryRun) {
          showToast('Live WhatsApp dispatch is off — message logged only, not sent');
        } else if (data.dispatch) {
          showToast(data.dispatch.error || 'WhatsApp delivery failed — the message is marked failed in the thread');
        } else {
          showToast('Message logged');
        }
        // Optimistically add message
        if (data.message) {
          setLeads((prev) =>
            prev.map((l) => {
              if (l.id === activeLead.id) {
                const convs = [...(l.conversations || [])];
                if (convs.length > 0) {
                  convs[0] = {
                    ...convs[0],
                    messages: [data.message, ...(convs[0].messages || [])],
                  };
                }
                return { ...l, conversations: convs };
              }
              return l;
            })
          );
        }
        router.refresh();
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Failed to send message');
      }
    } catch (err) {
      console.error('Failed to send message:', err);
      showToast('Network error sending message');
    } finally {
      setIsSending(false);
    }
  };

  const handleDirectWhatsAppOutreach = async () => {
    if (!activeLead?.phone) return;
    const draft = composerText.trim() || `Hi ${activeLead.name}, this is your sales advisor from CloseCraft. Let's discuss your requirements.`;
    const url = formatWhatsAppUrl(activeLead.phone, draft);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    try {
      await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConversation?.id,
          leadId: activeLead.id,
          content: draft,
          senderType: 'HUMAN',
          internalNote: internalNoteMode,
        }),
      });
      setComposerText('');
      showToast('WhatsApp outreach recorded');
      router.refresh();
    } catch (err) {
      console.error('Failed to log WhatsApp outreach:', err);
    }
  };

  const assignedRep = activeLead?.assignedUser || teamMembers.find((m) => m.id === activeLead?.assignedUserId);

  // Guided next step: Reply → Qualify → Book, one dominant action, whose
  // move stated. Derived from real state in src/lib/inbox/nextStep.ts.
  const myRole = teamMembers.find((m) => m.id === currentUserId)?.role || '';
  const guided = activeLead
    ? guidedNextStep(activeLead, {
        currentUserId,
        role: myRole,
        assignedName: assignedRep?.name || null,
      })
    : null;

  const focusComposer = () => {
    setInternalNoteMode(false);
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const claimAction = async (action: 'claim' | 'takeover' | 'release') => {
    if (!activeLead) return;
    const res = await fetch('/api/inbox/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leadId: activeLead.id, action }),
    });
    const data = await res.json().catch(() => ({}));
    showToast(
      res.ok
        ? action === 'claim'
          ? 'Conversation claimed — it is yours. Now send the first reply.'
          : action === 'takeover'
            ? 'Taken over — assigned to you'
            : 'Released to open pool'
        : data.error || 'Could not update assignment'
    );
    router.refresh();
  };

  const handleGuidedCta = () => {
    if (!activeLead || !guided) return;
    switch (guided.id) {
      case 'claim':
        void claimAction('claim');
        break;
      case 'teammate':
        void claimAction('takeover');
        break;
      case 'reply':
        focusComposer();
        void handleDraftWithAi();
        break;
      case 'qualify':
        setComposerText(
          `Thanks ${activeLead.name?.split(' ')[0] || 'there'} — so I point you to the right option: what exactly do you need, what budget range are you working with, and when would you like to start?`
        );
        focusComposer();
        break;
      case 'waiting':
        setComposerText(
          `Hi ${activeLead.name?.split(' ')[0] || 'there'}, just checking you saw my last message. Happy to answer any question here — what would help you decide?`
        );
        focusComposer();
        break;
      case 'book':
        router.push(`/appointments?leadId=${activeLead.id}&book=1`);
        break;
      case 'booked':
        router.push(`/appointments?leadId=${activeLead.id}`);
        break;
      default:
        break;
    }
  };

  return (
    <div className="flex flex-col flex-1 bg-[#0f1214] border border-white/10 rounded-2xl overflow-hidden shadow-2xl card-sheen min-h-0 relative">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute top-3 right-4 z-50 px-4 py-2 bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-emerald-950/40 animate-in fade-in slide-in-from-top-2">
          {toastMessage}
        </div>
      )}

      {/* Mobile Screen Switcher Bar */}
      <div className="lg:hidden flex border-b border-white/5 bg-[#0a0d12] text-xs font-bold shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('LIST')}
          className={`flex-1 py-3 text-center transition-colors border-b-2 ${
            mobileTab === 'LIST' 
              ? 'text-emerald-400 border-emerald-400 bg-emerald-500/10' 
              : 'text-gray-400 border-transparent hover:text-white'
          }`}
        >
          Conversations ({filteredLeads.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('CHAT')}
          disabled={!activeLead}
          className={`flex-1 py-3 text-center transition-colors border-b-2 ${
            mobileTab === 'CHAT' 
              ? 'text-emerald-400 border-emerald-400 bg-emerald-500/10' 
              : 'text-gray-400 border-transparent hover:text-white disabled:opacity-40'
          }`}
        >
          Conversation
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('CONTEXT')}
          disabled={!activeLead}
          className={`flex-1 py-3 text-center transition-colors border-b-2 ${
            mobileTab === 'CONTEXT' 
              ? 'text-emerald-400 border-emerald-400 bg-emerald-500/10' 
              : 'text-gray-400 border-transparent hover:text-white disabled:opacity-40'
          }`}
        >
          Details
        </button>
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* =========================================================================
            PANE 1: Conversation List (Triage Stream)
            ========================================================================= */}
        <section
          className={`w-full lg:w-[300px] xl:w-[320px] shrink-0 border-r border-white/5 flex flex-col bg-[#0a0d12] h-full overflow-hidden ${
            mobileTab !== 'LIST' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Search & Channel Filters */}
          <div className="p-4 border-b border-white/5 space-y-3 shrink-0">
            {/* Search Box */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#161a1d] border border-white/10 rounded-xl py-2.5 pl-9 pr-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 transition-colors"
              />
            </div>

            {/* Source Filters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-nowrap">
              <button
                type="button"
                onClick={() => setActiveChannelFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeChannelFilter === 'ALL'
                    ? 'bg-emerald-500 text-slate-950 font-extrabold'
                    : 'bg-white/5 hover:bg-white/10 text-gray-400'
                }`}
              >
                All ({leads.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveChannelFilter('WHATSAPP')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeChannelFilter === 'WHATSAPP'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/5 hover:bg-white/10 text-gray-400'
                }`}
              >
                <MessageSquare size={12} /> WhatsApp ({sourceCounts.WHATSAPP})
              </button>
              <button
                type="button"
                onClick={() => setActiveChannelFilter('META_ADS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeChannelFilter === 'META_ADS'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/5 hover:bg-white/10 text-gray-400'
                }`}
              >
                <Megaphone size={12} /> Meta Ads ({sourceCounts.META_ADS})
              </button>
              <button
                type="button"
                onClick={() => setActiveChannelFilter('WEB')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeChannelFilter === 'WEB'
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/5 hover:bg-white/10 text-gray-400'
                }`}
              >
                <Globe size={12} /> Web Capture ({sourceCounts.WEB})
              </button>
              <button
                type="button"
                onClick={() => setActiveChannelFilter('HOT')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                  activeChannelFilter === 'HOT'
                    ? 'bg-amber-500 text-black'
                    : 'bg-white/5 hover:bg-white/10 text-amber-400'
                }`}
              >
                <Flame size={12} /> Hot
              </button>
              <button
                type="button"
                onClick={() => setActiveChannelFilter('HANDOFF')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeChannelFilter === 'HANDOFF'
                    ? 'bg-emerald-500 text-slate-950 font-extrabold'
                    : 'bg-white/5 hover:bg-white/10 text-gray-400'
                }`}
              >
                Needs reply
              </button>
            </div>
          </div>

          {/* Conversation Cards Stream */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {filteredLeads.length === 0 ? (
              leads.length === 0 ? (
                <EmptyState
                  title="No enquiries yet."
                  description="Connect WhatsApp or Meta Lead Ads and every enquiry lands here, ready to reply to."
                  icon="MessageSquare"
                  action={{ label: 'Connect WhatsApp', href: '/settings#whatsapp' }}
                  secondaryAction={{ label: 'Connect Meta Ads', href: '/settings#meta-ads' }}
                />
              ) : (
                <EmptyState
                  title="No active conversations matching criteria."
                  description="Conversations matching the current filter and search will appear here."
                  icon="MessageSquare"
                />
              )
            ) : (
              filteredLeads.map((lead) => {
                const latestMsg = lead.conversations?.[0]?.messages?.[0];
                const isSelected = lead.id === currentActiveId;
                const isHot = lead.buyingIntent && lead.buyingIntent >= 70;
                const unreadCount = countUnreadMessages(lead);
                const source = getEnquirySource(lead);
                const deal = lead.deals?.[0];
                const dealVal = deal ? `₦${(deal.amount / 1000).toFixed(0)}k` : null;
                const assigned = lead.assignedUser || teamMembers.find((m) => m.id === lead.assignedUserId);

                return (
                  <article
                    key={lead.id}
                    onClick={() => handleSelectLead(lead.id)}
                    className={`p-4 rounded-2xl cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-emerald-500/10 border border-emerald-500/40 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-400/20'
                        : 'bg-white/[0.02] hover:bg-white/5 border border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-sm shrink-0">
                          {lead.name?.substring(0, 2).toUpperCase() || 'LD'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white text-sm truncate">{lead.name}</span>
                            {isHot && (
                              <span title="High Intent Lead">
                                <Flame size={12} className="text-amber-400 fill-amber-400 shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500 truncate">
                            {lead.phone || lead.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {latestMsg && (
                          <span className="text-[11px] text-gray-500 font-mono">
                            {new Date(latestMsg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                        {unreadCount > 0 && (
                          <span
                            title={`${unreadCount} unread message${unreadCount === 1 ? '' : 's'}`}
                            className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold inline-flex items-center justify-center"
                          >
                            {unreadCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Latest Message Preview */}
                    {latestMsg && (
                      <p className={`text-xs line-clamp-2 mb-2.5 leading-relaxed ${unreadCount > 0 ? 'text-gray-200 font-medium' : 'text-gray-400'}`}>
                        <strong className="text-gray-300 font-medium">
                          {latestMsg.senderType === 'PROSPECT' ? '' : latestMsg.senderType === 'AI' ? 'AI draft: ' : 'You: '}
                        </strong>
                        {latestMsg.content}
                      </p>
                    )}

                    {/* Badges Strip */}
                    <div className="flex items-center justify-between text-[10px] pt-2.5 border-t border-white/5">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className={`px-2 py-0.5 rounded-md font-bold uppercase tracking-wider text-[9px] inline-flex items-center gap-1 ${
                          source === 'WHATSAPP'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : source === 'META_ADS'
                            ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                            : source === 'WEB'
                            ? 'bg-violet-500/10 text-violet-400 border border-violet-500/20'
                            : 'bg-white/5 text-gray-400 border border-white/10'
                        }`}>
                          {source === 'WHATSAPP' ? <MessageSquare size={10} /> : source === 'META_ADS' ? <Megaphone size={10} /> : source === 'WEB' ? <Globe size={10} /> : null}
                          {ENQUIRY_SOURCE_LABEL[source]}
                        </span>

                        {assigned && (
                          <span className="text-[10px] text-gray-400 font-medium truncate flex items-center gap-0.5">
                            <User size={10} className="text-emerald-400 shrink-0" />
                            {assigned.name?.split(' ')[0]}
                          </span>
                        )}
                      </div>

                      {dealVal && (
                        <span className="font-mono text-emerald-400 font-bold text-xs shrink-0">
                          {dealVal}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* =========================================================================
            PANE 2: Omnichannel Conversation Thread & Composer (Expanded Primary Workspace)
            ========================================================================= */}
        <section
          className={`flex-1 min-w-0 flex flex-col bg-[#0f1214] h-full overflow-hidden ${
            mobileTab !== 'CHAT' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {activeLead ? (
            <>
              {/* Conversation Header */}
              <header className="px-5 py-4 bg-[#0a0d12]/85 backdrop-blur-md border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-sm shadow-md shrink-0">
                    {activeLead.name?.substring(0, 2).toUpperCase() || 'LD'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-serif font-bold text-white text-base md:text-lg truncate">{activeLead.name}</h2>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 shrink-0">
                        {leadStatusLabel(activeLead.status)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-400 truncate mt-0.5">
                      <span className="font-mono">{activeLead.phone || activeLead.email}</span>
                      <span>•</span>
                      <span className="text-emerald-400 font-medium">{ENQUIRY_SOURCE_LABEL[getEnquirySource(activeLead)]} enquiry</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Toggle Lead Intelligence Inspector Drawer */}
                  <button
                    type="button"
                    onClick={() => setShowInspector((prev) => !prev)}
                    className={`hidden lg:inline-flex px-3 py-2 rounded-xl text-xs font-semibold items-center gap-1.5 transition-all border whitespace-nowrap ${
                      showInspector
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-white/5 hover:bg-white/10 text-gray-200 border-white/10'
                    }`}
                    title="Show or hide lead details (Lead Intel)"
                  >
                    <PanelRight size={14} />
                    <span>Details</span>
                  </button>

                  {/* Manual Refresh */}
                  <button
                    type="button"
                    onClick={() => {
                      router.refresh();
                      showToast('Inbox synced');
                    }}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 transition-colors"
                    title="Refresh inbox"
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>
              </header>

              {/* Guided next step — the client always knows what to do next */}
              {guided && (
                <div className="px-4 md:px-6 pt-4 shrink-0">
                  <div className="mx-auto max-w-3xl rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 md:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                        <ListChecks size={13} /> Your next step
                      </span>
                      <span className="text-[11px] font-semibold text-gray-400">{guided.whoseMove}</span>
                    </div>
                    {/* Reply → Qualify → Book rail */}
                    <ol className="mt-3 flex items-center gap-2" aria-label="Progress: reply, qualify, book">
                      {guided.rail.map((step, i) => (
                        <li key={step.id} className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              step.state === 'done'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : step.state === 'current'
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'bg-white/5 text-gray-500'
                            }`}
                            aria-current={step.state === 'current' ? 'step' : undefined}
                          >
                            {step.state === 'done' ? <Check size={11} /> : <span>{i + 1}</span>}
                            {step.label}
                          </span>
                          {i < guided.rail.length - 1 && <span className="h-px w-4 bg-white/15" aria-hidden="true" />}
                        </li>
                      ))}
                    </ol>
                    <h3 className="mt-3 text-base md:text-lg font-bold text-white">{guided.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-gray-300">{guided.detail}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {guided.ctaLabel && (
                        <button
                          type="button"
                          onClick={handleGuidedCta}
                          disabled={guided.id === 'reply' && isDrafting}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-md shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {guided.id === 'book' || guided.id === 'booked' ? <CalendarCheck size={15} /> : <Sparkles size={15} />}
                          {guided.id === 'reply' && isDrafting ? 'Drafting…' : guided.ctaLabel}
                        </button>
                      )}
                      {guided.id !== 'viewer' && activeLead.assignedUserId === currentUserId && (
                        <button
                          type="button"
                          onClick={() => void claimAction('release')}
                          className="min-h-[44px] rounded-xl px-3 py-2 text-xs font-semibold text-gray-400 transition hover:bg-white/5 hover:text-gray-200"
                        >
                          Release to team
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* AI Auto-Pilot Warning Banner */}
              {isAiPaused && (
                <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-300 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <UserCheck size={14} />
                    <span>AI auto-responder paused. Rep is responding directly to this prospect.</span>
                  </div>
                  <button 
                    type="button" 
                    onClick={toggleAiHandoff} 
                    className="underline text-[11px] font-bold hover:text-white"
                  >
                    Resume AI
                  </button>
                </div>
              )}

              {/* Message Thread Scroll Area */}
              <div className="flex-1 overflow-y-auto px-4 py-6 md:px-6 md:py-8">
                <div className="mx-auto flex max-w-3xl flex-col space-y-5">
                {messages.length === 0 ? (
                  <EmptyState
                    title="No messages yet — you make the first move."
                    description="Follow Your next step above: draft a reply with AI, edit it in your own words, and send. Then qualify, then book the call."
                    icon="MessageSquare"
                    className="flex-1"
                  />
                ) : (
                  messages.map((msg: any) => {
                    const isProspect = msg.senderType === 'PROSPECT';
                    const isAi = msg.senderType === 'AI';
                    const isNote = msg.senderType === 'INTERNAL_NOTE';

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[85%] ${
                          isProspect ? 'items-start self-start' : 'items-end self-end'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1.5 px-1">
                          <span className="text-[11px] text-gray-500 font-mono">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span className={`text-[11px] uppercase font-bold tracking-wider ${
                            isProspect ? 'text-gray-400' : isAi ? 'text-emerald-400' : 'text-emerald-300'
                          }`}>
                            {isProspect ? (activeLead.name?.split(' ')[0] || 'Prospect') : isNote ? 'Internal note — team only' : isAi ? 'AI draft' : 'Your team'}
                          </span>
                        </div>

                        <div
                          className={`p-4 rounded-2xl text-sm leading-relaxed shadow-md ${
                            isProspect
                              ? 'bg-[#161a1d] border border-white/10 text-gray-200 rounded-tl-sm'
                              : isNote
                              ? 'bg-amber-950/40 border border-amber-500/40 text-amber-100 rounded-tr-sm'
                              : isAi
                              ? 'bg-emerald-950/20 border border-emerald-500/30 text-white rounded-tr-sm'
                              : 'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white rounded-tr-sm shadow-emerald-950/30'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.content}</p>

                          {/* WhatsApp Delivery Receipt Indicators for Outbound Messages */}
                          {!isProspect && !isNote && (
                            <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-end gap-2 text-[10px]">
                              {msg.status === 'READ' || msg.readAt ? (
                                <span className="inline-flex items-center gap-1 text-cyan-300 font-mono font-medium">
                                  <CheckCheck size={12} className="text-cyan-300" /> Read
                                </span>
                              ) : msg.status === 'DELIVERED' || msg.deliveredAt ? (
                                <span className="inline-flex items-center gap-1 text-emerald-200 font-mono">
                                  <CheckCheck size={12} className="text-emerald-200" /> Delivered
                                </span>
                              ) : msg.status === 'SENT' ? (
                                <span className="inline-flex items-center gap-1 text-emerald-200 font-mono">
                                  <Check size={11} className="text-emerald-200" /> Sent
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-200/90 font-mono">
                                  <CheckCheck size={12} /> Logged
                                </span>
                              )}

                              {msg.providerMessageId && (
                                <span
                                  className="text-[9px] font-mono text-white/50 bg-black/20 px-1 py-0.5 rounded truncate max-w-[110px]"
                                  title={`Meta Provider Message ID: ${msg.providerMessageId}`}
                                >
                                  {msg.providerMessageId.replace('wamid.', '')}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                </div>
              </div>
              {/* Smart Composer & Presets */}
              <div className="p-4 md:p-5 bg-[#0a0d12] border-t border-white/5 shrink-0">
                <div className="mx-auto max-w-3xl space-y-2.5">
                {/* AI Preset Chips - Clean horizontal scroll with no truncation */}
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-thin scrollbar-thumb-white/10 shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mr-0.5 flex items-center gap-1 shrink-0">
                    <Sparkles size={12} /> Quick replies:
                  </span>
                  {quickTemplates.map((t, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setComposerText(t.text)}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs font-medium transition-colors border border-white/5 shrink-0 whitespace-nowrap"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Composer Form */}
                <form onSubmit={handleSendMessage} className="space-y-2">
                  <textarea
                    ref={composerRef}
                    rows={3}
                    placeholder={internalNoteMode ? 'Internal note — team only, never sent to the customer...' : 'Write your reply here — or tap Draft with AI and edit it...'}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    className="w-full bg-[#161a1d] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500/60 focus:shadow-[0_0_0_4px_rgba(16,185,129,0.12)] transition-all resize-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-gray-500">
                      Channel: <strong className="text-gray-300">{activeLead.phone ? 'WhatsApp Cloud API' : 'Email'}</strong>
                      {assignedRep && (
                        <span className="ml-2 text-emerald-400">· Rep: {assignedRep.name}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInternalNoteMode((v) => !v)}
                        className={`px-3.5 py-2 rounded-xl border font-bold text-xs whitespace-nowrap ${internalNoteMode ? 'bg-amber-500/20 border-amber-500/50 text-amber-200' : 'bg-white/5 border-white/10 text-gray-200'}`}
                      >
                        {internalNoteMode ? 'Internal note ON' : 'Internal note'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDraftWithAi}
                        disabled={isDrafting}
                        className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-40"
                      >
                        <Sparkles size={13} className="text-accent-lime" />
                        <span>{isDrafting ? 'Drafting...' : 'Draft with AI'}</span>
                      </button>

                      {activeLead.phone && (
                        <button
                          type="button"
                          onClick={handleDirectWhatsAppOutreach}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md whitespace-nowrap"
                        >
                          <ExternalLink size={13} />
                          <span>Open in WhatsApp</span>
                        </button>
                      )}

                      <button
                        type="submit"
                        disabled={isSending || !composerText.trim()}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-emerald-500/25 hover:shadow-emerald-400/40 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Send size={13} />
                        <span>{isSending ? 'Sending…' : internalNoteMode ? 'Save note' : 'Send reply'}</span>
                      </button>
                    </div>
                  </div>
                </form>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                title="Pick a conversation on the left."
                description="Then follow the steps at the top: reply, qualify, book. One clear next action at a time."
                icon="MessageSquare"
              />
            </div>
          )}
        </section>

        {/* =========================================================================
            PANE 3: Omnichannel Lead Context Inspector (Toggleable on Laptops, Docked on 2XL)
            ========================================================================= */}
        <section
          className={`w-full lg:w-[320px] xl:w-[340px] shrink-0 border-l border-white/5 flex flex-col bg-[#0a0d12] h-full overflow-y-auto p-5 space-y-5 ${
            mobileTab === 'CONTEXT'
              ? 'flex'
              : showInspector
                ? 'hidden lg:flex'
                : 'hidden'
          }`}
        >
          {activeLead ? (
            <>
              {/* Header */}
              <div className="border-b border-white/5 pb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 block mb-1">
                    Lead Intelligence
                  </span>
                  <h3 className="font-serif font-bold text-white text-base truncate">{activeLead.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInspector(false)}
                  className="hidden lg:inline-flex p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5"
                  title="Close Lead Intel panel"
                >
                  <X size={14} />
                </button>
              </div>

              {/* AI drafting pause — kept in Details so the thread stays spacious */}
              <button
                type="button"
                onClick={toggleAiHandoff}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                  isAiPaused
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                    : 'bg-white/5 text-gray-200 border-white/10'
                }`}
              >
                {isAiPaused ? <Pause size={13} /> : <Bot size={13} />}
                {isAiPaused ? 'Human Active — resume AI Copilot' : 'AI Copilot on — pause and take over'}
              </button>

              {/* Commercial Snapshot Card */}
              <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/20 space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Opportunity Snapshot
                </div>
                <div className="p-2.5 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] text-gray-400 block">Est. Deal Value</span>
                    <span className="text-sm sm:text-base font-extrabold text-white font-mono mt-0.5 block truncate" title={activeDealAmount}>
                      {activeDealAmount}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-gray-400 block">Propensity</span>
                    <span className="text-sm sm:text-base font-extrabold text-emerald-400 font-mono mt-0.5 block">
                      {activeLead.buyingIntent || 50}%
                    </span>
                  </div>
                </div>
                <div className="text-[11px] text-gray-400 flex items-center justify-between pt-0.5">
                  <span>Pipeline Stage:</span>
                  <span className="font-bold text-white font-mono">{activeDeal?.stage || 'OPPORTUNITY'}</span>
                </div>
              </div>

              {/* Assigned Closer / Sales Rep Card */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Assigned Closer
                  </span>
                  {assignedRep && (
                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {assignedRep.role || 'Rep'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold flex items-center justify-center text-xs shrink-0">
                    {assignedRep?.name ? assignedRep.name.substring(0, 2).toUpperCase() : '??'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-xs text-white truncate">
                      {assignedRep?.name || 'Unassigned (Open Pool)'}
                    </p>
                    <p className="text-[10px] text-gray-400 truncate font-mono">
                      {assignedRep?.email || 'Assign a team closer below'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/5">
                  <label className="text-[10px] text-gray-400 block mb-1">Reassign Team Member:</label>
                  <select
                    value={activeLead.assignedUserId || ''}
                    onChange={(e) => handleAssignLead(e.target.value)}
                    disabled={isAssigning}
                    className="w-full bg-[#161a1d] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="" className="bg-[#111827] text-gray-400">Unassigned (Open Pool)</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#111827] text-white">
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Next Best Action Card */}
              {activeNextAction && (
                <div className="p-4 rounded-xl bg-gradient-to-br from-[#121c1a] to-[#0f1214] border border-emerald-500/30 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    <span className="flex items-center gap-1">
                      <Sparkles size={12} /> Next Best Action
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      {activeNextAction.recommendedActor || 'HUMAN'}
                    </span>
                  </div>

                  <div>
                    <div className="font-bold text-white text-xs">
                      {activeNextAction.type?.replace(/_/g, ' ')}
                    </div>
                    <p className="text-[11px] text-gray-300 mt-1 leading-relaxed">
                      {activeNextAction.reason}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
                    <span className="text-gray-400">Priority Score:</span>
                    <span className="font-bold font-mono text-emerald-400">{activeNextAction.priority}%</span>
                  </div>
                </div>
              )}

              {/* Conversation Brief Card (Phase AI-2) */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1">
                    <Sparkles size={12} className="text-accent-lime" /> Conversation Brief
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateBrief}
                    disabled={isBriefing}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-gray-200 transition-colors disabled:opacity-40"
                  >
                    {isBriefing ? 'Briefing...' : leadBrief ? 'Refresh brief' : 'Brief me'}
                  </button>
                </div>

                {leadBrief ? (
                  <div className="space-y-2.5 text-xs leading-relaxed">
                    <p className="text-gray-200">{leadBrief.summary}</p>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">What they want</span>
                      <p className="text-gray-300 mt-0.5">{leadBrief.leadWants}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Blockers</span>
                      <p className="text-gray-300 mt-0.5">{leadBrief.blockers}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Suggested next step</span>
                      <p className="text-gray-300 mt-0.5">{leadBrief.nextStep}</p>
                    </div>
                    <p className="text-[10px] text-gray-500 pt-1 border-t border-white/5">
                      {leadBrief.source === 'AI'
                        ? 'AI brief — generated from this conversation. Check it before you act on it.'
                        : 'Brief assembled from the lead record (AI unavailable right now).'}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    Get a plain-language summary of where this enquiry stands, what the lead wants, and what to do next.
                  </p>
                )}
              </div>

              {/* Contact Information */}
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Contact Information
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-gray-300">
                    <Phone size={14} className="text-emerald-400 shrink-0" />
                    <span className="truncate">{activeLead.phone || 'No phone recorded'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-300">
                    <Mail size={14} className="text-emerald-400 shrink-0" />
                    <span className="truncate">{activeLead.email}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-300">
                    <Globe size={14} className="text-emerald-400 shrink-0" />
                    <span className="truncate">Source: {ENQUIRY_SOURCE_LABEL[getEnquirySource(activeLead)]}</span>
                  </div>
                </div>
              </div>

              {/* View in Deal Pipeline Link */}
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => router.push(`/appointments?leadId=${activeLead.id}&book=1`)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>Book call with {activeLead.name?.split(' ')[0] || 'this lead'}</span>
                  <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => router.push(`/pipeline`)}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs transition-colors border border-white/10 flex items-center justify-center gap-1.5"
                >
                  <span>Open in Sales Pipeline</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-gray-500 text-center py-8">
              No lead selected.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
