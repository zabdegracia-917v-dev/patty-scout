---
name: growth-skills-scout-learning-loop
description: "Reviews a finished discovery run against the team ratings and proposes playbook changes for the growth lead to approve. Use when asked to review a run or update the playbook."
---

# Skill: Learning loop

**Kind:** Shared · **Spec row:** the Playbook page (learning loop, versioned rules the growth lead approves) · **Written for:** developers and the Growth lead.

## What it does
Scout compares its scores with the team's ratings and decisions, proposes up to five playbook changes, and the growth lead approves, rejects or asks for a revision. Approved rules become a new playbook version that later runs follow.

## Where it is in the code
- **Agent instructions:** `apps/agents/src/mastra/agents/scout.ts`, "Reviewing a run".
- **Review tools:** `get_run_for_review`, `save_playbook_proposal` in `apps/agents/src/mastra/tools/scout-tools.ts`.
- **Playbook storage:** `packages/shared/src/scout.ts` (`openProposal`, `approveProposal`, `rejectProposal`, `requestRevision`, `restorePlaybook`, `currentPlaybook`). Versions are kept; restoring makes a new version.
- **Gate:** the approval gate (see [growth-skills-scout-approval-gate.md](growth-skills-scout-approval-gate.md)). Only the growth lead can approve.
- **Web:** `apps/web/app/Playbook.tsx` and `apps/web/app/api/playbook/`.

## Rules this skill follows
- At most five changes per review. Each is one short, specific rule with its evidence as the reason.
- If there are few rated events, say so and suggest fewer changes, or none.
- Remove a rule only by copying it exactly.
- Scout changes the playbook only through an approved proposal.

## Known limits
- With one rated event, the evidence is too thin to learn from. The loop needs the 5 to 10 past ratings from Growth.
- The "review a run" step needs an earlier run with ratings. It is untested live while AgentBase answers.
