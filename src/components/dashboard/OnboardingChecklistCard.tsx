'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Circle,
  Sparkles,
  ArrowRight,
  Database,
  Trash2,
  MessageCircle,
  Share2,
  Inbox,
  Reply,
} from 'lucide-react';
import { seedSampleWorkspaceAction, clearSampleWorkspaceAction } from '@/app/(saas)/actions';

interface OnboardingChecklistCardProps {
  organizationName: string;
  whatsappConnected: boolean;
  metaConnected: boolean;
  leadCount: number;
  hasReplied: boolean;
  hasDemoSeed: boolean;
}

/**
 * Activation checklist: the shortest path from a new workspace to enquiries
 * flowing in and being worked. Every step's done-state comes from real
 * connection/lead data computed on the server — the card never guesses.
 * Rendered on the Overview page for owners/admins until all steps are done.
 */
export default function OnboardingChecklistCard({
  organizationName,
  whatsappConnected,
  metaConnected,
  leadCount,
  hasReplied,
  hasDemoSeed,
}: OnboardingChecklistCardProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Shortest path first (30 Dec 2026): WhatsApp → first enquiry → reply.
  // Meta Lead Ads is optional and never counts against setup progress.
  const steps = [
    {
      id: 1,
      icon: MessageCircle,
      title: 'Step 1 — Connect WhatsApp',
      desc: 'You only need your WhatsApp number. Enquiries to it land in your Inbox automatically — no copying chats by hand.',
      isDone: whatsappConnected,
      optional: false,
      href: '/settings#whatsapp',
      actionLabel: whatsappConnected ? 'Manage connection' : 'Connect WhatsApp',
    },
    {
      id: 2,
      icon: Inbox,
      title: 'Step 2 — See your first enquiry',
      desc: 'Send a test message to your number from another phone — it appears in your Inbox within moments.',
      isDone: leadCount > 0,
      optional: false,
      href: '/inbox',
      actionLabel: 'Open Inbox',
    },
    {
      id: 3,
      icon: Reply,
      title: 'Step 3 — Reply, qualify, book',
      desc: 'Follow Your next step at the top of each conversation. AI drafts, you edit and send.',
      isDone: hasReplied,
      optional: false,
      href: '/inbox',
      actionLabel: 'Reply from Inbox',
    },
    {
      id: 4,
      icon: Share2,
      title: 'Optional — Connect Meta Lead Ads',
      desc: 'Facebook and Instagram ad leads flow into the same Inbox. Add it any time; it never blocks setup.',
      isDone: metaConnected,
      optional: true,
      href: '/settings#meta-ads',
      actionLabel: metaConnected ? 'Manage connection' : 'Connect Meta Ads',
    },
  ];

  const requiredSteps = steps.filter((s) => !s.optional);
  const completedCount = requiredSteps.filter((s) => s.isDone).length;
  const currentStepId = requiredSteps.find((s) => !s.isDone)?.id;
  const progressPercent = Math.round((completedCount / requiredSteps.length) * 100);

  const handleSeed = () => {
    setFeedback(null);
    startTransition(async () => {
      try {
        await seedSampleWorkspaceAction();
        setFeedback('Successfully seeded 3 sample leads and 1 demonstration appointment.');
        window.location.reload();
      } catch (err: any) {
        setFeedback(err.message || 'Failed to seed sample workspace.');
      }
    });
  };

  const handleClear = () => {
    setFeedback(null);
    startTransition(async () => {
      try {
        await clearSampleWorkspaceAction();
        setFeedback('Sample workspace data cleared successfully.');
        window.location.reload();
      } catch (err: any) {
        setFeedback(err.message || 'Failed to clear sample workspace.');
      }
    });
  };

  const channelPill = (label: string, connected: boolean) => (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
        connected
          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
          : 'bg-amber-400/10 text-amber-300 border-amber-400/25'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
      {label}: {connected ? 'Connected' : 'Not connected'}
    </span>
  );

  return (
    <div className="bg-[#0f1214] border border-white/5 rounded-3xl p-6 md:p-8 space-y-6 shadow-xl">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#248277]/10 text-[#45bfae] border border-[#248277]/20 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#45bfae]" />
              Get Set Up
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {completedCount} of {requiredSteps.length} steps done ({progressPercent}%) — Meta Ads optional
            </span>
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-white tracking-tight">
            Get {organizationName} catching every enquiry
          </h2>
          <p className="text-xs md:text-sm text-slate-400 mt-1">
            Three short steps, in order. The highlighted step is your next action — everything else can wait.
          </p>
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            {channelPill('WhatsApp', whatsappConnected)}
            {channelPill('Meta Ads', metaConnected)}
          </div>
        </div>

        {/* Quick Seed / Clear Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          {hasDemoSeed ? (
            <button
              onClick={handleClear}
              disabled={isPending}
              className="px-4 py-2 bg-white/5 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/20 text-slate-300 text-xs font-semibold rounded-xl border border-white/10 transition flex items-center gap-2 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isPending ? 'Clearing...' : 'Clear Demo Leads'}</span>
            </button>
          ) : (
            <button
              onClick={handleSeed}
              disabled={isPending}
              className="px-4 py-2 bg-[#248277] hover:bg-[#1f6f65] text-white text-xs font-semibold rounded-xl transition flex items-center gap-2 shadow-sm shadow-[#248277]/20 disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isPending ? 'Seeding...' : 'Try sample enquiries'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-[#13171a] border border-[#248277]/30 rounded-xl text-xs text-[#45bfae] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
            &times;
          </button>
        </div>
      )}

      {/* Progress Bar */}
      <div className="w-full bg-[#13171a] rounded-full h-2 overflow-hidden border border-white/5">
        <div
          className="h-full bg-gradient-to-r from-[#248277] to-[#45bfae] rounded-full transition-all duration-500"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Steps Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {steps.map((step) => (
          <div
            key={step.id}
            aria-current={step.id === currentStepId ? 'step' : undefined}
            className={`p-4 rounded-2xl border transition-all ${
              step.id === currentStepId
                ? 'bg-[#0a0d12] border-emerald-500/50 ring-1 ring-emerald-500/25'
                : step.isDone
                  ? 'bg-[#13171a] border-white/5'
                  : 'bg-[#0a0d12] border-white/10'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                {step.isDone ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-500 shrink-0" />
                )}
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <step.icon className="w-4 h-4 text-[#45bfae]" />
                  <h3 className={`text-sm font-semibold ${step.isDone ? 'text-slate-200 line-through' : 'text-white'}`}>
                    {step.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{step.desc}</p>
                <div className="pt-2">
                  <Link
                    href={step.href}
                    className={
                      step.id === currentStepId
                        ? 'inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400'
                        : 'inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[#45bfae] hover:text-[#5cd4c3] transition'
                    }
                  >
                    <span>{step.actionLabel}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
