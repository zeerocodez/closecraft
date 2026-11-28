// Phase W-1 (fulfilment automation): paid package services arrive on
// the workforce board as ready-to-assign tasks, the concierge
// assignment SLA is monitored on a schedule instead of by hand, and
// the four silent job events (partner assigned, staff assigned, task
// submitted, milestone submitted) now notify the person who needs to
// act. Pins the wiring so none of it silently unwires.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('delivery tasks auto-create from the service checklist, idempotently', () => {
  const text = read('src/lib/services/deliveryTasks.ts');
  assert.ok(text.includes('ensureDeliveryTasksForClientService'));
  assert.ok(text.includes('serviceDeliveryTask.count'), 'must check for existing tasks first');
  assert.ok(text.includes('serviceDeliveryTask.createMany'));
  assert.ok(text.includes("status: 'TODO'"), 'tasks start unassigned on the board');
});

test('the Bachs webhook creates tasks on both service-activation paths', () => {
  const text = read('src/lib/payments/bachs.ts');
  assert.ok(text.includes('ensureDeliveryTasksForClientService'));
  assert.ok(text.includes('activatedServiceId'), 'both the update and create paths must feed the helper');
});

test('manual admin activation creates the tasks too', () => {
  const text = read('src/app/(saas)/admin/actions.ts');
  assert.ok(text.includes("status === 'ACTIVE'"));
  assert.ok(text.includes('ensureDeliveryTasksForClientService'));
});

test('the assignment SLA monitor runs on a schedule and is registered', () => {
  const cron = read('src/lib/inngest/cron.ts');
  assert.ok(cron.includes('fulfilmentSlaMonitor'));
  assert.ok(cron.includes('*/15 * * * *'), 'SLA is 30 minutes; the monitor must run inside that window');
  assert.ok(cron.includes('monitorProjectRequestSlas'));
  const route = read('src/app/api/inngest/route.ts');
  assert.ok(route.includes('fulfilmentSlaMonitor'), 'the function must be in the serve list');
});

test('job-event notifications exist for all four silent events and are best-effort', () => {
  const text = read('src/lib/notifications/jobEvents.ts');
  for (const fn of ['notifyPartnerAssigned', 'notifyStaffTaskAssigned', 'notifyClientTaskSubmitted', 'notifyClientMilestoneSubmitted']) {
    assert.ok(text.includes(`export async function ${fn}`), `missing ${fn}`);
  }
  assert.ok(text.includes('sendTransactionalEmail'));
  assert.ok(text.includes('catch'), 'a mail failure must never fail the job event');
});

test('assignment and submission sites fire their notifications', () => {
  assert.ok(read('src/lib/growth/matching.ts').includes('notifyPartnerAssigned'));
  assert.ok(read('src/lib/growth/milestones.ts').includes('notifyClientMilestoneSubmitted'));
  const actions = read('src/app/(saas)/operator/workforceActions.ts');
  assert.ok(actions.includes('notifyStaffTaskAssigned'));
  assert.ok(actions.includes('notifyClientTaskSubmitted'));
  assert.ok(actions.includes('isInReview'), 'the client notification must fire on submission, not every status change');
  assert.ok(read('src/app/api/workforce/tasks/route.ts').includes('notifyStaffTaskAssigned'));
});
