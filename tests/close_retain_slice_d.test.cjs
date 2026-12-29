const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');

// Exercise the real pure logic once via tsx, assert on the results here.
const script = `
const { furthestStage, stageCounts, REVENUE_STAGES } = require('./src/lib/close-retain/pipeline.ts');
const { buildCallBrief } = require('./src/lib/close-retain/callBrief.ts');
const { approvedObjectionLibrary } = require('./src/lib/close-retain/objections.ts');
const { planCadence } = require('./src/lib/close-retain/cadence.ts');
const { buildScoreboard, formatRate } = require('./src/lib/close-retain/scoreboard.ts');
const { staffingFromOrgSettings, closerOwnerLabel, DSS_STAFFING_NOTE } = require('./src/lib/close-retain/staffing.ts');
const base = { status:'NEW', hasConversation:false, hasQualification:false, appointmentStatuses:[], dealStages:[], reactivationOutcomes:[], hasOrder:false };
const library = approvedObjectionLibrary([
  { title:'Approved', status:'ACTIVE', commonObjections:[{objection:'Price is too high for our budget', response:'Approved response.'}, 'bare string no response'] },
  { title:'Draft', status:'DRAFT', commonObjections:[{objection:'Draft objection', response:'Must not surface.'}] },
]);
const brief = buildCallBrief({
  leadName:'Ada Lovelace', status:'PROPOSAL_SENT', source:'Meta Lead Ad', buyingIntent:80,
  qualification:{ need:'More booked calls', budget:null, authority:null, timeline:'This month' },
  prospectMessages:['The price is too high for our budget honestly'],
  staffing:{ trainedTeamContracted:false }, objectionLibrary: library,
});
console.log(JSON.stringify({
  stages: REVENUE_STAGES,
  capture: furthestStage(base),
  respond: furthestStage({ ...base, status:'CONTACTED' }),
  qualify: furthestStage({ ...base, hasQualification:true }),
  book: furthestStage({ ...base, status:'QUALIFIED', appointmentStatuses:['SCHEDULED'] }),
  closeSupport: furthestStage({ ...base, appointmentStatuses:['COMPLETED'] }),
  closeProposal: furthestStage({ ...base, dealStages:['NEGOTIATION'] }),
  retainWon: furthestStage({ ...base, dealStages:['WON'] }),
  retainReactivated: furthestStage({ ...base, status:'LOST', reactivationOutcomes:['STILL_INTERESTED'] }),
  counts: stageCounts([base, { ...base, status:'WON' }]),
  library, brief,
  cadenceProposal: planCadence({ name:'Ada Lovelace', status:'PROPOSAL_SENT', optedOutOfMarketing:false, reactivationOutcomes:[] }),
  cadenceOptedOut: planCadence({ name:'Ada', status:'QUALIFIED', optedOutOfMarketing:true, reactivationOutcomes:[] }),
  cadenceStop: planCadence({ name:'Ada', status:'QUALIFIED', optedOutOfMarketing:false, lastProspectMessage:'STOP', reactivationOutcomes:[] }),
  cadenceReactivationOptOut: planCadence({ name:'Ada', status:'LOST', optedOutOfMarketing:false, reactivationOutcomes:['OPTED_OUT'] }),
  scoreboard: buildScoreboard({ showed:10, proposals:6, closed:3, retained:2, reactivated:1 }),
  scoreboardZero: buildScoreboard({ showed:0, proposals:0, closed:0, retained:0, reactivated:0 }),
  zeroRate: formatRate(null),
  staffingDefault: staffingFromOrgSettings(null),
  staffingMalformed: staffingFromOrgSettings({ closeSupport:{ trainedTeamContracted:'yes' } }),
  staffingContracted: staffingFromOrgSettings({ closeSupport:{ trainedTeamContracted:true } }),
  ownerDefault: closerOwnerLabel({ trainedTeamContracted:false }),
  ownerContracted: closerOwnerLabel({ trainedTeamContracted:true }),
  dssNote: DSS_STAFFING_NOTE,
}));
`;
const out = JSON.parse(
  execFileSync(process.execPath, ['--import', 'tsx', '-e', script], { cwd: root, encoding: 'utf8' }),
);

test('seven revenue stages map existing models deterministically', () => {
  assert.deepEqual(out.stages, ['ATTRACT', 'CAPTURE', 'RESPOND', 'QUALIFY', 'BOOK', 'CLOSE_SUPPORT', 'RETAIN_REACTIVATE']);
  assert.equal(out.capture, 'CAPTURE');
  assert.equal(out.respond, 'RESPOND');
  assert.equal(out.qualify, 'QUALIFY');
  assert.equal(out.book, 'BOOK');
  assert.equal(out.closeSupport, 'CLOSE_SUPPORT');
  assert.equal(out.closeProposal, 'CLOSE_SUPPORT');
  assert.equal(out.retainWon, 'RETAIN_REACTIVATE');
  assert.equal(out.retainReactivated, 'RETAIN_REACTIVATE');
  assert.equal(out.counts.find((c) => c.stage === 'ATTRACT').leads, 0);
});

test('objection library is tenant-approved only, nothing invented', () => {
  assert.equal(out.library.length, 1);
  assert.equal(out.library[0].response, 'Approved response.');
  assert.ok(!JSON.stringify(out.library).includes('Must not surface'));
});

test('call brief is deterministic, labelled human-use, unknowns become questions', () => {
  assert.match(out.brief.label, /AI draft brief — for human use on the call\. Not sent to the prospect\./);
  assert.ok(out.brief.known.some((k) => k.includes('More booked calls')));
  assert.ok(out.brief.askOnCall.some((a) => /budget/i.test(a)));
  assert.ok(out.brief.askOnCall.some((a) => /approve/i.test(a)));
  assert.equal(out.brief.likelyObjections.length, 1);
  assert.match(out.brief.whoCloses, /You close/);
});

test('cadence is approval-gated, never auto-send, STOP-safe', () => {
  assert.equal(out.cadenceProposal.suppressed, false);
  assert.ok(out.cadenceProposal.steps.every((s) => s.requiresApproval === true && s.autoSend === false));
  assert.ok(out.cadenceProposal.steps.every((s) => s.draft.includes('Reply STOP')));
  assert.ok(out.cadenceProposal.steps.every((s) => s.kind === 'PROPOSAL_NUDGE'));
  for (const plan of [out.cadenceOptedOut, out.cadenceStop, out.cadenceReactivationOptOut]) {
    assert.equal(plan.suppressed, true);
    assert.equal(plan.steps.length, 0);
  }
});

test('scoreboard carries denominators, zero denominator is null not 0%', () => {
  const [, proposal, closed, retained] = out.scoreboard;
  assert.equal(proposal.denominator, 10);
  assert.equal(proposal.rate, 0.6);
  assert.equal(closed.denominator, 6);
  assert.equal(closed.rate, 0.5);
  assert.equal(retained.count, 3); // 2 retained + 1 reactivated
  assert.equal(retained.denominator, 3);
  assert.ok(out.scoreboardZero.every((r) => r.rate === null));
  assert.equal(out.zeroRate, '—');
});

test('client closes unless trained team contracted; DSS staffing future/conditional', () => {
  assert.equal(out.staffingDefault.trainedTeamContracted, false);
  assert.equal(out.staffingMalformed.trainedTeamContracted, false);
  assert.equal(out.staffingContracted.trainedTeamContracted, true);
  assert.match(out.ownerDefault, /You close/);
  assert.match(out.ownerContracted, /contracted trained team closes/);
  assert.match(out.dssNote, /If and when a certified DSS cohort is available/);
  assert.match(out.dssNote, /do not currently supply closers or appointment setters/);
});

test('API/UI are tenant-scoped and drafts-only (source guard)', () => {
  const service = fs.readFileSync(path.join(root, 'src/lib/close-retain/service.ts'), 'utf8');
  assert.match(service, /findFirst\(\{\s*where: \{ id: leadId, organizationId \}/);
  assert.match(service, /actionType: 'CLOSE_NUDGE_DRAFT'/);
  assert.ok(!/sendWhatsApp|sendMessage|dispatch/i.test(service));
  const page = fs.readFileSync(path.join(root, 'src/app/(saas)/close-retain/page.tsx'), 'utf8');
  assert.match(page, /DSS_STAFFING_NOTE/);
  assert.match(page, /of \{row\.denominator\}/);
});
