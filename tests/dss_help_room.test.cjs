/**
 * DSS cohort Help Room (11 Dec 2026).
 * Emmanuel: "we can make a help room, where students can interact
 * and get help from their class mates in the same cohort".
 * Behavioural: cohort isolation, post/reply/answered flow, helpful
 * marking rules, report/moderation, rate limits, honest counts,
 * labelled DSS study prompt (never fake student posts).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const hr = require('../src/lib/dss/help-room.ts');

function fakeDb() {
  const profiles = {
    'user-a': { id: 'stu-a', userId: 'user-a', organizationId: 'org1' },
    'user-b': { id: 'stu-b', userId: 'user-b', organizationId: 'org1' },
    'user-c': { id: 'stu-c', userId: 'user-c', organizationId: 'org1' },
  };
  const enrollments = [
    { studentId: 'stu-a', cohortId: 'cohort-sprint', status: 'ACTIVE', cohort: { name: 'Sprint Open' }, course: { title: 'Career Sprint' } },
    { studentId: 'stu-b', cohortId: 'cohort-sprint', status: 'ACTIVE', cohort: { name: 'Sprint Open' }, course: { title: 'Career Sprint' } },
    { studentId: 'stu-c', cohortId: 'cohort-flagship', status: 'ACTIVE', cohort: { name: 'Flagship Open' }, course: { title: 'Flagship' } },
  ];
  const posts = []; const replies = []; const reports = [];
  let seq = 0;
  const match = (row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && 'not' in v) return row[k] !== v.not;
    if (v && typeof v === 'object' && 'gte' in v) return new Date(row[k]) >= v.gte;
    return row[k] === v;
  });
  return {
    _posts: posts, _replies: replies, _reports: reports,
    studentProfile: { findUnique: async ({ where }) => profiles[where.userId] || null },
    enrollment: { findMany: async ({ where }) => enrollments.filter((e) => e.studentId === where.studentId && e.status === where.status) },
    helpRoomPost: {
      findUnique: async ({ where }) => posts.find((p) => p.id === where.id) || null,
      findFirst: async ({ where }) => posts.find((p) => match(p, where)) || null,
      findMany: async ({ where }) => posts.filter((p) => match(p, where)).map((p) => ({ ...p, replies: replies.filter((r) => r.postId === p.id && r.status !== 'HIDDEN') })),
      create: async ({ data }) => { const row = { id: `post-${++seq}`, createdAt: new Date(), ...data }; posts.push(row); return row; },
      update: async ({ where, data }) => { const row = posts.find((p) => p.id === where.id); Object.assign(row, data); return row; },
      count: async ({ where }) => posts.filter((p) => match(p, where)).length,
    },
    helpRoomReply: {
      findUnique: async ({ where }) => { const r = replies.find((x) => x.id === where.id); return r ? { ...r, post: posts.find((p) => p.id === r.postId) } : null; },
      findMany: async ({ where }) => replies.filter((r) => match(r, where)),
      create: async ({ data }) => { const row = { id: `reply-${++seq}`, createdAt: new Date(), ...data }; replies.push(row); return row; },
      update: async ({ where, data }) => { const row = replies.find((r) => r.id === where.id); Object.assign(row, data); return row; },
      count: async ({ where }) => replies.filter((r) => match(r, where)).length,
    },
    helpRoomReport: {
      findMany: async ({ where }) => reports.filter((r) => match(r, where)),
      create: async ({ data }) => { const row = { id: `report-${++seq}`, createdAt: new Date(), ...data }; reports.push(row); return row; },
      update: async ({ where, data }) => { const row = reports.find((r) => r.id === where.id); Object.assign(row, data); return row; },
      count: async ({ where }) => reports.filter((r) => match(r, where)).length,
    },
  };
}

test('cohort isolation: flagship student cannot enter or post in sprint room', async () => {
  const db = fakeDb();
  await assert.rejects(() => hr.listRoomPosts(db, 'user-c', 'cohort-sprint'), /another class/);
  await assert.rejects(
    () => hr.createPost(db, 'user-c', 'cohort-sprint', { title: 'A clear question title', body: 'Enough detail here to pass.' }),
    /another class/,
  );
  const { rooms } = await hr.getStudentRooms(db, 'user-a');
  assert.equal(rooms.length, 1);
  assert.equal(rooms[0].cohortId, 'cohort-sprint');
});

test('post → reply → helpful → answered flow with honest helped count', async () => {
  const db = fakeDb();
  const post = await hr.createPost(db, 'user-a', 'cohort-sprint', {
    title: 'Buyer asks price too early — what do I say?',
    body: 'I tried asking one question back but they insisted. Where am I going wrong?',
  });
  const { reply, notifyStudentId } = await hr.createReply(db, 'user-b', post.id, {
    body: 'Acknowledge, then ask what problem they want solved first. Price makes sense after value.',
  });
  assert.equal(notifyStudentId, 'stu-a');
  await assert.rejects(() => hr.markHelpful(db, 'user-b', reply.id), /Only the student who asked/);
  await hr.markHelpful(db, 'user-a', reply.id);
  assert.equal(db._posts.find((p) => p.id === post.id).status, 'ANSWERED');
  assert.equal(await hr.helpedClassmatesCount(db, 'stu-b'), 1);
  assert.equal(await hr.helpedClassmatesCount(db, 'stu-a'), 0);
});

test('rate limit: sixth post in an hour is refused plainly', async () => {
  const db = fakeDb();
  for (let i = 0; i < hr.MAX_POSTS_PER_HOUR; i++) {
    await hr.createPost(db, 'user-a', 'cohort-sprint', { title: `Question number ${i} here`, body: 'Enough detail in this body text.' });
  }
  await assert.rejects(
    () => hr.createPost(db, 'user-a', 'cohort-sprint', { title: 'One question too many', body: 'Enough detail in this body text.' }),
    /posted a lot/,
  );
});

test('report → admin hide removes content and closes report', async () => {
  const db = fakeDb();
  const post = await hr.createPost(db, 'user-a', 'cohort-sprint', {
    title: 'Buy my course instead, cheap price', body: 'Selling something unrelated to the class here.',
  });
  const report = await hr.reportContent(db, 'user-b', { postId: post.id, reason: 'Selling in the room' });
  assert.equal(report.status, 'OPEN');
  await hr.adminModerate(db, { action: 'hide-post', postId: post.id, reportId: report.id });
  assert.equal(db._posts[0].status, 'HIDDEN');
  assert.equal(db._reports[0].status, 'ACTIONED');
  const { posts } = await hr.listRoomPosts(db, 'user-b', 'cohort-sprint');
  assert.ok(!posts.some((p) => p.id === post.id), 'hidden post must not list');
});

test('weekly study prompt is labelled DSS, seeded once, never a fake student', async () => {
  const db = fakeDb();
  const { posts } = await hr.listRoomPosts(db, 'user-a', 'cohort-sprint');
  const prompts = posts.filter((p) => p.kind === 'STUDY_PROMPT');
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].authorStudentId, null);
  assert.match(prompts[0].body, /From the DSS team/);
  await hr.listRoomPosts(db, 'user-a', 'cohort-sprint');
  assert.equal(db._posts.filter((p) => p.kind === 'STUDY_PROMPT').length, 1, 'prompt seeded once per week');
});

test('rules include academic honesty; surfaces are plain and wired', () => {
  assert.ok(hr.HELP_ROOM_RULES.some((r) => /scored drills/.test(r)));
  const page = read('src/app/dss/(trainee)/help-room/page.tsx');
  assert.match(page, /Ask your classmates/);
  const dash = read('src/app/dss/(trainee)/dashboard/page.tsx');
  assert.match(dash, /\/dss\/help-room/);
  const migration = read('prisma/migrations/20261211_dss_help_room/migration.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS "HelpRoomPost"/);
});
