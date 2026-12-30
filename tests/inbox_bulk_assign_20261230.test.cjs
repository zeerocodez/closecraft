/**
 * Bulk inbox assignment: 100 requests, available team, least-open /
 * round-robin, capacity, notify assigned, SLA escalation queue.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('tsx/cjs');
const bulk = require('../src/lib/inbox/bulkAssign.ts');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

const leads100 = Array.from({ length: 100 }, (_, i) => ({
  id: `lead${i}`, waitingMinutes: 100 - i,
}));
const team4 = [
  { userId: 'a', role: 'SETTER', isAvailable: true, openCount: 0 },
  { userId: 'b', role: 'SETTER', isAvailable: true, openCount: 0 },
  { userId: 'c', role: 'CLOSER', isAvailable: true, openCount: 10 },
  { userId: 'away', role: 'SETTER', isAvailable: false, openCount: 0 },
  { userId: 'viewer', role: 'VIEWER', isAvailable: true, openCount: 0 },
];

test('100 requests least-open: balanced, away/viewer excluded, capacity respected', () => {
  const plan = bulk.planBulkAssignment({ leads: leads100, members: team4, capacityPerMember: 40 });
  assert.equal(plan.assignments.length, 100);
  assert.equal(plan.queued.length, 0);
  const counts = {};
  for (const a of plan.assignments) counts[a.userId] = (counts[a.userId] || 0) + 1;
  assert.equal(counts.away, undefined);
  assert.equal(counts.viewer, undefined);
  // c started at 10 open, so a/b take more; final loads within 1
  const loads = Object.values(plan.loadAfter);
  assert.ok(Math.max(...loads) - Math.min(...loads) <= 1, JSON.stringify(plan.loadAfter));
  // longest-waiting assigned first
  assert.equal(plan.assignments[0].leadId, 'lead0');
});

test('capacity overflow queues with plain reason; round-robin rotates', () => {
  const capped = bulk.planBulkAssignment({ leads: leads100, members: team4, capacityPerMember: 25 });
  // a 25 + b 25 + c 15 (10 open) = 65 assigned, 35 queued
  assert.equal(capped.assignments.length, 65);
  assert.equal(capped.queued.length, 35);
  assert.match(capped.queued[0].reason, /capacity/);
  const rr = bulk.planBulkAssignment({
    leads: leads100.slice(0, 9), members: team4, strategy: 'round-robin', capacityPerMember: 40,
  });
  assert.deepEqual(rr.assignments.map((a) => a.userId), ['a', 'b', 'c', 'a', 'b', 'c', 'a', 'b', 'c']);
  const none = bulk.planBulkAssignment({ leads: leads100.slice(0, 2), members: [] });
  assert.equal(none.queued.length, 2);
  assert.match(none.queued[0].reason, /Available/);
});

test('escalation queue tiers by waiting time', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const mk = (id, minsAgo, assignedUserId) => ({
    id, assignedUserId, status: 'NEW',
    conversations: [{ messages: [{ senderType: 'PROSPECT', createdAt: new Date(now - minsAgo * 60000) }] }],
  });
  const q = bulk.escalationQueue([mk('a', 2, 'u1'), mk('b', 7, 'u2'), mk('c', 20, null), mk('d', 0.5, 'u1')], now);
  assert.deepEqual(q.map((x) => [x.leadId, x.tier]), [['c', 'manager'], ['b', 'backup'], ['a', 'responder']]);
});

test('service: atomic assign, audit, notify assignees once', async () => {
  const leadRows = leads100.slice(0, 10).map((l, i) => ({
    id: l.id, name: `Lead ${i}`, status: 'NEW', assignedUserId: null, assignedRole: null,
    claimedAt: null, organizationId: 'org1', isArchived: false, optedOutOfMarketing: false,
    createdAt: new Date(Date.now() - i * 60000),
    conversations: [{ messages: [{ senderType: 'PROSPECT', createdAt: new Date(Date.now() - (10 - i) * 60000) }] }],
  }));
  const audits = [];
  const db = {
    lead: {
      findMany: async ({ where }) => leadRows.filter((l) =>
        where.assignedUserId === null ? !l.assignedUserId : !!l.assignedUserId),
      updateMany: async ({ where, data }) => {
        const row = leadRows.find((l) => l.id === where.id && !l.assignedUserId);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
    organizationMember: {
      findMany: async () => [
        { userId: 'a', role: 'SETTER', isAvailable: true, user: { name: 'A', email: 'a@x.test' } },
        { userId: 'b', role: 'SETTER', isAvailable: true, user: { name: 'B', email: 'b@x.test' } },
      ],
    },
    auditLog: { create: async ({ data }) => { audits.push(data); return data; } },
  };
  const notified = [];
  const res = await bulk.bulkAssignInbox(db, {
    organizationId: 'org1', actorId: 'admin', actorRole: 'ADMIN',
    notify: async (m) => { notified.push(m); return true; },
  });
  assert.equal(res.assigned, 10);
  assert.equal(res.queued, 0);
  assert.equal(audits.length, 10);
  assert.ok(audits.every((a) => a.action === 'INBOX_BULK_ASSIGNED'));
  assert.equal(notified.length, 2);
  assert.equal(notified.reduce((s, m) => s + m.count, 0), 10);
  assert.ok(leadRows.every((l) => l.assignedUserId));
});

test('wiring: API role-gated, UI button plain', () => {
  const route = read('src/app/api/inbox/bulk-assign/route.ts');
  assert.match(route, /OWNER.*ADMIN.*MANAGER/);
  assert.match(route, /escalationQueue/);
  const inbox = read('src/app/(saas)/inbox/InboxClient.tsx');
  assert.match(inbox, /Assign \{Math\.min\(unassignedCount, 100\)\} waiting/);
  assert.match(inbox, /Assignees notified/);
});
