/**
 * DSS Help Centre content (11 Dec 2026). Plain answers from real
 * product facts only — prices, guarantee and mechanics mirror the
 * live catalogue; update here when they change.
 */
export type HelpArticle = { q: string; a: string };
export type HelpGroup = { title: string; articles: HelpArticle[] };

export const DSS_HELP_GROUPS: HelpGroup[] = [
  {
    title: 'How DSS works',
    articles: [
      { q: 'What is DSS, in one sentence?', a: 'Digital Sales School trains complete beginners into remote setters and closers — taught, practised against AI buyers, scored openly, certified, and put in front of paid work. A setter books interested buyers into sales calls; a closer runs the call and turns interest into a signed deal.' },
      { q: 'I have never sold anything. Where do I start?', a: 'Start with the free masterclass, then DSS Starter (₦20,000). Starter assumes zero experience and explains every word. If you continue to the Sprint or Flagship, your full ₦20,000 is credited — you never pay for it twice.' },
      { q: 'How does learning work here?', a: 'Teach first, then guided practice, then scored practice. You are never scored on something nobody taught you. Lessons are short, interactive and phone-friendly, with quick checks and real-life scenarios. Your dashboard always shows one clear next step.' },
      { q: 'What happens after I pay?', a: 'Pay → check your email → set your password → start Lesson 1. Your account and enrolment are created automatically for the email you paid with, and you are placed in a cohort and study pod. If you already have an account with that email, the course is added to it.' },
      { q: 'I bought DSS on Nestuge or Selar. How do I start?', a: 'Do not pay or enrol again. Go to closecrafthq.com/dss/claim and register your purchase with the email you paid with, your order reference and the programme you bought. We match it to the Nestuge/Selar sale record, enrol you once, and email your sign-in link — normally within one business day. One purchase enrols one student; if you ever paid twice by mistake, contact us and we will refund the duplicate.' },
      { q: 'I paid but cannot find my account email. What do I do?', a: 'Check spam/promotions for an email from DSS with the subject "Welcome to DSS — set your password". The link works once and expires in 7 days. Still stuck? Email dss@closecrafthq.com with your payment reference and we will send a fresh link. Your place and payment are safe.' },
    ],
  },
  {
    title: 'Prices, instalments and refunds',
    articles: [
      { q: 'What does each programme cost?', a: 'Free masterclass: ₦0. DSS Starter: ₦20,000 (fully credited on upgrade). 4-Week Career Sprint: ₦150,000 (pod mentor, portfolio projects, interview prep, 30 days career support included). Flagship routes (Setters, Closers, Live Role Plays & Internship): ₦150,000 each. Both Routes bundle: ₦250,000, with a founding-cohort price of ₦225,000 for the January 2027 cohort. Outside Nigeria, pay in US dollars at checkout — Sprint $199, Flagship routes $150 each, Both Routes bundle $250. First-cohort scholarship holders pay their locked rate (₦50,000 Sprint/routes, ₦75,000 Both Routes); anyone who applied before 15 December 2026 keeps the price they were shown.' },
      { q: 'How do instalments work?', a: 'Every programme can split into 2 instalments; Both Routes also offers 3. You pay the first instalment to enrol; the balance stays on your dashboard. The total is the same as paying in full — no extra fee for splitting. We email a reminder before your balance is due, and if money is tight, talk to us before the due date so we can agree a plan.' },
      { q: 'How does the 30-day money-back guarantee work?', a: 'It covers the 4-Week Career Sprint only. If the Sprint is not right for you within 30 days, ask for a refund under the terms on our refund policy page. It does not cover the other programmes.' },
      { q: 'How does the Starter credit work?', a: 'Pay ₦20,000 for Starter. When you later enrol in the Sprint or any Flagship route with the same email address, that ₦20,000 comes off the fee automatically at checkout.' },
      { q: 'My payment failed or was charged twice. Help?', a: 'Do not pay again straight away. Email dss@closecrafthq.com with the email you paid with and any payment reference from your bank alert. We reconcile against Paystack records and either activate your enrolment or refund the duplicate.' },
    ],
  },
  {
    title: 'Cohorts, pods and live class',
    articles: [
      { q: 'What is a cohort? What is a pod?', a: 'A cohort is a group of students who start together (January cohort is capped at 45). Inside it, you learn in a pod of 10–15 classmates with a coach. Your pod studies together in the Help Room, and your coach gives feedback on practice chats within 24 hours.' },
      { q: 'What is the readiness check?', a: 'A short, plain check when you apply — reading comprehension, device, internet, power plan and weekly hours. It never rejects you by itself; it tells us how to support you, and tells you honestly what to fix before you start. We check readiness, not pedigree.' },
      { q: 'What is the weekend live class?', a: 'Every weekend your cohort meets live online (Google Meet or Zoom) with faculty. Bring questions — submit them beforehand from your dashboard. Audio-only is fine if data is tight, and the replay is posted afterwards for anyone who missed it. We email a reminder the day before and on the morning.' },
      { q: 'What if I fall behind?', a: 'Your progress is saved and your dashboard shows a shame-free catch-up step — usually one 15-minute lesson. Pods and coaches exist so nobody quietly disappears. Tell your coach early; catching up is normal.' },
    ],
  },
  {
    title: 'Drills, certification and placement',
    articles: [
      { q: 'What are practice drills?', a: 'Chats with AI buyers who behave like real prospects — objections, price questions, silence. You practise guided first (hints, no score), then scored. Feedback points you to the exact lesson that teaches each skill.' },
      { q: 'How is certification scored?', a: 'Openly. The rubric is published: 8 skills, 0–2 points each, 16 total. Pass mark is 12 of 16. A compliance breach or an invented claim fails a drill regardless of score — honesty is part of the standard employers trust. Your certificate is verifiable by anyone with its code.' },
      { q: 'Will you get me a job?', a: 'No school can promise that, and we do not. We train you, score you openly, and give you assessed work plus a verifiable certificate to show employers. Certified graduates enter Stage 5 live practice and placement: matched with real employers as assignments arise, paid directly by the employer. We publish our completion and placement outcomes with denominators — check the Outcomes page.' },
      { q: 'What do remote setters and closers earn?', a: 'Advertised ranges (December 2026, not a promise): ramped offshore setters commonly advertise around $800–$1,800/month; closers commonly earn 10–15% of cash collected, sometimes with a base. Your results depend on effort, skill and the role. Beware anyone guaranteeing income — and never pay to apply for a job.' },
    ],
  },
  {
    title: 'Account and contact',
    articles: [
      { q: 'How do I turn off reminder nudges?', a: 'Every nudge email has a "Turn them off" link. Receipts, account and class emails still arrive — those are part of your enrolment.' },
      { q: 'How do I contact a human?', a: 'Email dss@closecrafthq.com, or use Ask for help in your dashboard. Students also have the Help Room for classmate help and the weekend live class for faculty. For payment problems, include your payment reference so we can find you fast.' },
    ],
  },
];
