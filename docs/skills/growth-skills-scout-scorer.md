---
name: growth-skills-scout-scorer
description: "Gives each event a fit score from 0 to 100 against the input sheet and a short reason tied to the client profiles. Use when scoring events for the tracker or reviewing a score."
---

# Skill: Scorer

**Kind:** Shared · **Spec row:** A3 (scores each event) · **Written for:** developers and the Growth lead reviewing scores.

## What it does
Gives each picked event a fit score from 0 to 100 against the input sheet (event types, industries, client profiles, regions), and a short "why" tied to the client profiles.

## Where it is in the code
- **Instructions:** `apps/agents/src/mastra/agents/scout.ts`, discovery step 4 (`score`, `why`).
- **Saving a score:** `add_events_to_tracker` (new events) and `save_event_reviews` (keyword-matched events already on the tracker). Both take `score` as a number from 0 to 100; the tool rejects anything outside that range.
- **Keyword matches:** the keyword-only fallback caps confidence (`keyword-discovery.ts`: a keyword match is never scored as confidently as a reviewed one).

## Inputs and outputs
- In: the input sheet (`get_input_sheet`), past relevance (`get_past_relevance`), the approved playbook (`get_playbook`).
- Out: one score and one "why" per event, saved on the tracker.

## Rules this skill follows
- Scores are judgment. Score honestly: a poor fit gets a low score and stays on the tracker.
- Never score an event whose details did not come from a search result.
- Follow every approved playbook rule.

## Known limits
- Past ratings are one event so far. The scores have nothing to calibrate against until the Growth team supplies 5 to 10 (spec checklist).
- Scores are not checked against the team's decisions in code. The learning loop is the only check, and it runs after the fact.
