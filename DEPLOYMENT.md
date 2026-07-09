# Deployment Guide — Google Sheets Sync

The app works fully offline out of the box (open `index.html`, everything
saves to your browser's localStorage). This guide is only needed if you and
your friend want to **share one link** and see each other's logged study
sessions.

## 1. Create the Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com) and create a new,
   blank spreadsheet. Name it e.g. "CA Final Shared State".

## 2. Add the Apps Script

1. In the Sheet, go to **Extensions → Apps Script**.
2. Delete the placeholder `Code.gs` content.
3. Paste in the entire contents of `appsscript.gs` from this delivery.
4. Click the disk icon (or Ctrl/Cmd+S) to save the project. Name it
   "CA Final Sync".

## 3. Run setup once

1. In the Apps Script editor toolbar, select the function `setup` from the
   dropdown next to the "Run" (▶) button.
2. Click **Run**.
3. The first run will ask you to authorize the script — click **Review
   permissions**, choose your Google account, click **Advanced → Go to CA
   Final Sync (unsafe)** (this warning appears because it's your own
   unpublished script, not because it's unsafe), then **Allow**.
4. A dialog should confirm setup is complete, and a new "State" sheet tab
   will appear.

## 4. Deploy as a Web App

1. Click **Deploy → New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Fill in:
   - **Description**: `CA Final sync v1`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone with the link`
4. Click **Deploy**.
5. Copy the **Web app URL** — it looks like:
   `https://script.google.com/macros/s/AKfycb.../exec`

## 5. Connect the app

1. Open `index.html` (or your hosted copy) in the browser.
2. Go to **Settings → Google Sheets Sync**.
3. Paste the Web App URL and click **Save & Enable Sync**.
4. Send the same `index.html` link/file (or hosted URL) to your friend and
   have them do the same — paste the identical Web App URL into their
   Settings.

Both of you now poll the same Google Sheet every 30 seconds. Whoever logs a
study session pushes an update almost immediately (debounced ~1.5s); the
other friend picks it up on the next poll or by refreshing.

## Notes & limitations

- **Conflict handling**: this is a simple "last write wins" model — the Sheet
  keeps a full history of every snapshot (in the `State` tab, one row per
  save) so nothing is ever truly lost, but two simultaneous edits within the
  same ~30-second window will have the later push win. For two people
  logging their *own* study time, this is rarely an issue in practice.
- **Privacy**: "Anyone with the link" means anyone who has your Web App URL
  can read/write this data. Don't share the URL beyond you and your study
  partner. You can tighten this to specific Google accounts by changing
  "Who has access" to "Only myself" and sharing access via the Apps Script
  project's sharing settings instead, if you want stricter control (this
  requires both friends to be added as editors/viewers on the script).
- **Quota**: Apps Script Web Apps on a free account have daily quotas (URL
  fetch calls, execution time). Two students polling every 30s is nowhere
  close to these limits.
- **Hosting `index.html`**: Apps Script only hosts the sync *backend* here —
  it does not serve your HTML app. Keep running the app the same way you do
  today (opening the file locally, or hosting it on something like GitHub
  Pages / Netlify if you want a stable shareable link instead of emailing a
  file back and forth).

## Reverting to offline-only

Go to **Settings → Google Sheets Sync**, clear the URL field, and save. The
app immediately stops polling and goes back to pure localStorage.
