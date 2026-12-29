// Who closes — the honesty rule for Close-support.
//
// Default: the CLIENT closes. CloseCraft supports the close (brief,
// objection library, follow-up drafts); it does not supply closers.
// Only when a trained team is explicitly contracted for the workspace
// (flag below) may copy/logic treat a trained team as the closer.
// DSS staffing is future and conditional: DSS graduates may staff
// fulfilment once a cohort has graduated and been certified — until
// then no surface may claim supplied closers/setters.

export interface CloseStaffing {
  /** True only when a trained-team engagement is contracted for this workspace. */
  trainedTeamContracted: boolean;
}

export const DEFAULT_STAFFING: CloseStaffing = { trainedTeamContracted: false };

/**
 * Reads the contracted-trained-team flag from Organization.aiSettings JSON
 * (`closeSupport.trainedTeamContracted`). Anything missing/malformed means
 * NOT contracted — the client closes. The flag is set by the contracting
 * process, never by the prospect or by AI.
 */
export function staffingFromOrgSettings(aiSettings: unknown): CloseStaffing {
  if (!aiSettings || typeof aiSettings !== 'object') return { ...DEFAULT_STAFFING };
  const cs = (aiSettings as Record<string, unknown>).closeSupport;
  if (!cs || typeof cs !== 'object') return { ...DEFAULT_STAFFING };
  return { trainedTeamContracted: (cs as Record<string, unknown>).trainedTeamContracted === true };
}

export function closerOwnerLabel(s: CloseStaffing): string {
  return s.trainedTeamContracted
    ? 'Your contracted trained team closes, with CloseCraft supporting.'
    : 'You close. CloseCraft supports you with the brief, approved objection responses and follow-up drafts.';
}

/** Future/conditional DSS staffing copy. Never a present-tense supply claim. */
export const DSS_STAFFING_NOTE =
  'Digital Sales School is training future sales professionals. If and when a certified DSS cohort is available, trained-team support may be offered under a separate agreement. We do not currently supply closers or appointment setters.';
