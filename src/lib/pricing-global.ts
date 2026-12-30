/** Global pricing (30 Dec 2026): Nigeria naira + international USD.
 * Same pathway/guarantee; purchasing-power pricing by market.
 * USD collected by invoice to Grey Business USD account (manual
 * verification until automated USD checkout is test-proven).
 * Client always pays Meta directly in their own currency. */
export const GLOBAL_PRICING = {
  teardown: { NGN: 0, USD: 0 },
  audit: { NGN: 50000, USD: 149 },
  sprint: { NGN: 150000, USD: 599 },
  continuationMonthly: { NGN: 200000, USD: 799 },
  adsOnlySetup: { NGN: 75000, USD: 199 },
  adsOnlyMonthly: { NGN: 125000, USD: 499 },
  adsTest: { NGN: 90000, USD: 349 },
  adsTestSpendFloor: { NGN: 75000, USD: 250 },
  adSpendFloor30d: { NGN: 150000, USD: 500 },
  ticketFloor: { NGN: 150000, USD: 750 },
  cpqbCap: { NGN: 7500, USD: 25 },
  saasStarterMonthly: { NGN: 25000, USD: 29 },
  saasGrowthMonthly: { NGN: 50000, USD: 59 },
  saasScaleMonthly: { NGN: 100000, USD: 119 },
} as const;
export type PricingCurrency = 'NGN' | 'USD';

/** Productized bundles (30 Dec 2026): software workspace + done-for-you
 * service in one fixed price. Bundle price = the approved service price;
 * the matching workspace is included for the bundle term, then renews at
 * the normal SaaS plan price if the client keeps it. Ad spend is never
 * included — the client pays Meta directly. */
export const BUNDLE_PLANS = [
  {
    code: 'LAUNCH',
    name: 'Launch',
    tagline: 'Prove the offer before you commit to the Sprint.',
    price: GLOBAL_PRICING.adsTest,
    period: 'one-time · 14 days',
    software: 'Starter workspace included during the test',
    softwareRenewal: GLOBAL_PRICING.saasStarterMonthly,
    adSpendFloor: GLOBAL_PRICING.adsTestSpendFloor,
    featured: false,
    features: [
      '14-Day Ads Test: one offer, one campaign, built and launched for you',
      'Starter workspace included — team WhatsApp inbox, catalogue and booking',
      'Qualification questions and booking link set up for your offer',
      'Scoreboard: enquiries, conversations and booked calls; ad spend reconciled from Ads Manager (cost shown as not yet measured until reconciled)',
      'Your team answers WhatsApp in the inbox with our setup during the test',
    ],
    excluded: ['No booked-call guarantee', 'Existing Page and ad account required', 'Your own WhatsApp Business number required; connection and any template approval completed before ads-live'],
  },
  {
    code: 'GROWTH',
    name: 'Growth',
    tagline: 'The full done-for-you Sprint, software included.',
    price: GLOBAL_PRICING.sprint,
    period: 'one-time · 30 days from ads-live',
    software: 'Growth workspace included during the Sprint',
    softwareRenewal: GLOBAL_PRICING.saasGrowthMonthly,
    adSpendFloor: GLOBAL_PRICING.adSpendFloor30d,
    featured: true,
    features: [
      '20 qualified booked calls in 30 days — or we work free (conditions apply)',
      'Foundation build: Page, Instagram, ad account, funnel — set up with you in your name, subject to Meta approval and your documents',
      'Meta ads creative, copy, audiences and tracking, managed for you',
      'WhatsApp qualification and booking; reminders inside the 24-hour window, template reminders outside it once Meta approves the template on your number',
      'Guarantee caps: 1 offer, 1 location, 150 leads; calendar capacity and 48-hour approvals; clock pauses as agreed in writing',
      'Named human responder in agreed coverage; AI drafts, humans send',
      'Audit fee credited toward this bundle',
    ],
    excluded: [],
  },
  {
    code: 'SCALE',
    name: 'Scale',
    tagline: 'Keep the pipeline full after the Sprint proves it.',
    price: GLOBAL_PRICING.continuationMonthly,
    period: 'per month · after Sprint proof',
    software: 'Scale workspace included while subscribed',
    softwareRenewal: GLOBAL_PRICING.saasScaleMonthly,
    adSpendFloor: GLOBAL_PRICING.adSpendFloor30d,
    featured: false,
    features: [
      'Ongoing ads and follow-up optimisation, managed for you',
      'Scale workspace included — multi-pipeline, larger team, full scoreboard',
      'Weekly scorecard and kill/scale decisions on booked-call cost',
      'Founder-led coaching for your in-house setters and closers (scheduled sessions, capped)',
      'Priority escalation to the founder/manager',
    ],
    excluded: ['Starts after Sprint proof, eligibility and capacity check'],
  },
] as const;
export const USD_PAYMENT_NOTE =
  'International clients pay in USD by invoice to our Grey Business USD account; Nigerian clients pay in naira. Ad spend is always paid by you directly to Meta in your own currency — we never hold ad money.';
export const GLOBAL_TAGLINE = 'Built in Nigeria. Working with WhatsApp-first businesses in Nigeria and internationally.';
