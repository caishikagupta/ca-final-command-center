// ============================================================================
// PLANNER.JS — All derived calculations: completion, readiness, projections,
// backlog redistribution, and rule-based "AI" insights.
// ============================================================================

const Planner = (() => {
  function chapterCompletionPct(ch) {
    if (!ch.estHours) return 0;
    return Math.min(100, Math.round(((ch.actualHours || 0) / ch.estHours) * 100));
  }

  function subjectStats(subjectKey, friend) {
    const st = Store.get();
    friend = friend || Store.activeFriend();
    const sub = st.subjects[subjectKey];
    const chapters = sub.chapters.map((c) => Store.chapterView(c.id, friend));
    const estTotal = chapters.reduce((s, c) => s + (c.estHours || 0), 0);
    const actTotal = chapters.reduce((s, c) => s + (c.actualHours || 0), 0);
    const completion = estTotal ? Math.min(100, Math.round((actTotal / estTotal) * 100)) : 0;
    const revisionTotalSlots = chapters.length * 4;
    const revisionDone = chapters.reduce(
      (s, c) => s + ["R1", "R2", "R3", "R4"].filter((r) => c.revisions && c.revisions[r]).length,
      0
    );
    const qDone = chapters.reduce((s, c) => s + Object.values(c.questions || {}).reduce((a, q) => a + q.done, 0), 0);
    const qTotal = chapters.reduce((s, c) => s + Object.values(c.questions || {}).reduce((a, q) => a + q.total, 0), 0);
    const weak = chapters.filter((c) => chapterCompletionPct(c) < 40).sort((a, b) => chapterCompletionPct(a) - chapterCompletionPct(b));
    const strong = chapters.filter((c) => chapterCompletionPct(c) >= 80).sort((a, b) => chapterCompletionPct(b) - chapterCompletionPct(a));
    return {
      subjectKey, name: sub.name, color: sub.color,
      estTotal: round1(estTotal), actTotal: round1(actTotal), remaining: round1(Math.max(0, estTotal - actTotal)),
      completion, revisionPct: revisionTotalSlots ? Math.round((revisionDone / revisionTotalSlots) * 100) : 0,
      qDone, qTotal, qPct: qTotal ? Math.round((qDone / qTotal) * 100) : 0,
      weak, strong, chapters,
    };
  }

  function overallStats(friend) {
    const st = Store.get();
    friend = friend || Store.activeFriend();
    const all = Store.allChaptersView(friend);
    const estTotal = all.reduce((s, c) => s + (c.estHours || 0), 0);
    const actTotal = all.reduce((s, c) => s + (c.actualHours || 0), 0);
    const completion = estTotal ? Math.min(100, Math.round((actTotal / estTotal) * 100)) : 0;
    return { estTotal: round1(estTotal), actTotal: round1(actTotal), remaining: round1(Math.max(0, estTotal - actTotal)), completion, chapterCount: all.length };
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function todayLogHours(friend, dateISO) {
    dateISO = dateISO || Store.todayISO();
    return round1(Store.logsForFriend(friend).filter((l) => l.date === dateISO).reduce((s, l) => s + Number(l.hours || 0), 0));
  }

  function avgDailyHours(friend, days) {
    const st = Store.get();
    friend = friend || Store.activeFriend();
    const logs = Store.logsForFriend(friend);
    if (!logs.length) return 0;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (days || 14));
    const cutoffISO = cutoff.toISOString().slice(0, 10);
    const recent = logs.filter((l) => l.date >= cutoffISO);
    if (!recent.length) return 0;
    const byDate = {};
    recent.forEach((l) => (byDate[l.date] = (byDate[l.date] || 0) + Number(l.hours || 0)));
    const vals = Object.values(byDate);
    return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  function daysRemainingToExam() {
    const st = Store.get();
    return Math.max(0, Store.daysBetween(Store.todayISO(), st.meta.examDate));
  }

  function projectedCompletionDate(friend) {
    const stats = overallStats(friend);
    const pace = avgDailyHours(friend, 14) || 0.01;
    const daysNeeded = Math.ceil(stats.remaining / pace);
    const d = new Date();
    d.setDate(d.getDate() + daysNeeded);
    return { date: d.toISOString().slice(0, 10), daysNeeded, pace };
  }

  // ---- Readiness Score (out of 100) --------------------------------------
  // Weights: Hours 20%, Revision 25%, Questions 20%, Mocks 15%, PYQ 10%, Confidence 10%
  function readinessScore(friend) {
    const st = Store.get();
    friend = friend || Store.activeFriend();
    const all = Store.allChaptersView(friend);
    if (!all.length) return { score: 0, band: "Critical", parts: {} };

    const hoursPct = Math.min(100, (all.reduce((s, c) => s + (c.actualHours || 0), 0) / (all.reduce((s, c) => s + (c.estHours || 0), 0) || 1)) * 100);

    const revSlots = all.length * 4;
    const revDone = all.reduce((s, c) => s + ["R1", "R2", "R3", "R4"].filter((r) => c.revisions && c.revisions[r]).length, 0);
    const revPct = revSlots ? (revDone / revSlots) * 100 : 0;

    const qDone = all.reduce((s, c) => s + Object.values(c.questions || {}).reduce((a, q) => a + q.done, 0), 0);
    const qTotalPlanned = all.reduce((s, c) => s + Object.values(c.questions || {}).reduce((a, q) => a + Math.max(q.total, q.done), 0), 0);
    const qPct = qTotalPlanned ? (qDone / qTotalPlanned) * 100 : 0;

    const mocks = Object.values(st.mocks).flat().filter((m) => m.friend === friend);
    const mockPct = mocks.length ? Math.min(100, mocks.reduce((s, m) => s + (m.marks / (m.maxMarks || 100)) * 100, 0) / mocks.length) : 0;

    const pyqDone = all.reduce((s, c) => s + (c.questions && c.questions.pyq ? c.questions.pyq.done : 0), 0);
    const pyqTotal = all.reduce((s, c) => s + (c.questions && c.questions.pyq ? Math.max(c.questions.pyq.total, c.questions.pyq.done) : 0), 0);
    const pyqPct = pyqTotal ? (pyqDone / pyqTotal) * 100 : 0;

    const confAvg = all.reduce((s, c) => s + (c.confidence || 3), 0) / all.length;
    const confPct = (confAvg / 5) * 100;

    const score = Math.round(hoursPct * 0.2 + revPct * 0.25 + qPct * 0.2 + mockPct * 0.15 + pyqPct * 0.1 + confPct * 0.1);
    let band = "Critical";
    if (score >= 80) band = "Excellent";
    else if (score >= 60) band = "Good";
    else if (score >= 40) band = "Needs Attention";

    return { score, band, parts: { hoursPct: round1(hoursPct), revPct: round1(revPct), qPct: round1(qPct), mockPct: round1(mockPct), pyqPct: round1(pyqPct), confPct: round1(confPct) } };
  }

  // ---- Dynamic backlog redistribution ------------------------------------
  // mode: 'next3' | 'nextWeek' | 'weekends' | 'buffer' | 'tillExam' | 'manual'
  function redistributeBacklog(friend, backlogHours, mode, manualDays) {
    const st = Store.get();
    friend = friend || Store.activeFriend();
    const today = new Date();
    let targetDates = [];

    if (mode === "next3") {
      for (let i = 1; i <= 3; i++) targetDates.push(addDays(today, i));
    } else if (mode === "nextWeek") {
      for (let i = 1; i <= 7; i++) targetDates.push(addDays(today, i));
    } else if (mode === "weekends") {
      for (let i = 1; i <= 21 && targetDates.length < 4; i++) {
        const d = addDays(today, i);
        if (d.getDay() === 0 || d.getDay() === 6) targetDates.push(d);
      }
    } else if (mode === "buffer") {
      targetDates = (st.meta.bufferDays || []).map((d) => new Date(d + "T00:00:00")).filter((d) => d >= today);
      if (!targetDates.length) for (let i = 1; i <= 3; i++) targetDates.push(addDays(today, i));
    } else if (mode === "tillExam") {
      const days = Store.daysBetween(Store.todayISO(), st.meta.examDate);
      for (let i = 1; i <= days; i++) targetDates.push(addDays(today, i));
    } else if (mode === "manual") {
      targetDates = (manualDays || []).map((d) => new Date(d + "T00:00:00"));
    }

    if (!targetDates.length) return { perDayExtra: 0, dates: [] };
    const perDayExtra = round1(backlogHours / targetDates.length);

    st.meta.redistributionLog.push({
      id: Store.uid("redist"),
      date: Store.todayISO(),
      friend,
      backlogHours: round1(backlogHours),
      mode,
      perDayExtra,
      affectedDates: targetDates.map((d) => d.toISOString().slice(0, 10)),
    });
    st.meta.dailyTargetHours[friend] = round1((st.meta.dailyTargetHours[friend] || 8) + 0); // base unchanged; extra tracked in log
    Store.save();
    return { perDayExtra, dates: targetDates.map((d) => d.toISOString().slice(0, 10)) };
  }

  function addDays(date, n) {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    return d;
  }

  function extraHoursForDate(friend, dateISO) {
    const st = Store.get();
    let extra = 0;
    (st.meta.redistributionLog || []).forEach((r) => {
      if (r.friend === friend && r.affectedDates.includes(dateISO)) extra += r.perDayExtra;
    });
    return round1(extra);
  }

  function todaysTarget(friend) {
    const st = Store.get();
    friend = friend || Store.activeFriend();
    const base = st.meta.dailyTargetHours[friend] || 8;
    return round1(base + extraHoursForDate(friend, Store.todayISO()));
  }

  // ---- AI-style Insights (rule-based) -------------------------------------
  function insights(friend) {
    friend = friend || Store.activeFriend();
    const st = Store.get();
    const out = [];
    const subs = Object.keys(st.subjects);
    const perSub = subs.map((k) => subjectStats(k, friend));

    // Falling behind subject
    const behind = perSub.slice().sort((a, b) => a.completion - b.completion)[0];
    if (behind && behind.completion < 40) out.push(`${behind.name} is falling behind at ${behind.completion}% complete — consider prioritising it this week.`);

    // Pace vs target
    const proj = projectedCompletionDate(friend);
    const daysToExam = daysRemainingToExam();
    const diff = Store.daysBetween(proj.date, st.meta.examDate);
    if (diff > 0) out.push(`At your current pace you're projected to finish ${diff} day${diff === 1 ? "" : "s"} before the exam. Keep it up.`);
    else if (diff < 0) {
      const overall = overallStats(friend);
      const extraNeeded = overall.remaining > 0 && daysToExam > 0 ? round1(overall.remaining / daysToExam - (proj.pace || 0)) : 0;
      out.push(`You're projected to finish ${Math.abs(diff)} day${Math.abs(diff) === 1 ? "" : "s"} after the exam. Try adding about ${Math.max(0.1, extraNeeded)} extra hour${extraNeeded === 1 ? "" : "s"}/day to close the gap.`);
    }

    // Revision imbalance
    const revLevels = perSub.map((s) => ({ name: s.name, pct: s.revisionPct }));
    const maxRev = revLevels.reduce((a, b) => (b.pct > a.pct ? b : a), revLevels[0]);
    const minRev = revLevels.reduce((a, b) => (b.pct < a.pct ? b : a), revLevels[0]);
    if (maxRev && minRev && maxRev.pct - minRev.pct >= 30) {
      out.push(`${maxRev.name} revision is well ahead (${maxRev.pct}%) while ${minRev.name} lags (${minRev.pct}%). Balance your revision time.`);
    }

    // Streak
    const f = st.friends[friend];
    if (f.streak >= 5) out.push(`${f.streak}-day study streak — strong consistency, keep the momentum going.`);
    else if (f.streak === 0) out.push(`No active streak. Log today's study session to start building consistency.`);

    // Readiness
    const r = readinessScore(friend);
    if (r.band === "Critical" || r.band === "Needs Attention") out.push(`Readiness score is ${r.score}/100 (${r.band}). Focus on revisions and question practice to move the needle fastest.`);
    else out.push(`Readiness score is ${r.score}/100 (${r.band}). You're on solid footing.`);

    return out;
  }

  return {
    chapterCompletionPct, subjectStats, overallStats,
    todayLogHours, avgDailyHours, daysRemainingToExam, projectedCompletionDate,
    readinessScore, redistributeBacklog, extraHoursForDate, todaysTarget, insights,
  };
})();
