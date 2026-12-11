import React from 'react';
import { Inbox } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { listDssApplications, type ApplicationsDb } from '@/lib/dss/admin-applications';
import { getScholarshipSeats } from '@/lib/dss/admin-accept';
import { safeAdminQuery } from '@/lib/dss/admin-safe';
import AdminNotAvailable from '../AdminNotAvailable';
import ApplicationsClient from './ApplicationsClient';

/**
 * Applications (11 Dec 2026). Emmanuel: "I can't find the new student."
 * Every apply/enquiry path writes a DSS Lead; this page lists those
 * people — newest first — with plain next actions. One tap from the
 * hamburger menu, the Overview card, and the Students strip.
 */
export default async function DSSAdminApplicationsPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;

  const org = await safeAdminQuery('organisation lookup', null as { id: string } | null, () =>
    orgId ? Promise.resolve({ id: orgId }) : db.organization.findFirst({ select: { id: true } }),
  );
  const organizationId = org.value?.id;

  const result = organizationId
    ? await listDssApplications(db as unknown as ApplicationsDb, organizationId)
    : { applications: [], newCount: 0, unavailable: true };

  const seats = organizationId
    ? {
        SPRINT: await getScholarshipSeats(db as any, organizationId, 'SPRINT'),
        FLAGSHIP: await getScholarshipSeats(db as any, organizationId, 'FLAGSHIP'),
      }
    : null;

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-student-blue/30 bg-student-blue-soft px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-student-navy">
          <Inbox size={14} aria-hidden /> Admissions
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-student-navy">Applications</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
          {result.unavailable
            ? 'New students appear here the moment they apply.'
            : result.newCount > 0
              ? `${result.newCount} ${result.newCount === 1 ? 'person is' : 'people are'} waiting for you. Start with the newest — contact them, then approve and enrol.`
              : 'Nobody is waiting right now. New students appear here the moment they apply.'}
        </p>
      </div>

      {result.unavailable ? (
        <AdminNotAvailable what="Applications list" />
      ) : (
        <ApplicationsClient applications={result.applications} seats={seats} />
      )}
    </main>
  );
}
