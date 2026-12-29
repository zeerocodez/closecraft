/**
 * Client-ownership checklist (Slice C guardrails, 29 Dec 2026).
 *
 * The DFY promise is that the client owns the assets: their Facebook
 * Page, Instagram account, ad account, WhatsApp Business Account
 * (WABA) and their lead data — CloseCraft holds revocable access,
 * never ownership. This pure builder turns the workspace's real
 * stored connection state into that checklist so Settings can show
 * what is actually connected, what still needs the client's action,
 * and what CloseCraft cannot verify from stored data.
 *
 * Honesty rules:
 * - A status is CONNECTED only when stored records prove it.
 * - Instagram has no stored asset/token in CloseCraft today (no IG
 *   field on any model), so it is NOT_VERIFIABLE — never dressed up
 *   as connected because a Page or portfolio exists.
 * - "Revocable" names the real disconnect routes that wipe stored
 *   credentials; it does not claim Meta-side revocation CloseCraft
 *   cannot perform for the client.
 */

export type OwnershipStatus = 'CONNECTED' | 'ACTION_NEEDED' | 'NOT_VERIFIABLE';

export interface OwnershipChecklistItem {
  key: string;
  label: string;
  status: OwnershipStatus;
  detail: string;
  /** Where the client acts, when there is an in-app action. */
  actionHref?: string;
  actionLabel?: string;
}

export interface OwnershipInput {
  /** Meta integration row state, or null when never connected. */
  metaIntegration: {
    status: string;
    businessPortfolioName?: string | null;
  } | null;
  /** Active connected Pages (name + id), client-owned assets. */
  activePages: { pageId: string; pageName: string }[];
  /** Active ad accounts visible through the client's Meta access. */
  activeAdAccounts: { adAccountId: string; name: string }[];
  /** Tenant's own WhatsApp connection state. */
  whatsapp: {
    connected: boolean;
    displayPhoneNumber?: string | null;
    hasWabaId: boolean;
  };
  /** Whether the caller may run the owner/admin data export. */
  canExportData: boolean;
  /** Leads stored for the workspace (data the client can export). */
  leadCount: number;
}

export function buildOwnershipChecklist(input: OwnershipInput): OwnershipChecklistItem[] {
  const metaConnected = input.metaIntegration?.status === 'CONNECTED';
  const portfolio = input.metaIntegration?.businessPortfolioName?.trim();

  const pageItem: OwnershipChecklistItem =
    metaConnected && input.activePages.length > 0
      ? {
          key: 'facebook_page',
          label: 'Facebook Page (client-owned)',
          status: 'CONNECTED',
          detail: `${input.activePages.map((p) => p.pageName).join(', ')} connected through your Meta access${
            portfolio ? ` (${portfolio})` : ''
          }. The Page stays in your Business Portfolio; CloseCraft only holds the access you granted.`,
          actionHref: '/settings#meta-ads',
          actionLabel: 'Manage Page access',
        }
      : {
          key: 'facebook_page',
          label: 'Facebook Page (client-owned)',
          status: 'ACTION_NEEDED',
          detail: metaConnected
            ? 'Meta is connected but no active Page is selected. Connect the Page your business owns so lead ads route to this workspace.'
            : 'No Facebook Page is connected yet. Connect Meta with the account that owns your Page — never a Page created under someone else\u2019s portfolio.',
          actionHref: '/settings#meta-ads',
          actionLabel: 'Connect Meta',
        };

  const instagramItem: OwnershipChecklistItem = {
    key: 'instagram',
    label: 'Instagram account (client-owned)',
    status: 'NOT_VERIFIABLE',
    detail:
      'CloseCraft stores no Instagram asset or token, so this cannot be verified here. Confirm in Meta Business Settings that your Instagram account sits in your own Business Portfolio and is linked to your Page; ad access then flows through your ad account.',
    actionHref: '/settings#meta-ads',
    actionLabel: 'Review Meta connection',
  };

  const adItem: OwnershipChecklistItem =
    metaConnected && input.activeAdAccounts.length > 0
      ? {
          key: 'ad_account',
          label: 'Ad account (client-owned, client-funded)',
          status: 'CONNECTED',
          detail: `${input.activeAdAccounts.map((a) => a.name).join(', ')} visible through your Meta access. Ad spend is billed by Meta to your ad account — CloseCraft never bundles or holds your ad spend.`,
          actionHref: '/settings#meta-ads',
          actionLabel: 'Manage ad access',
        }
      : {
          key: 'ad_account',
          label: 'Ad account (client-owned, client-funded)',
          status: 'ACTION_NEEDED',
          detail:
            'No active ad account is visible yet. The ad account must be created inside your Business Portfolio with your payment method, so spend, audiences and history remain yours if you ever leave.',
          actionHref: '/settings#meta-ads',
          actionLabel: 'Connect Meta',
        };

  const whatsappItem: OwnershipChecklistItem = input.whatsapp.connected
    ? {
        key: 'whatsapp_waba',
        label: 'WhatsApp Business number & WABA (client-owned)',
        status: input.whatsapp.hasWabaId ? 'CONNECTED' : 'ACTION_NEEDED',
        detail: input.whatsapp.hasWabaId
          ? `${input.whatsapp.displayPhoneNumber || 'Your number'} is connected from your own WhatsApp Business Account. Replies send from your number; there is no shared CloseCraft gateway number.`
          : `${input.whatsapp.displayPhoneNumber || 'Your number'} is connected without a WhatsApp Business Account ID, so inbound messages may not be subscribed. Reconnect with the WABA ID from your Meta Business Settings.`,
        actionHref: '/settings#whatsapp',
        actionLabel: 'Manage WhatsApp',
      }
    : {
        key: 'whatsapp_waba',
        label: 'WhatsApp Business number & WABA (client-owned)',
        status: 'ACTION_NEEDED',
        detail:
          'No WhatsApp number is connected. Tenants bring their own WhatsApp Business number from their own WABA — CloseCraft does not send from a shared gateway.',
        actionHref: '/settings#whatsapp',
        actionLabel: 'Connect WhatsApp',
      };

  const dataItem: OwnershipChecklistItem = {
    key: 'lead_data_export',
    label: 'Lead & conversation data (exportable)',
    status: input.canExportData ? 'CONNECTED' : 'ACTION_NEEDED',
    detail: input.canExportData
      ? `${input.leadCount.toLocaleString()} lead${input.leadCount === 1 ? '' : 's'} stored for this workspace. As owner/admin you can export the workspace archive (JSON) at any time; the export reports its record count and whether it was truncated.`
      : 'Workspace data export is restricted to Owners and Admins. Ask a workspace owner/admin to run the export, or have your role raised.',
    ...(input.canExportData
      ? { actionHref: '/api/privacy/export', actionLabel: 'Export workspace data (JSON)' }
      : {}),
  };

  const revocableItem: OwnershipChecklistItem = {
    key: 'revocable_access',
    label: 'Revocable access',
    status: 'CONNECTED',
    detail:
      'Disconnecting WhatsApp or Meta in Settings wipes the stored credentials for this workspace immediately, and you can also remove CloseCraft\u2019s access inside your own Meta Business Settings at any time. Your Page, ad account, WABA and data remain yours either way.',
    actionHref: '/settings#meta-ads',
    actionLabel: 'Review connections',
  };

  const auditItem: OwnershipChecklistItem = {
    key: 'audit_trail',
    label: 'Audit trail for sensitive actions',
    status: 'CONNECTED',
    detail:
      'Connection changes, automation kill-switch changes, AI settings changes, data exports and agent approvals/rejections are written to this workspace\u2019s audit log with the actor and time.',
  };

  return [pageItem, instagramItem, adItem, whatsappItem, dataItem, revocableItem, auditItem];
}
