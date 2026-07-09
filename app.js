/* =========================================================
   StudyDeck — App controller (routing, modals, actions)
   ========================================================= */

const App = (() => {

  const STATE = {
    route: "today",
    taskFilter: "all",
    reviewGen: null,    // current generated set
    reviewMode: "mcq",
    viewKey: 0,
  };

  /* ---------- THEME ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
  }
  function initTheme() {
    const s = DB.getSettings();
    applyTheme(s.theme);
    document.getElementById("btnTheme").addEventListener("click", () => {
      const cur = DB.getSettings().theme;
      const nxt = cur === "dark" ? "light" : "dark";
      DB.setSettings({ ...DB.getSettings(), theme: nxt });
      applyTheme(nxt);
    });
  }

  /* ---------- DAILY NUDGE ---------- */
  const NUDGES = [
    "Even 5 minutes counts — open one flashcard now.",
    "Past Self did the heavy lifting. Future Self says thanks in advance if you review today.",
    "A daily 10-minute review beats a 3-hour cram session.",
    "Pick one thing. Then one more. That's the whole secret.",
    "Pro tip: review the thing you've been avoiding — it'll take less time than you think.",
    "You don't need motivation. You need the app open. You're already here.",
    "Small wins, logged.",
    "Your classes are stacked — start with the smallest chunk.",
    "The goal isn’t to remember everything. It’s to remember enough.",
    "Today’s effort = tomorrow’s confidence.",
  ];

  function showNudge() {
    if (DB.wasNudgeSeenToday()) return;
    const el = document.getElementById("dailyNudge");
    const text = NUDGES[Math.floor(Math.random() * NUDGES.length)];
    document.getElementById("nudgeText").textContent = text;
    el.classList.remove("hidden");
    document.getElementById("nudgeClose").addEventListener("click", () => {
      DB.markNudgeSeenToday();
      el.classList.add("hidden");
    });
    DB.setSettings({ ...DB.getSettings(), lastOpen: new Date().toISOString() });
  }

  /* ---------- ROUTER ---------- */
  function go(route, opts = {}) {
    if (opts.filter) STATE.taskFilter = opts.filter;
    STATE.route = route;
    STATE.viewKey++;
    document.querySelectorAll(".nav-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.route === route);
    });
    if (route === "review" && STATE.reviewGen === null) {
      document.getElementById("mainView").innerHTML = Views.reviewHome();
      wireReviewHome();
      return;
    }
    if (route === "review") {
      document.getElementById("mainView").innerHTML = Views.reviewSession(STATE.reviewGen, STATE.reviewMode);
      wireReviewSession();
      return;
    }
    if (route === "library") {
      document.getElementById("mainView").innerHTML = Views.library();
      wireLibrary();
      return;
    }
    if (route === "tasks") {
      document.getElementById("mainView").innerHTML = Views.tasks(STATE.taskFilter);
      wireTaskFilter();
      wireTaskActions();
      return;
    }
    if (route === "schedule") {
      document.getElementById("mainView").innerHTML = Views.schedule();
      wireScheduleActions();
      return;
    }
    // today
    document.getElementById("mainView").innerHTML = Views.today();
    wireTaskActions();
    wireTodayNav();
  }

  function wireNav() {
    document.querySelectorAll(".nav-btn").forEach(b => {
      b.addEventListener("click", () => go(b.dataset.route));
    });
    document.getElementById("mainView").addEventListener("click", e => {
      const navEl = e.target.closest("[data-nav]");
      if (navEl) go(navEl.dataset.nav);
    });
  }

  function wireTodayNav() {
    document.getElementById("mainView").addEventListener("click", e => {
      const nav = e.target.closest("[data-nav]");
      if (nav) go(nav.dataset.nav);
    }, { once: true });
  }

  /* ---------- TOAST ---------- */
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add("hidden"), 1800);
  }

  /* ---------- MODAL ---------- */
  function modal({ title, body, footer }) {
    const root = document.getElementById("modalRoot");
    root.innerHTML = `
      <div class="modal-back">
        <div class="modal">
          <div class="modal-head">
            <h3 class="modal-title">${title}</h3>
            <button class="modal-close" data-modal-close>×</button>
          </div>
          <div class="modal-body">${body}</div>
          <div class="modal-foot">${footer || '<button class="link-btn" data-modal-close>Close</button>'}</div>
        </div>
      </div>`;
    root.addEventListener("click", backdropClose, { once: true });
    root.querySelectorAll("[data-modal-close]").forEach(b => {
      b.addEventListener("click", closeModal);
    });
  }
  function closeModal() {
    const root = document.getElementById("modalRoot");
    root.innerHTML = "";
  }
  function backdropClose(e) {
    if (e.target === e.currentTarget) closeModal();
  }

  /* ---------- TASK MODALS ---------- */
  function taskForm(existing) {
    const isEdit = !!existing;
    const id = existing ? existing.id : DB.uid();
    const t = existing || { id, title:"", notes:"", due:"", priority:"med", done:false, createdAt: new Date().toISOString() };

    modal({
      title: isEdit ? "Edit task" : "New task",
      body: `
        <div class="field">
          <label>Title</label>
          <input class="input" id="fTitle" value="${escapeAttr(t.title)}" placeholder="What needs doing?">
        </div>
        <div class="row">
          <div class="field">
            <label>Due date</label>
            <input class="input" id="fDue" type="date" value="${t.due||''}">
          </div>
          <div class="field">
            <label>Priority</label>
            <select class="select" id="fPriority">
              <option value="low"  ${t.priority==='low'?'selected':''}>Low</option>
              <option value="med"  ${t.priority==='med'?'selected':''}>Medium</option>
              <option value="high" ${t.priority==='high'?'selected':''}>High</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>Notes</label>
          <textarea class="textarea" id="fNotes" rows="3" placeholder="Any extra detail">${escapeHtml(t.notes||"")}</textarea>
        </div>
      `,
      footer: `
        ${isEdit ? '<button class="link-btn danger" data-task="task-del" data-id="'+id+'">Delete</button>' : ''}
        <button class="link-btn" data-modal-close>Cancel</button>
        <button class="link-btn primary" data-task="task-save" data-id="${id}">${isEdit ? "Save" : "Add"}</button>
      `
    });

    document.querySelector("[data-task='task-save']").addEventListener("click", () => {
      const v = (sel) => (document.getElementById(sel)?.value || "").trim();
      const data = {
        id,
        title: v("fTitle"),
        notes: v("fNotes"),
        due:   v("fDue"),
        priority: document.getElementById("fPriority").value,
        done: !!t.done,
        createdAt: t.createdAt,
      };
      if (!data.title) { toast("Title is required."); return; }
      const list = DB.getTasks();
      const idx = list.findIndex(x => x.id === id);
      if (idx >= 0) list[idx] = data; else list.push(data);
      DB.setTasks(list);
      closeModal();
      go("tasks");
      toast(isEdit ? "Task saved." : "Task added.");
    });

    if (isEdit) {
      document.querySelector("[data-task='task-del']").addEventListener("click", () => {
        const list = DB.getTasks().filter(x => x.id !== id);
        DB.setTasks(list);
        closeModal();
        go("tasks");
        toast("Deleted.");
      });
    }
  }

  function wireTaskActions() {
    document.getElementById("mainView").addEventListener("click", e => {
      const check = e.target.closest(".toggle-done");
      if (check) {
        e.stopPropagation();
        const id = check.dataset.id;
        const list = DB.getTasks();
        const x = list.find(t => t.id === id);
        if (!x) return;
        x.done = !x.done;
        DB.setTasks(list);
        go(STATE.route, { filter: STATE.taskFilter });
        return;
      }
      const tile = e.target.closest("[data-task='task-edit']");
      if (tile) {
        const id = tile.dataset.id;
        const x = DB.getTasks().find(t => t.id === id);
        if (x) taskForm(x);
      }
      const add = e.target.closest("[data-task='task-add']");
      if (add) taskForm(null);
    }, { once: false });

    // (we need a non-once listener for the taskForm edit modal on the today page; that's handled separately)
  }
  function wireTaskFilter() {
    document.getElementById("mainView").addEventListener("click", e => {
      const tab = e.target.closest("[data-tasks-filter]");
      if (tab) {
        STATE.taskFilter = tab.dataset.tasksFilter;
        document.getElementById("mainView").innerHTML = Views.tasks(STATE.taskFilter);
        wireTaskFilter();
        wireTaskActions();
      }
      const add = e.target.closest("[data-task='task-add']");
      if (add) taskForm(null);
    });
  }

  /* ---------- SCHEDULE MODALS ---------- */
  function classForm(existing) {
    const isEdit = !!existing;
    const id = existing ? existing.id : DB.uid();
    const c = existing || { id, day:"Mon", start:"08:00", end:"09:00", name:"", room:"" };

    modal({
      title: isEdit ? "Edit class" : "Add class",
      body: `
        <div class="field">
          <label>Subject / class name</label>
          <input class="input" id="fName" value="${escapeAttr(c.name)}" placeholder="e.g. Financial Management">
        </div>
        <div class="row-3">
          <div class="field">
            <label>Day</label>
            <select class="select" id="fDay">
              ${Views.DOW.map(d => `<option value="${d}" ${d===c.day?'selected':''}>${d}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>Start</label>
            <input class="input" id="fStart" type="time" value="${c.start||'08:00'}">
          </div>
          <div class="field">
            <label>End</label>
            <input class="input" id="fEnd" type="time" value="${c.end||'09:00'}">
          </div>
        </div>
        <div class="field">
          <label>Room / location (optional)</label>
          <input class="input" id="fRoom" value="${escapeAttr(c.room||"")}" placeholder="e.g. Rm 204">
        </div>
      `,
      footer: `
        ${isEdit ? '<button class="link-btn danger" data-task="class-del" data-id="'+id+'">Delete</button>' : ''}
        <button class="link-btn" data-modal-close>Cancel</button>
        <button class="link-btn primary" data-task="class-save" data-id="${id}">${isEdit ? "Save" : "Add"}</button>
      `
    });

    document.querySelector("[data-task='class-save']").addEventListener("click", () => {
      const data = {
        id,
        day:   document.getElementById("fDay").value,
        start: document.getElementById("fStart").value,
        end:   document.getElementById("fEnd").value,
        name:  document.getElementById("fName").value.trim(),
        room:  document.getElementById("fRoom").value.trim(),
      };
      if (!data.name) { toast("Class name is required."); return; }
      const list = DB.getClasses();
      const idx = list.findIndex(x => x.id === id);
      if (idx >= 0) list[idx] = data; else list.push(data);
      DB.setClasses(list);
      closeModal();
      go("schedule");
      toast(isEdit ? "Saved." : "Class added.");
    });
    if (isEdit) {
      document.querySelector("[data-task='class-del']").addEventListener("click", () => {
        const list = DB.getClasses().filter(x => x.id !== id);
        DB.setClasses(list); closeModal(); go("schedule"); toast("Removed.");
      });
    }
  }

  function wireScheduleActions() {
    document.getElementById("mainView").addEventListener("click", e => {
      const add = e.target.closest("[data-task='class-add']");
      if (add) classForm(null);
      const edit = e.target.closest("[data-task='class-edit']");
      if (edit) classForm(DB.getClasses().find(c => c.id === edit.dataset.id));
      const del = e.target.closest("[data-task='class-del']");
      if (del) {
        e.stopPropagation();
        const list = DB.getClasses().filter(c => c.id !== del.dataset.id);
        DB.setClasses(list); go("schedule");
      }
    });
  }

  /* ---------- LIBRARY MODALS ---------- */
  function materialAdd() {
    modal({
      title: "Add material",
      body: `
        <div class="field">
          <label>Title</label>
          <input class="input" id="fTitle" placeholder="e.g. Chapter 3 — Time Value of Money">
        </div>
        <div class="field">
          <label>Subject / tag (optional)</label>
          <input class="input" id="fTag" placeholder="e.g. Financial Management">
        </div>
        <div class="divider"></div>
        <div class="field">
          <label>Type</label>
          <div class="lib-tabs" style="margin:0;">
            <button class="lib-tab active" data-mat-type="text">Text / Notes</button>
            <button class="lib-tab" data-mat-type="image">Image(s)</button>
          </div>
        </div>
        <div id="matBody"></div>
      `,
      footer: `
        <button class="link-btn" data-modal-close>Cancel</button>
        <button class="link-btn primary" data-task="material-save">Save</button>
      `
    });

    let mode = "text";
    function renderBody() {
      const b = document.getElementById("matBody");
      if (mode === "text") {
        b.innerHTML = `
          <div class="field">
            <label>Paste your notes</label>
            <textarea class="textarea" id="fText" rows="8" placeholder="Paste text from PDF, photos (OCR), or write here."></textarea>
          </div>`;
      } else {
        b.innerHTML = `
          <div class="field">
            <label>Upload images (multiple OK)</label>
            <input class="input" id="fFiles" type="file" accept="image/*" multiple>
            <div id="fPreview" class="lib-grid" style="margin-top:10px;"></div>
          </div>`;
        document.getElementById("fFiles").addEventListener("change", async (e) => {
          const files = Array.from(e.target.files);
          const prev = document.getElementById("fPreview");
          prev.innerHTML = "";
          window._sdChosen = [];
          for (const f of files) {
            const dataURL = await fileToCompressedDataURL(f, 1280, 0.78);
            window._sdChosen.push(dataURL);
            const div = document.createElement("div");
            div.className = "lib-card";
            div.innerHTML = `<div class="lib-thumb" style="background-image:url(${dataURL}); height:90px;"></div>`;
            prev.appendChild(div);
          }
        });
      }
    }
    renderBody();
    document.querySelectorAll("[data-mat-type]").forEach(b => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-mat-type]").forEach(x => x.classList.toggle("active", x === b));
        mode = b.dataset.matType;
        renderBody();
      });
    });

    document.querySelector("[data-task='material-save']").addEventListener("click", async () => {
      const title = document.getElementById("fTitle").value.trim() || "Untitled";
      const tag   = document.getElementById("fTag").value.trim() || "General";
      const id = DB.uid();
      if (mode === "text") {
        const text = document.getElementById("fText").value.trim();
        if (!text) { toast("Add some content first."); return; }
        await DB.putItem({ id, title, subject: tag, type:"text", text, size: text.length, createdAt: new Date().toISOString() });
        toast("Saved.");
      } else {
        const imgs = window._sdChosen || [];
        if (imgs.length === 0) { toast("Pick at least one image."); return; }
        const full = imgs.join("\n---\n");
        await DB.putItem({
          id, title, subject: tag, type:"image",
          text: "Image material — " + imgs.length + " images.",
          images: imgs, thumb: imgs[0],
          size: full.length, createdAt: new Date().toISOString(),
        });
        toast("Saved.");
      }
      window._sdChosen = null;
      closeModal();
      go("library");
    });
  }

  function materialOpen(id) {
    DB.getItem(id).then(it => {
      if (!it) return;
      modal({
        title: it.title,
        body: it.type === "image" ? `
          <div class="field">
            <div class="lib-tag">${escapeHtml(it.subject||"General")} · ${(it.images?.length||0)} images</div>
          </div>
          <div class="stack">
            ${(it.images||[]).map(src => `<img src="${src}" style="width:100%; border-radius:8px; margin-bottom:8px;">`).join("")}
          </div>
          <div class="divider"></div>
          <textarea class="textarea" id="fNoteAdd" rows="3" placeholder="Add a quick note for this material"></textarea>
          <button class="link-btn" data-task="material-note" data-id="${it.id}" style="margin-top:8px;">Save Note</button>
        ` : `
          <div class="field">
            <div class="lib-tag">${escapeHtml(it.subject||"General")}</div>
          </div>
          <div style="white-space:pre-wrap; font-size:14.5px; line-height:1.55;">${escapeHtml(it.text||"")}</div>
        `,
        footer: `
          <button class="link-btn danger" data-task="material-del" data-id="${it.id}">Delete</button>
          <button class="link-btn primary" data-task="material-review-open" data-id="${it.id}">Generate Reviewer</button>
        `
      });
      const del = document.querySelector("[data-task='material-del']");
      if (del) del.addEventListener("click", async () => { await DB.deleteItem(it.id); closeModal(); go("library"); toast("Removed."); });
      if (it.type === "image") {
        document.querySelector("[data-task='material-note']").addEventListener("click", async () => {
          const txt = document.getElementById("fNoteAdd").value.trim();
          const note = { id: DB.uid(), materialId: it.id, text: txt, createdAt: new Date().toISOString() };
          const list = JSON.parse(localStorage.getItem("sd.notes") || "[]");
          list.push(note);
          localStorage.setItem("sd.notes", JSON.stringify(list));
          toast("Note saved.");
        });
      }
      document.querySelector("[data-task='material-review-open']").addEventListener("click", () => {
        materialToReview(it);
        closeModal();
      });
    });
  }

  async function materialToReview(it) {
    if (it.type === "image") {
      toast("Image material — add the text first. You can do it inside the material view.");
      return;
    }
    runGenerate(it.text || "");
  }

  async function wireLibrary() {
    const grid = document.getElementById("libGrid");
    grid.innerHTML = await Views.libraryItems();

    grid.addEventListener("click", e => {
      const open = e.target.closest("[data-task='material-open']");
      if (open) materialOpen(open.dataset.id);
      const add = e.target.closest("[data-task='material-add']");
      if (add) materialAdd();
    });
  }

  /* ---------- REVIEW ---------- */
  function wireReviewHome() {
    document.getElementById("mainView").addEventListener("click", async e => {
      const gen = e.target.closest("[data-task='review-generate']");
      if (gen) {
        const text = document.getElementById("reviewSource").value.trim();
        if (!text || text.length < 20) { toast("Paste a bit more text (at least ~20 chars)."); return; }
        runGenerate(text);
      }
      const fromLib = e.target.closest("[data-task='review-from-lib']");
      if (fromLib) {
        const sel = document.getElementById("reviewFromLib");
        if (!sel.value) { toast("Choose a saved material."); return; }
        const it = await DB.getItem(sel.value);
        if (it) materialToReview(it);
      }
    });
    // populate select
    DB.getAllItems().then(items => {
      const sel = document.getElementById("reviewFromLib");
      sel.innerHTML = '<option value="">— Pick a material —</option>' +
        items.map(it => `<option value="${it.id}">${escapeHtml(it.title)} (${it.subject||"General"})</option>`).join("");
    });
  }

  function runGenerate(text) {
    STATE.reviewGen = Review.generateAll(text);
    STATE.reviewMode = "mcq";
    localStorage.setItem("sd.mcqIdx","0"); localStorage.setItem("sd.mcqSel", String(null));
    localStorage.setItem("sd.flashIdx","0"); localStorage.setItem("sd.flashFlipped","0");
    localStorage.setItem("sd.idIdx","0"); localStorage.setItem("sd.idRevealed","0");
    localStorage.setItem("sd.enumIdx","0"); localStorage.setItem("sd.enumRevealed","0");
    go("review");
  }

  function bumpKey(k, delta, total) {
    let v = parseInt(localStorage.getItem(k) || "0", 10) + delta;
    if (v < 0) v = total - 1;
    if (v >= total) v = 0;
    localStorage.setItem(k, String(v));
  }

  function wireReviewSession() {
    document.getElementById("mainView").addEventListener("click", e => {
      const t = e.target.closest("[data-task]");
      if (!t) return;
      const id = t.dataset.task;
      if (id === "review-mode") {
        STATE.reviewMode = t.dataset.mode;
        go("review");
        return;
      }
      // MCQ
      if (id === "mcq-pick") {
        localStorage.setItem("sd.mcqSel", t.dataset.opt);
        go("review");
        return;
      }
      if (id === "mcq-next") {
        bumpKey("sd.mcqIdx", +1, STATE.reviewGen.mcqs.length);
        localStorage.setItem("sd.mcqSel", "");
        go("review"); return;
      }
      if (id === "mcq-prev") {
        bumpKey("sd.mcqIdx", -1, STATE.reviewGen.mcqs.length);
        localStorage.setItem("sd.mcqSel", "");
        go("review"); return;
      }
      // Flash
      if (id === "flash-flip") {
        localStorage.setItem("sd.flashFlipped", localStorage.getItem("sd.flashFlipped") === "1" ? "0" : "1");
        go("review"); return;
      }
      if (id === "flash-next") {
        bumpKey("sd.flashIdx", +1, STATE.reviewGen.flashcards.length);
        localStorage.setItem("sd.flashFlipped","0");
        go("review"); return;
      }
      if (id === "flash-prev") {
        bumpKey("sd.flashIdx", -1, STATE.reviewGen.flashcards.length);
        localStorage.setItem("sd.flashFlipped","0");
        go("review"); return;
      }
      // ID
      if (id === "id-flip") {
        localStorage.setItem("sd.idRevealed", localStorage.getItem("sd.idRevealed") === "1" ? "0" : "1");
        go("review"); return;
      }
      if (id === "id-next") { bumpKey("sd.idIdx",+1, STATE.reviewGen.ident.length); localStorage.setItem("sd.idRevealed","0"); go("review"); return; }
      if (id === "id-prev") { bumpKey("sd.idIdx",-1, STATE.reviewGen.ident.length); localStorage.setItem("sd.idRevealed","0"); go("review"); return; }
      // Enum
      if (id === "enum-flip") {
        localStorage.setItem("sd.enumRevealed", localStorage.getItem("sd.enumRevealed") === "1" ? "0" : "1");
        go("review"); return;
      }
      if (id === "enum-next") { bumpKey("sd.enumIdx",+1, STATE.reviewGen.enum.length); localStorage.setItem("sd.enumRevealed","0"); go("review"); return; }
      if (id === "enum-prev") { bumpKey("sd.enumIdx",-1, STATE.reviewGen.enum.length); localStorage.setItem("sd.enumRevealed","0"); go("review"); return; }
    });
  }

  /* ---------- IMAGE COMPRESSION ---------- */
  function fileToCompressedDataURL(file, maxDim = 1280, quality = 0.78) {
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim/width, maxDim/height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const c = document.createElement("canvas");
          c.width = width; c.height = height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(c.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => resolve(r.result);
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* ---------- REMINDERS (best-effort via in-app + Notification) ---------- */
  function setupReminders() {
    // ask for notification permission once
    const s = DB.getSettings();
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().then(r => {
        DB.setSettings({ ...DB.getSettings(), reminders: r === "granted" });
      });
    }
  }

  /* ---------- UTIL ---------- */
  function escapeHtml(s){return Views.escapeHtml(s);}
  function escapeAttr(s){return (s||"").replace(/"/g,"&quot;");}

  /* ---------- BOOT ---------- */
  function boot() {
    initTheme();
    wireNav();
    go("today");
    showNudge();
    setupReminders();
  }

  document.addEventListener("DOMContentLoaded", boot);
  return { go };
})();
