import {aurora} from "./aurora.js?v=photos3";
import * as pdfjsLib from "./vendor/pdfjs/pdf.min.mjs";
import { chapters, defaultSelection } from "./modules.js";
import { buildNoApiPrompt } from "./teacher-prompt.js";
import { loadBook, loadProgress, saveBook, saveProgress } from "./storage.js";
import { initFlashcards } from "./flashcards.js?v=photos3";
import { initMotivation } from "./motivation.js?v=aurora1";
const pdfAssetUrl = (name) => new URL("./vendor/pdfjs/" + name, import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfAssetUrl("pdf.worker.min.mjs");

const $ = (selector) => document.querySelector(selector);
const elements = {
  bookBadge: $("#bookBadge"), bookModal: $("#bookModal"),
  bookInput: $("#bookInput"), closeModal: $("#closeModal"), changeBookButton: $("#changeBookButton"),
  uploadStatus: $("#uploadStatus"), chapterList: $("#chapterList"), moduleSearch: $("#moduleSearch"),
  progressPercent: $("#progressPercent"), progressBar: $("#progressBar"), lessonTag: $("#lessonTag"),
  lessonTitle: $("#lessonTitle"), lessonGoal: $("#lessonGoal"), lessonPages: $("#lessonPages"),
  pageCount: $("#pageCount"), pagePreview: $("#pagePreview"), startButton: $("#startButton"),
  timer: $("#timer"), transcript: $("#transcript"),
  clearTranscript: $("#clearTranscript"), checkpointText: $("#checkpointText"),
  copyCheckpoint: $("#copyCheckpoint"), markComplete: $("#markComplete"),
  promptModal: $("#promptModal"),
  closePromptModal: $("#closePromptModal"), promptModalTitle: $("#promptModalTitle"),
  promptModalMeta: $("#promptModalMeta"), checkpointOption: $("#checkpointOption"),
  includeCheckpoint: $("#includeCheckpoint"), fallbackPromptText: $("#fallbackPromptText"),
  copyFallbackPrompt: $("#copyFallbackPrompt"), downloadFallbackPrompt: $("#downloadFallbackPrompt"),
  shareFallbackPrompt: $("#shareFallbackPrompt"), openChatGpt: $("#openChatGpt"),
  themeToggle: $("#themeToggle"), themeIcon: $("#themeIcon"), themeLabel: $("#themeLabel"),
  guideObjectives: $("#guideObjectives"), guideVocabulary: $("#guideVocabulary"),
  guideStructures: $("#guideStructures"), guideMastery: $("#guideMastery"),
  guideHomework: $("#guideHomework"), homeworkProgress: $("#homeworkProgress"),
  moduleGuidePanel: $("#moduleGuidePanel"), toggleGuideSize: $("#toggleGuideSize"),
  guideBackdrop: $("#guideBackdrop"),
};

let selectedChapter = chapters[0];
let selectedModule = defaultSelection;
let pdfDocument = null;
let pdfObjectUrl = "";
let progress = loadProgress();
let checkpoints = readJson("aspekte-module-checkpoints");
let transcripts = readJson("aspekte-module-transcripts");
let timerHandle;
let timerStartedAt = 0;
let pageRenderVersion = 0;
let bookLoadVersion = 0;

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; }
  catch { return {}; }
}
const motivation = initMotivation({
  getStudyContext: () => ({ moduleId: selectedModule.id, moduleTitle: selectedModule.title }),
});
motivation.syncProgress(progress, chapters);
const flashcards = initFlashcards({
  chapters,
  initialModuleId: selectedModule.id,
  onCardReviewed: (card, wasDue) => motivation.recordCardReview(card.id, wasDue),
});

function applyTheme(theme, persist = true) {
  const normalized = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = normalized;
  const dark = normalized === "dark";
  elements.themeToggle.setAttribute("aria-pressed", String(dark));
  elements.themeToggle.title = dark ? "Hellmodus aktivieren" : "Dunkelmodus aktivieren";
  elements.themeIcon.textContent = dark ? "☀" : "☾";
  elements.themeLabel.textContent = dark ? "Hellmodus" : "Dunkelmodus";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0a1312" : "#0f766e";
  if (persist) {
    try { localStorage.setItem("aspekte-theme", normalized); } catch {}
  }
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

function setModuleGuideExpanded(expanded) {
  elements.moduleGuidePanel.classList.toggle("expanded", expanded);
  elements.guideBackdrop.classList.toggle("hidden", !expanded);
  document.body.classList.toggle("guide-expanded-open", expanded);
  elements.toggleGuideSize.setAttribute("aria-expanded", String(expanded));
  const label = expanded ? "Modulkompass verkleinern" : "Modulkompass vergrößern";
  elements.toggleGuideSize.setAttribute("aria-label", label);
  elements.toggleGuideSize.title = label;
}

function toggleModuleGuideSize() {
  setModuleGuideExpanded(!elements.moduleGuidePanel.classList.contains("expanded"));
}

function setBadge(element, ok, okText, pendingText) {
  element.classList.toggle("warning", !ok);
  element.innerHTML = `<i></i> ${ok ? okText : pendingText}`;
}

function renderChapters(filter = "") {
  const normalized = filter.trim().toLowerCase();
  elements.chapterList.innerHTML = "";
  for (const chapter of chapters) {
    const matchingModules = chapter.modules.filter((module) => {
      const studyText = [
        ...module.study.objectives,
        ...module.study.vocabulary.flat(),
        ...module.study.structures,
      ].join(" ");
      return `${chapter.title} ${module.kind} ${module.title} ${module.goal} ${studyText}`
        .toLowerCase()
        .includes(normalized);
    });
    if (normalized && matchingModules.length === 0) continue;

    const section = document.createElement("section");
    const shouldOpen = normalized || chapter.number === selectedChapter.number;
    section.className = `chapter${shouldOpen ? " open" : ""}`;
    const head = document.createElement("button");
    head.className = "chapter-head";
    head.setAttribute("aria-expanded", String(Boolean(shouldOpen)));
    head.innerHTML = `<span class="chapter-number">${chapter.number}</span><strong dir="ltr">${chapter.title}</strong><span class="chevron">›</span>`;
    head.addEventListener("click", () => head.setAttribute("aria-expanded", String(section.classList.toggle("open"))));
    section.append(head);

    const list = document.createElement("div");
    list.className = "module-list";
    for (const module of matchingModules) {
      const button = document.createElement("button");
      const isActive = module.id === selectedModule.id;
      if (isActive) button.setAttribute("aria-current", "true");
      button.className = `module-button${isActive ? " active" : ""}${progress[module.id]?.done ? " done" : ""}`;
      button.innerHTML = `<strong dir="ltr">${module.kind}: ${module.title}</strong><span class="pages">${module.pageStart}–${module.pageEnd}</span><small dir="ltr">${module.goal}</small>`;
      button.addEventListener("click", () => selectModule(chapter, module));
      list.append(button);
    }
    section.append(list);
    elements.chapterList.append(section);
  }
  updateProgressUi();
}

function updateProgressUi() {
  const modules = chapters.flatMap((chapter) => chapter.modules);
  const complete = modules.filter((module) => progress[module.id]?.done).length;
  const percent = Math.round((complete / modules.length) * 100);
  elements.progressPercent.textContent = `${percent}%`;
  elements.progressBar.style.width = `${percent}%`;
}

function fillGuideList(element, items) {
  element.replaceChildren();
  for (const item of items) {
    const listItem = document.createElement("li");
    listItem.textContent = item;
    element.append(listItem);
  }
}

function updateHomeworkProgress() {
  const homework = progress[selectedModule.id]?.homework || [];
  const complete = selectedModule.study.homework.filter((_, index) => homework[index]).length;
  const total = selectedModule.study.homework.length;
  elements.homeworkProgress.textContent = `${complete}/${total} Aufgaben`;
  elements.homeworkProgress.classList.toggle("complete", complete === total);
}

function setHomeworkComplete(index, done) {
  const current = [...(progress[selectedModule.id]?.homework || [])];
  current[index] = done;
  progress[selectedModule.id] = {
    ...(progress[selectedModule.id] || {}),
    homework: current,
  };
  saveProgress(progress);
  if (done) motivation.recordHomework(selectedModule.id, index);
  updateHomeworkProgress();
}

function renderModuleGuide() {
  const study = selectedModule.study;
  fillGuideList(elements.guideObjectives, study.objectives);
  fillGuideList(elements.guideStructures, study.structures);
  fillGuideList(elements.guideMastery, study.mastery);

  elements.guideVocabulary.replaceChildren();
  for (const [term, meaning] of study.vocabulary) {
    const item = document.createElement("div");
    item.className = "vocabulary-item";
    const word = document.createElement("strong");
    word.dir = "ltr";
    word.textContent = term;
    const translation = document.createElement("span");
    translation.textContent = meaning;
    item.append(word, translation);
    elements.guideVocabulary.append(item);
  }

  const homeworkState = progress[selectedModule.id]?.homework || [];
  elements.guideHomework.replaceChildren();
  study.homework.forEach((homework, index) => {
    const label = document.createElement("label");
    label.className = "homework-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(homeworkState[index]);
    checkbox.addEventListener("change", () => setHomeworkComplete(index, checkbox.checked));
    const copy = document.createElement("span");
    const type = document.createElement("b");
    type.textContent = homework.type;
    const task = document.createElement("span");
    task.textContent = homework.task;
    copy.append(type, task);
    label.append(checkbox, copy);
    elements.guideHomework.append(label);
  });
  updateHomeworkProgress();
}

async function selectModule(chapter, module) {
  if (selectedModule !== module && timerHandle) finishLesson();
  if($("#lessonNote").value) localStorage.setItem("dm-draft-"+selectedModule.id,$("#lessonNote").value);
  selectedChapter = chapter;
  selectedModule = module;
  elements.includeCheckpoint.checked = false;
  $("#lessonNote").value = localStorage.getItem("dm-draft-"+module.id)||"";
  $("#noteStatus").textContent = "";
  localStorage.setItem("aspekte-module", module.id);
  renderTranscript();
  renderCheckpoint();
  elements.lessonTag.textContent = `KAPITEL ${chapter.number} · ${module.kind.toUpperCase()}`;
  elements.lessonTitle.textContent = module.title;
  elements.lessonGoal.textContent = module.goal;
  elements.lessonPages.textContent = `▤ Seiten ${module.pageStart}–${module.pageEnd}`;
  const count = module.pdfEnd - module.pdfStart + 1;
  elements.pageCount.textContent = `${count} ${count === 1 ? "Seite" : "Seiten"}`;
  flashcards.setActiveModule(module.id);
  renderModuleGuide();
  updateCompleteButton();
  updateFallbackPrompt();
  renderChapters(elements.moduleSearch.value);
  await renderSelectedPages();
}

const lastBookPage = Math.max(...chapters.flatMap((chapter) => chapter.modules.map((module) => module.pdfEnd)));

async function openPdf(source) {
  const url = source instanceof Blob ? URL.createObjectURL(source) : "";
  const task = pdfjsLib.getDocument({
    ...(url ? { url } : { data: source.slice(0) }),
    cMapUrl: pdfAssetUrl("cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: pdfAssetUrl("standard_fonts/"),
    wasmUrl: pdfAssetUrl("wasm/"),
  });
  try {
    const document = await task.promise;
    if (document.numPages < Math.max(200, lastBookPage)) {
      throw new Error("Diese Datei scheint nicht das vollständige Lehrbuch Aspekte neu C1 zu sein.");
    }
    return { document, url };
  } catch (error) {
    await task.destroy().catch(() => {});
    if (url) URL.revokeObjectURL(url);
    throw error;
  }
}

function usePdf({ document, url }) {
  const previous = pdfDocument;
  const previousUrl = pdfObjectUrl;
  pdfDocument = document;
  pdfObjectUrl = url;
  ++pageRenderVersion;
  if (previous) void previous.destroy().catch(() => {}).finally(() => {
    if (previousUrl) URL.revokeObjectURL(previousUrl);
  });
}

async function renderSelectedPages() {
  const version = ++pageRenderVersion;
  const book = pdfDocument;
  const module = selectedModule;
  if (!book) {
    elements.pagePreview.innerHTML = '<div class="page-placeholder">Nach dem Hinzufügen des Buches erscheinen hier die Modulseiten.</div>';
    return;
  }
  elements.pagePreview.innerHTML = '<div class="page-placeholder" role="status">Unterrichtsseiten werden geladen …</div>';
  const figures = [];
  try {
    for (let pageNumber = module.pdfStart; pageNumber <= module.pdfEnd; pageNumber++) {
      const page = await book.getPage(pageNumber);
      if (version !== pageRenderVersion) return;
      const scale = 1000 / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { alpha: false });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const title = `Seite ${module.pageStart + pageNumber - module.pdfStart}`;
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", title);
      await page.render({ canvasContext: context, viewport }).promise;
      if (version !== pageRenderVersion) return;
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      caption.textContent = title;
      figure.append(canvas, caption);
      figures.push(figure);
    }
    elements.pagePreview.replaceChildren(...figures);
  } catch (error) {
    if (version !== pageRenderVersion) return;
    elements.pagePreview.innerHTML = '<div class="page-placeholder" role="status">Diese Seiten konnten nicht angezeigt werden. Wähle das Modul oder die Datei erneut aus.</div>';
    console.error(error);
  }
}

async function handleBookFile(file) {
  if (!file) return;
  const version = ++bookLoadVersion;
  elements.bookInput.disabled = true;
  elements.uploadStatus.textContent = "Das Buch wird gelesen und auf deinem Gerät gespeichert …";
  let next;
  try {
    elements.uploadStatus.textContent = "Die PDF-Datei wird geprüft …";
    next = await openPdf(file);
    if (version !== bookLoadVersion) return;
    usePdf(next);
    elements.changeBookButton.textContent = "Buch wechseln";
    setBadge(elements.bookBadge, true, "Buch bereit", "Buch fehlt");
    elements.uploadStatus.textContent = "Das Buch wird auf diesem Gerät gespeichert …";
    void renderSelectedPages();
    try {
      await saveBook(file);
      elements.uploadStatus.textContent = "Das Buch wurde erfolgreich vorbereitet.";
      $("#bookStorageNote").hidden = true;
    } catch (storageError) {
      console.warn("Das Lehrbuch konnte nicht dauerhaft gespeichert werden.", storageError);
      elements.uploadStatus.textContent = "Das Buch ist für diesen Besuch geöffnet.";
      $("#bookStorageNote").hidden = false;
    }
    elements.bookModal.classList.add("hidden");
    elements.changeBookButton.focus();
  } catch (error) {
    console.error("Buchimport fehlgeschlagen", error);
    if (next && next.document !== pdfDocument) {
      await next.document.destroy().catch(() => {});
      if (next.url) URL.revokeObjectURL(next.url);
    }
    elements.uploadStatus.textContent = error.message || "Die Datei konnte nicht gelesen werden. Versuche es erneut.";
  } finally {
    elements.bookInput.disabled = false;
    elements.bookInput.value = "";
  }
}

function appendMessage(role, text) {
  elements.transcript.querySelector(".empty-state")?.remove();
  const message = document.createElement("div");
  message.className = `message${role === "teacher" ? " teacher" : ""}`;
  message.innerHTML = `<span class="speaker">${role === "teacher" ? "LEHRER" : "DU"}</span><p></p>`;
  message.querySelector("p").textContent = text;
  elements.transcript.append(message);
  elements.transcript.scrollTop = elements.transcript.scrollHeight;
}

function currentCheckpoint() {
  return checkpoints[selectedModule.id] || "";
}

function renderCheckpoint() {
  const checkpoint = currentCheckpoint();
  elements.checkpointText.textContent = checkpoint || "Noch kein Checkpoint gespeichert.";
  elements.copyCheckpoint.disabled = !checkpoint;
}

function renderTranscript() {
  elements.transcript.replaceChildren();
  const messages = transcripts[selectedModule.id] || [];
  if (messages.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "Füge Antworten oder Korrekturen aus ChatGPT ein.";
    elements.transcript.append(message);
  }
  for (const message of messages) appendMessage(message.role, message.text);
}

async function copyText(text, button, label = button.textContent) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Kopiert ✓";
  } catch {
    const prompt = button === elements.copyFallbackPrompt ? elements.fallbackPromptText : null;
    const input = prompt || document.createElement("textarea");
    if (!prompt) {
      input.value = text;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
    }
    input.focus();
    input.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch {}
    if (!prompt) input.remove();
    if (!copied && button.id==="copyDirect") {openFallbackPrompt();elements.fallbackPromptText.select()}
    if (copied || !prompt) button.focus();
    button.textContent = copied ? "Kopiert ✓" : prompt ? "Markiert · bitte kopieren" : "Kopieren fehlgeschlagen";
  }
  setTimeout(() => { button.textContent = label; }, 1300);
}

function updateFallbackPrompt() {
  const checkpoint = elements.includeCheckpoint?.checked ? currentCheckpoint() : "";
  elements.fallbackPromptText.value = buildNoApiPrompt(selectedChapter, selectedModule, checkpoint);
  elements.promptModalTitle.textContent = `${selectedModule.kind}: ${selectedModule.title}`;
  elements.promptModalMeta.textContent = `Kapitel ${selectedChapter.number}: ${selectedChapter.title} · Seiten ${selectedModule.pageStart}–${selectedModule.pageEnd}`;
  const hasCheckpoint = Boolean(currentCheckpoint().trim());
  elements.checkpointOption.classList.toggle("hidden", !hasCheckpoint);
  if (!hasCheckpoint) elements.includeCheckpoint.checked = false;
}

let promptOpener;
function openFallbackPrompt(event) {
  promptOpener = event?.currentTarget;
  if (!timerHandle) startTimer();
  motivation.ensureStudyTimer();
  updateFallbackPrompt();
  elements.promptModal.classList.remove("hidden");
  elements.closePromptModal.focus();
  requestAnimationFrame(() => elements.fallbackPromptText.scrollTop = 0);
}

function closeFallbackPrompt() {
  elements.promptModal.classList.add("hidden");
  promptOpener?.focus();
}

function copyFallbackPrompt() {
  return copyText(elements.fallbackPromptText.value, elements.copyFallbackPrompt, "Prompt kopieren");
}

async function shareFallbackPrompt() {
  const text = elements.fallbackPromptText.value;
  const title = `DeutschMeister · ${selectedModule.title}`;
  const original = elements.shareFallbackPrompt.textContent;
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      elements.shareFallbackPrompt.textContent = "Geteilt ✓";
    } else {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        elements.fallbackPromptText.focus();
        elements.fallbackPromptText.select();
        document.execCommand("copy");
      }
      elements.shareFallbackPrompt.textContent = "Kopiert ✓";
    }
  } catch (error) {
    if (error?.name !== "AbortError") elements.shareFallbackPrompt.textContent = "Teilen fehlgeschlagen";
  }
  setTimeout(() => { elements.shareFallbackPrompt.textContent = original; }, 1500);
}

function openChatGpt() {
  window.open("https://chatgpt.com/", "_blank", "popup,width=780,height=850,noopener,noreferrer");
}

function downloadFallbackPrompt() {
  const safeTitle = selectedModule.title.replace(/[^a-z0-9äöüß]+/gi, "-").replace(/^-|-$/g, "");
  const blob = new Blob([elements.fallbackPromptText.value], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Kapitel-${selectedChapter.number}-${safeTitle || selectedModule.id}-Prompt.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function updateCompleteButton() {
  const done = Boolean(progress[selectedModule.id]?.done);
  elements.markComplete.classList.toggle("done", done);
  elements.markComplete.textContent = done ? "Modul abgeschlossen ✓" : "Modul als abgeschlossen markieren";
}

function markModuleComplete(forceDone) {
  const current = Boolean(progress[selectedModule.id]?.done);
  const done = typeof forceDone === "boolean" ? forceDone : !current;
  progress[selectedModule.id] = {
    ...(progress[selectedModule.id] || {}),
    done,
    completedAt: done ? new Date().toISOString() : null,
  };
  saveProgress(progress);
  if (done) motivation.recordModule(selectedModule.id, "Modul abgeschlossen");
  updateCompleteButton();
  renderChapters(elements.moduleSearch.value);
}

function startTimer() {
  timerStartedAt = Date.now();
  $("#endLesson").disabled = false;
  timerHandle = setInterval(() => {
    const seconds = Math.floor((Date.now() - timerStartedAt) / 1000);
    elements.timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }, 1000);
}

function finishLesson() {
  progress[selectedModule.id] = {
    ...progress[selectedModule.id],
    visited: true,
    lastStudied: new Date().toISOString(),
  };
  saveProgress(progress);
  stopTimer();
}

function stopTimer() {
  clearInterval(timerHandle);
  timerHandle = null;
  $("#endLesson").disabled = true;
  elements.timer.textContent = "00:00";
}

elements.bookInput.addEventListener("change", (event) => handleBookFile(event.target.files[0]));
elements.closeModal.addEventListener("click", () => elements.bookModal.classList.add("hidden"));
elements.changeBookButton.addEventListener("click", () => elements.bookModal.classList.remove("hidden"));
elements.moduleSearch.addEventListener("input", () => renderChapters(elements.moduleSearch.value));
elements.startButton.addEventListener("click", openFallbackPrompt);
$("#runtimePrompt").addEventListener("click", openFallbackPrompt);
$("#endLesson").addEventListener("click", finishLesson);
document.querySelectorAll("[data-command]").forEach((button) => {
  button.addEventListener("click", () => void copyText(button.dataset.command, button, button.dataset.command));
});
$("#noteForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#lessonNote");
  const entry = input.value.trim();
  if (!entry) return;
  const kind = $("#noteKind").value;
  if (kind === "checkpoint") {
    checkpoints[selectedModule.id] = entry;
    localStorage.setItem("aspekte-module-checkpoints", JSON.stringify(checkpoints));
    renderCheckpoint();
    updateFallbackPrompt();
  } else {
    (transcripts[selectedModule.id] ??= []).push({ role: kind, text: entry });
    localStorage.setItem("aspekte-module-transcripts", JSON.stringify(transcripts));
    renderTranscript();
  }
  input.value = "";
  localStorage.removeItem("dm-draft-"+selectedModule.id);
  $("#noteStatus").textContent = "Gespeichert.";
});
elements.clearTranscript.addEventListener("click", () => {
  if(!confirm("Notizen dieses Moduls löschen?")) return;
  delete transcripts[selectedModule.id];
  localStorage.setItem("aspekte-module-transcripts", JSON.stringify(transcripts));
  renderTranscript();
});
elements.copyCheckpoint.addEventListener("click", (event) => {
  void copyText(currentCheckpoint(), event.currentTarget, "Checkpoint kopieren");
});
elements.markComplete.addEventListener("click", () => markModuleComplete());
elements.closePromptModal.addEventListener("click", closeFallbackPrompt);
elements.promptModal.addEventListener("click", (event) => {
  if (event.target === elements.promptModal) closeFallbackPrompt();
});
elements.includeCheckpoint.addEventListener("change", updateFallbackPrompt);
elements.copyFallbackPrompt.addEventListener("click", copyFallbackPrompt);
elements.shareFallbackPrompt.addEventListener("click", shareFallbackPrompt);
elements.openChatGpt.addEventListener("click", openChatGpt);
elements.downloadFallbackPrompt.addEventListener("click", downloadFallbackPrompt);
elements.themeToggle.addEventListener("click", toggleTheme);
elements.toggleGuideSize.addEventListener("click", toggleModuleGuideSize);
elements.guideBackdrop.addEventListener("click", () => setModuleGuideExpanded(false));
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (elements.moduleGuidePanel.classList.contains("expanded")) {
    setModuleGuideExpanded(false);
    elements.toggleGuideSize.focus();
  } else if (!elements.promptModal.classList.contains("hidden")) {
    closeFallbackPrompt();
  }
});

async function init() {
  applyTheme(document.documentElement.dataset.theme, false);
  const id = localStorage.getItem("aspekte-module");
  const chapter = chapters.find((item) => item.modules.some((module) => module.id === id));
  await selectModule(chapter || selectedChapter, chapter?.modules.find((module) => module.id === id) || selectedModule);
  aurora({chapters,progress,motivation,flashcards,selectModule,begin:()=>{if(!timerHandle)startTimer();motivation.ensureStudyTimer()},current:()=>selectedModule,copyText,openChatGpt});
  try {
    const saved = await loadBook();
    if (saved) {
      usePdf(await openPdf(saved));
      setBadge(elements.bookBadge, true, "Buch bereit", "Buch fehlt");
      elements.changeBookButton.textContent = "Buch wechseln";
      await renderSelectedPages();
    }
  } catch (error) {
    console.error(error);
    // Keep the stored file intact on a rendering error.
    elements.uploadStatus.textContent = "Die gespeicherte Datei konnte nicht geöffnet werden. Wähle das Buch erneut aus.";
  }
}
init();
