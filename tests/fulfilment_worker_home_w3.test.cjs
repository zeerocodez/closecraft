// Phase W-3 (unified worker home + claim board): a signed-in worker
// with a StaffProfile and/or a ProfessionalProfile sees everything
// that is theirs — tasks, projects, milestones, pay — plus the
// unassigned work they may claim. Claims are race-safe conditional
// updates that snapshot the worker rate the W-2 way; operators keep
// their existing assign/override power untouched.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('worker home resolves both profiles from the signed-in user id only', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes('export async function getWorkerHomeData(userId: string)'));
  assert.ok(lib.includes('db.staffProfile.findUnique({ where: { userId } })'), 'staff profile comes from the session user');
  assert.ok(lib.includes('db.professionalProfile.findUnique({ where: { userId } })'), 'professional profile comes from the session user');
  const page = read('src/app/(saas)/work/page.tsx');
  assert.ok(page.includes('getWorkerHomeData(session.user.id)'), 'the page passes only the session user id');
  assert.ok(page.includes("if (!session?.user?.id) redirect('/login')"));
});

test('every worker-home list is scoped to the caller\u2019s own profiles', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes('where: { assignedStaffId: staff.id }'), 'my tasks are mine');
  assert.ok(lib.includes('where: { assignedPartnerId: professional.id }'), 'my projects and milestones are mine');
  assert.ok(lib.includes('staffProfileId: staff.id'), 'pay view reads my staff payables');
  assert.ok(lib.includes('professionalProfileId: professional.id'), 'pay view reads my professional payables');
  assert.ok(lib.includes(".catch(() => [])"), 'pay view degrades to empty before the W-2 migration, never to someone else\u2019s data');
});

test('the claim board only offers unassigned work, gated by pool eligibility', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes("where: { assignedStaffId: null, status: 'TODO' }"), 'claimable tasks are unassigned and not yet started');
  assert.ok(lib.includes("where: { assignedPartnerId: null, status: 'PENDING_ASSIGNMENT' }"), 'claimable projects are unassigned concierge requests');
  assert.ok(lib.includes("staff.status === 'ACTIVE'"), 'only active staff claim tasks');
  assert.ok(lib.includes('professional.isPoolApproved'), 'only pool-approved professionals claim projects');
});

test('claims are race-safe single conditional updates', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes('db.serviceDeliveryTask.updateMany({'));
  assert.ok(lib.includes("where: { id: taskId, assignedStaffId: null, status: 'TODO' }"), 'the task update only lands while still unassigned');
  assert.ok(lib.includes('db.projectRequest.updateMany({'));
  assert.ok(lib.includes("where: { id: projectRequestId, assignedPartnerId: null, status: 'PENDING_ASSIGNMENT' }"), 'the project update only lands while still unassigned');
  const alreadyClaimed = (lib.match(/result\.count !== 1/g) || []).length;
  assert.ok(alreadyClaimed >= 2, 'both claim paths must treat a zero-row update as already-claimed');
  assert.ok(lib.includes("reason: 'already-claimed'"), 'the loser gets an honest already-claimed outcome');
});

test('claiming snapshots the worker rate the W-2 way', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes("getWorkerRate('TASK_CATEGORY', task.category)"), 'claim fills the rate from the same rate card as creation');
  assert.ok(lib.includes('(task as any).workerRate ??'), 'a rate snapshotted at creation stands — claiming never rewrites agreed pay');
  assert.ok(lib.includes("status: 'ASSIGNED'"), 'claiming a project mirrors operator assignment (partner + ASSIGNED)');
  assert.ok(lib.includes('assignedAt: new Date()'));
});

test('a successful claim notifies the operator side and writes an audit record', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(lib.includes('notifyOperatorJobClaimed'));
  assert.ok(lib.includes("'SERVICE_DELIVERY_TASK_CLAIMED'"));
  assert.ok(lib.includes("'PROJECT_REQUEST_CLAIMED'"));
  const events = read('src/lib/notifications/jobEvents.ts');
  assert.ok(events.includes('export async function notifyOperatorJobClaimed'));
  assert.ok(events.includes('orgOwnerContact'), 'the claim notice reuses the W-1 org-owner contact path');
});

test('claim actions derive identity from the session, never the request', () => {
  const actions = read('src/app/(saas)/work/actions.ts');
  assert.ok(actions.includes("if (!session?.user?.id) throw new Error('Unauthorized')"));
  assert.ok(actions.includes('claimDeliveryTask(session.user.id, taskId)'));
  assert.ok(actions.includes('claimProjectRequest(session.user.id, projectRequestId)'));
  assert.ok(actions.includes('just claimed by someone else'), 'race losers see an honest message in the UI');
});

test('the worker home route and navigation are wired where workers look', () => {
  const client = read('src/components/worker/WorkerHomeClient.tsx');
  assert.ok(client.includes('My delivery tasks'));
  assert.ok(client.includes('My concierge projects'));
  assert.ok(client.includes('Claim board'));
  assert.ok(client.includes('My pay'));
  assert.ok(client.includes('payoutReference'), 'paid payables show their payout reference');
  assert.ok(client.includes("doesn't have a staff or partner profile yet"), 'users with neither profile get an honest empty state');
  const sidebar = read('src/components/layout/Sidebar.tsx');
  const workLinks = (sidebar.match(/href: '\/work'|href="\/work"/g) || []).length;
  assert.ok(workLinks >= 2, 'My Work is linked for both external professionals and staff/operators');
  assert.ok(sidebar.includes("label: 'My Work'"));
});

test('W-3 needs no schema change and leaves the other pay tracks untouched', () => {
  const lib = read('src/lib/services/workerHome.ts');
  assert.ok(!lib.includes('professionalPayable'), 'pilot payables stay out of the worker home');
  assert.ok(!lib.includes('salesCommissionRecord'), 'sales commissions stay out of the worker home');
  const actions = read('src/app/(saas)/operator/workforceActions.ts');
  assert.ok(actions.includes('assignMilestonePartnerAction'), 'operator assign/override power is unchanged');
});
