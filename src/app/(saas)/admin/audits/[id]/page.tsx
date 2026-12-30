import { auth } from '@/lib/auth';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { db } from '@/lib/db';
import { sanitizeAuditPayload } from '@/lib/audits/leadLeakAudit';
import AuditWorkspaceClient from './AuditWorkspaceClient';

export const metadata = {
  title: 'Audit workspace | CloseCraft HQ',
  description: 'Score the 8 leak zones with evidence, Sprint fit gate, report and credit.',
};

export default async function AuditWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const me = await db.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  });
  if (me?.role !== 'SUPER_ADMIN' && me?.role !== 'OPERATOR') redirect('/dashboard');

  const { id } = await params;
  let row: Record<string, unknown> | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    row = await (db as any).leadLeakAudit.findUnique({ where: { id } });
  } catch {
    row = null;
  }
  if (!row) notFound();

  const initial = sanitizeAuditPayload(row);
  // sanitize reads meta-shaped input; DB rows carry the fields flat.
  initial.business = typeof row.business === 'string' ? row.business : initial.business;
  initial.contact = typeof row.contact === 'string' ? row.contact : initial.contact;
  initial.windowLabel = typeof row.windowLabel === 'string' ? row.windowLabel : initial.windowLabel;
  initial.ticketNgn = typeof row.ticketNgn === 'number' ? row.ticketNgn : initial.ticketNgn;
  initial.adSpendNgn = typeof row.adSpendNgn === 'number' ? row.adSpendNgn : initial.adSpendNgn;
  initial.nextStep = typeof row.nextStep === 'string' ? row.nextStep : initial.nextStep;
  initial.mode = row.mode === 'AUDIT' ? 'AUDIT' : 'TEARDOWN';

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Admin · Teardown &amp; Lead Leak Audits
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-on-surface">{initial.business}</h1>
        </div>
        <Link
          href="/admin/audits"
          className="inline-flex min-h-11 items-center rounded-xl border border-outline-variant/60 px-5 py-2.5 text-sm font-bold text-on-surface"
        >
          All audits
        </Link>
      </div>
      <AuditWorkspaceClient
        id={id}
        status={typeof row.status === 'string' ? row.status : 'DRAFT'}
        deliveredAt={row.deliveredAt ? new Date(row.deliveredAt as string).toISOString() : null}
        creditAppliedAt={
          row.creditAppliedAt ? new Date(row.creditAppliedAt as string).toISOString() : null
        }
        convertedTo={typeof row.convertedTo === 'string' ? row.convertedTo : null}
        initial={initial}
      />
    </main>
  );
}
