# PRD — Scout (leads and events discovery)

Source: Backline flowchart 1 of 6, "Scout: Leads and events discovery".

## Problem

The growth team finds events to attend by hand: searching, copying details into a sheet,
and arguing about which are worth the money. Good events are missed and duplicates pile up.

## Users

- **Growth team** — fills in the input sheet, rates each event's relevance, decides which
  events to attend and who goes.
- **Growth lead** — reviews Scout's runs and approves changes to its playbook (later step).

## The flow (flowchart 1)

1. **H1** Growth team fills in the input sheet: event types, industries, client profiles.
2. **A1** Scout builds keyword searches from the profiles and past relevance scores.
3. **A2** Scout finds upcoming events: Google Search, Eventbrite, LinkedIn only through
   Google's index (never scraped).
4. **A3** Scout adds new events to the events tracker with details and a score. Append only;
   duplicates are skipped.
5. **A4** Scout reports the run: events added, duplicates skipped, failures, run date.
6. **A** Scout justifies the event spend (a short case for or against each event).
7. **H2** Growth team rates each event's relevance.
8. **G1** Growth team decides which events to attend and who goes. Picked events hand off
   to outreach (flowchart 2: leads met at the events). None fit: refine the profiles.
9. **Learning loop** — Scout reviews ratings and picks; the growth lead approves the fix;
   Scout updates its playbook (logged, reversible); the next run starts from it.

## First slice (PoC, 2026-11-20)

Steps 1–8 on sample search results, in the web app. Not yet: real search, Google Sheets,
the hand-off to outreach, the learning loop.

## Look and feel

Inbox-like and dense, APC theme Nova (same as the team's other agents).
