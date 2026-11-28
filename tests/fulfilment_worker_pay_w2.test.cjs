// Phase W-2 (fulfilment worker pay): a rate card per service sets what
// a worker earns; rates snapshot onto tasks/milestones at creation;
// approving a deliverable generates exactly one payable for its
// assignee; milestones can be split across partners. Pins the schema,
// the money path, and the operator surface.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('schema carries assignees, rate snapshots, the rate card and the payable ledger', () => {
  const schema = read('prisma/schema.prisma');
  assert.ok(schema.includes('model WorkerRateCard'));
  assert.ok(schema.includes('model WorkerPayable'));
  assert.ok(schema.includes('@@unique([scope, key])'), 'one rate per service');
  assert.ok(schema.includes('@@unique([sourceType, sourceId])'), 'one payable per deliverable — double-pay is impossible');
  assert.ok(schema.includes('assignedPartnerId String?'));
  assert.ok(schema.includes('"MilestoneAssignee"'));
  const workerRateCount = (schema.match(/workerRate\s+Float\?/g) || []).length;
  assert.ok(workerRateCount >= 2, 'workerRate snapshot must exist on both tasks and milestones');
});

test('the W-2 migration creates the columns, tables and foreign keys', () => {
  const sql = read('prisma/migrations/20261128_add_fulfilment_worker_pay/migration.sql');
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS "WorkerRateCard"'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS "WorkerPayable"'));
  assert.ok(sql.includes('"assignedPartnerId"'));
  assert.ok(sql.includes('ProjectMilestone_assignedPartnerId_fkey'));
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS "workerRate"'));
});

test('worker pay lib resolves rates and generates payables defensively', () => {
  const text = read('src/lib/services/workerPay.ts');
  assert.ok(text.includes('export async function getWorkerRate'));
  assert.ok(text.includes('generateWorkerPayableForTask'));
  assert.ok(text.includes('generateWorkerPayableForMilestone'));
  assert.ok(text.includes("err?.code === 'P2002'"), 'duplicate generation must be a quiet no-op');
  assert.ok(text.includes("return { created: false, reason: 'no-rate-set' }"), 'no rate means no payable, never a crash');
});

test('rates snapshot at every creation site', () => {
  assert.ok(read('src/lib/services/deliveryTasks.ts').includes("getWorkerRate('TASK_CATEGORY'"));
  assert.ok(read('src/app/(saas)/operator/workforceActions.ts').includes("getWorkerRate('TASK_CATEGORY'"));
  assert.ok(read('src/app/api/workforce/tasks/route.ts').includes("getWorkerRate('TASK_CATEGORY'"));
  const proposals = read('src/lib/growth/proposals.ts');
  assert.ok(proposals.includes("getWorkerRate('GROWTH_SERVICE'"));
  assert.ok(proposals.includes('assignedPartnerId: projectForMilestones?.assignedPartnerId'), 'milestones default to the project partner');
});

test('approval generates the payable on both tracks', () => {
  assert.ok(read('src/app/(saas)/operator/workforceActions.ts').includes('generateWorkerPayableForTask'));
  assert.ok(read('src/lib/growth/milestones.ts').includes('generateWorkerPayableForMilestone'));
});

test('operator actions cover the full payable lifecycle and milestone assignment', () => {
  const actions = read('src/app/(saas)/operator/workforceActions.ts');
  for (const fn of ['upsertWorkerRateCardAction', 'assignMilestonePartnerAction', 'approveWorkerPayableAction', 'recordWorkerPayoutAction']) {
    assert.ok(actions.includes(`export async function ${fn}`), `missing ${fn}`);
  }
  assert.ok(actions.includes("payable.status !== 'EARNED'"), 'approval must only fire from EARNED');
  assert.ok(actions.includes("payable.status !== 'OPERATOR_APPROVED'"), 'payout must only be recorded after approval');
});

test('the operator console surfaces worker pay and milestone splitting', () => {
  const section = read('src/components/operator/WorkerPaySection.tsx');
  assert.ok(section.includes('upsertWorkerRateCardAction'));
  assert.ok(section.includes('recordWorkerPayoutAction'));
  assert.ok(read('src/components/operator/RemoteWorkforceSection.tsx').includes("subTab === 'pay'"));
  assert.ok(read('src/components/operator/OperatorDashboardClient.tsx').includes('assignMilestonePartnerAction'));
  const page = read('src/app/(saas)/operator/page.tsx');
  assert.ok(page.includes('workerPayables'));
  assert.ok(page.includes('.catch(() => [])'), 'the console must still load before the W-2 migration is applied');
});
