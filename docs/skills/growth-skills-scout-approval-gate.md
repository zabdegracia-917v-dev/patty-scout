---
name: growth-skills-scout-approval-gate
description: "Who may decide on Scout events and playbook changes. Use when asked who can approve, reject, revise or restore playbook rules, or who decides which events to attend. Growth lead alone approves playbook changes; any team member decides events."
---

# Skill: Approval gate

**Kind:** Shared · **Spec rows:** G1 (Growth team decides which events to attend and who goes) and Fix gate (Growth lead approves playbook changes) · **Written for:** developers and the Growth lead.

## What it does
Two gates, with different owners:

| Gate | Who | What they decide |
| --- | --- | --- |
| **G1** | Any signed-in team member | Attend or skip each event, and who goes |
| **Fix gate** | The growth lead only | Approve, reject, revise or restore playbook changes |

## Where it is in the code
- **Growth lead list:** `SCOUT_GROWTH_LEAD_EMAILS` (comma-separated sign-in emails). Read by `apps/web/app/lib/growth-lead.ts`.
- **Enforced on:** `apps/web/app/api/playbook/proposals/[id]/route.ts` (approve, reject, revise) and `apps/web/app/api/playbook/restore/route.ts`. A member who is not on the list gets `403`.
- **Fails closed:** when the list is empty, nobody may approve, and the reply says `No growth lead is set`.
- **G1:** `apps/web/app/api/events/[id]/route.ts` and `decideEvent` in `packages/shared/src/scout.ts`. Any signed-in member may decide.
- **Tests:** `apps/web/test/growth-lead.spec.ts`, `apps/web/test/playbook-routes.spec.ts`.

## Rules this skill follows
- Scout never approves anything and never changes the playbook itself. It only proposes.
- Only the growth lead can change the rules that future runs follow.
- Scout never picks who attends.

## Setup
Set `SCOUT_GROWTH_LEAD_EMAILS` in `.env` and in the environment where the web app runs. Restart the web app after changing it, because it is read at start-up.

## Known limits
- The check is by sign-in email. Anyone who can sign in as the lead's address can approve.
- The lead is not yet named by Growth. Until they are, the list in `.env` is a placeholder.
