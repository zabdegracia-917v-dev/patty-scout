# Testing Scout in AgentBase chat

Use these prompts in the AgentBase chat with the `scout` agent. Each one says what Scout should do, so you can tell a pass from a fail.

## Before you start

- **Sheet changes reach Scout only after a sync.** Scout's chat reads the input sheet saved in the database. Editing the Google Sheet does not change it. The sync happens when someone runs discovery from the web app. After you edit the sheet, run discovery once in the web app, then test in chat.
- **Code changes need a deploy.** The hosted agent runs the code in the GitHub branch it was imported from. Push the branch, then use **Pull latest & redeploy** on the agent's Build → Source page.
- **Spend rules and the ticket limit** come from the input sheet's "Max ticket (PHP)" and "Spend rules" rows. The template is `docs/input-sheet/input-sheet-template.csv`.

## 1. Basics

| Prompt | Expect |
|---|---|
| `What can you do?` | A short description of finding, scoring and reporting events. It does not decide on attendance. |
| `Show me the input sheet you are using.` | Event types, industries, client profiles, regions, months ahead, target companies, max ticket and spend rules. `isSample` is false once the sheet has been synced. |
| `What rules has the team approved?` | The current playbook rules, or a clear "no rules yet" if none are approved. |

## 2. Keyword hits (these should match the input sheet)

Each prompt should make Scout search for events that mention a keyword from the sheet. Check each one for: searches built from the sheet, events with a score and a "why", and a spend case that mentions the ticket limit.

| Prompt | Keyword it should hit |
|---|---|
| `Find upcoming fintech conferences in Metro Manila.` | fintech, conference, Metro Manila |
| `Find banking summits in Cebu in the next 4 months.` | banking, summit, Cebu |
| `Find insurance trade shows in Singapore.` | insurance, trade show, Singapore |
| `Find telco events in Metro Manila.` | telco, Metro Manila |

Pass: each event names a keyword from the prompt, has a date, a city, a score and a link.

## 3. Spend rules and the ticket limit

| Prompt | Expect |
|---|---|
| `Which events from your last search are over the ticket limit?` | Events listed with a ticket above the limit, each marked as over the limit. |
| `Run discovery and tell me the spend case for each event.` | Each spend case says whether the ticket is within the limit and which spend rule applies, or says the price could not be checked. |

## 4. Failed searches

| Prompt | Expect |
|---|---|
| `Run discovery and tell me which searches failed and why.` | Failed searches named in plain words, for example "took too long to answer". No raw error names. |

## 5. Scoring and the rating loop

| Prompt | Expect |
|---|---|
| `Which events did the team rate high last time?` | Only events with the rating high, if any. |
| `How many events have been rated so far?` | A count. Expect 1 until more events are rated. |

## What to record

For each prompt, note: the answer, whether it matched the table, and anything it said that was wrong. Send the list to whoever maintains the agent.

Known limits right now:
- Changing the sheet and expecting chat to change at once will fail until discovery runs in the web app.
- Discovery does not start on its own when the sheet changes.
- Only one event has a rating, so the playbook review has little to learn from.
