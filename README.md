# CA Final Command Center

A study management system for CA Final, built from your Excel plan, the
official ICAI syllabus, and the ICAI weightage document. Runs entirely in
the browser — no build step, no backend required.

## Quick start

1. Unzip everything into one folder (keep the folder structure — `js/`,
   `css/`, `index.html` need to stay together).
2. Open `index.html` in Chrome/Edge/Firefox.
3. That's it. Your plan is pre-loaded from the source documents; every field
   is editable from there.

Optional: connect Google Sheets sync so two friends can share one link —
see `DEPLOYMENT.md`.

## What's in the box

```
index.html          Shell + navigation
css/style.css        Full design system (dark/light, "ledger terminal" theme)
js/data.js           Seed data: syllabus hierarchy + hours, generated from
                      your Book1.xlsx, SYLLABUS.pdf and WEIGHTAGE.pdf
js/store.js           State management + localStorage persistence + CRUD
js/planner.js          Completion %, readiness score, projections,
                      backlog redistribution, AI-style insights
js/charts.js           Chart.js wrappers (bar/line/pie/radar/burn-down)
js/views.js            Screen templates (dashboard, subjects, chapters,
                      log, calendar, mocks, compare, analytics, settings)
js/modals.js           Add Subject / Add Chapter dialogs
js/sync.js              Optional Google Sheets sync client
js/main.js               Router + event wiring + import/export
appsscript.gs         Google Apps Script backend for Sheets sync
DEPLOYMENT.md          Step-by-step sync setup
```

## Where the data came from

- **Book1.xlsx** gave the total hours per subject (lecture + self-study) and
  four revision rounds (R1–R4), plus your plan-start date (**7 Jul 2026**)
  and target exam date (**20 Apr 2027**) — both are editable in Settings.
- **SYLLABUS.pdf** gave the chapter/topic breakdown for all six papers.
- **WEIGHTAGE.pdf** gave the section-wise ICAI weightage ranges, which the
  app uses (with chapter difficulty) to auto-assign a priority (A+/A/B/C)
  to every chapter. You can override any of it.

Hours are allocated to chapters proportionally to each chapter's share of
its subject's ICAI weightage — an estimate to start you off, editable per
chapter at any time.

## Core features included in this build

- **Full syllabus hierarchy** — Group → Subject → Section → Chapter → Topic
  — for all 6 CA Final papers, nothing flattened.
- **Dynamic, fully editable plan** — add/edit/delete subjects and chapters,
  change hours/priority/dates any time; nothing is hardcoded.
- **Dashboard** with today's target/actual/difference, hours remaining,
  overall completion, streak, average pace, projected finish date, exam
  countdown, and a 0–100 readiness score (weighted: hours 20%, revision
  25%, questions 20%, mocks 15%, PYQ 10%, confidence 10%).
- **Subject and chapter drill-downs** with per-chapter revision tracking
  (R1–R5), a 10-category question tracker (Module, Illustrations, Practice,
  PYQ, RTP, MTP, Compiler, Faculty QB, Case Studies, MCQs), notes,
  confidence, status, and target/actual dates.
- **Daily study log** — date, subject, chapter, hours, activity type
  (Reading/Lecture/Question Practice/Revision/Mock/Mistake Analysis),
  productivity rating, mood, remarks — rolls up into every stat
  automatically.
- **Dynamic backlog redistribution** — when you fall short of a day's
  target, redistribute the gap across the next 3 study days, the next week,
  weekends only, buffer days, or till the exam.
- **Two independent friend profiles** sharing one syllabus, with a
  head-to-head comparison view and a simple leaderboard.
- **Calendar** with color-coded days (target hit / ahead / behind / missed /
  vacation) and a GitHub-style study heatmap.
- **Mock test tracker** per subject with a marks trend chart, average/high/
  low, weak chapters and mistake notes.
- **Analytics**: subject time distribution, activity-category breakdown,
  readiness radar, 30-day consistency chart, burn-down chart.
- **Rule-based "AI" insights** — flags the subject falling behind, compares
  projected finish date to the exam date, flags revision imbalance across
  subjects, and reports the readiness band.
- **Export/import** as JSON (full fidelity) and Excel (chapter hours).
- **Dark/light mode**, responsive layout, autosave to localStorage.
- **Optional Google Sheets sync** so two friends can share one link.

## Honest scope notes

This is a large brief — effectively a small SaaS product. A few things were
intentionally simplified so the first version is genuinely solid rather than
half-built everywhere:

- **Redistribution is date-bucketed, not chapter-by-chapter.** It spreads
  backlog hours evenly across the chosen future days rather than
  re-sequencing which specific chapter moves where. You still choose what to
  study each day; the app tells you how many *extra* hours today's shortfall
  adds to upcoming days.
- **Sync is "last write wins," not full operational-transform merging** —
  fine for two people logging their own sessions, described in
  `DEPLOYMENT.md`.
- **Split/merge chapters and moving chapters between subjects** aren't
  separate dedicated tools yet — you can achieve the same result today via
  edit/add/delete (e.g. delete a chapter and re-add its content split into
  two), but there's no one-click "split this chapter" button yet.
- **Holiday Mode** is not a separate toggle yet — use vacation days (in
  Settings) for the same effect: they show up on the calendar and can be
  reasoned about, but don't yet auto-push every future target out by a day.

None of this is hidden behind placeholder code — everything listed as
"included" above is fully wired and working. If you want any of the "scope
notes" items built out further, tell me which one and I'll build it into
this same codebase next.

## Browser support

Tested logic against modern evergreen browsers (Chrome, Edge, Firefox,
Safari). No IE11 support. Requires JavaScript enabled and localStorage
available (private/incognito windows generally still support this, but
some strict privacy modes may block it).
