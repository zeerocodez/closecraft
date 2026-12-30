'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AUDIT_ZONES,
  FIT_GATE,
  FUNNEL_STAGES,
  overallScore,
  zoneScore,
  completion,
  verdict,
  buildReport,
  creditState,
  conversionMath,
  SPRINT_PRICE_NGN,
  type AuditPayload,
} from '@/lib/audits/leadLeakAudit';
import {
  saveAuditAction,
  deliverAuditAction,
  convertAuditAction,
  closeAuditNoFitAction,
} from '../actions';
import { OFFER_CRITERIA, offerGrade, redoOffer, offerEconomics } from '@/lib/audits/offerGrading';

interface Props {
  id: string;
  status: string;
  deliveredAt: string | null;
  creditAppliedAt: string | null;
  convertedTo: string | null;
  initial: AuditPayload;
}

const SCORE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '0 Absent' },
  { value: 1, label: '1 Partial' },
  { value: 2, label: '2 Strong' },
  { value: -1, label: 'N/A' },
];

export default function AuditWorkspaceClient(props: Props) {
  const [payload, setPayload] = useState<AuditPayload>(props.initial);
  const [status, setStatus] = useState(props.status);
  const [deliveredAt, setDeliveredAt] = useState(props.deliveredAt);
  const [creditAppliedAt, setCreditAppliedAt] = useState(props.creditAppliedAt);
  const [convertedTo, setConvertedTo] = useState(props.convertedTo);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(props.initial);

  const overall = useMemo(() => overallScore(payload.scores), [payload.scores]);
  const done = useMemo(
    () => completion(payload.scores, payload.evidence),
    [payload.scores, payload.evidence],
  );
  const v = useMemo(() => verdict(payload), [payload]);
  const credit = creditState({
    mode: payload.mode,
    deliveredAt,
    creditAppliedAt,
  });
  const math = conversionMath(SPRINT_PRICE_NGN, credit.status);
  const og = useMemo(() => offerGrade(payload.offer), [payload.offer]);
  const redo = useMemo(() => redoOffer(payload.offer, payload.business), [payload.offer, payload.business]);
  const econ = useMemo(() => offerEconomics(payload.offer), [payload.offer]);
  const updateOffer = (patch: Partial<typeof payload.offer>) =>
    update({ offer: { ...latest.current.offer, ...patch } });

  function scheduleSave(next: AuditPayload) {
    latest.current = next;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSaveState('saving');
      const result = await saveAuditAction(props.id, latest.current);
      if (result.ok) {
        setStatus(result.status);
        setSaveState('saved');
        setMessage('');
      } else {
        setSaveState('error');
        setMessage(result.error);
      }
    }, 700);
  }

  function update(patch: Partial<AuditPayload>) {
    const next = { ...latest.current, ...patch };
    setPayload(next);
    scheduleSave(next);
  }

  async function onDeliver() {
    setBusy(true);
    setMessage('');
    const result = await deliverAuditAction(props.id, latest.current);
    setBusy(false);
    if (result.ok) {
      setDeliveredAt(result.deliveredAt);
      setStatus((s) => (s === 'CONVERTED' ? s : 'DELIVERED'));
      setReport(result.report);
      setMessage(
        result.creditStatus === 'ACTIVE' && result.creditExpiresAt
          ? `Delivered. ₦50,000 credit active until ${new Date(result.creditExpiresAt).toLocaleDateString('en-NG')}.`
          : 'Delivered. Report snapshot saved.',
      );
    } else {
      setMessage(result.error);
    }
  }

  async function onConvert() {
    setBusy(true);
    setMessage('');
    const result = await convertAuditAction(props.id, 'SPRINT');
    setBusy(false);
    if (result.ok) {
      setStatus('CONVERTED');
      setConvertedTo(result.convertedTo);
      if (result.creditNgn > 0) setCreditAppliedAt(new Date().toISOString());
      setMessage(
        `Converted to ${result.convertedTo}. Gross ₦${result.grossNgn.toLocaleString('en-NG')} − credit ₦${result.creditNgn.toLocaleString('en-NG')} = net ₦${result.netNgn.toLocaleString('en-NG')}.`,
      );
    } else {
      setMessage(result.error);
    }
  }

  async function onCloseNoFit() {
    setBusy(true);
    const result = await closeAuditNoFitAction(props.id);
    setBusy(false);
    if (result.ok) {
      setStatus('CLOSED_NO_FIT');
      setMessage('Closed — no fit. The honest route was recorded; no guarantee was quoted.');
    } else {
      setMessage(result.error);
    }
  }

  function onCopyReport() {
    const text = buildReport(latest.current);
    setReport(text);
    navigator.clipboard
      ?.writeText(text)
      .then(() => setMessage('Report copied — paste into WhatsApp or email.'))
      .catch(() => setMessage('Report generated below — copy it manually.'));
  }

  const inputCls =
    'w-full min-h-11 rounded-xl border border-outline-variant/50 bg-surface px-3 py-2 text-sm text-on-surface';
  const labelCls = 'block text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-1';
  const cardCls = 'rounded-3xl border border-outline-variant/40 bg-surface-container-low p-5 sm:p-7';

  return (
    <div className="space-y-6">
      <section className={cardCls}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {payload.mode === 'AUDIT' ? 'Lead Leak Audit ₦50,000' : 'Free Lead Leak Teardown'} · {status.replaceAll('_', ' ')}
              {convertedTo ? ` · ${convertedTo}` : ''}
            </p>
            <p className="mt-1 text-4xl font-extrabold text-on-surface">
              {overall === null ? '–' : `${overall} / 100`}
            </p>
            <p className="mt-1 text-sm text-on-surface-variant">
              Scored {done.scored}/{done.total} items · evidence on {done.withEvidence} ·{' '}
              {saveState === 'saving'
                ? 'Saving…'
                : saveState === 'saved'
                  ? 'Saved'
                  : saveState === 'error'
                    ? 'Save failed — see message below'
                    : 'Autosaves as you score'}
            </p>
          </div>
          <div className="min-w-56 flex-1 sm:max-w-sm" aria-hidden="true">
            <div className="h-2.5 overflow-hidden rounded-full bg-outline-variant/30">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${overall ?? 0}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-on-surface-variant">{v.band}</p>
          </div>
        </div>
        {message ? (
          <p role="status" className="mt-4 rounded-xl bg-primary/10 px-4 py-3 text-sm font-semibold text-on-surface">
            {message}
          </p>
        ) : null}
      </section>

      <section className={cardCls}>
        <h2 className="text-xl font-extrabold text-on-surface">Prospect</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="mode" className={labelCls}>Mode</label>
            <select
              id="mode"
              className={inputCls}
              value={payload.mode}
              onChange={(e) => update({ mode: e.target.value === 'AUDIT' ? 'AUDIT' : 'TEARDOWN' })}
            >
              <option value="TEARDOWN">Free Teardown (public only, 3 leaks)</option>
              <option value="AUDIT">Lead Leak Audit ₦50,000 (records, 48h)</option>
            </select>
          </div>
          <div>
            <label htmlFor="business" className={labelCls}>Business</label>
            <input id="business" className={inputCls} value={payload.business}
              onChange={(e) => update({ business: e.target.value })} />
          </div>
          <div>
            <label htmlFor="contact" className={labelCls}>Contact / decision-maker</label>
            <input id="contact" className={inputCls} value={payload.contact}
              onChange={(e) => update({ contact: e.target.value })} />
          </div>
          <div>
            <label htmlFor="window" className={labelCls}>Window &amp; sample (audit)</label>
            <input id="window" className={inputCls} placeholder="Last 30 days · 112 leads"
              value={payload.windowLabel} onChange={(e) => update({ windowLabel: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ticket" className={labelCls}>Ticket size ₦</label>
            <input id="ticket" className={inputCls} inputMode="numeric" placeholder="e.g. 450000"
              value={payload.ticketNgn ?? ''}
              onChange={(e) => update({ ticketNgn: e.target.value ? Number(e.target.value.replace(/\D/g, '')) || null : null })} />
          </div>
          <div>
            <label htmlFor="spend" className={labelCls}>Ad spend in window ₦</label>
            <input id="spend" className={inputCls} inputMode="numeric"
              value={payload.adSpendNgn ?? ''}
              onChange={(e) => update({ adSpendNgn: e.target.value ? Number(e.target.value.replace(/\D/g, '')) || null : null })} />
          </div>
        </div>

        <h3 className="mt-6 text-base font-extrabold text-on-surface">Funnel counts (audit)</h3>
        <p className="text-sm text-on-surface-variant">
          Leave blank = unmeasured. Every rate in the report carries its denominator.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {FUNNEL_STAGES.map((stage) => (
            <div key={stage}>
              <label htmlFor={`funnel-${stage}`} className={labelCls}>{stage}</label>
              <input
                id={`funnel-${stage}`}
                className={inputCls}
                inputMode="numeric"
                value={payload.funnel[stage] ?? ''}
                onChange={(e) =>
                  update({
                    funnel: {
                      ...latest.current.funnel,
                      [stage]: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null,
                    },
                  })
                }
              />
            </div>
          ))}
        </div>
      </section>


      <section className={cardCls}>
        <p className="text-xs font-bold uppercase tracking-wider text-primary">Check the offer first — ads cannot fix a weak offer</p>
        <h2 className="mt-1 text-xl font-extrabold text-on-surface">
          Offer check — grade &amp; redo {og.score === null ? '' : `· Grade ${og.grade} (${og.score}/100)`}
        </h2>
        <p className="mt-1 text-sm text-on-surface-variant">{og.label} A C/D offer blocks the Sprint guarantee until re-graded B or better.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {([
            ['buyer', 'One buyer (who, trigger)'], ['pain', 'Painful problem'],
            ['outcome', 'Measurable outcome'], ['timeframe', 'Timeframe (e.g. 30 days)'],
            ['proof', 'Real proof (paying customers / reviews)'], ['difference', 'Differentiation vs next option'],
            ['riskReversal', 'Honest risk reversal'],
          ] as const).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`offer-${key}`} className={labelCls}>{label}</label>
              <input id={`offer-${key}`} className={inputCls} value={payload.offer[key]}
                onChange={(e) => updateOffer({ [key]: e.target.value })} />
            </div>
          ))}
          <div>
            <label htmlFor="offer-price" className={labelCls}>Offer price ₦</label>
            <input id="offer-price" className={inputCls} inputMode="numeric" value={payload.offer.priceNgn ?? ''}
              onChange={(e) => updateOffer({ priceNgn: e.target.value ? Number(e.target.value.replace(/\D/g, '')) || null : null })} />
          </div>
          <div>
            <label htmlFor="offer-margin" className={labelCls}>Margin %</label>
            <input id="offer-margin" className={inputCls} inputMode="numeric" value={payload.offer.marginPct ?? ''}
              onChange={(e) => updateOffer({ marginPct: e.target.value ? Number(e.target.value.replace(/\D/g, '')) || null : null })} />
          </div>
        </div>
        {econ ? (
          <p className="mt-3 rounded-xl bg-primary/10 px-4 py-3 text-sm font-semibold text-on-surface">
            Offer maths: ₦{econ.contributionPerSale.toLocaleString('en-NG')} contribution/sale at {econ.marginPct}% margin · {econ.salesToRecover} sale(s) recover ₦300,000 Sprint cash ({econ.closeRateNeededPct}% close on 20 booked calls)
            {econ.meetsTicketFloor ? ' · ticket floor met.' : ` · below ₦150,000 floor — bundle ${econ.bundleUnits} units to ₦${econ.bundledTicketNgn.toLocaleString('en-NG')}.`}
          </p>
        ) : null}
        <div className="mt-5 space-y-5">
          {OFFER_CRITERIA.map((c) => (
            <div key={c.key}>
              <p className="text-sm font-semibold text-on-surface">{c.name} <span className="text-on-surface-variant">(weight {c.weight} · strong = {c.strong})</span></p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Offer score: ${c.name}`}>
                {[0, 1, 2].map((val) => {
                  const active = payload.offer.scores[c.key] === val;
                  return (
                    <button key={val} type="button" aria-pressed={active}
                      onClick={() => updateOffer({ scores: { ...latest.current.offer.scores, [c.key]: val } })}
                      className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold ${active ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/60 text-on-surface'}`}>
                      {val} {val === 0 ? 'Absent' : val === 1 ? 'Partial' : 'Strong'}
                    </button>
                  );
                })}
              </div>
              <input className={`${inputCls} mt-2`} placeholder="Evidence for this score"
                aria-label={`Offer evidence: ${c.name}`} value={payload.offer.evidence[c.key] ?? ''}
                onChange={(e) => updateOffer({ evidence: { ...latest.current.offer.evidence, [c.key]: e.target.value } })} />
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-2xl bg-surface p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">Redone offer — from entered facts, gaps named, nothing invented</p>
          <p className="mt-2 text-base font-semibold text-on-surface">{redo.statement}</p>
          {redo.gaps.length ? <p className="mt-2 text-sm text-on-surface-variant">Gaps to fill before ads: {redo.gaps.join('; ')}.</p> : null}
          {redo.fixes.length ? (
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-on-surface">
              {redo.fixes.map((f) => <li key={f.key}><strong>{f.name} ({f.score}/2):</strong> {f.fix}</li>)}
            </ol>
          ) : null}
        </div>
      </section>

      {AUDIT_ZONES.map((zone, zi) => {
        const zs = zoneScore(payload.scores, zi);
        return (
          <section key={zone.name} className={cardCls}>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Weight {zone.weight} · {zs === null ? 'unscored' : `${Math.round(zs * 100)}%`}
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-on-surface">
              {zi + 1}. {zone.name}
            </h2>
            <div className="mt-4 space-y-5">
              {zone.items.map((item, qi) => {
                const key = `${zi}-${qi}`;
                return (
                  <div key={key}>
                    <p className="text-sm font-semibold text-on-surface">{item}</p>
                    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Score: ${item}`}>
                      {SCORE_OPTIONS.map((opt) => {
                        const active = payload.scores[key] === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              update({ scores: { ...latest.current.scores, [key]: opt.value } })
                            }
                            className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold ${
                              active
                                ? 'border-primary bg-primary text-on-primary'
                                : 'border-outline-variant/60 text-on-surface'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      className={`${inputCls} mt-2`}
                      placeholder="Evidence: number / screenshot / export / quote"
                      aria-label={`Evidence: ${item}`}
                      value={payload.evidence[key] ?? ''}
                      onChange={(e) =>
                        update({ evidence: { ...latest.current.evidence, [key]: e.target.value } })
                      }
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className={cardCls}>
        <h2 className="text-xl font-extrabold text-on-surface">
          Sprint fit gate — all must hold for the guarantee
        </h2>
        <div className="mt-3 divide-y divide-outline-variant/30">
          {FIT_GATE.map((item, i) => (
            <label key={item} className="flex min-h-11 cursor-pointer items-start gap-3 py-3 text-sm text-on-surface">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0"
                checked={payload.fitGate[String(i)] === true}
                onChange={(e) =>
                  update({ fitGate: { ...latest.current.fitGate, [String(i)]: e.target.checked } })
                }
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-sm text-on-surface-variant">
          Sprint ₦150,000 for everybody (50% start / 50% ads-live), ads at least ₦150,000 direct to Meta. Guarantee: 20 qualified booked
          calls in 30 days from ads-live or free work up to +30 days, then pro-rata fee credit.
          Ticket under ₦100,000, or margin/close-rate maths that cannot cover ₦270,000 cash at the guarantee floor → bundle/LTV, foundation/Ads-Only route, no booked-call guarantee.
        </p>
        <p className="mt-4 rounded-2xl bg-primary/10 p-4 text-base font-extrabold text-on-surface">
          {v.text}
        </p>
        <div className="mt-4">
          <label htmlFor="nextStep" className={labelCls}>Next step agreed on the call</label>
          <input
            id="nextStep"
            className={inputCls}
            placeholder="e.g. Sprint decision Fri 2 Jan, baseline sign-off on call"
            value={payload.nextStep}
            onChange={(e) => update({ nextStep: e.target.value })}
          />
        </div>
      </section>

      <section className={cardCls}>
        <h2 className="text-xl font-extrabold text-on-surface">Report, delivery &amp; credit</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          {payload.mode === 'AUDIT'
            ? credit.status === 'ACTIVE' && credit.expiresAt
              ? `₦50,000 credit ACTIVE until ${credit.expiresAt.toLocaleDateString('en-NG')}. Converting now: gross ₦${math.grossNgn.toLocaleString('en-NG')} − credit ₦${math.creditNgn.toLocaleString('en-NG')} = net ₦${math.netNgn.toLocaleString('en-NG')}.`
              : credit.status === 'APPLIED'
                ? '₦50,000 credit already applied — it does not stack or re-issue.'
                : credit.status === 'EXPIRED'
                  ? '₦50,000 credit window expired (30 days from delivery). Conversion is at gross.'
                  : 'Mark delivered to start the 30-day ₦50,000 credit window.'
            : 'Free teardown — no credit. The paid Audit carries the ₦50,000 credit.'}
          {deliveredAt ? ` Delivered ${new Date(deliveredAt).toLocaleDateString('en-NG')}.` : ''}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={onCopyReport}
            className="min-h-11 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary">
            Generate &amp; copy report
          </button>
          <button type="button" disabled={busy} onClick={onDeliver}
            className="min-h-11 rounded-xl border border-outline-variant/60 px-5 py-2.5 text-sm font-bold text-on-surface disabled:opacity-60">
            Mark delivered
          </button>
          <button type="button" disabled={busy || status === 'CONVERTED'} onClick={onConvert}
            className="min-h-11 rounded-xl border border-outline-variant/60 px-5 py-2.5 text-sm font-bold text-on-surface disabled:opacity-60">
            Convert to Sprint{credit.status === 'ACTIVE' ? ' (apply ₦50,000 credit)' : ''}
          </button>
          <button type="button" disabled={busy || status === 'CLOSED_NO_FIT'} onClick={onCloseNoFit}
            className="min-h-11 rounded-xl border border-outline-variant/60 px-5 py-2.5 text-sm font-bold text-on-surface disabled:opacity-60">
            Close — no fit
          </button>
        </div>
        {report ? (
          <pre className="mt-4 max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-2xl bg-surface p-4 font-mono text-xs text-on-surface">
            {report}
          </pre>
        ) : (
          <p className="mt-4 text-sm text-on-surface-variant">
            Score the zones, tick the fit gate, then generate the report.
          </p>
        )}
      </section>
    </div>
  );
}
