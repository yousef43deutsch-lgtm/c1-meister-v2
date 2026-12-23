import icons from "./art/icons.js";
import { panorama } from "./landscape.js";
import { training } from "./training.js";
import { backup } from "./backup.js?v=photos3";
import { isDue } from "./flashcard-core.js?v=3";
const $ = (s) => document.querySelector(s);
const icon = (id) =>
  `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${icons[id] || icons.star}</svg>`;
const pad = (n) => String(n).padStart(2, "0");
export function aurora(ctx) {
  const {
    chapters,
    progress,
    flashcards,
    motivation,
    current,
    selectModule,
    copyText,
    openChatGpt,
  } = ctx;
  document.body.classList.toggle(
    "still",
    localStorage.getItem("dm-still") === "1",
  );
  const shell = $(".app-shell"),
    atlas = $("#atlas"),
    sheet = $("#sheet");
  const all = chapters.flatMap((c) => c.modules);
  const done = (m) => !!progress[m.id]?.done;
  let selected =
    localStorage.getItem("dm-current") && !done(current())
      ? current()
      : all.find((m) => !done(m)) || current();
  const chapterOf = (m) => chapters.find((c) => c.modules.includes(m));
  let chapter = chapterOf(selected),
    roomY = 0;
  function modal(title, html) {
    sheet.innerHTML = `<div class="dialogHead"><h2>${title}</h2><button class="square" id="dismiss" aria-label="Schließen">${icon("x")}</button></div>${html}`;
    $("#dismiss").onclick = () => sheet.close();
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
  }
  const ui = { ...ctx, modal, icon, $, sheet };
  const train = training(ui);
  const settings = backup(ui);
  $(".brand-mark").innerHTML = icon("mountain");
  $(".brand p").remove();
  $(".brand").onclick = () => go("map");
  for (let [id, key] of [
    ["pathTab", "map"],
    ["lessonViewButton", "book-open"],
    ["vocabViewButton", "layers"],
    ["trainTab", "zap"],
  ])
    $("#" + id).insertAdjacentHTML("afterbegin", icon(key));
  $(".top-actions").insertAdjacentHTML(
    "beforeend",
    `<button id="dash" class="square" aria-label="Statistik">${icon("chart-no-axes-column")}</button><button class="square" aria-label="Einstellungen & Sicherung" id="prefs">${icon("settings")}</button>`,
  );
  $("#prefs").onclick = settings;
  $("#dash").onclick = () => $("#motivationDashboard").click();
  $("#pathTab").onclick = () => go("map");
  $("#trainTab").onclick = () => go("training");
  $("#lessonViewButton").addEventListener("click", () => go("lesson"));
  $("#vocabViewButton").addEventListener("click", () => go("words"));
  function go(view) {
    if (shell.dataset.view === "lesson") roomY = window.scrollY;
    shell.dataset.view = view;
    document.body.classList.remove("focused");
    $("#zoom").innerHTML = icon("expand") + " Lesemodus";
    ["map", "lesson", "words", "training"].forEach((v, i) =>
      $(".workspace-switcher").children[i].classList.toggle(
        "active",
        view === v,
      ),
    );
    atlas.hidden = ["lesson", "words"].includes(view);
    if (view === "map") draw();
    if (view === "training") train();
    if (view === "lesson") $(".layout").classList.remove("workspace-hidden");
    window.scrollTo({
      top: view === "lesson" ? roomY : 0,
      behavior: "instant",
    });
  }
  function enter(m) {
    if (m !== current()) {
      selectModule(chapterOf(m), m);
      roomY = 0;
      window.scrollTo(0, 0);
    }
    localStorage.setItem("dm-current", m.id);
    $("#lessonViewButton").click();
  }
  function choose(c, m) {
    chapter = c;
    selected = m || c.modules.find((m) => !done(m)) || c.modules[5];
    draw();
  }
  function draw() {
    const cards = flashcards.cards(),
      due = cards.filter((c) => isDue(c)).length;
    const n = chapter.number,
      ms = chapter.modules,
      k = ms.indexOf(selected);
    const count = all.filter(done).length;
    const coords = [
      [10, 62],
      [26, 39],
      [41, 65],
      [58, 41],
      [74, 61],
      [90, 36],
    ];
    const points = coords.map(([x, y]) => [x * 12, y * 4.4]);
    function road(end) {
      return points
        .slice(0, end)
        .map(([x, y], i) =>
          i
            ? `C${x - 95} ${points[i - 1][1]} ${x - 95} ${y} ${x} ${y}`
            : `M${x} ${y}`,
        )
        .join(" ");
    }
    const step = ms.findIndex((m) => !done(m));
    atlas.innerHTML = `<div class="pathTitle"><div><small class="tag">ASPEKTE NEU  /  C1</small><h2>Dein Lernpfad</h2></div>
 <div class="scores"><button id="xp">${icon("zap")} ${$("#motivationXp").textContent}</button><button id="streak">${icon("flame")} ${$("#motivationStreak").textContent}</button><button id="goal">${icon("target")} ${$("#motivationDaily").textContent} <span>heute</span></button></div></div>
 <div class="mapBox"><div class="chapterHead">
 <button id="chapterMenu"><span class="tag">KAPITEL ${pad(n)} / 10</span><strong>${chapter.title} ⌄</strong></button>
 <div class="chapterRight"><span>${ms.filter(done).length} von 6</span>
 <button class="square" aria-label="Vorheriges Kapitel" id="prev" ${n === 1 ? "disabled" : ""}>${icon("chevron-left")}</button>
 <button class="square" aria-label="Nächstes Kapitel" id="next" ${n === 10 ? "disabled" : ""}>${icon("chevron-right")}</button></div></div>
 <div class="routeScroll"><div class="route">${panorama(n)}
 <svg class="road" viewBox="0 0 1200 440" preserveAspectRatio="none"><path d="${road(6)}" stroke="#0e163e" stroke-width="10" opacity=".55"/><path d="${road(6)}" stroke="white" stroke-width="4" stroke-dasharray="3 12"/><path d="${road(step < 0 ? 6 : step + 1)}" stroke="#51f5ca" stroke-width="5"/></svg>
 ${ms.map((m, i) => `<button class="station ${done(m) ? "cleared" : ""}" style="left:${coords[i][0]}%;top:${coords[i][1]}%;--d:${i * 70}ms" data-step="${i}" aria-pressed="${k === i}"><i>${icon(done(m) ? "check" : ["book-open", "clock-3", "users", "smartphone", "house", "trophy"][n === 1 ? i : i === 5 ? 5 : 0])}</i><b><small>${done(m) ? "✓ " : ""}${i === 5 ? "RÜCKSCHAU" : "LEVEL " + pad((n - 1) * 6 + i + 1)}</small>${m.title}</b></button>`).join("")}
 </div></div>
 <div class="selected"><div class="badgeIcon">${icon(k === 5 ? "trophy" : "book-open")}</div><div><small class="tag">${done(selected) ? "ABGESCHLOSSEN" : selected.kind.toUpperCase()} · S. ${selected.pageStart}–${selected.pageEnd}</small><h3>${selected.title}</h3><p>${selected.goal}</p></div>
 <button id="enter" class="cta">${done(selected) ? "Wiederholen" : selected === current() && localStorage.getItem("dm-current") ? "Weiterlernen" : "Lektion starten"} ${icon("arrow-right")}</button></div></div>
 <div class="bottomCards"><button id="reviewNow"><i class="badgeIcon violet">${icon("layers")}</i><div><strong>${due ? due + " Wörter fällig" : "Worttraining"}</strong><p>${due ? "Jetzt wiederholen" : "Deine tägliche Challenge"}</p></div>${icon("arrow-right")}</button>
 <button id="overall"><i class="badgeIcon">${icon("mountain")}</i><div><strong>Kursfortschritt</strong><p>${count} von 60 Lektionen</p></div><b>${Math.round((count / 60) * 100)}%</b><span class="bar"><i style="width:${(count / 60) * 100}%"></i></span></button>
 <button id="rank"><i class="badgeIcon gold">${icon("trophy")}</i><div><strong>${$("#motivationLevel").textContent}</strong><p>${$("#motivationNext").textContent}</p></div>${icon("arrow-right")}</button></div>`;
    const sc = $(".routeScroll");
    sc.scrollLeft = (coords[k][0] / 100) * sc.scrollWidth - sc.clientWidth / 2;
    $("#prev").onclick = () => choose(chapters[n - 2]);
    $("#next").onclick = () => choose(chapters[n]);
    $("#chapterMenu").onclick = $("#overall").onclick = () => {
      modal(
        "Kapitel wählen",
        chapters
          .map(
            (c) =>
              `<button class="rowBtn" data-n="${c.number}">${pad(c.number)} · ${c.title}<span>${c.modules.filter(done).length}/6</span></button>`,
          )
          .join(""),
      );
      sheet.querySelectorAll("[data-n]").forEach(
        (b) =>
          (b.onclick = () => {
            sheet.close();
            choose(chapters[b.dataset.n - 1]);
          }),
      );
    };
    atlas.querySelectorAll("[data-step]").forEach(
      (b) =>
        (b.onclick = () => {
          const m = ms[b.dataset.step];
          if (m === selected) return enter(m);
          const top = scrollY;
          choose(chapter, m);
          window.scrollTo(0, top);
          $(".station[aria-pressed=true]").focus({ preventScroll: true });
        }),
    );
    $("#enter").onclick = () => enter(selected);
    if (k === 5) {
      $("#enter").insertAdjacentHTML(
        "beforebegin",
        '<button class="chip" id="repeatNow">Worttraining</button>',
      );
      $("#repeatNow").onclick = () => go("training");
    }
    $("#reviewNow").onclick = () => go("training");
    for (const id of ["xp", "goal", "streak", "rank"])
      $("#" + id).onclick = $("#dash").onclick;
  }
  $("#markComplete").addEventListener("click", () => {
    const m = current(),
      i = all.indexOf(m);
    selected = m;
    chapter = chapterOf(m);
    if (!done(m)) return;
    $("#endLesson").click();
    localStorage.setItem("dm-current", m.id);
    selected =
      all.slice(i + 1).find((x) => !done(x)) || all.find((x) => !done(x)) || m;
    chapter = chapterOf(selected);
    modal(
      "Level geschafft!",
      `<div class="win">${icon("trophy")}<h3>${m.title} ✓</h3><p>${all.filter(done).length} von 60 Lektionen abgeschlossen</p></div><button class="cta wide" id="onward">Zum Lernpfad ${icon("arrow-right")}</button><button class="rowBtn" id="rev">Wörter wiederholen ${icon("layers")}</button>`,
    );
    $("#onward").onclick = () => {
      sheet.close();
      go("map");
    };
    $("#rev").onclick = () => {
      sheet.close();
      go("training");
    };
  });
  $(".chapter-list").addEventListener("click", () => {
    selected = current();
    chapter = chapterOf(selected);
    localStorage.setItem("dm-current", selected.id);
    roomY = 0;
  });
  $(".session-actions").insertAdjacentHTML(
    "afterbegin",
    `<button class="cta" id="copyDirect">Prompt kopieren</button><button class="chip" id="chat">ChatGPT ↗</button>`,
  );
  $("#copyDirect").onclick = () => {
    ctx.begin();
    return copyText(
      $("#fallbackPromptText").value,
      $("#copyDirect"),
      "Prompt kopieren",
    );
  };
  $("#chat").onclick = openChatGpt;
  $(".page-panel .panel-heading").insertAdjacentHTML(
    "afterend",
    `<div class="tools"><button id="zoom" class="chip">${icon("expand")} Lesemodus</button><button id="add" class="chip">+ Wort</button><button id="memo" class="chip">${icon("notebook-pen")} Notiz</button><button id="finish" class="chip">✓ Abschluss</button></div>`,
  );
  $("#zoom").onclick = () => {
    const on = document.body.classList.toggle("focused");
    $("#zoom").innerHTML =
      icon(on ? "shrink" : "expand") + (on ? " Zurück" : " Lesemodus");
    $(".page-panel").scrollIntoView();
  };
  $("#finish").onclick = () => {
    if (done(current())) go("map");
    else $("#markComplete").click();
  };
  $("#memo").onclick = () => {
    const form = $("#noteForm"),
      parent = form.parentElement,
      after = form.nextSibling;
    modal(
      "Notiz · " + current().title,
      "<p>Wähle den Eintragstyp für dieses Modul.</p>",
    );
    sheet.append(form);
    const restore = () => {
      parent.insertBefore(form, after);
      form.removeEventListener("submit", finish);
    };
    function finish(e) {
      if (e.defaultPrevented && !$("#lessonNote").value) sheet.close();
    }
    form.addEventListener("submit", finish);
    sheet.addEventListener("close", restore, { once: true });
    $("#lessonNote").focus();
  };
  $("#lessonNote").oninput = (e) =>
    localStorage.setItem("dm-draft-" + current().id, e.target.value);
  $("#add").onclick = () => {
    if ($("#createVocabularyCards").disabled) {
      modal("Bildsuche läuft", "Bitte kurz warten.");
      return;
    }
    modal(
      "Wort speichern",
      '<form id="newterm"><label>Wort<input required maxlength="160"></label><label>Bedeutung<input required maxlength="300"></label><label>Beispiel<input maxlength="500"></label><button class="cta">Speichern</button></form>',
    );
    $("#newterm").onsubmit = (e) => {
      e.preventDefault();
      const fields = Array.from(sheet.querySelectorAll("input"), (a) =>
        a.value.trim().replaceAll("|", " "),
      );
      if (!fields[0] || !fields[1]) return;
      if (
        flashcards
          .cards()
          .some((c) => c.term === fields[0] && c.meaning === fields[1])
      ) {
        sheet.querySelector("h2").textContent = "Wort bereits gespeichert";
        return;
      }
      const old = $("#vocabularyInput").value;
      $("#vocabularyInput").value = fields.join(" | ");
      const auto = $("#autoImageSearch"),
        saved = auto.checked;
      auto.checked = false;
      flashcards.setActiveModule(current().id);
      $("#createVocabularyCards").click();
      auto.checked = saved;
      $("#vocabularyInput").value = old;
      sheet.close();
    };
  };
  new MutationObserver(() => {
    if (shell.dataset.view !== "map" || !$("#xp")) return;
    const set = (sel, id) => {
      const n = $(sel);
      if (n && n.childNodes[1])
        n.childNodes[1].textContent = " " + $(id).textContent + " ";
    };
    set("#xp", "#motivationXp");
    set("#goal", "#motivationDaily");
    set("#streak", "#motivationStreak");
    $("#rank strong").textContent = $("#motivationLevel").textContent;
    $("#rank p").textContent = $("#motivationNext").textContent;
  }).observe($("#motivationXp"), { childList: true });
  go("map");
}
