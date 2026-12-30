import React from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import OnboardingWizardClient from '@/components/onboarding/OnboardingWizardClient';
import ActivationFirstSteps from '@/components/onboarding/ActivationFirstSteps';
import WalkthroughTour from '@/components/onboarding/WalkthroughTour';
import {
  ChecklistCard,
  DssPathCard,
  GlossaryCard,
  HelpCard,
  MilestonesCard,
} from '@/components/onboarding/GuideCards';

export const metadata = {
  title: 'Set Up Your Workspace | CloseCraft HQ',
  description: 'Connect WhatsApp and Meta Lead Ads so every enquiry from your ads lands in one place, then tell us about your business.',
};

export default async function OnboardingPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const organizationId = (session as any).organizationId;
  if (!organizationId) redirect('/login');

  // Enforce email verification
  if (!(session.user as any)?.emailVerified) {
    // Check database to ensure fresh state
    const dbUser = await db.user.findUnique({
      where: { id: session.user.id },
      select: { emailVerified: true },
    });
    if (!dbUser?.emailVerified) {
      redirect('/verify-email');
    }
  }

  // Check member role: invited members enter their existing workspace directly
  const member = await db.organizationMember.findFirst({
    where: { userId: session.user.id, organizationId },
    select: { role: true },
  });

  if (member?.role === 'EXTERNAL_PROFESSIONAL') {
    redirect('/rep');
  }

  const isOwnerOrAdmin = member?.role === 'OWNER' || member?.role === 'ADMIN';
  if (!isOwnerOrAdmin) {
    redirect('/today');
  }

  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, whatsappPhoneNumberId: true, whatsappAccessToken: true },
  });
  if (!org) redirect('/login');

  // Activation state, shown above the qualification questions: channel
  // definitions mirror the Settings page exactly.
  const [metaIntegration, leadCount, replyCount, appointmentCount] = await Promise.all([
    db.metaIntegration.findUnique({
      where: { organizationId },
      select: { status: true },
    }),
    db.lead.count({ where: { organizationId } }),
    // Same definitions the Overview checklist uses: real human replies,
    // organisation-scoped. Appointments exclude cancelled bookings.
    db.message.count({
      where: { senderType: 'HUMAN', conversation: { organizationId } },
    }),
    db.appointment.count({
      where: { organizationId, status: { not: 'CANCELLED' } },
    }),
  ]);
  const whatsappConnected = Boolean(org.whatsappPhoneNumberId && org.whatsappAccessToken);
  const metaConnected = metaIntegration?.status === 'CONNECTED';

  // Fetch latest qualification if resuming
  const latestQualification = await db.workspaceQualification.findFirst({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div className="flex-1 w-full py-6">
      <ActivationFirstSteps
        whatsappConnected={whatsappConnected}
        metaConnected={metaConnected}
        leadCount={leadCount}
        replyCount={replyCount}
        qualificationComplete={latestQualification?.status === 'COMPLETED'}
      />
      {/* Optional from here down. The three steps above are the whole
          setup; these sections open only when the client asks, so a new
          workspace never faces a wall of forms and cards. */}
      <details
        className="mx-auto mb-4 w-full max-w-3xl rounded-2xl border border-outline-variant/30 bg-surface-container px-4 py-3 sm:px-5"
        open={Boolean(latestQualification && latestQualification.status !== 'COMPLETED' && latestQualification.status !== 'SKIPPED' && (latestQualification.currentStep || 1) > 1)}
      >
        <summary className="min-h-11 cursor-pointer list-none py-2 text-sm font-bold text-on-surface">
          Optional: tell us about your business (2 minutes)
          <span className="block text-xs font-normal text-on-surface-variant">
            Helps us personalise guidance. Skip it — your Inbox works without it.
          </span>
        </summary>
        <div className="pt-2">
      <OnboardingWizardClient
        initialQualification={latestQualification ? JSON.parse(JSON.stringify(latestQualification)) : null}
        organizationName={org.name}
        userRole={member.role}
        whatsappConnected={whatsappConnected}
        metaConnected={metaConnected}
        leadCount={leadCount}
      />
        </div>
      </details>
      <details className="mx-auto mb-6 w-full max-w-3xl rounded-2xl border border-outline-variant/30 bg-surface-container px-4 py-3 sm:px-5">
        <summary className="min-h-11 cursor-pointer list-none py-2 text-sm font-bold text-on-surface">
          Help, checklist and guides
          <span className="block text-xs font-normal text-on-surface-variant">
            Walkthrough, setup checklist, milestones and plain-language definitions — open when you need them.
          </span>
        </summary>
        <div className="grid grid-cols-1 gap-4 pt-2 pb-2">
        <WalkthroughTour />
        <ChecklistCard
          state={{
            whatsappConnected,
            metaConnected,
            leadCount,
            qualificationComplete: latestQualification?.status === 'COMPLETED',
            qualificationSkipped: latestQualification?.status === 'SKIPPED',
            replyCount,
            appointmentCount,
          }}
        />
        <MilestonesCard
          state={{
            whatsappConnected,
            metaConnected,
            leadCount,
            qualificationComplete: latestQualification?.status === 'COMPLETED',
            qualificationSkipped: latestQualification?.status === 'SKIPPED',
            replyCount,
            appointmentCount,
          }}
        />
        <GlossaryCard />
        <DssPathCard />
        <HelpCard />
        </div>
      </details>
    </div>
  );
}
