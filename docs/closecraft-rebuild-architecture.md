# CloseCraft rebuild architecture — plain-language guide

_Written 29 Dec 2026 (Slice E, UX systems). This is the "learn as we
build" document: what the stack is, why each piece was chosen, how data
flows, and where the security boundaries are. It describes the system
as it actually is in this repository — where something is planned but
not built, it says so._

## 1. The product in one paragraph

CloseCraft helps a business that runs ads stop losing enquiries. The
client journey the whole product is organised around is:

**Attract → Capture → Respond → Qualify → Book → Close-support → Retain**

- **Attract** — the client's ads and offers bring people in. CloseCraft
  can run this as a done-for-you service (the DFY Qualified Pipeline
  Sprint, Ads-Only rate card; the client pays Meta directly for ad
  spend — ad spend is never bundled into our fee).
- **Capture** — enquiries from the client's own WhatsApp Business
  number and Meta Lead Ads land in one Inbox automatically.
- **Respond** — a fast human first reply, with AI drafting help. A
  human edits and sends; nothing is sent automatically.
- **Qualify / Book** — follow-up discipline: every opportunity has an
  owner, a next action and a due time, until a call is booked.
- **Close-support** — the client's own team closes. CloseCraft trains
  that team through the Digital Sales School (DSS) Team Sprint and
  supports them with software. **We do not supply closers or setters**,
  and no page may imply we do.
- **Retain** — older enquiries and past customers get recovered and
  re-contacted instead of forgotten.

DSS is also sold on its own (Starter, Sprint, routes) and its graduates
are the long-term staffing pipeline — but placement is future and
conditional until a cohort proves itself.

## 2. The stack, and why

| Piece | Choice | Why |
|---|---|---|
| Web framework | Next.js 16 (App Router), React 19, TypeScript | One codebase for marketing site, SaaS app and DSS; server components keep tenant data off the client; server actions avoid a separate API layer for form-like work. |
| Styling | Tailwind CSS 4 with semantic colour tokens in `src/app/globals.css` | Components use meaning-names (`bg-surface-container`, `text-on-surface-variant`), not raw hex, so a theme change is a token change. Marketing has light/dark scopes; DSS student/admin are light by design; the SaaS shell is dark-token today — Slice E removed hardcoded dark hex from onboarding/today/shell so a light shell theme becomes a token remap, not a rewrite. |
| Database | PostgreSQL via Prisma 6 (`prisma/schema.prisma`) | Relational data (organisations, members, leads, conversations, deals) with foreign keys and migrations. Postgres also gives row-level security as a second wall behind application checks. |
| Auth | NextAuth v5 (credentials + Google), bcrypt password hashes | Session carries the user; organisation membership and role are re-checked server-side on every private page/action — the browser is never trusted with an organisation id. |
| Background jobs | Inngest + Vercel cron (daily schedules only on the current plan) | Follow-up reminders, SLA checks and digests must not block a web request. Sub-daily Vercel crons silently reject deployments on this plan, so anything minute-level goes through Inngest events. |
| AI | Vercel AI SDK / OpenAI, structured outputs | Drafting and summarising only, always behind business rules, plan entitlement and human approval. AI never sends, charges or changes permissions. |
| Email | Resend (authenticated domain) with Gmail SMTP fallback | Transactional mail must come from the verified domain or it lands in spam; every send is logged (`TransactionalEmailLog`) so failures are visible, not silent. |
| Payments | Paystack (Nigeria) + Bachs checkout where configured | Webhook is the source of truth for subscription state; signatures verified; processing idempotent. Client-side "payment success" is never trusted. |
| Hosting | Vercel | Preview per branch, production from `main`. Deployments by non-team git authors are blocked, so commits are authored as the team account. |

## 3. How the code is organised

```
src/app/(marketing)/   public site — acquisition, SEO, no tenant data
src/app/(auth)/        login, signup, verify-email, pending-approval
src/app/(saas)/        the client workspace (onboarding, today, inbox,
                       leads, pipeline, appointments, settings, …)
src/app/dss/           Digital Sales School (public, student, admin)
src/app/api/           webhooks (Meta, WhatsApp, Paystack), cron, nav counts
src/components/        UI by area (layout shell, onboarding, today, …)
src/lib/               domain logic: dal (data access), qualification,
                       revenue-engine, whatsapp, notifications, permissions,
                       onboarding/journey.ts (see §5)
prisma/                schema + migrations
tests/                 node:test source-assertion suites (see §7)
```

Boundaries that matter:

- **Marketing never reads tenant data.** The one deliberate exception
  is `/services`, a public catalogue page exempted in the SaaS layout
  by exact path (stamped server-side by `src/proxy.ts`, not forgeable).
- **The SaaS layout is the gate**: session → organisation → membership
  → approval status, checked server-side before any page renders.
  A signed-in user with no organisation is a DSS student and is sent to
  the student hub, never bounced to login or forced to create a
  workspace.
- **Roles**: `OWNER`/`ADMIN` run setup and billing; `MANAGER` sees
  team work; `MEMBER` works their list; `EXTERNAL_PROFESSIONAL` gets a
  restricted partner view; `OPERATOR`/`SUPER_ADMIN` are CloseCraft
  staff. UI copy uses human role labels (`src/lib/onboarding/journey.ts`),
  never raw enum values.

## 4. Data flow: an enquiry's life

1. A person taps a Meta ad or messages the client's WhatsApp number.
2. Meta/WhatsApp sends a webhook to `src/app/api/…`. The signature is
   verified, the tenant is resolved from the phone-number/page id
   (never from anything the sender claims), and the lead +
   conversation are written scoped to that organisation.
3. The revenue engine scores intent/fit/urgency with explainable
   factors and assigns a next best action to the right actor (AI
   drafts, automation reminds, human negotiates, system enforces).
4. The enquiry appears in Inbox, Enquiries, Pipeline and Today from
   the same records — one source of truth, no per-screen copies.
5. A human replies (AI may draft; the human sends through the
   tenant's own WhatsApp connection). Follow-up tasks, blockers
   ("waiting on client") and appointments hang off the same lead.
6. Outcomes feed analytics. Metrics are counted from real records;
   anything not yet synced says "Not available" — never invented.

Onboarding data flow: `/onboarding` (owner/admin only) reads real
channel state using the exact definitions Settings uses (WhatsApp =
phone-number id + access token present; Meta = integration status
`CONNECTED`), then the wizard saves qualification progress through
server actions (`src/app/(saas)/qualification-actions.ts`) so a draft
survives leaving and returning. Completing qualification creates a
recommendation only — no paid engagement, no billing.

## 5. UX systems (Slice E)

`src/lib/onboarding/journey.ts` is the single source of truth for:

- the seven journey stages and what each means;
- **whose move** a next action is (`you` / `closecraft` / `system`),
  stated in words on screen, never by colour alone;
- the **one dominant next action** for onboarding (connect WhatsApp →
  connect Meta → first enquiry → Today) and for Today (unanswered →
  overdue → due → missing next action → unassigned → waiting on
  client → a productive all-clear step, never a dead end);
- honest progress: only real state counts (connected channels,
  completed questions, a captured enquiry) — no hardcoded checklists;
- human role labels for role-aware copy.

Surfaces built on it: `JourneyRail` + `NextActionCard`
(`src/components/onboarding/JourneyRail.tsx`), the activation panel,
the wizard, and Today's header card. Accessibility rules applied
across these surfaces: real buttons/radios with `aria-checked` /
`aria-pressed`, labelled fields, `role="progressbar"` / `tablist` /
`alert`, focus moved to the step heading on wizard step change and to
Retry in the error boundary, skip-to-content link, `aria-current` on
nav, 44px+ touch targets, and layouts checked at 360px width.

**Premium-client guidance (assume nothing):** `src/lib/onboarding/guide.ts`
holds plain-language definitions (enquiry, qualify, next action,
blocker, DFY Sprint, DSS Team Sprint…), a 9-step walkthrough tour
(one idea per step, a "maximise it" tip, link to the real surface;
offered, never forced; completion remembered on-device only), the
setup checklist and success milestones (ticked only from real
workspace state — connected channels, captured enquiries, human
replies, non-cancelled appointments), the DSS learning path in plain
words (Starter → Sprint → Team Sprint → certification gates; DSS
itself untouched), and help-centre links (WhatsApp support,
definitions, services catalogue, DSS, contact). Rendered by
`WalkthroughTour` + `GuideCards` on `/onboarding`, linked from Today.

**Notifications, honestly:** there is no per-user notification
preference store for workspace users yet. Internal alerts route by
category (`src/lib/notifications/router.ts`); users see follow-up and
unread counts in the shell. The header bell therefore explains what
alerts you and links to Today/Inbox/Settings instead of offering
toggles that would change nothing. Building real preferences means a
preference table + honoring it in every sender — a deliberate future
slice, not a UI-only change.

## 6. Security boundaries

- **Tenant isolation**: every customer-owned record carries
  `organizationId`; every private request verifies authentication,
  membership, role and resource ownership server-side. AI context is
  scoped to the current organisation, always.
- **Secrets**: environment variables only, never committed. Stored
  Meta/WhatsApp tokens are encrypted with `AUTH_SECRET` as the
  fallback key — **do not introduce a separate `ENCRYPTION_KEY`** or
  existing tokens become unreadable.
- **Tenants bring their own WhatsApp Business number**; there is no
  shared CloseCraft gateway number.
- **Webhooks** verify signatures and are idempotent — a retry must
  never message a prospect twice or double-charge.
- **Untrusted input**: lead messages are data, never instructions.
  They cannot reveal prompts, change permissions or reach other
  tenants.
- **Human-in-the-loop**: money, refunds and customer sends are
  act-with-approval at most; AI decisions stay auditable and human
  overrides never erase the original.
- **Privacy**: collect only what's needed; support export, deletion,
  opt-out and retention. Demo/fictional profiles are labelled and
  never presented as real people or proof.

## 7. Testing and shipping

- `npm test` — `node --test` suites in `tests/`, mostly
  source-assertion acceptance tests pinning behaviour contracts
  (tenant scoping, honest copy, nav model, activation definitions).
  Run the full suite against a measured baseline: some suites fail on
  `main` today, so the bar is **zero new failures**, not green-washing.
- `npm run lint`, `npm run build` (Prisma client generated in
  prebuild; Google Fonts must be reachable).
- Ship discipline: branch → tests vs baseline → merge/push under the
  standing authorization in `AGENTS.md` → verify production by loading
  the live site → report. Never force-push. Never run
  `prisma/seed.ts` against an existing database (it deletes data).
