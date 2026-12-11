import React from 'react';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { redirect } from 'next/navigation';
import { requireDssAdmin } from '@/lib/dss/admin-guard';
import { adminListReports, adminHelpRoomStats, type HelpRoomDb } from '@/lib/dss/help-room';
import HelpRoomModeration from './HelpRoomModeration';

/**
 * Help Room moderation (11 Dec 2026): reports awaiting action,
 * hide post/reply, dismiss. Students report; admin decides.
 */
export default async function DSSAdminHelpRoomPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const admin = await requireDssAdmin();

  let reports: any[] = [];
  let stats = { openReports: 0, postsThisWeek: 0 };
  let loadError = false;
  if (admin) {
    try {
      reports = await adminListReports(db as unknown as HelpRoomDb, admin.organizationId);
      stats = await adminHelpRoomStats(db as unknown as HelpRoomDb, admin.organizationId);
    } catch (err) {
      console.error('[admin help-room page]', err);
      loadError = true;
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <p className="text-xs font-extrabold uppercase tracking-widest text-[#036DFF]">Help room · Moderation</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0A2E6E] sm:text-4xl">
        Keep the class help room safe
      </h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-on-surface-variant">
        Students report posts or replies that break the room rules. Your next step: review each
        report below — hide the content if it breaks the rules, or dismiss the report if it does not.
      </p>

      {!admin && (
        <p className="mt-8 rounded-2xl bg-[#F7FAFF] p-5 font-semibold text-[#0A2E6E]">
          This page is for DSS admins only.
        </p>
      )}
      {admin && loadError && (
        <p className="mt-8 rounded-2xl bg-[#F7FAFF] p-5 font-semibold text-[#0A2E6E]">
          Reports could not load. If the help-room tables were just added, run the migration SQL, then refresh.
        </p>
      )}
      {admin && !loadError && (
        <>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-3xl bg-gradient-to-br from-[#92400E] to-[#B45309] p-5 text-white shadow-lg shadow-amber-900/20">
              <p className="text-4xl font-extrabold">{stats.openReports}</p>
              <p className="text-sm font-semibold">Reports waiting for your decision</p>
            </div>
            <div className="rounded-3xl bg-gradient-to-br from-[#0A2E6E] to-[#036DFF] p-5 text-white shadow-lg shadow-blue-900/20">
              <p className="text-4xl font-extrabold">{stats.postsThisWeek}</p>
              <p className="text-sm font-semibold">Student questions posted in the last 7 days</p>
            </div>
          </div>
          <div className="mt-6">
            <HelpRoomModeration reports={reports.map((r: any) => ({
              id: r.id,
              reason: r.reason,
              reporterName: r.reporter?.user?.name || 'A student',
              postId: r.postId, replyId: r.replyId,
              postTitle: r.post?.title || null,
              content: r.reply?.body || r.post?.body || '',
              createdAt: new Date(r.createdAt).toISOString(),
            }))} />
          </div>
        </>
      )}
    </div>
  );
}
