import React from 'react';
import type { Metadata } from "next";
import Link from 'next/link';
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import EvaluatorBanner from '@/components/layout/EvaluatorBanner';
import { getOrCreateWorkspaceSubscription } from '@/lib/payments/subscription';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function SaasLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) {
    // Services gate exemption (Emmanuel's decision, 2026-12-04): the
    // /services directory is public marketing content — its page
    // renders ServicesDirectoryClient (the static growth-services
    // catalogue, no tenant data) for visitors without an
    // organisation, and every marketing surface links to it. Only
    // this one path is exempt; the gate below is unchanged for every
    // other route in this group. `x-pathname` is stamped by
    // src/proxy.ts on every page request, so it always carries the
    // true request path and cannot be forged to widen the exemption.
    const pathname = (await headers()).get('x-pathname');
    if (pathname === '/services') {
      return <>{children}</>;
    }
    redirect('/login');
  }

  const organizationId = session.organizationId;
  if (!organizationId) {
    // A signed-in user with no organisation is a student-only DSS
    // account (the only account type created without a workspace).
    // Send them to their student hub — never bounce a signed-in
    // student back to the login page, and never force workspace
    // creation on them.
    redirect("/dss/dashboard");
  }

  // Server-authoritative approval check + membership + cached subscription lookup in parallel
  const [org, member, subscription] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, status: true, slug: true }
    }),
    db.organizationMember.findFirst({
      where: { userId: session.user.id, organizationId },
      select: { role: true }
    }),
    getOrCreateWorkspaceSubscription(organizationId).catch((subErr) => {
      console.error('[SaasLayout] Subscription lookup fallback:', subErr);
      return null;
    }),
  ]);

  if (!org || org.status !== 'APPROVED') {
    redirect('/pending-approval');
  }

  const userWithRole = {
    ...session.user,
    role: member?.role || 'MEMBER',
    organizationName: org.name
  };

  return (
    <AppShell user={userWithRole}>
      {org.slug === 'apex-demo' && (
        <EvaluatorBanner
          currentUserEmail={session.user.email ?? undefined}
          currentUserName={session.user.name ?? undefined}
          currentUserRole={member?.role ?? undefined}
        />
      )}

      {subscription?.status === 'TRIALING' && subscription.trialHoursLeft <= 72 && (
        <div className="mb-6 p-4 rounded-2xl bg-warning/10 border border-warning/40 text-on-surface text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-warning text-[20px] shrink-0">timer</span>
            <div>
              <p className="font-bold text-on-surface text-sm">
                Starter Trial Ending Soon: {subscription.trialHoursLeft} hours remaining
              </p>
              <p className="text-on-surface-variant text-[11px] mt-0.5">
                Upgrade now to maintain active lead SLA monitoring, automated reminders, and multi-channel webhook routing.
              </p>
            </div>
          </div>
          <Link
            href="/billing"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary shadow-sm hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:self-auto"
          >
            <span>Upgrade Plan</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>
      )}

      {subscription?.status === 'EXPIRED' && (
        <div className="mb-6 p-4 rounded-2xl bg-error/10 border border-error/40 text-on-surface text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-error text-[20px] shrink-0">warning</span>
            <div>
              <p className="font-bold text-on-surface text-sm">
                Your 7-Day Free Trial Has Ended
              </p>
              <p className="text-on-surface-variant text-[11px] mt-0.5">
                Choose a plan to resume active lead SLA processing and automated outbound actions. Your account data remains preserved.
              </p>
            </div>
          </div>
          <Link
            href="/billing"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary shadow-sm hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:self-auto"
          >
            <span>Choose Plan</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>
      )}

      {children}
    </AppShell>
  );
}
