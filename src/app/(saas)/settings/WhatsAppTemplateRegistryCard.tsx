'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';

/**
 * WhatsApp approved-template registry (Settings → WhatsApp).
 *
 * Outside the 24-hour window, WhatsApp only allows Meta-approved
 * templates. This card is where a workspace admin registers/syncs
 * those templates and marks which one the Lead Recovery Agent may use
 * for follow-ups. Only APPROVED + Lead Recovery templates on the
 * connected WhatsApp Business Account are ever sent by the agent, and
 * only after a human approves the exact rendered message.
 */

interface TemplateRow {
  id: string;
  wabaId: string;
  name: string;
  language: string;
  category: string;
  status: string;
  purpose: string;
  bodyText: string | null;
  bodyParams: unknown;
  rawMetaStatus: string | null;
  rejectionReason: string | null;
  syncSource: string;
  lastSyncedAt: string | null;
}

interface RegistryState {
  templates: TemplateRow[];
  setupRequired: boolean;
  connectedWabaId: string | null;
  whatsappConnected: boolean;
  sync: {
    approved: number;
    pending: number;
    rejected: number;
    agentReady: number;
    lastSyncedAt: string | null;
  };
}

const EMPTY_FORM = {
  id: '',
  wabaId: '',
  name: '',
  language: 'en_US',
  category: 'UTILITY',
  status: 'PENDING',
  purpose: 'LEAD_RECOVERY',
  bodyText: '',
  bodyParams: '',
};

function paramKeysText(bodyParams: unknown): string {
  if (!Array.isArray(bodyParams)) return '';
  return bodyParams
    .map((p: any) => (typeof p === 'string' ? p : p?.key || ''))
    .filter(Boolean)
    .join(', ');
}

function StatusBadge({ status, rawMetaStatus }: { status: string; rawMetaStatus: string | null }) {
  const label = rawMetaStatus && rawMetaStatus !== status ? `${status} · Meta: ${rawMetaStatus}` : status;
  if (status === 'APPROVED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
        <CheckCircle2 size={11} /> {label}
      </span>
    );
  }
  if (status === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
        <XCircle size={11} /> {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
      <Clock size={11} /> {label}
    </span>
  );
}

const inputClass =
  'w-full min-h-12 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-[#45bfae]/50';
const labelClass = 'block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5';

export function WhatsAppTemplateRegistryCard() {
  const [state, setState] = useState<RegistryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/integrations/whatsapp/templates');
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState(data);
        setForm((f) => (f.wabaId ? f : { ...f, wabaId: data.connectedWabaId || '' }));
      } else {
        setError(data.error || 'Could not load the template registry.');
      }
    } catch {
      setError('Could not load the template registry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSync = async () => {
    setBusy('sync');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/integrations/whatsapp/templates/sync', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Sync failed.');
      const s = data.sync;
      setNotice(
        `Synced from Meta: ${s.fetched} template(s) — ${s.approved} approved, ${s.pending} pending, ` +
          `${s.rejected} rejected (${s.created} new, ${s.updated} updated). ` +
          'New templates arrive as General purpose: set Purpose to Lead Recovery and give each ' +
          'parameter a real key before the agent can use one.'
      );
      await load();
    } catch (err: any) {
      setError(err.message || 'Sync failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const payload = {
        ...(form.id ? { id: form.id } : {}),
        wabaId: form.wabaId.trim(),
        name: form.name.trim(),
        language: form.language.trim(),
        category: form.category,
        status: form.status,
        purpose: form.purpose,
        bodyText: form.bodyText.trim() || null,
        bodyParams: form.bodyParams,
      };
      const res = await fetch('/api/integrations/whatsapp/templates', {
        method: form.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save the template.');
      setNotice(form.id ? 'Template updated.' : 'Template registered.');
      setForm({ ...EMPTY_FORM, wabaId: state?.connectedWabaId || '' });
      setShowForm(false);
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not save the template.');
    } finally {
      setBusy(null);
    }
  };

  const startEdit = (t: TemplateRow) => {
    setForm({
      id: t.id,
      wabaId: t.wabaId,
      name: t.name,
      language: t.language,
      category: t.category,
      status: t.status,
      purpose: t.purpose,
      bodyText: t.bodyText || '',
      bodyParams: paramKeysText(t.bodyParams),
    });
    setShowForm(true);
    setError(null);
    setNotice(null);
  };

  const handleDelete = async (t: TemplateRow) => {
    if (!window.confirm(`Remove template "${t.name}" (${t.language}) from the registry? The agent will stop using it immediately.`)) {
      return;
    }
    setBusy(`delete-${t.id}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/integrations/whatsapp/templates?id=${encodeURIComponent(t.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not delete the template.');
      setNotice(`Template "${t.name}" removed from the registry.`);
      await load();
    } catch (err: any) {
      setError(err.message || 'Could not delete the template.');
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-gray-400 py-4">
        <Loader2 size={14} className="animate-spin" /> Loading template registry…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-400 leading-relaxed">
        WhatsApp only allows free-form messages within 24 hours of a prospect&rsquo;s last message.
        After that, follow-ups must use a template Meta has approved for your WhatsApp Business
        Account. Register or sync those templates here and mark one for{' '}
        <span className="text-gray-200 font-semibold">Lead Recovery</span> — the agent will then
        queue out-of-window follow-ups as that template for your approval. Pending or rejected
        templates are never sent.
      </p>

      {state?.setupRequired && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>
            <strong>One-time setup needed:</strong> the template registry table has not been created
            in the database yet. Run the WhatsAppTemplate SQL
            (prisma/migrations/20261213_whatsapp_template_registry) in Supabase, then reload this
            page. Until then the agent keeps its email fallback for out-of-window follow-ups.
          </span>
        </div>
      )}

      {!state?.connectedWabaId && !state?.setupRequired && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>
            No WhatsApp Business Account ID is connected yet. Reconnect WhatsApp above with the WABA
            ID — templates are approved per account, so the agent can only use templates registered
            on the connected account.
          </span>
        </div>
      )}

      {state && !state.setupRequired && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
            {state.sync.approved} approved · {state.sync.pending} pending · {state.sync.rejected} rejected
          </span>
          <span
            className={`px-2.5 py-1 rounded-full border ${
              state.sync.agentReady > 0
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-white/5 border-white/10'
            }`}
          >
            {state.sync.agentReady > 0
              ? `Agent ready: ${state.sync.agentReady} approved Lead Recovery template(s) on the connected account`
              : 'Agent not ready: no approved Lead Recovery template on the connected account yet'}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
            {state.sync.lastSyncedAt
              ? `Last synced from Meta ${new Date(state.sync.lastSyncedAt).toLocaleString()}`
              : 'Never synced from Meta'}
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 leading-relaxed">
          {notice}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={handleSync}
          disabled={busy !== null || state?.setupRequired}
          className="min-h-12 flex-1 px-4 rounded-xl bg-[#248277] hover:bg-[#248277]/90 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {busy === 'sync' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          Sync templates from Meta
        </button>
        <button
          type="button"
          onClick={() => {
            setForm({ ...EMPTY_FORM, wabaId: state?.connectedWabaId || '' });
            setShowForm((v) => !v);
          }}
          disabled={busy !== null || state?.setupRequired}
          className="min-h-12 flex-1 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm flex items-center justify-center gap-2 border border-white/10 transition-colors disabled:opacity-50"
        >
          <Plus size={16} /> Register template manually
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-3 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
          <p className="text-xs font-bold text-white">
            {form.id ? 'Edit template' : 'Register a template'} — copy the details exactly as they
            appear in Meta Business Settings → WhatsApp → Message templates.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="tpl-name">Template name</label>
              <input
                id="tpl-name"
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="lead_follow_up"
                required
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="tpl-waba">WhatsApp Business Account ID</label>
              <input
                id="tpl-waba"
                className={inputClass}
                value={form.wabaId}
                onChange={(e) => setForm({ ...form, wabaId: e.target.value })}
                placeholder="Digits only"
                inputMode="numeric"
                required
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="tpl-language">Language</label>
              <input
                id="tpl-language"
                className={inputClass}
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                placeholder="en_US"
                required
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="tpl-category">Category</label>
              <select
                id="tpl-category"
                className={inputClass}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="UTILITY">Utility</option>
                <option value="MARKETING">Marketing</option>
                <option value="AUTHENTICATION">Authentication</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="tpl-status">Meta approval status</label>
              <select
                id="tpl-status"
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="tpl-purpose">Purpose</label>
              <select
                id="tpl-purpose"
                className={inputClass}
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              >
                <option value="LEAD_RECOVERY">Lead Recovery (agent follow-ups)</option>
                <option value="APPOINTMENT_REMINDER">Appointment Reminder (outside 24h)</option>
                <option value="GENERAL">General (not used by the agent)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="tpl-body">Approved body text</label>
            <textarea
              id="tpl-body"
              className={`${inputClass} min-h-24`}
              value={form.bodyText}
              onChange={(e) => setForm({ ...form, bodyText: e.target.value })}
              placeholder={'Hello {{1}}, following up on your enquiry with {{2}}. Reply here whenever you are ready.'}
              rows={3}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="tpl-params">Body parameters, in order</label>
            <input
              id="tpl-params"
              className={inputClass}
              value={form.bodyParams}
              onChange={(e) => setForm({ ...form, bodyParams: e.target.value })}
              placeholder="lead_first_name, business_name"
            />
            <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
              One key per {'{{n}}'} placeholder, comma-separated. The agent can fill{' '}
              <span className="text-gray-300">lead_first_name</span>,{' '}
              <span className="text-gray-300">lead_name</span> and{' '}
              <span className="text-gray-300">business_name</span>. A template using any other key
              stays registered but the agent will not select it.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="submit"
              disabled={busy !== null}
              className="min-h-12 flex-1 px-4 rounded-xl bg-[#248277] hover:bg-[#248277]/90 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {busy === 'save' ? <Loader2 size={16} className="animate-spin" /> : null}
              {form.id ? 'Save changes' : 'Register template'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              disabled={busy !== null}
              className="min-h-12 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-sm border border-white/10 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {state && !state.setupRequired && state.templates.length === 0 && (
        <p className="text-xs text-gray-500 leading-relaxed">
          No templates registered yet. Sync from Meta, or register one manually once Meta has
          approved it. Until an approved Lead Recovery template exists on the connected account,
          out-of-window follow-ups fall back to email.
        </p>
      )}

      <div className="space-y-2">
        {state?.templates.map((t) => {
          const wabaMismatch = state.connectedWabaId && t.wabaId !== state.connectedWabaId;
          const agentUsable =
            t.status === 'APPROVED' && t.purpose === 'LEAD_RECOVERY' && !wabaMismatch && state.connectedWabaId;
          return (
            <div key={t.id} className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white break-all">{t.name}</p>
                  <p className="text-[11px] text-gray-400">
                    {t.language} · {t.category} · {t.purpose === 'LEAD_RECOVERY' ? 'Lead Recovery' : t.purpose === 'APPOINTMENT_REMINDER' ? 'Appointment Reminder' : 'General'} ·
                    WABA {t.wabaId} · {t.syncSource === 'META' ? 'Synced from Meta' : 'Manual'}
                    {t.lastSyncedAt ? ` · ${new Date(t.lastSyncedAt).toLocaleString()}` : ''}
                  </p>
                </div>
                <StatusBadge status={t.status} rawMetaStatus={t.rawMetaStatus} />
              </div>
              {t.bodyText && (
                <p className="text-xs text-gray-300 leading-relaxed bg-white/[0.03] border border-white/5 rounded-xl px-3 py-2">
                  {t.bodyText}
                </p>
              )}
              {paramKeysText(t.bodyParams) && (
                <p className="text-[11px] text-gray-500">Parameters: {paramKeysText(t.bodyParams)}</p>
              )}
              {t.rejectionReason && (
                <p className="text-[11px] text-rose-300">Meta rejection reason: {t.rejectionReason}</p>
              )}
              {wabaMismatch && (
                <p className="text-[11px] text-amber-300">
                  Registered on a different WhatsApp Business Account than the connected one — the
                  agent cannot use it for this workspace&rsquo;s number.
                </p>
              )}
              {agentUsable && (
                <p className="text-[11px] text-emerald-300">
                  Agent-ready: out-of-window follow-ups will queue as this template for approval.
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(t)}
                  disabled={busy !== null}
                  className="min-h-12 flex-1 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-white/10 disabled:opacity-50"
                >
                  <Pencil size={13} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(t)}
                  disabled={busy !== null}
                  className="min-h-12 flex-1 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold text-xs flex items-center justify-center gap-1.5 border border-rose-500/30 disabled:opacity-50"
                >
                  {busy === `delete-${t.id}` ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                  Remove
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
