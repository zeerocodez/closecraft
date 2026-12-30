import { redirect } from 'next/navigation';

/**
 * The audit workspace lives in admin (/admin/audits) — one home, so
 * operator bookmarks and the SOP's /operator/audits spec land there.
 * Role gating happens on the admin page and in every server action.
 */
export default function OperatorAuditsPage() {
  redirect('/admin/audits');
}
