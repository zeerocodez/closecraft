/**
 * Shared accept types/labels (11 Dec 2026) — safe for the client
 * bundle; the server service lives in admin-accept.ts.
 */
export type AcceptProgramme = 'SPRINT' | 'FLAGSHIP';
export type AcceptMode = 'standard' | 'scholarship-full' | 'scholarship-partial' | 'scholarship-50';

export const PROGRAMME_LABELS: Record<AcceptProgramme, string> = {
  SPRINT: '4-Week Career Sprint',
  FLAGSHIP: '8-Week Flagship',
};

/** Best-guess programme from what the applicant wrote; admin confirms. */
export function programmeForApplicant(route: string | null, programme: string | null): AcceptProgramme {
  const text = `${route || ''} ${programme || ''}`.toLowerCase();
  if (text.includes('flagship') || text.includes('setter') || text.includes('closer') || text.includes('8-week') || text.includes('8 week')) {
    return 'FLAGSHIP';
  }
  return 'SPRINT';
}

export type ScholarshipSeats = {
  cohortId: string | null;
  cohortName: string | null;
  total: number;
  allocated: number;
  available: number;
  message: string;
};
