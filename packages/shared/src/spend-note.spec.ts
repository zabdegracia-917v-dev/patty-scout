import { describe, expect, it } from 'vitest';
import { spendNote } from './keyword-discovery.js';

describe('spendNote (keyword match, no AI review)', () => {
  it('says the ticket is within the limit', () => {
    expect(spendNote('PHP 3,500', 5000)).toBe(
      'Within the PHP 5,000 ticket limit (ticket: PHP 3,500). Not assessed by Scout’s AI (keyword match).',
    );
  });

  it('flags a ticket over the limit', () => {
    expect(spendNote('PHP 18,000', 5000)).toMatch(/^Over the PHP 5,000 ticket limit \(ticket: PHP 18,000\)/);
  });

  it('uses the first price when a range is listed', () => {
    expect(spendNote('PHP 1,500 – 2,000', 5000)).toMatch(/^Within the PHP 5,000/);
  });

  it('says so when no price is listed or the price is "Free" and a limit is set', () => {
    expect(spendNote('Free', 5000)).toMatch(/could not be checked/);
    expect(spendNote(null, 5000)).toMatch(/Ticket: not listed\. The PHP 5,000 limit could not be checked/);
  });

  it('without a limit, only states the ticket', () => {
    expect(spendNote('PHP 18,000', null)).toBe(
      'Not assessed by Scout’s AI (keyword match). Ticket: PHP 18,000.',
    );
  });
});
