# Scout skills

**Written for:** whoever imports Scout's skills into AgentBase, and developers who change them.

The Growth spec names seven skills. Each has its own file here, and each file names the code it describes. Read the code before you trust a file: the skill text is documentation, and the code is what runs.

| Skill | Kind | File | Where the code is |
| --- | --- | --- | --- |
| Scorer | Shared | [growth-skills-scout-scorer.md](growth-skills-scout-scorer.md) | `apps/agents/src/mastra/agents/scout.ts` (step 4), `tools/scout-tools.ts` |
| Record keeper | Shared | [growth-skills-scout-record-keeper.md](growth-skills-scout-record-keeper.md) | `tools/scout-tools.ts`, `packages/shared/src/scout.ts` |
| Reporter | Shared | [growth-skills-scout-reporter.md](growth-skills-scout-reporter.md) | `apps/web/app/lib/run-report.ts`, `run-email.ts`, `gmail.ts` |
| Approval gate | Shared | [growth-skills-scout-approval-gate.md](growth-skills-scout-approval-gate.md) | `apps/web/app/lib/growth-lead.ts`, `api/playbook/*`, `api/events/[id]` |
| Learning loop | Shared | [growth-skills-scout-learning-loop.md](growth-skills-scout-learning-loop.md) | `tools/scout-tools.ts` (review tools), `packages/shared/src/scout.ts` (playbook) |
| Keyword search builder | Workflow | [growth-skills-scout-keyword-search-builder.md](growth-skills-scout-keyword-search-builder.md) | `scout.ts` (step 2), `packages/shared/src/event-search.ts` |
| Event relevance and spend justification | Workflow | [growth-skills-scout-event-relevance-spend-justification.md](growth-skills-scout-event-relevance-spend-justification.md) | `scout.ts` (step 4), `packages/shared/src/keyword-discovery.ts` |

## What a skill file can and cannot do

- A skill file tells the model how to behave. It cannot enforce anything. Permissions (for example, who may approve) are enforced in code, and the skill file only points to that code.
- A skill file cannot supply missing data. The sheet rows and past ratings must come from the Growth team.
- The chat cannot run discovery. The search tools need a run id, and the chat has none. See "In chat" in `scout.ts`.

## Before you import these into AgentBase

Check how AgentBase attaches a skill to a hosted agent. This repo does not contain that step, and the skill text does not change the code. Confirm the rules in the files match `scout.ts` before you import them.
