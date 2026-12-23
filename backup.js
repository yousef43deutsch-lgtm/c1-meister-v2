import { validImportedCard } from "./flashcards.js?v=photos3";
import { normalizeMotivationState } from "./motivation-core.js";
const C = "deutschmeister-flashcards-v1",
  M = "deutschmeister-motivation-v1",
  P = "aspekte-progress",
  N = "aspekte-module-transcripts",
  K = "aspekte-module-checkpoints";
const allowed = (k) =>
  [
    C,
    M,
    P,
    N,
    K,
    "aspekte-module",
    "dm-current",
    "aspekte-theme",
    "dm-conflicts",
  ].includes(k) || /^dm-draft-k\d+-m\d+$/.test(k);
const json = (k) =>
  !["aspekte-module", "dm-current", "aspekte-theme"].includes(k) &&
  !k.startsWith("dm-draft-");
const object = (x) => x && typeof x === "object" && !Array.isArray(x);
const check = (x) => {
  if (!x) throw Error("Ungültige Sicherung. Keine Änderungen.");
};
function snapshot() {
  return Object.fromEntries(
    Object.keys(localStorage)
      .filter(allowed)
      .map((k) => [k, json(k) ? JSON.parse(localStorage[k]) : localStorage[k]]),
  );
}
const pack = (data) => ({
  format: "DeutschMeister-2",
  created: new Date().toISOString(),
  data,
});
function download(data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(pack(data))], { type: "application/json" }),
  );
  a.download = "DeutschMeister-" + Date.now() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const key = (c) =>
  JSON.stringify(
    [c.term, c.meaning].map((s) =>
      s.normalize("NFC").trim().replace(/\s+/g, " "),
    ),
  );
const unique = (arr) =>
  Array.from(new Map(arr.map((x) => [JSON.stringify(x), x])).values());
function merge(a, b) {
  check(object(b) && Object.keys(b).length);
  const out = structuredClone(a),
    conflicts = out["dm-conflicts"] || [];
  for (const [k, v] of Object.entries(b)) {
    check(allowed(k));
    if (!json(k)) {
      check(typeof v === "string");
      if (!out[k]) out[k] = v;
      else if (v !== out[k]) conflicts.push({ k, v });
      continue;
    }
    if (k === "dm-conflicts") {
      check(Array.isArray(v));
      conflicts.push(...v);
      continue;
    }
    check(object(v));
    if (k === C) {
      check(Array.isArray(v.cards) && object(v.reviewDates));
      const deck = (out[C] ??= { cards: [], reviewDates: {} });
      const index = new Map(deck.cards.map((c, i) => [key(c), i]));
      for (const raw of v.cards) {
        const c = validImportedCard(raw);
        check(
          c &&
            typeof raw.id === "string" &&
            raw.id &&
            typeof raw.term === "string" &&
            typeof raw.meaning === "string" &&
            c.term === raw.term.trim() &&
            c.meaning === raw.meaning.trim() &&
            Number.isFinite(Date.parse(raw.dueAt)),
        );
        const i = index.get(key(c));
        if (i === undefined) {
          if (deck.cards.some((x) => x.id === c.id)) c.id = crypto.randomUUID();
          index.set(key(c), deck.cards.length);
          deck.cards.push(c);
        } else {
          const prev = deck.cards[i];
          if (JSON.stringify(prev) === JSON.stringify(c)) continue;
          const newer =
            (Date.parse(c.lastReviewedAt) || 0) >
            (Date.parse(prev.lastReviewedAt) || 0);
          const keep = newer ? c : prev,
            other = newer ? prev : c;
          deck.cards[i] = {
            ...keep,
            id: prev.id,
            example: keep.example || other.example,
            image: keep.image || other.image,
          };
          if (
            (other.example && keep.example && other.example !== keep.example) ||
            other.reviews !== keep.reviews
          )
            conflicts.push({ k, other });
        }
      }
      Object.assign(deck.reviewDates, v.reviewDates);
    } else if (k === M) {
      check(
        Number.isFinite(v.xp) &&
          object(v.events) &&
          object(v.study) &&
          Array.isArray(v.study.sessions) &&
          object(v.study.dailySeconds),
      );
      check(
        !v.settings ||
          (object(v.settings) &&
            (!v.settings.reminderTime ||
              typeof v.settings.reminderTime === "string")),
      );
      check(
        Object.values(v.events).every(
          (e) => object(e) && Number.isFinite(e.xp),
        ) && v.study.sessions.every(object),
      );
      const x = normalizeMotivationState(out[M]),
        y = normalizeMotivationState(v);
      if (!out[M]) x.settings = y.settings;
      x.study.roundingSeconds = Math.max(
        x.study.roundingSeconds || 0,
        y.study.roundingSeconds || 0,
      );
      const union = (a, b) => ({ ...b, ...a });
      const maxima = (a, b) =>
        Object.fromEntries(
          Object.keys(union(a, b)).map((k) => [
            k,
            Math.max(a[k] || 0, b[k] || 0),
          ]),
        );
      for (const prop of ["events", "completedDays", "unlocked"])
        x[prop] = union(x[prop], y[prop]);
      x.dailyUnits = maxima(x.dailyUnits, y.dailyUnits);
      x.stats = maxima(x.stats, y.stats);
      x.xp = Math.max(
        x.xp,
        y.xp,
        Object.values(x.events).reduce((n, e) => n + (Number(e.xp) || 0), 0),
      );
      const u = x.study,
        w = y.study;
      u.sessions = Array.from(
        new Map([...w.sessions, ...u.sessions].map((s) => [s.id, s])).values(),
      );
      u.dailySeconds = maxima(u.dailySeconds, w.dailySeconds);
      u.legacySessions = Math.max(u.legacySessions || 0, w.legacySessions || 0);
      u.legacySeconds = Math.max(u.legacySeconds || 0, w.legacySeconds || 0);
      u.totalSeconds = Math.max(
        u.totalSeconds,
        w.totalSeconds,
        Object.values(u.dailySeconds).reduce((n, t) => n + t, 0) +
          u.legacySeconds +
          u.roundingSeconds,
      );
      if (
        !u.active &&
        w.active &&
        !u.sessions.some((t) => t.id === w.active.id)
      )
        u.active = { ...w.active, running: false };
      else if (w.active && w.active.id !== u.active?.id)
        conflicts.push({ k, session: w.active });
      out[M] = x;
    } else {
      const dst = (out[k] ??= {});
      for (const [id, x] of Object.entries(v)) {
        check(/^k\d+-m\d+$/.test(id));
        const old = dst[id];
        if (k === P) {
          check(object(x) && (!x.homework || Array.isArray(x.homework)));
          dst[id] = {
            ...x,
            ...old,
            done: !!(x.done || old?.done),
            visited: !!(x.visited || old?.visited),
            completedAt: old?.completedAt || x.completedAt || null,
            homework: Array.from(
              {
                length: Math.max(
                  old?.homework?.length || 0,
                  x.homework?.length || 0,
                ),
              },
              (_, i) => !!(x.homework?.[i] || old?.homework?.[i]),
            ),
          };
        } else if (k === N) {
          check(
            Array.isArray(x) &&
              x.every(
                (e) => typeof e.text === "string" && typeof e.role === "string",
              ),
          );
          dst[id] = [
            ...(old || []),
            ...x.filter(
              (e) => !old?.some((f) => JSON.stringify(e) === JSON.stringify(f)),
            ),
          ];
        } else {
          check(typeof x === "string");
          if (!old) dst[id] = x;
          else if (old !== x) conflicts.push({ k, id, x });
        }
      }
    }
  }
  if (conflicts.length) out["dm-conflicts"] = unique(conflicts);
  return out;
}
function commit(data) {
  const old = Object.fromEntries(
    Object.keys(localStorage)
      .filter(allowed)
      .map((k) => [k, localStorage[k]]),
  );
  localStorage.setItem("dm-before-import", JSON.stringify(old));
  try {
    for (const [k, v] of Object.entries(data)) {
      check(allowed(k));
      const text = json(k) ? JSON.stringify(v) : v;
      localStorage.setItem(k, text);
      check(localStorage.getItem(k) === text);
    }
  } catch (e) {
    for (const k of Object.keys(data))
      if (allowed(k)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(old)) localStorage.setItem(k, v);
    throw e;
  }
  location.reload();
}
export function backup({ modal, sheet, $, icon, motivation }) {
  return function settings() {
    modal(
      "Einstellungen",
      `<button class="rowBtn" id="color">${icon("sun")} Ansicht wechseln</button><button id="book" class="rowBtn">${icon("book-open")} ${$("#changeBookButton").textContent}</button><button id="motion" class="rowBtn">Animationen · ${document.body.classList.contains("still") ? "Aus" : "An"}</button><button id="statsBtn" class="rowBtn">Statistik und Erinnerungen</button><h3>Lokale Sicherung</h3><p>Wörter, Termine, Lernzeit, XP, Aufgaben und Notizen. Die PDF bleibt separat im Browser. Vor dem Import bitte andere Tabs dieser Version schließen.</p><button class="cta wide" id="exportAll">${icon("download")} Sicherung speichern</button><label class="rowBtn">JSON zusammenführen<input type="file" id="restore" accept=".json"></label><div id="preview" role="status"></div><button id="apply" hidden class="cta wide">Zusammenführen und neu laden</button>`,
    );
    if (localStorage.getItem("dm-before-import")) {
      const button = document.createElement("button");
      button.className = "rowBtn";
      button.textContent = "Stand vor letztem Import herunterladen";
      button.onclick = () => {
        const old = JSON.parse(localStorage.getItem("dm-before-import"));
        download(
          Object.fromEntries(
            Object.entries(old)
              .filter(([k]) => allowed(k))
              .map(([k, v]) => [k, json(k) ? JSON.parse(v) : v]),
          ),
        );
      };
      sheet.append(button);
    }
    $("#color").onclick = () => $("#themeToggle").click();
    $("#motion").onclick = () => {
      localStorage.setItem(
        "dm-still",
        document.body.classList.toggle("still") ? "1" : "0",
      );
      settings();
    };
    $("#book").onclick = () => {
      sheet.close();
      $("#changeBookButton").click();
    };
    $("#statsBtn").onclick = () => {
      sheet.close();
      $("#dash").click();
    };
    $("#exportAll").onclick = () => download(snapshot());
    $("#restore").onchange = async (e) => {
      const btn = $("#apply"),
        preview = $("#preview");
      btn.hidden = true;
      try {
        const raw = JSON.parse(await e.target.files[0].text(), (k, v) => {
          check(!["__proto__", "constructor", "prototype"].includes(k));
          return v;
        });
        const data =
          raw.format === "DeutschMeister-2"
            ? raw.data
            : raw.version === 1 && raw.cards
              ? { [C]: { cards: raw.cards, reviewDates: raw.reviewDates } }
              : null;
        const before = snapshot(),
          after = merge(before, data);
        preview.textContent = `Karten: ${before[C]?.cards.length || 0} → ${after[C]?.cards.length || 0} · XP: ${before[M]?.xp || 0} → ${after[M]?.xp || 0} · Abgeschlossen: ${Object.values(after[P] || {}).filter((m) => m.done).length} · Separat gesichert: ${after["dm-conflicts"]?.length || 0}`;
        btn.hidden = false;
        btn.onclick = () => {
          try {
            motivation.pauseStudyTimer({ silent: true });
            const latest = snapshot();
            commit(merge(latest, data));
          } catch (err) {
            preview.textContent = err.message;
          }
        };
      } catch (err) {
        preview.textContent = "Import abgebrochen · " + err.message;
      }
    };
  };
}
