/**
 * DSS cohort Help Room (11 Dec 2026).
 * Emmanuel: "If possible, we can make a help room, where students can
 * interact and get help from their class mates in the same cohort,
 * they can study together etc".
 *
 * One room per cohort (cohorts are per-course open cohorts today, so
 * in practice Sprint students share a room and Flagship students share
 * a room; when dated cohorts exist, rooms follow them automatically).
 * Students only ever see their own cohort's room — isolation is
 * enforced here in the service layer, never in the UI alone.
 *
 * Safety is non-negotiable: report on every post/reply, admin
 * hide/remove, rate limits, plain-text only (no raw HTML ever
 * rendered), and community rules shown on entry — including the
 * academic-honesty rule: help classmates learn, never hand over
 * answers for scored work.
 *
 * No invented activity: the only system posts are clearly-labelled
 * DSS study prompts generated from the curriculum. Never fake
 * student posts.
 */

export class HelpRoomError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'HelpRoomError';
    this.code = code;
  }
}

export const HELP_ROOM_RULES = [
  'Be kind. Everyone here is learning, including you.',
  'Ask clear questions: say what you tried and where you got stuck.',
  'Help classmates learn — explain the idea, do not hand over answers for scored drills or exams. That protects their certificate and yours.',
  'No selling, no adverts, no spam.',
  'Do not share phone numbers, bank details or other personal contact details in the room.',
  'If something feels wrong, tap Report. The DSS team will look at it.',
] as const;

export const POST_KINDS = ['QUESTION', 'STUDY_PROMPT'] as const;
export const POST_STATUSES = ['OPEN', 'ANSWERED', 'HIDDEN'] as const;
export const MAX_POSTS_PER_HOUR = 5;
export const MAX_REPLIES_PER_HOUR = 20;
export const MAX_TITLE_LENGTH = 140;
export const MAX_BODY_LENGTH = 2000;

export type HelpRoomDb = {
  studentProfile: { findUnique: (a: any) => Promise<any> };
  enrollment: { findMany: (a: any) => Promise<any[]> };
  helpRoomPost: {
    findUnique: (a: any) => Promise<any>;
    findMany: (a: any) => Promise<any[]>;
    findFirst: (a: any) => Promise<any>;
    create: (a: any) => Promise<any>;
    update: (a: any) => Promise<any>;
    count: (a: any) => Promise<number>;
  };
  helpRoomReply: {
    findUnique: (a: any) => Promise<any>;
    findMany: (a: any) => Promise<any[]>;
    create: (a: any) => Promise<any>;
    update: (a: any) => Promise<any>;
    count: (a: any) => Promise<number>;
  };
  helpRoomReport: {
    findMany: (a: any) => Promise<any[]>;
    create: (a: any) => Promise<any>;
    update: (a: any) => Promise<any>;
    count: (a: any) => Promise<number>;
  };
};

function cleanText(value: unknown, max: number): string {
  return String(value ?? '').replace(/\s+\n/g, '\n').trim().slice(0, max);
}

/** Rooms a student belongs to: one per active enrolment cohort. */
export async function getStudentRooms(db: HelpRoomDb, userId: string) {
  const profile = await db.studentProfile.findUnique({ where: { userId } });
  if (!profile) return { profile: null, rooms: [] as any[] };
  const enrollments = await db.enrollment.findMany({
    where: { studentId: profile.id, status: 'ACTIVE' },
    include: { cohort: true, course: true },
    orderBy: { enrolledAt: 'asc' },
  });
  const seen = new Set<string>();
  const rooms: any[] = [];
  for (const e of enrollments) {
    if (!e.cohortId || seen.has(e.cohortId)) continue;
    seen.add(e.cohortId);
    rooms.push({
      cohortId: e.cohortId,
      cohortName: e.cohort?.name || 'Your class',
      courseTitle: e.course?.title || null,
      organizationId: profile.organizationId,
    });
  }
  return { profile, rooms };
}

async function requireMembership(db: HelpRoomDb, userId: string, cohortId: string) {
  const { profile, rooms } = await getStudentRooms(db, userId);
  if (!profile) throw new HelpRoomError('NO_PROFILE', 'We could not find your student record. Please sign in again.');
  const room = rooms.find((r) => r.cohortId === cohortId);
  if (!room) throw new HelpRoomError('NOT_YOUR_ROOM', 'This room is for another class. Open your own help room from your dashboard.');
  return { profile, room };
}

/** Weekly study prompt from the curriculum — labelled DSS, never a fake student. */
export function weeklyPromptFor(date = new Date()): { title: string; body: string; promptKey: string } {
  const topics = [
    'Answering a new client enquiry fast and clearly',
    'Asking good questions before you pitch anything',
    'Handling “it is too expensive” without arguing',
    'Writing clear notes after a sales chat',
    'Following up without sounding desperate',
    'Explaining an offer honestly — no invented promises',
    'Booking the meeting: giving two clear time options',
    'What to do when a prospect goes quiet',
  ];
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.floor((date.getTime() - start) / (7 * 24 * 3600 * 1000));
  const topic = topics[week % topics.length];
  return {
    promptKey: `${date.getUTCFullYear()}-W${week}`,
    title: `Study together this week: ${topic}`,
    body: `From the DSS team: share one thing you learned about ${topic.toLowerCase()}, or ask your classmates the question you are stuck on. Explaining it to someone else is how it sticks.`,
  };
}

export async function ensureWeeklyPrompt(db: HelpRoomDb, room: any, date = new Date()) {
  const prompt = weeklyPromptFor(date);
  const existing = await db.helpRoomPost.findFirst({
    where: { cohortId: room.cohortId, kind: 'STUDY_PROMPT', promptKey: prompt.promptKey },
  });
  if (existing) return existing;
  return db.helpRoomPost.create({
    data: {
      organizationId: room.organizationId,
      cohortId: room.cohortId,
      authorStudentId: null,
      kind: 'STUDY_PROMPT',
      promptKey: prompt.promptKey,
      title: prompt.title,
      body: prompt.body,
      status: 'OPEN',
    },
  });
}

export async function listRoomPosts(db: HelpRoomDb, userId: string, cohortId: string) {
  const { profile, room } = await requireMembership(db, userId, cohortId);
  await ensureWeeklyPrompt(db, room).catch(() => null);
  const posts = await db.helpRoomPost.findMany({
    where: { cohortId, status: { not: 'HIDDEN' } },
    include: {
      author: { include: { user: { select: { name: true } } } },
      replies: {
        where: { status: { not: 'HIDDEN' } },
        include: { author: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: [{ kind: 'desc' }, { createdAt: 'desc' }],
    take: 50,
  });
  return { profile, room, posts };
}

export async function createPost(db: HelpRoomDb, userId: string, cohortId: string, input: { title?: string; body?: string }) {
  const { profile, room } = await requireMembership(db, userId, cohortId);
  const title = cleanText(input.title, MAX_TITLE_LENGTH);
  const body = cleanText(input.body, MAX_BODY_LENGTH);
  if (title.length < 8) throw new HelpRoomError('TITLE_TOO_SHORT', 'Give your question a clear title (at least 8 characters) so classmates know how to help.');
  if (body.length < 10) throw new HelpRoomError('BODY_TOO_SHORT', 'Add a little more detail: what did you try, and where exactly are you stuck?');
  const since = new Date(Date.now() - 3600 * 1000);
  const recent = await db.helpRoomPost.count({ where: { authorStudentId: profile.id, createdAt: { gte: since } } });
  if (recent >= MAX_POSTS_PER_HOUR) throw new HelpRoomError('RATE_LIMIT', 'You have posted a lot in the last hour. Give classmates time to reply, then post again.');
  return db.helpRoomPost.create({
    data: { organizationId: room.organizationId, cohortId, authorStudentId: profile.id, kind: 'QUESTION', title, body, status: 'OPEN' },
  });
}

async function loadVisiblePost(db: HelpRoomDb, postId: string) {
  const post = await db.helpRoomPost.findUnique({ where: { id: postId } });
  if (!post || post.status === 'HIDDEN') throw new HelpRoomError('NOT_FOUND', 'That post is no longer available.');
  return post;
}

export async function createReply(db: HelpRoomDb, userId: string, postId: string, input: { body?: string }) {
  const post = await loadVisiblePost(db, postId);
  const { profile } = await requireMembership(db, userId, post.cohortId);
  const body = cleanText(input.body, MAX_BODY_LENGTH);
  if (body.length < 2) throw new HelpRoomError('BODY_TOO_SHORT', 'Write your reply first, then tap Post reply.');
  const since = new Date(Date.now() - 3600 * 1000);
  const recent = await db.helpRoomReply.count({ where: { authorStudentId: profile.id, createdAt: { gte: since } } });
  if (recent >= MAX_REPLIES_PER_HOUR) throw new HelpRoomError('RATE_LIMIT', 'You have replied a lot in the last hour. Take a breath — the room will still be here.');
  const reply = await db.helpRoomReply.create({
    data: { postId, authorStudentId: profile.id, body, status: 'VISIBLE', helpful: false },
  });
  return { reply, notifyStudentId: post.authorStudentId && post.authorStudentId !== profile.id ? post.authorStudentId : null };
}

/** Poster (or admin via flag) marks a reply helpful; post becomes ANSWERED. */
export async function markHelpful(db: HelpRoomDb, userId: string, replyId: string, opts: { isAdmin?: boolean } = {}) {
  const reply = await db.helpRoomReply.findUnique({ where: { id: replyId }, include: { post: true } });
  if (!reply || reply.status === 'HIDDEN' || !reply.post || reply.post.status === 'HIDDEN') {
    throw new HelpRoomError('NOT_FOUND', 'That reply is no longer available.');
  }
  if (!opts.isAdmin) {
    const { profile } = await requireMembership(db, userId, reply.post.cohortId);
    if (reply.post.authorStudentId !== profile.id) {
      throw new HelpRoomError('ONLY_POSTER', 'Only the student who asked can mark a reply as the helpful answer.');
    }
    if (reply.authorStudentId === profile.id) {
      throw new HelpRoomError('OWN_REPLY', 'You cannot mark your own reply as the helpful answer.');
    }
  }
  const updated = await db.helpRoomReply.update({ where: { id: replyId }, data: { helpful: true } });
  await db.helpRoomPost.update({ where: { id: reply.postId }, data: { status: 'ANSWERED' } });
  return updated;
}

export async function markAnswered(db: HelpRoomDb, userId: string, postId: string) {
  const post = await loadVisiblePost(db, postId);
  const { profile } = await requireMembership(db, userId, post.cohortId);
  if (post.authorStudentId !== profile.id) throw new HelpRoomError('ONLY_POSTER', 'Only the student who asked can mark this answered.');
  return db.helpRoomPost.update({ where: { id: postId }, data: { status: 'ANSWERED' } });
}

export async function reportContent(
  db: HelpRoomDb, userId: string,
  input: { postId?: string; replyId?: string; reason?: string },
) {
  let cohortId: string | null = null;
  if (input.postId) cohortId = (await loadVisiblePost(db, input.postId)).cohortId;
  if (input.replyId) {
    const reply = await db.helpRoomReply.findUnique({ where: { id: input.replyId }, include: { post: true } });
    if (!reply || !reply.post) throw new HelpRoomError('NOT_FOUND', 'That reply is no longer available.');
    cohortId = reply.post.cohortId;
  }
  if (!cohortId) throw new HelpRoomError('NOT_FOUND', 'Nothing to report.');
  const { profile } = await requireMembership(db, userId, cohortId);
  return db.helpRoomReport.create({
    data: {
      postId: input.postId || null,
      replyId: input.replyId || null,
      reporterStudentId: profile.id,
      reason: cleanText(input.reason, 500) || 'Reported from the help room',
      status: 'OPEN',
    },
  });
}

/** Honest peer-help count: replies marked helpful by the asker. */
export async function helpedClassmatesCount(db: HelpRoomDb, studentProfileId: string): Promise<number> {
  return db.helpRoomReply.count({ where: { authorStudentId: studentProfileId, helpful: true, status: { not: 'HIDDEN' } } });
}

/* ---------------- Admin moderation ---------------- */

export async function adminListReports(db: HelpRoomDb, organizationId: string) {
  return db.helpRoomReport.findMany({
    where: { status: 'OPEN' },
    include: {
      post: { select: { id: true, title: true, body: true, cohortId: true, organizationId: true, status: true } },
      reply: { select: { id: true, body: true, status: true, postId: true } },
      reporter: { include: { user: { select: { name: true } } } },
    },
    orderBy: { createdAt: 'asc' },
    take: 100,
  }).then((rows: any[]) => rows.filter((r) => !r.post || r.post.organizationId === organizationId));
}

export async function adminModerate(
  db: HelpRoomDb,
  input: { action: 'hide-post' | 'hide-reply' | 'dismiss-report'; postId?: string; replyId?: string; reportId?: string },
) {
  if (input.action === 'hide-post' && input.postId) {
    await db.helpRoomPost.update({ where: { id: input.postId }, data: { status: 'HIDDEN' } });
  }
  if (input.action === 'hide-reply' && input.replyId) {
    await db.helpRoomReply.update({ where: { id: input.replyId }, data: { status: 'HIDDEN', helpful: false } });
  }
  if (input.reportId) {
    await db.helpRoomReport.update({
      where: { id: input.reportId },
      data: { status: input.action === 'dismiss-report' ? 'DISMISSED' : 'ACTIONED' },
    });
  }
  return { ok: true };
}

export async function adminHelpRoomStats(db: HelpRoomDb, organizationId: string) {
  const [openReports, postsThisWeek] = await Promise.all([
    db.helpRoomReport.count({ where: { status: 'OPEN' } }).catch(() => 0),
    db.helpRoomPost.count({
      where: { organizationId, kind: 'QUESTION', createdAt: { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) } },
    }).catch(() => 0),
  ]);
  return { openReports, postsThisWeek };
}
