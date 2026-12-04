/**
 * AG-4 acceptance — the DSS AI assessor proposes; a human disposes.
 *
 *   1. A recorded proposal applies NO grade and unlocks NOTHING: the AI's
 *      score/feedback sit on AIGrade, the full proposal (incl.
 *      identifiedWeaknesses + pass recommendation) is preserved in audit,
 *      and the submission is UNDER_REVIEW.
 *   2. Confirm applies the grade AND the unlock: submission GRADED, next
 *      module's ModuleProgress UNLOCKED, decision audit records who decided
 *      and preserves the AI proposal.
 *   3. Confirm-with-overrides can turn a proposed pass into a fail: no
 *      unlock, and the audit still shows the original AI proposal.
 *   4. Reject keeps the module locked, records the decision + reason, and
 *      leaves the AI proposal untouched on record.
 *   5. The student-facing status view: UNDER_REVIEW is never final.
 *   6. Pre-existing decided work is untouched: record/confirm/reject all
 *      refuse with zero writes.
 *   7. A decision from another organisation is refused with zero writes.
 *   8. Static pins: the assessor no longer writes grades/unlocks directly;
 *      id + trigger unchanged; admin queue + nav + trainee view wired.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.join(__dirname, '..');

function loadService() {
  const filename = path.join(root, 'src/lib/dss/assessmentReview.ts');
  const source = fs.readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  const m = new Module(filename, module);
  m.filename = filename;
  m.paths = Module._nodeModulePaths(path.dirname(filename));
  m._compile(outputText, filename);
  return m.exports;
}

const {
  recordAssessmentProposal,
  confirmAssessmentProposal,
  rejectAssessmentProposal,
  submissionStatusView,
  PROPOSAL_STATUS,
} = loadService();

function makeFakeDb() {
  const modules = new Map([
    ['m1', { id: 'm1', courseId: 'course1', orderIndex: 0, organizationId: 'org1' }],
    ['m2', { id: 'm2', courseId: 'course1', orderIndex: 1, organizationId: 'org1' }],
    ['m3', { id: 'm3', courseId: 'course1', orderIndex: 2, organizationId: 'org1' }],
  ]);
  const assignments = new Map([['a1', { id: 'a1', moduleId: 'm1', title: 'Discovery call' }]]);
  const submissions = new Map();
  const aiGrades = new Map();
  const moduleProgress = new Map();
  const auditLogs = [];
  let auditSeq = 0;

  const db = {
    submission: {
      async findUnique({ where, include }) {
        const row = submissions.get(where.id);
        if (!row) return null;
        const out = { ...row };
        if (include?.assignment) out.assignment = assignments.get(row.assignmentId) || null;
        if (include?.aiGrade) out.aiGrade = aiGrades.get(row.id) || null;
        return out;
      },
      async update({ where, data }) {
        const row = submissions.get(where.id);
        Object.assign(row, data);
        return { ...row };
      },
    },
    aIGrade: {
      async upsert({ where, update, create }) {
        const existing = aiGrades.get(where.submissionId);
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const row = { id: `g-${where.submissionId}`, createdAt: new Date(), ...create };
        aiGrades.set(where.submissionId, row);
        return { ...row };
      },
      async update({ where, data }) {
        const row = aiGrades.get(where.submissionId);
        Object.assign(row, data);
        return { ...row };
      },
    },
    module: {
      async findUnique({ where }) {
        return modules.get(where.id) || null;
      },
      async findFirst({ where }) {
        return (
          [...modules.values()]
            .filter(
              (m) =>
                m.courseId === where.courseId && m.orderIndex > where.orderIndex.gt,
            )
            .sort((a, b) => a.orderIndex - b.orderIndex)[0] || null
        );
      },
    },
    moduleProgress: {
      async upsert({ where, update, create }) {
        const key = `${where.studentId_moduleId.studentId}|${where.studentId_moduleId.moduleId}`;
        const existing = moduleProgress.get(key);
        if (existing) {
          Object.assign(existing, update);
          return { ...existing };
        }
        const row = { id: `mp-${moduleProgress.size + 1}`, ...create };
        moduleProgress.set(key, row);
        return { ...row };
      },
    },
    auditLog: {
      async create({ data }) {
        const row = { id: `audit-${++auditSeq}`, createdAt: new Date(1700000000000 + auditSeq), ...data };
        auditLogs.push(row);
        return row;
      },
      async findFirst({ where }) {
        return (
          auditLogs
            .filter(
              (r) =>
                r.resourceType === where.resourceType &&
                r.resourceId === where.resourceId &&
                r.action === where.action,
            )
            .sort((a, b) => b.createdAt - a.createdAt)[0] || null
        );
      },
    },
  };

  return {
    db,
    submissions,
    aiGrades,
    moduleProgress,
    auditLogs,
    addSubmission(id, status = 'SUBMITTED') {
      submissions.set(id, {
        id,
        assignmentId: 'a1',
        studentId: 'student-profile-1',
        contentUrl: 'https://example.invalid/work',
        status,
      });
    },
  };
}

const PROPOSAL = {
  score: 82.4,
  feedback: 'Strong discovery, weak close.',
  passed: true,
  identifiedWeaknesses: ['Closing', 'Objection handling'],
};

async function propose(fx, submissionId) {
  return recordAssessmentProposal(fx.db, {
    submissionId,
    organizationId: 'org1',
    proposal: PROPOSAL,
  });
}

test('AG-4: a proposal applies no grade and unlocks nothing', async () => {
  const fx = makeFakeDb();
  fx.addSubmission('s1');

  const result = await propose(fx, 's1');
  assert.equal(result.recorded, true);

  const submission = fx.submissions.get('s1');
  assert.equal(submission.status, PROPOSAL_STATUS, 'submission waits in review');
  assert.notEqual(submission.status, 'GRADED', 'the AI did not apply a grade');

  const grade = fx.aiGrades.get('s1');
  assert.equal(grade.score, 82, 'AI score recorded (rounded to the schema Int)');
  assert.equal(grade.feedback, PROPOSAL.feedback);
  assert.equal(fx.moduleProgress.size, 0, 'the AI unlocked NOTHING');

  const auditRow = fx.auditLogs.find((r) => r.action === 'AI_ASSESSMENT_PROPOSED');
  assert.ok(auditRow, 'proposal preserved in audit');
  const preserved = JSON.parse(auditRow.newState);
  assert.equal(preserved.passed, true, 'pass recommendation preserved');
  assert.deepEqual(
    preserved.identifiedWeaknesses,
    PROPOSAL.identifiedWeaknesses,
    'identifiedWeaknesses persisted (previously produced and dropped)',
  );
  assert.equal(auditRow.actorType, 'AI');
});

test('AG-4: confirm applies the grade and the unlock, recording the decider', async () => {
  const fx = makeFakeDb();
  fx.addSubmission('s1');
  await propose(fx, 's1');

  const result = await confirmAssessmentProposal(fx.db, {
    submissionId: 's1',
    decidedByUserId: 'faculty-1',
    organizationId: 'org1',
  });
  assert.equal(result.applied, true);
  assert.equal(result.unlockedModuleId, 'm2', 'the next module unlocks on a confirmed pass');

  assert.equal(fx.submissions.get('s1').status, 'GRADED');
  const progress = [...fx.moduleProgress.values()];
  assert.equal(progress.length, 1);
  assert.equal(progress[0].moduleId, 'm2');
  assert.equal(progress[0].status, 'UNLOCKED', "unlock uses the schema's real status field");

  const decision = fx.auditLogs.find((r) => r.action === 'AI_ASSESSMENT_CONFIRMED');
  assert.ok(decision, 'decision recorded');
  assert.equal(decision.actorId, 'faculty-1', 'who decided is recorded');
  const recorded = JSON.parse(decision.newState);
  assert.equal(recorded.aiProposal.passed, true, 'original AI proposal preserved in the decision');
  assert.equal(recorded.final.score, 82);
  assert.equal(recorded.overridden, false);
});

test('AG-4: an adjusted confirm can fail a proposed pass — no unlock, proposal preserved', async () => {
  const fx = makeFakeDb();
  fx.addSubmission('s1');
  await propose(fx, 's1');

  const result = await confirmAssessmentProposal(fx.db, {
    submissionId: 's1',
    decidedByUserId: 'faculty-9',
    organizationId: 'org1',
    overrides: { score: 41, passed: false, feedback: 'Does not meet the rubric.' },
  });
  assert.equal(result.applied, true);
  assert.equal(result.unlockedModuleId, null);
  assert.equal(fx.moduleProgress.size, 0, 'adjusted to a fail: module stays locked');
  assert.equal(fx.aiGrades.get('s1').score, 41, "the human's grade is the student's grade");

  const decision = JSON.parse(
    fx.auditLogs.find((r) => r.action === 'AI_ASSESSMENT_CONFIRMED').newState,
  );
  assert.equal(decision.aiProposal.passed, true, 'the original AI decision was NOT erased');
  assert.equal(decision.aiProposal.score, 82);
  assert.equal(decision.final.passed, false);
  assert.equal(decision.overridden, true);
});

test('AG-4: reject keeps the module locked, records the decision, preserves the proposal', async () => {
  const fx = makeFakeDb();
  fx.addSubmission('s1');
  await propose(fx, 's1');

  const result = await rejectAssessmentProposal(fx.db, {
    submissionId: 's1',
    decidedByUserId: 'faculty-2',
    organizationId: 'org1',
    reason: 'Recording is inaudible',
  });
  assert.equal(result.rejected, true);
  assert.equal(fx.submissions.get('s1').status, 'REJECTED');
  assert.equal(fx.moduleProgress.size, 0, 'module stays locked');
  assert.equal(
    fx.aiGrades.get('s1').score,
    82,
    'the unapplied AI proposal remains on record, unaltered',
  );

  const decision = fx.auditLogs.find((r) => r.action === 'AI_ASSESSMENT_REJECTED');
  assert.equal(decision.actorId, 'faculty-2');
  const recorded = JSON.parse(decision.newState);
  assert.equal(recorded.reason, 'Recording is inaudible');
  assert.equal(recorded.aiProposal.passed, true, 'proposal preserved alongside the rejection');
});

test('AG-4: the student sees an under-review state, never a final grade, before confirmation', () => {
  const underReview = submissionStatusView(PROPOSAL_STATUS);
  assert.equal(underReview.isFinal, false);
  assert.match(underReview.label, /Under review/);
  assert.equal(submissionStatusView('GRADED').isFinal, true);
  assert.equal(submissionStatusView('SUBMITTED').isFinal, false);
});

test('AG-4: pre-existing decided work is untouched by every path', async () => {
  const fx = makeFakeDb();
  fx.addSubmission('old-graded', 'GRADED');
  fx.addSubmission('fresh', 'SUBMITTED');

  const record = await recordAssessmentProposal(fx.db, {
    submissionId: 'old-graded',
    organizationId: 'org1',
    proposal: PROPOSAL,
  });
  assert.equal(record.recorded, false);
  assert.equal(record.reason, 'ALREADY_DECIDED');
  assert.equal(fx.aiGrades.has('old-graded'), false, 'no proposal written over a decided record');

  const confirm = await confirmAssessmentProposal(fx.db, {
    submissionId: 'old-graded',
    decidedByUserId: 'faculty-1',
    organizationId: 'org1',
  });
  assert.equal(confirm.applied, false);

  const rejectFresh = await rejectAssessmentProposal(fx.db, {
    submissionId: 'fresh',
    decidedByUserId: 'faculty-1',
    organizationId: 'org1',
  });
  assert.equal(rejectFresh.rejected, false, 'a submission with no proposal cannot be rejected');
  assert.equal(fx.submissions.get('fresh').status, 'SUBMITTED');
  assert.equal(fx.moduleProgress.size, 0);
  assert.equal(fx.auditLogs.length, 0, 'refusals write nothing');
});

test("AG-4: another organisation's decision is refused with zero writes", async () => {
  const fx = makeFakeDb();
  fx.addSubmission('s1');
  await propose(fx, 's1');
  const auditsBefore = fx.auditLogs.length;

  const result = await confirmAssessmentProposal(fx.db, {
    submissionId: 's1',
    decidedByUserId: 'intruder',
    organizationId: 'another-org',
  });
  assert.equal(result.applied, false);
  assert.equal(result.reason, 'WRONG_ORGANIZATION');
  assert.equal(fx.submissions.get('s1').status, PROPOSAL_STATUS, 'still waiting for its own faculty');
  assert.equal(fx.moduleProgress.size, 0);
  assert.equal(fx.auditLogs.length, auditsBefore, 'no decision row written');
});

test('AG-4: static pins — assessor proposes only; surfaces wired', () => {
  const assessor = fs.readFileSync(path.join(root, 'src/lib/inngest/dss.ts'), 'utf8');
  assert.ok(assessor.includes("id: 'grade-dss-submission'"), 'function id unchanged');
  assert.ok(assessor.includes("event: 'dss/assessment.submitted'"), 'trigger unchanged');
  assert.ok(assessor.includes('recordAssessmentProposal'), 'assessor records proposals');
  // Code only (the header comment legitimately documents the old breakage):
  const assessorCode = assessor
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!assessorCode.includes('assessmentScore'), 'assessor no longer writes grade records');
  assert.ok(!assessorCode.includes('moduleProgress'), 'assessor no longer touches module progress');
  assert.ok(!assessorCode.includes('isUnlocked'), 'the nonexistent unlock field is gone');

  const adminPage = fs.readFileSync(
    path.join(root, 'src/app/dss/admin/assessments/page.tsx'),
    'utf8',
  );
  assert.ok(adminPage.includes('PROPOSAL_STATUS'), 'admin queue lists pending proposals');
  assert.ok(adminPage.includes('ReviewControls'), 'admin queue carries decision controls');

  const nav = fs.readFileSync(path.join(root, 'src/app/dss/admin/DSSAdminNav.tsx'), 'utf8');
  assert.ok(nav.includes('/dss/admin/assessments'), 'review queue reachable from admin nav');

  const trainee = fs.readFileSync(
    path.join(root, 'src/app/dss/(trainee)/assignments/page.tsx'),
    'utf8',
  );
  assert.ok(trainee.includes('submissionStatusView'), 'trainee view uses the review-state labels');
  assert.ok(trainee.includes('UNDER_REVIEW'), 'trainee view renders the under-review state');
});
