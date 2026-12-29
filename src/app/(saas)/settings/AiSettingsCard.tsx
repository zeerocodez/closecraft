'use client';

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import type { AiSettings } from '@/lib/ai/settings';

type AiToggleKey = 'qualification' | 'draftReplies' | 'leadBriefs' | 'leadRecoveryAgent';

const TOGGLES: { key: AiToggleKey; label: string; description: string }[] = [
  {
    key: 'qualification',
    label: 'AI lead qualification',
    description:
      'Score and assess new enquiries with AI. When this is off — or when your plan\u2019s monthly AI qualification allowance runs out — enquiries are still processed with the rules-based analysis instead. Enquiries are never blocked.',
  },
  {
    key: 'draftReplies',
    label: 'AI reply drafting',
    description:
      'Powers \u201CDraft with AI\u201D in the Inbox composer and \u201CPersonalise with AI\u201D on Follow-ups. Drafts are always yours to edit before anything is sent.',
  },
  {
    key: 'leadBriefs',
    label: 'AI conversation briefs',
    description:
      'Powers the \u201CBrief me\u201D summary card in the Inbox lead panel — what the lead wants, what is blocking the deal, and the suggested next step.',
  },
  {
    key: 'leadRecoveryAgent',
    label: 'Lead Recovery Agent',
    description:
      'Drafts a first response to every new enquiry and a short follow-up sequence, and queues each message in your Action Queue for approval. Nothing is ever sent without a human approving it, approvals expire after 24 hours, and the agent stops the moment a prospect replies. Off by default — turning it off also cancels anything still pending.',
  },
];

export function AiSettingsCard({ initialSettings }: { initialSettings: AiSettings }) {
  const [settings, setSettings] = useState<AiSettings>(initialSettings);
  const [savingKey, setSavingKey] = useState<AiToggleKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function toggle(key: AiToggleKey) {
    const next = !settings[key];
    const previous = settings;
    setSettings({ ...settings, [key]: next });
    setSavingKey(key);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch('/api/settings/ai', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not save that change.');
      }
      setSettings(data.settings);
      setSaved(true);
    } catch (err) {
      setSettings(previous);
      setError(err instanceof Error ? err.message : 'Could not save that change.');
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="pt-2 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-white">AI features for this workspace</h3>
        {savingKey ? (
          <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
            <Loader2 size={12} className="animate-spin" /> Saving…
          </span>
        ) : saved ? (
          <span className="flex items-center gap-1.5 text-[11px] text-emerald-300">
            <CheckCircle2 size={12} /> Saved
          </span>
        ) : null}
      </div>

      {TOGGLES.map(({ key, label, description }) => (
        <div
          key={key}
          className="p-4 rounded-2xl bg-[#0a0d12] border border-white/5 flex items-start justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-bold text-white">{label}</p>
            <p className="text-[11px] text-gray-400 leading-relaxed max-w-xl">{description}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings[key]}
            aria-label={label}
            disabled={savingKey !== null}
            onClick={() => toggle(key)}
            className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-60 ${
              settings[key] ? 'bg-[#248277]' : 'bg-white/10'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                settings[key] ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      ))}

      {error && (
        <p className="flex items-start gap-1.5 text-[11px] text-red-300">
          <AlertCircle size={13} className="shrink-0 mt-px" />
          <span>{error}</span>
        </p>
      )}

      <p className="text-[11px] text-gray-500 leading-relaxed">
        AI qualification, reply drafting and conversation briefs all count against your
        plan&rsquo;s monthly AI allowance. When the allowance is exhausted, AI features stop
        until the next period or a credit pack is added — there are no automatic overage charges.
      </p>
    </div>
  );
}
