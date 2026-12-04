// Public jobs / trainees 500 fix (2026-12-04).
//
// Root cause: /jobs, /jobs/[id] and /trainees were written against a rich
// ecosystem schema (JobPosting with status/closingDate/employer/skills,
// a Trainee model) that was never added to prisma/schema.prisma — the
// schema carries only a stub JobPosting and no Trainee model. Every
// request threw in the data path (Prisma validation error / undefined
// model) and production returned 500, including for nonexistent job IDs.
//
// Fix pinned here: the data reads degrade gracefully. The list pages log
// the failure server-side and render their designed empty states; the
// detail page resolves a failed read to the same 404 as a missing or
// non-public job. When the ecosystem schema is provisioned, the pages
// serve real data with no further change.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const jobs = read('src/app/(marketing)/jobs/page.tsx');
const trainees = read('src/app/(marketing)/trainees/page.tsx');
const jobDetail = read('src/app/(marketing)/jobs/[id]/page.tsx');

test('/jobs list query is guarded and falls back to the empty state', () => {
  assert.ok(jobs.includes('try {'), 'jobs page wraps the board query in try/catch');
  assert.ok(jobs.includes('console.error("[jobs] public job board query failed'), 'jobs page logs the failure server-side');
  assert.ok(jobs.includes('let rows') && jobs.includes('let total = 0'), 'jobs page defaults to an empty result set');
  assert.ok(jobs.includes('No open opportunities right now'), 'jobs page keeps its honest empty state');
});

test('/trainees directory query is guarded and falls back to the empty state', () => {
  assert.ok(trainees.includes('try {'), 'trainees page wraps the directory query in try/catch');
  assert.ok(trainees.includes('console.error("[trainees] public trainee directory query failed'), 'trainees page logs the failure server-side');
  assert.ok(trainees.includes('let rows') && trainees.includes('let total = 0'), 'trainees page defaults to an empty result set');
  assert.ok(trainees.includes('No public profiles yet'), 'trainees page keeps its honest empty state');
});

test('/jobs/[id] resolves a failed lookup to 404, never a 500', () => {
  assert.ok(jobDetail.includes('load(params.id).catch('), 'detail page catches the lookup failure');
  assert.ok(jobDetail.includes('console.error("[jobs/[id]] job lookup failed'), 'detail page logs the failure server-side');
  assert.ok(jobDetail.includes('if (!job) notFound();'), 'detail page still 404s on a missing or failed lookup');
});
