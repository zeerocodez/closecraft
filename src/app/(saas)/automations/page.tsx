import React from 'react';
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import {
  HIGH_INTENT_DEAL_THRESHOLD,
  LOW_INTENT_NURTURE_THRESHOLD,
} from '@/lib/automations/service';

/**
 * Automations — the workspace's view of CloseCraft's two native signal
 * rules (AG-2, src/lib/automations/service.ts).
 *
 * TRUTHFULNESS (simplicity audit Finding 1, 2026-12-06): this page used
 * to be a static mock — hard-coded execution counts, a chat-alert
 * workflow the engine does not contain, a trigger naming a payment
 * provider CloseCraft does not bill through, and dead create / toggle
 * controls. All of it is gone. Every number below is read from this
 * workspace's own AuditLog rows — the same rows the engine writes when
 * a rule fires — and a rule that has never fired says so. The rules are
 * native and always on; there is no toggle because the engine has none.
 */
export default async function AutomationsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect('/login');
  }

  const organizationId = session.organizationId;
  if (!organizationId) {
    redirect('/login');
  }

  const [
    dealsCreated,
    dealsSkippedNoValue,
    leadsNurtured,
    lastDeal,
    lastNurture,
  ] = await Promise.all([
    db.auditLog.count({
      where: { organizationId, action: 'AUTOMATION_DEAL_CREATED' },
    }),
    db.auditLog.count({
      where: { organizationId, action: 'AUTOMATION_DEAL_SKIPPED_NO_RECORDED_VALUE' },
    }),
    db.auditLog.count({
      where: { organizationId, action: 'AUTOMATION_LEAD_MARKED_NURTURE' },
    }),
    db.auditLog.findFirst({
      where: { organizationId, action: 'AUTOMATION_DEAL_CREATED' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
    db.auditLog.findFirst({
      where: { organizationId, action: 'AUTOMATION_LEAD_MARKED_NURTURE' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
  ]);

  const totalRuns = dealsCreated + leadsNurtured;
  const lastFired = (row: { createdAt: Date } | null) =>
    row ? `Last fired ${formatDistanceToNow(row.createdAt, { addSuffix: true })}` : 'No runs yet';

  return (
    <div className="flex flex-col gap-8 w-full max-w-5xl mx-auto pb-16">
      <div className="pb-3 border-b border-outline-variant/30">
        <h1 className="text-3xl font-bold text-on-surface tracking-tight mb-2">Automations</h1>
        <p className="text-on-surface-variant max-w-2xl">
          CloseCraft&apos;s two native signal rules run on every lead the Revenue Engine scores.
          The counts below are this workspace&apos;s real totals from the automation audit log —
          nothing on this page is estimated or sampled.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Native rule 1: high intent → pipeline deal */}
        <div className="bg-surface-container-lowest border border-surface-container shadow-sm rounded-xl p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary-fixed/20 text-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">psychology</span>
              </div>
              <div>
                <h3 className="font-medium text-base font-bold text-on-surface">High-Intent Auto-Deal</h3>
                <span className="text-[11px] uppercase tracking-wider font-bold text-primary">Native rule · Always on</span>
              </div>
            </div>
          </div>

          <div className="bg-surface-container p-3 rounded-lg border border-surface-container-high mb-4">
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant mb-2">
              <span className="material-symbols-outlined text-[16px] text-tertiary">bolt</span>
              <span className="uppercase tracking-widest text-[10px] font-bold text-on-surface">TRIGGER:</span>
              AI Intent Score &ge; {HIGH_INTENT_DEAL_THRESHOLD} on the lead&apos;s record
            </div>
            <div className="w-[2px] h-3 bg-surface-container-highest ml-3 mb-2"></div>
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-primary">play_arrow</span>
              <span className="uppercase tracking-widest text-[10px] font-bold text-on-surface">ACTION:</span>
              Create Pipeline Deal (Stage: Opportunity) carrying the lead&apos;s recorded value
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-on-surface-variant border-t border-surface-container pt-3">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">done_all</span>
              {dealsCreated} {dealsCreated === 1 ? 'deal' : 'deals'} created
            </span>
            <span>{lastFired(lastDeal)}</span>
          </div>
          {dealsSkippedNoValue > 0 && (
            <p className="text-xs text-on-surface-variant mt-3">
              {dealsSkippedNoValue} {dealsSkippedNoValue === 1 ? 'evaluation was' : 'evaluations were'} skipped:
              the lead had high intent but no recorded value, so no deal amount was invented.
            </p>
          )}
        </div>

        {/* Native rule 2: low intent → nurture */}
        <div className="bg-surface-container-lowest border border-surface-container shadow-sm rounded-xl p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-tertiary/10 text-tertiary flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">assignment_turned_in</span>
              </div>
              <div>
                <h3 className="font-medium text-base font-bold text-on-surface">Low-Intent Nurture</h3>
                <span className="text-[11px] uppercase tracking-wider font-bold text-primary">Native rule · Always on</span>
              </div>
            </div>
          </div>

          <div className="bg-surface-container p-3 rounded-lg border border-surface-container-high mb-4">
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant mb-2">
              <span className="material-symbols-outlined text-[16px] text-tertiary">bolt</span>
              <span className="uppercase tracking-widest text-[10px] font-bold text-on-surface">TRIGGER:</span>
              AI Intent Score &lt; {LOW_INTENT_NURTURE_THRESHOLD} on the lead&apos;s record
            </div>
            <div className="w-[2px] h-3 bg-surface-container-highest ml-3 mb-2"></div>
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-primary">play_arrow</span>
              <span className="uppercase tracking-widest text-[10px] font-bold text-on-surface">ACTION:</span>
              Mark the lead NURTURE so follow-up sequences keep it warm
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-on-surface-variant border-t border-surface-container pt-3">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">done_all</span>
              {leadsNurtured} {leadsNurtured === 1 ? 'lead' : 'leads'} marked
            </span>
            <span>{lastFired(lastNurture)}</span>
          </div>
        </div>
      </div>

      {totalRuns === 0 && (
        <div className="bg-surface-container-lowest border border-surface-container rounded-xl p-6 text-sm text-on-surface-variant">
          No automation runs yet in this workspace. The rules evaluate each lead as soon as the
          Revenue Engine records an intent score on it, and every run is written to the audit log
          you see counted here.
        </div>
      )}
    </div>
  );
}
