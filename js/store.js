// ============================================================================
// STORE.JS — Single source of truth. Everything reads/writes through Store.
// Persistence: localStorage (key "cafinal_state_v1"). Auto-saves on every mutation.
// ============================================================================

const Store = (() => {
  const LS_KEY = "cafinal_state_v1";
  let state = null;
  const listeners = [];

  function uid(prefix) {
    return prefix + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function daysBetween(a, b) {
    const A = new Date(a + "T00:00:00");
    const B = new Date(b + "T00:00:00");
    return Math.round((B - A) / 86400000);
  }

  // ---- Priority engine (weightage + difficulty -> A+/A/B/C) -------------
  function computePriority(weightPct, difficulty) {
    const score = weightPct * 1.0 + (difficulty - 3) * 2.5; // difficulty nudges priority
    if (score >= 15) return "A+";
    if (score >= 8) return "A";
    if (score >= 3) return "B";
    return "C";
  }

  // ---- Build fresh state from seed data ----------------------------------
  function freshState() {
    const seed = SYLLABUS_SEED;
    const subjects = {};
    Object.keys(seed.subjects).forEach((key) => {
      const s = seed.subjects[key];
      subjects[key] = {
        id: key,
        name: s.name,
        code: s.code,
        group: s.group,
        color: s.color,
        sections: JSON.parse(JSON.stringify(s.sections)),
        totalEstHours: s.totalEstHours,
        totalRevisionHours: s.totalRevisionHours,
        chapters: s.chapters.map((c) => ({
          id: c.id,
          name: c.name,
          section: c.section,
          weightPct: c.weightPct,
          topics: c.topics,
          estHours: c.estHours,
          actualHours: 0,
          difficulty: c.difficulty,
          priority: computePriority(c.weightPct, c.difficulty),
          revisionHours: c.revisionHours,
          revisions: { R1: false, R2: false, R3: false, R4: false, R5: false },
          questions: {
            module: { done: 0, total: 0 },
            illustrations: { done: 0, total: 0 },
            practice: { done: 0, total: 0 },
            pyq: { done: 0, total: 0 },
            rtp: { done: 0, total: 0 },
            mtp: { done: 0, total: 0 },
            compiler: { done: 0, total: 0 },
            facultyQB: { done: 0, total: 0 },
            caseStudies: { done: 0, total: 0 },
            mcq: { done: 0, total: 0 },
          },
          notes: "",
          confidence: 3, // 1-5
          status: "Not Started", // Not Started, In Progress, Completed, Needs Revision
          targetDate: null,
          actualCompletionDate: null,
        })),
      };
    });

    return {
      meta: {
        planStart: seed.planStart,
        corePrepStart: seed.corePrepStart,
        examDate: seed.examDate,
        createdAt: todayISO(),
        theme: "dark",
        activeFriend: "A",
        vacationDays: [], // ISO date strings, shared
        bufferDays: [],
        holidayMode: false,
        dailyTargetHours: { A: 8, B: 8 }, // current daily target per friend, redistributed dynamically
        redistributionLog: [], // history of redistribution decisions
      },
      friends: {
        A: { name: "Friend A", streak: 0, lastStudyDate: null },
        B: { name: "Friend B", streak: 0, lastStudyDate: null },
      },
      subjects, // SHARED plan (single source, both friends track progress against it via per-friend chapter progress)
      // Per-friend chapter progress overlay (hours/status/etc differ per friend even though plan is shared)
      friendProgress: {
        A: {},
        B: {},
      },
      logs: [], // {id, date, friend, subject, chapter, topic, hours, activity, productivity, mood, remarks, mistakes}
      mocks: {
        // subjectKey -> [{id, label, marks, maxMarks, timeTaken, mistakes, weakChapters, notes, targetMarks, date, friend}]
      },
    };
  }

  function ensureFriendProgress(st) {
    ["A", "B"].forEach((f) => {
      Object.keys(st.subjects).forEach((subKey) => {
        st.subjects[subKey].chapters.forEach((ch) => {
          if (!st.friendProgress[f][ch.id]) {
            st.friendProgress[f][ch.id] = {
              actualHours: 0,
              revisions: { R1: false, R2: false, R3: false, R4: false, R5: false },
              questions: JSON.parse(JSON.stringify(ch.questions)),
              status: "Not Started",
              confidence: 3,
              notes: "",
              targetDate: null,
              actualCompletionDate: null,
            };
          }
        });
      });
    });
  }

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        state = JSON.parse(raw);
      } else {
        state = freshState();
      }
    } catch (e) {
      console.error("Store load failed, starting fresh.", e);
      state = freshState();
    }
    ensureFriendProgress(state);
    save();
  }

  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Storage save failed", e);
    }
    listeners.forEach((fn) => fn(state));
  }

  function subscribe(fn) {
    listeners.push(fn);
  }

  function get() {
    return state;
  }

  function activeFriend() {
    return state.meta.activeFriend;
  }

  function setActiveFriend(f) {
    state.meta.activeFriend = f;
    save();
  }

  // Merged view: chapter definition + this friend's progress
  function chapterView(chapterId, friend) {
    friend = friend || activeFriend();
    for (const subKey of Object.keys(state.subjects)) {
      const ch = state.subjects[subKey].chapters.find((c) => c.id === chapterId);
      if (ch) {
        const prog = state.friendProgress[friend][chapterId];
        return Object.assign({}, ch, prog, { subjectKey: subKey });
      }
    }
    return null;
  }

  function allChaptersView(friend) {
    friend = friend || activeFriend();
    const out = [];
    Object.keys(state.subjects).forEach((subKey) => {
      state.subjects[subKey].chapters.forEach((ch) => {
        const prog = state.friendProgress[friend][ch.id] || {};
        out.push(Object.assign({}, ch, prog, { subjectKey: subKey }));
      });
    });
    return out;
  }

  function updateChapterProgress(chapterId, friend, patch) {
    friend = friend || activeFriend();
    const prog = state.friendProgress[friend][chapterId];
    Object.assign(prog, patch);
    save();
  }

  function updateChapterDef(chapterId, patch) {
    Object.keys(state.subjects).forEach((subKey) => {
      const ch = state.subjects[subKey].chapters.find((c) => c.id === chapterId);
      if (ch) {
        Object.assign(ch, patch);
        if (patch.weightPct !== undefined || patch.difficulty !== undefined) {
          ch.priority = computePriority(ch.weightPct, ch.difficulty);
        }
      }
    });
    save();
  }

  function addChapter(subjectKey, chapterData) {
    const sub = state.subjects[subjectKey];
    const id = uid(subjectKey + "-C");
    const ch = {
      id,
      name: chapterData.name || "New Chapter",
      section: chapterData.section || (sub.sections[0] && sub.sections[0].id) || "custom",
      weightPct: chapterData.weightPct || 3,
      topics: chapterData.topics || [],
      estHours: chapterData.estHours || 5,
      actualHours: 0,
      difficulty: chapterData.difficulty || 3,
      priority: computePriority(chapterData.weightPct || 3, chapterData.difficulty || 3),
      revisionHours: chapterData.revisionHours || { R1: 2, R2: 1.5, R3: 1, R4: 1 },
      revisions: { R1: false, R2: false, R3: false, R4: false, R5: false },
      questions: {
        module: { done: 0, total: 0 }, illustrations: { done: 0, total: 0 }, practice: { done: 0, total: 0 },
        pyq: { done: 0, total: 0 }, rtp: { done: 0, total: 0 }, mtp: { done: 0, total: 0 },
        compiler: { done: 0, total: 0 }, facultyQB: { done: 0, total: 0 }, caseStudies: { done: 0, total: 0 }, mcq: { done: 0, total: 0 },
      },
      notes: "",
      confidence: 3,
      status: "Not Started",
      targetDate: null,
      actualCompletionDate: null,
    };
    sub.chapters.push(ch);
    ["A", "B"].forEach((f) => {
      state.friendProgress[f][id] = {
        actualHours: 0,
        revisions: { R1: false, R2: false, R3: false, R4: false, R5: false },
        questions: JSON.parse(JSON.stringify(ch.questions)),
        status: "Not Started",
        confidence: 3,
        notes: "",
        targetDate: null,
        actualCompletionDate: null,
      };
    });
    save();
    return ch;
  }

  function deleteChapter(subjectKey, chapterId) {
    const sub = state.subjects[subjectKey];
    sub.chapters = sub.chapters.filter((c) => c.id !== chapterId);
    ["A", "B"].forEach((f) => delete state.friendProgress[f][chapterId]);
    save();
  }

  function addSubject(data) {
    const key = data.key || uid("SUB").toUpperCase();
    state.subjects[key] = {
      id: key,
      name: data.name || "New Subject",
      code: data.code || "",
      group: data.group || "G1",
      color: data.color || "#8888ff",
      sections: [{ id: key + "-I", name: "General", weightMin: 0, weightMax: 100 }],
      totalEstHours: 0,
      totalRevisionHours: { R1: 0, R2: 0, R3: 0, R4: 0 },
      chapters: [],
    };
    save();
    return key;
  }

  function deleteSubject(key) {
    const sub = state.subjects[key];
    if (!sub) return;
    sub.chapters.forEach((ch) => {
      ["A", "B"].forEach((f) => delete state.friendProgress[f][ch.id]);
    });
    delete state.subjects[key];
    save();
  }

  // ---- Study log --------------------------------------------------------
  function addLog(entry) {
    const log = Object.assign(
      {
        id: uid("log"),
        date: todayISO(),
        friend: activeFriend(),
        productivity: 3,
        mood: "neutral",
        activity: "Reading",
        remarks: "",
        mistakes: "",
      },
      entry
    );
    state.logs.push(log);

    // Roll up into chapter progress
    if (log.chapter) {
      const prog = state.friendProgress[log.friend][log.chapter];
      if (prog) {
        prog.actualHours = round1((prog.actualHours || 0) + Number(log.hours || 0));
        if (prog.status === "Not Started") prog.status = "In Progress";
      }
    }
    updateStreak(log.friend, log.date);
    save();
    return log;
  }

  function deleteLog(id) {
    const idx = state.logs.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const log = state.logs[idx];
    if (log.chapter) {
      const prog = state.friendProgress[log.friend][log.chapter];
      if (prog) prog.actualHours = Math.max(0, round1(prog.actualHours - Number(log.hours || 0)));
    }
    state.logs.splice(idx, 1);
    save();
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function updateStreak(friend, dateISO) {
    const f = state.friends[friend];
    if (!f.lastStudyDate) {
      f.streak = 1;
    } else if (f.lastStudyDate === dateISO) {
      // same day, no change
    } else {
      const gap = daysBetween(f.lastStudyDate, dateISO);
      if (gap === 1) f.streak += 1;
      else if (gap > 1) f.streak = 1;
    }
    if (!f.lastStudyDate || dateISO >= f.lastStudyDate) f.lastStudyDate = dateISO;
  }

  function logsForFriend(friend) {
    friend = friend || activeFriend();
    return state.logs.filter((l) => l.friend === friend);
  }

  // ---- Mocks --------------------------------------------------------------
  function addMock(subjectKey, mock) {
    if (!state.mocks[subjectKey]) state.mocks[subjectKey] = [];
    const m = Object.assign({ id: uid("mock"), friend: activeFriend(), date: todayISO() }, mock);
    state.mocks[subjectKey].push(m);
    save();
    return m;
  }

  function deleteMock(subjectKey, id) {
    if (!state.mocks[subjectKey]) return;
    state.mocks[subjectKey] = state.mocks[subjectKey].filter((m) => m.id !== id);
    save();
  }

  // ---- Import / Export ------------------------------------------------
  function exportJSON() {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(json) {
    try {
      const parsed = typeof json === "string" ? JSON.parse(json) : json;
      state = parsed;
      ensureFriendProgress(state);
      save();
      return true;
    } catch (e) {
      console.error("Import failed", e);
      return false;
    }
  }

  function resetAll() {
    localStorage.removeItem(LS_KEY);
    load();
  }

  return {
    load, save, get, subscribe,
    activeFriend, setActiveFriend,
    chapterView, allChaptersView, updateChapterProgress, updateChapterDef,
    addChapter, deleteChapter, addSubject, deleteSubject,
    addLog, deleteLog, logsForFriend,
    addMock, deleteMock,
    exportJSON, importJSON, resetAll,
    uid, todayISO, daysBetween, computePriority, round1,
  };
})();
