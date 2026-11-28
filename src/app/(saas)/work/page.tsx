import React from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { getWorkerHomeData } from '@/lib/services/workerHome';
import { summarizeWorkerReviews } from '@/lib/services/deliverableReviews';
import WorkerHomeClient from '@/components/worker/WorkerHomeClient';

export const metadata = {
  title: 'My Work | CloseCraft',
  description: 'Your delivery tasks, concierge projects, claimable work and worker pay in one place.',
};

/**
 * W-3: the unified worker home. Identity comes from the session only;
 * getWorkerHomeData resolves the caller's own StaffProfile and/or
 * ProfessionalProfile from their user id and scopes every list to
 * those profiles. A signed-in user with neither profile gets the
 * honest empty state rendered by the client — never anyone else's
 * jobs.
 */
export default async function WorkerHomePage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');

  const data = await getWorkerHomeData(session.user.id);

  const serializeTask = (t: any) => ({
    id: t.id,
    title: t.title,
    category: t.category,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
    workerRate: (t as any).workerRate ?? null,
    organizationName: t.organization?.name ?? null,
    serviceName: t.clientService?.name ?? null,
  });

  const serializeProject = (p: any) => ({
    id: p.id,
    reference: p.reference,
    status: p.status as string,
    services: (p.services as string[]) || [],
    businessName: p.brief?.businessName ?? null,
    industry: p.brief?.industry ?? null,
    createdAt: new Date(p.createdAt).toISOString(),
  });

  return (
    <WorkerHomeClient
      workerName={session.user.name || data.professional?.fullName || 'worker'}
      hasStaff={Boolean(data.staff)}
      hasProfessional={Boolean(data.professional)}
      staffEligible={data.staffEligible}
      professionalEligible={data.professionalEligible}
      myTasks={data.myTasks.map(serializeTask)}
      claimableTasks={data.claimableTasks.map(serializeTask)}
      myProjects={data.myProjects.map(serializeProject)}
      myMilestones={data.myMilestones.map((m: any) => ({
        id: m.id,
        title: m.title,
        serviceType: m.serviceType as string,
        status: m.status as string,
        workerRate: (m as any).workerRate ?? null,
        projectReference: m.projectRequest?.reference ?? '',
        projectStatus: (m.projectRequest?.status as string) ?? '',
      }))}
      claimableProjects={data.claimableProjects.map(serializeProject)}
      myPayables={data.myPayables.map((p: any) => ({
        id: p.id,
        sourceTitle: p.sourceTitle,
        sourceType: p.sourceType,
        amount: p.amount,
        currency: p.currency,
        status: p.status,
        payoutReference: p.payoutReference ?? null,
        createdAt: new Date(p.createdAt).toISOString(),
      }))}
      reviewSummary={summarizeWorkerReviews(
        data.myReviews.map((r: any) => ({
          rating: r.rating,
          sourceTitle: r.sourceTitle,
          sourceType: r.sourceType,
          comment: r.comment ?? null,
          createdAt: new Date(r.createdAt).toISOString(),
        }))
      )}
    />
  );
}
