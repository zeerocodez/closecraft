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
  { q: 'Who is the Sprint for?', a: 'Any business with a proven offer, an average ticket of ₦100,000 or more (or ₦100,000 first-year client value), healthy margins and calendar capacity to take 20 calls. We check your margin and close-rate maths in the free teardown or the Audit first and only quote the guarantee where it works for both sides.' },
  { q: 'What exactly is guaranteed?', a: '20 qualified booked calls within 30 days of ads going live, against qualification criteria we agree and sign before launch. If we miss, we work free for up to 30 more days until delivered, then credit the fee pro-rata. We do not guarantee revenue or closed sales — closing stays with you.' },
  { q: 'What does it cost, in full?', a: 'The 30-Day Qualified Pipeline Sprint is ₦120,000 in Nigeria / $499 international — one proven pathway tailored to your offer, criteria, catalogue and tone — 50% to start and 50% at ads-live. You also fund at least ₦150,000 / $500 of ad spend over the 30 days, paid by you directly to Meta in your own currency — we never hold ad money. The Audit (₦50,000 / $149) is credited toward the Sprint. International clients pay USD by invoice to our Grey Business USD account.' },
  { q: 'I have no Page, Instagram or ad account. Can you still help?', a: 'Yes — creating and linking them is included, in your name and owned by you. Starting from zero adds 3–5 build days, and the 30-day clock starts when ads go live, not when you sign.' },
  { q: 'Who owns the assets and data?', a: 'You do: Business Portfolio, Page, Instagram, ad account, pixel, domain, WhatsApp number, audiences and lead data. CloseCraft works through revocable partner access and is never your sole admin.' },
  { q: 'Will AI message my customers on its own?', a: 'No. AI drafts, a named human sends. Enquiries are answered in under a minute during coverage hours agreed in writing before launch and staffed by a named responder with a backup; outside coverage they are captured, assigned and answered first thing in the next coverage window. They are qualified against your signed criteria and booked with reminders. Nothing autonomous, no supplied closers.' },
  { q: 'What is the free Lead Leak Teardown?', a: 'Send your Page, Instagram or website and the WhatsApp number enquiries land on — no call needed to start. We review the public path a customer takes and send back your 3 biggest leaks with screenshots as evidence, the fix order and a plain fit verdict, walked through on a 15-minute call or by voice notes. No obligation: if the Sprint cannot work for your offer, we say so.' },
  { q: 'What does under a minute in coverage mean?', a: 'Coverage hours are agreed with you in writing before launch and staffed by a named responder with a backup. The clock runs from the WhatsApp enquiry arriving to the first human-sent reply; a waiting reply escalates to backup at 5 minutes and a manager at 15. Outside coverage, enquiries are captured and assigned, with the first human reply at the start of the next coverage window. Reply times show on your daily dashboard.' },
  { q: 'Who will I deal with?', a: 'Emmanuel Effiong, founder and operator of CloseCraft HQ (Zeerocodes Automation Limited, RC 8181339, Uyo, Akwa Ibom, Nigeria). You speak with him before paying, and he will tell you plainly if the Sprint maths does not work for your business.' },
  { q: 'Can I just use the software instead?', a: 'Yes. CloseCraft software starts at ₦15,000/month in Nigeria / $29/month international with a 7-day free trial if you prefer to run follow-up yourself. DSS also trains your in-house sales team. The Sprint is for businesses that want it done for them.' },
];
