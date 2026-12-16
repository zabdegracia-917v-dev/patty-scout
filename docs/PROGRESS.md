# PROGRESS.md — Context Memory

> **This file is the ultimate cross-tool context memory.** All coding agents MUST update this file on every meaningful change. If you finish work without updating PROGRESS.md, the work is **not** considered complete.

**Last Updated:** 2026-11-20
**Updated By:** Claude Code (Scout PoC)
**Active Branch:** main

---

## 0. How to Use This File

### 0.1 When to Update

You MUST update PROGRESS.md when you:

- Start or finish a task / subtask listed below.
- Make a code change, however small.
- Make or revise a design decision.
- Add, modify, or remove tests.
- Change environment variables or infrastructure config.
- Discover a blocker, risk, or open question.
- Switch tools between sessions.

### 0.2 How to Update

1. Bump **Last Updated** + **Updated By** at the top.
2. Append an entry to the **Session Log** (top of log = newest).
3. Tick / untick relevant **Task Tracker** checkboxes.
4. Update **Open Decisions**, **Known Blockers**, **Test Coverage** as needed.
5. If you started/finished a phase, update the **Phase Plan**.
6. Keep entries terse. Link to files where helpful.

### 0.3 What Belongs Here vs Elsewhere

- **Here:** state of work, decisions, blockers, what's next, who/what did what.
- **Not here:** architectural rationale (→ [SPEC.md](SPEC.md)), style rules (→ [STYLE_GUIDE.md](STYLE_GUIDE.md)), test definitions (→ [TEST_CASES.md](TEST_CASES.md)).
- **Never here:** secrets, raw tokens, PII.

---

## 1. Project Snapshot

> Fill this in for your project after `pnpm bootstrap`.

| Field            | Value                                                                                                                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Project**      | patty-scout                                                                                                                                                                                                                                                                    |
| **Mission**      | Scout finds upcoming events where the growth team can meet its target clients, adds them to an events tracker with a case for the spend, and lets the team rate them and pick which to attend and who goes. (Spec: Backline flowchart 1, "Scout: Leads and events discovery".) |
| **Hosting**      | AgentBase hosts it (Imported)                                                                                                                                                                                                                                                  |
| **Model**        | `gpt-54-a6ad349d` via the AgentBase gateway                                                                                                                                                                                                                                    |
| **UI**           | Inbox-like, dense events tracker · APC theme **Kowloon** (AgentBase Studio), Rethink Sans + Bricolage Grotesque                                                                                                                                                                |
| **Stacks**       | pnpm + Turborepo · Mastra (agents) · Next.js + Astryx + Better Auth (web) · zod · Postgres/Redis (remote/managed)                                                                                                                                                              |
| **Repo Root**    | <path>                                                                                                                                                                                                                                                                         |
| **Primary Docs** | [SPEC.md](SPEC.md), [TECH_STACK.md](TECH_STACK.md), [STYLE_GUIDE.md](STYLE_GUIDE.md)                                                                                                                                                                                           |

---

## 2. Phase Plan

> Track major phases here. Mark each: Not Started / In Progress / Completed / Blocked

| #   | Phase                                                           | Status      | Exit Criteria                         |
| --- | --------------------------------------------------------------- | ----------- | ------------------------------------- |
| 1   | PoC: input sheet → discovery run → events tracker → rate + pick | In Progress | The person has reacted to the tracker |
| 2   | Real search, Sheets/hand-off, learning loop, full tests         | Not Started | Mocks replaced, §4.2 test bar met     |

---

## 3. Task Tracker (live)

> Mark each task `[ ]`, `[~]` in-progress, `[x]` done, `[!]` blocked.

- [x] Started from the Envoy project (`sales-agent-outreach` @ f7fa148) with fresh history; Envoy removed (a colleague owns Envoy)
- [x] Scout agent `scout` + 5 tools (mock search, real Postgres tracker)
- [x] Input sheet page, events tracker (rate, who goes, attend/skip), run report, CSV export
- [~] Review gate: waiting on the person's feedback
- [~] Real event search: built (Google Events via SerpApi or SearchApi, optional module, sample fallback); waiting on a search key (B-5) and AgentBase credit (B-1) for a live run
- [ ] Hand-off of picked events to outreach (flowchart 2)
- [x] Learning loop (built; live review waits on AgentBase credit, B-1): Scout reviews a run, growth lead approves or asks for a revision, versioned playbook with restore
- [x] Remove placeholder `example-agent` / `summary-agent` from the crew (2026-12-01, so AgentBase imports Scout flat)

---

## 4. Open Decisions

| ID    | Decision                                                                                                                                                                                                                                                                                          | Date       | Rationale                                                                                                                 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| D-001 | Scout is its own project, not part of Envoy; built from Envoy's foundation                                                                                                                                                                                                                        | 2026-11-20 | Someone else now works on Envoy                                                                                           |
| D-002 | Input sheet and events tracker live in the app (CSV export), not Google Sheets                                                                                                                                                                                                                    | 2026-11-20 | Globe blocks Workspace OAuth (same as Envoy's Gmail)                                                                      |
| D-003 | Any signed-in team member can approve playbook changes (who approved is recorded); no separate growth-lead role yet                                                                                                                                                                               | 2026-11-20 | Keeps the PoC small; add a role if the team wants it enforced                                                             |
| D-004 | Real event search through SerpApi Google Events, as an optional module with labelled samples as the floor                                                                                                                                                                                         | 2026-11-20 | Eventbrite search API retired 2019; Google Custom Search closed to new customers, ends 2027-01-01; no search on AgentBase |
| D-005 | Add SearchApi as a second Google Events source (SerpApi first if both keys exist)                                                                                                                                                                                                                 | 2026-11-20 | SerpApi phone verification not working for the person; SearchApi has the same data, no card                               |
| D-006 | When Scout does not answer, `POST /api/runs` runs discovery without AI in the web app (shared `runKeywordDiscovery`, same event search); every event is labelled "matched by keywords, not reviewed by Scout", scores capped at 80, spend not assessed                                            | 2026-11-25 | Lets the local demo run while AgentBase credit is below zero; no agent involved, so the A2A-only rule is untouched        |
| D-007 | Scout uses AgentBase Studio's look: APC theme Kowloon, its fonts loaded with next/font                                                                                                                                                                                                            | 2026-11-25 | The person found the Nova look generic; brand fonts had never loaded (system font fallback)                               |
| D-008 | "Who's there" lists only what events publish (speakers, sponsors, exhibitors, organizers, partners), never attendee lists or LinkedIn; on demand per event (≤2 searches, ≤3 page reads); target accounts matched in code from the input sheet, not by the model                                   | 2026-11-25 | Attendee lists are not public; the search allowance is small; matching must be dependable                                 |
| D-009 | Scout's agent is hosted on AgentBase (`patty-scout-a4888d78`) with its AI on the AgentBase gateway (company-billed); the website calls it through the AgentBase proxy and runs locally (Render dropped 2026-12-01); sign-up can be limited with `SIGNUP_ALLOWED_DOMAINS` — ADR-003 and amendments | 2026-12-01 | Owner's decisions                                                                                                         |

---

## 5. Known Blockers

| ID  | Blocker                                                                                                                                                                                                                       | Impact                                           | Workaround                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| B-1 | AgentBase credit balance is below zero: LLM calls and Hannibal (database agent) answer HTTP 402                                                                                                                               | Discovery runs stop part way; no new database    | Someone with access tops up the organisation's AgentBase credit                        |
| B-2 | Event search runs on samples until `SERPAPI_API_KEY` is set (sample events are labelled everywhere)                                                                                                                           | No real events yet                               | B-5                                                                                    |
| B-3 | Shares Envoy's database (`sales_agent_outreach_c94a9367`), in its own `patty_scout_*` schemas                                                                                                                                 | Coupled to a database the Envoy owner may change | `pnpm db:provision` once B-1 is fixed                                                  |
| B-4 | Live check of Scout writing a review (L1) waits on B-1; approve/restore were checked live with a script standing in for Scout                                                                                                 | Review wording unproven                          | Run "Review the last run" once credit is back                                          |
| B-6 | Scout's AI version of "Who's there" (reading pages, naming speakers/sponsors) is untested live until AgentBase credit is back (B-1); the page reader checks DNS before fetching but not again at connect time (DNS rebinding) | Fallback only for now                            | Live check once credit is back; pin the resolved address if this goes beyond local use |
| B-7 | No hosting for the website: Render was dropped, so only the owner can open Scout (locally); Scout's AI also needs the AgentBase credit topped up (B-1)                                                                        | Team cannot use it yet                           | Owner to choose a hosting option                                                       |

---

## 6. Test Coverage

| Area                | Tests                                            | Status  |
| ------------------- | ------------------------------------------------ | ------- |
| Agents (Vitest)     | `apps/agents/src/**` — placeholder example tool  | Passing |
| Web/shared (Vitest) | `apps/web/test/**` — env schema + fitness guards | Passing |
| E2E (Playwright)    | `apps/web/e2e/**` — home page                    | Passing |

---

## 7. Environment State

| Variable | Value                                                |
| -------- | ---------------------------------------------------- |
| `Node`   | current LTS (`.nvmrc`: `lts/*`)                      |
| `pnpm`   | 9.15.9                                               |
| `Ports`  | Mastra 47319 · Web 47320 (one pair; infra is remote) |

---

## 8. Session Log

- **2026-12-16 · Claude Code · AgentBase webApp entry ·** AgentBase refused the revision with `web_app_target_missing` because `agentbase.import.json` had no `webApp` block. `scripts/emit-import-manifest.mjs` now writes it (web Dockerfile, port 47320, readiness `/api/health`, required runtime env = schema-required names plus BETTER_AUTH_SECRET and BETTER_AUTH_URL). Test WEB-029. Not yet committed or pushed; AgentBase reads the git revision, so it needs a push to `develop` before re-importing.
- **2026-12-16 · Claude Code · Dummy-data end-to-end test ·** Added `packages/shared/src/dummy-run.spec.ts` (DUMMY-E2E-1, catalog SCOUT-E2E-006): one discovery run on a dummy sheet, with fake search results and an in-memory event table. Covers the sheet, searches, matching, the upcoming-date window, duplicate skipping, run counters, a second run adding nothing, and a failing search. Does not cover the agent (AgentBase), the web route, Slack or email. Passing: 4 new cases; shared suite 92 passing; typecheck clean.
- **2026-12-15 · Claude Code · Past ratings tab removed ·** The owner chose not to use the Past ratings tab yet. Removed the code (shared table and functions, sync, tool output), its tests, the template, the env variable, and its handoff and catalog entries. The `past_rating` table may still exist in the database; it is empty and unused. Checks re-run below in this entry.
- **2026-12-15 · Claude Code · Past ratings tab ·** The input sheet can now have a "Past ratings" tab, read through `SCOUT_PAST_RATINGS_URL` (its own tab link, in the same spreadsheet so the Apps Script trigger fires for it). Parser `packages/shared/src/past-ratings.ts`; table `past_rating`; `syncInputSheet` reads and validates both tabs before saving either, and fingerprints both (`sheetFingerprint`). `get_past_relevance` returns the tab. Template `docs/past-ratings/past-ratings-template.csv` (header only). **Verified:** verify:poc ✓; shared, web and agents suites pass (counts in the run output). Not committed. Still open: the tab link is not set in `.env` yet.
- **2026-12-15 · Claude Code · Chat no longer invents results; growth-lead gate; skill files ·** Chat prompts had returned events and scores with no run open (the tools answered "This run is over."). `scout.ts` now has an "In chat" section that forbids listing events, searches or scores without a run, and the rule that presented results must come from a tool result (`SCOUT_INSTRUCTIONS` exported). Playbook approve, reject, revise and restore now need `SCOUT_GROWTH_LEAD_EMAILS` (`apps/web/app/lib/growth-lead.ts`; empty means nobody). Seven skill files written in `docs/skills/`, one per spec row, each mapped to its code. **Verified:** verify:poc ✓; web 36 files / 431 tests ✓ (1 skipped); agents 19 files / 173 tests ✓. Not committed. Still open: Growth must supply the sheet rows and 5 to 10 past ratings, and name the growth lead.
- **2026-12-15 · Claude Code · Payer context on hosted model calls ·** Hosted chats failed with `402 hosted_model_payer_required` because model calls did not forward the inbound `x-agentbase-chain` header (AgentBase docs, import-from-repo and pricing-and-access). Fix: `auth.ts` captures it into the request context, `request-context.ts` `attachChain` adds it to calls to the AgentBase gateway only, `agentbase-model.ts` forwards it. **Verified:** verify:poc ✓; agents 17 files / 168 tests ✓ (4 new in AGT-028). Needs a push and a redeploy in AgentBase Studio before a hosted chat can be retested.
- **2026-12-15 · Claude Code · Apps Script trigger live, handover docs ·** Apps Script written (`docs/apps-script/scout-sheet-trigger.gs`), owned by ab.degracia2190@gmail.com because the sheet's ownership transfer was blocked. Tunnel `ngrok http 47320` used for testing. Owner confirmed a sheet-triggered run: report emails received. Wrote `docs/HOWTO-SHEET-TRIGGER.md` (Apps Script setup, tests, troubleshooting) and `docs/HANDOVER.md` (architecture, running, env names, input sheet, known limits). **Verified:** verify:poc ✓; web 35 files / 425 tests ✓; shared 7 files / 88 tests ✓. Not committed.
- **2026-12-15 · Claude Code · Sheet-edit trigger endpoint ·** Added `POST /api/runs/from-sheet` for the input sheet's Apps Script: bearer-secret check (`apps/web/app/lib/sheet-trigger.ts`, constant-time, 503 when unset), hash-gated sync (`syncInputSheet(..., onlyIfChanged)`, `sheet_hash` column), and the run logic moved from the route into `apps/web/app/lib/discovery.ts`. `POST /api/runs` is now a thin wrapper. `.env` gained `SCOUT_SHEET_TRIGGER_SECRET` (generated locally, not recorded here), `SCOUT_TRIGGER_USER_ID`, `SCOUT_TRIGGER_EMAIL`. Checked with curl: no header and wrong secret → 401; the correct secret ran a discovery (the first hash was new). **Verified:** verify:poc ✓; web 35 files / 425 tests ✓; shared 7 files / 88 tests ✓; `pnpm poc` restarted. Not committed. Apps Script not written.
- **2026-12-15 · Claude Code · Readable run email ·** Owner's first real run emailed raw Scout notes with ISO dates. `apps/web/app/lib/run-email.ts` now builds an HTML email with a plain-text part: Manila-time dates, new events listed (date, city, score, why, spend case, link), failed searches in plain words. `gmail.ts` sends multipart/alternative; `run-report.ts` and `runs/route.ts` pass the run's added events. **Verified:** verify:poc ✓; web 34 files / 418 tests ✓. Not yet sent to the owner's inbox. Spec check against the Growth workflow: gaps logged in HANDOFF §2.
- **2026-12-15 · Claude Code · Input sheet from Google Sheets, Gmail reports ·** Both owner sheets are empty ("Untitled spreadsheet", no cells), so the layout is ours: a "Setting / Value" sheet, template at `docs/input-sheet-template.csv` (dummy data). `packages/shared/src/sheets.ts` parses it (`inputSheetFromCsv`) and turns a sheet link into its CSV export. `POST /api/runs` syncs the sheet into Postgres before starting a run (`apps/web/app/lib/input-sheet-sync.ts`, `SCOUT_INPUT_SHEET_URL`); an unreadable or invalid sheet answers 422 and no run starts. Run reports now go to Slack and/or Gmail (`apps/web/app/lib/gmail.ts` with `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, recipient `SCOUT_REPORT_EMAIL_TO`). Neon is the hosted `DATABASE_URL`; the local Docker Postgres is stopped. **Verified:** verify:poc ✓; web 33 files / 405 tests ✓; shared 6 files / 81 tests ✓. Not committed. Tracker write-back to Sheets not built (needs Google OAuth).
- **2026-12-15 · Claude Code · Local run, sample cleanup, Envoy hand-off and Slack run report ·** Set up `patty-scout` locally (`pnpm install`, `.env` from the example, Postgres 16 in Docker on localhost for testing, AgentBase connected with the Precast tab values, model `gemini-35-flash-8111649e`). Deleted the 5 untouched sample rows from the local tracker (backup in the session scratchpad); kept the one the owner rated and assigned. Added `GET /api/handoffs` (attended events with attendees; contract in `apps/web/app/lib/handoffs.ts`) and a run report to Slack through `SCOUT_REPORT_WEBHOOK_URL` (`apps/web/app/lib/run-report.ts`, called from `apps/web/app/api/runs/route.ts`). Gmail not wired (needs Google OAuth). Google Sheets input sheet and tracker: both shared sheets returned empty on export, so the column layout is unknown; not built. **Verified:** verify:poc ✓; web unit 33 files / 398 tests ✓ (incl. new `handoff-and-report.spec.ts`, 5 tests). Not committed.

<auto-journal: 2026-12-01 08:20:43 — file edit>

<auto-journal: 2026-12-01 08:20:25 — file edit>

<auto-journal: 2026-12-01 08:20:19 — file edit>
<auto-journal: 2026-12-01 05:22:18 — file edit>
<auto-journal: 2026-12-01 03:17:17 — file edit>

<auto-journal: 2026-12-01 03:16:44 — file edit>
<auto-journal: 2026-11-25 05:45:25 — file edit>

<auto-journal: 2026-11-25 05:44:44 — file edit>
<auto-journal: 2026-11-25 03:45:06 — file edit>

<auto-journal: 2026-11-25 03:37:34 — file edit>
<auto-journal: 2026-11-25 03:29:36 — file edit>
<auto-journal: 2026-11-25 03:18:04 — file edit>

<auto-journal: 2026-11-25 03:12:04 — file edit>
<auto-journal: 2026-11-20 06:29:59 — file edit>
<auto-journal: 2026-11-20 06:21:18 — file edit>

<auto-journal: 2026-11-20 06:17:45 — file edit>
<auto-journal: 2026-11-20 06:04:55 — file edit>
<auto-journal: 2026-11-20 03:03:23 — file edit>

<auto-journal: 2026-11-20 02:58:06 — file edit>

<auto-journal: 2026-11-20 02:55:07 — file edit>
<auto-journal: 2026-11-13 10:08:12 — file edit>
<auto-journal: 2026-11-12 01:29:41 — file edit>
<auto-journal: 2026-11-11 07:35:28 — file edit>
<!-- Newest first. The progress-stamp hook appends <auto-journal> markers here. -->

- **2026-12-01 · Claude Code · Scout reviews earlier keyword-matched events ·** With AgentBase credit topped up, the 16:36 run went through Scout's AI on the hosted agent (mode `ai`, 6 searches of its own, 2 events added with Scout's score/why/spend case); 3 of its 6 searches timed out on both SerpApi and SearchApi from the hosted container (open). The owner noticed most events still said "not reviewed by Scout" (from keyword runs) and asked Scout to review events that have no Scout assessment yet, and never re-review ones that do. Added `listUnreviewedEvents` / `saveScoutReview` (shared; only `assessed_by = 'keywords'` upcoming events, ≤15 per run, updates only Scout's fields and sets `assessed_by = 'scout'`, counted in new `run.reviewed`), tools `list_unreviewed_events` / `save_event_reviews`, instruction step 5 in the discovery run; run report and finish message show "N earlier reviewed". **Verified:** verify:poc ✓, lint ✓, unit 664 ✓ (new `scout-review-tools.spec.ts` 3). Needs a Studio redeploy to reach the hosted agent.

- **2026-12-01 · Claude Code · Render removed ·** The owner decided not to use Render. Removed `render.yaml`, `apps/web/test/render-blueprint.spec.ts` and `docs/DEPLOY_RENDER.md`; dropped the Render-only code (`SCOUT_AGENTS_HOSTPORT` in `a2a-client.ts` and the env schema, the `RENDER_EXTERNAL_HOSTNAME` fallback in `auth.ts`) and their tests; retired test IDs SCOUT-DEPLOY-003 and SMOKE-SCOUT-009. Kept: AgentBase hosting via the proxy, `SIGNUP_ALLOWED_DOMAINS`, the optional direct-Claude switch. ADR-003 amendment 3. Account-side clean-up (Render GitHub app, any Render services) is the owner's.

- **2026-12-01 · Claude Code · Search keys on the hosted agent ·** The owner added `SERPAPI_API_KEY` and `SEARCHAPI_API_KEY` to the AgentBase Variables namespace and redeployed. Checked after the redeploy: `patty-scout-a4888d78` still registered with card `scout` and 12 tools; subscription ACTIVE. Whether the hosted agent searches live (not samples) is unverified until the credit allows a run.

- **2026-12-01 · Claude Code · Hosted on AgentBase; website through the proxy ·** After the owner deleted the first import (registered as `crew-orchestrator`) and re-imported, AgentBase lists `patty-scout-a4888d78` (listing `a763e4f5-…`) with card name `scout` and all 12 tools. Subscribed the project's Application to the listing (`agentbase.subscribe`, ACTIVE). Set `PRECAST_LOCAL_AGENTS=0` in `.env` as the owner asked; `pnpm poc` now starts only the website. Proof: a chat call resolved `scout` through the subscription to `…/proxy/a2a/917ventures/patty-scout-a4888d78` and AgentBase answered HTTP 402 (credit below zero) — routing works, the credit is the only blocker. `render.yaml` trimmed to the website only (proxy mode with the Application's credentials); guard test rewritten. Guide rewritten. Hosted agent still needs `SERPAPI_API_KEY`/`SEARCHAPI_API_KEY` in its AgentBase Variables namespace (else sample search), then a redeploy. **Verified:** unit tests below; the hosted agent's AI is unverified until the credit is topped up.

- **2026-12-01 · Claude Code · Imported on AgentBase; Scout made the only agent ·** The owner asked to switch the website to the AgentBase-hosted agent (`PRECAST_LOCAL_AGENTS=0`). First check found no Scout on AgentBase; after the owner imported the GitHub repo in Studio, the registry lists `patty-scout-05ef7d9a` (listing `e44a52dc-…`), but its card is named `crew-orchestrator` (skill `chat`): with three crew members the import registered the coordinator, while the website calls `scout`. Removed the template's placeholder agents (`example-agent`, `summary-agent`, `example-tool`); the crew is Scout alone, so the orchestrator is dormant and AgentBase imports Scout flat. Locally `/api/agents` now serves only `scout`, card name `scout`. **Not switched yet:** `PRECAST_LOCAL_AGENTS` stays `1` until the owner redeploys in Studio, the Application is subscribed to the new listing and the card reads `scout` (deploy skill rule). **Verified:** verify:poc ✓, lint ✓, unit 666 ✓.

- **2026-12-01 · Claude Code · Render with AgentBase AI ·** The owner learned direct Claude API use bills separately from the company's Claude plan and chose: AI on AgentBase (company tab), hosting on Render. `render.yaml`: `scout-agents` now takes the five AgentBase Application settings (`sync: false`) instead of `ANTHROPIC_API_KEY`; database stays on the AgentBase-provisioned Postgres (no Neon). New guard `apps/web/test/render-blueprint.spec.ts` (agent private and on AgentBase, direct call with shared generated token, sign-up limited, no secret values in the file). Guide rewritten, ADR-003 amended. GitHub is not signed in on this Mac.

- **2026-12-01 · Claude Code · Independent of AgentBase (code + Render setup) ·** The owner chose to make Scout usable by colleagues without AgentBase: Claude, Render, company emails only. Code: `apps/agents/src/mastra/lib/scout-model.ts` (with `ANTHROPIC_API_KEY`, Scout runs on Mastra's built-in Anthropic provider, `SCOUT_MODEL` default `anthropic/claude-sonnet-5-5`; without, AgentBase as before); `apps/web/app/lib/auth.ts` (`SIGNUP_ALLOWED_DOMAINS` enforced in a Better Auth `databaseHooks.user.create.before` for every sign-up path; public address from `BETTER_AUTH_URL` or Render's `RENDER_EXTERNAL_HOSTNAME`); `apps/web/app/lib/a2a-client.ts` (`directAgentsBase`: `MASTRA_INTERNAL_URL` or Render's scheme-less `SCOUT_AGENTS_HOSTPORT`). `render.yaml`: `scout-agents` private service + `scout-web` web service, Singapore, `0.5c-512mb`, shared generated `AGENT_API_TOKEN`, generated `BETTER_AUTH_SECRET`, secrets as `sync: false` (format checked against Render's Blueprint spec). Guide `docs/DEPLOY_RENDER.md`; decision ADR-003. **Verified:** verify:poc ✓, lint ✓, unit 662 ✓ (+7: sign-up domains, addresses, model choice). **Not done (needs the owner's accounts):** Anthropic key, Neon database + data copy, GitHub push, Render deploy (B-7).

- **2026-11-25 · Claude Code · SearchApi as automatic backup ·** The person has both keys and wants SerpApi first, SearchApi as backup. Added `withBackup` in `packages/shared/src/event-search.ts`: when both keys are set, each call (event search and web search) goes to SerpApi; if it fails (used up, refused, no answer), the same call goes to SearchApi; an empty answer is not a failure; `provider` reports whoever answered, so runs and events record the real source; both failing names both errors. The failover is logged as a warning in each app. **Verified:** verify:poc ✓, lint ✓, unit 655 ✓ (+5 failover). Not exercised live (SerpApi has not failed).

- **2026-11-25 · Claude Code · SerpApi live; database-outage handling ·** The person verified a SerpApi account and added `SERPAPI_API_KEY` (format checked without reading it out). Scout now searches through SerpApi (it wins over SearchApi). Live: Google Events "conferences in Manila" 15 events; web search "SEAMLESS Singapore 2027 speakers" 8 real pages (no google.com links); a full discovery run (keyword fallback, AgentBase still 402) 4 searches, 48 found, 0 added, 3 duplicates. Two earlier attempts failed because this Mac intermittently could not resolve the database host (ENOTFOUND in both apps, while the shell resolved it), which left runs stuck as "running" and made `POST /api/runs` crash with an empty response; fixed: the fallback's failure path now survives an unreachable database and answers in plain words ("could not reach its database … network problem on this computer"); stuck runs still close via the 15-minute clean-up (two were closed by hand). **Verified:** verify:poc ✓, lint ✓, web unit 388 ✓ (+1 outage test).

- **2026-11-25 · Claude Code · "Who's there" on each event ·** The person asked for high-potential attendees or speaking companies on each event. Built on demand: "Find who's there" on the event (`apps/web/app/WhosThere.tsx`, `POST /api/events/:id/whos-there`). Scout (A2A, event id only) uses new tools `get_event_for_lookup`, `search_web_for_event` (Google web results via SerpApi/SearchApi `engine=google`, ≤2 per lookup), `read_event_page` (≤3; only the event page or pages this lookup found; never LinkedIn; `apps/agents/src/mastra/lib/read-page.ts` refuses non-public addresses incl. via redirects, non-HTML, >600 KB), `save_whos_there` (sources must be found pages; target flag computed in code). Fallback when Scout does not answer: two searches with the event's city and year, pages kept, target companies named in them marked "Mentioned". New input-sheet field "Companies we want to meet" (`target_companies`; sample: BPI, GCash, Maya, UnionBank, Pru Life UK). Model in `packages/shared/src/whos-there.ts` (`event.whos_there` jsonb, previous result kept until a new one is saved). **Verified:** verify:poc ✓, lint ✓ (incl. shared), unit 649 ✓ (whos-there 13, read-page 5, route 5), E2E 27/27 ✓ (SCOUT-E2E-005). Live fallback on SEAMLESS: first try found audio-speaker ads and google.com links, so searches now add city + year and Google links are unwrapped or dropped; second try: 3 real pages incl. the organizer's (Terrapinn) brochure and exhibitor list, no sample targets named. ~18 of 100 SearchApi searches used.

- **2026-11-25 · Claude Code · AgentBase look (Kowloon theme + real fonts) ·** The person said the app looked generic and chose AgentBase's branding. Found: the APC fonts had never loaded in any Precast theme (no font files, so the Mac system font showed); the vendored tokens already carry Kowloon, AgentBase Studio's theme, with all 46 semantic roles in light and dark (prefix `kw`) but it was not built. (An edit briefly overwrote 16 of those roles with guesses before the existing values were noticed; the file was restored from git, nothing invented.) Built Kowloon in `scripts/build-apc-theme.mjs`, `pnpm set-theme kowloon`; fonts emitted as `var(--font-<slug>, '<Family>')` with a `--font-family-display`; `apps/web/app/theme/fonts.ts` loads Rethink Sans + Bricolage Grotesque via next/font (bundled, 0 requests to Google); `h1` takes the display family in `globals.css`. Checked in the browser: Electric Indigo buttons, Rethink Sans text, Bricolage Grotesque titles, light and dark. Recorded in `docs/DESIGN_SYSTEM.md`. **Verified:** theme:build --check ✓, verify:poc ✓, lint ✓, web unit 382 ✓ (APC contrast guards now include Kowloon), E2E 26/26 ✓. No logo (none provided).

- **2026-11-25 · Claude Code · Discovery without AI (keyword fallback) ·** The person asked whether the demo runs without AgentBase credit. Moved the event search module and samples into `packages/shared` (`event-search.ts`, `event-samples.ts`; Node crypto replaced by FNV-1a so it can be bundled; keys passed in, agents wrapper `lib/event-search.ts`). New `packages/shared/src/keyword-discovery.ts`: `buildKeywordSearches` (≤4 broad searches from the regions), `keywordMatch` (industry words incl. synonyms anywhere; general business/tech words only in the name and only for wanted event types; academic "International Conference on …" series skipped; Metro Manila cities count as Metro Manila; score cap 80; why = "Matched by keywords, not reviewed by Scout: …"; spend "Not assessed"), `runKeywordDiscovery`. `POST /api/runs` falls back to it when Scout fails and records `run.mode = 'keywords'`; events get `assessed_by = 'keywords'`. UI: warning banner, "Keyword match" badges, "Keyword score", run report says "matched by keywords". **Verified:** verify:poc ✓, lint ✓, unit 623 ✓ (new `keyword-discovery.spec.ts` 7; route fallback tests), E2E 26/26 ✓. Live: first keyword run added 16 events, too loose (SearchApi tags many events "Category: Business"); tightened, removed those 16 unrated test events, re-ran: 4 searches, 48 found, 5 added (SEAMLESS Singapore, AI Revolution Summit QC, Tech 2.0, a digital marketing & tech conference, an AI founders meetup). Also fixed backspace characters an edit script had written in place of `\b`. ~10 of 100 SearchApi searches used so far.

- **2026-11-24 · Claude Code · Live event search verified ·** The person added a SearchApi key to `.env` (format checked without reading it out; 24 characters, plain text). Restarted the agents app; two live searches through the real module returned 21 events ("conferences in Manila") and 11 ("business events in Makati"), parsed with dates, cities, formats and links. Observations: broad searches bring in many off-target events (academic conference series, concerts, social meetups) that Scout must filter out; many results have no link and none had a price. A full discovery run is still blocked by AgentBase credit (B-1).

- **2026-11-20 · Claude Code · SearchApi as a second event search source ·** The person could not sign up for SerpApi (its phone verification was not working). Added SearchApi (searchapi.io Google Events; 100 free searches, no credit card): `searchApiSearch` (key in an `Authorization` header, never the URL), `parseSearchApiEvent` (date text incl. Today/Tomorrow, city, venue, start time, price/free; no end date). `resolveEventSearch()`: SerpApi key → SearchApi key → labelled samples. Provider `searchapi` added; UI says "Google Events" for either live source. SearchApi's docs say Google Events now returns nothing for narrow searches, so Scout's instructions ask for broad searches with a place ("conferences in Manila") and do the narrowing when picking. Env: optional `SEARCHAPI_API_KEY` (schema, `.env.example`, empty line in `.env`). **Verified:** verify:poc ✓, lint ✓, unit 616 ✓ (+6 SearchApi), E2E 26/26 ✓. **Not verified:** a live SearchApi search (no key yet, B-5).

- **2026-11-20 · Claude Code · Scout real event search (module) ·** Research: Eventbrite's public search API was retired in 2019; Google's Custom Search JSON API is closed to new customers and ends 2027-01-01; the AgentBase registry has no web search (only YouTube/TikTok/Reddit/Trello search tools). Chosen: SerpApi Google Events (structured title, date, address, link, venue, ticket links; Eventbrite and LinkedIn events appear through Google). Built `apps/agents/src/mastra/lib/event-search.ts`: `resolveEventSearch()` is the one choke point (key set → `serpapi`, else labelled `sample`); `parseGoogleEvent` (year inference for "Dec 7", end day never from a time range, source from link/ticket sources, online/hybrid detection, unsafe links dropped); errors name the cause (refused key, searches used up) and never contain the key. Each run caches its results (`run.results`, `run.provider`); `add_events_to_tracker` takes result ids from this run only, plus Scout's eventType/industries classification; events record `found_via` (existing rows = sample). UI: "Sample" badges, banner and run report say which search ran; CSV has a Sample column. Env: optional `SERPAPI_API_KEY` (schema, `.env.example`, empty line in `.env`). TECH_STACK updated. **Verified:** verify:poc ✓, lint ✓, unit 610 ✓ (new `event-search.spec.ts` 12), E2E 26/26 ✓; sample labels checked in the browser. **Not verified:** a live SerpApi search (no key yet, B-5) and a full run (AgentBase credit, B-1).

- **2026-11-20 · Claude Code · Scout learning loop + owed browser tests ·** After the person's go-ahead on the PoC. Playbook (`playbook` versions, never edited, and `playbook_proposal` in `patty_scout_app`): **Review the last run** (`POST /api/playbook/review`) opens a proposal and asks Scout over A2A with its id only; Scout's `get_run_for_review` compares its scores with the team's ratings and picks, and `save_playbook_proposal` stores a review + add/remove rule changes (refuses changes that do nothing). The growth lead approves (new version, refused if the playbook moved on since the review), rejects, or gives feedback for Scout to revise. Any version, including the empty start, can be restored as a new version. Discovery runs now read `get_playbook` and follow its rules. New `/playbook` page and nav. Agent failures now show a plain message instead of "JSON-RPC -32603". **Verified:** verify:poc ✓, lint ✓, unit 598 ✓ (new `playbook-routes.spec.ts` 7, `applyRuleChanges`/`noOpChanges`), E2E 26/26 ✓ (new `e2e/scout.spec.ts`: tracker, input sheet, playbook). Live: approve → v1 and restore → v2 worked in the browser with a script standing in for Scout (test rows deleted after); "Review the last run" failed cleanly on the AgentBase 402 with no review left stuck. **Not verified:** Scout writing a real review (B-1).

- **2026-11-20 · Claude Code · Scout PoC (Backline flowchart 1) ·** New project `patty-scout` in `~/Projects/patty-scout`, from the Envoy project's foundation (sign-in, Nova, AgentBase, Postgres) with fresh git history; Envoy code and docs removed. Ports 47319/47320. Model `packages/shared/src/scout.ts` (schema `patty_scout_app`: `input_sheet`, `run`, `event`); rules `eventKey`/`sameEvent` (duplicates across sites), `isUpcoming`, `canAttend` (high/medium + someone going), `pastRelevance`, CSV with formula guard. Agent `scout` + tools: `get_input_sheet`, `get_past_relevance`, `save_keyword_searches`, `find_upcoming_events` (MOCK index), `add_events_to_tracker` (details copied from search results, append only). `POST /api/runs` creates the run, calls Scout over A2A with the run id only, and records done/failed. Web: Events (tracker + run report), Input sheet, Ask Scout. **Verified:** verify:poc ✓, lint ✓, unit 589 ✓, E2E 22/22 ✓; live: run built 6 searches, found 9, added 4 (cross-site duplicate merged), then failed on AgentBase 402 (credit below zero, B-1); rate → who goes → attend works. Fixed: rating an event no longer jumps to the next one. Hannibal also 402 → shares Envoy's DB for now (B-3).

- **2026-11-11 → 2026-11-13 · Claude Code · Envoy (origin) ·** This project began as `sales-agent-outreach` (Envoy, outreach agent, steps 1–4 of 6). That history stays with the Envoy project.

- **2026-08-11 · Claude Code · orchestrator-crew Phases 2 + 4(R2/R3) — import-manifest emission + container telemetry ·** **P2:** extended `scripts/emit-import-manifest.mjs` to emit an `orchestration` block into `agentbase.import.json` — orchestrator id read from `ORCHESTRATOR_ID` via regex (single source; no TS loader/DB needed in the bare-Node emit context), `members` omitted (AgentBase discovers them, same as `agents`), `defaultImport: orchestrator-only`. Guarded by `apps/agents/src/mastra/orchestration-manifest.spec.ts` (manifest orchestrator === `ORCHESTRATOR_ID`, members omitted, valid mode). **P4 R2/R3:** added `apps/agents/src/mastra/telemetry/otel.ts` (`@opentelemetry/sdk-node` + `exporter-trace-otlp-http` + `instrumentation-http`/`-undici`), self-starting and imported FIRST in `index.ts`, so the container installs W3C propagation (continues AgentBase's inbound `traceparent` across the crew's in-process hops + re-injects on egress) and exports spans when `OTEL_EXPORTER_OTLP_ENDPOINT` is set (AgentBase injects it — R5). Telemetry init is best-effort and never crashes serving. **Why:** make the crew importable into AgentBase with an operator full-crew/orchestrator-only choice, and keep complete trace visibility despite in-process routing. **Verified:** typecheck + lint + 55 agents tests + `mastra build` all green. **Carry-forward:** live e2e trace-stitch through the _bundled_ container isn't verified here (no running stack); ESM instrumentation ordering may want a `node --import` preload — see HANDOFF §2. AgentBase-side P3 + P4 R1/R4/R5 landed in `~/Projects/agentbase`. · `scripts/emit-import-manifest.mjs`, `agentbase.import.json`, `apps/agents/src/mastra/{orchestration-manifest.spec.ts,telemetry/otel.ts,index.ts}`, `apps/agents/package.json`, `docs/{HANDOFF.md,PROGRESS.md,TECH_STACK.md,plans/orchestrator-crew-plan.md}`

- **2026-08-11 · Claude Code · orchestrator-crew Phase 1 — shipped the in-process orchestrator crew into the boilerplate ·** Added `apps/agents/src/mastra/crew.ts` as the single source of truth for the roster + orchestrator, `lib/crew.ts` (`defineCrew()` — N=1 transparent pass-through, activates at 2+; `crewAgents()` — deduped registration; guards for the reserved `crew-orchestrator` id, duplicate member ids, and nested crews), and `agents/orchestrator.ts` (`createOrchestrator()` — a Mastra Agent Network via the `agents:` field, i.e. in-process agents-as-tools with an LLM-routed tight prompt; no memory by design, same transformation-vs-conversation rule as `summary-agent`). Rewired `index.ts` to register `crewAgents(crew)` instead of hand-listing agents. Members are untouched → each keeps its own `/api/.well-known/:id/agent-card.json` and stays standalone; the orchestrator is purely additive. **Why:** Phase 1 of `docs/plans/orchestrator-crew-plan.md` — a default single-point-of-contact for every Precast Mastra app, without swallowing the subagents. **Verified:** `tsc --noEmit`, `eslint src`, 51 agents-package tests (8 new `lib/crew.spec.ts`), and `mastra build` all green. Live A2A-card fetch deferred: this checkout's `.env` has only placeholder DB creds + an invalid `file:` `MASTRA_DB_URL`, so the server can't boot here. **Next:** Phase 2 — extend `scripts/emit-import-manifest.mjs` to emit the `orchestration` block from `crew.ts`. · `apps/agents/src/mastra/{crew.ts,index.ts}`, `apps/agents/src/mastra/agents/orchestrator.ts`, `apps/agents/src/mastra/lib/{crew.ts,crew.spec.ts}`, `docs/{HANDOFF.md,PROGRESS.md,plans/orchestrator-crew-plan.md}`

---

## 9. Cross-Tool Handoff Notes

| Date       | Agent       | Context                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-08-11 | Claude Code | Orchestrator-crew **Phase 1 done** — in-process orchestrator (`crew-orchestrator`, Mastra Agent Network) scaffolded into the boilerplate via `mastra/crew.ts` + `lib/crew.ts` (`defineCrew`/`crewAgents`) + `agents/orchestrator.ts`; activates at 2+ members, N=1 pass-through; members keep their own cards. Green: typecheck, lint, 51 agents tests, `mastra build`. **Next: Phase 2** — emit the `orchestration` block from `crew.ts` in `scripts/emit-import-manifest.mjs` (plan §8.2). Then mirror to precast-plugin / precast-ground-zero, and AgentBase-side Phase 3. |

---

## 10. Changelog

- (record notable milestones here)
