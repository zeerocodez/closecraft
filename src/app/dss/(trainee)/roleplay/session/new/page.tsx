import { redirect } from 'next/navigation';

/** Old direct-start links now go through the briefing first:
 * teach → guided practice → scored attempt. */
export default async function NewDSSPracticeSessionPage({
  searchParams,
}: {
  searchParams: Promise<{
    scenarioId?: string;
    lessonId?: string;
    moduleId?: string;
  }>;
}) {
  const params = await searchParams;
  if (!params?.scenarioId) redirect('/dss/roleplay');
  const qs = new URLSearchParams();
  if (params.lessonId) qs.set('lessonId', params.lessonId);
  if (params.moduleId) qs.set('moduleId', params.moduleId);
  redirect(`/dss/roleplay/briefing/${params.scenarioId}${qs.toString() ? `?${qs}` : ''}`);
}
