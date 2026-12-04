// @ts-nocheck
import { inngest } from './client';
import { db } from '@/lib/db';
import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { AI_MODELS } from '@/lib/ai/config';
import { z } from 'zod';
import { recordAssessmentProposal } from '@/lib/dss/assessmentReview';

// Background Job: AI Assessor for DSS Submissions.
//
// AG-4 demotion (Agentic Platform Plan §2-B3): the assessor PROPOSES, a
// human disposes. This function records the AI's grade as a proposal in a
// review state (see src/lib/dss/assessmentReview.ts) — it applies no grade
// and unlocks nothing. A faculty member confirms or rejects the proposal in
// DSS Admin → Assessments; only a confirmed pass unlocks the next module,
// under the same server-confirmed rule a human pass uses.
//
// The previous implementation also wrote fields the schema does not have
// (Submission.content, AssessmentScore.feedback/passed/submissionId,
// ModuleProgress.isUnlocked), so its save step could never have run as
// written; the proposal pipeline uses the real records (AIGrade,
// Submission.status, AuditLog, ModuleProgress.status).
export const gradeSubmission = inngest.createFunction(
  { id: 'grade-dss-submission', triggers: [{ event: 'dss/assessment.submitted' }] },
  async ({ event, step }) => {
    const { submissionId, moduleId } = event.data;

    // 1. Fetch submission and rubric
    const submission = await step.run('fetch-submission', async () => {
      return await db.submission.findUnique({
        where: { id: submissionId },
        include: { assignment: true }
      });
    });

    if (!submission) throw new Error("Submission not found");

    const moduleRecord = await step.run('fetch-module', async () => {
      return await db.module.findUnique({ where: { id: moduleId } });
    });

    // 2. Grade using AI (a proposal — never the final grade)
    const assessment = await step.run('ai-grading', async () => {
      const result = await generateObject({
        model: openai(AI_MODELS.quality),
        schema: z.object({
          score: z.number().min(0).max(100),
          feedback: z.string(),
          passed: z.boolean(),
          identifiedWeaknesses: z.array(z.string())
        }),
        system: `You are an expert Sales Coach grading a trainee's assignment. 
                 Assignment Context: ${submission.assignment.description}
                 Rubric: ${submission.assignment.rubric || 'Standard B2B Sales evaluation'}`,
        prompt: `Evaluate this submission from the student. The submitted work is stored at: ${submission.contentUrl}`
      });

      return result.object;
    });

    // 3. Record the proposal for human review. No grade is applied and no
    // module is unlocked here — that happens only on a faculty Confirm.
    const recorded = await step.run('record-proposal', async () => {
      return await recordAssessmentProposal(db, {
        submissionId,
        organizationId: moduleRecord?.organizationId,
        proposal: assessment
      });
    });

    return { success: true, proposalRecorded: recorded.recorded, assessment };
  }
);
