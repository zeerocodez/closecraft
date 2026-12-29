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
      />
      <div className="mx-auto mb-6 w-full max-w-3xl px-4 sm:px-0">
        <WalkthroughTour />
      </div>
      <OnboardingWizardClient
        initialQualification={latestQualification ? JSON.parse(JSON.stringify(latestQualification)) : null}
        organizationName={org.name}
        userRole={member.role}
        whatsappConnected={whatsappConnected}
        metaConnected={metaConnected}
        leadCount={leadCount}
      />
      <div className="mx-auto grid w-full max-w-3xl grid-cols-1 gap-4 px-4 pb-6 sm:px-0">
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
    </div>
  );
}
