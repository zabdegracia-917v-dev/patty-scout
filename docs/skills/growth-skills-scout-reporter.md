---
name: growth-skills-scout-reporter
description: "Reports each discovery run: what was added, skipped and failed, with the run date, sent to Slack and email. Use when a run finishes or when asked for a run report."
---

# Skill: Reporter

**Kind:** Shared · **Spec row:** A4 (reports the run: added, skipped, failed; logs the run date) · **Written for:** developers changing run reports.

## What it does
After each run, sends a report of what was added, what was skipped, and what failed, with the run date, to Slack and/or email.

## Where it is in the code
- **Who gets it:** `SCOUT_REPORT_WEBHOOK_URL` (Slack) and `SCOUT_REPORT_EMAIL_TO` (email, comma-separated). Both optional.
- **Building the report:** `apps/web/app/lib/run-email.ts` (`buildRunEmail`): dates in Manila time, each new event with its date, city, score, why and spend case, and failed searches in plain words.
- **Sending:** `apps/web/app/lib/run-report.ts` (`sendRunReport`) and `apps/web/app/lib/gmail.ts`. It never throws, so a failed report does not fail the run.
- **Called from:** `executeDiscovery` in `apps/web/app/lib/discovery.ts`, after every finished run, including the keyword fallback.

## Rules this skill follows
- A report failure is recorded, not hidden, and does not change the run's result.
- Failures are described in plain words (for example, "the search took too long to answer").

## Known limits
- Emails are sent from the Google account that owns the Gmail refresh token (the mcps repo's account), not from the recipient's account.
- Subject and body are not reviewed by the Growth team; the wording is from the code.
