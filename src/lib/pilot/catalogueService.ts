import { db } from '@/lib/db';

/**
 * MANAGED SERVICE CATALOGUE SERVICE
 * Provides versioned, scoped service package templates.
 * Explicitly defines activities included, strict exclusions,
 * capacity allowances, and commercial models.
 */

export const STANDARD_PACKAGES = [
  {
    packageType: 'ENQUIRY_RESPONSE',
    title: 'Follow-Up Setup',
    description: 'Pipeline, routing, response deadlines, templates, qualification script, calendar/reminders, dashboard and staff training for your in-house team, with an acceptance test. We do not currently supply closers or appointment setters.',
    suitableCustomerSummary: 'Small service businesses and marketing agencies with recurring inbound enquiries where the founder shares sales responsibilities.',
    activitiesIncluded: JSON.stringify([
      'Enquiry triage and response-deadline configuration for your team',
      'WhatsApp and email templates your team sends',
      'Qualification script and objection playbook for your team',
      'Daily follow-up logging and Next Action scheduling',
    ]),
    activitiesExcluded: JSON.stringify([
      'Cold outbound scraping or spamming',
      'Unapproved discount promises',
      'Delivery fulfillment or post-sale project execution',
    ]),
    capacityBasis: 'HOURS',
    defaultCapacity: 40.0,
    coverageHours: 'Monday - Friday, 9am - 5pm WAT',
    responseExpectations: 'Within 1 hour during coverage',
    requiredClientInputs: 'Approved pricing guide, objection handbook, active business contact channel.',
    reviewCadence: 'Weekly Friday review call and daily work logs',
    commercialModel: 'FIXED_PLUS_MANAGEMENT',
    defaultBasePrice: 150000.0,
    currency: 'NGN',
    version: 1,
  },
  {
    packageType: 'APPOINTMENT_SETTING',
    title: 'Appointment-Setting System & Setter Coaching',
    description: 'Qualification script, routing and calendar booking installed for your in-house setters, with DSS coaching. We do not currently supply appointment setters.',
    suitableCustomerSummary: 'Consulting firms, software agencies, and high-ticket B2B service providers needing qualified discovery calls.',
    activitiesIncluded: JSON.stringify([
      'ICP qualification against custom tenant criteria',
      'Calendar booking and confirmation workflows',
      'Timezone alignment and meeting link distribution',
      'Setter-to-closer handover process for your in-house team',
    ]),
    activitiesExcluded: JSON.stringify([
      'Contract negotiation and pricing sign-off',
      'Guaranteed closed deals or attended show rate guarantees',
    ]),
    capacityBasis: 'HOURS',
    defaultCapacity: 50.0,
    coverageHours: 'Monday - Friday, 9am - 6pm WAT',
    responseExpectations: 'Within 30 minutes for hot intent signals',
    requiredClientInputs: 'Calendar integration links, qualifying question checklist, buyer persona guidelines.',
    reviewCadence: 'Bi-weekly pipeline review and daily appointment audit',
    commercialModel: 'FIXED_PLUS_MANAGEMENT',
    defaultBasePrice: 150000.0,
    currency: 'NGN',
    version: 1,
  },
  {
    packageType: 'SALES_CLOSING',
    title: '30-Day Ads + Follow-Up Pilot',
    description: 'One offer and audience, campaign management, speed-to-lead system, weekly scorecard and coaching for your in-house closers. We coach and train your closers — we are not the closers. Ad spend paid separately to Meta; bounded process guarantee, no revenue or ROAS guarantee.',
    suitableCustomerSummary: 'Businesses with a named in-house closer, calendar capacity and a stable offer.',
    activitiesIncluded: JSON.stringify([
      'Campaign creation and management for one offer and audience',
      'Coaching for your in-house closers on objections and follow-up',
      'Weekly scorecard and agreed process target',
      'Speed-to-lead follow-up system your team runs',
    ]),
    activitiesExcluded: JSON.stringify([
      'Unilateral price cuts below approved floor',
      'Binding delivery schedule promises without client approval',
    ]),
    capacityBasis: 'HOURS',
    defaultCapacity: 60.0,
    coverageHours: 'Flexible based on prospect appointments',
    responseExpectations: 'Same-day turnaround for proposal adjustments',
    requiredClientInputs: 'Proposal deck, deliverable scope template, rate card, margin minimums.',
    reviewCadence: 'Weekly deal inspection and win/loss analysis',
    commercialModel: 'FIXED_PLUS_MANAGEMENT',
    defaultBasePrice: 250000.0,
    currency: 'NGN',
    version: 1,
  }
];

export async function listServicePackages(organizationId?: string) {
  // Ensure default templates exist
  const existingCount = await db.servicePackage.count({
    where: { organizationId: null }
  });

  if (existingCount === 0) {
    for (const pkg of STANDARD_PACKAGES) {
      await db.servicePackage.create({ data: pkg });
    }
  }

  return await db.servicePackage.findMany({
    where: {
      OR: [
        { organizationId: null },
        ...(organizationId ? [{ organizationId }] : [])
      ],
      isActive: true,
    },
    orderBy: { defaultBasePrice: 'asc' }
  });
}

export async function getServicePackage(packageId: string) {
  return await db.servicePackage.findUnique({
    where: { id: packageId }
  });
}
