// Phase W-4 (unified client jobs view + quality record): a client
// sees every job they have with CloseCraft — package services,
// concierge projects and sales pilots — in one org-scoped list with
// progress counted from the real deliverable records, plus an
// optional 1-5 quality rating captured at the two client approval
// points (task approval, milestone sign-off) and surfaced back to
// the worker in /work. Approval without a rating is byte-for-byte
// the old behaviour, and no client surface may ever see worker pay.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('deliverable review schema: one review per deliverable, worker snapshot, no money fields', () => {
  const schema = read('prisma/schema.prisma');
  const start = schema.indexOf('model DeliverableReview');
  assert.ok(start > -1, 'DeliverableReview model exists');
  const block = schema.slice(start, schema.indexOf('\n}', start));
  assert.ok(block.includes('@@unique([sourceType, sourceId])'), 'one review per deliverable');
  assert.ok(block.includes('rating                Int'), 'rating is a whole-number 1-5 at the app layer');
  assert.ok(block.includes('staffProfileId'), 'staff worker snapshot');
  assert.ok(block.includes('professionalProfileId'), 'professional worker snapshot');
  assert.ok(block.includes('reviewerUserId'), 'the client reviewer is recorded');
  assert.ok(!/^\s+(workerRate|amount|rate)\s+/m.test(block), 'the quality record carries no money fields');

  const migration = read('prisma/migrations/20261128_add_deliverable_reviews/migration.sql');
  assert.ok(migration.includes('CREATE TABLE IF NOT EXISTS "DeliverableReview"'), 'migration creates the table idempotently');
  assert.ok(migration.includes('CREATE UNIQUE INDEX IF NOT EXISTS "DeliverableReview_sourceType_sourceId_key"'));
  assert.ok(migration.includes('EXCEPTION WHEN duplicate_object THEN NULL'), 'foreign keys are guarded for re-runs');
});

test('client jobs view is fed only by session-org queries across all three tracks', () => {
  const page = read('src/app/(saas)/services/page.tsx');
  assert.ok(page.includes('const organizationId = (session as any)?.organizationId'), 'org comes from the session');
  assert.ok(page.includes('db.clientService.findMany({\n    where: { organizationId }'), 'package services are org-scoped');
  assert.ok(page.includes('db.projectRequest.findMany({\n    where: { organizationId }'), 'concierge projects are org-scoped');
  assert.ok(page.includes('db.pilotEngagement.findMany({\n    where: { organizationId }'), 'sales pilots are org-scoped and included');
  assert.ok(page.includes('buildClientJobs({'), 'the page assembles the unified view');
  assert.ok(page.includes('getReviewsForOrganization(organizationId)'), 'reviews read for the same session org');
  const lib = read('src/lib/services/deliverableReviews.ts');
  assert.ok(lib.includes('where: { organizationId }'), 'review reads are org-scoped');
});

test('progress is counted from real deliverable records, never the stored display percent', () => {
  const lib = read('src/lib/services/clientJobs.ts');
  const serviceInput = lib.slice(
    lib.indexOf('interface ClientJobServiceInput'),
    lib.indexOf('interface ClientJobProjectInput')
  );
  assert.ok(!serviceInput.includes('progressPercent'), 'the builder input carries no stored display percent to read');
  assert.ok(lib.includes('percent(completed, tasks.length)'), 'package percent is computed from counted tasks');
  assert.ok(lib.includes('percent(approved, milestones.length)'), 'concierge percent is computed from counted milestones');
  assert.ok(lib.includes("t.status === 'COMPLETED'"), 'package progress counts completed tasks');
  assert.ok(lib.includes("m.status === 'APPROVED' || m.clientApproved"), 'concierge progress counts approved milestones');
  assert.ok(lib.includes('pilot.usedCapacity'), 'pilot progress is real capacity used of agreed');
  assert.ok(lib.includes("t.status === 'COMPLETED' && !t.clientApproved"), 'attention = deliverables awaiting client approval');
  assert.ok(lib.includes("m.status === 'SUBMITTED'"), 'attention = milestones awaiting sign-off');
  assert.ok(lib.includes("href: '/sales-support'"), 'pilots link into their existing home');
  assert.ok(lib.includes('`/growth/projects/${project.reference}`'), 'projects link into the existing workspace');
});

test('review capture is wired into BOTH client approval points, after the approval work', () => {
  const actions = read('src/app/(saas)/operator/workforceActions.ts');
  assert.ok(actions.includes('recordDeliverableReviewForTask(task.id, {'), 'task approvals can record a review');
  assert.ok(actions.includes('isApproval && data.isClientApproval'), 'only CLIENT task approvals record a quality signal');
  assert.ok(actions.includes('rating?: number'), 'the task action accepts an optional rating');
  assert.ok(
    actions.indexOf('recordDeliverableReviewForTask(task.id, {') >
      actions.indexOf('generateWorkerPayableForTask(task.id)'),
    'review capture happens after approval + payable generation'
  );

  const milestones = read('src/lib/growth/milestones.ts');
  assert.ok(milestones.includes('recordDeliverableReviewForMilestone(milestoneId, {'), 'milestone sign-off can record a review');
  assert.ok(
    milestones.indexOf('recordDeliverableReviewForMilestone(milestoneId, {') >
      milestones.indexOf('generateWorkerPayableForMilestone(milestoneId)'),
    'milestone review capture happens after approval + payable generation'
  );
  const route = read('src/app/api/growth/milestones/[id]/route.ts');
  assert.ok(route.includes('rating') && route.includes('reviewComment'), 'the sign-off route passes the optional rating through');
});

test('the rating is optional: no rating, no record, approval untouched', () => {
  const lib = read('src/lib/services/deliverableReviews.ts');
  assert.ok(lib.includes("return { recorded: false, reason: 'no-rating' }"), 'a missing rating records nothing');
  assert.ok(lib.includes("return { recorded: false, reason: 'invalid-rating' }"), 'an out-of-range rating records nothing');
  assert.ok(lib.includes('value < 1 || value > 5'), 'ratings are validated to 1-5');
  assert.ok(lib.includes("reason: 'unavailable'"), 'a missing table degrades instead of throwing');
  assert.ok(lib.includes('console.warn'), 'capture failures are logged, never raised into the approval');

  const client = read('src/app/(saas)/services/ServicesClient.tsx');
  assert.ok(client.includes('Approve without rating'), 'the client can always approve without rating');
  const tracker = read('src/components/growth/GrowthMilestonesTracker.tsx');
  assert.ok(tracker.includes("rating: action === 'APPROVE' ? ratings[milestoneId] : undefined"), 'sign-off sends a rating only when one was picked');
});

test('one review per deliverable: re-approval updates the existing record', () => {
  const lib = read('src/lib/services/deliverableReviews.ts');
  assert.ok(lib.includes('reviews().upsert({'), 'capture upserts');
  assert.ok(
    lib.includes('where: { sourceType_sourceId: { sourceType: data.sourceType, sourceId: data.sourceId } }'),
    'the upsert key is the deliverable identity'
  );
  assert.ok(lib.includes("workerType: task.assignedStaffId ? 'STAFF' : null"), 'task reviews snapshot the staff assignee');
  assert.ok(
    lib.includes('assignedPartnerId ?? milestone.projectRequest.assignedPartnerId'),
    'milestone reviews snapshot the milestone assignee, falling back to the project partner (the W-2 payable rule)'
  );
});

test('the worker sees only their own quality record in /work', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes('deliverableReviews()'), 'worker home reads the quality record');
  const reviewsBlock = lib.slice(lib.indexOf('deliverableReviews()'));
  assert.ok(reviewsBlock.includes('staffProfileId: staff.id'), 'staff reviews scoped to own profile');
  assert.ok(reviewsBlock.includes('professionalProfileId: professional.id'), 'professional reviews scoped to own profile');
  assert.ok(reviewsBlock.includes('.catch(() => [])'), 'feedback degrades to empty before the W-4 migration');

  const page = read('src/app/(saas)/work/page.tsx');
  assert.ok(page.includes('summarizeWorkerReviews('), 'the aggregate is computed from the real records');
  const reviewsLib = read('src/lib/services/deliverableReviews.ts');
  assert.ok(reviewsLib.includes('count > 0') && reviewsLib.includes(': null'), 'no reviews means no average — never a placeholder number');

  const client = read('src/components/worker/WorkerHomeClient.tsx');
  assert.ok(client.includes('Client feedback'), 'the feedback section renders in the worker home');
  assert.ok(client.includes('reviewSummary.average'), 'the worker sees their real average');
});

test('no client-facing W-4 surface exposes worker rates or payables', () => {
  const surfaces = [
    'src/lib/services/clientJobs.ts',
    'src/components/services/ClientJobsSection.tsx',
  ];
  for (const surface of surfaces) {
    const source = read(surface);
    assert.ok(!source.includes('workerRate'), `${surface} must not reference worker rates`);
    assert.ok(!source.includes('WorkerPayable') && !source.includes('workerPayable'), `${surface} must not reference worker payables`);
  }
  const section = read('src/components/services/ClientJobsSection.tsx');
  assert.ok(section.includes('Your rating for'), 'the client sees the review THEY gave');
  const jobs = read('src/lib/services/clientJobs.ts');
  assert.ok(jobs.includes("kind: 'PILOT'") && jobs.includes("kind: 'PACKAGE'") && jobs.includes("kind: 'CONCIERGE'"), 'all three tracks appear as jobs');
});

test('client jobs section renders in the services ACTIVE tab with an honest empty state', () => {
  const client = read('src/app/(saas)/services/ServicesClient.tsx');
  assert.ok(client.includes('<ClientJobsSection jobs={clientJobs} />'), 'the unified view is on the client home');
  assert.ok(client.includes('clientJobs.length > 0'), 'a pilot-only client still lands on the jobs tab');
  const section = read('src/components/services/ClientJobsSection.tsx');
  assert.ok(section.includes('No jobs yet'), 'honest empty state when the org has no jobs');
  assert.ok(section.includes('your attention'), 'attention roll-up is surfaced');
  assert.ok(client.includes('id={`service-${service.id}`}'), 'package job links anchor to the service card below');
});
