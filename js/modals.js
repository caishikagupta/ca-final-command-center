// ============================================================================
// MODALS.JS — Minimal modal dialog system used for "Add Subject" / "Add Chapter".
// ============================================================================

const Modals = (() => {
  let root;

  function init() {
    root = document.createElement("div");
    root.id = "modal-root";
    root.className = "modal-root hidden";
    document.body.appendChild(root);
    root.addEventListener("click", (e) => { if (e.target === root) close(); });
  }

  function open(title, formHtml, onSubmit) {
    root.innerHTML = `
      <div class="modal-box">
        <div class="modal-head"><h3>${title}</h3><button class="icon-btn" id="modal-close">&times;</button></div>
        <form id="modal-form" class="form-grid">${formHtml}</form>
      </div>`;
    root.classList.remove("hidden");
    document.getElementById("modal-close").addEventListener("click", close);
    document.getElementById("modal-form").addEventListener("submit", (e) => {
      e.preventDefault();
      onSubmit(new FormData(e.target));
      close();
    });
  }

  function close() {
    root.classList.add("hidden");
    root.innerHTML = "";
  }

  function addSubject(afterSave) {
    open("Add Subject", `
      <label>Subject Name <input type="text" name="name" required></label>
      <label>Code <input type="text" name="code" placeholder="Paper X"></label>
      <label>Group
        <select name="group"><option value="G1">Group I</option><option value="G2">Group II</option></select>
      </label>
      <label>Color <input type="color" name="color" value="#00d68f"></label>
      <button class="btn-primary full" type="submit">Add Subject</button>
    `, (fd) => {
      Store.addSubject({ name: fd.get("name"), code: fd.get("code"), group: fd.get("group"), color: fd.get("color") });
      afterSave();
    });
  }

  function addChapter(subjectKey, afterSave) {
    const st = Store.get();
    const sub = st.subjects[subjectKey];
    const sectionOptions = sub.sections.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");
    open("Add Chapter to " + sub.name, `
      <label>Chapter Name <input type="text" name="name" required></label>
      <label>Section <select name="section">${sectionOptions}</select></label>
      <label>Estimated Hours <input type="number" step="0.5" name="estHours" value="5"></label>
      <label>Difficulty (1-5) <input type="number" min="1" max="5" name="difficulty" value="3"></label>
      <label>Weightage % <input type="number" step="0.5" name="weightPct" value="3"></label>
      <button class="btn-primary full" type="submit">Add Chapter</button>
    `, (fd) => {
      Store.addChapter(subjectKey, {
        name: fd.get("name"), section: fd.get("section"), estHours: parseFloat(fd.get("estHours")) || 5,
        difficulty: parseInt(fd.get("difficulty")) || 3, weightPct: parseFloat(fd.get("weightPct")) || 3,
      });
      afterSave();
    });
  }

  return { init, open, close, addSubject, addChapter };
})();
