export interface HomepageFaqItem {
  q: string;
  a: string;
}

/**
 * Homepage FAQs (LIO light-theme redesign, Dec 2026): rewritten to the
 * questions buyers actually ask, in plain language, with only claims
 * CloseCraft can prove today. This data feeds both the visible FAQ
 * section and the FAQ JSON-LD in (marketing)/page.tsx — the two must
 * never diverge.
 */
export const HOMEPAGE_FAQS: HomepageFaqItem[] = [
  {
    q: 'What is CloseCraft HQ?',
    a: 'CloseCraft HQ is an AI revenue operations and lead recovery platform by Zeerocodes Automation Limited. It brings the enquiries your advertising generates into one workspace, makes sure each one gets a first reply drafted in minutes for your approval, plus consistent follow-up, and shows you the outcome of every conversation.',
  },
  {
    q: 'Who is CloseCraft built for?',
    a: 'Businesses that run ads and sell through conversation. Our launch markets are real estate and education & training businesses in Lagos, and the same follow-up problem shows up for clinics, solar firms, agencies, consultants and B2B teams anywhere.',
  },
  {
    q: 'How do enquiries from Meta Ads and WhatsApp get into CloseCraft?',
    a: 'You connect your Meta ad account and your WhatsApp Business number to your workspace. From then on, Meta Lead Ads, click-to-WhatsApp ads and your website forms deliver every enquiry into one inbox, with the campaign that produced it attached — nothing waits inside an ad account or on one person’s phone.',
  },
  {
    q: 'Do I need my own WhatsApp Business number?',
    a: 'Yes. CloseCraft works on your own WhatsApp Business number and your own ad account, so your customer conversations and your audience always belong to your business, never to us.',
  },
  {
    q: 'How fast is the first reply to a new enquiry?',
    a: 'Drafted in minutes. Approved by you. Sent in business hours. The Lead Recovery Agent drafts the first response within minutes of a new enquiry arriving; you approve, edit or reject it, and approved messages go out between 08:00 and 20:00 Lagos time. Speed matters: research on 15,000+ leads found that replying within 5 minutes instead of 30 makes a business about 21× more likely to qualify that lead (Lead Response Management study, 2007).',
  },
  {
    q: 'Will the AI message my customers without my approval?',
    a: 'No. Nothing sends without your approval: every draft waits in an approval queue for you to approve, edit or reject, and approved messages go out in business hours (08:00–20:00 Lagos). Your team can step into any conversation at any point, and the full history stays on the lead’s record.',
  },
  {
    q: 'Does CloseCraft replace my sales team?',
    a: 'No. CloseCraft handles speed, consistency and memory — the first reply, the follow-ups nobody remembered, the next step on every lead. Judgement, negotiation and closing stay with your people. We do not currently supply closers or appointment setters; DSS Team Sprint trains your in-house sales team.',
  },
  {
    q: 'What does CloseCraft cost?',
    a: 'In Nigeria: Starter is ₦15,000/month, Growth is ₦35,000/month, Scale is ₦75,000/month, and Enterprise is priced by quotation. Plans are priced and paid in naira. Every plan starts with a 7-day free trial, no card required. Full plan details live on the pricing page.',
  },
  {
    q: 'How does the 7-day free trial work?',
    a: 'Every new workspace gets 7 days free, with no credit card required upfront. Connect your channels, bring in your enquiries and run real follow-up before you choose a paid plan. There is no automatic charge when the trial ends.',
  },
  {
    q: 'What is Lead Recovery?',
    a: 'Lead Recovery works the enquiries you already paid for and never closed. You import past enquiries from spreadsheets or chat exports, contacts who opted out are removed, and CloseCraft runs an approval-gated reactivation campaign over WhatsApp. Campaigns are priced by contact volume, from ₦25,000.',
  },
  {
    q: 'What happens if a payment fails or my subscription expires?',
    a: 'A failed renewal triggers notifications and a 5-day grace period so your team can sort payment without losing work. Even if a subscription later suspends or expires, CloseCraft never deletes your leads, conversation history or audit logs.',
  },
  {
    q: 'Is my customer data shared with other businesses?',
    a: 'No. Every lead, conversation, AI operation and invoice is scoped to your organisation on the server. Cross-tenant access is blocked at the API and database layer, and AI context never retrieves data from another business.',
  },
  {
    q: 'Are the numbers and results on this page real?',
    a: 'The workspace shown on this page is a labelled demo with sample data, so you can see how the product works. CloseCraft does not publish invented results: when customers have outcomes they agree to share, real case studies will appear here with their names on them.',
  },
  {
    q: 'Do you guarantee leads or sales?',
    a: 'We do not guarantee a specific number of leads or closed sales. Results depend on your offer, your pricing, your audience and how consistently enquiries are followed up — CloseCraft exists to fix the follow-up part. Training and managed sales services are available separately from the software, and training does not guarantee employment.',
  },
];
