---
name: growth-skills-scout-event-relevance-spend-justification
description: "Judges whether an event fits the client profiles and whether its spend is justified. Use when scoring an event, writing its spend case, or checking it against the ticket limit and spend rules in the input sheet."
---

# Skill: Event relevance and spend justification

**Kind:** Workflow · **Spec row:** Process step "Add scored events" and the spec's "Scout justifies the event spend" · **Written for:** developers and the Growth team reviewing spend cases.

## What it does
For each picked event: says why it fits the client profiles, who is likely there, what the listed cost is, and whether the spend is worth it. Applies the team's spend rules and ticket limit from the input sheet.

## Where it is in the code
- **Instructions:** `apps/agents/src/mastra/agents/scout.ts`, discovery step 4 (`why`, `spendCase`), which also applies `spendRules` and `maxTicketPhp` from `get_input_sheet`.
- **Keyword matches:** `packages/shared/src/keyword-discovery.ts` → `spendNote(ticket, maxTicketPhp)`. It says "Within the PHP … ticket limit", "Over the … limit", or "could not be checked", and that the note is a keyword match, not Scout's AI.
- **Inputs:** the input sheet rows "Max ticket (PHP)" and "Spend rules" (`packages/shared/src/sheets.ts`). Both are optional.

## Rules this skill follows
- Say plainly when a cost is not listed. Never invent a price.
- Say which spend rule was met or broken, and whether a ticket is over the limit.
- Say plainly when an event is not worth the spend.

## Known limits
- **Spend rules are not enforced in code.** They are read by the model and applied as judgment. An event over the limit is flagged in text, but nothing stops it being picked.
- The Growth team's sheet has no "Max ticket" or "Spend rules" rows yet, so there is no limit to apply. Growth must supply the budget rules (spec checklist).
- Ticket prices come only from search results. Many events do not list one.
