import React from 'react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { FolderOpen } from 'lucide-react';
import ResourcesTable, { type ResourceRow } from './ResourcesTable';
import { safeAdminQuery } from '@/lib/dss/admin-safe';
import AdminNotAvailable from '../AdminNotAvailable';

export default async function DSSAdminResourcesPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const orgId = (session as any).organizationId;

  const org = await safeAdminQuery('organisation lookup', null as { id: string } | null, () =>
    orgId ? Promise.resolve({ id: orgId }) : db.organization.findFirst({ select: { id: true } }),
  );
  const organizationId = org.value?.id;

  if (!organizationId) {
    return (
      <main className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
        <AdminNotAvailable what="Resource library" />
      </main>
    );
  }

  const resourcesResult = await safeAdminQuery('resource library', [] as any[], () =>
    db.resource.findMany({
      where: { organizationId },
      include: { course: true },
      orderBy: { createdAt: 'desc' },
    }),
  );
  const resources = resourcesResult.value;

  const rows: ResourceRow[] = resources.map((resource: any) => ({
    id: resource.id,
    title: resource.title,
    type: resource.type,
    courseTitle: resource.course?.title ?? null,
  }));

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-deep/20 bg-accent-deep/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-brand-teal">
          <FolderOpen size={14} /> Resource Management
        </div>
        <h1 className="text-3xl font-bold text-student-navy">Resource Library</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          PDFs, links, and templates available to students in this organization.
        </p>
      </div>

      {resourcesResult.unavailable ? (
        <AdminNotAvailable what="Resource library" />
      ) : (
        <ResourcesTable resources={rows} />
      )}
    </main>
  );
}
