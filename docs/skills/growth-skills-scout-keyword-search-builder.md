---
name: growth-skills-scout-keyword-search-builder
description: "Builds broad keyword searches for upcoming events from the input sheet and past ratings, then runs them. Use when starting a discovery run or choosing what to search for."
---

# Skill: Keyword search builder

**Kind:** Workflow · **Spec row:** A1 (builds keyword searches from profiles and past scores) and A2 (finds upcoming events) · **Written for:** developers tuning searches.

## What it does
Turns the input sheet's event types, industries, client profiles and regions, plus past ratings and the playbook, into 4 to 8 broad searches, then runs each one against Google Events.

## Where it is in the code
- **Instructions:** `apps/agents/src/mastra/agents/scout.ts`, discovery step 2 (build searches) and step 3 (run them).
- **Saving searches:** `save_keyword_searches` → `saveSearches` (`packages/shared/src/scout.ts`). A run keeps at most a set number of searches (`keyword-discovery.ts`).
- **Searching:** `find_upcoming_events` → `event-search.ts` (SerpApi Google Events; SearchApi as backup when its key is set). Each call has a 30-second timeout and one retry (`fetchWithRetry`).
- **Keyword fallback:** `packages/shared/src/keyword-discovery.ts`, used when Scout's AI does not answer. It runs the same kind of searches from the input sheet.

## Rules this skill follows
- Keep each search broad and name a place, for example "conferences in Manila". Google Events returns little for narrow queries.
- Narrowing happens when results are picked (step 4), not in the search.
- LinkedIn is reached only through Google's index. Never scrape it.

## Known limits
- Each search uses a paid search credit. The run caps how many it makes.
- The Eventbrite connector in the spec is not separate. Google Events covers it. Confirm that is acceptable.
- Some searches time out on the hosted agent; see `HANDOFF.md` §2.
