import { expect, test, type Page, type Route } from '@playwright/test';
import { signedIn } from './session';

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const team = [{ email: 'patty@team.example', name: 'Patty' }];

function event(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '11111111-2222-3333-4444-555555555555',
    name: 'Manila Fintech Meetup',
    url: 'https://events.example/meetup',
    source: 'eventbrite',
    eventType: 'Meetup',
    industries: ['Fintech'],
    startsOn: '2026-12-02',
    endsOn: null,
    city: 'Metro Manila',
    format: 'in_person',
    organizer: 'Fintech Manila',
    ticketCost: 'Free',
    description: 'Evening meetup on KYC and fraud.',
    score: 86,
    why: 'Product and risk people at e-wallets.',
    spendCase: 'Free, and the right people are there.',
    runId: null,
    rating: null,
    decision: 'new',
    attendees: [],
    decidedBy: null,
    createdAt: '2026-11-20T00:00:00.000Z',
    ...over,
  };
}

async function stubTracker(page: Page) {
  let current = event();
  const posts: unknown[] = [];
  await page.route('**/api/events', (r) => json(r, { events: [current] }));
  await page.route('**/api/runs', (r) => json(r, { runs: [] }));
  await page.route('**/api/team', (r) => json(r, { me: team[0]!.email, team }));
  await page.route('**/api/events/*', async (r) => {
    const body = r.request().postDataJSON() as Record<string, unknown>;
    posts.push(body);
    if (body.rating) current = { ...current, rating: body.rating };
    if (body.attendees) current = { ...current, attendees: team };
    if (body.decision === 'attend') current = { ...current, decision: 'attend' };
    return json(r, { event: current });
  });
  return posts;
}

test.describe('Scout events tracker (SCOUT-E2E-002)', () => {
  test('rate, pick who goes, then attend', async ({ page }) => {
    await signedIn(page);
    const posts = await stubTracker(page);
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Manila Fintech Meetup' }),
    ).toBeVisible();
    await expect(page.getByText('Is it worth the spend?')).toBeVisible();

    const attend = page.getByRole('button', { name: 'Attend', exact: true });
    await expect(attend).toBeDisabled();
    await page.getByRole('radio', { name: 'High' }).click();
    // The event stays open after rating, even though it moves to "To decide".
    await expect(
      page.getByRole('heading', { level: 2, name: 'Manila Fintech Meetup' }),
    ).toBeVisible();
    // Ticked once the save returns (the box shows what is stored).
    await page.getByRole('checkbox', { name: 'Patty' }).click();
    await expect(page.getByRole('checkbox', { name: 'Patty' })).toBeChecked();
    await expect(attend).toBeEnabled();
    await attend.click();
    await expect(page.getByText('Attending (1)')).toBeVisible();
    expect(posts).toEqual([
      { rating: 'high' },
      { attendees: ['patty@team.example'] },
      { decision: 'attend' },
    ]);
  });

  test('with nothing on the tracker, it says to run discovery', async ({ page }) => {
    await signedIn(page);
    await page.route('**/api/events', (r) => json(r, { events: [] }));
    await page.route('**/api/runs', (r) => json(r, { runs: [] }));
    await page.route('**/api/team', (r) => json(r, { team }));
    await page.goto('/');
    await expect(page.getByText('No events on the tracker yet')).toBeVisible();
  });
});

test.describe('Scout input sheet (SCOUT-E2E-003)', () => {
  test('saves lists split on commas, and shows a refusal', async ({ page }) => {
    await signedIn(page);
    let saved: Record<string, unknown> | null = null;
    let status = 400;
    await page.route('**/api/input-sheet', async (r) => {
      if (r.request().method() === 'GET') {
        return json(r, {
          isSample: true,
          sheet: {
            eventTypes: ['Summit'],
            industries: ['Banking'],
            clientProfiles: 'Heads of digital',
            regions: ['Manila'],
            monthsAhead: 4,
          },
        });
      }
      saved = r.request().postDataJSON();
      return status === 200
        ? json(r, { sheet: saved })
        : json(r, { error: 'Fill in a region.' }, 400);
    });
    await page.goto('/input-sheet');
    await expect(page.getByText('These are sample answers')).toBeVisible();
    await page.getByLabel('Industries').fill('Banking, Insurance ,Telco');
    await page.getByRole('button', { name: 'Save input sheet' }).click();
    await expect(page.getByText('Fill in a region.')).toBeVisible();
    status = 200;
    await page.getByRole('button', { name: 'Save input sheet' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    expect(saved).toMatchObject({ industries: ['Banking', 'Insurance', 'Telco'], monthsAhead: 4 });
  });
});

test.describe('Scout playbook (SCOUT-E2E-004)', () => {
  test('shows Scout’s suggestions and approves them', async ({ page }) => {
    await signedIn(page);
    let approved = false;
    const base = {
      note: 'Added: A',
      approvedBy: 'lead@team.example',
      proposalId: null,
      restoredFrom: null,
      createdAt: '2026-11-20T00:00:00.000Z',
    };
    await page.route('**/api/runs', (r) => json(r, { runs: [{ id: 'run-1', status: 'done' }] }));
    await page.route('**/api/playbook', (r) =>
      json(r, {
        current: { ...base, version: 2, rules: ['Prefer in-person events in Metro Manila'] },
        history: [
          { ...base, version: 2, rules: ['Prefer in-person events in Metro Manila'] },
          { ...base, version: 1, rules: [] },
        ],
        proposals: approved
          ? []
          : [
              {
                id: 'p-1',
                runId: 'run-1',
                status: 'pending',
                baseVersion: 2,
                review: 'The team rated both webinars low.',
                changes: [
                  { change: 'add', rule: 'Score webinars at most 40', reason: 'Both rated low' },
                ],
                feedback: null,
                requestedBy: 'patty@team.example',
                decidedBy: null,
                createdAt: '2026-11-20T00:00:00.000Z',
              },
            ],
      }),
    );
    await page.route('**/api/playbook/proposals/p-1', async (r) => {
      expect(r.request().postDataJSON()).toEqual({ action: 'approve' });
      approved = true;
      return json(r, { version: { ...base, version: 3, rules: [] } });
    });
    await page.goto('/playbook');
    await expect(page.getByText('Waiting for the growth lead')).toBeVisible();
    await expect(page.getByText('Score webinars at most 40')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Review the last run' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Restore this version' })).toHaveCount(2);
    await page.getByRole('button', { name: 'Approve and update the playbook' }).click();
    await expect(page.getByText('Playbook updated. The next run starts from it.')).toBeVisible();
    expect(approved).toBe(true);
  });
});

test.describe("Scout who's there (SCOUT-E2E-005)", () => {
  test('finds who is there and lists target accounts first', async ({ page }) => {
    await signedIn(page);
    let looked = false;
    const whosThere = {
      status: 'done',
      mode: 'ai',
      startedAt: '2026-11-25T00:00:00.000Z',
      checkedAt: '2026-11-25T00:00:00.000Z',
      checkedBy: 'tester@example.com',
      pages: [{ title: 'Speakers', url: 'https://events.example/speakers', snippet: '' }],
      entries: [
        {
          company: 'GCash',
          person: 'Ana Cruz',
          role: 'Head of Risk',
          kind: 'speaker',
          sourceUrl: 'https://events.example/speakers',
          target: true,
          fitsProfile: true,
          why: 'E-wallet risk leader',
        },
      ],
    };
    await page.route('**/api/events', (r) =>
      json(r, { events: [event(looked ? { whosThere } : { whosThere: null })] }),
    );
    await page.route('**/api/runs', (r) => json(r, { runs: [] }));
    await page.route('**/api/team', (r) => json(r, { team }));
    await page.route('**/api/events/*/whos-there', (r) => {
      looked = true;
      return json(r, { whosThere });
    });
    await page.goto('/');
    await expect(page.getByText('Attendee lists are not published.')).toBeVisible();
    await page.getByRole('button', { name: 'Find who’s there' }).click();
    await expect(page.getByText('Ana Cruz, Head of Risk')).toBeVisible();
    await expect(page.getByText('Target account', { exact: true })).toBeVisible();
    await expect(page.getByText('1 company listed · 1 target account')).toBeVisible();
  });
});
