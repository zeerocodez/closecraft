import React from 'react';
import Link from 'next/link';
import { HeartHandshake } from 'lucide-react';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { redirect } from 'next/navigation';
import {
  getStudentRooms, listRoomPosts, helpedClassmatesCount,
  HELP_ROOM_RULES, type HelpRoomDb,
} from '@/lib/dss/help-room';
import HelpRoomClient from './HelpRoomClient';

/**
 * Cohort Help Room (11 Dec 2026): students ask classmates in their
 * own cohort, study together, and help each other finish. Peer
 * accountability is a completion mechanic toward the 80% target.
 */
export default async function HelpRoomPage({ searchParams }: { searchParams?: Promise<{ room?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  const params = (await searchParams) || {};
  const hrDb = db as unknown as HelpRoomDb;

  let rooms: any[] = [];
  let profile: any = null;
  let posts: any[] = [];
  let helped = 0;
  let loadError = false;
  try {
    const result = await getStudentRooms(hrDb, session.user.id);
    profile = result.profile;
    rooms = result.rooms;
    const active = rooms.find((r) => r.cohortId === params.room) || rooms[0];
    if (active && profile) {
      const listed = await listRoomPosts(hrDb, session.user.id, active.cohortId);
      posts = listed.posts;
      helped = await helpedClassmatesCount(hrDb, profile.id).catch(() => 0);
    }
  } catch (err) {
    console.error('[help-room page]', err);
    loadError = true;
  }

  const active = rooms.find((r) => r.cohortId === params.room) || rooms[0];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-28 sm:px-6 sm:py-12">
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-student-blue">
        <HeartHandshake size={16} /> Help room
      </p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-student-navy sm:text-4xl">
        Ask your classmates
      </h1>
      <p className="mt-2 text-base text-student-muted">
        You are not learning alone. Ask questions, study together, and help each other finish.
        {helped > 0 && <> You have helped classmates <strong className="text-student-navy">{helped} {helped === 1 ? 'time' : 'times'}</strong> so far.</>}
      </p>

      {loadError && (
        <section className="mt-8 rounded-2xl border border-student-line bg-student-surface p-6">
          <h2 className="text-lg font-extrabold text-student-navy">The help room could not load</h2>
          <p className="mt-1 text-sm text-student-muted">
            Nothing is lost. Refresh this page, or go back to your dashboard and try again in a moment.
          </p>
          <Link href="/dss/dashboard" className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-student-navy px-5 text-sm font-extrabold text-white">
            Back to my dashboard
          </Link>
        </section>
      )}

      {!loadError && rooms.length === 0 && (
        <section className="mt-8 rounded-2xl border border-student-line bg-student-surface p-6">
          <h2 className="text-lg font-extrabold text-student-navy">Your help room opens when you enrol</h2>
          <p className="mt-1 text-sm text-student-muted">
            Each class has its own room. Once your enrolment is active, your classmates will be here.
          </p>
          <Link href="/dss/dashboard" className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-student-navy px-5 text-sm font-extrabold text-white">
            Back to my dashboard
          </Link>
        </section>
      )}

      {!loadError && active && profile && (
        <>
          {rooms.length > 1 && (
            <nav aria-label="Your help rooms" className="mt-6 flex flex-wrap gap-2">
              {rooms.map((room) => (
                <Link key={room.cohortId} href={`/dss/help-room?room=${room.cohortId}`}
                  className={`inline-flex min-h-[48px] items-center rounded-xl px-4 text-sm font-extrabold ${room.cohortId === active.cohortId ? 'bg-student-navy text-white' : 'border border-student-line bg-student-surface text-student-navy'}`}>
                  {room.courseTitle || room.cohortName}
                </Link>
              ))}
            </nav>
          )}
          <p className="mt-4 text-sm font-semibold text-student-muted">
            Room: {active.courseTitle ? `${active.courseTitle} · ` : ''}{active.cohortName} — only your class can see this room.
          </p>
          <div className="mt-4">
            <HelpRoomClient
              cohortId={active.cohortId}
              myStudentId={profile.id}
              rules={[...HELP_ROOM_RULES]}
              posts={posts.map((p: any) => ({
                id: p.id, kind: p.kind, title: p.title, body: p.body, status: p.status,
                authorName: p.author?.user?.name || null,
                authorStudentId: p.authorStudentId,
                createdAt: new Date(p.createdAt).toISOString(),
                replies: (p.replies || []).map((r: any) => ({
                  id: r.id, body: r.body, helpful: Boolean(r.helpful),
                  authorName: r.author?.user?.name || 'A classmate',
                  authorStudentId: r.authorStudentId,
                  createdAt: new Date(r.createdAt).toISOString(),
                })),
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}
