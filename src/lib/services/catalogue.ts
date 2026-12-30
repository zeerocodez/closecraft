import { db } from '@/lib/db';

/**
 * Closecraft Service Catalogue (Legacy & CloseCraft 2.0 Unified)
 *
 * Configurable catalogue for:
 * 1. Individual sales training through Digital Sales School (DSS)
 * 2. DSS Team Sprint — training for the client's in-house sales team
 *    (core people offer; priced per team after assessment, no
 *    published per-seat rate)
 * 3. 30-Day Ads + Follow-Up Pilot (we coach/train their closers;
 *    we are not the closers)
 * 4. Appointment-setting system + setter coaching for in-house setters
 * 5. Closing coaching for in-house closers
 * 6. Managed lead generation / First Campaign Kit
 *
 * Truthfulness (Emmanuel, 15 Dec 2026): CloseCraft does not currently
 * supply closers or appointment setters. Graduate placement is future
 * and conditional only — interest list, no dates/counts/hire guarantee.
 * Legacy keys (EXTERNAL_SETTING / EXTERNAL_CLOSING / MANAGED_SALES) are
 * retained for API/DB compatibility; their published content is the
 * honest training/system equivalent.
 */

export type ServiceAvailability = 'AVAILABLE' | 'ASSESSMENT_REQUIRED' | 'UNAVAILABLE';

export type PricingMethod = 
  | 'FIXED_PER_LEARNER'
  | 'SCOPED_PROPOSAL'
  | 'FIXED_PLUS_MANAGEMENT'
  | 'HOURLY_BENCHMARK'
  | 'PERFORMANCE_HYBRID';

export interface CatalogueServiceItem {
  id: string;
  key: 'INDIVIDUAL_TRAINING' | 'TEAM_TRAINING' | 'MANAGED_SALES' | 'EXTERNAL_SETTING' | 'EXTERNAL_CLOSING' | 'MANAGED_LEAD_GENERATION';
  name: string;
  category: 'TRAINING' | 'SALES_SERVICES';
  description: string;
  scopeSummary: string;
  eligibilityRequirements: string[];
  availability: ServiceAvailability;
  pricingMethod: PricingMethod;
  pricingDisplay: string;
  currency: string;
  enquiryRoute: string;
  purchaseRoute?: string;
  tasksIncluded: string[];
  tasksExcluded: string[];
}

export const SERVICE_CATALOGUE: CatalogueServiceItem[] = [
  {
    id: 'srv-ind-dss',
    key: 'INDIVIDUAL_TRAINING',
    name: 'Digital Sales School (DSS) Individual Sprint',
    category: 'TRAINING',
    description: 'Structured 4-week sales capability sprint for ambitious individuals and modern reps. Master objection handling, pipeline velocity, and commercial qualification using AI role-play and verifiable portfolio assessments.',
    scopeSummary: '4-week curriculum, AI Buyer role-play studio, weekly live clinics, graded portfolio assessments, and verifiable credential upon completion.',
    eligibilityRequirements: [
      'Basic English proficiency and digital communication competence',
      'Commitment of 6-8 hours weekly for lessons and practice sessions',
      'Device with audio and reliable internet connection for live clinics'
    ],
    availability: 'AVAILABLE',
    pricingMethod: 'FIXED_PER_LEARNER',
    pricingDisplay: 'No published rate — pricing confirmed on application',
    currency: 'NGN',
    enquiryRoute: '/dss',
    purchaseRoute: '/dss/apply',
    tasksIncluded: [
      'Access to DSS Learning Management System & video curriculum',
      'Unlimited practice conversations in the AI Role-play Studio',
      'Weekly cohort live review sessions with certified instructors',
      'Verified competency scoring and artifact assessment'
    ],
    tasksExcluded: [
      'Guaranteed job placement or direct client allocation',
      'One-on-one personal career management',
      'Direct software deployment to private client workspaces'
    ]
  },
  {
    id: 'srv-team-training',
    key: 'TEAM_TRAINING',
    name: 'DSS Team Sprint — Train Your In-House Sales Team',
    category: 'TRAINING',
    description: 'Our core people offer: 4 weeks, 12 workshops, 84 hours training your in-house setters and closers on your own pipeline — speed-to-lead, qualification, follow-up cadences, objection and closing drills. We do not currently supply closers or appointment setters.',
    scopeSummary: 'Per-rep scorecards against the 8-criterion DSS rubric (pass mark 12 of 16), scored skill improvement reported, and a manager playbook. No sales or earnings guarantee.',
    eligibilityRequirements: [
      'Active business workspace with 3 or more participating team members',
      'Designated team manager or authorized executive sponsor',
      'Approved sales brief or product collateral for scenario tailoring'
    ],
    availability: 'ASSESSMENT_REQUIRED',
    pricingMethod: 'SCOPED_PROPOSAL',
    pricingDisplay: 'Priced per team after a short assessment — no published per-seat rate',
    currency: 'NGN',
    enquiryRoute: '/team/training',
    tasksIncluded: [
      'Tailored practice scenarios reflecting your specific buyer objections',
      'Manager portal tracking team participation and mastery metrics',
      'Anonymised call reviews and structured coaching recommendations',
      'Executive handover summary of team strengths and skill gaps'
    ],
    tasksExcluded: [
      'Public disclosure of private customer recordings or confidential IP',
      'Direct client execution or taking live prospect sales calls'
    ]
  },
  {
    id: 'srv-managed-sales',
    key: 'MANAGED_SALES',
    name: '30-Day Ads + Follow-Up Pilot',
    category: 'SALES_SERVICES',
    description: 'One offer and audience: campaign creation and management, speed-to-lead follow-up system, weekly scorecard and coaching for your in-house closers. We coach and train your closers — we are not the closers, and we do not currently supply closers or appointment setters.',
    scopeSummary: '30-day bounded pilot with a process target agreed before launch; if missed due to us, management continues fee-free for up to 14 more days. No revenue or ROAS guarantee. Client duties: minimum ad spend, approvals within 48 hours, a named in-house closer, calendar capacity and a stable offer.',
    eligibilityRequirements: [
      'Target gross profit margin and typical deal value sufficient to sustain managed sales unit economics',
      'Completed client onboarding and approved sales brief',
      'Willingness to review daily activity logs and respond to blocker flags within 24 hours'
    ],
    availability: 'ASSESSMENT_REQUIRED',
    pricingMethod: 'FIXED_PLUS_MANAGEMENT',
    pricingDisplay: 'From ₦250,000 for 30 days + ad spend paid separately to Meta',
    currency: 'NGN',
    enquiryRoute: '/sales-support/request',
    tasksIncluded: [
      'Campaign creation and management for one offer and audience',
      'Speed-to-lead follow-up system your in-house team runs',
      'Weekly scorecard: spend, response times, qualified, booked/held, quotes, closed, next actions',
      'Coaching for your in-house closers on follow-up and closing'
    ],
    tasksExcluded: [
      'Supplied closers or appointment setters — we do not currently supply either',
      'Guaranteed sales volume, revenue or ROAS',
      'Unsupervised cold outbound spamming',
      'Legal contract drafting or payment collection guarantees'
    ]
  },
  {
    id: 'srv-ext-setting',
    key: 'EXTERNAL_SETTING',
    name: 'Appointment-Setting System & Setter Coaching',
    category: 'SALES_SERVICES',
    description: 'Follow-Up Setup plus DSS coaching for your in-house setters: qualification script, routing, response deadlines and calendar booking your team runs. We do not currently supply appointment setters.',
    scopeSummary: 'Pipeline, routing, SLA/escalation, templates, qualification script, calendar/reminders, dashboard, staff training and an acceptance test.',
    eligibilityRequirements: [
      'Inbound enquiry flow of at least 30 leads per month',
      'Clear definition of a qualified prospect (ICP)',
      'Connected calendar and defined appointment scheduling rules'
    ],
    availability: 'ASSESSMENT_REQUIRED',
    pricingMethod: 'SCOPED_PROPOSAL',
    pricingDisplay: 'Follow-Up Setup from ₦150,000 + Growth workspace ₦35,000/mo (software)',
    currency: 'NGN',
    enquiryRoute: '/sales-support/request?type=SETTING',
    tasksIncluded: [
      'Qualification script and speed-to-lead routine for your setters',
      'Routing and response-deadline configuration in CloseCraft',
      'Calendar booking flow with invites, notes and reminders',
      'Setter coaching and per-rep scorecards via DSS Team Sprint'
    ],
    tasksExcluded: [
      'Supplied appointment setters — we do not currently supply setters',
      'Contract drafting or negotiating complex enterprise MSAs'
    ]
  },
  {
    id: 'srv-ext-closing',
    key: 'EXTERNAL_CLOSING',
    name: 'Closing Coaching for Your In-House Closers',
    category: 'SALES_SERVICES',
    description: 'DSS Team Sprint closing coaching for your in-house closers: discovery, advanced objection handling and negotiation drills on your own pipeline. We do not currently supply closers.',
    scopeSummary: 'Closing drills, per-rep scorecards (rubric pass 12 of 16) and a manager playbook. Scored skill improvement reported; no sales or earnings guarantee.',
    eligibilityRequirements: [
      'Internal screening guideline: Approximately 20+ qualified conversations per month',
      'Documented product value proposition and commercial terms',
      'Typical deal value >= ₦150,000 or annual contract value (ACV) equivalent'
    ],
    availability: 'ASSESSMENT_REQUIRED',
    pricingMethod: 'PERFORMANCE_HYBRID',
    pricingDisplay: 'Priced per team after a Team Sprint assessment — no published per-seat rate',
    currency: 'NGN',
    enquiryRoute: '/sales-support/request?type=CLOSING',
    tasksIncluded: [
      'Discovery and closing drills with your in-house closers',
      'Objection handling and value proposition reinforcement training',
      'Proposal, negotiation and collection process coaching',
      'Per-rep scorecards and pipeline discipline for your manager'
    ],
    tasksExcluded: [
      'Supplied closers closing on your behalf — we do not currently supply closers',
      'Customer success onboarding or post-sale technical delivery',
      'Commission release before verified cash collection'
    ]
  },
  {
    id: 'srv-managed-lead-gen',
    key: 'MANAGED_LEAD_GENERATION',
    name: 'First Campaign Kit & Managed Lead Generation',
    category: 'SALES_SERVICES',
    description: 'First Campaign Kit (flyer, UGC-style video, landing page wired via web form or click-to-WhatsApp, VSL, two revision rounds) and targeted Meta campaign setup connected to your CloseCraft follow-up workflow. Your in-house team works the enquiries; we train them via DSS Team Sprint.',
    scopeSummary: '30-day pilot or ongoing management, campaign audience targeting, approved ad creative, lead form integration to Closecraft, and transparent weekly metric reviews.',
    eligibilityRequirements: [
      'Proven, verifiable product or service with past paying customer validation',
      'Dedicated advertising budget paid directly to Meta via your own ad account',
      'A named in-house owner/closer to respond to leads — we do not currently supply closers or setters',
      'Target gross profit per sale capable of sustaining advertising unit economics'
    ],
    availability: 'ASSESSMENT_REQUIRED',
    pricingMethod: 'SCOPED_PROPOSAL',
    pricingDisplay: 'Ads-Only setup ₦50,000 once + management ₦100,000/month; 30-Day Qualified Pipeline Sprint ₦120,000, the same price for every client. Ad spend is always paid by the client directly to Meta — never bundled, never held by CloseCraft.',
    currency: 'NGN',
    enquiryRoute: '/services/lead-generation',
    tasksIncluded: [
      'Audience targeting and campaign structure on Facebook and Instagram',
      'Ad creative drafting (copy, headlines, calls to action) for client review and approval',
      'Direct integration of Meta lead forms to Closecraft workspace or supported webhooks',
      'Transparent weekly performance reporting (ad spend, cost per enquiry, qualified rate)'
    ],
    tasksExcluded: [
      'Advertising budget paid directly to Meta',
      'High-end custom video production or commercial photo shoots',
      'Guaranteed conversion rates or closed sales outcomes without follow-up control'
    ]
  }
];

export function getCatalogueService(key: string): CatalogueServiceItem | undefined {
  return SERVICE_CATALOGUE.find(s => s.key === key || s.id === key);
}

export function getServicesByCategory(category: 'TRAINING' | 'SALES_SERVICES'): CatalogueServiceItem[] {
  return SERVICE_CATALOGUE.filter(s => s.category === category);
}

// -----------------------------------------------------------------------------
// CLOSECRAFT 2.0 DYNAMIC SERVICE MARKETPLACE & STANDARD PACKAGES
// -----------------------------------------------------------------------------

export interface StandardPackageDefinition {
  slug: string;
  category: 'LEAD_GENERATION' | 'LEAD_MANAGEMENT' | 'APPOINTMENT_SETTING' | 'SALES_CLOSING' | 'SALES_ENABLEMENT';
  packageType: string;
  title: string;
  description: string;
  suitableCustomerSummary: string;
  defaultBasePrice: number;
  currency: string;
  billingFrequency: 'MONTHLY' | 'ONE_TIME' | 'CUSTOM';
  slaDays: number;
  highlightFeature: string;
  coverageHours: string;
  responseExpectations: string;
  activitiesIncluded: string[];
  activitiesExcluded: string[];
  defaultCapacity: number;
  capacityBasis: 'HOURS' | 'OPPORTUNITIES' | 'CAMPAIGNS';
}

export const STANDARD_PACKAGES: StandardPackageDefinition[] = [
  // 1. LEAD GENERATION — PREMIUM ADS-ONLY + SPRINT (29 Dec 2026 rate card)
  // Ad spend is NEVER bundled or held: the client pays Meta directly
  // from their own ad account. Slugs retained for DB compatibility.
  {
    slug: 'meta-ad-starter',
    category: 'LEAD_GENERATION',
    packageType: 'MANAGED_LEAD_GENERATION',
    title: 'Meta Ads Management — Ads Only (Setup)',
    description: 'One-time premium campaign setup: Page/Instagram/ad-account linking check, pixel/dataset check, campaign architecture, tracking/UTM plan and launch QA. Ad spend is paid by the client directly to Meta and is never included in our fee.',
    suitableCustomerSummary: 'Businesses with a proven offer (ticket ₦100,000+, maths checked in the Audit) who already have a landing page and someone answering enquiries. Setup ₦50,000 once.',
    defaultBasePrice: 50000.0,
    currency: 'NGN',
    billingFrequency: 'ONE_TIME',
    slaDays: 3,
    highlightFeature: 'Client-owned assets · ad spend direct to Meta · no bundled ad money',
    coverageHours: 'Monday - Friday (Campaign Management)',
    responseExpectations: 'Launch QA completed before any ad spend begins',
    defaultCapacity: 1.0,
    capacityBasis: 'CAMPAIGNS',
    activitiesIncluded: [
      'Page, Instagram and ad-account linking check',
      'Pixel/dataset, tracking and UTM plan',
      'Campaign architecture for 1 offer / 1 location',
      'Launch QA before spend begins'
    ],
    activitiesExcluded: [
      'Ad spend — paid by the client directly to Meta, never bundled or held',
      'WhatsApp answering, qualification, booking or reminders (Sprint only)',
      'Any lead, booked-call, revenue or ROAS guarantee'
    ]
  },
  {
    slug: 'meta-ad-growth',
    category: 'LEAD_GENERATION',
    packageType: 'MANAGED_LEAD_GENERATION',
    title: 'Meta Ads Management — Ads Only (Monthly)',
    description: 'Monthly Meta ads management: copy variants, audience/placement setup, monitoring, optimisation and a weekly scorecard with denominators. Recommended ad spend from ₦150,000/month, paid by the client directly to Meta.',
    suitableCustomerSummary: 'Clinics, education and services with in-house enquiry handling. ₦100,000/month plus setup, the same price for every client.',
    defaultBasePrice: 100000.0,
    currency: 'NGN',
    billingFrequency: 'MONTHLY',
    slaDays: 2,
    highlightFeature: 'Weekly scorecard · cost per enquiry reported honestly · client owns everything',
    coverageHours: 'Monday - Saturday (Active Campaign Monitoring)',
    responseExpectations: 'Optimisation decisions on weekly scorecard evidence',
    defaultCapacity: 2.0,
    capacityBasis: 'CAMPAIGNS',
    activitiesIncluded: [
      'Copy variants, audience and placement setup for 1 offer / 1 location',
      'Monitoring and optimisation against agreed kill/scale rules',
      'Weekly scorecard: spend, enquiries, cost per enquiry, lead-quality notes',
      'Creative refresh recommendations'
    ],
    activitiesExcluded: [
      'Ad spend — paid by the client directly to Meta, never bundled or held',
      'WhatsApp answering, qualification, booking or reminders (Sprint only)',
      'Any lead, booked-call, revenue or ROAS guarantee'
    ]
  },
  {
    slug: 'meta-ad-elite',
    category: 'LEAD_GENERATION',
    packageType: 'MANAGED_LEAD_GENERATION',
    title: '14-Day Ads Test (Ads Only)',
    description: 'A bounded 14-day ads test only where the Sprint is not a fit, or the client already has a landing page and setter: ₦60,000 management plus at least ₦75,000 ad spend paid directly to Meta. ₦50,000 credited toward a Sprint within 30 days.',
    suitableCustomerSummary: 'Documented non-Sprint-fit businesses, or those with existing landing page and in-house setter. No booked-call guarantee.',
    defaultBasePrice: 60000.0,
    currency: 'NGN',
    billingFrequency: 'ONE_TIME',
    slaDays: 2,
    highlightFeature: 'Bounded test · ₦50,000 Sprint credit within 30 days',
    coverageHours: 'Monday - Saturday (Active Campaign Monitoring)',
    responseExpectations: 'Day 3/7/14 reviews against pre-agreed kill/scale rules',
    defaultCapacity: 2.0,
    capacityBasis: 'CAMPAIGNS',
    activitiesIncluded: [
      'Campaign build, copy variants and launch QA',
      'Monitoring, optimisation and Day 3/7/14 reviews',
      'End-of-test report with denominators and next-step recommendation'
    ],
    activitiesExcluded: [
      'Ad spend — paid by the client directly to Meta, never bundled or held',
      'WhatsApp answering, qualification, booking or reminders (Sprint only)',
      'Any lead, booked-call, revenue or ROAS guarantee'
    ]
  },
  {
    slug: 'meta-ad-enterprise',
    category: 'LEAD_GENERATION',
    packageType: 'MANAGED_LEAD_GENERATION',
    title: '30-Day Qualified Pipeline Sprint (Done For You)',
    description: 'Flagship DFY Sprint, one defined pathway tailored to the client: Page/Instagram/ad account set up with the client in their name if needed (subject to Meta approval), landing page, Meta ads, WhatsApp acknowledged instantly, named human reply within 15 minutes in coverage, human qualification and booking when a prospect qualifies. 20 qualified booked calls in 30 days from ads-live or we work free for up to 30 more days, then pro-rata fee credit — conditions apply.',
    suitableCustomerSummary: 'Proven offer, ticket ₦100,000+ (or first-year client value), margin/close-rate maths checked in the Audit, calendar capacity, approvals within 48 hours, at least ₦150,000 ad spend (₦5,000/day × 30) paid directly to Meta. ₦120,000 for every client, same pathway; 50% to start, 50% at ads-live.',
    defaultBasePrice: 120000.0,
    currency: 'NGN',
    billingFrequency: 'ONE_TIME',
    slaDays: 30,
    highlightFeature: 'Qualified booked calls, not cheap chats · client owns every asset',
    coverageHours: 'Agreed coverage hours, stated in writing before launch',
    responseExpectations: 'Instant acknowledgement; human first reply within 15 minutes in coverage; daily dashboard',
    defaultCapacity: 1.0,
    capacityBasis: 'CAMPAIGNS',
    activitiesIncluded: [
      'Foundation assets in the client name with revocable partner access only',
      'Landing page/funnel and Meta ads creation and launch',
      'WhatsApp qualification against signed criteria and appointment booking by a named human',
      'Daily dashboard and weekly scorecard with real denominators'
    ],
    activitiesExcluded: [
      'Ad spend — paid by the client directly to Meta, never bundled or held',
      'Closing the sale — the client closes',
      'Supplied closers/setters bench or autonomous AI messaging',
      'Revenue or ROAS guarantee'
    ]
  },
  {
    slug: 'meta-ad-acquisition',
    category: 'LEAD_GENERATION',
    packageType: 'MANAGED_LEAD_GENERATION',
    title: 'Managed Facebook & Instagram Lead Generation',
    description: 'Full-funnel Meta advertising designed to capture verified business enquiries and route them instantly to your sales team. Learn more at /services/lead-generation.',
    suitableCustomerSummary: 'Businesses spending or planning to spend on Meta ads who need consistent inbound lead flow without creative fatigue.',
    defaultBasePrice: 150000.0,
    currency: 'NGN',
    billingFrequency: 'MONTHLY',
    slaDays: 3,
    highlightFeature: 'High-Converting Creative Testing & Direct Lead CRM Sync',
    coverageHours: 'Monday - Friday (Campaign Management)',
    responseExpectations: 'Campaign adjustments within 24 hours',
    defaultCapacity: 4.0,
    capacityBasis: 'CAMPAIGNS',
    activitiesIncluded: [
      'Campaign architecture & audience segmentation',
      '4 new ad creatives & copywriting variations every month',
      'Instant WhatsApp & Closecraft CRM lead ingestion',
      'Weekly spend & cost-per-lead optimization',
      'Custom retargeting audiences setup',
      'Bi-weekly performance review report'
    ],
    activitiesExcluded: [
      'Advertising budget paid directly to Meta',
      'Video production / custom studio shoot',
      'Unrelated social media organic posting'
    ]
  },
  {
    slug: 'google-search-funnel',
    category: 'LEAD_GENERATION',
    packageType: 'MANAGED_LEAD_GENERATION',
    title: 'Google Search & High-Intent Funnel',
    description: 'Capture active buyers searching for your specific products and services on Google Search with high-intent landing funnels.',
    suitableCustomerSummary: 'B2B and high-ticket service companies whose customers actively search on Google for solutions.',
    defaultBasePrice: 220000.0,
    currency: 'NGN',
    billingFrequency: 'MONTHLY',
    slaDays: 4,
    highlightFeature: 'Intent-Targeted Search Ads & Conversion Tracking',
    coverageHours: 'Monday - Friday 9am - 5pm WAT',
    responseExpectations: 'Keyword negative matching & bid reviews 3x weekly',
    defaultCapacity: 2.0,
    capacityBasis: 'CAMPAIGNS',
    activitiesIncluded: [
      'Commercial-intent keyword research & clustering',
      'Negative keyword list buildout to prevent wasted spend',
      'High-converting landing page lead capture setup',
      'Google Tag Manager conversion tracking verification',
      'Weekly bid adjustments & search term audits'
    ],
    activitiesExcluded: [
      'Direct ad spend budget payable to Google',
      'Broad SEO link building or external PR'
    ]
  },

  // 2. LEAD MANAGEMENT
  {
    slug: 'crm-automated-followup',
    category: 'LEAD_MANAGEMENT',
    packageType: 'ENQUIRY_RESPONSE',
    title: 'Omnichannel CRM Setup & Automated Follow-Up',
    description: 'Stop lead leakage. Automatically capture, score, and nurture every incoming enquiry with 15-minute response automations.',
    suitableCustomerSummary: 'Businesses receiving 30+ enquiries a month who lose sales due to delayed replies or forgotten follow-ups.',
    defaultBasePrice: 120000.0,
    currency: 'NGN',
    billingFrequency: 'MONTHLY',
    slaDays: 2,
    highlightFeature: '15-Minute Automated Response & WhatsApp Follow-ups',
    coverageHours: '24/7 Automated Delivery',
    responseExpectations: 'Instant automated lead acknowledgment (< 2 mins)',
    defaultCapacity: 1000.0,
    capacityBasis: 'OPPORTUNITIES',
    activitiesIncluded: [
      'Multi-channel enquiry capture (Website, WhatsApp, Meta, Forms)',
      'Automated Day 0, Day 2, Day 4 follow-up sequences',
      'Closecraft pipeline configuration with SLA warnings',
      'Lost enquiry reactivation campaign setup',
      'Weekly revenue leakage audit'
    ],
    activitiesExcluded: [
      'Manual outbound telemarketing',
      'Custom bespoke software code development'
    ]
  },

  // 3. APPOINTMENT SETTING
  {
    slug: 'remote-appointment-setting',
    category: 'APPOINTMENT_SETTING',
    packageType: 'APPOINTMENT_SETTING',
    title: 'Follow-Up Setup & Setter Coaching',
    description: 'Follow-Up Setup for your in-house setters: pipeline, routing, response deadlines, qualification script, calendar booking and DSS setter coaching. We do not currently supply appointment setters.',
    suitableCustomerSummary: 'Businesses with in-house setters (or a named owner) who lose enquiries to slow, unmeasured follow-up.',
    defaultBasePrice: 150000.0,
    currency: 'NGN',
    billingFrequency: 'ONE_TIME',
    slaDays: 2,
    highlightFeature: 'Qualification Script, Calendar Sync & Setter Coaching',
    coverageHours: 'Monday - Friday 9am - 5pm WAT',
    responseExpectations: 'Response deadlines and escalation configured for your team',
    defaultCapacity: 50.0,
    capacityBasis: 'HOURS',
    activitiesIncluded: [
      'Qualification script for WhatsApp, email and phone',
      'Multi-touch follow-up cadences your setters run',
      'Google / Outlook calendar booking flow with invites and reminders',
      'Pre-meeting reminder configuration',
      'DSS coaching and per-rep scorecards for your setters'
    ],
    activitiesExcluded: [
      'Supplied appointment setters — we do not currently supply setters',
      'Cold scraping of unconsented phone lists'
    ]
  },

  // 4. SALES CLOSING
  {
    slug: 'high-ticket-sales-closing',
    category: 'SALES_CLOSING',
    packageType: 'SALES_CLOSING',
    title: '30-Day Ads + Follow-Up Pilot',
    description: 'One offer and audience, campaign management, speed-to-lead system, weekly scorecard and coaching for your in-house closers. We coach and train your closers — we are not the closers. Ad spend is paid separately to Meta.',
    suitableCustomerSummary: 'Businesses with a named in-house closer, calendar capacity and a stable offer, ready to test one campaign with disciplined follow-up.',
    defaultBasePrice: 250000.0,
    currency: 'NGN',
    billingFrequency: 'ONE_TIME',
    slaDays: 3,
    highlightFeature: 'Bounded Process Guarantee — No Revenue/ROAS Guarantee',
    coverageHours: 'Monday - Friday (Flexible Client Meeting Hours)',
    responseExpectations: 'Weekly scorecard and agreed process target set before launch',
    defaultCapacity: 30.0,
    capacityBasis: 'OPPORTUNITIES',
    activitiesIncluded: [
      'Campaign creation and management for one offer and audience',
      'Speed-to-lead follow-up system your team runs',
      'Coaching for your in-house closers on follow-up and objections',
      'Weekly scorecard: spend, response, qualified, booked/held, closed',
      'If the agreed process target is missed due to us, management continues fee-free up to 14 more days'
    ],
    activitiesExcluded: [
      'Supplied closers or setters — we do not currently supply either',
      'Guaranteed revenue, sales or ROAS',
      'Legal contract authoring or credit financing underwriting'
    ]
  },

  // 5. DIGITAL SALES SCHOOL & SALES ENABLEMENT
  {
    slug: 'dss-individual-sprint',
    category: 'SALES_ENABLEMENT',
    packageType: 'DSS_SPRINT',
    title: 'Digital Sales School (DSS) 4-Week Career Sprint',
    description: 'Structured 4-week sales capability sprint for modern professionals and ambitious reps. Master objection handling, commercial qualification, and closing with AI buyer role-play drills and verifiable portfolio credential.',
    suitableCustomerSummary: 'Sales representatives, SDRs, and ambitious professionals wanting measurable evidence of modern digital sales competence.',
    defaultBasePrice: 100000.0,
    currency: 'NGN',
    billingFrequency: 'ONE_TIME',
    slaDays: 1,
    highlightFeature: 'AI Buyer Roleplay Studio + Verifiable Credential',
    coverageHours: 'Self-paced 24/7 drills + Weekly Live Review Clinics',
    responseExpectations: 'Practice scenario feedback within 24 hours',
    defaultCapacity: 1.0,
    capacityBasis: 'HOURS',
    activitiesIncluded: [
      'Full access to DSS Learning Management System & 12 workshops',
      'Unlimited practice conversations in the AI Role-play Studio',
      'Weekly live cohort review sessions with certified sales leaders',
      'Standardized 8-criterion competency scoring and portfolio reviews',
      'Official Closecraft Verifiable Certificate of Competence',
      'Future, conditional placement interest list only — no dates, counts or hire guarantee'
    ],
    activitiesExcluded: [
      'Guaranteed direct employment without passing milestone criteria',
      'Private 1-on-1 resume rewriting'
    ]
  },
  {
    slug: 'dss-team-enablement',
    category: 'SALES_ENABLEMENT',
    packageType: 'TEAM_TRAINING',
    title: 'DSS Sales Team Enablement & Playbooks',
    description: 'Transform your internal team with Digital Sales School playbooks, objection frameworks, and AI buyer role-play drills.',
    suitableCustomerSummary: 'Teams of 2 to 15 sales reps who need standardized objection handling, higher conversion rates, and accountable practice.',
    defaultBasePrice: 160000.0,
    currency: 'NGN',
    billingFrequency: 'MONTHLY',
    slaDays: 2,
    highlightFeature: 'Tailored Sales Playbook & AI Buyer Simulation Drills',
    coverageHours: 'Self-paced 24/7 drills + Weekly Trainer Review',
    responseExpectations: 'Roleplay scenario feedback within 48 hours',
    defaultCapacity: 5.0,
    capacityBasis: 'HOURS',
    activitiesIncluded: [
      'Custom company Sales Playbook & Objection Battlecards',
      '5 seats on Digital Sales School Practice Studio & AI Buyer drills',
      'Weekly asynchronous roleplay evaluation & rubric scoring',
      'Monthly sales competence and conversion gap assessment',
      'Official Closecraft Competency certification for passing reps'
    ],
    activitiesExcluded: [
      'On-site in-person classroom travel',
      'Guaranteeing individual employee performance without practice completion'
    ]
  },
  {
    slug: 'dss-sales-leadership',
    category: 'SALES_ENABLEMENT',
    packageType: 'EXECUTIVE_COACHING',
    title: 'DSS Sales Leadership & Revenue Architecture',
    description: 'Senior revenue director advisory to engineer your sales playbook, compensation models, pipeline governance, and deal closing review.',
    suitableCustomerSummary: 'Founders and Heads of Sales needing expert architecture, deal desk oversight, and pipeline acceleration.',
    defaultBasePrice: 280000.0,
    currency: 'NGN',
    billingFrequency: 'MONTHLY',
    slaDays: 3,
    highlightFeature: 'Dedicated Revenue Director Advisory & Deal Desk Governance',
    coverageHours: 'Bi-weekly strategic deal desk sessions',
    responseExpectations: 'Advisory and deal feedback within 24 hours',
    defaultCapacity: 10.0,
    capacityBasis: 'HOURS',
    activitiesIncluded: [
      'Bi-weekly strategic deal desk pipeline review sessions',
      'Sales compensation & quota model engineering',
      'Hiring rubrics & interview frameworks for remote closers',
      'Unlimited company team access to DSS practice library'
    ],
    activitiesExcluded: [
      'Taking direct corporate officer or board liability'
    ]
  }
];

/**
 * Ensures standard platform packages exist in the database.
 * Idempotent: creates missing packages, leaves existing customized packages intact.
 */
export async function ensureStandardPackages(): Promise<any[]> {
  try {
    for (const pkg of STANDARD_PACKAGES) {
      await db.servicePackage.upsert({
        where: { slug: pkg.slug },
        update: {
          title: pkg.title,
          description: pkg.description,
          category: pkg.category,
          suitableCustomerSummary: pkg.suitableCustomerSummary,
          defaultBasePrice: pkg.defaultBasePrice,
          currency: pkg.currency,
          billingFrequency: pkg.billingFrequency,
          slaDays: pkg.slaDays,
          highlightFeature: pkg.highlightFeature,
          coverageHours: pkg.coverageHours,
          responseExpectations: pkg.responseExpectations,
          activitiesIncluded: JSON.stringify(pkg.activitiesIncluded),
          activitiesExcluded: JSON.stringify(pkg.activitiesExcluded),
          defaultCapacity: pkg.defaultCapacity,
          capacityBasis: pkg.capacityBasis,
          isActive: true,
        },
        create: {
          slug: pkg.slug,
          category: pkg.category,
          packageType: pkg.packageType,
          title: pkg.title,
          description: pkg.description,
          suitableCustomerSummary: pkg.suitableCustomerSummary,
          defaultBasePrice: pkg.defaultBasePrice,
          currency: pkg.currency,
          billingFrequency: pkg.billingFrequency,
          slaDays: pkg.slaDays,
          highlightFeature: pkg.highlightFeature,
          coverageHours: pkg.coverageHours,
          responseExpectations: pkg.responseExpectations,
          activitiesIncluded: JSON.stringify(pkg.activitiesIncluded),
          activitiesExcluded: JSON.stringify(pkg.activitiesExcluded),
          defaultCapacity: pkg.defaultCapacity,
          capacityBasis: pkg.capacityBasis,
          isActive: true,
        }
      });
    }

    return await db.servicePackage.findMany({
      where: { isActive: true },
      orderBy: { defaultBasePrice: 'asc' }
    });
  } catch (error) {
    console.error('[Service Catalogue] Failed to ensure standard packages:', error);
    return [];
  }
}

/**
 * Retrieves all active service packages from database, grouping by category.
 */
export async function getServiceCatalogue() {
  let packages = await db.servicePackage.findMany({
    where: { isActive: true },
    orderBy: { defaultBasePrice: 'asc' }
  });

  if (packages.length === 0) {
    packages = await ensureStandardPackages();
  }

  return packages.map((pkg: any) => ({
    ...pkg,
    activitiesIncluded: typeof pkg.activitiesIncluded === 'string' 
      ? JSON.parse(pkg.activitiesIncluded || '[]') 
      : (pkg.activitiesIncluded || []),
    activitiesExcluded: typeof pkg.activitiesExcluded === 'string' 
      ? JSON.parse(pkg.activitiesExcluded || '[]') 
      : (pkg.activitiesExcluded || []),
  }));
}
