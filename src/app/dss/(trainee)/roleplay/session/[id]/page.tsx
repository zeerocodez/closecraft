import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { getPracticeAttemptReview } from '@/app/(saas)/practice-actions';
import SessionClient from '@/app/(saas)/practice/session/[id]/SessionClient';
import { StudentPage } from '../../../student-ui';

// Scoring calls an AI model and can take a while; give the function
// room so a finished drill is not killed mid-score (11 Dec 2026).
export const maxDuration = 60;

export const metadata = {
  title: 'Practice chat | Digital Sales School',
  description: 'Chat with an AI buyer and get plain, useful feedback.',
};

export default async function DSSPracticeSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    scenarioId?: string;
    parentAttemptId?: string;
    changedCondition?: string;
    assignmentId?: string;
    lessonId?: string;
    moduleId?: string;
    returnUrl?: string;
    mode?: string;
  }>;
}) {
  const { id } = await params;
  const sParams = await searchParams;
  const returnUrl =
    sParams?.returnUrl ||
    (sParams?.moduleId && sParams?.lessonId
      ? `/dss/module/${sParams.moduleId}?lesson=${sParams.lessonId}`
      : '/dss/roleplay');

  if (id === 'new' || id === 'start') {
    // Direct links go through the briefing first: teach → guided
    // practice → scored attempt, never straight into evaluation.
    if (sParams?.scenarioId) {
      const qs = new URLSearchParams();
      if (sParams.lessonId) qs.set('lessonId', sParams.lessonId);
      if (sParams.moduleId) qs.set('moduleId', sParams.moduleId);
      redirect(`/dss/roleplay/briefing/${sParams.scenarioId}${qs.toString() ? `?${qs}` : ''}`);
    }
    redirect('/dss/roleplay');
  }

  let attemptData;
  try {
    attemptData = await getPracticeAttemptReview(id);
  } catch {
    notFound();
  }

  // Forward to review only once scoring actually completed; a saved
  // chat whose score is unfinished stays here for scoring recovery.
  if (attemptData.session.status === 'COMPLETED' && attemptData.latestEvaluation?.state === 'COMPLETED') {
    const qs = returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : '';
    redirect(`/dss/roleplay/review/${id}${qs}`);
  }

  return (
    <StudentPage>
      <SessionClient initialData={attemptData} variant="dss" returnUrl={returnUrl} />
    </StudentPage>
  );
}
