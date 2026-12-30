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
import { paidRetentionBanner } from '@/lib/billing/retentionLifecycle';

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

      {subscription?.status === 'TRIALING' && (() => {
        // Trial countdown is always visible while trialling (Emmanuel,
        // 30 Dec 2026) — a signed-in user must know how many days are
        // left without hunting through billing. Days are rounded up
        // so "1 day left" never reads as 0 on the final day; under a
        // day remaining switches to hours. Urgency styling only in
        // the last 72 hours.
        const daysLeft = Math.ceil(subscription.trialHoursLeft / 24);
        const endingSoon = subscription.trialHoursLeft <= 72;
        const trialEndLabel = subscription.trialEndsAt
          ? new Date(subscription.trialEndsAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
          : null;
        return (
          <div
            role="status"
            className={`mb-6 p-4 rounded-2xl border text-on-surface text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${endingSoon ? 'bg-warning/10 border-warning/40' : 'bg-primary/10 border-primary/30'}`}
          >
            <div className="flex items-center gap-2.5">
              <span className={`material-symbols-outlined text-[20px] shrink-0 ${endingSoon ? 'text-warning' : 'text-primary'}`}>timer</span>
              <div>
                <p className="font-bold text-on-surface text-sm">
                  {subscription.trialHoursLeft >= 24
                    ? `Free trial: ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
                    : `Free trial ending soon: ${subscription.trialHoursLeft} ${subscription.trialHoursLeft === 1 ? 'hour' : 'hours'} left`}
                  {trialEndLabel ? ` · ends ${trialEndLabel}` : ''}
                </p>
                <p className="text-on-surface-variant text-[11px] mt-0.5">
                  {endingSoon
                    ? 'Upgrade now to maintain active lead SLA monitoring, automated reminders, and multi-channel webhook routing.'
                    : `Your ${subscription.plan ? subscription.plan.charAt(0) + subscription.plan.slice(1).toLowerCase() : 'Starter'} trial is running — no card required. Choose a plan any time to keep everything running after the trial.`}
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
        );
      })()}

      {subscription && subscription.status !== 'TRIALING' && (() => {
        const banner = paidRetentionBanner(subscription as any, new Date());
        if (!banner) return null;
        const urgent = banner.kind === 'GRACE' || banner.kind === 'RENEWAL_1D';
        return (
          <div
            role="status"
            className={`mb-6 p-4 rounded-2xl border text-on-surface text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${urgent ? 'bg-warning/10 border-warning/40' : 'bg-primary/10 border-primary/30'}`}
          >
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px] shrink-0 text-primary">event_repeat</span>
              <div>
                <p className="font-bold text-on-surface text-sm">{banner.headline}</p>
                <p className="text-on-surface-variant text-[11px] mt-0.5">{banner.detail}</p>
              </div>
            </div>
            <Link
              href="/billing"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary shadow-sm hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:self-auto"
            >
              <span>{banner.cta}</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>
        );
      })()}

      {subscription?.status === 'EXPIRED' && !subscription?.paidThroughDate && (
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
