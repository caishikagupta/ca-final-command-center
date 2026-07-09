// ============================================================================
// MAIN.JS — Router + global event delegation + modals + chart hookups +
// import/export + Google Sheets sync polling.
// ============================================================================

(function () {
  const app = document.getElementById("app");
  const navLinks = document.querySelectorAll("[data-nav]");

  function route() {
    const hash = location.hash.replace(/^#\//, "") || "dashboard";
    const parts = hash.split("/");
    let html = "";
    switch (parts[0]) {
      case "dashboard": html = Views.renderDashboard(); break;
      case "subjects": html = Views.renderSubjectsList(); break;
      case "subject": html = Views.renderSubjectDetail(parts[1]); break;
      case "chapter": html = Views.renderChapterDetail(parts[1]); break;
      case "log": html = Views.renderLog(); break;
      case "calendar": html = Views.renderCalendar(parts[1]); break;
      case "calendar-day": html = Views.renderCalendarDay(parts[1]); break;
      case "mocks": html = Views.renderMocks(); break;
      case "compare": html = Views.renderCompare(); break;
      case "analytics": html = Views.renderAnalytics(); break;
      case "settings": html = Views.renderSettings(); break;
      default: html = Views.renderDashboard();
    }
    app.innerHTML = html;
    highlightNav(parts[0]);
    afterRender(parts);
    window.scrollTo(0, 0);
  }

  function highlightNav(key) {
    navLinks.forEach((a) => a.classList.toggle("active", a.dataset.nav === key));
  }

  // -------------------------------------------------------------------------
  function afterRender(parts) {
    const view = parts[0];
    if (view === "dashboard") {
      const friend = Store.activeFriend();
      const weekLabels = [], weekData = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        weekLabels.push(d.toLocaleDateString(undefined, { weekday: "short" }));
        weekData.push(Planner.todayLogHours(friend, d.toISOString().slice(0, 10)));
      }
      Charts.barChart("chart-week", weekLabels, weekData, { label: "Hours" });

      const monthLabels = [], monthData = [];
      for (let i = 29; i >= 0; i -= 3) {
        const d = new Date(); d.setDate(d.getDate() - i);
        monthLabels.push(d.getDate() + "/" + (d.getMonth() + 1));
        let sum = 0;
        for (let j = 0; j < 3; j++) {
          const dj = new Date(d); dj.setDate(dj.getDate() + j);
          sum += Planner.todayLogHours(friend, dj.toISOString().slice(0, 10));
        }
        monthData.push(Store.round1(sum));
      }
      Charts.lineChart("chart-month", monthLabels, monthData, { label: "Hours", color: "#5c9dff" });
    }

    if (view === "subject") {
      const friend = Store.activeFriend();
      const stats = Planner.subjectStats(parts[1], friend);
      const labels = stats.chapters.map((c) => c.name.length > 16 ? c.name.slice(0, 14) + "…" : c.name);
      const data = stats.chapters.map((c) => Planner.chapterCompletionPct(c));
      Charts.barChart("chart-subject-chapters", labels, data, { colors: stats.color, thin: true });
    }

    if (view === "mocks") {
      const st = Store.get();
      const friend = Store.activeFriend();
      Object.keys(st.subjects).forEach((subKey) => {
        const mocks = (st.mocks[subKey] || []).filter((m) => m.friend === friend);
        if (!mocks.length) return;
        Charts.lineChart(`chart-mock-${subKey}`, mocks.map((m) => m.label), mocks.map((m) => m.marks), { label: "Marks", color: st.subjects[subKey].color });
      });
    }

    if (view === "compare") {
      const st = Store.get();
      const labels = Object.keys(st.subjects).map((k) => st.subjects[k].name);
      const dataA = Object.keys(st.subjects).map((k) => Planner.subjectStats(k, "A").completion);
      const dataB = Object.keys(st.subjects).map((k) => Planner.subjectStats(k, "B").completion);
      Charts.multiBarChart("chart-compare-subjects", labels, [
        { label: st.friends.A.name, data: dataA, color: "#00d68f" },
        { label: st.friends.B.name, data: dataB, color: "#5c9dff" },
      ]);
    }

    if (view === "analytics") {
      renderAnalyticsCharts();
    }

    wireCommon();
    wireViewSpecific(view, parts);
  }

  function renderAnalyticsCharts() {
    const friend = Store.activeFriend();
    const st = Store.get();
    const subjectKeys = Object.keys(st.subjects);
    const hoursBySubject = subjectKeys.map((k) => Planner.subjectStats(k, friend).actTotal);
    Charts.pieChart("chart-pie-subjects", subjectKeys.map((k) => st.subjects[k].name), hoursBySubject, subjectKeys.map((k) => st.subjects[k].color));

    const activities = ["Reading", "Lecture", "Question Practice", "Revision", "Mock", "Mistake Analysis"];
    const logs = Store.logsForFriend(friend);
    const actData = activities.map((a) => Store.round1(logs.filter((l) => l.activity === a).reduce((s, l) => s + Number(l.hours || 0), 0)));
    Charts.pieChart("chart-pie-activities", activities, actData, ["#00d68f", "#5c9dff", "#ffb020", "#c792ea", "#ff5c5c", "#5ec9c9"]);

    const readiness = Planner.readinessScore(friend);
    Charts.radarChart("chart-radar", ["Hours", "Revision", "Questions", "Mocks", "PYQ", "Confidence"], [
      { label: st.friends[friend].name, data: [readiness.parts.hoursPct, readiness.parts.revPct, readiness.parts.qPct, readiness.parts.mockPct, readiness.parts.pyqPct, readiness.parts.confPct], color: "#00d68f" },
    ]);

    const labels = [], data = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      labels.push(d.getDate() + "/" + (d.getMonth() + 1));
      data.push(Planner.todayLogHours(friend, d.toISOString().slice(0, 10)));
    }
    Charts.lineChart("chart-consistency", labels, data, { label: "Hours", color: "#ffb020" });

    const overall = Planner.overallStats(friend);
    const daysToExam = Planner.daysRemainingToExam();
    const idealLabels = [], idealData = [], actualData = [];
    const totalEst = overall.estTotal;
    const startRemaining = overall.remaining + 0.0001;
    const steps = Math.min(20, Math.max(5, daysToExam));
    for (let i = 0; i <= steps; i++) {
      idealLabels.push("D+" + i);
      idealData.push(Store.round1(Math.max(0, overall.remaining - (overall.remaining / steps) * i)));
    }
    actualData.push(overall.remaining);
    Charts.burnChart("chart-burndown", idealLabels, idealData, [overall.remaining].concat(new Array(steps).fill(null)));
  }

  // -------------------------------------------------------------------------
  function wireCommon() {
    document.querySelectorAll(".ftab").forEach((btn) => {
      btn.addEventListener("click", () => { Store.setActiveFriend(btn.dataset.friend); route(); });
    });
  }

  function wireViewSpecific(view, parts) {
    if (view === "subjects" || view === "settings") {
      const addBtn = document.getElementById("btn-add-subject") || document.getElementById("btn-add-subject-settings");
      if (addBtn) addBtn.addEventListener("click", () => Modals.addSubject(route));
      document.querySelectorAll("[data-del-subject]").forEach((b) => b.addEventListener("click", () => {
        if (confirm("Delete this subject and all its chapters?")) { Store.deleteSubject(b.dataset.delSubject); route(); }
      }));
    }

    if (view === "subject") {
      const addChBtn = document.getElementById("btn-add-chapter");
      if (addChBtn) addChBtn.addEventListener("click", () => Modals.addChapter(addChBtn.dataset.subject, route));
    }

    if (view === "chapter") {
      const chId = parts[1];
      const form = document.getElementById("chapter-edit-form");
      if (form) form.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        Store.updateChapterDef(chId, {
          name: fd.get("name"), estHours: parseFloat(fd.get("estHours")) || 0,
          difficulty: parseInt(fd.get("difficulty")) || 3, weightPct: parseFloat(fd.get("weightPct")) || 0,
        });
        Store.updateChapterProgress(chId, null, {
          confidence: parseInt(fd.get("confidence")) || 3, status: fd.get("status"),
          targetDate: fd.get("targetDate") || null, actualCompletionDate: fd.get("actualCompletionDate") || null,
          notes: fd.get("notes"),
        });
        route();
      });
      document.querySelectorAll("[data-rev]").forEach((cb) => cb.addEventListener("change", () => {
        const ch = Store.chapterView(chId);
        ch.revisions[cb.dataset.rev] = cb.checked;
        Store.updateChapterProgress(chId, null, { revisions: ch.revisions });
        route();
      }));
      document.querySelectorAll("[data-qkey]").forEach((inp) => inp.addEventListener("change", () => {
        const ch = Store.chapterView(chId);
        ch.questions[inp.dataset.qkey][inp.dataset.field] = parseInt(inp.value) || 0;
        Store.updateChapterProgress(chId, null, { questions: ch.questions });
      }));
    }

    if (view === "log") {
      const subSel = document.getElementById("log-subject-select");
      const chSel = document.getElementById("log-chapter-select");
      if (subSel) subSel.addEventListener("change", () => {
        const st = Store.get();
        const sub = st.subjects[subSel.value];
        chSel.innerHTML = sub ? sub.chapters.map((c) => `<option value="${c.id}">${c.name}</option>`).join("") : '<option value="">Select subject first</option>';
      });
      const form = document.getElementById("log-form");
      if (form) form.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        Store.addLog({
          date: fd.get("date"), subject: fd.get("subject"), chapter: fd.get("chapter"),
          hours: parseFloat(fd.get("hours")) || 0, activity: fd.get("activity"),
          productivity: parseInt(fd.get("productivity")) || 3, mood: fd.get("mood"),
          remarks: fd.get("remarks"), mistakes: fd.get("mistakes"),
        });
        route();
      });
      document.querySelectorAll("[data-del-log]").forEach((b) => b.addEventListener("click", () => { Store.deleteLog(b.dataset.delLog); route(); }));
    }

    if (view === "calendar-day") {
      const btn = document.getElementById("toggle-vacation");
      if (btn) btn.addEventListener("click", () => {
        const st = Store.get();
        const d = btn.dataset.date;
        const idx = st.meta.vacationDays.indexOf(d);
        if (idx === -1) st.meta.vacationDays.push(d); else st.meta.vacationDays.splice(idx, 1);
        Store.save(); route();
      });
    }

    if (view === "mocks") {
      const form = document.getElementById("mock-form");
      if (form) form.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        Store.addMock(fd.get("subject"), {
          label: fd.get("label"), date: fd.get("date"), marks: parseFloat(fd.get("marks")) || 0,
          maxMarks: parseFloat(fd.get("maxMarks")) || 100, targetMarks: parseFloat(fd.get("targetMarks")) || null,
          timeTaken: fd.get("timeTaken"), weakChapters: fd.get("weakChapters"), notes: fd.get("notes"),
        });
        route();
      });
      document.querySelectorAll("[data-del-mock]").forEach((b) => b.addEventListener("click", () => {
        const [subKey, id] = b.dataset.delMock.split("|");
        Store.deleteMock(subKey, id); route();
      }));
    }

    if (view === "settings") {
      wireSettings();
    }
  }

  function wireSettings() {
    const friendsForm = document.getElementById("friends-form");
    if (friendsForm) friendsForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(friendsForm);
      const st = Store.get();
      st.friends.A.name = fd.get("nameA") || "Friend A";
      st.friends.B.name = fd.get("nameB") || "Friend B";
      Store.save(); route();
    });

    const datesForm = document.getElementById("dates-form");
    if (datesForm) datesForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(datesForm);
      const st = Store.get();
      st.meta.planStart = fd.get("planStart");
      st.meta.corePrepStart = fd.get("corePrepStart");
      st.meta.examDate = fd.get("examDate");
      st.meta.dailyTargetHours[Store.activeFriend()] = parseFloat(fd.get("dailyTarget")) || 8;
      Store.save(); route();
    });

    const redistForm = document.getElementById("redist-form");
    if (redistForm) redistForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(redistForm);
      const backlog = parseFloat(fd.get("backlog")) || 0;
      if (backlog <= 0) { alert("No backlog to redistribute."); return; }
      const result = Planner.redistributeBacklog(Store.activeFriend(), backlog, fd.get("mode"));
      alert(`Redistributed ${backlog}h as +${result.perDayExtra}h/day across ${result.dates.length} day(s).`);
      route();
    });

    const vacForm = document.getElementById("vacation-form");
    if (vacForm) vacForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(vacForm);
      const st = Store.get();
      if (fd.get("vacationDate")) st.meta.vacationDays = Array.from(new Set([...(st.meta.vacationDays || []), fd.get("vacationDate")]));
      if (fd.get("bufferDate")) st.meta.bufferDays = Array.from(new Set([...(st.meta.bufferDays || []), fd.get("bufferDate")]));
      Store.save(); route();
    });
    document.querySelectorAll("[data-rm-vac]").forEach((b) => b.addEventListener("click", () => {
      const st = Store.get();
      st.meta.vacationDays = st.meta.vacationDays.filter((d) => d !== b.dataset.rmVac);
      Store.save(); route();
    }));
    document.querySelectorAll("[data-rm-buf]").forEach((b) => b.addEventListener("click", () => {
      const st = Store.get();
      st.meta.bufferDays = st.meta.bufferDays.filter((d) => d !== b.dataset.rmBuf);
      Store.save(); route();
    }));

    const addSubBtn = document.getElementById("btn-add-subject-settings");
    if (addSubBtn) addSubBtn.addEventListener("click", () => Modals.addSubject(route));

    const exportJsonBtn = document.getElementById("btn-export-json");
    if (exportJsonBtn) exportJsonBtn.addEventListener("click", () => downloadText("ca-final-plan.json", Store.exportJSON()));

    const importJsonBtn = document.getElementById("btn-import-json");
    const fileJson = document.getElementById("file-import-json");
    if (importJsonBtn) importJsonBtn.addEventListener("click", () => fileJson.click());
    if (fileJson) fileJson.addEventListener("change", () => {
      const file = fileJson.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { if (Store.importJSON(reader.result)) route(); else alert("Invalid JSON file."); };
      reader.readAsText(file);
    });

    const exportXlsxBtn = document.getElementById("btn-export-xlsx");
    if (exportXlsxBtn) exportXlsxBtn.addEventListener("click", exportXlsx);

    const importXlsxBtn = document.getElementById("btn-import-xlsx");
    const fileXlsx = document.getElementById("file-import-xlsx");
    if (importXlsxBtn) importXlsxBtn.addEventListener("click", () => fileXlsx.click());
    if (fileXlsx) fileXlsx.addEventListener("change", () => {
      const file = fileXlsx.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => importXlsx(reader.result);
      reader.readAsArrayBuffer(file);
    });

    const resetBtn = document.getElementById("btn-reset");
    if (resetBtn) resetBtn.addEventListener("click", () => { if (confirm("This wipes all local data. Continue?")) { Store.resetAll(); route(); } });

    const syncForm = document.getElementById("sync-form");
    if (syncForm) syncForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const url = new FormData(syncForm).get("syncUrl");
      localStorage.setItem("cafinal_sync_url", url);
      Sync.configure(url);
      document.getElementById("sync-status").textContent = url ? "Sync configured — polling every 30s." : "Not configured.";
    });

    const darkBtn = document.getElementById("btn-theme-dark");
    const lightBtn = document.getElementById("btn-theme-light");
    if (darkBtn) darkBtn.addEventListener("click", () => setTheme("dark"));
    if (lightBtn) lightBtn.addEventListener("click", () => setTheme("light"));
  }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    URL.revokeObjectURL(a.href);
  }

  function exportXlsx() {
    const st = Store.get();
    const rows = [];
    Object.keys(st.subjects).forEach((subKey) => {
      const sub = st.subjects[subKey];
      sub.chapters.forEach((c) => {
        const progA = st.friendProgress.A[c.id] || {};
        const progB = st.friendProgress.B[c.id] || {};
        rows.push({
          Subject: sub.name, Chapter: c.name, Section: c.section, Priority: c.priority,
          Difficulty: c.difficulty, Weightage: c.weightPct, EstHours: c.estHours,
          "ActualHours_A": progA.actualHours || 0, "Status_A": progA.status || "", 
          "ActualHours_B": progB.actualHours || 0, "Status_B": progB.status || "",
        });
      });
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Study Plan");
    XLSX.writeFile(wb, "ca-final-plan.xlsx");
  }

  function importXlsx(arrayBuffer) {
    try {
      const wb = XLSX.read(arrayBuffer, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws);
      let updated = 0;
      rows.forEach((r) => {
        const st = Store.get();
        Object.keys(st.subjects).forEach((subKey) => {
          const ch = st.subjects[subKey].chapters.find((c) => c.name === r.Chapter);
          if (ch && r.EstHours) { ch.estHours = parseFloat(r.EstHours); updated++; }
        });
      });
      Store.save();
      alert(`Imported. Updated ${updated} chapter(s). Note: only estimated hours are re-imported by name match to avoid overwriting live progress.`);
      route();
    } catch (e) {
      alert("Could not read that Excel file.");
    }
  }

  function setTheme(t) {
    const st = Store.get();
    st.meta.theme = t;
    Store.save();
    applyTheme();
  }

  function applyTheme() {
    const st = Store.get();
    document.body.classList.toggle("theme-dark", st.meta.theme !== "light");
    document.body.classList.toggle("theme-light", st.meta.theme === "light");
  }

  // -------------------------------------------------------------------------
  window.addEventListener("hashchange", route);

  document.addEventListener("DOMContentLoaded", () => {
    Store.load();
    applyTheme();
    Modals.init();
    route();
    if (localStorage.getItem("cafinal_sync_url")) Sync.configure(localStorage.getItem("cafinal_sync_url"));
  });
})();
