/**
 * Scout input-sheet trigger (Google Apps Script).
 *
 * Paste this into Extensions → Apps Script of the input sheet, while signed in as the
 * account that owns the sheet. Then run installTriggers() once and approve the permissions.
 *
 * Script properties (Project Settings → Script Properties), not written in this file:
 *   SCOUT_TRIGGER_URL       the full endpoint, e.g. https://<name>.ngrok-free.app/api/runs/from-sheet
 *   SCOUT_TRIGGER_SECRET    the same value as SCOUT_SHEET_TRIGGER_SECRET in Scout's .env
 *
 * How it behaves:
 *   - An edit starts a 2-minute quiet period. Further edits restart it, so a burst of typing
 *     causes one call, after the sheet has been left alone for 2 minutes.
 *   - A backup check runs every 30 minutes, so an edit missed by the trigger is still picked up.
 *   - Scout syncs the sheet and starts a run only when its content changed (hash check on the
 *     server), so calls that find no change start nothing.
 */

var DEBOUNCE_MINUTES = 2;
var BACKUP_MINUTES = 30;
var DEBOUNCE_HANDLER = 'debouncedCheck';
var BACKUP_HANDLER = 'backupCheck';

/** Run once by hand after pasting the script: creates the installable triggers. */
function installTriggers() {
  deleteTriggers(BACKUP_HANDLER);
  ScriptApp.newTrigger(BACKUP_HANDLER).timeBased().everyMinutes(BACKUP_MINUTES).create();
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  Logger.log('Triggers installed: onEdit and a backup check every %s minutes.', BACKUP_MINUTES);
}

/** Remove every trigger this script created, then install them again. */
function removeTriggers() {
  deleteTriggers(BACKUP_HANDLER);
  deleteTriggers(DEBOUNCE_HANDLER);
  deleteTriggers('onSheetEdit');
}

function onSheetEdit() {
  // Restart the quiet period: drop any waiting check and schedule a new one.
  deleteTriggers(DEBOUNCE_HANDLER);
  ScriptApp.newTrigger(DEBOUNCE_HANDLER)
    .timeBased()
    .after(DEBOUNCE_MINUTES * 60 * 1000)
    .create();
}

function debouncedCheck() {
  deleteTriggers(DEBOUNCE_HANDLER);
  callScout('edit');
}

function backupCheck() {
  callScout('backup');
}

/** Ask Scout to check the sheet. Logs the answer; never throws, so a failed call is visible in the log. */
function callScout(reason) {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('SCOUT_TRIGGER_URL');
  var secret = props.getProperty('SCOUT_TRIGGER_SECRET');
  if (!url || !secret) {
    Logger.log('Scout trigger not configured: set SCOUT_TRIGGER_URL and SCOUT_TRIGGER_SECRET.');
    return;
  }
  try {
    var response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + secret,
        // Free ngrok addresses show a warning page to scripts unless this header is sent.
        'ngrok-skip-browser-warning': 'true',
      },
      payload: JSON.stringify({ reason: reason }),
      muteHttpExceptions: true,
    });
    Logger.log('Scout answered %s (%s): %s', response.getResponseCode(), reason, response.getContentText());
  } catch (err) {
    Logger.log('Could not reach Scout (%s): %s', reason, err);
  }
}

function deleteTriggers(handler) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === handler) ScriptApp.deleteTrigger(trigger);
  });
}
