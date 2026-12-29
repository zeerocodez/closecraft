/**
 * Organisation data-export / ownership manifest — pure builder.
 *
 * The export endpoint (owner/admin only, org-scoped) gathers rows; this
 * builder is the last line of defence before serialisation:
 *  - strips credential material even if a caller selected it by mistake
 *    (WhatsApp/Meta access tokens, password hashes, invite tokens,
 *    session tokens, verification codes)
 *  - drops rows whose organizationId does not match the export's tenant
 *  - states counts, truncation, and who exported, so the file is an
 *    ownership record and not a silent partial dump
 */

const SECRET_KEYS = new Set([
  'whatsappAccessToken',
  'metaAccessToken',
  'accessToken',
  'refreshToken',
  'passwordHash',
  'password',
  'token',
  'sessionToken',
  'emailVerificationCode',
  'apiKey',
  'secret',
]);

export function stripSecrets<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripSecrets(item)) as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEYS.has(key)) continue;
      out[key] = stripSecrets(entry);
    }
    return out as T;
  }
  return value;
}

export interface OwnershipExportInput {
  organization: Record<string, unknown> & { id: string; name: string; slug: string };
  exportedBy: { userId: string; role: string };
  members: Array<Record<string, unknown>>;
  leads: Array<Record<string, unknown>>;
  deals: Array<Record<string, unknown>>;
  appointments: Array<Record<string, unknown>>;
  followUpTasks: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
  /** True when any collection hit its page limit. */
  truncated: Record<string, boolean>;
  nextLeadCursor?: string | null;
  now?: Date;
}

export function buildOwnershipExport(input: OwnershipExportInput) {
  const orgId = input.organization.id;
  const onlyThisTenant = (rows: Array<Record<string, unknown>>) =>
    rows.filter(
      (row) =>
        row.organizationId === undefined ||
        row.organizationId === null ||
        row.organizationId === orgId
    );

  const members = onlyThisTenant(input.members);
  const leads = onlyThisTenant(input.leads);
  const deals = onlyThisTenant(input.deals);
  const appointments = onlyThisTenant(input.appointments);
  const followUpTasks = onlyThisTenant(input.followUpTasks);
  const auditLogs = onlyThisTenant(input.auditLogs);

  return stripSecrets({
    exportType: 'ORGANIZATION_OWNERSHIP_EXPORT',
    exportTimestamp: (input.now ?? new Date()).toISOString(),
    organization: {
      id: input.organization.id,
      name: input.organization.name,
      slug: input.organization.slug,
      status: input.organization.status ?? null,
      plan: input.organization.plan ?? null,
      whatsappNumber: input.organization.whatsappNumber ?? null,
      createdAt: input.organization.createdAt ?? null,
    },
    ownership: {
      statement:
        'This export contains the customer data held for this organisation in CloseCraft. ' +
        'Integration credentials (WhatsApp/Meta tokens) and account passwords are never exported; ' +
        'reconnect integrations in the destination system instead.',
      exportedByUserId: input.exportedBy.userId,
      exportedByRole: input.exportedBy.role,
      memberCount: members.length,
      owners: members
        .filter((m) => m.role === 'OWNER')
        .map((m) => ({ userId: m.userId ?? null, email: m.email ?? null })),
    },
    counts: {
      members: members.length,
      leads: leads.length,
      deals: deals.length,
      appointments: appointments.length,
      followUpTasks: followUpTasks.length,
      auditLogs: auditLogs.length,
    },
    truncated: input.truncated,
    nextLeadCursor: input.nextLeadCursor ?? null,
    data: {
      members,
      leads,
      deals,
      appointments,
      followUpTasks,
      auditLogs,
    },
  });
}
