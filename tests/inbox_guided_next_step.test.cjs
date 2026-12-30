const { describe, it: test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const { guidedNextStep, leadStatusLabel, isQualified } = require(
  path.join(ROOT, 'src/lib/inbox/nextStep.ts')
);

const ME = { currentUserId: 'me', role: 'OWNER' };
const msg = (senderType, minutesAgo = 0) => ({
  senderType,
  createdAt: new Date(Date.now() - minutesAgo * 60000).toISOString(),
});
const lead = (overrides = {}) => ({
  status: 'NEW',
  assignedUserId: 'me',
  conversations: [{ messages: [msg('PROSPECT', 5)] }],
  appointments: [],
  ...overrides,
});

describe('Inbox guided next step: Reply → Qualify → Book, never a dead end', () => {
  test('unassigned enquiry: claim first, rail at Reply', () => {
    const step = guidedNextStep(lead({ assignedUserId: null }), ME);
    assert.equal(step.id, 'claim');
    assert.equal(step.ctaLabel, 'Claim conversation');
    assert.equal(step.rail[0].state, 'current');
  });

  test('assigned to me, prospect waiting: reply now with AI draft', () => {
    const step = guidedNextStep(lead(), ME);
    assert.equal(step.id, 'reply');
    assert.match(step.title, /Reply now/);
    assert.match(step.detail, /nothing goes out automatically/);
  });

  test('I replied, they have not answered: waiting, gentle follow-up offered', () => {
    const step = guidedNextStep(
      lead({ conversations: [{ messages: [msg('PROSPECT', 60), msg('HUMAN', 59)] }] }),
      ME
    );
    assert.equal(step.id, 'waiting');
    assert.match(step.whoseMove, /Their move/);
  });

  test('they answered my reply: qualify step', () => {
    const step = guidedNextStep(
      lead({
        status: 'ENGAGED',
        conversations: [
          { messages: [msg('PROSPECT', 90), msg('HUMAN', 89), msg('PROSPECT', 10), msg('HUMAN', 9)] },
        ],
      }),
      ME
    );
    assert.equal(step.id, 'qualify');
    assert.equal(step.rail[0].state, 'done');
    assert.equal(step.rail[1].state, 'current');
  });

  test('their latest message is unanswered: reply beats qualify', () => {
    const step = guidedNextStep(
      lead({
        status: 'ENGAGED',
        conversations: [
          { messages: [msg('PROSPECT', 90), msg('HUMAN', 89), msg('PROSPECT', 2)] },
        ],
      }),
      ME
    );
    assert.equal(step.id, 'reply');
  });

  test('qualified by status: book step', () => {
    const step = guidedNextStep(lead({ status: 'QUALIFIED' }), ME);
    assert.equal(step.id, 'book');
    assert.equal(step.ctaLabel, 'Book call');
    assert.equal(step.rail[2].state, 'current');
  });

  test('qualified by recorded answers (budget + timeline): book step', () => {
    const l = lead({ qualificationData: { budget: '₦150k', timeline: 'This month' } });
    assert.equal(isQualified(l), true);
    assert.equal(guidedNextStep(l, ME).id, 'book');
  });

  test('one answer only is not qualified yet', () => {
    assert.equal(isQualified(lead({ qualificationData: { budget: '₦150k' } })), false);
  });

  test('future appointment: booked state names the call, rail complete', () => {
    const step = guidedNextStep(
      lead({
        status: 'QUALIFIED',
        appointments: [
          { status: 'SCHEDULED', scheduledAt: new Date(Date.now() + 86400000).toISOString() },
        ],
      }),
      ME
    );
    assert.equal(step.id, 'booked');
    assert.ok(step.rail.every((s) => s.state === 'done'));
  });

  test('cancelled appointment does not count as booked', () => {
    const step = guidedNextStep(
      lead({
        status: 'QUALIFIED',
        appointments: [
          { status: 'CANCELLED', scheduledAt: new Date(Date.now() + 86400000).toISOString() },
        ],
      }),
      ME
    );
    assert.equal(step.id, 'book');
  });

  test("teammate's conversation: their move, manager may take over", () => {
    const step = guidedNextStep(lead({ assignedUserId: 'other' }), {
      ...ME,
      assignedName: 'Ada',
    });
    assert.equal(step.id, 'teammate');
    assert.match(step.title, /Ada/);
    assert.equal(step.ctaLabel, 'Take over');
    const member = guidedNextStep(lead({ assignedUserId: 'other' }), {
      currentUserId: 'me',
      role: 'MEMBER',
      assignedName: 'Ada',
    });
    assert.equal(member.ctaLabel, undefined);
  });

  test('viewer is read-only and told whose move it is', () => {
    const step = guidedNextStep(lead(), { currentUserId: 'me', role: 'VIEWER' });
    assert.equal(step.id, 'viewer');
    assert.match(step.title, /read-only/);
  });

  test('opted out and closed states are calm, never a sales push', () => {
    assert.equal(guidedNextStep(lead({ optedOutOfMarketing: true }), ME).id, 'closed');
    assert.equal(guidedNextStep(lead({ status: 'WON' }), ME).id, 'closed');
    assert.equal(guidedNextStep(lead({ status: 'LOST' }), ME).ctaLabel, undefined);
  });

  test('every state names whose move it is', () => {
    const cases = [
      lead({ assignedUserId: null }),
      lead(),
      lead({ status: 'QUALIFIED' }),
      lead({ status: 'WON' }),
    ];
    for (const l of cases) assert.ok(guidedNextStep(l, ME).whoseMove.length > 0);
  });

  test('status labels are plain language, never raw enums', () => {
    assert.equal(leadStatusLabel('NEW'), 'New enquiry');
    assert.equal(leadStatusLabel('ENGAGED'), 'In conversation');
    assert.equal(leadStatusLabel('WHATEVER'), 'In conversation');
    assert.equal(leadStatusLabel(null), 'New enquiry');
  });

  test('inbox UI wires the guide: spacious two-pane, details on demand', () => {
    const client = fs.readFileSync(
      path.join(ROOT, 'src/app/(saas)/inbox/InboxClient.tsx'),
      'utf8'
    );
    assert.ok(client.includes('guidedNextStep'), 'guide logic drives the UI');
    assert.ok(!client.includes('Your next step'), 'no next-step card over the thread (Emmanuel 30 Dec)');
    assert.ok(client.includes('Book call'), 'booking is a compact header action');
    assert.ok(client.includes('Claim conversation'), 'claim stays one tap in header');
    assert.ok(!client.includes('window.innerWidth >= 1536'), 'inspector never auto-opens and cramps the thread');
    assert.ok(client.includes('max-w-3xl'), 'conversation column is centred and readable');
    const page = fs.readFileSync(path.join(ROOT, 'src/app/(saas)/inbox/page.tsx'), 'utf8');
    assert.ok(page.includes('appointments'), 'page loads appointments so Booked state is real');
    assert.ok(page.includes('qualificationData'), 'page loads qualification answers');
  });
});

describe('Inbox novice redesign: primary, spacious, latest visible, no clipping', () => {
  const client = fs.readFileSync(path.join(ROOT, 'src/app/(saas)/inbox/InboxClient.tsx'), 'utf8');
  test('latest message visible: auto-scroll + jump button', () => {
    assert.ok(client.includes('threadRef'));
    assert.ok(client.includes('scrollToLatest'));
    assert.ok(client.includes('↓ Latest message'));
    assert.ok(client.includes('latest at the bottom'));
  });
  test('composer: who-sees-it choice first, big actions, nothing clips', () => {
    assert.ok(client.includes('Reply to customer'));
    assert.ok(client.includes('Team only — customer never sees it'));
    assert.ok(client.includes('Save internal note'));
    assert.ok(client.includes('min-h-[46px]'), 'thumb-sized draft/send actions (>=44px, compact so thread keeps height)');
    assert.ok(!client.includes('overflow-x-auto'), 'no horizontally clipped chip rows');
    assert.ok(client.includes('Quick replies'), 'quick replies tucked away, wrapped');
  });
  test('cards state the outcome/next action; list says start here', () => {
    assert.ok(client.includes('Next: {chip.label}'));
    assert.ok(client.includes('Start here'));
    assert.ok(client.includes('reply, qualify, or book'));
  });
  test('inbox leads primary navigation', () => {
    const nav = fs.readFileSync(path.join(ROOT, 'src/components/layout/primaryNav.ts'), 'utf8');
    assert.ok(nav.indexOf("href: '/inbox'") < nav.indexOf("href: '/dashboard'"));
  });
});

describe('Thread primary: no card, compact header actions', () => {
  const client = fs.readFileSync(path.join(ROOT, 'src/app/(saas)/inbox/InboxClient.tsx'), 'utf8');
  test('card removed entirely; thread expanded; booking compact in header', () => {
    assert.ok(!client.includes('Why this step?'), 'guidance card gone');
    assert.ok(!client.includes('guided.rail'), 'reply/qualify/book rail gone');
    assert.ok(client.includes('View booking'), 'booked state still reachable');
    assert.ok(client.includes('Qualify: need, budget, timing'), 'qualify words live in quick replies');
    assert.ok(client.includes('Responder:'), 'sole responder stated in header, not a card');
  });
});
