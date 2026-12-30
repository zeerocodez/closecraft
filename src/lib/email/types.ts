export type EmailContext = 'CLOSECRAFT' | 'DSS';

export type ClosecraftTemplateId =
  | 'CC-01'
  | 'CC-02'
  | 'CC-03'
  | 'CC-04'
  | 'CC-05'
  | 'CC-06'
  | 'CC-07'
  | 'CC-08'
  | 'CC-09'
  | 'CC-10'
  | 'CC-11'
  | 'CC-12'
  | 'CC-13'
  | 'CC-14'
  | 'CC-15'
  | 'CC-16'
  | 'CC-17';

export type DSSTemplateId =
  | 'DSS-01'
  | 'DSS-02'
  | 'DSS-03'
  | 'DSS-04'
  | 'DSS-05'
  | 'DSS-06'
  | 'DSS-07'
  | 'DSS-08'
  | 'DSS-09'
  | 'DSS-10'
  | 'DSS-11'
  | 'DSS-12'
  | 'DSS-13'
  | 'DSS-14'
  | 'DSS-15'
  | 'DSS-16'
  | 'DSS-17'
  | 'DSS-18'
  | 'DSS-19'
  | 'DSS-20'
  | 'DSS-21'
  | 'DSS-22'
  | 'DSS-23'
  | 'DSS-24'
  | 'DSS-25'
  | 'DSS-26'
  | 'DSS-27'
  | 'DSS-28'
  | 'DSS-29'
  | 'DSS-30'
  | 'DSS-31'
  | 'DSS-32'
  | 'DSS-33'
  | 'DSS-34'
  | 'DSS-35'
  | 'DSS-36'
  | 'DSS-37'
  | 'DSS-38';

export type TemplateId = ClosecraftTemplateId | DSSTemplateId;

export type RenderedEmail = {
  templateId: TemplateId;
  context: EmailContext;
  subject: string;
  preheader: string;
  html: string;
  text: string;
};

export type EmailRenderResult = RenderedEmail;

export type BaseEmailData = {
  first_name?: string;
  support_url?: string;
};

// Closecraft Data Types
export type CC01Data = BaseEmailData & {
  verification_url: string;
  verification_code?: string;
  verification_expiry_description?: string;
};

export type CC02Data = BaseEmailData & {
  workspace_name: string;
  trial_end_datetime: string;
  dashboard_url: string;
};

export type CC03Data = BaseEmailData & {
  workspace_name: string;
  trial_end_datetime: string;
  billing_url: string;
};

export type CC04Data = BaseEmailData & {
  workspace_name: string;
  trial_end_datetime: string;
  billing_url: string;
};

export type CC05Data = BaseEmailData & {
  workspace_name: string;
  plan_name: string;
  billing_period: string;
  amount_paid: string;
  payment_reference: string;
  dashboard_url: string;
  billing_url: string;
};

export type CC06Data = BaseEmailData & {
  workspace_name: string;
  amount_due: string;
  billing_url: string;
  order_reference: string;
};

export type CC07Data = BaseEmailData & {
  workspace_name: string;
  access_end_datetime: string;
  recurring_disabled?: boolean;
  billing_url: string;
};

export type CC08Data = BaseEmailData & {
  reset_url: string;
  reset_expiry_description?: string;
};

export type CC09Data = BaseEmailData & {
  security_event_datetime: string;
  account_recovery_url: string;
};

export type CC10Data = BaseEmailData & {
  workspace_name: string;
  inviter_name: string;
  invited_role_label: string;
  invitation_url: string;
  invitation_expiry_datetime: string;
};

// Trial activation drip (Funnel C1) — sent by the trial lifecycle sweep
// in src/lib/marketing/trialLifecycle.ts while a trial is running.
export type CC11Data = BaseEmailData & {
  workspace_name: string;
  onboarding_url: string;
};

export type CC12Data = BaseEmailData & {
  workspace_name: string;
  inbox_url: string;
};

export type CC13Data = BaseEmailData & {
  workspace_name: string;
  trial_end_datetime: string;
  billing_url: string;
};

// Paid retention lifecycle (30 Dec 2026) — manual billing means a
// paying client must be reminded before lapse, never silently charged.
export type PaidRetentionData = BaseEmailData & {
  workspace_name: string;
  plan_name: string;
  period_end_datetime: string;
  billing_url: string;
};
export type CC14Data = PaidRetentionData;
export type CC15Data = PaidRetentionData;
export type CC16Data = PaidRetentionData;
export type CC17Data = PaidRetentionData;

// DSS Data Types
export type DSS01Data = BaseEmailData & {
  programme_name: string;
  cohort_name: string;
  review_required?: boolean;
  application_url: string;
  application_reference: string;
};

export type DSS02Data = BaseEmailData & {
  programme_name: string;
  cohort_name: string;
  offer_url: string;
  offer_expiry_datetime?: string;
};

export type DSS03Data = BaseEmailData & {
  programme_name: string;
  cohort_name: string;
  original_fee: string;
  discount_amount?: string;
  tax_or_fee_label?: string;
  tax_or_fee_amount?: string;
  amount_paid: string;
  payment_reference: string;
  order_reference: string;
  access_status: 'ACTIVE' | 'PENDING';
  receipt_url: string;
};

export type DSS04Data = BaseEmailData & {
  programme_name: string;
  cohort_name: string;
  dashboard_url: string;
  start_datetime?: string;
  has_live_schedule?: boolean;
};

export type DSS05Data = BaseEmailData & {
  cohort_name: string;
  schedule_action_label: 'confirmed' | 'updated';
  schedule_url: string;
  display_timezone: string;
  changed_session_title?: string;
  previous_datetime?: string;
  new_datetime?: string;
};

export type DSS06Data = BaseEmailData & {
  session_title: string;
  session_datetime: string;
  programme_name: string;
  session_url: string;
  approved_preparation_note?: string;
};

export type DSS07Data = BaseEmailData & {
  assignment_title: string;
  feedback_url: string;
  revision_due_datetime?: string;
};

export type DSS08Data = BaseEmailData & {
  programme_name: string;
  completion_review_url: string;
  revision_due_datetime?: string;
};

export type DSS09Data = BaseEmailData & {
  programme_name: string;
  certificate_url: string;
};

export type DSS10Data = BaseEmailData & {
  programme_name: string;
  order_url: string;
  order_reference: string;
};

export type DSS11Data = BaseEmailData & {
  programme_name: string;
  order_reference: string;
  refund_reference: string;
  refund_amount: string;
  refund_processed_datetime: string;
  refund_details_url: string;
  approved_access_change_message?: string;
};

// Productization templates (11 Dec 2026)
export type DSS12Data = BaseEmailData & { programme_name: string; claim_url: string };
export type DSS13Data = BaseEmailData & { programme_name: string; cohort_name: string; pod_name?: string; coach_name?: string; dashboard_url: string };
export type DSS14Data = BaseEmailData & { next_lesson_title?: string; dashboard_url: string; unsubscribe_url: string };
export type DSS15Data = BaseEmailData & { programme_name: string; balance_amount: string; pay_url: string };
export type DSS16Data = BaseEmailData & { employer_name: string; role_title?: string; placement_url: string };

export type DSSFollowupData = BaseEmailData & {
  programme_name: string;
  route_name?: string;
  readiness_label?: string;
  cohort_name?: string;
  seats_line?: string;
  deadline_line?: string;
  cta_url: string;
  whatsapp_url?: string;
  unsubscribe_url: string;
};
export type DSS17Data = DSSFollowupData;
export type DSS18Data = DSSFollowupData;
export type DSS19Data = DSSFollowupData;
export type DSS20Data = DSSFollowupData;
export type DSS21Data = DSSFollowupData;

export type DSSScholarshipData = BaseEmailData & {
  /** Full/scholarship/saved line — never the discounted price alone. */
  price_line: string;
  seats_line: string;
  apply_url: string;
  unsubscribe_url: string;
};
export type DSS22Data = DSSScholarshipData;
export type DSS23Data = DSSScholarshipData;
export type DSS24Data = DSSScholarshipData;
export type DSS25Data = DSSScholarshipData;

// Automatic admissions (11 Dec 2026)
export type DSSAdmissionData = BaseEmailData & {
  programme_name: string;
  cohort_name: string;
  /** Full/scholarship/saved line — never the discounted price alone. */
  price_line: string;
  full_tuition?: string;
  claim_line: string;
  cta_url: string;
};
export type DSS26Data = DSSAdmissionData;
export type DSS27Data = DSSAdmissionData;
export type DSS28Data = BaseEmailData & { cta_url: string; apply_url: string };
export type DSS29Data = BaseEmailData & { apply_url: string };

export type DSS30Data = BaseEmailData & { programme_name: string; amount_line: string; step_line: string; pay_url: string; unsubscribe_url: string };
export type DSS31Data = BaseEmailData & { price_line: string; apply_url: string };
export type DSS32Data = BaseEmailData & { programme_name: string; balance_amount: string; pay_url: string };
export type DSS33Data = BaseEmailData & { date_label: string; digest_lines: string[]; dashboard_url: string };
export type DSS34Data = BaseEmailData & { dashboard_url: string; unsubscribe_url: string };

export type DSS35Data = BaseEmailData & { programme_name: string; provider_name: string; order_reference: string; help_url: string };
export type DSS36Data = BaseEmailData & { programme_name: string; provider_name: string; claim_url: string; already_enrolled?: boolean };
export type DSS37Data = BaseEmailData & { programme_name: string; provider_name: string; reason: string; claim_url: string };
export type DSS38Data = BaseEmailData & { programme_name: string; provider_name: string; order_reference: string; buyer_email: string; admin_url: string };
