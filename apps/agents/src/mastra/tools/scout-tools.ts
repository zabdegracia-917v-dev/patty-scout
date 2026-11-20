import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import {
  SAMPLE_INPUT_SHEET,
  alreadyTracked,
  appendEvent,
  eventKey,
  getInputSheet,
  getRun,
  isUpcoming,
  listEvents,
  pastRelevance,
  recordFailure,
  recordSeen,
  saveSearches,
  currentPlaybook,
  getProposal,
  noOpChanges,
  saveProposalDraft,
  type EventDetails,
} from '@precast/shared';
import { scoutDb } from '../lib/scout-db';
import {
  MOCK,
  sampleSearchIndex,
  searchSample,
  type SearchResult,
} from './mocks/event-search-fixtures';

/**
 * Scout's tools (Backline flowchart 1). Scout only appends to the events tracker; the
 * growth team rates and picks. Every tool that writes takes the runId the run was
 * started with, and refuses once that run is over.
 */

const runId = z.string().uuid().describe('The run id from the request');

async function openRun(id: string) {
  const run = await getRun(await scoutDb(), id);
  return run?.status === 'running' ? run : null;
}

export const getInputSheetTool = createTool({
  id: 'get_input_sheet',
  description:
    'Read the input sheet the growth team filled in (H1): event types, industries, client profiles, regions, and how many months ahead to look. Call this first.',
  inputSchema: z.object({}),
  execute: async () => {
    const saved = await getInputSheet(await scoutDb());
    return { ...(saved ?? SAMPLE_INPUT_SHEET), isSample: !saved };
  },
});

export const getPastRelevanceTool = createTool({
  id: 'get_past_relevance',
  description:
    'How the team rated earlier events, by event type and by industry (average 1 = low to 3 = high, and how many they attended). Lean your searches toward what they rated highly.',
  inputSchema: z.object({}),
  execute: async () => {
    const events = await listEvents(await scoutDb());
    return { ratedSoFar: events.filter((e) => e.rating).length, ...pastRelevance(events) };
  },
});

export const saveSearchesTool = createTool({
  id: 'save_keyword_searches',
  description:
    'Record the keyword searches you built from the input sheet and past relevance (A1), 4 to 8 of them, each with one line on why.',
  inputSchema: z.object({
    runId,
    searches: z
      .array(z.object({ query: z.string().min(3).max(200), why: z.string().max(300) }))
      .min(1)
      .max(10),
  }),
  execute: async ({ runId: id, searches }) =>
    (await saveSearches(await scoutDb(), id, searches))
      ? { saved: searches.length }
      : { saved: 0, reason: 'This run is over.' },
});

export const findEventsTool = createTool({
  id: 'find_upcoming_events',
  description:
    'Search for upcoming events with one keyword search (A2): Google Search, Eventbrite, and LinkedIn events through Google. ' +
    'Returns each result with a resultId, its details, and alreadyOnTracker. Events in the past or too far ahead are left out.',
  inputSchema: z.object({ runId, query: z.string().min(3).max(200) }),
  execute: async ({ runId: id, query }) => {
    const db = await scoutDb();
    if (!(await openRun(id))) return { results: [], reason: 'This run is over.' };
    try {
      const sheet = (await getInputSheet(db)) ?? SAMPLE_INPUT_SHEET;
      const now = new Date();
      const hits = searchSample(sampleSearchIndex(), query).filter((r) =>
        isUpcoming(r.startsOn, sheet.monthsAhead, now),
      );
      await recordSeen(db, id, hits.map(eventKey));
      const tracked = await alreadyTracked(db, hits);
      return {
        _mock: MOCK,
        results: hits.map(({ keywords: _k, ...r }, i) => ({ ...r, alreadyOnTracker: tracked[i] })),
      };
    } catch (err) {
      await recordFailure(db, id, { query, source: 'search', error: (err as Error).message });
      return { results: [], reason: 'The search failed; it is logged in the run report.' };
    }
  },
});

export const addEventsTool = createTool({
  id: 'add_events_to_tracker',
  description:
    'Append events that fit the input sheet to the events tracker (A3). Pass resultIds from find_upcoming_events with your ' +
    'score (0–100 fit), why (one or two sentences tied to the client profiles), and spendCase (is it worth the cost: who ' +
    'from the client profiles will be there, the cost, and what the team could get out of it). Event details are copied ' +
    'from the search results, never from you. Append only: duplicates are skipped.',
  inputSchema: z.object({
    runId,
    events: z
      .array(
        z.object({
          resultId: z.string(),
          score: z.number().min(0).max(100),
          why: z.string().min(5).max(600),
          spendCase: z.string().min(5).max(800),
        }),
      )
      .min(1)
      .max(30),
  }),
  execute: async ({ runId: id, events }) => {
    const db = await scoutDb();
    if (!(await openRun(id))) return { added: 0, reason: 'This run is over.' };
    const index = new Map(sampleSearchIndex().map((r) => [r.resultId, r]));
    let added = 0;
    let duplicates = 0;
    const unknown: string[] = [];
    for (const pick of events) {
      const found = index.get(pick.resultId);
      if (!found) {
        unknown.push(pick.resultId);
        continue;
      }
      const details: Partial<SearchResult> = { ...found };
      delete details.resultId;
      delete details.keywords;
      const outcome = await appendEvent(db, {
        ...(details as EventDetails),
        score: pick.score,
        why: pick.why,
        spendCase: pick.spendCase,
        runId: id,
      });
      if (outcome === 'added') added += 1;
      else duplicates += 1;
    }
    return { _mock: MOCK, added, duplicatesSkipped: duplicates, unknownResultIds: unknown };
  },
});

export const getPlaybookTool = createTool({
  id: 'get_playbook',
  description:
    'The playbook the growth lead approved: rules learned from earlier runs. Every discovery run follows it when building searches and scoring events.',
  inputSchema: z.object({}),
  execute: async () => {
    const p = await currentPlaybook(await scoutDb());
    return { version: p.version, rules: p.rules };
  },
});

export const getRunForReviewTool = createTool({
  id: 'get_run_for_review',
  description:
    'For a playbook review (L1): the run, its searches, every event it added with your score next to the ' +
    "team's rating and decision, past relevance, the current playbook rules, and the lead's feedback if they asked for a revision.",
  inputSchema: z.object({ proposalId: z.string().uuid() }),
  execute: async ({ proposalId }) => {
    const db = await scoutDb();
    const p = await getProposal(db, proposalId);
    if (!p || p.status !== 'drafting')
      return { found: false, reason: 'No review is waiting for you.' };
    const run = p.runId ? await getRun(db, p.runId) : null;
    const all = await listEvents(db);
    const events = (run ? all.filter((e) => e.runId === run.id) : all).map((e) => ({
      name: e.name,
      eventType: e.eventType,
      industries: e.industries,
      city: e.city,
      format: e.format,
      ticketCost: e.ticketCost,
      yourScore: e.score,
      teamRating: e.rating,
      teamDecision: e.decision,
      going: e.attendees.length,
    }));
    const playbook = await currentPlaybook(db);
    return {
      found: true,
      searches: run?.searches ?? [],
      events,
      unratedCount: events.filter((e) => !e.teamRating).length,
      pastRelevance: pastRelevance(all),
      playbook: { version: playbook.version, rules: playbook.rules },
      earlierDraft: p.review ? { review: p.review, changes: p.changes } : null,
      leadFeedback: p.feedback,
    };
  },
});

export const saveProposalTool = createTool({
  id: 'save_playbook_proposal',
  description:
    'Save your review (L1) and the playbook changes you suggest, for the growth lead to approve. ' +
    'Each change adds or removes one short, specific rule, with the evidence from the ratings as its reason. ' +
    'To remove a rule, copy it exactly from the current playbook.',
  inputSchema: z.object({
    proposalId: z.string().uuid(),
    review: z
      .string()
      .min(10)
      .max(2000)
      .describe('What the ratings and picks show, in a few sentences'),
    changes: z
      .array(
        z.object({
          change: z.enum(['add', 'remove']),
          rule: z.string().min(5).max(300),
          reason: z.string().min(5).max(400),
        }),
      )
      .max(8),
  }),
  execute: async ({ proposalId, review, changes }) => {
    const db = await scoutDb();
    const p = await getProposal(db, proposalId);
    if (!p || p.status !== 'drafting')
      return { saved: false, reason: 'No review is waiting for you.' };
    const rules = (await currentPlaybook(db)).rules;
    const useless = noOpChanges(rules, changes);
    if (useless.length) {
      return {
        saved: false,
        reason:
          'Some changes do nothing (adding a rule already there, or removing one that is not, word for word): ' +
          useless.map((c) => `${c.change} "${c.rule}"`).join('; '),
      };
    }
    return (await saveProposalDraft(db, proposalId, { review, changes }))
      ? { saved: true }
      : { saved: false, reason: 'No review is waiting for you.' };
  },
});

export const scoutTools = {
  getInputSheetTool,
  getPastRelevanceTool,
  saveSearchesTool,
  findEventsTool,
  addEventsTool,
  getPlaybookTool,
  getRunForReviewTool,
  saveProposalTool,
};
