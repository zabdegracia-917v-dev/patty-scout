import { SAMPLE_INPUT_SHEET, csvCell, splitList, type InputSheet } from './scout.js';

/**
 * The input sheet the growth team fills in: a two-column sheet, "Setting" and "Value", one
 * row per setting. Read from a Google Sheet through its CSV export, which works for any
 * sheet shared as "Anyone with the link: Viewer". Lists are comma-separated.
 */
export const INPUT_SHEET_LABELS = {
  eventTypes: 'Event types',
  industries: 'Industries',
  clientProfiles: 'Client profiles',
  regions: 'Regions',
  monthsAhead: 'Months ahead',
  targetCompanies: 'Companies we want to meet',
  maxTicketPhp: 'Max ticket (PHP)',
  spendRules: 'Spend rules',
} as const;

type SettingKey = keyof typeof INPUT_SHEET_LABELS;
const KEYS = Object.keys(INPUT_SHEET_LABELS) as SettingKey[];
/** These may be left blank: no target companies, no ticket limit, no written spend rules. */
const OPTIONAL: SettingKey[] = ['targetCompanies', 'maxTicketPhp', 'spendRules'];
const REQUIRED: SettingKey[] = KEYS.filter((k) => !OPTIONAL.includes(k));

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** RFC 4180 CSV: quoted fields may hold commas, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * The CSV export address for a Google Sheet. Accepts the sheet's normal link (its tab id
 * `gid` is kept when present) or the bare sheet id.
 */
export function googleSheetExportUrl(sheetUrlOrId: string): string {
  const raw = sheetUrlOrId.trim();
  const id = raw.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/)?.[1] ?? raw;
  if (!/^[A-Za-z0-9_-]{20,}$/.test(id)) {
    throw new Error('That is not a Google Sheets link or sheet id.');
  }
  const gid = raw.match(/[?#&]gid=(\d+)/)?.[1] ?? '0';
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
}

/**
 * Read the input sheet from its CSV text. Throws with a message a person can act on when
 * a setting is missing or not valid; nothing is guessed.
 */
/** "5,000", "PHP 5000" or "₱5,000" → 5000; blank → null (no limit). */
function parseMaxTicket(raw: string): number | null {
  const digits = raw.replace(/,|\s|PHP|₱/gi, '');
  if (!digits) return null;
  if (!/^\d+$/.test(digits)) {
    throw new Error('"Max ticket (PHP)" must be a whole number of pesos, or blank for no limit.');
  }
  return Number(digits);
}

export function inputSheetFromCsv(text: string): InputSheet {
  const values = new Map<string, string>();
  for (const row of parseCsv(text)) {
    const [label = '', value = ''] = row;
    if (label.trim()) values.set(norm(label), value.trim());
  }
  const get = (k: SettingKey) => values.get(norm(INPUT_SHEET_LABELS[k])) ?? '';

  const missing = REQUIRED.filter((k) => !values.has(norm(INPUT_SHEET_LABELS[k])));
  if (missing.length) {
    throw new Error(
      `The input sheet is missing a row for: ${missing.map((k) => `"${INPUT_SHEET_LABELS[k]}"`).join(', ')}. ` +
        'Its first column must hold these names exactly (see the sheet template).',
    );
  }
  const eventTypes = splitList(get('eventTypes'));
  const industries = splitList(get('industries'));
  const regions = splitList(get('regions'));
  const clientProfiles = get('clientProfiles');
  if (!eventTypes.length) throw new Error('"Event types" is empty in the input sheet.');
  if (!industries.length) throw new Error('"Industries" is empty in the input sheet.');
  if (!regions.length) throw new Error('"Regions" is empty in the input sheet.');
  if (!clientProfiles) throw new Error('"Client profiles" is empty in the input sheet.');

  const months = Number(get('monthsAhead'));
  if (!Number.isInteger(months) || months < 1 || months > 12) {
    throw new Error('"Months ahead" must be a whole number from 1 to 12.');
  }
  return {
    eventTypes,
    industries,
    clientProfiles,
    regions,
    monthsAhead: months,
    targetCompanies: splitList(get('targetCompanies')),
    maxTicketPhp: parseMaxTicket(get('maxTicketPhp')),
    spendRules: get('spendRules'),
  };
}

/**
 * The template for the input sheet, filled with the sample (dummy) settings. Paste it into
 * a new Google Sheet, or use it as the shape the growth team fills in.
 */
export function inputSheetTemplateCsv(sheet: InputSheet = SAMPLE_INPUT_SHEET): string {
  const rows: [string, string][] = [
    [INPUT_SHEET_LABELS.eventTypes, sheet.eventTypes.join(', ')],
    [INPUT_SHEET_LABELS.industries, sheet.industries.join(', ')],
    [INPUT_SHEET_LABELS.clientProfiles, sheet.clientProfiles],
    [INPUT_SHEET_LABELS.regions, sheet.regions.join(', ')],
    [INPUT_SHEET_LABELS.monthsAhead, String(sheet.monthsAhead)],
    [INPUT_SHEET_LABELS.targetCompanies, sheet.targetCompanies.join(', ')],
    [INPUT_SHEET_LABELS.maxTicketPhp, sheet.maxTicketPhp === null ? '' : String(sheet.maxTicketPhp)],
    [INPUT_SHEET_LABELS.spendRules, sheet.spendRules],
  ];
  return ['Setting,Value', ...rows.map(([a, b]) => `${csvCell(a)},${csvCell(b)}`)].join('\r\n') + '\r\n';
}
