export type DSSInstalmentPlan = {
  /** Number of instalments the full fee splits into. */
  count: 2 | 3;
  /** Per-instalment amount against the full (undiscounted) fee. */
  perInstalmentNGN: number;
  perInstalmentKobo: number;
};

export type DSSProduct = {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  priceNGN: number;
  priceUSD: number;
  priceKobo: number;
  /**
   * Approved instalment schedule for this product's full fee (Emmanuel,
   * 4 Dec 2026): 2 equal instalments. At checkout the split is applied to
   * the learner's actual payable amount (after any discount), so a
   * discounted fee splits into two equal halves of the discounted total.
   */
  instalmentPlan: DSSInstalmentPlan;
  /** Instalment counts checkout may offer for this product. */
  instalmentOptions: Array<2 | 3>;
  /** Founding-cohort payable (NGN) when it differs from list price. */
  foundingPriceNGN?: number;
  /** 30-day money-back guarantee applies (Career Sprint). */
  moneyBackGuaranteeDays?: number;
  savingsNGN?: number;
  savingsUSD?: number;
  badge?: string;
  isPopular?: boolean;
  isBestValue?: boolean;
  duration: string;
  schedule: string;
  targetAudience: string;
  modulesIncluded: number[]; // module numbers (1-8)
  features: string[];
  deliverables: string[];
  certificationName: string;
  affiliateCommissionNGN: number;
  affiliateCommissionUSD: number;
};

export const DSS_PRODUCTS: DSSProduct[] = [
  {
    id: 'dss-setters-route',
    slug: 'dss-setters-route',
    title: 'Setters Route',
    shortTitle: 'Setters',
    tagline: 'Outbound Pipeline, Prospecting & Appointment Setting',
    description:
      'Master multi-channel outbound prospecting (WhatsApp, LinkedIn, Email), buyer qualification matrices, and calendar triage. Book high-intent qualified discovery calls into Closers’ pipelines.',
    priceNGN: 150000,
    priceUSD: 150,
    priceKobo: 15000000, // ₦150,000 in kobo (15 Dec 2026: mentors/projects/career/interview built in)
    instalmentPlan: { count: 2, perInstalmentNGN: 75000, perInstalmentKobo: 7500000 }, // 2 × ₦75,000
    instalmentOptions: [2],
    badge: 'Pipeline Starter',
    isPopular: false,
    duration: '3 Weeks • Live Coaching & Exercises',
    schedule: 'Mondays & Wednesdays 7:00 PM - 8:30 PM WAT',
    targetAudience: 'Aspiring SDRs, BDRs, Appointment Setters, Lead Gen Freelancers & Founders wanting inbound/outbound pipeline flow.',
    modulesIncluded: [1, 2, 3],
    features: [
      'Modules 1 to 3 of the DSS Core Curriculum',
      'The Outbound Appointment Setting Master Playbook',
      '10 Battle-Tested Cold Outreach Templates (WhatsApp & LinkedIn)',
      'Scored Meeting-Booking Roleplay Evaluation with Feedback',
      'Closecraft Inbound & Outbound Pipeline Qualification Workspace',
      'Direct Setter Listing in Closecraft Talent Registry',
    ],
    deliverables: [
      'Calibrated 60-Second Value Pitch & Offer Factsheet',
      'Justified Buyer Profile (ICP) for 20 Researched Prospects',
      'Scored Meeting-Booking Audio/Text Roleplay Submission',
    ],
    certificationName: 'Certified High-Ticket Appointment Setter (DSS-SDR)',
    affiliateCommissionNGN: 52500, // 35% of ₦150,000
    affiliateCommissionUSD: 52.5,
  },
  {
    id: 'dss-closers-route',
    slug: 'dss-closers-route',
    title: 'Closers Route',
    shortTitle: 'Closers',
    tagline: 'Diagnostic Discovery, High-Ticket Negotiation & Deal Closing',
    description:
      'Master diagnostic discovery calls, value framing, proposal engineering, and high-stakes negotiation. Turn hesitant, price-sensitive prospects into signed contracts and cleared payments.',
    priceNGN: 150000,
    priceUSD: 150,
    priceKobo: 15000000,
    instalmentPlan: { count: 2, perInstalmentNGN: 75000, perInstalmentKobo: 7500000 }, // 2 × ₦75,000
    instalmentOptions: [2],
    badge: 'High-Ticket Specialist',
    isPopular: true,
    duration: '4 Weeks • Intensive Deal Closing',
    schedule: 'Mondays & Wednesdays 7:00 PM - 8:30 PM WAT',
    targetAudience: 'Remote Closers, B2B Founders, Agency Leaders, High-Ticket Consultants seeking deal-closing mastery.',
    modulesIncluded: [4, 5, 6, 7],
    features: [
      'Modules 4 to 7 of the DSS Core Curriculum',
      'The Million-Dollar Call Framework & Diagnostic Questioning Tree',
      'Objection Battlecard System ("Too Expensive", "Consult Partner", "Not Now")',
      'High-Ticket Proposal Architecture & Value Anchoring Strategy',
      'Authorized Negotiation & Payment Collection Procedures',
      'Closecraft AI CRM Opportunity & Follow-up Discipline Engine',
    ],
    deliverables: [
      'Observed Live Discovery Call Scored against DSS Rubric',
      'Bespoke High-Ticket Proposal Matched to Agreed Need',
      'Objection Response Battlecard & Negotiation Submission',
    ],
    certificationName: 'Certified High-Ticket Remote Closer (DSS-CHTC)',
    affiliateCommissionNGN: 52500, // 35% of ₦150,000
    affiliateCommissionUSD: 52.5,
  },
  {
    id: 'dss-live-roleplay-internship',
    slug: 'dss-live-roleplay-internship',
    title: 'Live Role Plays & Internship Track',
    shortTitle: 'Live Role Plays / Internship',
    tagline: 'Live Buyer Sparring, Observed Rubrics & Closer Pool Eligibility',
    description:
      'Intensive live sparring with simulated complex and hostile buyer personas, observed and scored directly by Emmanuel Effiong. Graduates can be considered for Closecraft live deal flow, where assigned client work pays commissions at the rate agreed for that assignment.',
    priceNGN: 150000,
    priceUSD: 150,
    priceKobo: 15000000,
    instalmentPlan: { count: 2, perInstalmentNGN: 75000, perInstalmentKobo: 7500000 }, // 2 × ₦75,000
    instalmentOptions: [2],
    badge: 'Closer Pool Eligibility',
    isPopular: false,
    duration: 'Intensive Practical Lab',
    schedule: 'Weekly Observed Sparring Labs & Live Deal Reviews',
    targetAudience: 'Graduates, ambitious closers, and sales reps who want to be considered for real client work through the Closecraft closer pool.',
    modulesIncluded: [8],
    features: [
      'Unscripted Live Roleplay Sparring with simulated difficult buyers',
      'Direct Diagnostic Voice Feedback from Emmanuel Effiong & Senior Evaluators',
      'Comprehensive Rubric Scoring across Discovery, Objections & Closing',
      'Verified Practical Competency Portfolio for employers & clients',
      'Consideration for Closecraft live revenue opportunities through the closer pool',
      'Client work assigned through the pool pays commissions at the rate agreed for that assignment',
    ],
    deliverables: [
      'Full Unscripted Simulation Exam Scored under Observation',
      'Official DSS Competency Portfolio & Verified Credential Artifact',
      'Closecraft Live Closer Pool Activation & Deal Routing Qualification',
    ],
    certificationName: 'DSS Verified Deal Closer & Network Fellow (DSS-VDC)',
    affiliateCommissionNGN: 52500, // 35% of ₦150,000
    affiliateCommissionUSD: 52.5,
  },
  {
    id: 'dss-both-routes',
    slug: 'dss-both-routes',
    title: 'Both Routes (Setters + Closers Mastery)',
    shortTitle: 'Both Routes (Bundle)',
    tagline: 'The Complete End-to-End Revenue Operating System (Save ₦50,000 vs routes separately)',
    description:
      'The complete flagship sales academy curriculum. Covers the entire revenue lifecycle—from cold outreach and appointment setting all the way through to high-ticket discovery, negotiation, and closing.',
    priceNGN: 250000,
    priceUSD: 250,
    priceKobo: 25000000,
    instalmentPlan: { count: 2, perInstalmentNGN: 125000, perInstalmentKobo: 12500000 }, // 2 × ₦125,000
    instalmentOptions: [2, 3],
    foundingPriceNGN: 225000,
    savingsNGN: 50000,
    savingsUSD: 50,
    badge: 'Best Value • Full Academy',
    isBestValue: true,
    duration: '8 Weeks • Complete Flagship Immersion',
    schedule: 'Mondays & Wednesdays 7:00 PM - 8:30 PM WAT',
    targetAudience: 'Full-cycle sales professionals, agency founders, business owners, and closers wanting end-to-end dominance.',
    modulesIncluded: [1, 2, 3, 4, 5, 6, 7, 8],
    features: [
      'Complete Setters Curriculum (Modules 1, 2 & 3)',
      'Complete Closers Curriculum (Modules 4, 5, 6 & 7)',
      'Full 8-Week Immersion with All 16 Guided Lessons',
      'Student Study Edition Handbook & Practical Workbook (Digital)',
      'Closecraft AI CRM Sales Operating System Lifetime Trainee Access',
      'Dual Certification: Certified Setter + Certified High-Ticket Closer',
      'Save ₦50,000 compared to buying both routes separately',
      'Pod mentor, portfolio projects, interview prep and 90 days career support included',
    ],
    deliverables: [
      'Complete 8-Week Practical Submissions Portfolio',
      'Discovery, Outreach, Negotiation & Objection Battlecards',
      'Both Setter & Closer Digital Credentials with Verification URL',
    ],
    certificationName: 'Master Revenue Professional (DSS Dual Certification)',
    affiliateCommissionNGN: 87500, // 35% of ₦250,000
    affiliateCommissionUSD: 87.5,
  },
  {
    id: 'dss-starter',
    slug: 'dss-starter',
    title: 'DSS Starter',
    shortTitle: 'Starter',
    tagline: 'Your first step into remote sales, explained simply',
    description:
      'A gentle first step for complete beginners. Learn what a setter and a closer actually do, practise your first sales conversations, and decide your next step with confidence. Your full ₦20,000 fee is credited toward the Career Sprint or Flagship when you upgrade.',
    priceNGN: 20000,
    priceUSD: 20,
    priceKobo: 2000000,
    instalmentPlan: { count: 2, perInstalmentNGN: 10000, perInstalmentKobo: 1000000 },
    instalmentOptions: [2],
    badge: 'Start here',
    duration: 'Self-paced starter lessons',
    schedule: 'Learn at your own pace, on your phone',
    targetAudience: 'Complete beginners who have never sold before and want a safe first step.',
    modulesIncluded: [1],
    features: [
      'Plain-language lessons — every sales word explained',
      'What setters and closers do, day to day',
      'Your first practice conversations with AI buyers',
      'Full ₦20,000 credited toward Sprint or Flagship on upgrade',
    ],
    deliverables: ['A clear next-step plan for your sales career'],
    certificationName: 'No certificate — a clear next-step plan',
    affiliateCommissionNGN: 7000,
    affiliateCommissionUSD: 7,
  },
  {
    id: 'dss-career-sprint',
    slug: 'dss-career-sprint',
    title: '4-Week Career Sprint',
    shortTitle: 'Career Sprint',
    tagline: 'Four intensive weeks to job-ready setter and closer skills',
    description:
      'Twelve live workshops and AI-buyer practice over four weeks. You build appointment-setting and closing skills, get scored against a published standard, and graduate with assessed work you can show employers. Covered by a 30-day money-back guarantee.',
    priceNGN: 150000,
    priceUSD: 199,
    priceKobo: 15000000,
    instalmentPlan: { count: 2, perInstalmentNGN: 75000, perInstalmentKobo: 7500000 },
    instalmentOptions: [2],
    moneyBackGuaranteeDays: 30,
    badge: 'Most popular start',
    isPopular: true,
    duration: '4 Weeks • 12 Live Workshops',
    schedule: 'Live online workshops + guided practice',
    targetAudience: 'Beginners and working reps who want speed: job-ready skills in four weeks.',
    modulesIncluded: [1, 2, 3, 4],
    features: [
      '12 live workshops over 4 weeks',
      'AI role-play studio practice with feedback',
      'Scored against the published 8-criterion rubric (pass mark 12 of 16)',
      'Verifiable certificate when you pass',
      'Pod mentor: weekly clinic + 2 one-to-one checkpoints',
      '4 portfolio projects with mentor feedback',
      'Interview prep: group mock + scored mock interview',
      '30 days career support + talent-pool eligibility when certified',
      '30-day money-back guarantee',
    ],
    deliverables: [
      'Assessed portfolio of your sales work',
      'Scored practice calls you can show employers',
    ],
    certificationName: 'DSS Career Sprint Certificate',
    affiliateCommissionNGN: 52500, // 35% of ₦150,000
    affiliateCommissionUSD: 70,
  },
];

/** Founding-cohort bundle price (January 2027 cohort), NGN. */
export const DSS_FOUNDING_BUNDLE_NGN = 225000;
/** Starter fee credited in full toward Sprint/Flagship on upgrade. */
export const DSS_STARTER_CREDIT_NGN = 20000;
export const DSS_STARTER_SLUG = 'dss-starter';
export const DSS_SPRINT_SLUG = 'dss-career-sprint';
export const DSS_BUNDLE_SLUG = 'dss-both-routes';
/** Products a starter credit can be applied to. */
export const DSS_CREDIT_ELIGIBLE_SLUGS = [
  'dss-career-sprint',
  'dss-setters-route',
  'dss-closers-route',
  'dss-live-roleplay-internship',
  'dss-both-routes',
];
/** Ladder order for presentation: free masterclass → starter → sprint → flagship. */
export const DSS_LADDER_SLUGS = [
  'dss-starter',
  'dss-career-sprint',
  'dss-setters-route',
  'dss-closers-route',
  'dss-both-routes',
  'dss-live-roleplay-internship',
];

/**
 * What a learner actually pays for a product before starter credit:
 * the founding-cohort price where one applies (bundle ₦225,000 for the
 * January 2027 cohort), otherwise list price. No discount codes —
 * pricing is published and identical for everyone.
 */
export function payableNGNForProduct(product: DSSProduct): number {
  return product.foundingPriceNGN ?? product.priceNGN;
}

export function payableKoboForProduct(product: DSSProduct): number {
  return payableNGNForProduct(product) * 100;
}

/**
 * Splits a payable amount (integer kobo) into `count` instalments that
 * sum exactly to the payable. Remainder kobo go to the earliest
 * instalments: founding bundle ₦225,000 in 3 → 3 × ₦75,000;
 * standard bundle ₦250,000 in 3 → ₦83,334 / ₦83,333 / ₦83,333.
 */
export function splitIntoInstalments(payableKobo: number, count: 2 | 3): number[] {
  // Whole-naira payables split in whole naira (founding bundle:
  // ₦43,334 / ₦43,333 / ₦43,333 — never kobo fractions on a receipt).
  if (payableKobo % 100 === 0) {
    const payableNGN = payableKobo / 100;
    const base = Math.floor(payableNGN / count);
    const remainder = payableNGN - base * count;
    return Array.from(
      { length: count },
      (_, i) => (base + (i < remainder ? 1 : 0)) * 100,
    );
  }
  const base = Math.floor(payableKobo / count);
  const remainder = payableKobo - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

export function getDSSProduct(slug: string): DSSProduct | undefined {
  return DSS_PRODUCTS.find((p) => p.slug === slug || p.id === slug);
}

/**
 * Splits a payable amount (integer kobo, after any discount) into the
 * approved 2 equal instalments. The first instalment absorbs any odd
 * kobo so the two always sum exactly to the payable amount. For every
 * current DSS fee the split is exact: ₦150,000 → ₦75,000 + ₦75,000;
 * ₦250,000 → ₦125,000 + ₦125,000.
 */
export function splitIntoTwoInstalments(payableKobo: number): {
  firstKobo: number;
  secondKobo: number;
} {
  const firstKobo = Math.ceil(payableKobo / 2);
  return { firstKobo, secondKobo: payableKobo - firstKobo };
}

export function formatPrice(amount: number, currency: 'NGN' | 'USD' = 'NGN'): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US')}`;
  }
  return `₦${amount.toLocaleString('en-NG')}`;
}

export { DSS_SPRINT_FACTS, DSS_FLAGSHIP_SPRINT_CONFIG } from './sprint-curriculum';

