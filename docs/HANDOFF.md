# HANDOFF.md — Continuity Plan

> **Purpose.** Single, always-current entry point for any agent about to pick up work. Read this file first; everything you need to take over the last-executed task or continue the next one is captured here.
>
> **Authority.** This doc lives at the top of `docs/`. It is the **only** doc a takeover agent is required to read before doing anything else. Once you've read this, the **Resume prompt** below tells you exactly which other docs to consult.
>
> **Updates.** Every meaningful task closure MUST overwrite §1 + §2 + §4 of this file in the same change set that closes the task. See the enforcement clause in [`CLAUDE.md` §3.5](../CLAUDE.md#35-handoffmd-enforcement--mandatory).
>
> **What this is NOT.** Long-form session history (→ [`PROGRESS.md Session Log`](PROGRESS.md)); architectural rationale (→ [`SPEC.md`](SPEC.md)); the plan being executed (→ `docs/plans/...`). This file is _only_ the single-page continuity checkpoint.

---

## 1. Current state (overwrite on each handoff)

**Scout PoC (Backline flowchart 1: leads and events discovery).** The growth team fills in the input sheet (`/input-sheet`); **Run discovery** (`POST /api/runs`) creates a run and asks `scout` over A2A to build keyword searches, search, and append new events to the events tracker with a score, why, and a case for the spend. The home page is the tracker: rate relevance, tick who goes, Attend or Skip, with the last run's report and CSV export.

- **Real event search is built** as an optional module (`apps/agents/src/mastra/lib/event-search.ts`): Google Events through SerpApi (`SERPAPI_API_KEY`) or SearchApi (`SEARCHAPI_API_KEY`), labelled sample events otherwise. A SearchApi key is in `.env` and live search was verified on 2026-11-24 (21 and 11 real events for two Manila searches). Many results are off-target; Scout filters them.
- **AgentBase credit is below zero** (HTTP 402). While it is, **Run discovery falls back to keyword matching** (`packages/shared/src/keyword-discovery.ts`, called from `apps/web/app/api/runs/route.ts`): real Google Events results, every event labelled "Keyword match, not reviewed by Scout". Review the last run and chat still need the AI.
- Shares Envoy's Postgres in its own `patty_scout_*` schemas (Hannibal also 402).
- Unit 589 ✓, lint ✓, E2E 22/22 ✓. Run `pnpm poc web` before `pnpm test:e2e` (it reuses the running web server).
- **Learning loop built:** `/playbook` (`apps/web/app/Playbook.tsx`, routes under `apps/web/app/api/playbook/`). Scout reviews a run and proposes rule changes; a team member approves (new version), rejects, or asks for a revision; any version can be restored. Runs follow the current playbook (`get_playbook`). Scout writing a real review is unverified until AgentBase credit is back.
- **Who's there** on each event (on demand): Scout lists the speakers, sponsors and exhibitors the event publishes, target accounts first (input sheet "Companies we want to meet"); while Scout's AI is blocked, a fallback shows the pages found and the target companies they name. `apps/web/app/WhosThere.tsx`, `packages/shared/src/whos-there.ts`, `apps/agents/src/mastra/lib/read-page.ts`.
- **Going live on Render (in progress):** `render.yaml` hosts the website publicly and the agent privately; AI stays on the AgentBase gateway (company-billed), database on the AgentBase-provisioned Postgres, sign-up limited to 917ventures.com. Waiting on the owner's GitHub sign-in and Render account (`docs/DEPLOY_RENDER.md`, ADR-003 + amendment). Claude direct remains optional (`ANTHROPIC_API_KEY`).
- **Search:** SerpApi is the active source since 2026-11-25 (`SERPAPI_API_KEY`, 250 free searches a month); SearchApi is the automatic backup: any SerpApi call that fails is retried on SearchApi (`withBackup`). This Mac has had brief DNS drops reaching the database; runs then fail with a plain message.
- **Look:** APC theme **Kowloon** (AgentBase Studio), Rethink Sans + Bricolage Grotesque loaded with next/font (`apps/web/app/theme/fonts.ts`). See `docs/DESIGN_SYSTEM.md`.
- Unit 598 ✓, E2E 26/26 ✓.
- **AgentBase import:** the repo is imported in Studio (`patty-scout-05ef7d9a`); Scout is now the crew's only agent so the next redeploy registers it flat as `scout`. Then subscribe the Application to the listing and set `PRECAST_LOCAL_AGENTS=0` (website through the AgentBase proxy). `precast.lock.json` still names the origin project (never hand-edited).

## 2. Next task (overwrite on each handoff)

1. Owner runs `gh auth login`; push to a private repo; owner creates the Render Blueprint and enters the `sync: false` values; check the live site (keyword fallbacks until AgentBase credit is back).
2. When AgentBase credit is back: check every AI step live (discovery, who's there, playbook review), then `pnpm db:provision` for Scout's own database.
3. Close the page reader's DNS re-resolution gap before inviting the team.
4. Then: the hand-off of attended events to outreach (needs agreement with whoever owns Envoy).

## 3. Resume prompt (paste into the next agent)

> Copy the block below verbatim into whichever agent picks up next. The prompt is self-contained — it tells the agent which docs to read, the authority order between them, and what verification to run before reporting "done".

```
You are taking over work. Read these in order before touching code:

1) docs/HANDOFF.md (this file) — current state + next task + return contract.
2) docs/PROGRESS.md — long-form context for the most recently closed task.
3) The plan file the current task references (linked in §2 above, if applicable). If §2 says "No scheduled next task", instead read PROGRESS.md Task Tracker and pick the highest-priority unchecked task there.

Authority order on disagreement:
- Tech-stack facts (versions, libs, container images, ports) → docs/TECH_STACK.md wins.
- Boilerplate structure (file layout, naming, conventions) → docs/SPEC.md wins.
- Working rules → CLAUDE.md wins.

Execution rules:
- Make atomic changes per task (code + tests + doc updates in one change set).
- Update docs/PROGRESS.md (Last Updated, Session Log, handoff note) on every meaningful change.
- Update docs/HANDOFF.md §1 + §2 + §4 in the SAME change set that closes a task.
- Run all tests listed for the task. If a pre-existing unrelated failure carries forward, document it under "Known carry-forwards" in HANDOFF.md §1.
- Stop after one logical task and report (a) what changed, (b) what tests ran + outcomes, (c) what's next.

Return format:
- Completed: <one-line summary>
- Files changed: <list>
- Tests run + outcomes: <list with green/red>
- Risks / blockers: <list>
- Next: <pointer to HANDOFF.md §2 or the new state thereof>
```

## 4. File map for takeover (always-current)

```
CLAUDE.md                   ← project brief + enforcement rules (auto-read by Claude Code)
README.md                   ← user-facing overview + quick start
package.json                ← root scripts + dependencies
pnpm-workspace.yaml         ← workspace configuration
turbo.json                  ← Turborepo task orchestration
tsconfig.base.json          ← shared TypeScript config
eslint.config.js            ← linting rules
.prettierrc                 ← formatting rules
.editorconfig               ← editor settings
.nvmrc                      ← Node version pin
.env.example                ← env var template (remote/managed infra URLs)
.githooks/pre-commit        ← doc-contract enforcement + lint-staged (native core.hooksPath)
.claude/settings.json       ← Claude Code hooks (PostToolUse, Stop, SessionStart)
docs/HANDOFF.md             ← this file (single-page continuity checkpoint)
docs/PROGRESS.md            ← live session log + task tracker (always update)
docs/SPEC.md                ← canonical boilerplate specification
docs/TECH_STACK.md          ← versions, libs, images, ports (authoritative)
docs/ADRS.md                ← architectural decision records (empty template)
docs/STYLE_GUIDE.md         ← code style + naming conventions
docs/SCRIPTS.md             ← every pnpm script with descriptions
docs/TEST_CASES.md          ← test catalog with traceability
docs/INTEGRATION_AGENTBASE.md ← AgentBase integration guide (reference)
docs/AGENT_SPINUP_PROMPTS.md ← prompts for building agents on Precast (template)
docs/plans/                 ← LIVE plans directory (create as needed)
docs/archive/               ← FROZEN, do-not-parse
apps/agents/src/mastra/index.ts   ← Mastra instance (registers crewAgents(crew), storage, logger, server:45000)
apps/agents/src/mastra/crew.ts    ← THE CREW — single source of truth for the roster + orchestrator (declare agents here)
apps/agents/src/mastra/agents/    ← example-agent.ts + summary-agent.ts (neutral placeholder members) + orchestrator.ts (createOrchestrator — in-process Agent Network front door)
apps/agents/src/mastra/lib/crew.ts ← defineCrew()/crewAgents() — N=1 pass-through, activate at 2+, guards; drives registration (and Phase-2 manifest)
apps/agents/src/mastra/lib/agentbase-model.ts ← resolveAgentModel() — org-admin-configured LLM per imported agent, else the agent's own fallback string
apps/agents/src/mastra/lib/storage.ts ← getMastraStore() — the single shared PostgresStore (one connection pool)
apps/agents/src/mastra/lib/memory.ts  ← createAgentMemory() — Memory config + why semanticRecall is off
apps/agents/src/mastra/tools/     ← example-tool.ts (+ .spec.ts) — neutral placeholder
apps/agents/Dockerfile            ← multi-stage build of the Mastra .mastra/output bundle
apps/web/app/                ← layout.tsx, providers.tsx, page.tsx, AgentChat.tsx, globals.css
apps/web/app/lib/a2a-client.ts ← server-only callAgent() (A2A; sends contextId + metadata.resourceId)
apps/web/app/lib/agent-context.ts ← resolveAgentContext() — server-derived resourceId/threadId (multi-tenancy boundary)
apps/web/app/lib/agentbase-auth.ts ← mints/caches the AgentBase Application's OAuth2 client_credentials JWT
apps/web/app/api/            ← route handlers: health/route.ts, a2a/[agentId]/route.ts
apps/web/test/               ← Vitest specs (env schema + fitness guards: a2a-only, docker-build, agent-context)
apps/web/e2e/                ← Playwright UI specs (home.spec.ts)
apps/web/Dockerfile          ← multi-stage build of the Next standalone server
apps/web/app/EventsTracker.tsx ← / : events tracker (rate, who goes, attend/skip, run report, CSV)
apps/web/app/InputSheet.tsx  ← /input-sheet: what Scout looks for
apps/web/app/api/{events,input-sheet,runs,team}/ ← Scout routes (all 401 when signed out)
apps/agents/src/mastra/agents/scout.ts ← Scout (discovery run)
apps/agents/src/mastra/tools/scout-tools.ts ← Scout's tools
apps/agents/src/mastra/lib/event-search.ts ← Scout's event search with the agents app's keys
apps/web/app/Playbook.tsx    ← /playbook: Scout's review, approve / reject / revise, history + restore
packages/shared/src/scout.ts ← input sheet, runs, events tracker, playbook (SQL + pure rules)
packages/shared/src/event-search.ts + event-samples.ts ← event search module (SerpApi / SearchApi / samples), shared by both apps
packages/shared/src/keyword-discovery.ts ← discovery without AI (fallback when Scout does not answer)
packages/shared/src/whos-there.ts ← who's there: target matching, safe URLs, page text, lookup storage
apps/web/app/WhosThere.tsx ← the Who's there section on an event
apps/agents/src/mastra/lib/read-page.ts ← guarded public page reader for Scout
apps/agents/src/mastra/lib/scout-model.ts ← Claude direct (ANTHROPIC_API_KEY) or the AgentBase gateway
render.yaml + docs/DEPLOY_RENDER.md ← hosting on Render, AI on AgentBase
packages/shared/src/         ← env parser (zod, ESM) + Postgres-only DATABASE_URL validation + shared types
templates/                   ← feed-forward planning docs (PRD, DATA_MODEL, AGENT_SPEC, DESIGN_SYSTEM)
scripts/bootstrap.mjs        ← new-project bootstrap (rename + set-ports + deps + reset docs + blank git)
scripts/poc.mjs              ← `pnpm poc`: build both apps, run them on 127.0.0.1, wait for health + sign-in; `pnpm stop`, `pnpm logs`
scripts/set-ports.mjs        ← retarget the agents/web port pair across env/configs/scripts/Dockerfiles/docs
scripts/rename-project.mjs   ← one-shot placeholder rename (walks all source)
scripts/update-deps.mjs      ← update deps to latest compatible + verify
scripts/progress-stamp.mjs   ← PROGRESS.md auto-journal
scripts/emit-import-manifest.mjs ← derive agentbase.import.json requiredEnv from the env schema
```

## 5. Lifecycle — when this file gets updated

- **On every meaningful task closure** — §1 (Current state), §2 (Next task), and §4 (File map for takeover, if files moved) are overwritten by the closing agent in the same change set as the code/doc changes.
- **§3 (Resume prompt) is stable** — only updated when the takeover contract itself changes (very rare).
- **§5 (Lifecycle) is meta** — only updated when this enforcement contract itself changes.

If you are picking up mid-session because the previous agent is unavailable, your first action is to read this file's §1 and §3, then paste §3's resume prompt into your next prompt to whichever agent continues the work. The seam is intentionally one file deep.
