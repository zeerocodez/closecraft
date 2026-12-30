export interface HomepageFaqItem {
  q: string;
  a: string;
}

/**
 * Homepage FAQs (DFY rework, 29 Dec 2026): questions about the
 * done-for-you Qualified Pipeline Sprint, plain language, only claims
 * CloseCraft can honour today. Feeds visible FAQ + FAQ JSON-LD.
 */
export const HOMEPAGE_FAQS: HomepageFaqItem[] = [
  { q: 'What does CloseCraft do?', a: 'We build and run your client-acquisition path: Facebook Page, Instagram and ad account in your name, landing page and funnel, Meta ads, WhatsApp qualification and appointment booking. You take qualified booked calls and close the sale.' },
  { q: 'Who is the Sprint for?', a: 'Any business with a proven offer, an average ticket of ₦500,000 or more (or ₦500,000 first-year client value), healthy margins and calendar capacity to take calls. Below ₦500,000, five booked calls cannot cover the Sprint fee plus ad spend, so we check the maths in the free teardown or the Audit first and only quote the guarantee where it works.' },
  { q: 'What exactly is guaranteed?', a: '5 qualified booked calls within 14 days of ads going live, against qualification criteria we agree and sign before launch. If we miss, we work free for up to 30 more days until delivered, then credit the fee pro-rata. We do not guarantee revenue or closed sales — closing stays with you.' },
  { q: 'What does it cost, in full?', a: 'The 14-Day Qualified Pipeline Sprint is ₦295,000 — the same price and the same pathway for every client — 50% to start and 50% at ads-live. You also fund at least ₦250,000 of ad spend, paid by you directly to Meta — we never hold ad money. The ₦50,000 Audit is credited toward the Sprint.' },
  { q: 'I have no Page, Instagram or ad account. Can you still help?', a: 'Yes — creating and linking them is included, in your name and owned by you. Starting from zero adds 3–5 build days, and the 14-day clock starts when ads go live, not when you sign.' },
  { q: 'Who owns the assets and data?', a: 'You do: Business Portfolio, Page, Instagram, ad account, pixel, domain, WhatsApp number, audiences and lead data. CloseCraft works through revocable partner access and is never your sole admin.' },
  { q: 'Will AI message my customers on its own?', a: 'No. AI drafts, a named human sends. Enquiries are answered in under a minute in coverage hours, qualified against your signed criteria, and booked with reminders. Nothing autonomous, no supplied closers.' },
  { q: 'What is the free Lead Leak Teardown?', a: 'We test your current ad-to-WhatsApp path and show you reply-time and follow-up gaps with screenshots. If the Sprint cannot work for your offer, we say so — the teardown is the honest first step, not a pitch in disguise.' },
  { q: 'Can I just use the software instead?', a: 'Yes. CloseCraft software starts at ₦15,000/month with a 7-day free trial if you prefer to run follow-up yourself. DSS also trains your in-house sales team. The Sprint is for businesses that want it done for them.' },
];
