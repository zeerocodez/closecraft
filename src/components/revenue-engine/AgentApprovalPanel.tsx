'use client';

import React, { useState, useTransition } from 'react';
import { Bot, CheckCircle2, AlertTriangle, Clock, Mail, MessageSquare, XCircle } from 'lucide-react';
import { approveAgentAction, rejectAgentAction } from '@/app/(saas)/actions';
import { LEAD_RECOVERY_SOURCE } from '@/lib/agents/lead-recovery/config';

export interface AgentActionLike {
  id: string;
  type: string;
  status: string;
  source?: string | null;
  payload?: unknown;
}

interface AgentPayloadView {
  channel?: string | null;
  state?: string;
  draftText?: string | null;
  draftSource?: string | null;
  expiresAt?: string | null;
  factCheck?: string;
  touchIndex?: number;
  whatsappTemplate?: {
    name: string;
    language: string;
    category: string;
  } | null;
}

export function isAgentAction(action: AgentActionLike): boolean {
  return action.source === LEAD_RECOVERY_SOURCE && action.type.startsWith('AGENT_');
}

function payloadView(action: AgentActionLike): AgentPayloadView {
  return (action.payload || {}) as AgentPayloadView;
}

/**
 * Tier-3 approval controls for Lead Recovery Agent actions (AG-1).
 * Used by the dashboard Action Queue inspector and the Leads list:
 * the human can approve (sending immediately, subject to send hours),
 * edit-then-approve (the agent's original draft stays on the record),
 * or reject with a reason (which cancels the whole cadence).
 * All decision buttons are ≥48px touch targets.
 */
export function AgentApprovalPanel({ action }: { action: AgentActionLike }) {
  const payload = payloadView(action);
  const [text, setText] = useState<string>(payload.draftText || '');
  const [rejectReason, setRejectReason] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [done, setDone] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (!isAgentAction(action) || action.status !== 'PENDING' || payload.state !== 'AWAITING_APPROVAL') {
    return null;
  }

  const edited = text.trim() !== (payload.draftText || '').trim();
  const isTemplate = !!payload.whatsappTemplate;
  const channelLabel =
    payload.channel === 'EMAIL'
      ? 'Email'
      : isTemplate
        ? `WhatsApp template · ${payload.whatsappTemplate!.name}`
        : 'WhatsApp';
  const ChannelIcon = payload.channel === 'EMAIL' ? Mail : MessageSquare;

  const handleApprove = () => {
    setFeedback(null);
    startTransition(async () => {
      const result = await approveAgentAction(action.id, edited ? text : undefined);
      if ('error' in result) {
        setFeedback({ ok: false, message: result.error || 'Approval failed. Please try again.' });
      } else {
        setDone(true);
        setFeedback({
          ok: true,
          message: result.sent
            ? 'Approved and sent.'
            : 'Approved. It will send when the next send window opens (08:00–20:00).',
        });
      }
    });
  };

  const handleReject = () => {
    setFeedback(null);
    startTransition(async () => {
      const result = await rejectAgentAction(action.id, rejectReason || undefined);
      if (result.success) {
        setDone(true);
        setFeedback({ ok: true, message: 'Rejected. The agent has stopped for this lead.' });
      } else {
        setFeedback({ ok: false, message: result.error || 'Rejection failed. Please try again.' });
      }
    });
  };

  return (
    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/25 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
          <Bot size={14} />
          Lead Recovery Agent — awaiting your approval
        </span>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant">
          <ChannelIcon size={13} />
          {channelLabel}
          {typeof payload.touchIndex === 'number' && payload.touchIndex > 0
            ? ` · Follow-up ${payload.touchIndex}`
            : ' · First response'}
        </span>
      </div>

      <p className="text-[11px] text-on-surface-variant leading-relaxed">
        {isTemplate ? (
          <>
            The 24-hour WhatsApp window has closed, so this touch uses your Meta-approved template{' '}
            <span className="font-semibold">{payload.whatsappTemplate!.name}</span> (
            {payload.whatsappTemplate!.language} · {payload.whatsappTemplate!.category}) with the
            details filled in below. Template wording cannot be edited here — approve it as shown or
            reject it.
          </>
        ) : (
          <>
            Drafted by the agent
            {payload.draftSource === 'AI'
              ? ' with AI'
              : payload.draftSource === 'FALLBACK'
                ? ' from the safe template (AI unavailable)'
                : ' from the safe template'}
            .
          </>
        )}{' '}
        Nothing sends without your approval; approvals expire after 24 hours.
      </p>

      {payload.factCheck === 'BLOCKED_INVENTED_FACT' && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-500">
          <AlertTriangle size={13} className="shrink-0 mt-px" />
          <span>
            The AI draft mentioned a price or claim that is not in this lead&rsquo;s own information, so it was
            replaced with the safe template below.
          </span>
        </p>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs border ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {!done && (
        <>
          <label className="block">
            <span className="sr-only">
              {isTemplate
                ? 'Approved WhatsApp template message, exactly as the prospect will receive it'
                : 'Message the agent drafted — edit before approving if you wish'}
            </span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              readOnly={isTemplate}
              rows={4}
              maxLength={4000}
              className="w-full rounded-xl bg-surface-container border border-outline-variant/40 px-3 py-2.5 text-sm text-on-surface leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/50 read-only:opacity-80"
            />
          </label>
          {edited && (
            <p className="text-[11px] text-on-surface-variant">
              You edited the agent&rsquo;s draft — your version is what sends. The original draft stays on the
              record for audit.
            </p>
          )}

          {payload.expiresAt && (
            <p className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
              <Clock size={12} />
              Expires {new Date(payload.expiresAt).toLocaleString()} — if it expires, nothing is sent.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleApprove}
              disabled={isPending || !text.trim()}
              className="min-h-12 flex-1 px-4 rounded-xl bg-primary hover:bg-primary/90 text-on-primary font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              {isPending ? 'Working…' : edited ? 'Approve edited & send' : 'Approve & send'}
            </button>
            <button
              type="button"
              onClick={() => setShowReject((v) => !v)}
              disabled={isPending}
              className="min-h-12 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-sm flex items-center justify-center gap-2 border border-outline-variant/40 transition-colors disabled:opacity-50"
            >
              <XCircle size={16} />
              Reject
            </button>
          </div>

          {showReject && (
            <div className="space-y-2">
              <label className="block">
                <span className="sr-only">Reason for rejecting (recorded, and stops the agent for this lead)</span>
                <input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Reason for rejecting (recorded; stops the agent for this lead)"
                  maxLength={500}
                  className="w-full min-h-12 rounded-xl bg-surface-container border border-outline-variant/40 px-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </label>
              <button
                type="button"
                onClick={handleReject}
                disabled={isPending}
                className="min-h-12 w-full px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-semibold text-sm border border-rose-500/30 transition-colors disabled:opacity-50"
              >
                {isPending ? 'Working…' : 'Confirm rejection — stop the agent for this lead'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
