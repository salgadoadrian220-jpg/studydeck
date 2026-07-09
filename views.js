/* =========================================================
   StudyDeck — Views (renderers for each route)
   ========================================================= */

const Views = (() => {

  const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const DOW_LONG = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  function fmtTime(hhmm) {
    if (!hhmm) return "";
    const [h,m] = hhmm.split(":").map(Number);
    const am = h < 12;
    const hr = ((h + 11) % 12) + 1;
    return hr + ":" + String(m).padStart(2,"0") + " " + (am ? "AM" : "PM");
  }

  function todayParts() {
    const d = new Date();
    return {
      key: DOW_LONG[d.getDay()],
      short: DOW[d.getDay()],
      date: d.getDate(),
      month: MONTHS[d.getMonth()],
      year: d.getFullYear(),
    };
  }

  function tg() { // "today" lowercase mm/dd
    const d = new Date();
    return (d.getMonth()+1) + "/" + d.getDate();
  }

  function chev() { return "›"; }

  /* ---------- SHARED ---------- */
  function emptyState(msg, cta) {
    return `<div class="empty">${msg}${cta ? '<div style="margin-top:10px"></div>' + cta : ""}</div>`;
  }

  /* ---------- TODAY ---------- */
  function today() {
    const t = todayParts();
    const classes = DB.getClasses().filter(c => c.day === t.short)
                                   .sort((a,b) => a.start.localeCompare(b.start));
    const tasks = DB.getTasks().filter(tk => !tk.done);
    const overdue = tasks.filter(tk => tk.due && tk.due < DB._todayKey());
    const dueToday = tasks.filter(tk => tk.due === DB._todayKey());
    const others = tasks.filter(tk => !tk.due || tk.due > DB._todayKey());

    const tHtml = `
      <div class="t-hero">
        <div>
          <div class="t-hero-date">${t.month} ${t.date}, ${t.year}</div>
          <div class="t-hero-day">${t.key}</div>
        </div>
        <div class="t-hero-right">
          <div class="t-hero-count">${dueToday.length}</div>
          <div class="t-hero-label">due today</div>
        </div>
      </div>

      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Today’s Classes</h3>
          <a class="section-sub" data-nav="schedule">View week ›</a>
        </div>
        <div class="stack">
          ${classes.length === 0 ? emptyState("No classes scheduled today.") :
            classes.map(c => `
              <div class="tile" data-task="class-edit" data-id="${c.id}">
                <div class="tile-icon">${c.name[0] || "•"}</div>
                <div class="tile-body">
                  <div class="tile-title">${escapeHtml(c.name)}</div>
                  <div class="tile-meta">${fmtTime(c.start)} – ${fmtTime(c.end)}${c.room ? " · " + escapeHtml(c.room) : ""}</div>
                </div>
              </div>`).join("")}
        </div>
      </div>

      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Tasks for Today</h3>
          <a class="section-sub" data-nav="tasks">All tasks ›</a>
        </div>
        <div class="stack">
          ${dueToday.length === 0 ?
            emptyState("Nothing due today. Breathe.", `<button class="link-btn" data-nav="tasks">+ Add a task</button>`) :
            [...overdue.map(tk => taskTile(tk, true)), ...dueToday.map(tk => taskTile(tk, false))].join("")}
        </div>
      </div>

      ${others.length > 0 ? `
      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Coming Up</h3>
        </div>
        <div class="stack">
          ${others.slice(0,5).map(tk => taskTile(tk, false)).join("")}
        </div>
      </div>` : ""}
    `;

    return tHtml;
  }

  DB._todayKey = (function() {
    function k() {
      const d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
    }
    return k;
  })();

  function taskTile(tk, overdue) {
    const dueText = tk.due ? (overdue ? "Overdue · " : "Due ") + readableDate(tk.due) : "No date";
    return `
      <div class="tile" data-task="task-edit" data-id="${tk.id}">
        <button class="check toggle-done" data-id="${tk.id}"></button>
        <div class="tile-body">
          <div class="tile-title">${escapeHtml(tk.title)}</div>
          <div class="tile-meta">
            <span class="chip priority-${tk.priority||'med'}">${tk.priority||'med'}</span>
            <span class="${overdue?"chip due-overdue":"chip"}">${dueText}</span>
            ${tk.notes ? '<span class="muted small"> · ' + escapeHtml(tk.notes.slice(0,40)) + '</span>' : ""}
          </div>
        </div>
      </div>`;
  }

  function readableDate(yyyy_mm_dd) {
    if (!yyyy_mm_dd) return "";
    const [y,m,d] = yyyy_mm_dd.split("-").map(Number);
    return MONTHS[m-1].slice(0,3) + " " + d;
  }

  /* ---------- SCHEDULE ---------- */
  function schedule() {
    const classes = DB.getClasses();
    const byDay = {};
    DOW.forEach((d,i) => byDay[d] = classes.filter(c => c.day === d).sort((a,b)=>a.start.localeCompare(b.start)));
    const t = todayParts();

    return `
      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Class Schedule</h3>
          <button class="link-btn primary" data-task="class-add">+ Add class</button>
        </div>
        ${DOW.map((d,i) => `
          <div class="tt-day-head">
            <div class="tt-day-name">${DOW_LONG[i]}</div>
            ${d === t.short ? '<div class="tt-day-date">Today</div>' : '<div class="tt-day-date"></div>'}
          </div>
          ${byDay[d].length === 0 ? emptyState("No classes.") :
            byDay[d].map(c => `
              <div class="tt-class" data-task="class-edit" data-id="${c.id}">
                <div>
                  <div class="tt-time">${fmtTime(c.start)}</div>
                  <div class="tt-room">${formatEnd(c.start, c.end)}</div>
                </div>
                <div>
                  <div class="tt-name">${escapeHtml(c.name)}</div>
                  ${c.room ? '<div class="small muted">' + escapeHtml(c.room) + '</div>' : ''}
                </div>
                <button class="icon-btn" data-task="class-del" data-id="${c.id}" title="Remove">×</button>
              </div>
            `).join("")
          }
          <div class="spacer"></div>
        `).join("")}
      </div>`;
  }
  function formatEnd(start, end) {
    if (!start || !end) return "";
    return "till " + fmtTime(end);
  }

  /* ---------- TASKS ---------- */
  function tasks(filter = "all") {
    const all = DB.getTasks().sort((a,b) => {
      // incomplete first, then by due, then priority
      if (!!a.done !== !!b.done) return a.done ? 1 : -1;
      const ad = a.due || "9999-12-31";
      const bd = b.due || "9999-12-31";
      if (ad !== bd) return ad.localeCompare(bd);
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    });

    let filtered = all;
    if (filter === "today") filtered = all.filter(t => t.due === DB._todayKey() && !t.done);
    else if (filter === "open") filtered = all.filter(t => !t.done);
    else if (filter === "done") filtered = all.filter(t => t.done);
    else if (filter === "overdue") filtered = all.filter(t => t.due && t.due < DB._todayKey() && !t.done);

    return `
      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Tasks</h3>
          <button class="link-btn primary" data-task="task-add">+ Add task</button>
        </div>
        <div class="task-tabs">
          ${["all","today","overdue","open","done"].map(f => `
            <button class="task-tab ${f===filter?'active':''}" data-tasks-filter="${f}">${f}</button>
          `).join("")}
        </div>
        <div class="stack">
          ${filtered.length === 0 ? emptyState("Nothing here.") : filtered.map(t => taskTile(t, false)).join("")}
        </div>
      </div>`;
  }

  /* ---------- LIBRARY ---------- */
  function library() {
    return `
      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Materials</h3>
          <button class="link-btn primary" data-task="material-add">+ Add</button>
        </div>
        <div id="libGrid" class="lib-grid"></div>
      </div>`;
  }

  async function libraryItems() {
    const items = await DB.getAllItems();
    if (items.length === 0) {
      return `<div class="empty" style="grid-column:1 / -1;">No materials yet.<br><span class="small">Paste text or upload images.</span></div>
        <button class="upload-tile" data-task="material-add" style="grid-column:1 / -1;">
          <div style="font-size:26px">＋</div>Add your first material
        </button>`;
    }
    return [
      ...items.map(it => libraryCard(it)),
      `<button class="upload-tile" data-task="material-add"><div style="font-size:26px">＋</div>Add</button>`
    ].join("");
  }

  function libraryCard(it) {
    const meta = `${(it.type==='image'?'Image':'Note')} · ${(it.size||0).toLocaleString()} chars · ${new Date(it.createdAt).toLocaleDateString()}`;
    const thumb = it.type === 'image' && it.thumb
      ? `<div class="lib-thumb" style="background-image:url(${it.thumb})"></div>`
      : `<div class="lib-thumb">${it.type === 'image' ? '🖼' : '📄'}</div>`;
    return `
      <div class="lib-card" data-task="material-open" data-id="${it.id}">
        ${thumb}
        <div class="lib-tag">${it.subject || "General"}</div>
        <div class="lib-title">${escapeHtml(it.title || "Untitled")}</div>
        <div class="lib-meta">${meta}</div>
      </div>`;
  }

  /* ---------- REVIEW ---------- */
  function reviewHome() {
    return `
      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Generate Reviewer</h3>
        </div>
        <div class="field">
          <label>Source text (paste notes, paragraphs, anything)</label>
          <textarea id="reviewSource" class="textarea" rows="6" placeholder="Paste your study material here. We’ll turn it into flashcards, multiple choice, identification, enumeration, and a clean summary."></textarea>
        </div>
        <button class="link-btn primary" data-task="review-generate" style="width:100%; padding:13px;">Generate</button>
        <div class="divider"></div>
        <div class="field">
          <label>Or review from a saved material</label>
          <select id="reviewFromLib" class="select"></select>
        </div>
        <button class="link-btn" data-task="review-from-lib" style="width:100%; padding:12px;">Open & Generate</button>
      </div>`;
  }

  function reviewSession(gen, mode) {
    // gen contains {summary, flashcards, mcqs, ident, enum}
    const modes = [
      { id:"mcq",  name:"Multiple Choice",  ic:"◈", desc:"Auto-generated questions" },
      { id:"id",   name:"Identification",    ic:"✶", desc:"Term → definition" },
      { id:"enum", name:"Enumeration",       ic:"≡", desc:"List-based questions" },
      { id:"flash",name:"Flashcards",        ic:"⇌", desc:"Front/back cards" },
      { id:"summary", name:"Summary",       ic:"▤", desc:"Clean notes & key points" },
    ];

    const items = renderItems(gen, mode);

    return `
      <div class="section">
        <div class="section-head">
          <h3 class="section-title">Review Session</h3>
          <a class="section-sub" data-nav="review">← Back</a>
        </div>
        <div class="rev-mode-grid">
          ${modes.map(m => `
            <button class="rev-mode ${mode===m.id?'on':''}" data-task="review-mode" data-mode="${m.id}">
              <div class="rev-mode-ic">${m.ic}</div>
              <div class="rev-mode-name">${m.name}</div>
              <div class="rev-mode-desc">${m.desc}</div>
            </button>
          `).join("")}
        </div>
        <div id="revContent">${items}</div>
      </div>`;
  }

  function renderItems(gen, mode) {
    if (!gen.summary || gen.summary.topics.length === 0 &&
        gen.flashcards.length === 0 && gen.mcqs.length === 0 &&
        gen.ident.length === 0 && gen.enum.length === 0) {
      return emptyState("Not enough material to generate. Try pasting more content.", `<button class="link-btn primary" data-nav="review">← Try again</button>`);
    }
    if (mode === "summary") {
      const s = gen.summary;
      return `
        ${s.topics.map(t => `
          <div class="summary-section">
            <h4>${escapeHtml(t.title)}</h4>
            <ul>${t.sentences.slice(0,4).map(x => `<li>${escapeHtml(x)}</li>`).join("")}</ul>
          </div>`).join("")}
        <div class="divider"></div>
        <div class="summary-section">
          <h4>Key Takeaways</h4>
          <ul>${s.takeaways.map(x => `<li>${escapeHtml(x)}</li>`).join("") || "<li>(none)</li>"}</ul>
        </div>
        <div class="divider"></div>
        <div class="summary-section">
          <h4>Key Terms</h4>
          <p>${s.terms.map(t => `<span class="chip">${escapeHtml(t)}</span>`).join(" ")}</p>
        </div>
      `;
    }
    if (mode === "flash") {
      if (gen.flashcards.length === 0) return emptyState("No flashcards detected for this content.");
      const total = gen.flashcards.length;
      const idx = parseInt(localStorage.getItem("sd.flashIdx") || "0", 10) % total;
      const card = gen.flashcards[idx];
      const flipped = localStorage.getItem("sd.flashFlipped") === "1";
      return `
        <div class="rev-progress"><div class="rev-progress-bar" style="width:${((idx+1)/total)*100}%"></div></div>
        <div class="small muted center">${idx+1} / ${total}</div>
        <div class="spacer"></div>
        ${flipped ? `
          <div class="flash-back">
            <div class="flash-label">Answer</div>
            <div>${escapeHtml(card.back)}</div>
          </div>` :
          `<div class="flash-front">
            <div class="flash-label">Question</div>
            <div class="rev-q">${escapeHtml(card.front)}</div>
          </div>`}
        <div class="spacer"></div>
        <div class="flex-between">
          <button class="link-btn" data-task="flash-prev">← Prev</button>
          <button class="link-btn primary" data-task="flash-flip">${flipped ? "Show Question" : "Show Answer"}</button>
          <button class="link-btn" data-task="flash-next">Next →</button>
        </div>
      `;
    }
    if (mode === "mcq") {
      if (gen.mcqs.length === 0) return emptyState("No multiple choice items found.");
      const total = gen.mcqs.length;
      const idx = parseInt(localStorage.getItem("sd.mcqIdx") || "0", 10) % total;
      const q = gen.mcqs[idx];
      const selected = localStorage.getItem("sd.mcqSel");
      const isDone = selected !== null;

      return `
        <div class="rev-progress"><div class="rev-progress-bar" style="width:${((idx+1)/total)*100}%"></div></div>
        <div class="small muted center">${idx+1} / ${total}</div>
        <div class="spacer"></div>
        <div class="rev-card">
          <div class="rev-q">${escapeHtml(q.q)}</div>
          <div class="rev-options">
            ${q.options.map((o, i) => {
              const letter = "ABCD"[i];
              let cls = "rev-opt";
              if (isDone) {
                if (o === q.answer) cls += " correct";
                else if (o === selected) cls += " wrong";
                else cls += "";
              }
              return `<button class="${cls}" data-task="mcq-pick" data-opt="${o}">
                <div class="opt-letter">${letter}</div>
                <div>${escapeHtml(o)}</div>
              </button>`;
            }).join("")}
          </div>
        </div>
        <div class="spacer"></div>
        ${isDone ? `
          <div class="flex-between">
            <button class="link-btn" data-task="mcq-prev">← Prev</button>
            <span class="score-pill">${selected === q.answer ? "✓ Correct" : "✗ Wrong"}</span>
            <button class="link-btn primary" data-task="mcq-next">Next →</button>
          </div>` : `<div class="center muted small">Pick your answer.</div>`}
      `;
    }
    if (mode === "id") {
      if (gen.ident.length === 0) return emptyState("No identification items found.");
      const total = gen.ident.length;
      const idx = parseInt(localStorage.getItem("sd.idIdx") || "0", 10) % total;
      const q = gen.ident[idx];
      const revealed = localStorage.getItem("sd.idRevealed") === "1";
      return `
        <div class="rev-progress"><div class="rev-progress-bar" style="width:${((idx+1)/total)*100}%"></div></div>
        <div class="small muted center">${idx+1} / ${total}</div>
        <div class="spacer"></div>
        <div class="rev-card">
          <div class="rev-q">${escapeHtml(q.q)}</div>
          ${revealed ? `<div class="divider"></div><div>${escapeHtml(q.a)}</div>` : ""}
        </div>
        <div class="spacer"></div>
        <div class="flex-between">
          <button class="link-btn" data-task="id-prev">← Prev</button>
          <button class="link-btn primary" data-task="id-flip">${revealed ? "Hide" : "Reveal"}</button>
          <button class="link-btn" data-task="id-next">Next →</button>
        </div>
      `;
    }
    if (mode === "enum") {
      if (gen.enum.length === 0) return emptyState("No enumeration items found.");
      const total = gen.enum.length;
      const idx = parseInt(localStorage.getItem("sd.enumIdx") || "0", 10) % total;
      const q = gen.enum[idx];
      const revealed = localStorage.getItem("sd.enumRevealed") === "1";
      return `
        <div class="rev-progress"><div class="rev-progress-bar" style="width:${((idx+1)/total)*100}%"></div></div>
        <div class="small muted center">${idx+1} / ${total}</div>
        <div class="spacer"></div>
        <div class="rev-card">
          <div class="rev-q">${escapeHtml(q.q)}</div>
          ${revealed ? `
            <div class="divider"></div>
            <ol style="margin:0; padding-left:22px;">${q.a.map(x => `<li style="margin-bottom:6px;">${escapeHtml(x)}</li>`).join("")}</ol>
          ` : ""}
        </div>
        <div class="spacer"></div>
        <div class="flex-between">
          <button class="link-btn" data-task="enum-prev">← Prev</button>
          <button class="link-btn primary" data-task="enum-flip">${revealed ? "Hide" : "Reveal"}</button>
          <button class="link-btn" data-task="enum-next">Next →</button>
        </div>
      `;
    }
    return "";
  }

  function escapeHtml(s) {
    return (s||"").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[c]));
  }

  return {
    today, schedule, tasks, library, libraryItems, libraryCard,
    reviewHome, reviewSession, renderItems,
    fmtTime, MONTHS, DOW, DOW_LONG, todayParts, escapeHtml,
  };
})();
