# How to: start Scout's discovery when the input sheet changes

**Written for:** developers who set up or maintain the Apps Script that connects the input sheet to Scout.

This connects the Google Sheet (the Growth team's input sheet) to Scout. When someone edits the sheet, Apps Script waits 2 minutes of quiet, then asks Scout to check the sheet. Scout only runs discovery when the sheet's content actually changed.

Code: [`docs/apps-script/scout-sheet-trigger.gs`](apps-script/scout-sheet-trigger.gs). Endpoint: `POST /api/runs/from-sheet` in `apps/web`.

---

## What you need before you start

| Need | Where it comes from |
| --- | --- |
| The input sheet, shared "Anyone with the link: Viewer" | The Growth team's sheet. Its owner account is the one that pastes the script. |
| Scout running on this computer | `pnpm poc` from the repo root (see [HANDOVER.md](HANDOVER.md)) |
| A public address for Scout | `ngrok http 47320` (the web app's port, printed by `pnpm poc`) |
| The trigger secret | The value of `SCOUT_SHEET_TRIGGER_SECRET` in the repo's `.env`. Copy it from there. Never paste it into chat, a doc, or a commit. |

---

## Set up the Apps Script (one time)

Do this signed in as the **sheet owner** (currently `ab.degracia2190@gmail.com`). Apps Script runs as the account that created it, and installable triggers run as the account that installed them.

1. **Open the sheet's script editor.** In the input sheet, choose **Extensions → Apps Script**.
2. **Paste the code.** Delete the default code, open `docs/apps-script/scout-sheet-trigger.gs`, copy all of it, paste it in, and save (the disk icon or Ctrl/Cmd+S).
3. **Set the two script properties.** Click **Project Settings** (gear icon) → **Script Properties** → **Add script property**:

   | Property | Value |
   | --- | --- |
   | `SCOUT_TRIGGER_URL` | `https://<your-ngrok-address>/api/runs/from-sheet` (the ngrok address plus the path, nothing else) |
   | `SCOUT_TRIGGER_SECRET` | the value of `SCOUT_SHEET_TRIGGER_SECRET` from `.env` |

4. **Install the triggers.** In the editor's toolbar, pick the function **`installTriggers`** from the dropdown, click **Run**, and approve the permissions Google asks for.
   - The execution log should say: `Triggers installed: onEdit and a backup check every 30.0 minutes.`
   - Run it only once. Running it again is harmless, because it replaces the backup trigger, but it adds an `onEdit` trigger each time. If you see duplicates, run `removeTriggers` and then `installTriggers`.

---

## Test it

1. Make sure `pnpm poc` is running and the ngrok tunnel is up.
2. Edit any cell in the input sheet, then wait about 2 minutes.
3. In the Apps Script editor, click the **clock icon (Executions)** in the left sidebar. You should see a `debouncedCheck` run.
4. Open that run's log. Expected lines:
   - `Scout answered 200 (edit): {"status":"started","started":true,...}` when the content changed and a run started.
   - `Scout answered 200 (edit): {"status":"unchanged","started":false}` when nothing changed.
   - `Scout answered 401` means the secret does not match `.env`.
   - `Could not reach Scout` means the ngrok address is wrong or the tunnel is down.

**Note:** the **Execution log** panel in the editor shows only the last run you started by hand, such as `installTriggers`. Trigger runs appear under **Executions**.

---

## How it behaves

- **2-minute quiet period:** each edit restarts the timer. A burst of typing sends one request, after the sheet has been left alone for 2 minutes.
- **30-minute backup check:** `backupCheck` runs every 30 minutes and asks Scout the same question. It catches an edit the trigger missed. It starts nothing when the sheet is unchanged.
- **Hash check on the server:** Scout saves a SHA-256 of the sheet's CSV text. An unchanged sheet starts nothing, so a no-op edit or backup check is cheap.
- **Run time:** a discovery run can take several minutes. Apps Script gives up waiting after about 6 minutes, but Scout keeps going. If the log shows a timeout, check the run history in the app.

---

## When things change

- **ngrok restarted** (free addresses change): update `SCOUT_TRIGGER_URL` in Script Properties. Nothing else needs to change.
- **Secret rotated:** generate a new one (`openssl rand -hex 32`), put it in `.env` as `SCOUT_SHEET_TRIGGER_SECRET`, restart Scout (`pnpm stop; pnpm poc`), and update `SCOUT_TRIGGER_SECRET` in Script Properties. Both must match.
- **Sheet owner changes:** the script moves with the sheet, but triggers belong to the account that installed them. The new owner must sign in, open the script, and run `removeTriggers` then `installTriggers`.
- **Script code changed:** paste the new version, save, and run nothing else. Triggers pick up the new code on their next run. Only run `installTriggers` again if you changed trigger names or timings.

---

## Troubleshooting

| What you see | Likely cause | Fix |
| --- | --- |
| No entries under Executions after an edit | Trigger not installed, or the edit was made in another file | Run `installTriggers`; check Triggers (clock-with-alarm icon) lists `onSheetEdit` and `backupCheck` |
| `Scout trigger not configured` in the log | A script property is missing or misspelled | Check both names exactly: `SCOUT_TRIGGER_URL`, `SCOUT_TRIGGER_SECRET` |
| `401` | Secret differs from `.env` | Copy the value again from `.env`; restart Scout after any `.env` change |
| `Could not reach Scout` | ngrok stopped or address changed, or Scout is not running | Start `pnpm poc` and `ngrok http 47320`, then update the URL |
| `422` with a message about the sheet | Sheet not shared "Anyone with the link: Viewer", or the layout is wrong | Fix the sharing or the layout; see [HANDOVER.md](HANDOVER.md) |
| `200` with "Scout did not answer" in Scout's log | AgentBase call failed (credit below zero) | Scout falls back to keyword discovery; see [HANDOVER.md](HANDOVER.md) |

---

## Security

- The trigger endpoint is the only route Apps Script uses. The public tunnel also exposes the rest of the local web app. Stop the tunnel (`pkill ngrok`) when you are not testing.
- Never commit `.env`, and never paste the secret into the sheet, a doc, or chat. The secret lives only in `.env` and in Script Properties.
