'use strict';

const iconPaths = {
  book: '<path d="M12 7v14M3 18V5c3-1 6-1 9 2 3-3 6-3 9-2v13c-3-1-6-1-9 2-3-3-6-3-9-2Z"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  headphones: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="7" rx="2"/><rect x="17" y="12" width="4" height="7" rx="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  pen: '<path d="M12 20h9M17 3a2.8 2.8 0 0 1 4 4L9 19l-5 1 1-5Z"/>',
  archive: '<path d="M4 8v12h16V8M3 4h18v4H3zM10 12h4"/>',
};
const icon = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + iconPaths[name] + '</svg>';
const mark = (name) => '<i data-icon="' + name + '">' + icon(name) + '</i>';

const main = document.querySelector('main');
const status = document.querySelector('#status');
const h = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const wordsCount = (value) => value.trim() ? value.trim().split(/\s+/).length : 0;
const formatClock = (value) => [Math.floor(value / 60), value % 60].map((part) => String(part).padStart(2, '0')).join(':');
const route = (mode) => '#lernen?modus=' + mode;
const promptRoute = (id, type) => '#prompts?' + new URLSearchParams({ einheit: id, vorlage: type });
const dateLabel = (value) => new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(new Date(value));
let state = newState();
let notification;
let tick;

function announce(message) {
  clearTimeout(notification);
  status.textContent = message;
  notification = setTimeout(() => { status.textContent = ''; }, 5000);
}
function persist(next = state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    state = next;
    return true;
  } catch {
    announce('Der Browser konnte den Stand nicht speichern. Lade eine Sicherung über den Verlauf herunter.');
    return false;
  }
}
function initialize() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state = parseBackup(raw);
      return;
    }
    const preview = JSON.parse(localStorage.getItem('c1-meister-design-preview-v1'));
    for (const mode of Object.keys(MODES)) {
      const draft = preview?.drafts?.[mode];
      if (!clean(draft?.topic).trim() && !clean(draft?.notes).trim()) continue;
      state.drafts[mode] = normalizeSession({ step: draft.step > 0 ? 1 : 0, updatedAt: Date.now(),
        fields: { topic: draft.topic, [mode === 'schnell' ? 'expressions' : 'words']: draft.notes } }, mode);
    }
    if (Object.hasOwn(state.drafts, preview?.lastMode)) state.lastMode = preview.lastMode;
    if (Object.keys(state.drafts).length) persist();
  } catch {
    announce('Der gespeicherte Stand konnte nicht gelesen werden.');
  }
}
function external(url) {
  try {
    const resolved = new URL(url);
    return ['https:', 'http:'].includes(resolved.protocol) ? resolved.href : '';
  } catch { return ''; }
}
function header(section, detail = '') {
  return '<header class="topline"><span>' + section + '</span><span>' + detail + '</span></header>';
}
function download(contents, name, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportAnki(entries) {
  if (!entries.length) return announce('Es gibt keine Einträge zum Exportieren.');
  download(ankiCsv(entries), 'c1-meister-anki.csv', 'text/csv;charset=utf-8');
}

function home() {
  const draft = state.drafts[state.lastMode];
  const resume = Boolean(draft?.fields.topic.trim());
  const count = vocabulary(state).length;
  const day = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  main.innerHTML = `
    <div class="wrap">
      ${header('Mein Lernraum', day)}
      <div class="intro"><h1>Heute</h1><p>Deine nächste Deutsch-Einheit im Überblick.</p></div>
      <section class="hero" aria-labelledby="resume-title">
        <div class="hero-copy">
          <div class="eyebrow">${mark(resume ? 'clock' : 'book')} ${resume ? MODES[draft.mode].label : 'Deutsch · C1'}</div>
          <h2 id="resume-title">${resume ? 'Deine letzte <em>Einheit.</em>' : 'Zeit für <em>Deutsch.</em>'}</h2>
          <p>${resume ? h(draft.fields.topic) : 'Hör eine Folge und bring neue Ausdrücke ins Gespräch.'}</p>
          <a class="btn" href="${route(resume ? draft.mode : 'schnell')}">${mark('play')} ${resume ? 'Weiterlernen' : 'Einheit starten'}</a>
        </div>
        <div class="art" aria-hidden="true"><div class="orb"></div><div class="notebook"><small>DEUTSCH · C1</small><strong>Worte<br>in <em>Aktion.</em></strong><div class="ruling"></div></div><span class="note-tag">ins Gespräch</span></div>
      </section>
      <section aria-labelledby="modes-title">
        <div class="section-heading"><h2 id="modes-title">Lerneinheiten</h2></div>
        <div class="mode-grid">
          ${modeCard('schnell', 'clock', 'Hören, aufnehmen und kurz sprechen.')}
          ${modeCard('intensiv', 'layers', 'Eine Folge Schritt für Schritt durcharbeiten.')}
        </div>
      </section>
      <section class="home-shortcuts" aria-label="Deine Lerndaten">
        <a href="#wortschatz"><span>${mark('book')} Wortschatz</span><small>${count} ${count === 1 ? 'Eintrag' : 'Einträge'}</small></a>
        <a href="#prompts"><span>${mark('pen')} Prompts</span><small>3 Vorlagen</small></a>
        <a href="#verlauf"><span>${mark('archive')} Verlauf</span><small>${state.history.length} ${state.history.length === 1 ? 'Einheit' : 'Einheiten'}</small></a>
      </section>
    </div>`;
}
function modeCard(mode, symbol, description) {
  const info = MODES[mode];
  const draft = state.drafts[mode];
  return `<a class="mode-card" href="${route(mode)}"><span class="mode-icon">${mark(symbol)}</span><div>
    <h3>${info.label}</h3><p>${description}</p><small>${draft?.step ? 'Fortsetzen · Schritt ' + draft.step + ' / ' + info.steps.length : info.steps.length + ' Schritte'}</small></div></a>`;
}

const LEVELS = { schwer: 'Schwer', mittel: 'Teilweise verstanden', gut: 'Gut verstanden' };
function renderField([key, label, kind], fields) {
  const common = ' name="' + key + '"';
  const value = fields[key];
  if (kind === 'check') return `<label class="check-field"><input type="checkbox"${common}${value ? ' checked' : ''} required> ${label}</label>`;
  if (kind === 'level') {
    const options = key === 'before' ? { 50: 'Etwa 50 %', 70: 'Etwa 70 %', 90: 'Etwa 90 %' } : LEVELS;
    return `<label>${label}<select${common}${key === "after" ? " required" : ""}><option value="">Bitte auswählen</option>${Object.entries(options).map(([key, label]) => `<option value="${key}"${key === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
  }
  if (kind === 'input' || kind === 'url') return `<label>${label}<input${common} type="${kind === 'url' ? 'url' : 'text'}" value="${h(value)}"${key === 'topic' ? ' maxlength="200" required' : ''}></label>`;
  return `<label>${label}<textarea${common} rows="${key === 'writing' ? 8 : 4}"${key === "corrected" ? " required" : ""}>${h(value)}</textarea></label>`;
}

const inlineTypes = { quick: 'speaking', full: 'speaking', analysis: 'vocabulary', writing: 'writing' };
const makePrompt = (kind, session) => promptText(inlineTypes[kind], promptInputs(session), { short: kind === 'quick' });
function promptBox(kind, session) {
  const isAnalysis = kind === 'analysis';
  return `<div class="prompt-panel">
    <label>Dein Prompt<textarea class="prompt-output" id="prompt" rows="6" readonly>${h(makePrompt(kind, session))}</textarea></label>
    <div class="actions"><button class="btn secondary" type="button" id="copy">${mark('copy')} Prompt kopieren</button>
      <a class="btn secondary" target="_blank" rel="noopener noreferrer" href="${isAnalysis ? 'https://notebooklm.google.com/' : 'https://chatgpt.com/'}">${isAnalysis ? 'NotebookLM' : 'ChatGPT'} öffnen</a>
      <a class="btn quiet" href="${h(promptRoute(session.id, inlineTypes[kind]))}">In Prompts öffnen</a></div>
  </div>`;
}
async function copyPrompt(output) {
  try {
    await navigator.clipboard.writeText(output.value);
    announce('Prompt kopiert.');
  } catch {
    output.focus();
    output.select();
    announce('Prompt markiert. Kopiere ihn über das Menü oder mit Strg+C.');
  }
}

function elapsed(clock, now = Date.now()) {
  return clock.elapsed + (clock.startedAt ? Math.max(0, Math.floor((now - clock.startedAt) / 1000)) : 0);
}
function showTimer(session, choices) {
  const initialDuration = choices[0];
  const clock = session.clocks[session.step] ??= { duration: initialDuration, elapsed: 0, startedAt: 0 };
  const durationChoices = choices.length > 1 ? `<label>Übungsdauer<select id="duration">${choices.map((duration) =>
    `<option value="${duration}"${duration === clock.duration ? ' selected' : ''}>${duration / 60} Minuten</option>`).join('')}</select></label>` : '';
  return `<div class="timer-box"><div><div class="eyebrow">${mark('clock')} ${clock.duration === 'up' ? 'Stoppuhr' : 'Countdown'}</div>
    <output id="clock" role="timer" class="clock">00:00</output></div>
    <div class="actions clock-actions">${durationChoices}<button class="btn secondary" type="button" id="clock-toggle">Start</button>
    <button class="btn quiet" type="button" id="clock-reset">Zurücksetzen</button></div></div>`;
}
function bindTimer(session) {
  const clock = session.clocks[session.step];
  const toggle = main.querySelector('#clock-toggle');
  const output = main.querySelector('#clock');
  const draw = () => {
    const total = elapsed(clock);
    const remaining = clock.duration === 'up' ? total : Math.max(0, clock.duration - total);
    output.textContent = formatClock(remaining);
    if (clock.duration !== 'up' && remaining === 0 && clock.startedAt) {
      clock.elapsed = clock.duration;
      clock.startedAt = 0;
      persist();
      announce('Der Countdown ist abgelaufen.');
    }
    toggle.textContent = clock.startedAt ? 'Pause' : clock.duration !== 'up' && remaining === 0 ? 'Neu starten' : 'Start';
  };
  toggle.onclick = () => {
    if (clock.startedAt) {
      clock.elapsed = elapsed(clock);
      clock.startedAt = 0;
    } else {
      if (clock.duration !== 'up' && clock.elapsed >= clock.duration) clock.elapsed = 0;
      clock.startedAt = Date.now();
    }
    persist();
    draw();
  };
  main.querySelector('#clock-reset').onclick = () => {
    clock.elapsed = 0;
    clock.startedAt = 0;
    persist();
    draw();
  };
  const duration = main.querySelector('#duration');
  if (duration) duration.onchange = () => {
    clock.duration = Number(duration.value);
    clock.elapsed = 0;
    clock.startedAt = 0;
    persist();
    draw();
  };
  draw();
  tick = setInterval(draw, 250);
}

function summary(session) {
  const f = session.fields;
  const entries = entriesFor(session);
  const timed = Object.values(session.clocks).reduce((sum, clock) =>
    sum + (clock.duration === 'up' ? elapsed(clock) : Math.min(clock.duration, elapsed(clock))), session.previousSeconds);
  return `<dl class="summary"><div><dt>Folge</dt><dd>${h(f.topic)}</dd></div><div><dt>Wortschatz</dt><dd>${entries.length} Einträge</dd></div>
    <div><dt>Gestoppte Übungszeit</dt><dd>${formatClock(timed)}</dd></div>
    ${session.mode === 'intensiv' ? '<div><dt>Schreibaufgabe</dt><dd>' + wordsCount(f.writing) + ' Wörter</dd></div>' : ''}</dl>
    ${entries.length ? '<ul class="summary-terms">' + entries.map((entry) => '<li>' + h(entry.term) + '</li>').join('') + '</ul>' : ''}`;
}

function learning(mode) {
  const info = MODES[mode];
  const session = state.drafts[mode] ?? normalizeSession({}, mode);
  const { step, fields } = session;
  const setup = step === 0;
  const final = step === info.steps.length;
  const active = setup ? { title: 'Was möchtest du heute hören?', guide: 'Gib deiner Einheit einen Titel. Den Link zur Folge kannst du später jederzeit öffnen.',
    fields: [['topic', 'Folge oder Thema', 'input'], ['link', 'Link zur Folge (optional)', 'url']] } : info.steps[step - 1];
  const progress = info.steps.map((_, index) => {
    const number = index + 1;
    return `<li ${number <= step ? 'class="done"' : ''} ${number === step ? 'aria-current="step"' : ''}><span class="sr-only">Schritt ${number}</span></li>`;
  }).join('');
  const episodeLink = external(fields.link);
  const next = final ? 'Einheit speichern' : setup ? 'Einheit starten' : 'Weiter';
  main.innerHTML = `<div class="wrap learning">
    ${header('Lerneinheit', setup ? info.steps.length + ' Schritte' : 'Schritt ' + step + ' von ' + info.steps.length)}
    <div class="session-header"><h1 class="page-title">${info.label}</h1>
      ${setup ? '' : `<div class="session-meta"><p>${h(fields.topic)}</p>${episodeLink ? `<a class="btn secondary" href="${h(episodeLink)}" target="_blank" rel="noopener noreferrer">Folge öffnen</a>` : ''}</div>`}
    </div><ol class="steps" aria-label="Fortschritt">${progress}</ol>
    <form class="session-card"><h2>${active.title}</h2><p>${active.guide}</p>
      ${active.timer ? showTimer(session, active.timer) : ''}
      ${active.fields ? '<div class="fields">' + active.fields.map((field) => renderField(field, fields)).join('') + '</div>' : ''}
      ${active.count ? '<p id="word-count" class="muted-label">' + wordsCount(fields.writing) + ' / 120–180 Wörter</p>' : ''}
      ${active.prompt ? promptBox(active.prompt, session) : ''}
      ${active.export ? '<button class="btn secondary" type="button" id="session-export">Für Anki exportieren</button>' : ''}
      ${final ? summary(session) : ''}
      <div class="session-actions">${step ? '<button class="btn quiet" id="back" type="button">Zurück</button>' : '<a class="btn quiet" href="#heute">Zur Übersicht</a>'}
        <button class="btn" type="submit">${next}</button></div>
    </form>
  </div>`;
  const form = main.querySelector('form');
  const output = main.querySelector('#prompt');
  if (output) main.querySelector('#copy').onclick = () => copyPrompt(output);
  if (active.timer) bindTimer(session);
  if (active.export) main.querySelector('#session-export').onclick = () => exportAnki(entriesFor(session));
  if (step) main.querySelector('#back').onclick = () => advance(session, step - 1);

  form.oninput = (event) => {
    const input = event.target;
    if (!Object.hasOwn(fields, input.name)) return;
    input.setCustomValidity?.('');
    fields[input.name] = input.type === 'checkbox' ? input.checked : input.value;
    session.updatedAt = Date.now();
    state.drafts[mode] = session;
    state.lastMode = mode;
    persist();
    if (output) output.value = makePrompt(active.prompt, session);
    if (active.count) main.querySelector('#word-count').textContent = wordsCount(fields.writing) + ' / 120–180 Wörter';
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (setup && !fields.topic.trim()) {
      form.elements.topic.setCustomValidity('Bitte gib ein Thema oder einen Titel ein.');
      form.elements.topic.reportValidity();
      return;
    }
    if (setup && fields.link.trim() && !external(fields.link.trim())) {
      form.elements.link.setCustomValidity('Gib einen Link mit https:// oder http:// ein.');
      form.elements.link.reportValidity();
      return;
    }
    if (active.fields?.some(([key]) => key === 'corrected') && !fields.corrected.trim()) {
      form.elements.corrected.setCustomValidity('Trage mindestens einen korrigierten Satz ein.');
      form.elements.corrected.reportValidity();
      return;
    }
    if (final) finish(session);
    else advance(session, step + 1);
  };
}
function advance(session, step) {
  const clock = session.clocks[session.step];
  if (clock?.startedAt) {
    clock.elapsed = clock.duration === 'up' ? elapsed(clock) : Math.min(clock.duration, elapsed(clock));
    clock.startedAt = 0;
  }
  session.step = step;
  state.drafts[session.mode] = session;
  session.updatedAt = Date.now();
  state.lastMode = session.mode;
  persist();
  render(true);
}
function finish(session) {
  const drafts = { ...state.drafts };
  delete drafts[session.mode];
  const completed = { ...session, completedAt: Date.now() };
  const otherDraft = Object.values(drafts).find((item) => item.fields.topic.trim());
  if (persist({ ...state, drafts, history: [...state.history, completed], lastMode: otherDraft?.mode ?? session.mode })) {
    window.location.hash = '#verlauf';
    announce('Einheit im Verlauf gespeichert.');
  }
}

function categoryOptions() {
  return Object.entries(CATEGORIES).map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
}
function wordBank() {
  main.innerHTML = `<div class="wrap">
    ${header('Wortschatz')}
    <div class="intro"><h1 class="page-title">Wortschatz</h1><p>Ausdrücke aus deinen Einheiten und eigene Einträge.</p></div>
    <div class="bank-grid">
      <section class="session-card bank-list" aria-labelledby="bank-title">
        <div class="section-bar"><h2 id="bank-title">Deine Sammlung</h2><button type="button" class="btn secondary" id="all-export">Für Anki exportieren</button></div>
        <div class="fields filter-row">
          <label>Suche<input id="vocab-query" type="search" placeholder="Begriff oder Folge"></label>
          <label>Kategorie<select id="category-filter"><option value="">Alle Kategorien</option>${categoryOptions()}</select></label>
        </div>
        <div id="bank-results"></div>
      </section>
      <section class="session-card" aria-labelledby="add-title">
        <h2 id="add-title">Neuer Eintrag</h2>
        <form id="add-vocab"><div class="fields">
          <label>Begriff oder Struktur<input name="term" required maxlength="250"></label>
          <label>Kategorie<select name="category">${categoryOptions()}</select></label>
          <label>Beispielsatz oder Kontext<textarea name="context" maxlength="1600" rows="3"></textarea></label>
        </div><button class="btn" type="submit">Eintrag hinzufügen</button></form>
      </section>
    </div>
  </div>`;
  const query = main.querySelector('#vocab-query');
  const category = main.querySelector('#category-filter');
  const results = main.querySelector('#bank-results');
  const draw = () => {
    const needle = query.value.trim().toLocaleLowerCase('de');
    const visible = vocabulary(state).filter((entry) => (!category.value || category.value === entry.category) &&
      (entry.term + ' ' + entry.context).toLocaleLowerCase('de').includes(needle));
    results.innerHTML = visible.length ? `<p class="muted-label" aria-live="polite">${visible.length} ${visible.length === 1 ? 'Eintrag' : 'Einträge'}</p>
      <ul class="vocab-list">${visible.map((entry) => `<li><div><strong>${h(entry.term)}</strong><span class="tag">${CATEGORIES[entry.category]}</span></div>
        ${entry.context ? '<p>' + h(entry.context) + '</p>' : ''}</li>`).join('')}</ul>`
      : '<p class="empty" aria-live="polite">Keine passenden Einträge.</p>';
  };
  query.oninput = draw;
  category.onchange = draw;
  main.querySelector('#all-export').onclick = () => exportAnki(vocabulary(state));
  const form = main.querySelector('#add-vocab');
  form.elements.term.oninput = () => form.elements.term.setCustomValidity('');
  form.onsubmit = (event) => {
    event.preventDefault();
    const term = form.elements.term.value.trim();
    if (!term) {
      form.elements.term.setCustomValidity('Bitte gib einen Ausdruck ein.');
      form.elements.term.reportValidity();
      return;
    }
    const category = form.elements.category.value;
    const context = form.elements.context.value.trim();
    const entry = { id: newId(), term, category, context };
    if (vocabulary(state).some((item) => item.category === category &&
      item.term.toLocaleLowerCase('de') === term.toLocaleLowerCase('de') &&
      item.context.toLocaleLowerCase('de') === context.toLocaleLowerCase('de'))) {
      announce('Dieser Eintrag ist bereits in deiner Sammlung.');
      return;
    }
    if (persist({ ...state, manual: [...state.manual, entry] })) {
      form.reset();
      draw();
      announce('Eintrag hinzugefügt.');
    }
  };
  draw();
}
function historyCard(session) {
  const f = session.fields;
  const url = external(f.link);
  return `<details class="history-item">
    <summary><strong>${h(f.topic)}</strong><span>${MODES[session.mode].short}${session.completedAt > 1 ? ' · ' + dateLabel(session.completedAt) : ''}</span></summary>
    <div class="history-body">${summary(session)}
    ${[['overview', 'Notizen'], ['transcript', 'Transkriptausschnitt'], ['recap', 'Zusammenfassung'], ['recall', 'Erkannte Ausdrücke'],
      ['feedback', 'Feedback'], ['corrected', 'Korrigierte Sätze'], ['newSentences', 'Neue Sätze'], ['writing', 'Schreibaufgabe']]
      .filter(([key]) => f[key].trim()).map(([key, label]) => '<h3>' + label + '</h3><p>' + h(f[key]) + '</p>').join('')}
    <div class="actions">
    ${url ? `<a class="btn secondary" href="${h(url)}" target="_blank" rel="noopener noreferrer">Folge öffnen</a>` : ''}
    <a class="btn secondary" href="${h(promptRoute(session.id, 'speaking'))}">Prompt erstellen</a>
    </div>
    </div>
  </details>`;
}
function historyPage() {
  const completed = [...state.history].sort((a, b) => b.completedAt - a.completedAt);
  const active = Object.values(state.drafts).filter((draft) => draft.fields.topic.trim());
  main.innerHTML = `<div class="wrap learning">
    ${header('Verlauf')}
    <div class="intro"><h1 class="page-title">Verlauf</h1><p>Deine Einheiten und Sicherungen.</p></div>
    <section class="session-card history-list" aria-labelledby="history-title">
      <div class="section-bar"><h2 id="history-title">Meine Einheiten</h2></div>
      ${active.map((draft) => `<a class="history-draft" href="${route(draft.mode)}"><strong>${h(draft.fields.topic)}</strong><span>${MODES[draft.mode].short} · Fortsetzen</span></a>`).join('')}
      ${completed.map(historyCard).join('')}
      ${!completed.length ? '<p class="empty">Noch keine abgeschlossenen Einheiten.</p>' : ''}
    </section>
    <section class="session-card backup-card" aria-labelledby="backup-title">
      <h2 id="backup-title">Sicherung</h2><p>Die JSON-Sicherung enthält deinen Verlauf, Entwürfe und eigene Wortschatzeinträge. Alte C1-Meister-Sicherungen können hier importiert werden.</p>
      <div class="actions"><button type="button" class="btn secondary" id="backup-export">Sicherung herunterladen</button>
      <button type="button" class="btn secondary" id="backup-trigger">Sicherung importieren</button>
      <input type="file" accept=".json,application/json" id="backup-file" hidden></div>
      <p class="field-help">Der Import ergänzt vorhandene Einträge. Laufende Entwürfe haben Vorrang.</p>
    </section>
  </div>`;
  const picker = main.querySelector('#backup-file');
  main.querySelector('#backup-trigger').onclick = () => picker.click();
  main.querySelector('#backup-export').onclick = () =>
    download(JSON.stringify(state, null, 2), 'C1Meister_Backup_' + isoDate() + '.json', 'application/json');
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    try {
      const incoming = parseBackup(await file.text());
      const current = state;
      const merged = mergeBackup(current, incoming);
      if (!merged.drafts[merged.lastMode]?.fields.topic.trim()) {
        const resume = Object.values(merged.drafts).filter((item) => item.fields.topic.trim())
          .sort((a, b) => b.updatedAt - a.updatedAt)[0];
        if (resume) merged.lastMode = resume.mode;
      }
      if (!persist(merged)) return;
      const added = merged.history.length - current.history.length;
      const newDrafts = Object.keys(merged.drafts).length - Object.keys(current.drafts).length;
      const words = merged.manual.length - current.manual.length;
      if (window.location.hash === '#verlauf') {
        historyPage();
        main.querySelector('#backup-trigger').focus();
      }
      announce(`Import fertig. ${added} Einheiten, ${newDrafts} Entwürfe und ${words} eigene Einträge ergänzt.`);
    } catch {
      announce('Die Datei konnte nicht importiert werden. Verwende eine C1-Meister-JSON-Sicherung.');
    } finally {
      picker.value = '';
    }
  };
}
function render(focus = false) {
  clearInterval(tick);
  const [path, query] = window.location.hash.slice(1).split('?');
  const page = ['lernen', 'wortschatz', 'prompts', 'verlauf'].includes(path) ? path : 'heute';
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (page === 'lernen') {
    const mode = new URLSearchParams(query).get('modus');
    learning(Object.hasOwn(MODES, mode) ? mode : state.lastMode);
  } else if (page === 'wortschatz') wordBank();
  else if (page === 'prompts') promptPage(new URLSearchParams(query));
  else if (page === 'verlauf') historyPage();
  else home();

  if (focus) {
    const heading = main.querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
const promptFields = {
  speaking: [['topic', 'Thema oder Folgentitel', 'input'], ['expressions', 'Ausdrücke (optional)']],
  writing: [['writing', 'Dein deutscher Text'], ['expressions', 'Ausdrücke (optional)']],
  vocabulary: [['source', 'Text oder Transkriptausschnitt']],
};

function promptPage(params) {
  const sessions = new Map([...state.history, ...Object.values(state.drafts)]
    .filter((session) => session.fields.topic.trim())
    .sort((a, b) => (b.updatedAt || b.completedAt) - (a.updatedAt || a.completedAt))
    .map((session) => [session.id, session]));
  const candidate = params.get('einheit');
  const requested = params.get('vorlage');
  const active = state.drafts[state.lastMode];
  let session = sessions.get(candidate) ?? (candidate === null && active ? sessions.get(active.id) : undefined);
  let type = Object.hasOwn(PROMPT_TYPES, requested) ? requested : 'speaking';
  let input = promptInputs(session);
  const option = (item) => `<option value="${h(item.id)}"${item === session ? ' selected' : ''}>${h(item.fields.topic)} · ${MODES[item.mode].short}${item.completedAt > 1 ? ' · ' + dateLabel(item.completedAt) : item.completedAt ? '' : ' · Entwurf'}</option>`;
  main.innerHTML = `<div class="wrap">
    ${header('Prompts')}
    <div class="intro"><h1 class="page-title">Prompts</h1><p>Wähle eine Vorlage und nimm deine Übung mit in den Chat.</p></div>
    <fieldset class="prompt-types"><legend class="sr-only">Vorlage</legend>
      ${Object.entries(PROMPT_TYPES).map(([key, info]) => `<label class="prompt-type">
        <input type="radio" name="template" value="${key}"${key === type ? ' checked' : ''}>
        <span class="prompt-type-body"><span class="mode-icon">${mark(info.icon)}</span><span><strong>${info.title}</strong><small>${info.description}</small></span></span>
      </label>`).join('')}
    </fieldset>
    <div class="prompt-grid">
      <section class="session-card prompt-editor" aria-labelledby="prompt-input-title">
        <h2 id="prompt-input-title">Deine Eingaben</h2>
        <div class="fields prompt-source">
          <label>Aus einer Lerneinheit übernehmen<select id="prompt-session"><option value="">Eigene Eingaben</option>${[...sessions.values()].map(option).join('')}</select></label>
        </div>
        <div id="prompt-fields" class="fields"></div>
      </section>
      <section class="session-card prompt-preview" aria-labelledby="prompt-result-title">
        <div class="section-bar"><h2 id="prompt-result-title">Dein Prompt</h2><span class="tag" id="prompt-type-label"></span></div>
        <p id="prompt-note">Prüfe den Text, bevor du ihn kopierst.</p>
        <textarea id="workbench-output" class="prompt-output" rows="12" readonly aria-labelledby="prompt-result-title" aria-describedby="prompt-note"></textarea>
        <div class="actions">
          <button class="btn" type="button" id="workbench-copy">${mark('copy')} Prompt kopieren</button>
          <a class="btn secondary" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT öffnen</a>
        </div>
      </section>
    </div>
  </div>`;
  const fields = main.querySelector('#prompt-fields');
  const output = main.querySelector('#workbench-output');
  const copy = main.querySelector('#workbench-copy');
  const updateOutput = () => {
    output.value = promptText(type, input, { short: session?.mode === 'schnell' });
    const empty = !input[promptFields[type][0][0]].trim();
    copy.disabled = empty;
    main.querySelector('#prompt-note').textContent = empty ? 'Fülle das erste Feld aus, um den Prompt zu kopieren.' : 'Prüfe den Text, bevor du ihn kopierst.';
  };
  const drawFields = () => {
    fields.innerHTML = promptFields[type].map((field) => renderField(field, input)).join('');
    main.querySelector('#prompt-type-label').textContent = PROMPT_TYPES[type].title;
    updateOutput();
  };
  main.querySelector('.prompt-types').onchange = (event) => {
    if (!Object.hasOwn(PROMPT_TYPES, event.target.value)) return;
    type = event.target.value;
    drawFields();
  };
  main.querySelector('#prompt-session').onchange = (event) => {
    session = sessions.get(event.target.value);
    input = promptInputs(session);
    drawFields();
  };
  fields.oninput = (event) => {
    if (!Object.hasOwn(input, event.target.name)) return;
    input[event.target.name] = event.target.value;
    updateOutput();
  };
  copy.onclick = () => copyPrompt(output);
  drawFields();
}

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
document.querySelector('#skip').onclick = (event) => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
};
window.addEventListener('hashchange', () => render(true));
initialize();
render();
