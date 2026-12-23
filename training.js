import { dateKey } from "./motivation-core.js";
import { isDue } from "./flashcard-core.js?v=3";
const mix = (a) =>
  a
    .map((x) => [Math.random(), x])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
const norm = (s) => s.normalize("NFC").trim().replace(/\s+/g, " ");
function gap(c) {
  const example = c.example || "";
  const term = c.term.replace(/^(der|die|das) /i, "");
  if (!term || example.split(term).length !== 2) return "";
  const [a, b] = example.split(term);
  return /[\p{L}\p{N}]$/u.test(a) || /^[\p{L}\p{N}]/u.test(b)
    ? ""
    : a + "____" + b;
}
export function training({ $, icon, flashcards, motivation }) {
  const area = $("#atlas");
  const modes = [
    ["sparkles", "Tageschallenge", "5 Wörter · gemischte Übungen"],
    ["layers", "Karteikarten", "Aufdecken und selbst bewerten"],
    ["list-checks", "Auswahl", "Die passende Bedeutung finden"],
    ["keyboard", "Schreiben", "Das deutsche Wort eingeben"],
    ["pencil", "Lückentext", "Das fehlende Wort im Satz ergänzen"],
  ];
  let session;
  function home() {
    const cards = flashcards.cards(),
      due = cards.filter((c) => isDue(c));
    area.innerHTML = `<section class="trainer"><small class="tag">WORTSCHATZ / C1</small><h2>Training</h2><p>${due.length} fällig · ${cards.length} gespeichert · Nur deine Bewertung ändert den Termin.</p>
 ${session ? '<button id="resume" class="cta">Runde fortsetzen</button>' : ""}
 <div class="modes">${modes.map(([i, name, hint], k) => `<button class="mode" data-mode="${k}"><span class="badgeIcon">${icon(i)}</span><strong>${name}</strong><p>${hint}</p></button>`).join("")}</div><p id="feedback" role="status"></p><button id="library" class="chip">Wörter verwalten →</button></section>`;
    $("#library").onclick = () => $("#vocabViewButton").click();
    if (session) $("#resume").onclick = question;
    area.querySelectorAll("[data-mode]").forEach(
      (b) =>
        (b.onclick = () => {
          const mode = +b.dataset.mode;
          const possible = (c) => mode !== 4 || gap(c);
          const pool = [
            ...mix(due.filter(possible)),
            ...mix(cards.filter((c) => !isDue(c) && possible(c))),
          ];
          if (!pool.length) {
            $("#feedback").textContent = cards.length
              ? "Speichere einen Beispielsatz, der das Wort genau einmal enthält."
              : "Füge zuerst Wörter aus einem Modul oder eigene Karten hinzu.";
            return;
          }
          session = { mode, deck: pool.slice(0, 5), i: 0, correct: 0 };
          question();
        }),
    );
  }
  function question() {
    const s = session,
      c = s.deck[s.i];
    if (!c) {
      if (s.mode === 0 && s.correct === s.deck.length && s.deck.length === 5)
        motivation.award({
          id: "challenge:" + dateKey(),
          xp: 15,
          units: 1,
          kind: "practice",
          label: "Tageschallenge",
        });
      area.innerHTML = `<div class="quiz win">${icon("trophy")}<h2>Runde geschafft</h2><p>${s.correct} von ${s.deck.length} gelöst</p><button id="back" class="cta">Zum Training</button></div>`;
      session = null;
      $("#back").onclick = home;
      return;
    }
    if (!flashcards.cards().some((x) => x.id === c.id)) {
      session = null;
      home();
      return;
    }
    let kind = s.mode || [2, 3, 4, 2, 3][s.i];
    if (kind === 4 && !gap(c)) kind = 3;
    const others = [
      ...new Set(
        flashcards
          .cards()
          .filter((x) => norm(x.term) !== norm(c.term))
          .map((x) => x.meaning),
      ),
    ].filter((m) => norm(m) !== norm(c.meaning));
    if (kind === 2 && !others.length) kind = 1;
    const target = kind === 4 ? c.term.replace(/^(der|die|das) /i, "") : c.term;
    area.innerHTML = `<section class="quiz"><div class="dialogHead"><small class="tag">${modes[kind][1]} · ${s.i + 1} / ${s.deck.length}</small><button class="chip" id="pause">Pause</button></div><progress max="${s.deck.length}" value="${s.i + 1}"></progress><p>${modes[kind][2]}</p><h2 id="ask"></h2><div id="answer"></div><p id="reward" role="status"></p></section>`;
    $("#pause").onclick = home;
    $("#ask").textContent =
      kind === 4 ? gap(c) : kind === 3 ? c.meaning : c.term;
    const box = $("#answer");
    function reveal(ok) {
      if (s.answered === undefined) {
        s.answered = ok;
        if (ok) {
          s.correct++;
          const a = motivation.award({
            id: "practice:" + dateKey() + ":" + c.id,
            xp: 5,
            units: 1,
            kind: "practice",
            label: "Training",
          });
          s.message = a.awarded
            ? "Richtig · +5 XP"
            : "Richtig · heute schon belohnt";
        } else
          s.message =
            kind === 1 ? "Wie gut kanntest du das Wort?" : "Noch einmal üben";
      }
      $("#reward").textContent = s.message;
      box.innerHTML =
        '<h3></h3><p></p><p>Deine Bewertung</p><div class="ratings"></div><button class="chip" id="skip">Ohne Bewertung weiter →</button>';
      box.querySelector("h3").textContent = c.term + " · " + c.meaning;
      box.querySelector("p").textContent = c.example || "";
      const next = () => {
        s.i++;
        delete s.answered;
        question();
      };
      for (let [rating, label] of Object.entries({
        again: "Noch mal",
        hard: "Schwer",
        good: "Gut",
        easy: "Leicht",
      })) {
        const b = document.createElement("button");
        b.className = "chip";
        b.textContent = label;
        b.onclick = () => {
          flashcards.manual(c.id, rating);
          if (kind === 1 && ["good", "easy"].includes(rating)) s.correct++;
          next();
        };
        $(".ratings").append(b);
      }
      $("#skip").onclick = next;
    }
    if (s.answered !== undefined) return reveal(s.answered);
    if (kind === 1) {
      box.innerHTML = '<button class="cta">Aufdecken</button>';
      box.firstChild.onclick = () => reveal(false);
    } else if (kind === 2)
      for (const meaning of mix([c.meaning, ...mix(others).slice(0, 3)])) {
        const b = document.createElement("button");
        b.className = "rowBtn";
        b.textContent = meaning;
        b.onclick = () => reveal(meaning === c.meaning);
        box.append(b);
      }
    else {
      box.innerHTML =
        '<form><input required aria-label="Antwort" autocomplete="off" spellcheck="false" placeholder="Deine Antwort"><button class="cta">Prüfen</button></form>';
      box.firstChild.onsubmit = (e) => {
        e.preventDefault();
        reveal(norm(box.querySelector("input").value) === norm(target));
      };
      box.querySelector("input").focus();
    }
  }
  return home;
}
