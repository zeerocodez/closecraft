import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { db } from '@/lib/db';
import PremiumDashboardShell from '@/components/dashboard/PremiumDashboardShell';
import { pickNextAction } from '@/lib/dashboard/premium';
import { creditState, AUDIT_FEE_NGN } from '@/lib/audits/leadLeakAudit';
import { createAuditAction } from './actions';
import AuditImportButton from './AuditImportButton';

export const metadata = {
  title: 'Teardown & Lead Leak Audits | CloseCraft HQ',
  description: 'Operator audit workspace: 8 leak zones, evidence, Sprint fit gate, ₦50,000 credit.',
};

interface AuditRow {
  id: string;
  mode: string;
  status: string;
  business: string;
  contact: string;
  overallScore: number | null;
  verdictKind: string | null;
  deliveredAt: Date | null;
  creditAppliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  IN_PROGRESS: 'In progress',
  DELIVERED: 'Delivered',
  CONVERTED: 'Converted',
  CLOSED_NO_FIT: 'Closed — no fit',
};

const VERDICT_LABEL: Record<string, string> = {
  UNSCORED: 'Unscored',
  SPRINT_ELIGIBLE: 'Sprint eligible',
  TICKET_TOO_LOW: 'Ticket under ₦500k',
  NOT_SPRINT_READY: 'Not Sprint-ready',
};

export default async function AuditsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const me = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (me?.role !== 'SUPER_ADMIN' && me?.role !== 'OPERATOR') redirect('/dashboard');

  // Defensive: before the 20261230 migration is applied the table does
  // not exist — show the exact step instead of breaking the admin.
  let audits: AuditRow[] = [];
  let migrationPending = false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    audits = await (db as any).leadLeakAudit.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  } catch {
    migrationPending = true;
  }

  const delivered = audits.filter((a) => a.status === 'DELIVERED').length;
  const converted = audits.filter((a) => a.status === 'CONVERTED').length;
  const activeCredits = audits.filter(
    (a) =>
      creditState({
        mode: a.mode === 'AUDIT' ? 'AUDIT' : 'TEARDOWN',
        deliveredAt: a.deliveredAt,
        creditAppliedAt: a.creditAppliedAt,
      }).status === 'ACTIVE',
  ).length;

  const inputCls =
    'w-full min-h-11 rounded-xl border border-outline-variant/50 bg-surface px-3 py-2 text-sm text-on-surface';
  const labelCls = 'block text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-1';

  return (
    <main className="w-full max-w-7xl mx-auto pb-16 space-y-6 px-4 sm:px-6">
      <PremiumDashboardShell
        eyebrow="Admin · Teardown & Lead Leak Audits"
        title="Measure the leak. Earn the Sprint."
        subtitle={`Free teardown (public only, 3 leaks) or paid Audit ₦${AUDIT_FEE_NGN.toLocaleString('en-NG')} credited once within 30 days of delivery. Same pathway, same Sprint price for everybody — guarantee only when the fit gate fully passes.`}
        next={pickNextAction('admin', {})}
        rows={[
          { label: 'Audits', value: audits.length, denominator: audits.length },
          { label: 'Delivered', value: delivered, denominator: audits.length },
          { label: 'Converted', value: converted, denominator: audits.length },
          { label: 'Active credits', value: activeCredits, denominator: audits.length },
        ]}
      />

      {migrationPending ? (
        <section className="rounded-3xl border border-amber-500/50 bg-amber-500/10 p-5 sm:p-7">
          <h2 className="text-lg font-extrabold text-on-surface">One step before audits save here</h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            The audit table is not in the database yet. Run{' '}
            <code className="font-mono">prisma/migrations/20261230_lead_leak_audits/migration.sql</code>{' '}
            in the CloseCraft Supabase SQL editor (additive, idempotent), then refresh this page.
            Until then, keep scoring in the standalone checklist tool and import its JSON here after.
          </p>
        </section>
      ) : null}

      <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-low p-5 sm:p-7">
        <h2 className="text-xl font-extrabold text-on-surface">Start a teardown or audit</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          One dominant next action: name the business, pick the door, score the 8 zones with evidence.
        </p>
        <form action={createAuditAction} className="mt-4 grid gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="mode" className={labelCls}>Mode</label>
            <select id="mode" name="mode" className={inputCls} defaultValue="TEARDOWN">
              <option value="TEARDOWN">Free Teardown (public only)</option>
              <option value="AUDIT">Lead Leak Audit ₦50,000</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="business" className={labelCls}>Business</label>
            <input id="business" name="business" required placeholder="e.g. Smile Dental, Lekki" className={inputCls} />
          </div>
          <div>
            <label htmlFor="contact" className={labelCls}>Contact / decision-maker</label>
            <input id="contact" name="contact" className={inputCls} />
          </div>
          <div className="sm:col-span-4 flex flex-wrap gap-3">
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary"
            >
              Create and open workspace
            </button>
            <AuditImportButton />
          </div>
        </form>
      </section>

      <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-low p-5 sm:p-7">
        <h2 className="text-xl font-extrabold text-on-surface">Audits</h2>
        {audits.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">
            {migrationPending
              ? 'No audits can load until the migration above is applied.'
              : 'No audits yet. Start the first teardown above — public review only, 3 leaks with evidence, one next step.'}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-outline-variant/30">
            {audits.map((a) => {
              const credit = creditState({
                mode: a.mode === 'AUDIT' ? 'AUDIT' : 'TEARDOWN',
                deliveredAt: a.deliveredAt,
                creditAppliedAt: a.creditAppliedAt,
              });
              return (
                <li key={a.id}>
                  <Link
                    href={`/admin/audits/${a.id}`}
                    className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 py-3"
                  >
                    <span className="font-bold text-on-surface">{a.business}</span>
                    <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                      {a.mode === 'AUDIT' ? 'Audit ₦50,000' : 'Free teardown'}
                    </span>
                    <span className="text-sm text-on-surface-variant">{STATUS_LABEL[a.status] ?? a.status}</span>
                    <span className="text-sm font-mono text-on-surface">
                      {a.overallScore === null ? 'unscored' : `${a.overallScore}/100`}
                    </span>
                    <span className="text-sm text-on-surface-variant">
                      {a.verdictKind ? (VERDICT_LABEL[a.verdictKind] ?? a.verdictKind) : ''}
                    </span>
                    {credit.status === 'ACTIVE' && credit.expiresAt ? (
                      <span className="text-xs font-bold text-emerald-600">
                        ₦50,000 credit active to {credit.expiresAt.toLocaleDateString('en-NG')}
                      </span>
                    ) : credit.status === 'EXPIRED' ? (
                      <span className="text-xs font-bold text-on-surface-variant">Credit expired</span>
                    ) : credit.status === 'APPLIED' ? (
                      <span className="text-xs font-bold text-on-surface-variant">Credit applied</span>
                    ) : null}
                    <span className="ml-auto text-xs text-on-surface-variant">
                      Updated {new Date(a.updatedAt).toLocaleDateString('en-NG')}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
