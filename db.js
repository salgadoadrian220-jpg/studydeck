/* =========================================================
   StudyDeck — Storage layer
   IndexedDB (materials — supports image blobs, unlimited size)
   LocalStorage (schedule, tasks, settings, daily nudges)
   ========================================================= */

const DB = (() => {

  /* ---------- LocalStorage keys ---------- */
  const LS = {
    classes:  "sd.classes",   // [{id, day, start, end, name, room}]
    tasks:    "sd.tasks",     // [{id, title, notes, due(yyyy-mm-dd), priority, done, createdAt}]
    settings: "sd.settings",  // {theme, reminders:bool, reminderTime:"HH:MM", lastOpen, notes[] (sidebar)}
    noteSeen: "sd.dailySeen", // yyyy-mm-dd of last dismissed nudge
  };

  const read = (k, fallback) => {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  /* ---------- IndexedDB for materials ---------- */
  const IDB_NAME = "studydeck-materials";
  const IDB_STORE = "items";
  let _db = null;

  function open(cb) {
    if (_db) return cb(_db);
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(IDB_STORE)) {
        d.createObjectStore(IDB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = (e) => { _db = e.target.result; cb(_db); };
    req.onerror   = (e) => { console.error("IDB open failed", e); cb(null); };
  }

  function tx(db, mode = "readonly") {
    return db.transaction(IDB_STORE, mode).objectStore(IDB_STORE);
  }

  function putItem(item) {
    return new Promise((res, rej) => {
      open(db => {
        if (!db) return rej("no-db");
        const r = tx(db, "readwrite").put(item);
        r.onsuccess = () => res(item);
        r.onerror   = () => rej(r.error);
      });
    });
  }

  function deleteItem(id) {
    return new Promise((res, rej) => {
      open(db => {
        if (!db) return rej("no-db");
        const r = tx(db, "readwrite").delete(id);
        r.onsuccess = () => res();
        r.onerror   = () => rej(r.error);
      });
    });
  }

  function getAllItems() {
    return new Promise((res, rej) => {
      open(db => {
        if (!db) return res([]);
        const r = tx(db).getAll();
        r.onsuccess = () => res(r.result || []);
        r.onerror   = () => rej(r.error);
      });
    });
  }

  function getItem(id) {
    return new Promise((res, rej) => {
      open(db => {
        if (!db) return res(null);
        const r = tx(db).get(id);
        r.onsuccess = () => res(r.result || null);
        r.onerror   = () => rej(r.error);
      });
    });
  }

  /* ---------- Convenience helpers ---------- */
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  function getClasses()   { return read(LS.classes, []); }
  function setClasses(c)  { write(LS.classes, c); }

  function getTasks()     { return read(LS.tasks, []); }
  function setTasks(t)    { write(LS.tasks, t); }

  function getSettings() {
    return Object.assign({ theme: "light", reminders: false, reminderTime: "08:00" }, read(LS.settings, {}));
  }
  function setSettings(s) { write(LS.settings, s); }

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
  }
  function wasNudgeSeenToday() { return read(LS.noteSeen, "") === todayKey(); }
  function markNudgeSeenToday(){ write(LS.noteSeen, todayKey()); }

  return {
    uid,
    getClasses, setClasses,
    getTasks,   setTasks,
    getSettings, setSettings,
    wasNudgeSeenToday, markNudgeSeenToday,
    putItem, deleteItem, getAllItems, getItem,
  };
})();
