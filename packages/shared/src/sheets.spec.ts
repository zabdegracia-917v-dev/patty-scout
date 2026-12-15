import { describe, expect, it } from 'vitest';
import { SAMPLE_INPUT_SHEET } from './scout.js';
import {
  googleSheetExportUrl,
  inputSheetFromCsv,
  inputSheetTemplateCsv,
  parseCsv,
} from './sheets.js';

describe('parseCsv', () => {
  it('handles quoted commas, doubled quotes and line breaks inside quotes', () => {
    expect(parseCsv('a,"b, c","say ""hi""","line\nbreak"\r\nd,e,f')).toEqual([
      ['a', 'b, c', 'say "hi"', 'line\nbreak'],
      ['d', 'e', 'f'],
    ]);
  });
});

describe('googleSheetExportUrl', () => {
  const id = '1hFoiicAb6pfqJIZ9TcrHF9XgxwLqUvqXHzAXcOh6Nqs';
  it('turns a sheet link into its CSV export, keeping the tab id', () => {
    expect(googleSheetExportUrl(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=42#gid=42`)).toBe(
      `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=42`,
    );
  });
  it('accepts a bare id and defaults the tab to the first one', () => {
    expect(googleSheetExportUrl(id)).toContain('gid=0');
  });
  it('refuses something that is not a sheet', () => {
    expect(() => googleSheetExportUrl('https://example.com/nope')).toThrow(/not a Google Sheets/);
  });
});

describe('inputSheetFromCsv', () => {
  it('reads the template back into the same input sheet', () => {
    expect(inputSheetFromCsv(inputSheetTemplateCsv(SAMPLE_INPUT_SHEET))).toEqual(SAMPLE_INPUT_SHEET);
  });

  it('accepts the rows in any order and an empty "Companies we want to meet"', () => {
    const sheet = inputSheetFromCsv(
      [
        'Setting,Value',
        '"Months ahead","2"',
        '"Regions","Cebu"',
        '"Client profiles","Banks"',
        '"Industries","Fintech"',
        '"Event types","Summit"',
      ].join('\n'),
    );
    expect(sheet).toEqual({
      eventTypes: ['Summit'],
      industries: ['Fintech'],
      clientProfiles: 'Banks',
      regions: ['Cebu'],
      monthsAhead: 2,
      targetCompanies: [],
      maxTicketPhp: null,
      spendRules: '',
    });
  });

  it('reads the ticket limit in pesos, with or without commas or "PHP", and blank means no limit', () => {
    const base = inputSheetTemplateCsv(SAMPLE_INPUT_SHEET);
    expect(inputSheetFromCsv(base.replace('"5000"', '"PHP 12,500"')).maxTicketPhp).toBe(12500);
    expect(inputSheetFromCsv(base.replace('"5000"', '""')).maxTicketPhp).toBeNull();
    expect(() => inputSheetFromCsv(base.replace('"5000"', '"about five"'))).toThrow(/Max ticket/);
  });

  it('keeps the spend rules text as written', () => {
    const base = inputSheetTemplateCsv(SAMPLE_INPUT_SHEET);
    expect(inputSheetFromCsv(base).spendRules).toBe(SAMPLE_INPUT_SHEET.spendRules);
  });

  it('names the missing rows so the team can fix the sheet', () => {
    expect(() => inputSheetFromCsv('Setting,Value\n"Regions","Cebu"')).toThrow(
      /missing a row for: "Event types", "Industries", "Client profiles", "Months ahead"/,
    );
  });

  it('rejects months outside 1 to 12 and empty lists', () => {
    const base = inputSheetTemplateCsv(SAMPLE_INPUT_SHEET);
    expect(() => inputSheetFromCsv(base.replace('"4"', '"13"'))).toThrow(/Months ahead/);
    expect(() => inputSheetFromCsv(base.replace('"Conference, Summit, Meetup, Trade show"', '""'))).toThrow(
      /"Event types" is empty/,
    );
  });
});
