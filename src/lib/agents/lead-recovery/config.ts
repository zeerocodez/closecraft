/**
 * Lead Recovery Agent (AG-1) — configuration.
 *
 * One place for every cadence/limit constant, per the Agentic Platform
 * Plan §5. Per-workspace cadence overrides are explicitly out of scope
 * for v1 (§5.2.3), so these are platform constants.
 */

export const LEAD_RECOVERY_SOURCE = 'LEAD_RECOVERY_AGENT';

export const LEAD_RECOVERY_ACTION_TYPES = {
  FIRST_RESPONSE: 'AGENT_FIRST_RESPONSE',
  FOLLOW_UP: 'AGENT_FOLLOW_UP',
} as const;

/** FollowUpTask.actionType used for cadence timers owned by the agent.
 *  The legacy follow-ups cron must never execute these (it skips them);
 *  the agent executor in the engine cron owns their lifecycle. */
export const AGENT_TOUCH_TASK_TYPE = 'AGENT_TOUCH';

/**
 * Cadence (§5.2.3): first response immediately, then touches at
 * +1 day, +3 days and +7 days after the previous touch. Maximum
 * MAX_TOUCHES total touches including the first response. After the
 * last touch, one further interval decides cadence exhaustion.
 */
export const LEAD_RECOVERY_CADENCE = {
  /** Days after the previous touch for touches 1, 2, 3 (index = touch). */
  followUpOffsetsDays: [1, 3, 7] as readonly number[],
  /** Total touches including the first response. */
  maxTouches: 4,
  /** Days after the final touch before the cadence is declared exhausted. */
  exhaustionGraceDays: 7,
} as const;

/** A pending approval expires after this long (§5.6). Expiry = silence:
 *  the action is cancelled, never auto-sent. */
export const APPROVAL_EXPIRY_MS = 24 * 60 * 60 * 1000;

/** Business-hours send guard (§5.3): sends only inside this window in
 *  the workspace's timezone. */
export const SEND_HOURS = { startHour: 8, endHour: 20 } as const;

/**
 * Workspace timezone. Organization has no timezone column today, so v1
 * uses the platform default that the rest of the schema already uses
 * (Africa/Lagos). If an org timezone field is added later, resolve it
 * here — this is the single place that decides.
 */
export const DEFAULT_WORKSPACE_TIMEZONE = 'Africa/Lagos';

export function getWorkspaceTimezone(_organization?: unknown): string {
  return DEFAULT_WORKSPACE_TIMEZONE;
}
