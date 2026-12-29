# Guardrails, Client Ownership & Respond SLA (Slice C, 29 Dec 2026)

Audit + implementation record for the rebuild guardrails slice.
Scope held: homepage/marketing, inbox/team assignment, appointments,
capture/scoreboard, DSS (routes/pricing/January cohort) and the DFY
foundation services copy were not touched. No `ENCRYPTION_KEY` was
created; tenants keep their own WABA; there is no shared gateway.

## Audit findings (what was already true)

- **STOP/opt-out**: natural-language detector (`src/lib/whatsapp/optOut.ts`)
  with false-positive guards; webhook sets `optedOutOfMarketing`, stops
  the Lead Recovery Agent chain, and `sendWhatsAppMessage` refuses
  opted-out leads for every caller. Recovery campaigns suppress opted-out
  leads. Solid; unchanged.
- **Tenant isolation**: organisation resolved from session; WhatsApp
  sender blocks cross-tenant lead/conversation; draft/brief endpoints
  org-scope the lead. One hole found and fixed (below).
- **Token crypto**: AES-256-GCM, `AUTH_SECRET` fallback precedence
  preserved, encrypt/decrypt fail closed, legacy plaintext passes
  through. Connect/callback/refresh paths all encrypt. Solid; unchanged.
- **AI metering/spend caps**: one shared monthly AI-operations pool;
  qualification, drafting, briefs and agent drafting assert before
  spending and meter after (Phase 0 hard-cap fix). Two unmetered AI
  paths found and fixed (below).
- **Approval queue**: Lead Recovery Agent is Tier 3 act-with-approval —
  nothing sends without a human decision, approvals expire in 24h,
  template text cannot be edited at approval, send-time stop conditions
  re-verified, approve/reject audited, duplicate sends blocked by send
  key. Client-supplied `senderType: 'AI'` is coerced to HUMAN in the
  messages route. Solid; kill switch now also gates it.
- **Settings ownership**: WhatsApp connect/disconnect, templates and AI
  settings were role-gated (Owner/Admin/Manager). Meta mutations were
  not (below). Data export existed but settings copy claimed it needed
  engineering, and the export silently truncated (below).

## Gaps fixed in this slice

1. **Meta integration mutations had no role check.** Any workspace
   member (setter/closer included) could disconnect the client's Meta
   access, toggle Pages/forms, or bulk-import leads. All four routes
   now use `requireIntegrationManager` and write audit entries
   (`META_INTEGRATION_DISCONNECTED`, `META_PAGE_TOGGLED`,
   `META_FORM_TOGGLED`, `META_LEADS_IMPORTED`).
2. **Disconnect did not wipe credentials.** Per-Page tokens and the
   legacy organisation Meta token survived disconnect. They are now
   nulled in the same transaction; ad accounts deactivate too.
   Toggle-page also returned the stored (encrypted) Page token to the
   client — now stripped from the response.
3. **Cross-tenant write in messages route.** A caller-supplied `leadId`
   from another workspace got a conversation created under the caller's
   org pointing at that lead; the non-WhatsApp path then recorded a
   message and touched the other tenant's lead row. Lead ownership is
   now verified before conversation creation, and the conversation's
   lead must belong to the caller's org.
4. **No tenant kill switch.** `Organization.aiSettings.automationPaused`
   (existing JSON field, no migration) now: blocks AI-sender WhatsApp
   dispatch at the single sender gate (persisted as CANCELLED, visible
   in-thread), treats the Lead Recovery Agent as off and cancels pending
   approvals on flip, and degrades AI qualification to the deterministic
   fallback. Human-typed replies still send.
5. **Unmetered AI spend.** Commitment extraction and recovery-import
   lead intelligence called OpenAI outside the AI-operations pool.
   Both now assert the entitlement first (exhausted → deterministic
   fallback, never spend past the cap) and meter real AI calls.
   The AI settings card footer also falsely claimed drafting/briefs
   were unmetered — corrected.
6. **Silent export truncation.** Workspace export capped at 200 leads
   with no signal. It now returns `totalCount`, `truncated` and an
   explicit note, and the audit reason records truncation.
7. **No ownership surface, no respond SLA.** Settings → Security now
   shows the client-ownership checklist (Page / Instagram / ad account
   / WABA / data export / revocable access / audit trail), first-response
   SLA for the last 30 days with a configurable target (default 15 min,
   clamped 5–1440), the AI meter vs hard cap, recent sensitive-action
   audit entries, and the kill switch. API: `GET/PATCH
   /api/settings/guardrails` (manager-gated). SLA maths is pure and
   shared: `src/lib/guardrails/sla.ts`.

## Semantics that must not drift

- **First response** = first outbound message that actually left the
  platform (SENT/DELIVERED, HUMAN or AI). Dry-run logs, FAILED and
  CANCELLED attempts never count. Clock starts at `Lead.createdAt`.
  Opted-out (STOP) leads are excluded — no response is owed after STOP.
- **Instagram is NOT_VERIFIABLE**: CloseCraft stores no IG asset/token,
  so the checklist says so plainly instead of implying connection via
  the Page/portfolio. Closing this needs IG asset capture at Meta
  connect time (future slice).
- **Kill switch ≠ workspace suspension.** Human replies, drafting and
  briefs (human-initiated) continue; automation stops. Organisation
  `status: SUSPENDED` is still only enforced at lead capture — a
  platform-level suspension gate across sends/AI is a separate decision.
- **Settings reads fail open to defaults** (existing AI-3b pattern): if
  the aiSettings read fails, `automationPaused` reads as false. The
  sender gate reads the org row directly and treats only an explicit
  `true` as paused. A fail-closed variant would need the settings read
  to distinguish "unreadable" from "unset" — noted, not changed, to
  avoid breaking ingestion paths that depend on defensive reads.
- **Audit writes are failure-isolated** and reported (`auditLogged`)
  rather than silently assumed, matching the ads manager pattern.
- **DSS/practice AI** (roleplay, assessor, ask) remains outside the
  workspace AI-operations pool by design boundary — DSS was explicitly
  out of scope for this slice and must not be degraded by it. Whether
  DSS AI needs its own spend cap is a separate decision.
- **Export cap remains 200/request** (now honestly reported). A full
  paginated/streamed archive export is follow-up work; the checklist
  copy does not claim otherwise.
