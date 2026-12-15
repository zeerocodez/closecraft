# DSS Mentors, Projects, Career Support & Interview Prep — Brief, Design, Offer
**15 Dec 2026 · Emmanuel: "make the DSS programme with mentors, projects, career support and interview prep. Then sell it with a better offer" + "Adding more value and increasing price… grandfather current scholarship/applicants."**
Extension of the existing programme/pricing structure — not a wholesale replacement.

## Audit (live + code, 15 Dec)
- Live /dss: ladder Free → Starter ₦20,000 (credited) → Sprint ₦100,000 → Flagship routes ₦100,000 / Both ₦130,000 founding (full ₦150,000). Scholarship banner: full ₦100,000 / pay ₦50,000 / save ₦50,000, 25 of 25 seats.
- Already built: cohorts (cap 30–45), pods of 10–15, 24h feedback SLA, Help Room, assignments + PortfolioArtifact models, AI buyer roleplay, rubric 12/16, verifiable certificate, Stage 5 placement (certified-only talent pool, 2–4wk paid externship, employer pays student), scholarship awards storing payableNGN per award, instalments, starter credit, Bachs NGN/USD.
- Missing as a named, sellable system: mentor structure, defined portfolio projects, career support window, interview prep. "Mentor" appears nowhere in DSS code.

## Design (feasible, honest, no invented people)
### Mentors — "pod coach" model
- Every Sprint/Flagship student is in a pod of 10–15 with a named pod coach (mentor) assigned before week 1. Names/photos published only when real mentors are confirmed — never invented.
- Weekly 90-min pod clinic (project review + live practice + Q&A), 2 one-to-one checkpoints (Sprint wk 2 & 4; Flagship wk 3 & 7), project feedback within existing 24h SLA, Help Room presence.
- Mentor standard (recruitment bar): has personally done setter/closer work or managed those who do; scored calibration on the 12/16 rubric; no earnings promises to students.
- Starter: no mentor (self-paced) — stated plainly. Internship track: observed evaluators (existing).

### Projects — portfolio of proof (uses existing assignments/portfolio)
Sprint (one per week): 1) Offer & buyer research brief + 20-prospect ICP list. 2) Outreach + follow-up sequence (WhatsApp/LinkedIn/email) with qualification records. 3) Discovery call recording + decision map + proposal. 4) Proof pack: scored call, pipeline/KPI sheet, 60-second pitch video.
Flagship adds: capstone campaign (live or simulated pipeline end-to-end) + objection battlecard + weekly report series. Each project: brief → submit → mentor feedback → portfolio artifact employers can open.

### Career support
- Sprint: 30 days post-completion group career support. Flagship/Both: 90 days.
- CV + LinkedIn proof-pack review, application system (target list, tracker, follow-up cadence), weekly job-search clinic during support window, talent-pool/Stage 5 matching for certified graduates (existing, not guaranteed).
- Outcomes published honestly per existing commitment; no job guarantee.

### Interview prep
- Mock interview circuit: 1 group mock + 1 scored mock (mentor/evaluator) before certification ends; question bank themes (experience trap, metrics, tools/CRM, remote-work discipline), STAR proof stories from projects, 60-second pitch, commission/salary negotiation, trial-task preparation, red-flag offer check.

## Pricing — more value, higher price, grandfathered
Rationale: mentor time is the real cost. Per pod of 12, Sprint mentor load ≈ 26 hrs (clinics 6h + checkpoints 8h + project reviews ~12h). At an assumed ₦15,000–25,000/hr mentor cost (estimate, to confirm with real hires) that is ₦32,500–54,000 per student — the ₦50,000 increase funds the mentor layer at the low/mid estimate; group career clinics keep support cost bounded. Clean round numbers, instalments stay simple.

| Programme | Was | New full tuition | Instalments | USD |
|---|---|---|---|---|
| Starter | ₦20,000 | ₦20,000 (unchanged, still credited) | 2 × ₦10,000 | $20 |
| Career Sprint | ₦100,000 | **₦150,000** | 2 × ₦75,000 | $149 → **$199** |
| Setters / Closers route | ₦100,000 | **₦150,000** | 2 × ₦75,000 | $100 → **$150** |
| Both Routes | ₦150,000 (founding ₦130,000) | **₦250,000** (founding Jan cohort **₦225,000**, save ₦25,000; save ₦50,000 vs routes separately) | 2 × ₦112,500 / 3 × ₦75,000 founding | $150 → **$250** |
| Live Role Plays / Internship | ₦100,000 | **₦150,000** | 2 × ₦75,000 | $150 |

### Grandfathering / scholarship honesty
- First-cohort scholarship payable is **locked at the advertised rate**: Sprint/routes pay **₦50,000**, Both pay **₦75,000** (USD $74.50 / $50 / $75). Existing awards already store payableNGN, so checkout honours them automatically; new first-cohort awards use the same locked payable.
- Copy therefore stops claiming "50% of new tuition" (that would be ₦75,000). Everywhere: **Full tuition ₦150,000 · First-cohort scholarship: you pay ₦50,000 · You save ₦100,000** (Both: full ₦250,000 · pay ₦75,000 · save ₦175,000). Full/pay/save side by side, always.
- Anyone who applied/enrolled/was awarded before 15 Dec 2026 keeps the price they were shown. New direct enrolments see new tuition before paying — no surprise charges. Starter credit unchanged and still does not stack with scholarship.
- After the first cohort, scholarship (if renewed) can return to a true 50% of new tuition (₦75,000 Sprint) — Emmanuel's call then; not promised now.
- Economics note: first cohort at locked ₦50,000 is an acquisition/proof investment; mentor cost per scholarship student exceeds their fee at mid estimate. Cap is the existing 25 seats; full-pay and later cohorts carry the model. Flagged, not hidden.

## Build (this ship)
1. `src/lib/dss/career-programme.ts` — single source for mentor/project/career/interview content + offer stack.
2. Landing: new "Mentors, projects, career support, interview prep" section + value stack with full/pay/save; updated prices/FAQ; grandfather note.
3. Scholarship page + banner + services/dss page: locked-payable honest lines.
4. Student page `/dss/career` (Mentors, projects & career) + nav link — checklist, next action, links to assignments/roleplay/placement/help room.
5. Product features updated; affiliate commissions kept at 35%.
6. Tests for pricing/scholarship lock/career content; pinned tests updated where price legitimately changed.

## Remaining human inputs
- Real mentors: recruit/confirm pod coaches (names, photos, pay rate) before first cohort starts; publish only confirmed people.
- Employers for Stage 5 (existing open item: 5–10).
- Mentor pay confirmation to validate ₦15–25k/hr assumption; clinic scheduling (day/time) in cohort ops.
- Emmanuel: confirm 30/90-day career windows are deliverable as group clinics.

## Weekend masterclasses + AI interview engine (15 Dec, same day)
- Weekend masterclass hosted by mentors: live demo of full process, cold-sales practice volunteers with on-the-spot feedback, project clinic, open Q&A. Phone-friendly, replay for enrolled students.
- AI engine extended to interview prep: 6 AI interviewer drills (experience trap, metrics, remote discipline, pay negotiation, trial task, final round) in Practice Studio Part 4 / Workshop 12, teach-first after proof pack. Trade-secret safeguards: interviewer hidden concerns in serverBuyerFacts only, stripped by projectStudentScenario; students see brief + truthful proof facts + plain feedback, never prompts/hidden concerns/scoring internals. Tested: projection leak check per scenario.
