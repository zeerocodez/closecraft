# DSS external purchase claims + outcome proof plan (15 Dec 2026)

Emmanuel's ambition: **the best digital product of 2027.** That is earned
with proof, not claimed in copy. This document records (1) the Nestuge/Selar
claim system shipped with it, and (2) the outcome-proof plan that lets DSS
publish results honestly as cohorts complete.

## 1. Claim system (free-plan marketplaces, no webhooks)

Flow: buy on Nestuge/Selar → delivery message sends buyer to
`https://www.closecrafthq.com/dss/claim?provider=nestuge&programme=<slug>`
→ buyer submits email + order reference + programme → claim sits **PENDING**
→ admin matches reference + email + programme against the provider sale
record in **DSS Admin → Claims** → **Approve** enrols exactly once and emails
a one-time magic sign-in (set-password) link; **Reject** emails the reason
and the resubmit path.

Double-charge / double-enrolment guards:

- One claim per external order: `@@unique([provider, orderReference])`,
  references normalized (case/space-insensitive).
- Re-submitting the same order returns the existing claim; a different
  email/programme on the same reference is a generic conflict that reveals
  nothing about the first buyer.
- Approval is a conditional status transition (PENDING/REJECTED →
  PROCESSING), so two admins cannot approve twice; a repeat approve is a
  no-op and sends no second email.
- If the buyer was already enrolled (e.g. also paid on our checkout),
  approval records `duplicateEnrolment`, creates no second enrolment, and
  both admin and buyer are told to arrange a duplicate refund.
- Starter claims grant the ₦20,000 upgrade credit keyed on the external
  reference (once), with account + magic link; no course is opened.
- Notifications: buyer claim-received (DSS-35), approved + magic link
  (DSS-36), rejected + reason (DSS-37), admin alert (DSS-38). Admin nav
  badge counts pending claims.

Production step: run
`prisma/migrations/20261215_dss_external_purchase_claim/migration.sql`
in Supabase SQL Editor (idempotent; RLS enabled, no public policies).
Until it runs, the claim form returns a plain "contact us with your
receipt" message and the admin queue is empty — nothing breaks.

Upgrade trigger: when Nestuge volume justifies Plus (API/webhooks),
replace manual verification with `transaction.succeeded` webhook →
same approval path automatically. The claim table remains the audit record.

## 2. Outcome proof plan — how "best" gets earned

Publish nothing we cannot show. Every public number must trace to a
record: enrolment, assessment, certificate, placement, or a named
graduate who consented in writing.

### What we measure per cohort (from existing systems)

| Proof | Source of truth | Publish rule |
|---|---|---|
| Enrolled / completed | Enrollment + lesson progress | Counts with cohort dates; completion = certificate issued |
| Skill gain | Rubric scores (8 criteria, pass 12/16), first vs final scored call | Median + range, n stated; never cherry-picked best |
| Portfolio projects | 4 project deliverables per student | Show real artefacts only with student consent |
| Certification | Verifiable certificate registry | Link the verification page, not screenshots |
| Interviews / offers | Career-support tracker (student-reported + evidence) | Label self-reported; offers need employer name + consent |
| Stage 5 placements | Placement board (paid externships) | Employer, role, duration; pay only if employer consents |
| Refunds / dropouts | Payment + enrolment status | Publish alongside outcomes — honesty is the differentiator |
| Satisfaction | End-of-cohort survey, all students invited | Response rate stated; verbatim quotes only with consent |

### Cadence

1. **Cohort 1 (Jan 2027):** baseline rubric in week 1, final scored call,
   project proof packs, exit survey. Publish a cohort report within
   30 days of cohort end — whatever it shows (standing commitment).
2. **Every cohort after:** same report template, same definitions, so
   cohorts are comparable. Definitions never change silently; if they
   must, the report says so.
3. **Graduate stories:** one per month maximum, real name/photo only with
   written consent, their words, their numbers, no scripted outcomes.
4. **Mentor proof:** publish mentor names/photos/bios only when confirmed
   and contracted; session recordings/clips only with student consent.
5. **Marketplace listings (Nestuge/Selar):** update copy only from the
   published cohort report. Until Cohort 1 completes, listings sell the
   programme structure, curriculum, mentor model and guarantee — zero
   outcome claims, zero testimonials, zero ratings we did not earn there.

### Quality bar for every surface

- One dominant next action; whose move it is, stated plainly.
- Full price / amount payable / amount saved side by side, always.
- Mobile-first, verified at phone width signed in as the role.
- Every promise on a page maps to a feature that exists today or a
  dated cohort commitment. If it is not built, it is not in the copy.
- Support promise we can keep: claim verification and Help Room replies
  within one business day; project feedback within 24 hours (mentor SLA).

### 2027 proof milestones (targets, not claims)

- Q1: Cohort 1 report published; first verifiable certificates; first
  Stage 5 placements attempted with 5–10 recruited employers.
- Q2: two cohorts of comparable data; first consented graduate stories;
  Nestuge/Selar ratings earned from real buyers.
- Q3: employer repeat-hire evidence; interview-to-offer funnel published
  with n and definitions.
- Q4: annual outcomes report across all 2027 cohorts, including
  refunds/dropouts. Only then may copy say what the data supports.

## 3. Best-of-2027 audit (15 Dec 2026) — gaps and gates

| Area | State today | Priority gap | Gate before claiming/scaling |
|---|---|---|---|
| Curriculum | Sprint 28 lessons, Flagship 32, teach→guided→scored, AI buyer + AI interviewer drills | Lesson-level completion/quality data does not exist yet | Cohort 1 completion + rubric gain published |
| Mentors | Pod model, clinics, checkpoints, weekend masterclass designed and sold | No confirmed named mentors | Names/photos published only when contracted; mentor SLA tracked |
| Projects | 4 portfolio projects + capstone in programme | No real student proof packs yet | Consented artefacts from Cohort 1 |
| Career/interview | AI drills, mock, 30/90-day support, talent pool | No interview/offer data | Tracker with denominators; self-reported labelled |
| Placement | Stage 5 board live, certification-gated | Employer pipeline 5–10 not yet recruited | Employers signed before placement copy strengthens |
| Support | Help Room, help centre, claim queue, email automation | Claim verification is manual (free Nestuge) | 1-business-day SLA; webhook automation at Plus volume |
| Payments | Bachs NGN/USD + Paystack fallback, Nestuge/Selar claim path | Bachs test payments still owed; duplicate-refund path manual | Test NGN+USD end-to-end before diaspora ads |
| Outcomes | Outcomes page: definitions + denominators, no invented results | No completed cohort | Cohort 1 report within 30 days of end, whatever it shows |
| Marketplaces | Nestuge listing pack + claim onboarding | No sales/ratings yet on Nestuge/Selar | Ratings/testimonials only from real buyers there |

Roadmap rule: each quarter, copy may only advance one step behind the
proof. Structure sells Cohort 1; Cohort 1 data sells 2027.
