// ============================================================================
// VIEWS.JS — Renders every screen as an HTML string into #app, then wires
// up event listeners. Simple, dependency-free templating (no virtual DOM;
// the app is small enough that full re-render per navigation is fine).
// ============================================================================

const Views = (() => {
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $all = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function fmt(n) { return (Math.round(n * 10) / 10).toString(); }
  function pct(n) { return Math.max(0, Math.min(100, Math.round(n))) + "%"; }

  function priorityBadge(p) {
    const cls = { "A+": "badge-aplus", A: "badge-a", B: "badge-b", C: "badge-c" }[p] || "badge-c";
    return `<span class="badge ${cls}">${p}</span>`;
  }

  function statusPill(s) {
    const cls = { "Not Started": "pill-idle", "In Progress": "pill-progress", Completed: "pill-done", "Needs Revision": "pill-warn" }[s] || "pill-idle";
    return `<span class="pill ${cls}">${s}</span>`;
  }

  function progressBar(p, color) {
    return `<div class="pbar"><div class="pbar-fill" style="width:${pct(p)};${color ? `background:${color}` : ""}"></div></div>`;
  }

  // =========================================================================
  // DASHBOARD
  // =========================================================================
  function renderDashboard() {
    const friend = Store.activeFriend();
    const st = Store.get();
    const overall = Planner.overallStats(friend);
    const today = Store.todayISO();
    const todayTarget = Planner.todaysTarget(friend);
    const todayActual = Planner.todayLogHours(friend, today);
    const diff = Store.round1(todayActual - todayTarget);
    const daysToExam = Planner.daysRemainingToExam();
    const readiness = Planner.readinessScore(friend);
    const proj = Planner.projectedCompletionDate(friend);
    const avgHrs = Planner.avgDailyHours(friend, 14);
    const f = st.friends[friend];
    const insights = Planner.insights(friend);

    const subjectCards = Object.keys(st.subjects)
      .map((k) => Planner.subjectStats(k, friend))
      .sort((a, b) => a.completion - b.completion);

    const weekLabels = [];
    const weekData = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      weekLabels.push(d.toLocaleDateString(undefined, { weekday: "short" }));
      weekData.push(Planner.todayLogHours(friend, iso));
    }

    const monthLabels = [];
    const monthData = [];
    for (let i = 29; i >= 0; i -= 3) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      monthLabels.push(d.getDate() + "/" + (d.getMonth() + 1));
      let sum = 0;
      for (let j = 0; j < 3; j++) {
        const dj = new Date(d); dj.setDate(dj.getDate() + j);
        sum += Planner.todayLogHours(friend, dj.toISOString().slice(0, 10));
      }
      monthData.push(Store.round1(sum));
    }

    const heatmap = buildHeatmapCells(friend, 84);

    return `
    <div class="view view-dashboard">
      <div class="view-head">
        <div>
          <div class="eyebrow">Command Center</div>
          <h1>Good to see you, ${f.name}</h1>
          <p class="muted">CA Final &middot; Exam on ${st.meta.examDate} &middot; ${daysToExam} days remaining</p>
        </div>
        <div class="friend-toggle">
          <button class="ftab ${friend === "A" ? "active" : ""}" data-friend="A">${st.friends.A.name}</button>
          <button class="ftab ${friend === "B" ? "active" : ""}" data-friend="B">${st.friends.B.name}</button>
        </div>
      </div>

      <div class="card-grid">
        ${statCard("Today's Target", todayTarget + "h", null, "target")}
        ${statCard("Today's Actual", todayActual + "h", null, "actual")}
        ${statCard("Difference", (diff >= 0 ? "+" : "") + diff + "h", diff >= 0 ? "pos" : "neg", "diff")}
        ${statCard("Hours Remaining", overall.remaining + "h", null, "remaining")}
        ${statCard("Overall Completion", overall.completion + "%", null, "completion")}
        ${statCard("Current Streak", f.streak + " day" + (f.streak === 1 ? "" : "s"), f.streak >= 3 ? "pos" : null, "streak")}
        ${statCard("Average Hours/Day", avgHrs + "h", null, "avg")}
        ${statCard("Projected Finish", proj.date, null, "proj")}
        ${statCard("Exam Countdown", daysToExam + " days", daysToExam < 30 ? "neg" : null, "countdown")}
        ${statCard("Readiness Score", readiness.score + "/100", null, "readiness", readiness.band)}
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Weekly Performance</h3></div>
          <div class="chart-box"><canvas id="chart-week"></canvas></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Monthly Performance</h3></div>
          <div class="chart-box"><canvas id="chart-month"></canvas></div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Study Heatmap</h3><span class="muted">Last 12 weeks</span></div>
        <div class="heatmap">${heatmap}</div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Subjects</h3><a href="#/subjects" class="link-btn">View all &rarr;</a></div>
          <div class="subject-list">
            ${subjectCards.map((s) => `
              <a class="subject-row" href="#/subject/${s.subjectKey}">
                <span class="dot" style="background:${s.color}"></span>
                <span class="sname">${s.name}</span>
                ${progressBar(s.completion, s.color)}
                <span class="spct">${s.completion}%</span>
              </a>`).join("")}
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>AI Study Insights</h3></div>
          <ul class="insight-list">
            ${insights.map((i) => `<li>${i}</li>`).join("")}
          </ul>
        </div>
      </div>
    </div>`;
  }

  function statCard(label, value, tone, key, sub) {
    return `<div class="stat-card ${tone ? "tone-" + tone : ""}" data-stat="${key}">
      <div class="stat-label">${label}</div>
      <div class="stat-value">${value}</div>
      ${sub ? `<div class="stat-sub">${sub}</div>` : ""}
    </div>`;
  }

  function buildHeatmapCells(friend, days) {
    const cells = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const hrs = Planner.todayLogHours(friend, iso);
      let level = 0;
      if (hrs > 0) level = 1;
      if (hrs >= 3) level = 2;
      if (hrs >= 6) level = 3;
      if (hrs >= 9) level = 4;
      cells.push(`<span class="heat-cell heat-${level}" title="${iso}: ${hrs}h"></span>`);
    }
    return cells.join("");
  }

  // =========================================================================
  // SUBJECTS LIST
  // =========================================================================
  function renderSubjectsList() {
    const friend = Store.activeFriend();
    const st = Store.get();
    const stats = Object.keys(st.subjects).map((k) => Planner.subjectStats(k, friend));
    return `
    <div class="view">
      <div class="view-head">
        <div><div class="eyebrow">Syllabus</div><h1>Subjects</h1></div>
        <button class="btn-primary" id="btn-add-subject">+ Add Subject</button>
      </div>
      <div class="card-grid card-grid-wide">
        ${stats.map((s) => `
          <a class="subject-card" href="#/subject/${s.subjectKey}" style="--accent:${s.color}">
            <div class="subject-card-top">
              <span class="dot" style="background:${s.color}"></span>
              <span class="sc-code">${st.subjects[s.subjectKey].code}</span>
            </div>
            <h3>${s.name}</h3>
            ${progressBar(s.completion, s.color)}
            <div class="sc-row"><span>${s.completion}% complete</span><span>${s.actTotal}h / ${s.estTotal}h</span></div>
            <div class="sc-row muted-sm"><span>Revision ${s.revisionPct}%</span><span>Questions ${s.qPct}%</span></div>
          </a>`).join("")}
      </div>
    </div>`;
  }

  // =========================================================================
  // SUBJECT DETAIL
  // =========================================================================
  function renderSubjectDetail(subjectKey) {
    const friend = Store.activeFriend();
    const st = Store.get();
    const sub = st.subjects[subjectKey];
    if (!sub) return `<div class="view"><p>Subject not found.</p></div>`;
    const stats = Planner.subjectStats(subjectKey, friend);
    const pace = stats.actTotal > 0 ? stats.actTotal / Math.max(1, Store.logsForFriend(friend).filter(l=>l.subject===subjectKey).length) : 0;

    const chapterRows = stats.chapters
      .slice()
      .sort((a, b) => (sectionOrder(sub, a.section) - sectionOrder(sub, b.section)))
      .map((c) => `
        <tr>
          <td><a href="#/chapter/${c.id}">${c.name}</a><div class="muted-sm">${sectionName(sub, c.section)}</div></td>
          <td>${priorityBadge(c.priority)}</td>
          <td>${c.difficulty}/5</td>
          <td>${c.estHours}h</td>
          <td>${c.actualHours}h</td>
          <td style="min-width:120px">${progressBar(Planner.chapterCompletionPct(c), sub.color)} <span class="muted-sm">${Planner.chapterCompletionPct(c)}%</span></td>
          <td>${statusPill(c.status)}</td>
        </tr>`).join("");

    return `
    <div class="view">
      <div class="breadcrumb"><a href="#/subjects">Subjects</a> / ${sub.name}</div>
      <div class="view-head">
        <div><div class="eyebrow">${sub.code}</div><h1>${sub.name}</h1></div>
        <button class="btn-secondary" id="btn-add-chapter" data-subject="${subjectKey}">+ Add Chapter</button>
      </div>

      <div class="card-grid">
        ${statCard("Overall Completion", stats.completion + "%")}
        ${statCard("Estimated Hours", stats.estTotal + "h")}
        ${statCard("Actual Hours", stats.actTotal + "h")}
        ${statCard("Remaining Hours", stats.remaining + "h")}
        ${statCard("Revision %", stats.revisionPct + "%")}
        ${statCard("Questions Completed", stats.qDone + "/" + stats.qTotal)}
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Chapter Progress</h3></div>
          <div class="chart-box"><canvas id="chart-subject-chapters"></canvas></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Weak vs Strong Chapters</h3></div>
          <div class="two-col-list">
            <div><h4 class="tag-weak">Weak (&lt;40%)</h4>${stats.weak.length ? stats.weak.map((c) => `<a href="#/chapter/${c.id}" class="mini-row">${c.name} <span>${Planner.chapterCompletionPct(c)}%</span></a>`).join("") : '<p class="muted-sm">None — nice work.</p>'}</div>
            <div><h4 class="tag-strong">Strong (&ge;80%)</h4>${stats.strong.length ? stats.strong.map((c) => `<a href="#/chapter/${c.id}" class="mini-row">${c.name} <span>${Planner.chapterCompletionPct(c)}%</span></a>`).join("") : '<p class="muted-sm">None yet.</p>'}</div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Chapters</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Chapter</th><th>Priority</th><th>Difficulty</th><th>Est.</th><th>Actual</th><th>Completion</th><th>Status</th></tr></thead>
            <tbody>${chapterRows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function sectionOrder(sub, sectionId) {
    return sub.sections.findIndex((s) => s.id === sectionId);
  }
  function sectionName(sub, sectionId) {
    const s = sub.sections.find((s) => s.id === sectionId);
    return s ? s.name : "";
  }

  // =========================================================================
  // CHAPTER DETAIL
  // =========================================================================
  function renderChapterDetail(chapterId) {
    const friend = Store.activeFriend();
    const ch = Store.chapterView(chapterId, friend);
    if (!ch) return `<div class="view"><p>Chapter not found.</p></div>`;
    const st = Store.get();
    const sub = st.subjects[ch.subjectKey];
    const compPct = Planner.chapterCompletionPct(ch);
    const logs = Store.logsForFriend(friend).filter((l) => l.chapter === chapterId).sort((a, b) => (a.date < b.date ? 1 : -1));
    const lastStudied = logs[0] ? logs[0].date : "—";

    const qKeys = [
      ["module", "Module"], ["illustrations", "Illustrations"], ["practice", "Practice Qs"], ["pyq", "PYQ"],
      ["rtp", "RTP"], ["mtp", "MTP"], ["compiler", "Compiler"], ["facultyQB", "Faculty QB"], ["caseStudies", "Case Studies"], ["mcq", "MCQs"],
    ];

    return `
    <div class="view">
      <div class="breadcrumb"><a href="#/subjects">Subjects</a> / <a href="#/subject/${ch.subjectKey}">${sub.name}</a> / ${ch.name}</div>
      <div class="view-head">
        <div><div class="eyebrow">${sectionName(sub, ch.section)}</div><h1>${ch.name}</h1></div>
        <div>${priorityBadge(ch.priority)} ${statusPill(ch.status)}</div>
      </div>

      <div class="card-grid">
        ${statCard("Estimated Hours", ch.estHours + "h")}
        ${statCard("Actual Hours", ch.actualHours + "h")}
        ${statCard("Difference", Store.round1(ch.actualHours - ch.estHours) + "h")}
        ${statCard("Completion", compPct + "%")}
        ${statCard("Weightage", ch.weightPct + "%")}
        ${statCard("Last Studied", lastStudied)}
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-head"><h3>Editable Fields</h3></div>
          <form id="chapter-edit-form" class="form-grid">
            <label>Name <input type="text" name="name" value="${escapeAttr(ch.name)}"></label>
            <label>Estimated Hours <input type="number" step="0.5" name="estHours" value="${ch.estHours}"></label>
            <label>Difficulty (1-5) <input type="number" min="1" max="5" name="difficulty" value="${ch.difficulty}"></label>
            <label>Weightage % <input type="number" step="0.5" name="weightPct" value="${ch.weightPct}"></label>
            <label>Confidence (1-5) <input type="number" min="1" max="5" name="confidence" value="${ch.confidence}"></label>
            <label>Status
              <select name="status">
                ${["Not Started", "In Progress", "Completed", "Needs Revision"].map((s) => `<option ${s === ch.status ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </label>
            <label>Target Date <input type="date" name="targetDate" value="${ch.targetDate || ""}"></label>
            <label>Actual Completion Date <input type="date" name="actualCompletionDate" value="${ch.actualCompletionDate || ""}"></label>
            <label class="full">Notes <textarea name="notes" rows="3">${ch.notes || ""}</textarea></label>
            <button class="btn-primary full" type="submit">Save Changes</button>
          </form>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>Revision Progress</h3></div>
          <div class="revision-grid">
            ${["R1", "R2", "R3", "R4", "R5"].map((r) => `
              <label class="rev-check">
                <input type="checkbox" data-rev="${r}" ${ch.revisions[r] ? "checked" : ""}>
                <span>${r}${ch.revisionHours[r] !== undefined ? ` (${ch.revisionHours[r]}h)` : ""}</span>
              </label>`).join("")}
          </div>
          <p class="muted-sm">Next revision: ${nextRevision(ch)}</p>

          <div class="panel-head" style="margin-top:16px"><h3>Question Tracker</h3></div>
          <div class="qtracker">
            ${qKeys.map(([k, label]) => `
              <div class="qrow">
                <span>${label}</span>
                <input type="number" min="0" data-qkey="${k}" data-field="done" value="${ch.questions[k].done}" style="width:60px">
                <span>/</span>
                <input type="number" min="0" data-qkey="${k}" data-field="total" value="${ch.questions[k].total}" style="width:60px">
              </div>`).join("")}
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Study Timeline</h3></div>
        ${logs.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Hours</th><th>Activity</th><th>Productivity</th><th>Remarks</th></tr></thead><tbody>
          ${logs.map((l) => `<tr><td>${l.date}</td><td>${l.hours}h</td><td>${l.activity}</td><td>${l.productivity}/5</td><td>${l.remarks || ""}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="muted-sm">No study sessions logged for this chapter yet.</p>'}
      </div>
    </div>`;
  }

  function nextRevision(ch) {
    const order = ["R1", "R2", "R3", "R4", "R5"];
    for (const r of order) if (!ch.revisions[r]) return r;
    return "All complete";
  }

  function escapeAttr(s) { return (s || "").replace(/"/g, "&quot;"); }

  // =========================================================================
  // STUDY LOG
  // =========================================================================
  function renderLog() {
    const friend = Store.activeFriend();
    const st = Store.get();
    const logs = Store.logsForFriend(friend).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const subjectOptions = Object.keys(st.subjects).map((k) => `<option value="${k}">${st.subjects[k].name}</option>`).join("");

    return `
    <div class="view">
      <div class="view-head"><div><div class="eyebrow">Daily Log</div><h1>Study Sessions</h1></div></div>

      <div class="panel">
        <div class="panel-head"><h3>Log a Session</h3></div>
        <form id="log-form" class="form-grid">
          <label>Date <input type="date" name="date" value="${Store.todayISO()}" required></label>
          <label>Subject <select name="subject" id="log-subject-select" required><option value="">Select…</option>${subjectOptions}</select></label>
          <label>Chapter <select name="chapter" id="log-chapter-select" required><option value="">Select subject first</option></select></label>
          <label>Hours <input type="number" step="0.25" min="0" name="hours" required></label>
          <label>Activity
            <select name="activity">
              ${["Reading", "Lecture", "Question Practice", "Revision", "Mock", "Mistake Analysis"].map((a) => `<option>${a}</option>`).join("")}
            </select>
          </label>
          <label>Productivity (1-5) <input type="number" min="1" max="5" name="productivity" value="3"></label>
          <label>Mood
            <select name="mood">
              ${["great", "good", "neutral", "tired", "stressed"].map((m) => `<option>${m}</option>`).join("")}
            </select>
          </label>
          <label class="full">Remarks <input type="text" name="remarks" placeholder="What did you cover?"></label>
          <label class="full">Mistake Analysis <input type="text" name="mistakes" placeholder="Errors made / lessons learned"></label>
          <button class="btn-primary full" type="submit">Add Session</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Recent Sessions</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Date</th><th>Subject</th><th>Chapter</th><th>Hours</th><th>Activity</th><th>Prod.</th><th>Mood</th><th></th></tr></thead>
            <tbody>
              ${logs.map((l) => {
                const sub = st.subjects[l.subject];
                const ch = sub ? sub.chapters.find((c) => c.id === l.chapter) : null;
                return `<tr>
                  <td>${l.date}</td><td>${sub ? sub.name : l.subject}</td><td>${ch ? ch.name : l.chapter}</td>
                  <td>${l.hours}h</td><td>${l.activity}</td><td>${l.productivity}/5</td><td>${l.mood}</td>
                  <td><button class="icon-btn" data-del-log="${l.id}" title="Delete">&times;</button></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  // =========================================================================
  // CALENDAR
  // =========================================================================
  function renderCalendar(yearMonth) {
    const friend = Store.activeFriend();
    const st = Store.get();
    const now = yearMonth ? new Date(yearMonth + "-01T00:00:00") : new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const first = new Date(year, month, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthLabel = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const prevYM = new Date(year, month - 1, 1).toISOString().slice(0, 7);
    const nextYM = new Date(year, month + 1, 1).toISOString().slice(0, 7);
    const dailyTarget = st.meta.dailyTargetHours[friend] || 8;

    let cells = "";
    for (let i = 0; i < startDay; i++) cells += `<div class="cal-cell cal-empty"></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = new Date(year, month, d).toISOString().slice(0, 10);
      const actual = Planner.todayLogHours(friend, iso);
      const target = dailyTarget + Planner.extraHoursForDate(friend, iso);
      let cls = "cal-none";
      if (iso < Store.todayISO()) {
        if (actual === 0) cls = "cal-missed";
        else if (actual >= target) cls = actual > target ? "cal-ahead" : "cal-target";
        else cls = "cal-behind";
      } else if (iso === Store.todayISO()) {
        cls = actual >= target ? "cal-target" : "cal-today";
      }
      const isVacation = (st.meta.vacationDays || []).includes(iso);
      cells += `<a href="#/calendar-day/${iso}" class="cal-cell ${cls} ${isVacation ? "cal-vacation" : ""}">
        <span class="cal-date">${d}</span>
        ${actual || target ? `<span class="cal-hrs">${actual}h${target ? "/" + Store.round1(target) + "h" : ""}</span>` : ""}
      </a>`;
    }

    return `
    <div class="view">
      <div class="view-head">
        <div><div class="eyebrow">Planning</div><h1>Calendar</h1></div>
        <div class="cal-nav">
          <a class="btn-secondary" href="#/calendar/${prevYM}">&larr;</a>
          <span class="cal-month-label">${monthLabel}</span>
          <a class="btn-secondary" href="#/calendar/${nextYM}">&rarr;</a>
        </div>
      </div>
      <div class="legend-row">
        <span><i class="sw cal-target"></i> Target achieved</span>
        <span><i class="sw cal-ahead"></i> Ahead</span>
        <span><i class="sw cal-behind"></i> Behind</span>
        <span><i class="sw cal-missed"></i> Missed</span>
        <span><i class="sw cal-vacation"></i> Vacation</span>
      </div>
      <div class="cal-grid">
        <div class="cal-dow">Sun</div><div class="cal-dow">Mon</div><div class="cal-dow">Tue</div><div class="cal-dow">Wed</div><div class="cal-dow">Thu</div><div class="cal-dow">Fri</div><div class="cal-dow">Sat</div>
        ${cells}
      </div>
    </div>`;
  }

  function renderCalendarDay(iso) {
    const friend = Store.activeFriend();
    const st = Store.get();
    const logs = Store.logsForFriend(friend).filter((l) => l.date === iso);
    const isVacation = (st.meta.vacationDays || []).includes(iso);
    return `
    <div class="view">
      <div class="breadcrumb"><a href="#/calendar">Calendar</a> / ${iso}</div>
      <div class="view-head"><div><h1>${iso}</h1></div>
        <button class="btn-secondary" id="toggle-vacation" data-date="${iso}">${isVacation ? "Unmark Vacation" : "Mark as Vacation Day"}</button>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Sessions on this day</h3></div>
        ${logs.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Subject</th><th>Chapter</th><th>Hours</th><th>Activity</th><th>Remarks</th></tr></thead><tbody>
          ${logs.map((l) => {
            const sub = st.subjects[l.subject];
            const ch = sub ? sub.chapters.find((c) => c.id === l.chapter) : null;
            return `<tr><td>${sub ? sub.name : l.subject}</td><td>${ch ? ch.name : l.chapter}</td><td>${l.hours}h</td><td>${l.activity}</td><td>${l.remarks || ""}</td></tr>`;
          }).join("")}
        </tbody></table></div>` : '<p class="muted-sm">No sessions logged. <a href="#/log">Log one now</a>.</p>'}
      </div>
    </div>`;
  }

  // =========================================================================
  // MOCKS
  // =========================================================================
  function renderMocks() {
    const friend = Store.activeFriend();
    const st = Store.get();
    const subjectOptions = Object.keys(st.subjects).map((k) => `<option value="${k}">${st.subjects[k].name}</option>`).join("");

    let sections = "";
    Object.keys(st.subjects).forEach((subKey) => {
      const sub = st.subjects[subKey];
      const mocks = (st.mocks[subKey] || []).filter((m) => m.friend === friend);
      if (!mocks.length) return;
      const avg = Store.round1(mocks.reduce((s, m) => s + m.marks, 0) / mocks.length);
      const high = Math.max(...mocks.map((m) => m.marks));
      const low = Math.min(...mocks.map((m) => m.marks));
      sections += `
      <div class="panel">
        <div class="panel-head"><h3>${sub.name}</h3><span class="muted-sm">Avg ${avg} &middot; High ${high} &middot; Low ${low}</span></div>
        <div class="chart-box small"><canvas id="chart-mock-${subKey}"></canvas></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Mock</th><th>Date</th><th>Marks</th><th>Time</th><th>Weak Chapters</th><th>Notes</th><th></th></tr></thead>
            <tbody>${mocks.map((m) => `<tr>
              <td>${m.label}</td><td>${m.date}</td><td>${m.marks}/${m.maxMarks}</td><td>${m.timeTaken || "—"}</td>
              <td>${m.weakChapters || "—"}</td><td>${m.notes || "—"}</td>
              <td><button class="icon-btn" data-del-mock="${subKey}|${m.id}">&times;</button></td>
            </tr>`).join("")}</tbody>
          </table>
        </div>
      </div>`;
    });

    return `
    <div class="view">
      <div class="view-head"><div><div class="eyebrow">Mock Tests</div><h1>Mock Test Tracker</h1></div></div>
      <div class="panel">
        <div class="panel-head"><h3>Add Mock Result</h3></div>
        <form id="mock-form" class="form-grid">
          <label>Subject <select name="subject" required><option value="">Select…</option>${subjectOptions}</select></label>
          <label>Mock Label <input type="text" name="label" placeholder="Mock 1" required></label>
          <label>Date <input type="date" name="date" value="${Store.todayISO()}"></label>
          <label>Marks <input type="number" name="marks" min="0" required></label>
          <label>Max Marks <input type="number" name="maxMarks" value="100" required></label>
          <label>Target Marks <input type="number" name="targetMarks"></label>
          <label>Time Taken <input type="text" name="timeTaken" placeholder="e.g. 3h 10m"></label>
          <label class="full">Weak Chapters <input type="text" name="weakChapters" placeholder="Comma separated"></label>
          <label class="full">Mistake Notes <textarea name="notes" rows="2"></textarea></label>
          <button class="btn-primary full" type="submit">Save Mock Result</button>
        </form>
      </div>
      ${sections || '<p class="muted-sm">No mock results logged yet.</p>'}
    </div>`;
  }

  // =========================================================================
  // COMPARE / LEADERBOARD
  // =========================================================================
  function renderCompare() {
    const st = Store.get();
    const a = compareStats("A");
    const b = compareStats("B");
    const rows = [
      ["Hours Studied", a.hours, b.hours],
      ["Overall Completion %", a.completion, b.completion],
      ["Revision %", a.revision, b.revision],
      ["Questions Solved", a.questions, b.questions],
      ["Mocks Taken", a.mockCount, b.mockCount],
      ["Avg Mock Score", a.mockAvg, b.mockAvg],
      ["Current Streak", a.streak, b.streak],
      ["Readiness Score", a.readiness, b.readiness],
    ];
    let scoreA = 0, scoreB = 0;
    rows.forEach((r) => { if (r[1] > r[2]) scoreA++; else if (r[2] > r[1]) scoreB++; });

    return `
    <div class="view">
      <div class="view-head"><div><div class="eyebrow">Friendly Competition</div><h1>Compare & Leaderboard</h1></div></div>

      <div class="grid-2">
        <div class="leader-card ${scoreA >= scoreB ? "leader-win" : ""}">
          <div class="leader-name">${st.friends.A.name}</div>
          <div class="leader-score">${scoreA} categories led</div>
        </div>
        <div class="leader-card ${scoreB > scoreA ? "leader-win" : ""}">
          <div class="leader-name">${st.friends.B.name}</div>
          <div class="leader-score">${scoreB} categories led</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Head to Head</h3></div>
        <div class="table-wrap">
          <table class="data-table compare-table">
            <thead><tr><th>Metric</th><th>${st.friends.A.name}</th><th></th><th>${st.friends.B.name}</th></tr></thead>
            <tbody>
              ${rows.map((r) => `<tr>
                <td>${r[0]}</td>
                <td class="${r[1] > r[2] ? "cell-win" : ""}">${r[1]}</td>
                <td>${progressBar(r[1] + r[2] ? (r[1] / (r[1] + r[2])) * 100 : 50)}</td>
                <td class="${r[2] > r[1] ? "cell-win" : ""}">${r[2]}</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Completion by Subject</h3></div>
        <div class="chart-box"><canvas id="chart-compare-subjects"></canvas></div>
      </div>
    </div>`;
  }

  function compareStats(friend) {
    const st = Store.get();
    const overall = Planner.overallStats(friend);
    const all = Store.allChaptersView(friend);
    const revSlots = all.length * 4;
    const revDone = all.reduce((s, c) => s + ["R1", "R2", "R3", "R4"].filter((r) => c.revisions[r]).length, 0);
    const qDone = all.reduce((s, c) => s + Object.values(c.questions).reduce((a, q) => a + q.done, 0), 0);
    const mocks = Object.values(st.mocks).flat().filter((m) => m.friend === friend);
    const mockAvg = mocks.length ? Store.round1(mocks.reduce((s, m) => s + m.marks, 0) / mocks.length) : 0;
    const readiness = Planner.readinessScore(friend);
    return {
      hours: overall.actTotal, completion: overall.completion,
      revision: revSlots ? Math.round((revDone / revSlots) * 100) : 0,
      questions: qDone, mockCount: mocks.length, mockAvg,
      streak: st.friends[friend].streak, readiness: readiness.score,
    };
  }

  // =========================================================================
  // ANALYTICS
  // =========================================================================
  function renderAnalytics() {
    const friend = Store.activeFriend();
    const st = Store.get();
    return `
    <div class="view">
      <div class="view-head"><div><div class="eyebrow">Deep Dive</div><h1>Analytics</h1></div></div>
      <div class="grid-2">
        <div class="panel"><div class="panel-head"><h3>Subject Time Distribution</h3></div><div class="chart-box"><canvas id="chart-pie-subjects"></canvas></div></div>
        <div class="panel"><div class="panel-head"><h3>Study Categories</h3></div><div class="chart-box"><canvas id="chart-pie-activities"></canvas></div></div>
      </div>
      <div class="grid-2">
        <div class="panel"><div class="panel-head"><h3>Readiness Radar</h3></div><div class="chart-box"><canvas id="chart-radar"></canvas></div></div>
        <div class="panel"><div class="panel-head"><h3>Consistency (Daily Hours, last 30 days)</h3></div><div class="chart-box"><canvas id="chart-consistency"></canvas></div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Burn-down: Hours Remaining vs Ideal Pace</h3></div>
        <div class="chart-box"><canvas id="chart-burndown"></canvas></div>
      </div>
    </div>`;
  }

  // =========================================================================
  // SETTINGS
  // =========================================================================
  function renderSettings() {
    const st = Store.get();
    return `
    <div class="view">
      <div class="view-head"><div><div class="eyebrow">Configuration</div><h1>Settings</h1></div></div>

      <div class="panel">
        <div class="panel-head"><h3>Friends</h3></div>
        <form id="friends-form" class="form-grid">
          <label>Friend A Name <input type="text" name="nameA" value="${escapeAttr(st.friends.A.name)}"></label>
          <label>Friend B Name <input type="text" name="nameB" value="${escapeAttr(st.friends.B.name)}"></label>
          <button class="btn-primary full" type="submit">Save Names</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Exam & Plan Dates</h3></div>
        <form id="dates-form" class="form-grid">
          <label>Plan Start <input type="date" name="planStart" value="${st.meta.planStart}"></label>
          <label>Core Prep Start <input type="date" name="corePrepStart" value="${st.meta.corePrepStart}"></label>
          <label>Exam Date <input type="date" name="examDate" value="${st.meta.examDate}"></label>
          <label>Daily Target Hours (${Store.activeFriend()}) <input type="number" step="0.5" name="dailyTarget" value="${st.meta.dailyTargetHours[Store.activeFriend()]}"></label>
          <button class="btn-primary full" type="submit">Save Dates</button>
        </form>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Dynamic Backlog Redistribution</h3></div>
        <p class="muted-sm">If today's actual hours fell short of target, redistribute the backlog across future days.</p>
        <form id="redist-form" class="form-grid">
          <label>Backlog Hours <input type="number" step="0.25" name="backlog" value="${Math.max(0, Store.round1(Planner.todaysTarget() - Planner.todayLogHours()))}"></label>
          <label>Redistribution Mode
            <select name="mode">
              <option value="next3">Spread over next 3 study days</option>
              <option value="nextWeek">Spread over next week</option>
              <option value="weekends">Weekends only</option>
              <option value="buffer">Buffer days only</option>
              <option value="tillExam">Till exam</option>
            </select>
          </label>
          <button class="btn-primary full" type="submit">Redistribute</button>
        </form>
        ${st.meta.redistributionLog.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Date Logged</th><th>Backlog</th><th>Mode</th><th>Extra/Day</th></tr></thead><tbody>
          ${st.meta.redistributionLog.slice().reverse().slice(0,10).map((r) => `<tr><td>${r.date}</td><td>${r.backlogHours}h</td><td>${r.mode}</td><td>${r.perDayExtra}h</td></tr>`).join("")}
        </tbody></table></div>` : ""}
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Vacation & Buffer Days</h3></div>
        <form id="vacation-form" class="form-grid">
          <label>Add Vacation Day <input type="date" name="vacationDate"></label>
          <label>Add Buffer Day <input type="date" name="bufferDate"></label>
          <button class="btn-secondary full" type="submit">Add</button>
        </form>
        <div class="tag-row">${(st.meta.vacationDays || []).map((d) => `<span class="tag">${d} <button data-rm-vac="${d}">&times;</button></span>`).join("") || '<span class="muted-sm">No vacation days set.</span>'}</div>
        <div class="tag-row">${(st.meta.bufferDays || []).map((d) => `<span class="tag tag-buffer">${d} <button data-rm-buf="${d}">&times;</button></span>`).join("") || '<span class="muted-sm">No buffer days set.</span>'}</div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Subject Management</h3></div>
        <div class="tag-row">
          ${Object.keys(st.subjects).map((k) => `<span class="tag">${st.subjects[k].name} <button data-del-subject="${k}">&times;</button></span>`).join("")}
        </div>
        <button class="btn-secondary" id="btn-add-subject-settings" style="margin-top:10px">+ Add Subject</button>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Data</h3></div>
        <div class="btn-row">
          <button class="btn-secondary" id="btn-export-json">Export JSON</button>
          <button class="btn-secondary" id="btn-import-json">Import JSON</button>
          <button class="btn-secondary" id="btn-export-xlsx">Export Excel</button>
          <button class="btn-secondary" id="btn-import-xlsx">Import Excel</button>
          <button class="btn-danger" id="btn-reset">Reset All Data</button>
        </div>
        <input type="file" id="file-import-json" accept=".json" style="display:none">
        <input type="file" id="file-import-xlsx" accept=".xlsx" style="display:none">
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Google Sheets Sync</h3></div>
        <p class="muted-sm">Paste your deployed Apps Script Web App URL to sync with Friend A/B in real time. See <code>DEPLOYMENT.md</code> for setup steps.</p>
        <form id="sync-form" class="form-grid">
          <label class="full">Web App URL <input type="url" name="syncUrl" value="${localStorage.getItem("cafinal_sync_url") || ""}" placeholder="https://script.google.com/macros/s/…/exec"></label>
          <button class="btn-primary full" type="submit">Save & Enable Sync</button>
        </form>
        <p class="muted-sm" id="sync-status">${localStorage.getItem("cafinal_sync_url") ? "Sync configured — polling every 30s." : "Not configured — app runs fully offline via localStorage."}</p>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Appearance</h3></div>
        <div class="btn-row">
          <button class="btn-secondary" id="btn-theme-dark">Dark Mode</button>
          <button class="btn-secondary" id="btn-theme-light">Light Mode</button>
        </div>
      </div>
    </div>`;
  }

  return {
    renderDashboard, renderSubjectsList, renderSubjectDetail, renderChapterDetail,
    renderLog, renderCalendar, renderCalendarDay, renderMocks, renderCompare,
    renderAnalytics, renderSettings, buildHeatmapCells, statCard, progressBar,
  };
})();
