'use client';

import React, { useState } from 'react';
import type { TenantQualificationConfig } from '@/lib/capture/scoring';

/**
 * Minimal tenant knowledge-base / fit / disqualifier editor (Slice A).
 * Line formats keep it usable on a phone without a form builder:
 *   Fit:          Label | keyword, keyword | weight | required
 *   Disqualifier: Label | keyword, keyword | reason
 * Saving writes Organization.qualificationPolicy via the guarded API.
 * Scoring is deterministic; AI may draft replies, humans send them.
 */

function criteriaToText(config: TenantQualificationConfig): string {
  return config.fitCriteria
    .map((c: TenantQualificationConfig['fitCriteria'][number]) => `${c.label} | ${c.keywords.join(', ')} | ${c.weight}${c.required ? ' | required' : ''}`)
    .join('\n');
}

function disqualifiersToText(config: TenantQualificationConfig): string {
  return config.disqualifiers
    .map((d: TenantQualificationConfig['disqualifiers'][number]) => `${d.label} | ${d.keywords.join(', ')} | ${d.reason}`)
    .join('\n');
}

function parseCriteria(text: string) {
  return text.split('\n').map((line) => line.trim()).filter(Boolean).map((line, i) => {
    const [label, keywords, weight, required] = line.split('|').map((p) => p.trim());
    return {
      key: `criterion_${i + 1}`,
      label: label || `Criterion ${i + 1}`,
      keywords: (keywords || '').split(',').map((k) => k.trim()).filter(Boolean),
      weight: Number(weight) || 10,
      required: (required || '').toLowerCase() === 'required',
    };
  });
}

function parseDisqualifiers(text: string) {
  return text.split('\n').map((line) => line.trim()).filter(Boolean).map((line, i) => {
    const [label, keywords, reason] = line.split('|').map((p) => p.trim());
    return {
      key: `disqualifier_${i + 1}`,
      label: label || `Disqualifier ${i + 1}`,
      keywords: (keywords || '').split(',').map((k) => k.trim()).filter(Boolean),
      reason: reason || label || 'Disqualified',
    };
  });
}

const inputClass =
  'w-full min-h-[48px] rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface';
const labelClass = 'block text-sm font-medium text-on-surface mb-1';
const hintClass = 'text-xs text-on-surface-variant mt-1';

export function QualificationConfigEditor({ initial }: { initial: TenantQualificationConfig }) {
  const [offer, setOffer] = useState(initial.offer);
  const [knowledgeBase, setKnowledgeBase] = useState(initial.knowledgeBase.join('\n'));
  const [criteria, setCriteria] = useState(criteriaToText(initial));
  const [disqualifiers, setDisqualifiers] = useState(disqualifiersToText(initial));
  const [questions, setQuestions] = useState(initial.questions.join('\n'));
  const [tone, setTone] = useState(initial.tone || '');
  const [guardrails, setGuardrails] = useState((initial.guardrails || []).join('\n'));
  const [qualifiedThreshold, setQualifiedThreshold] = useState(initial.qualifiedThreshold);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/qualification-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            version: 1,
            offer,
            knowledgeBase: knowledgeBase.split('\n').map((l: string) => l.trim()).filter(Boolean),
            fitCriteria: parseCriteria(criteria),
            disqualifiers: parseDisqualifiers(disqualifiers),
            questions: questions.split('\n').map((l: string) => l.trim()).filter(Boolean),
            tone,
            guardrails: guardrails.split('\n').map((l: string) => l.trim()).filter(Boolean),
            qualifiedThreshold,
            reviewThreshold: initial.reviewThreshold,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      setStatus(res.ok
        ? 'Saved. New leads are scored against this immediately.'
        : data.error || 'Could not save. Owners, Admins and Managers can edit this.');
    } catch {
      setStatus('Could not save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-surface-container border border-outline-variant rounded-xl p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-on-surface">Who counts as qualified?</h2>
        <p className="text-sm text-on-surface-variant mt-1">
          Your offer, facts, fit criteria and disqualifiers. Every captured lead is scored
          against this deterministically — same evidence, same verdict. AI may draft a reply;
          a human reviews and sends it.
        </p>
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-offer">Your offer</label>
        <input id="qc-offer" className={inputClass} value={offer}
          onChange={(e) => setOffer(e.target.value)}
          placeholder="e.g. Dental implants for adults in Lagos, from ₦450,000" />
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-kb">Knowledge base — one fact per line</label>
        <textarea id="qc-kb" className={inputClass} rows={4} value={knowledgeBase}
          onChange={(e) => setKnowledgeBase(e.target.value)}
          placeholder={'Clinic is in Lekki Phase 1\nConsultation is ₦20,000, credited to treatment'} />
        <p className={hintClass}>Only facts you can stand behind. Drafts may use these; nothing is invented.</p>
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-fit">Fit criteria — Label | keywords | weight | required</label>
        <textarea id="qc-fit" className={inputClass} rows={5} value={criteria}
          onChange={(e) => setCriteria(e.target.value)} />
        <p className={hintClass}>A lead earns the weight when any keyword appears in their words or form answers.</p>
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-disq">Disqualifiers — Label | keywords | reason</label>
        <textarea id="qc-disq" className={inputClass} rows={4} value={disqualifiers}
          onChange={(e) => setDisqualifiers(e.target.value)} />
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-questions">Questions to ask when evidence is missing — one per line</label>
        <textarea id="qc-questions" className={inputClass} rows={3} value={questions}
          onChange={(e) => setQuestions(e.target.value)} />
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-tone">Your tone — how your business sounds</label>
        <input id="qc-tone" className={inputClass} value={tone}
          onChange={(e) => setTone(e.target.value)}
          placeholder="e.g. Calm and reassuring, like a doctor explaining clearly. Short messages." />
        <p className={hintClass}>Every AI draft for your workspace follows this tone, your offer, catalogue prices and facts above — never a generic script.</p>
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-guardrails">Guardrails — rules drafts must never break, one per line</label>
        <textarea id="qc-guardrails" className={inputClass} rows={3} value={guardrails}
          onChange={(e) => setGuardrails(e.target.value)}
          placeholder={'Never offer discounts\nNever give medical advice — book a consultation instead'} />
      </div>

      <div>
        <label className={labelClass} htmlFor="qc-threshold">Qualified at score (0–100)</label>
        <input id="qc-threshold" type="number" min={1} max={100} className={inputClass}
          value={qualifiedThreshold}
          onChange={(e) => setQualifiedThreshold(Number(e.target.value) || 60)} />
      </div>

      <button type="button" onClick={save} disabled={saving}
        className="min-h-[48px] w-full sm:w-auto px-6 rounded-md bg-primary text-on-primary font-medium text-sm disabled:opacity-60">
        {saving ? 'Saving…' : 'Save qualification rules'}
      </button>
      {status && <p className="text-sm text-on-surface-variant" role="status">{status}</p>}
    </section>
  );
}
