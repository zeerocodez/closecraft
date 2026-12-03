/**
 * Ops script: publish the DSS Sprint curriculum into the LMS for one
 * organisation (Platform Upgrade Phase 1). This is the non-UI twin of
 * POST /api/dss/admin/load-sprint — same loader, same guards.
 *
 * Usage:
 *   npx tsx scripts/load-dss-sprint.ts --email admin@example.com [--org <organizationId>]
 *
 * Rules:
 * - The admin is identified by email and must be a platform SUPER_ADMIN
 *   or an OWNER/ADMIN member of the target organisation.
 * - The organisation is resolved from the admin's own memberships (or
 *   --org, which must be one of their admin memberships). It is never
 *   guessed from "the first organisation in the database".
 * - Idempotent: re-running refreshes content in place, never duplicates,
 *   never deletes. It does NOT run prisma/seed.ts and touches no other
 *   tenant.
 */

import { db } from '../src/lib/db';
import { loadSprintCourse, getSprintLoadStatus } from '../src/lib/dss/sprint-loader';
import { resolveDssAdmin } from '../src/lib/dss/admin-access';

function argValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const email = argValue('--email')?.trim().toLowerCase();
  const orgFlag = argValue('--org');
  if (!email) {
    console.error('Usage: npx tsx scripts/load-dss-sprint.ts --email <admin-email> [--org <organizationId>]');
    process.exit(1);
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No user account found for ${email}.`);
    process.exit(1);
  }

  // Candidate orgs: the admin's OWNER/ADMIN memberships (or every org for
  // a SUPER_ADMIN when --org is given).
  const memberships = await db.organizationMember.findMany({
    where: { userId: user.id, role: { in: ['OWNER', 'ADMIN'] } },
    select: { organizationId: true, role: true },
  });
  let candidateOrgIds = memberships.map((m) => m.organizationId);
  if (user.role === 'SUPER_ADMIN' && orgFlag) candidateOrgIds = [orgFlag];
  if (orgFlag) {
    if (!candidateOrgIds.includes(orgFlag)) {
      console.error(`--org ${orgFlag} is not one of ${email}'s admin organisations.`);
      process.exit(1);
    }
    candidateOrgIds = [orgFlag];
  }
  if (candidateOrgIds.length === 0) {
    console.error(`${email} is not an OWNER/ADMIN of any organisation.`);
    process.exit(1);
  }
  if (candidateOrgIds.length > 1) {
    console.error(
      `${email} administers ${candidateOrgIds.length} organisations. Re-run with --org <organizationId>:\n` +
        candidateOrgIds.map((id) => `  ${id}`).join('\n'),
    );
    process.exit(1);
  }

  const organizationId = candidateOrgIds[0];
  const admin = await resolveDssAdmin(db as any, { userId: user.id, organizationId });
  if (!admin) {
    console.error(`Admin guard refused ${email} for organisation ${organizationId}.`);
    process.exit(1);
  }

  const before = await getSprintLoadStatus(db as any, organizationId);
  console.log(`Before: loaded=${before.loaded} modules=${before.modules} lessons=${before.lessons}`);

  const summary = await loadSprintCourse(db as any, {
    organizationId,
    actorUserId: admin.userId,
  });
  console.log('Loader summary:', JSON.stringify(summary, null, 2));

  const after = await getSprintLoadStatus(db as any, organizationId);
  console.log(`After: loaded=${after.loaded} modules=${after.modules} lessons=${after.lessons} courseId=${after.courseId}`);
  if (!after.loaded) {
    console.error('Verification failed: Sprint content is not fully loaded.');
    process.exit(1);
  }
  console.log('Done. Sprint curriculum is published for this organisation.');
}

main()
  .catch((error) => {
    console.error('Sprint load failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
