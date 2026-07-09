/**
 * ============================================================================
 * APPSSCRIPT.GS — Google Sheets sync backend for CA Final Command Center
 * ============================================================================
 *
 * WHAT THIS DOES
 * The web app stores everything in the browser's localStorage by default
 * (fully offline, per-device). This script turns a Google Sheet into a
 * shared backend so Friend A and Friend B can open the SAME app link and
 * see each other's logged study sessions after a refresh (or automatically
 * every 30 seconds, since the app polls this endpoint on a timer).
 *
 * ARCHITECTURE
 *   Google Sheet  <->  Apps Script Web App (this file)  <->  index.html (Sync.js)
 *
 * SETUP — see DEPLOYMENT.md for the full walkthrough. Short version:
 *   1. Create a new Google Sheet.
 *   2. Extensions -> Apps Script, paste this file in, save.
 *   3. Run `setup` once (grants permissions, creates the "State" sheet).
 *   4. Deploy -> New deployment -> Web app.
 *        - Execute as: Me
 *        - Who has access: Anyone with the link
 *   5. Copy the deployed /exec URL into Settings -> Google Sheets Sync in the app.
 *
 * DATA MODEL ON THE SHEET SIDE
 * We do NOT try to normalize the whole app state into rows/columns — the
 * data model is too nested (subjects -> chapters -> revisions/questions) for
 * that to stay reliable. Instead, sheet "State" stores the entire app state
 * as one JSON blob per row, with a timestamp, and we always read/write the
 * latest row. This keeps the sync logic simple and robust, and the Sheet
 * still gives you an audit trail: every save appends a new row instead of
 * overwriting, so you can always recover a previous version.
 */

const SHEET_NAME = "State";
const MAX_HISTORY_ROWS = 200; // trims old snapshots so the sheet doesn't grow forever

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(["Timestamp", "StateJSON"]);
    sheet.setFrozenRows(1);
    sheet.getRange("A1:B1").setFontWeight("bold");
  }
  SpreadsheetApp.getUi().alert("Setup complete. Deploy this project as a Web App (Deploy -> New deployment) and paste the /exec URL into the app's Settings tab.");
}

/**
 * GET  -> returns the latest saved state as JSON.
 * Used by the app's Sync.pull() every 30 seconds.
 */
function doGet(e) {
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return ContentService.createTextOutput(JSON.stringify({})).setMimeType(ContentService.MimeType.JSON);
  }
  const json = sheet.getRange(lastRow, 2).getValue();
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/**
 * POST -> saves the posted state as a new snapshot row.
 * Used by the app's Sync.push() whenever local state changes (debounced ~1.5s).
 * Body is sent as text/plain (not application/json) from the client to
 * avoid a CORS preflight request, which Apps Script Web Apps don't support well.
 */
function doPost(e) {
  const sheet = getSheet_();
  const body = e.postData && e.postData.contents ? e.postData.contents : "{}";
  // Validate it's parseable JSON before writing.
  try {
    JSON.parse(body);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Invalid JSON" })).setMimeType(ContentService.MimeType.JSON);
  }
  sheet.appendRow([new Date().toISOString(), body]);
  trimHistory_(sheet);
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(["Timestamp", "StateJSON"]);
  }
  return sheet;
}

function trimHistory_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow > MAX_HISTORY_ROWS + 1) {
    const rowsToDelete = lastRow - (MAX_HISTORY_ROWS + 1);
    sheet.deleteRows(2, rowsToDelete); // keep header row, delete oldest snapshots
  }
}
