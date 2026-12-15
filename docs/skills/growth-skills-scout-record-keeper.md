---
name: growth-skills-scout-record-keeper
description: "Writes Scout output to the events tracker and the run record, append only. Use when saving searches, adding events, saving reviews of keyword matches, or recording a run."
---

# Skill: Record keeper

**Kind:** Shared · **Spec rows:** A1 (saves searches), A3 (adds events), Handoff (picked events) · **Written for:** developers changing the tracker.

## What it does
Writes Scout's output to the events tracker and the run record. It only appends. It never edits or removes an event the team has already seen.

## Where it is in the code
- **Searches:** `save_keyword_searches` → `saveSearches` in `packages/shared/src/scout.ts`.
- **Events:** `add_events_to_tracker` → `appendEvent`. Duplicates are skipped and counted (`duplicatesSkipped`), using `alreadyTracked`.
- **Reviews of keyword matches:** `save_event_reviews` → `saveScoutReview`. It updates only Scout's own review fields.
- **Run record:** `startRun` / `finishRun` in `scout.ts`. A run is created before Scout starts, so the report's dates and counts come from the database.
- **Storage:** Postgres (`patty_scout_app`: `event`, `run`, `input_sheet`). The Google Sheets tracker is not built.

## Rules this skill follows
- Append only. Duplicates are skipped, not overwritten.
- Scout never picks who attends and never marks an event attended (`decideEvent` is the team's gate).
- Writes need an open run. Outside a run every write is refused with "This run is over."

## Known limits
- The events tracker is in Postgres, not Google Sheets. The spec's tracker sheet and its write-back are not built, and Growth has not supplied columns or sharing access.
- Handoff to Envoy reads the attended events through `GET /api/handoffs`. Envoy is not built.
