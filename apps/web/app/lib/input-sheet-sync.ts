import { createHash } from 'node:crypto';
import {
  getSheetHash,
  googleSheetExportUrl,
  inputSheetFromCsv,
  saveInputSheet,
  setSheetHash,
  type Queryable,
} from '@precast/shared';
import { log } from './logger';

export type SyncOutcome = 'synced' | 'unchanged' | 'skipped';

/**
 * Read the growth team's input sheet from Google Sheets (`SCOUT_INPUT_SHEET_URL`, shared as
 * "Anyone with the link: Viewer") and save it as the current input sheet. Scout and the
 * discovery run read the saved copy, so a run always uses what the sheet said when it began.
 *
 * With `onlyIfChanged`, a sheet whose content matches the last synced copy is left alone and
 * the result is 'unchanged'. The fingerprint is a SHA-256 of the exact CSV text.
 *
 * Returns 'skipped' when no sheet is configured. Throws a message a person can act on when
 * the sheet cannot be read or is not valid.
 */
export async function syncInputSheet(
  db: Queryable,
  by: string,
  fetchImpl: typeof fetch = fetch,
  sheetUrl: string | undefined = process.env.SCOUT_INPUT_SHEET_URL,
  onlyIfChanged = false,
): Promise<SyncOutcome> {
  if (!sheetUrl?.trim()) return 'skipped';
  let url: string;
  try {
    url = googleSheetExportUrl(sheetUrl);
  } catch (err) {
    throw new Error(`SCOUT_INPUT_SHEET_URL: ${(err as Error).message}`);
  }
  const res = await fetchImpl(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(
      `Could not read the input sheet (HTTP ${res.status}). Check it is shared as "Anyone with the link: Viewer".`,
    );
  }
  const text = await res.text();
  if (!text.trim()) {
    throw new Error('The input sheet is empty. Fill in the Setting / Value rows and try again.');
  }
  const hash = createHash('sha256').update(text, 'utf8').digest('hex');
  if (onlyIfChanged && hash === (await getSheetHash(db))) {
    log.info({ by }, 'input sheet unchanged since the last sync');
    return 'unchanged';
  }
  const sheet = inputSheetFromCsv(text);
  await saveInputSheet(db, sheet, by);
  await setSheetHash(db, hash);
  log.info({ by }, 'input sheet synced from Google Sheets');
  return 'synced';
}
