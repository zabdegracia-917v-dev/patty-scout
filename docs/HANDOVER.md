# Scout (patty-scout): developer handover

**Written for:** a developer taking over Scout, the events-discovery agent for the Growth team, who has not seen the earlier sessions.

Read [HANDOFF.md](HANDOFF.md) for the current state and the next task list. This document explains how the pieces fit together, how to run them, and what is still missing. The Apps Script setup has its own guide: [HOWTO-SHEET-TRIGGER.md](HOWTO-SHEET-TRIGGER.md).

---

## 1. What Scout does, in one paragraph

The Growth team fills in the **input sheet** (a Google Sheet: event types, industries, regions, months ahead, target companies, max ticket, spend rules). Scout reads it and runs **discovery**: it searches for events (SerpApi Google Events), has its AI review them against the sheet, and adds the good ones to the **events tracker** in Postgres. A **run report** (email and/or Slack) lists what was added. The team rates events and marks who attends. Attended events are available to Envoy through `GET /api/handoffs` (Envoy itself is not built).

Discovery starts in two ways:
- **Button:** "Run discovery" on the web app (`POST /api/runs`).
- **Sheet edit:** the Apps Script on the input sheet calls `POST /api/runs/from-sheet` after a 2-minute quiet period, plus a 30-minute backup check. See [HOWTO-SHEET-TRIGGER.md](HOWTO-SHEET-TRIGGER.md).

---

## 2. Repo layout (what lives where)

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js web app: the tracker, the input-sheet form, the playbook page, the API routes |
| `apps/web/app/lib/discovery.ts` | The run logic, shared by the button and the sheet trigger (`executeDiscovery`) |
| `apps/web/app/lib/input-sheet-sync.ts` | Reads the Google Sheet and saves it (hash-gated for the trigger) |
| `apps/web/app/lib/sheet-trigger.ts` | Checks the trigger's bearer secret |
| `apps/web/app/lib/run-report.ts`, `run-email.ts`, `gmail.ts` | Run report to Slack and/or Gmail |
| `apps/web/app/lib/handoffs.ts` | Envoy hand-off list (`GET /api/handoffs`) |
| `apps/agents` | Mastra agent `scout` (hosted on AgentBase as `scout`). Hosts agents and their tools only |
| `packages/shared` | Shared code: scout types, Postgres functions, sheet parser, event search, keyword discovery |
| `docs/apps-script/scout-sheet-trigger.gs` | The Apps Script pasted into the input sheet |
| `docs/input-sheet/input-sheet-template.csv` | Dummy-data template for the input sheet |
| `docs/AGENTBASE_TEST_PROMPTS.md` | Chat prompts to test Scout in AgentBase, with expected results |
| `.env` | Local secrets and settings. Never commit it. `.env.example` lists every variable with placeholders |

Repo rules (from `CLAUDE.md`): one root `.env`; Postgres is hosted (Neon) and never run on this computer; web talks to the agent only over A2A through `callAgent()`; every change updates `docs/PROGRESS.md` and `docs/HANDOFF.md`.

---

## 3. Running it on this computer

```sh
pnpm install           # once
pnpm poc               # builds and starts both apps; prints the URLs
pnpm poc web           # rebuild and restart only the web app after a change
pnpm stop              # stop both
pnpm logs              # what the apps wrote
pnpm verify:poc        # typecheck the whole workspace
pnpm test              # unit tests (web and shared)
```

- **Environment is read only when an app starts.** After changing `.env`, run `pnpm stop; pnpm poc`. This was the cause of a missed report email once.
- Ports are printed by `pnpm poc`. Do not assume a port number.
- Sign-in uses Better Auth on the hosted database. The only user row is the owner (see the trigger variables below).

### The public tunnel (ngrok)

Apps Script cannot reach `localhost`, so Scout is exposed with ngrok while you test the trigger:

```sh
ngrok http 47320        # use the web app port that pnpm poc printed
```

- Free ngrok addresses change each time ngrok restarts. Update `SCOUT_TRIGGER_URL` in Script Properties after a restart.
- The tunnel exposes the whole local web app, not just the trigger. Stop it when you are not testing: `pkill ngrok`.
- Apps Script needs the header `ngrok-skip-browser-warning: true`. The script already sends it.

---

## 4. Environment variables (names only; values live in `.env`)

Copy `.env.example` to `.env` and fill in what you use. Everything below is optional unless noted.

| Variable | Used for | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Required. Hosted Postgres (Neon) | Must be `postgres://` or `postgresql://`. Never run Postgres locally |
| `AGENTBASE_*`, `AGENTBASE_LLM_MODEL` | Connection to AgentBase and the model | Set from the Precast tab in AgentBase |
| `SERPAPI_API_KEY` | Event search (active source) | Backup: `SEARCHAPI_API_KEY` (leave empty to turn off) |
| `SCOUT_INPUT_SHEET_URL` | The input sheet's link | The sheet must be "Anyone with the link: Viewer" |
| `SCOUT_REPORT_WEBHOOK_URL` | Slack run report (incoming webhook) | Optional |
| `SCOUT_REPORT_EMAIL_TO` | Run report recipients, comma-separated | Optional. Currently zabdegracia@917ventures.com |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | Sending the run email | Copied from the mcps repo's Gmail setup. Emails are sent from that token's Google account |
| `SCOUT_SHEET_TRIGGER_SECRET` | Bearer secret for `POST /api/runs/from-sheet` | Generate with `openssl rand -hex 32`. If unset, the endpoint answers 503 |
| `SCOUT_TRIGGER_USER_ID`, `SCOUT_TRIGGER_EMAIL` | The account sheet-triggered runs are recorded under | Must be a real user in the auth table (the owner) |

---

## 5. The input sheet

- Layout: two columns, **Setting** and **Value**. Each row is one input. Start from `docs/input-sheet/input-sheet-template.csv` (dummy data).
- Rows: Event types, Industries, Client profiles, Regions, Months ahead, Companies we want to meet, Max ticket (PHP), Spend rules.
- Sharing: "Anyone with the link: Viewer". Scout reads the sheet's CSV export; it cannot write to the sheet.
- The sheet's owner account must be the one that pastes the Apps Script.
- Only one sheet is the input sheet. `SCOUT_INPUT_SHEET_URL` points at the sheet that has the layout above. Confirm the Growth team has not moved to a different copy.
- Invalid rows (missing setting, bad ticket value) stop the run with a plain message, and no run starts.

---

## 6. Run reports

- A run report goes to Slack (`SCOUT_REPORT_WEBHOOK_URL`) and/or email (`SCOUT_REPORT_EMAIL_TO`, sent with Gmail).
- The email has a plain-text part and an HTML part. Dates are in Manila time. It lists each new event with its date, city, score, reason, and spend case, plus failed searches in plain words.
- Subject: "Scout: N new events added, M searches failed · date".
- A failed report never fails the run. The run's status is still saved.

---

## 7. Known limits and what is not built

These are the open items as of the last handover. They are also in [HANDOFF.md](HANDOFF.md) §2.

1. **AI is blocked by AgentBase credit.** While AgentBase answers 402, discovery falls back to keyword matching, and each event is labelled "not reviewed by Scout". Top up the credit to restore the AI review.
2. **No role check on approvals.** Any signed-in user can approve playbook changes and decide events. The spec says Growth lead only. The owner will handle this later as an AgentBase skill.
3. **Only one event is rated.** The spec asks for 5 to 10 rated events. This needs data from the Growth team, or a past-events tab.
4. **Envoy is not built.** `GET /api/handoffs` exists. The contract has not been agreed with Envoy's owner.
5. **The web app is not hosted.** It runs on this computer only.
6. **Tracker write-back to Google Sheets is not built.** It needs the Sheets write scope on the Google OAuth grant.
7. **Search timeouts.** Some searches time out. Each search is retried once (`fetchWithRetry`), but a run can still show failed searches.
8. **Neon TLS warning.** `sslmode=require` triggers a warning from the Postgres driver. Consider `verify-full`.

---

## 8. Things that are easy to get wrong

- **Two different emails.** `SCOUT_REPORT_EMAIL_TO` (who receives reports) is separate from the Apps Script owner (whose account runs the trigger) and from the Gmail sender (the account that owns the refresh token). Changing one does not change the others.
- **Sheet ownership.** Transferring the sheet to a team organisation account was blocked by that organisation's settings. It stays with `ab.degracia2190@gmail.com`, and the Apps Script goes with it. Check with the organisation's admin before trying again.
- **Triggers run as the installer.** If the sheet's owner changes, the new owner must re-install the triggers.
- **Secrets.** Never paste `.env` values, the trigger secret, or the Gmail refresh token into chat, a commit, or a doc. Rotate by generating a new value and updating both `.env` and Script Properties.
- **Changing the Apps Script code** does not need a re-install. Changing trigger names or timings does.
- **AgentBase hosts the agent from the git branch.** Code changes to `apps/agents` need a push and a redeploy in AgentBase Studio. The web app runs from your local build.
- **Endpoint status codes.** `200` with `started: true` means a run started. `200` with `unchanged` means nothing ran, which is correct. `401` means the secret is wrong. `503` means the trigger is not configured. `422` means the sheet could not be read.

---

## 9. Where to look when something breaks

| Symptom | Look at |
| --- | --- |
| Run did not start | `pnpm logs` for `patty-scout-web` lines; check the status code in the caller |
| Run started but added nothing | The run's summary in the app; the keyword fallback message; search failures in the report |
| No report email | `pnpm logs`; check `GMAIL_*` and `SCOUT_REPORT_EMAIL_TO`; restart after `.env` changes |
| Apps Script not calling | Apps Script **Executions** (clock icon); Triggers list; Script Properties |
| Sheet read fails | The sheet's sharing setting; the layout (see section 5) |
| Scout's AI answers with errors | AgentBase Telemetry → Logs; AgentBase credit balance |

Current status, test counts, and the next task list are in [HANDOFF.md](HANDOFF.md). Session history is in [PROGRESS.md](PROGRESS.md).
