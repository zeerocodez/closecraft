import React, { Suspense } from 'react';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { getServiceCatalogue } from '@/lib/services/catalogue';
import { buildClientJobs } from '@/lib/services/clientJobs';
import { getReviewsForOrganization } from '@/lib/services/deliverableReviews';
import ServicesClient from './ServicesClient';
import ServicesDirectoryClient from '@/components/growth/ServicesDirectoryClient';

export const metadata = {
  title: 'Services & Growth Operations | Closecraft',
  description: 'Browse CloseCraft growth services, manage active deliverables, review proposals, and submit project briefs.',
};

export default async function ServicesPage() {
  const session = await auth();
  const organizationId = (session as any)?.organizationId;

  // If unauthenticated or no organization, render public marketing Services Directory
  if (!session?.user?.id || !organizationId) {
    return <ServicesDirectoryClient />;
  }

  // Fetch available self-service catalogue
  const packages = await getServiceCatalogue();

  // Fetch organization's active subscriptions/client services
  const clientServices = await db.clientService.findMany({
    where: { organizationId },
    include: {
      servicePackage: true,
      deliveryTasks: {
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Fetch organization's custom growth project requests
  const projectRequests = await db.projectRequest.findMany({
    where: { organizationId },
    include: {
      brief: true,
      assignedPartner: {
        select: {
          id: true,
          fullName: true,
          bio: true,
        },
      },
      proposals: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          proposalNumber: true,
          totalAmount: true,
          currency: true,
          status: true,
        },
      },
      projectInvoices: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          invoiceNumber: true,
          totalAmount: true,
          currency: true,
          status: true,
          bachsCheckoutUrl: true,
        },
      },
      milestones: {
        orderBy: { sequenceOrder: 'asc' },
        select: {
          id: true,
          title: true,
          status: true,
          sequenceOrder: true,
          clientApproved: true,
          proofUrl: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  // W-4: the client's sales pilots (org-scoped; the engagement detail
  // itself lives in /sales-support) and the quality reviews this
  // organisation has given, for the unified jobs view. Reviews degrade
  // to empty before the W-4 migration — the page always loads.
  const pilotEngagements = await db.pilotEngagement.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      id: true,
      title: true,
      status: true,
      serviceType: true,
      usedCapacity: true,
      agreedCapacity: true,
      capacityUnit: true,
      createdAt: true,
    },
  });

  const orgReviews = await getReviewsForOrganization(organizationId);
  const reviewsBySourceId: Record<string, { rating: number; comment: string | null }> = {};
  for (const review of orgReviews as any[]) {
    reviewsBySourceId[review.sourceId] = { rating: review.rating, comment: review.comment ?? null };
  }

  // W-4: one unified jobs list across all three fulfilment tracks,
  // projected from the records fetched above (session org only).
  const clientJobs = buildClientJobs({
    services: clientServices.map((s: any) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      status: s.status,
      createdAt: s.createdAt.toISOString(),
      deliveryTasks: (s.deliveryTasks || []).map((t: any) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        clientApproved: t.clientApproved,
      })),
    })),
    projects: projectRequests.map((p: any) => ({
      id: p.id,
      reference: p.reference,
      status: p.status as string,
      services: (p.services as string[]) || [],
      businessName: p.brief?.businessName ?? null,
      createdAt: p.createdAt.toISOString(),
      latestProposalStatus: p.proposals?.[0]?.status ?? null,
      milestones: (p.milestones || []).map((m: any) => ({
        id: m.id,
        title: m.title,
        status: m.status as string,
        clientApproved: m.clientApproved,
      })),
    })),
    pilots: pilotEngagements.map((e: any) => ({
      id: e.id,
      title: e.title,
      status: e.status,
      serviceType: e.serviceType,
      usedCapacity: e.usedCapacity,
      agreedCapacity: e.agreedCapacity,
      capacityUnit: e.capacityUnit,
      createdAt: e.createdAt.toISOString(),
    })),
    reviews: (orgReviews as any[]).map((r: any) => ({
      sourceType: r.sourceType,
      sourceId: r.sourceId,
      sourceTitle: r.sourceTitle,
      rating: r.rating,
      comment: r.comment ?? null,
    })),
  });

  // Fetch organization details
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, plan: true },
  });

  return (
    <div className="w-full h-full pb-16">
      <Suspense
        fallback={
          <div className="p-12 text-center text-on-surface-variant text-sm">
            Loading services and projects...
          </div>
        }
      >
        <ServicesClient
          clientJobs={clientJobs}
          reviewsBySourceId={reviewsBySourceId}
          packages={packages}
          clientServices={clientServices.map((s: any) => ({
            ...s,
            deliverables:
              typeof s.deliverables === 'string'
                ? JSON.parse(s.deliverables || '[]')
                : s.deliverables || [],
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
            startDate: s.startDate ? s.startDate.toISOString() : null,
            paidThroughDate: s.paidThroughDate ? s.paidThroughDate.toISOString() : null,
          }))}
          projectRequests={projectRequests.map((p: any) => ({
            id: p.id,
            reference: p.reference,
            status: p.status,
            services: p.services,
            whatsappThreadUrl: p.whatsappThreadUrl,
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
            brief: p.brief
              ? {
                  businessName: p.brief.businessName,
                  industry: p.brief.industry,
                  primaryGoal: p.brief.primaryGoal,
                  urgency: p.brief.urgency,
                }
              : null,
            assignedPartner: p.assignedPartner
              ? {
                  id: p.assignedPartner.id,
                  fullName: p.assignedPartner.fullName,
                  bio: p.assignedPartner.bio,
                  rating: 5.0,
                  completedProjectsCount: 12,
                }
              : null,
            latestProposal: p.proposals?.[0] || null,
            latestInvoice: p.projectInvoices?.[0] || null,
            milestones: p.milestones || [],
          }))}
          organizationName={org?.name || 'Your Workspace'}
        />
      </Suspense>
    </div>
  );
}
