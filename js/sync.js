// ============================================================================
// SYNC.JS — Optional Google Sheets synchronization.
// Talks to a deployed Google Apps Script Web App (see appsscript.gs).
// GET  {url}            -> returns the full shared state as JSON
// POST {url}             body: JSON state -> saves it as the new shared state
// Polls every 30s and merges remote changes; local edits push immediately.
// ============================================================================

const Sync = (() => {
  let url = null;
  let timer = null;
  let pushTimer = null;

  function configure(newUrl) {
    url = (newUrl || "").trim();
    if (timer) clearInterval(timer);
    if (!url) return;
    pull(); // immediate first sync
    timer = setInterval(pull, 30000);
    Store.subscribe(scheduleDebouncedPush);
  }

  function scheduleDebouncedPush() {
    if (!url) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  }

  function pull() {
    if (!url) return;
    fetch(url, { method: "GET", redirect: "follow" })
      .then((r) => r.json())
      .then((remote) => {
        if (!remote || !remote.subjects) return;
        // Merge: remote wins for logs/mocks/friendProgress (source of truth for collaboration);
        // local wins for anything mid-edit isn't tracked here — simple last-write model.
        const local = Store.get();
        if (JSON.stringify(remote) !== JSON.stringify(local)) {
          Store.importJSON(remote);
          if (window.location.hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
        }
      })
      .catch((e) => console.warn("Sync pull failed", e));
  }

  function push() {
    if (!url) return;
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // text/plain avoids CORS preflight on Apps Script
      body: Store.exportJSON(),
    }).catch((e) => console.warn("Sync push failed", e));
  }

  return { configure, pull, push };
})();
