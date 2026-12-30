/**
 * The five primary destinations of the CloseCraft workspace
 * (Platform Upgrade Phase 4 — one nav model).
 *
 * The desktop sidebar and the mobile bottom nav render THE SAME five
 * destinations with THE SAME labels from this single list, so the two
 * surfaces can never drift apart again (previously the bottom nav said
 * Command / Recover / Inbox / Pipeline / Deliver for destinations the
 * sidebar called Overview / Lead Recovery / Inbox / Sales Pipeline /
 * Customer Promises). Everything that is not one of these five lives one
 * level down, in the sidebar's Grow / Insights / Setup sections.
 *
 * Labels follow the plan's Phase 4 proposal (Overview, Inbox, Enquiries,
 * Pipeline, Follow-ups); hrefs are the long-standing routes — no link,
 * guide step or bookmark changes.
 */
export interface PrimaryNavItem {
  href: string;
  icon: string;
  label: string;
  exact?: boolean;
  /** Sidebar badge source (see /api/nav-counts). The bottom nav ignores it. */
  countKey?: 'newEnquiries' | 'followUpsDue' | 'unreadMessages';
}

export const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  // Inbox is the primary workspace (30 Dec 2026): enquiries are answered,
  // qualified and booked there, so it leads the nav on every surface.
  { href: '/inbox', icon: 'Inbox', label: 'Inbox', countKey: 'unreadMessages' },
  { href: '/dashboard', icon: 'TrendingUp', label: 'Overview', exact: true },
  { href: '/leads', icon: 'Users', label: 'Enquiries' },
  { href: '/pipeline', icon: 'Layers', label: 'Pipeline' },
  { href: '/today', icon: 'Clock', label: 'Follow-ups', countKey: 'followUpsDue' },
];
