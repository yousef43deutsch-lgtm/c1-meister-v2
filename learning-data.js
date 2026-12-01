'use strict';

const STORAGE_KEY = 'c1-meister-v2';
const MODES = {
  schnell: { label: 'Schnelle Einheit', short: 'Schnell', steps: [
    { title: 'Hören & Ausdrücke sammeln', guide: 'Höre die Folge und notiere 3–5 Ausdrücke, die du im Gespräch verwenden möchtest. Schreib einen pro Zeile.', fields: [['expressions', 'Ausdrücke']] },
    { title: 'Die Ein-Minuten-Aufnahme', guide: 'Fasse die Folge in einer Minute zusammen und benutze deine Ausdrücke. Nimm dich mit der Aufnahme-App deines Geräts auf.', timer: [60], fields: [['quickAudio', 'Ich habe meine Aufnahme gespeichert.', 'check']] },
    { title: 'Das Kurzgespräch', guide: 'Übe deine Ausdrücke in einem kurzen Gespräch über die Folge.', prompt: 'quick' },
    { title: 'Abschluss', guide: 'Prüfe deine Ausdrücke und speichere die Einheit im Verlauf.' },
  ] },
  intensiv: { label: 'Intensive Einheit', short: 'Intensiv', steps: [
    { title: 'Das allgemeine Verständnis', guide: 'Höre die Folge einmal am Stück. Verzichte beim ersten Hören auf das Transkript und halte das Wichtigste in Stichpunkten fest.', timer: ['up'], fields: [['overview', 'Kurze Notizen']] },
    { title: 'Die erste Aufnahme', guide: 'Fasse die Folge zwei Minuten lang mündlich zusammen. Nimm dich mit der Aufnahme-App deines Geräts auf und behalte die Datei für den späteren Vergleich.', timer: [120], fields: [['firstAudio', 'Ich habe meine erste Aufnahme gespeichert.', 'check']] },
    { title: 'Das detaillierte Hören', guide: 'Wähle einen Abschnitt von 2–5 Minuten. Höre ihn ohne Text, vergleiche danach mit dem Transkript und halte deine Beobachtungen fest.', fields: [['transcript', 'Transkriptausschnitt oder Notizen']], prompt: 'analysis' },
    { title: 'Die aktive Wortschatzbank', guide: 'Sammle einzelne Wörter, Redewendungen und Satzmuster. Schreib pro Zeile einen Eintrag.', fields: [['words', 'Neue Wörter'], ['idioms', 'Redewendungen'], ['structures', 'C1-Strukturen']], export: true },
    { title: 'Das bewusste Hören', guide: 'Schätze dein Verständnis ein. Höre den Abschnitt erneut ohne Transkript, fasse ihn aus dem Kopf zusammen und überprüfe deine Einschätzung.', timer: ['up'], fields: [['before', 'Verständnis vor der Übung', 'level'], ['recap', 'Zusammenfassung aus dem Kopf'], ['recall', 'Ausdrücke, die du erkannt hast'], ['after', 'Verständnis nach der Übung', 'level']] },
    { title: 'Shadowing', guide: 'Wähle einen Abschnitt von 30–90 Sekunden. Sprich gleichzeitig mit der Aufnahme und achte auf Aussprache, Tempo und Satzmelodie.', timer: [300, 600] },
    { title: 'Die Diskussion', guide: 'Diskutiere auf Deutsch über die Folge und setze deinen neuen Wortschatz ein.', prompt: 'full' },
    { title: 'Die Fehleranalyse', guide: 'Füge dein Feedback ein, korrigiere drei Sätze und verwende zwei stärkere Formulierungen in neuen Situationen.', fields: [['feedback', 'Feedback'], ['corrected', 'Drei korrigierte Sätze'], ['newSentences', 'Zwei Sätze in neuen Situationen']] },
    { title: 'Die Schreibaufgabe', guide: 'Schreibe 120–180 Wörter über die Folge. Nutze fünf neue Ausdrücke und zwei C1-Strukturen.', fields: [['writing', 'Dein Text']], prompt: 'writing', count: true },
    { title: 'Die finale Aufnahme', guide: 'Fasse die Folge erneut in zwei Minuten zusammen. Nutze deine neuen Ausdrücke und vergleiche diese Aufnahme mit der ersten.', timer: [120], fields: [['finalAudio', 'Ich habe beide Aufnahmen verglichen.', 'check']] },
    { title: 'Deine Erfolgsübersicht', guide: 'Prüfe deine Zusammenfassung und speichere die Einheit im Verlauf.' },
  ] },
};
const CATEGORIES = { words: 'Neue Wörter', idioms: 'Redewendungen', structures: 'C1-Strukturen', expressions: 'Ausdrücke' };
const TEXT_FIELDS = ['topic', 'link', ...Object.keys(CATEGORIES), 'overview', 'transcript', 'before', 'after', 'recap', 'recall', 'feedback', 'corrected', 'newSentences', 'writing'];
const CHECK_FIELDS = ['quickAudio', 'firstAudio', 'finalAudio'];
const isoDate = () => new Date().toISOString().slice(0, 10);
const newId = () => crypto.randomUUID();
const lines = (value = '') => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const clean = (value) => typeof value === 'string' ? value : '';
const seconds = (value) => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
const validDate = (value) => Number.isFinite(value) && Number.isFinite(new Date(value).getTime()) ? value : 0;
const newState = () => ({ version: 2, lastMode: 'schnell', drafts: {}, history: [], manual: [] });

function normalizeSession(value, mode) {
  if (!value || typeof value !== 'object' || !Object.hasOwn(MODES, mode)) return null;
  const fields = Object.fromEntries(TEXT_FIELDS.map((key) => [key, clean(value.fields?.[key])]));
  for (const key of CHECK_FIELDS) fields[key] = value.fields?.[key] === true;
  const clocks = {};
  MODES[mode].steps.forEach((step, index) => {
    const clock = value.clocks?.[index + 1];
    if (!step.timer || !clock) return;
    const duration = step.timer.includes(clock.duration) ? clock.duration : step.timer[0];
    const elapsed = seconds(clock.elapsed);
    clocks[index + 1] = { duration, elapsed: duration === 'up' ? elapsed : Math.min(duration, elapsed),
      startedAt: Math.min(Date.now(), validDate(clock.startedAt)) };
  });
  return {
    id: clean(value.id) || newId(), mode, fields, clocks,
    step: Math.min(MODES[mode].steps.length, seconds(value.step)),
    updatedAt: validDate(value.updatedAt), completedAt: validDate(value.completedAt),
    previousSeconds: seconds(value.previousSeconds),
  };
}

function normalizeState(value) {
  if (value?.version !== 2 || !Array.isArray(value.history) || !Array.isArray(value.manual) ||
    !value.drafts || typeof value.drafts !== 'object') throw new Error('Unbekanntes Sicherungsformat.');
  const result = newState();
  if (Object.hasOwn(MODES, value.lastMode)) result.lastMode = value.lastMode;
  for (const mode of Object.keys(MODES)) {
    const draft = normalizeSession(value.drafts[mode], mode);
    if (draft) result.drafts[mode] = draft;
  }
  result.history = value.history.map((session) => normalizeSession(session, session?.mode))
    .filter((session) => session?.fields.topic.trim() && session.completedAt);
  result.manual = value.manual.filter((item) => item && clean(item.term).trim() && Object.hasOwn(CATEGORIES, item.category))
    .map((item) => ({ id: clean(item.id) || newId(), term: item.term.trim(), category: item.category, context: clean(item.context) }));
  return result;
}

function legacySession(item) {
  const mode = clean(item.mode).toLowerCase() === 'schnell' ? 'schnell' : 'intensiv';
  const vocabulary = clean(item.wordsCsv);
  return normalizeSession({
    completedAt: validDate(item.date) || 1,
    step: MODES[mode].steps.length,
    fields: { topic: item.episodeName.trim(), link: clean(item.episodeLink),
      [mode === 'schnell' ? 'expressions' : 'words']: mode === 'schnell' ? vocabulary.split(/[,\r\n]+/).join('\n') : vocabulary,
      feedback: clean(item.aiFeedback), writing: clean(item.schreibaufgabe) },
  }, mode);
}

function parseBackup(text) {
  const value = JSON.parse(text);
  if (!Array.isArray(value)) return normalizeState(value);
  if (value.some((item) => !item || !clean(item.episodeName).trim())) throw new Error('Die alte Sicherung enthält ungültige Folgen.');
  return { ...newState(), history: value.map(legacySession) };
}

function sessionSignature(session) {
  return JSON.stringify([session.mode, session.completedAt, session.fields]);
}
function mergeBackup(current, incoming) {
  const ids = new Set(current.history.map((item) => item.id));
  const signatures = new Set(current.history.map(sessionSignature));
  const history = [...current.history];
  for (const item of incoming.history) {
    const signature = sessionSignature(item);
    if (ids.has(item.id) || signatures.has(signature)) continue;
    history.push(item);
    ids.add(item.id);
    signatures.add(signature);
  }
  const drafts = { ...incoming.drafts, ...current.drafts };
  const manual = [...new Map([...incoming.manual, ...current.manual].map((item) => [item.id, item])).values()];
  return { ...current, drafts, history, manual };
}

function entriesFor(session) {
  return Object.keys(CATEGORIES).flatMap((category) => lines(session.fields[category]).map((term) => ({
    term, category, context: session.fields.topic, sourceId: session.id,
  })));
}

function vocabulary(state) {
  const sessions = new Map(state.history.map((session) => [session.id, session]));
  for (const session of Object.values(state.drafts)) sessions.set(session.id, session);
  const entries = [...state.manual, ...Array.from(sessions.values()).flatMap(entriesFor)];
  const unique = new Map();
  for (const entry of entries) {
    const key = JSON.stringify([entry.term.toLocaleLowerCase('de'), entry.category, entry.context.toLocaleLowerCase('de')]);
    if (!unique.has(key)) unique.set(key, entry);
  }
  return [...unique.values()];
}

function ankiCsv(entries) {
  const escape = (value) => '"' + value.replaceAll('"', '""') + '"';
  return '\ufeffBegriff/Struktur,Kategorie\r\n' + entries.map((entry) =>
    [entry.term, CATEGORIES[entry.category]].map(escape).join(',')).join('\r\n');
}
