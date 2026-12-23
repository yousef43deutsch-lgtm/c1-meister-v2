import icons from "./art/icons.js";
import help from "./word-help.js";
const wordHelp = (card) =>
  card.source === "aspekte" && Object.hasOwn(help, card.term)
    ? help[card.term]
    : [];
function detail(label, text, term) {
  const row = document.createElement("div");
  const caption = document.createElement("span");
  caption.className = "word-label";
  caption.textContent = label;
  const line = document.createElement("p");
  line.dir = "auto";
  const token = term?.replace(/^(der|die|das) /, "");
  const pos = token
    ? text.toLocaleLowerCase("de").indexOf(token.toLocaleLowerCase("de"))
    : -1;
  if (pos < 0) line.textContent = text;
  else {
    const mark = document.createElement("mark");
    mark.textContent = text.slice(pos, pos + token.length);
    line.append(text.slice(0, pos), mark, text.slice(pos + token.length));
  }
  row.append(caption, line);
  return row;
}

import {
  buildVocabularyCoachPrompt,
  createModuleCards,
  isDue,
  isMastered,
  mergeCards,
  nextReviewLabel,
  normalizeTermForImage,
  parseVocabularyInput,
  scheduleCard,
} from "./flashcard-core.js?v=3";
import { buildCommonsImageUrl, parseCommonsImages } from "./commons-images.js";

const STORAGE_KEY = "deutschmeister-flashcards-v1";

const $ = (selector) => document.querySelector(selector);

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      reviewDates:
        parsed.reviewDates && typeof parsed.reviewDates === "object"
          ? parsed.reviewDates
          : {},
    };
  } catch {
    return { cards: [], reviewDates: {} };
  }
}

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function reviewStreak(reviewDates) {
  let cursor = new Date();
  if (!reviewDates[dateKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (reviewDates[dateKey(cursor)]) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function randomId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `word-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function safeExternalUrl(value, fallback) {
  try {
    const url = new URL(String(value || fallback));
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString()
      : String(fallback);
  } catch {
    return String(fallback);
  }
}

function safeImage(image) {
  if (!image || typeof image !== "object") return null;
  try {
    const url = new URL(image.url);
    if (url.protocol !== "https:") return null;
    return {
      url: url.toString(),
      originalUrl: safeExternalUrl(image.originalUrl, url),
      title: String(image.title || "Bild aus Wikimedia Commons").slice(0, 240),
      author: String(image.author || "Wikimedia contributor").slice(0, 240),
      license: String(image.license || "Lizenz prüfen").slice(0, 120),
      licenseUrl: safeExternalUrl(image.licenseUrl, url),
      sourceUrl: safeExternalUrl(image.sourceUrl, url),
    };
  } catch {
    return null;
  }
}

export function validImportedCard(card) {
  if (
    !card ||
    typeof card !== "object" ||
    !String(card.term || "").trim() ||
    !String(card.meaning || "").trim()
  )
    return null;
  const now = new Date().toISOString();
  return {
    id: String(card.id || randomId()),
    term: String(card.term).trim().slice(0, 160),
    meaning: String(card.meaning).trim().slice(0, 300),
    example: String(card.example || "")
      .trim()
      .slice(0, 500),
    imageQuery: String(card.imageQuery || normalizeTermForImage(card.term))
      .trim()
      .slice(0, 80),
    moduleId: String(card.moduleId || "custom"),
    moduleTitle: String(card.moduleTitle || "Meine Wörter").slice(0, 160),
    source: String(card.source || "custom"),
    createdAt: String(card.createdAt || now),
    dueAt: String(card.dueAt || now),
    intervalDays: Math.max(0, Number(card.intervalDays) || 0),
    ease: Math.min(3.2, Math.max(1.3, Number(card.ease) || 2.5)),
    repetitions: Math.max(0, Number(card.repetitions) || 0),
    lapses: Math.max(0, Number(card.lapses) || 0),
    reviews: Math.max(0, Number(card.reviews) || 0),
    lastReviewedAt: card.lastReviewedAt
      ? String(card.lastReviewedAt)
      : undefined,
    image: safeImage(card.image),
    hidePhoto: Boolean(card.hidePhoto),
  };
}

async function shareText(title, text) {
  if (navigator.share) {
    await navigator.share({ title, text });
    return "shared";
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  } else {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
  window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
  return "copied";
}

export function initFlashcards({
  chapters,
  initialModuleId,
  onCardReviewed = () => {},
}) {
  const elements = {
    lessonWorkspace: $(".layout"),
    vocabularyWorkspace: $("#vocabularyWorkspace"),
    lessonViewButton: $("#lessonViewButton"),
    vocabViewButton: $("#vocabViewButton"),
    dueCardsBadge: $("#dueCardsBadge"),
    moduleSelect: $("#flashcardModuleSelect"),
    addModuleWords: $("#addModuleWords"),
    sharePrompt: $("#shareVocabularyPrompt"),
    total: $("#flashcardTotal"),
    due: $("#flashcardDue"),
    mastered: $("#flashcardMastered"),
    streak: $("#flashcardStreak"),
    filters: $("#reviewFilters"),
    progressText: $("#reviewProgressText"),
    progressBar: $("#reviewProgressBar"),
    stage: $("#flashcardStage"),
    ratingButtons: $("#reviewRatingButtons"),
    input: $("#vocabularyInput"),
    autoImage: $("#autoImageSearch"),
    createCards: $("#createVocabularyCards"),
    inputStatus: $("#vocabularyInputStatus"),
    exportButton: $("#exportVocabulary"),
    importInput: $("#importVocabulary"),
    listCount: $("#vocabularyListCount"),
    cardList: $("#vocabularyCardList"),
  };

  const moduleLookup = new Map();
  for (const chapter of chapters)
    for (const module of chapter.modules)
      moduleLookup.set(module.id, { chapter, module });

  let state = loadState();
  let currentModuleId = moduleLookup.has(initialModuleId)
    ? initialModuleId
    : chapters[0].modules[0].id;
  let reviewFilter = "due";
  let reviewQueue = [];
  let revealed = false;
  let isVocabularyView = false;
  const reviewedInSession = new Set();
  const imageResults = new Map();
  const imageLoading = new Set();

  const failedUrls = new Set();
  const autoTried = new Set();
  const directPhoto = (card) => {
    const id = wordHelp(card)[1];
    if (!id || !elements.autoImage.checked || card.hidePhoto) return null;
    const url =
      "https://images.pexels.com/photos/" +
      id +
      "/pexels-photo-" +
      id +
      ".jpeg?auto=compress&cs=tinysrgb&w=800";
    return failedUrls.has(url)
      ? null
      : {
          url,
          sourceUrl: "https://www.pexels.com/photo/" + id + "/",
          author: "Pexels",
          license: "Foto",
        };
  };

  let pending = Promise.resolve();
  const queuePhoto = (card, box) => {
    if (autoTried.has(card.id) || imageLoading.has(card.id)) return;
    autoTried.add(card.id);
    pending = pending
      .then(async () => {
        // Let the navigation click finish switching workspaces first.
        await new Promise(resolve => setTimeout(resolve, 0));
        if (
          !elements.autoImage.checked ||
          !isVocabularyView ||
          currentModuleId !== card.moduleId ||
          document.querySelector(".app-shell").dataset.view !== "words"
        ) {
          autoTried.delete(card.id);
          return;
        }
        const live = state.cards.find((c) => c.id === card.id);
        if (
          live &&
          !live.hidePhoto &&
          (!live.image || failedUrls.has(live.image.url))
        )
          await findImage(live, false, true);
      })
      .catch(() => autoTried.delete(card.id));
  };
  const lazyPhotos = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || !entry.target.isConnected) continue;
      lazyPhotos.unobserve(entry.target);
      const card = state.cards.find(
        (c) => c.id === entry.target.dataset.photoId,
      );
      if (card && elements.autoImage.checked) queuePhoto(card, entry.target);
    }
  });
  function showPhoto(box, card, large = false) {
    const photo =
      card.image?.url && !failedUrls.has(card.image.url)
        ? card.image
        : directPhoto(card);
    const status = document.createElement("span");
    status.className = "photo-status";
    status.textContent = large ? "Foto wird geladen …" : "…";
    box.replaceChildren(status);
    if (!photo) {
      if (
        !imageLoading.has(card.id) &&
        !card.hidePhoto &&
        elements.autoImage.checked &&
        isVocabularyView &&
        wordHelp(card).length &&
        !autoTried.has(card.id)
      ) {
        if (large) queuePhoto(card, box);
        else {
          box.dataset.photoId = card.id;
          lazyPhotos.observe(box);
        }
      } else if (!imageLoading.has(card.id)) {
        status.textContent = large
          ? autoTried.has(card.id)
            ? "Kein Foto verfügbar. Erneut suchen?"
            : "Mit „Foto suchen“ kannst du ein Bild laden."
          : "Kein Foto";
      }
      return;
    }
    const image = new Image();
    image.alt = card.term;
    image.referrerPolicy = "no-referrer";
    image.loading = large ? "eager" : "lazy";
    image.onload = () => status.remove();
    image.onerror = () => {
      failedUrls.add(photo.url);
      if (box.isConnected) showPhoto(box, card, large);
    };
    box.append(image);
    if (large) {
      const link = document.createElement("a");
      link.className = "image-credit";
      link.href = photo.sourceUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = photo.author + " · " + photo.license;
      box.append(link);
    }
    image.src = photo.url;
  }
  elements.autoImage.checked =
    localStorage.getItem("dm-photo-search") !== "off";
  elements.autoImage.addEventListener("change", () => {
    localStorage.setItem(
      "dm-photo-search",
      elements.autoImage.checked ? "on" : "off",
    );
    autoTried.clear();
    failedUrls.clear();
    renderAll();
  });

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function deckCards() {
    return state.cards.filter((card) => card.moduleId === currentModuleId);
  }

  function filteredCards() {
    const cards = deckCards();
    if (reviewFilter === "new")
      return cards.filter((card) => Number(card.reviews) === 0);
    if (reviewFilter === "hard")
      return cards.filter(
        (card) => Number(card.lapses) > 0 || Number(card.ease) < 2.35,
      );
    if (reviewFilter === "mastered") return cards.filter(isMastered);
    if (reviewFilter === "due") return cards.filter((card) => isDue(card));
    return cards;
  }

  function currentCard() {
    return state.cards.find((c) => c.id === reviewQueue[0]?.id) || null;
  }

  function updateModuleButton() {
    const module = moduleLookup.get(currentModuleId)?.module;
    if (!module) return;
    const existingIds = new Set(deckCards().map((card) => card.id));
    const expected = createModuleCards(module);
    const complete = expected.every((card) => existingIds.has(card.id));
    elements.addModuleWords.textContent = complete
      ? "Modulwörter vorhanden ✓"
      : `${expected.length} Modulwörter hinzufügen`;
  }

  function renderStats() {
    const cards = deckCards();
    elements.total.textContent = String(cards.length);
    elements.due.textContent = String(
      cards.filter((card) => isDue(card)).length,
    );
    elements.mastered.textContent = String(cards.filter(isMastered).length);
    elements.streak.textContent = String(reviewStreak(state.reviewDates));
    const totalDue = state.cards.filter((card) => isDue(card)).length;
    elements.dueCardsBadge.textContent = String(totalDue);
    elements.dueCardsBadge.title = `${totalDue} Wörter zur Wiederholung fällig`;
  }

  function renderProgress() {
    const total = reviewedInSession.size + reviewQueue.length;
    const done = reviewedInSession.size;
    elements.progressText.textContent = total
      ? `${Math.min(done + 1, total)} / ${total}`
      : "0 / 0";
    elements.progressBar.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
  }

  function speakGerman(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "de-DE";
    utterance.rate = 0.86;
    const germanVoice = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith("de"));
    if (germanVoice) utterance.voice = germanVoice;
    window.speechSynthesis.speak(utterance);
  }

  function makeButton(text, action, className = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.dataset.action = action;
    if (className) button.className = className;
    return button;
  }

  function renderEmptyReview() {
    const total = deckCards().length;
    const empty = document.createElement("div");
    empty.className = "review-empty";
    const icon = document.createElement("span");
    icon.textContent = total ? "✓" : "＋";
    const title = document.createElement("h3");
    title.textContent = total
      ? "Aktuelle Auswahl abgeschlossen"
      : "Mit den Modulwörtern beginnen";
    const copy = document.createElement("p");
    copy.textContent = total
      ? reviewFilter === "due"
        ? "Jetzt sind keine weiteren Wörter fällig. Wähle einen anderen Filter, um weiterzuüben."
        : "Du hast in dieser Sitzung alle Wörter dieses Filters wiederholt."
      : "Klicke auf „Modulwörter hinzufügen“, damit der Lehrbuchwortschatz automatisch erscheint.";
    empty.append(icon, title, copy);
    elements.stage.replaceChildren(empty);
    elements.ratingButtons.classList.add("workspace-hidden");
  }

  function renderCurrentCard() {
    renderProgress();
    const card = currentCard();
    if (!card) {
      renderEmptyReview();
      return;
    }

    const article = document.createElement("article");
    article.className = `study-flashcard${revealed ? " revealed" : ""}`;
    article.tabIndex = 0;
    article.setAttribute("role", "button");
    article.setAttribute(
      "aria-label",
      revealed ? `Erklärung: ${card.meaning}` : `Karte ${card.term} wenden`,
    );

    const topline = document.createElement("div");
    topline.className = "flashcard-topline";
    const moduleChip = document.createElement("span");
    moduleChip.className = "deck-chip";
    moduleChip.textContent = card.moduleTitle || "Meine Wörter";
    const speak = makeButton("", "speak", "card-speak");
    speak.innerHTML =
      '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' +
      icons["volume-2"] +
      "</svg>";
    speak.title = "Deutsche Aussprache anhören";
    speak.setAttribute("aria-label", speak.title);
    topline.append(moduleChip, speak);

    const imageBox = document.createElement("div");
    imageBox.className = `card-image${imageLoading.has(card.id) ? " image-loading" : ""}`;
    showPhoto(imageBox, card, true);
    const content = document.createElement("div");
    content.className = "flashcard-content";
    const term = document.createElement("h3");
    term.dir = "ltr";
    term.lang = "de";
    term.textContent = card.term;
    const prompt = document.createElement("p");
    prompt.className = "recall-prompt";
    prompt.textContent = "Was bedeutet das Wort? Bilde einen eigenen Satz.";
    const answer = document.createElement("div");
    answer.className = "flashcard-answer";
    const [, , simple, sample] = wordHelp(card);
    answer.append(
      detail(simple ? "Einfach erklärt" : "Bedeutung", simple || card.meaning),
    );
    if (card.example || sample)
      answer.append(detail("Beispiel", card.example || sample, card.term));
    const next = document.createElement("small");
    next.textContent = nextReviewLabel(card);
    answer.append(next);
    content.append(term, prompt, answer);

    const controls = document.createElement("div");
    controls.className = "flashcard-controls";
    controls.append(
      makeButton(
        revealed ? "Erklärung ausblenden" : "Erklärung anzeigen",
        "flip",
      ),
    );
    const youglish = document.createElement("a");
    youglish.className = "youglish-link";
    youglish.href = `https://youglish.com/pronounce/${encodeURIComponent(card.term)}/german`;
    youglish.target = "_blank";
    youglish.rel = "noopener noreferrer";
    youglish.textContent = "In echten Beispielen hören";
    controls.append(
      youglish,
      makeButton(
        (card.image && !failedUrls.has(card.image.url)) || directPhoto(card)
          ? "Anderes Foto"
          : "Foto suchen",
        "image",
      ),
    );
    if (card.image || directPhoto(card))
      controls.append(makeButton("Bild entfernen", "remove-image"));

    article.append(topline, imageBox, content, controls);
    elements.stage.replaceChildren(article);
    elements.ratingButtons.classList.toggle("workspace-hidden", !revealed);

    article.addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]")?.dataset.action;
      if (action === "speak") speakGerman(card.term);
      else if (action === "image") void findImage(card, Boolean(card.image));
      else if (action === "remove-image") removeImage(card);
      else if (
        action === "flip" ||
        !event.target.closest("button,a,.flashcard-answer")
      )
        flipCard();
    });
    article.addEventListener("keydown", (event) => {
      if (
        (event.key === "Enter" || event.key === " ") &&
        !event.target.closest("button,a")
      ) {
        event.preventDefault();
        event.stopPropagation();
        flipCard();
        elements.stage
          .querySelector(".study-flashcard")
          ?.focus({ preventScroll: true });
      }
    });
  }

  function renderList() {
    lazyPhotos.disconnect();
    const cards = deckCards();
    elements.listCount.textContent = `${cards.length} Wörter`;
    elements.cardList.replaceChildren();
    if (!cards.length) {
      const empty = document.createElement("div");
      empty.className = "review-empty";
      empty.innerHTML =
        "<span>▤</span><h3>Noch keine Wörter</h3><p>Füge die Modulwörter hinzu oder füge deine eigene Liste ein.</p>";
      elements.cardList.append(empty);
      return;
    }

    for (const card of cards) {
      const item = document.createElement("article");
      item.className = "word-list-card";
      const visual = document.createElement("div");
      visual.className = "word-list-image";
      showPhoto(visual, card);
      const copy = document.createElement("div");
      copy.className = "word-list-copy";
      const term = document.createElement("strong");
      term.dir = "ltr";
      term.textContent = card.term;
      const meaning = document.createElement("span");
      meaning.textContent = card.meaning;
      const status = document.createElement("small");
      status.textContent = isMastered(card)
        ? "Sicher gelernt ✓"
        : nextReviewLabel(card);
      copy.append(term, meaning, status);
      const actions = document.createElement("div");
      actions.className = "word-list-actions";
      const speak = makeButton("", "speak");
      speak.innerHTML =
        '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' +
        icons["volume-2"] +
        "</svg>";
      speak.title = "Aussprache";
      const image = makeButton(card.image ? "↻" : "▧", "image");
      image.title = card.image ? "Anderes Bild" : "Bild suchen";
      const remove = makeButton("×", "delete", "danger");
      remove.title = "Wort löschen";
      actions.append(speak, image, remove);
      actions.addEventListener("click", (event) => {
        const action = event.target.closest("[data-action]")?.dataset.action;
        if (action === "speak") speakGerman(card.term);
        if (action === "image") void findImage(card, Boolean(card.image));
        if (action === "delete") deleteCard(card);
      });
      item.append(visual, copy, actions);
      elements.cardList.append(item);
    }
  }

  function renderAll() {
    renderStats();
    updateModuleButton();
    renderCurrentCard();
    renderList();
  }

  function rebuildQueue({ resetSession = false } = {}) {
    if (resetSession) reviewedInSession.clear();
    reviewQueue = filteredCards()
      .filter((card) => !reviewedInSession.has(card.id))
      .sort((a, b) => Date.parse(a.dueAt || 0) - Date.parse(b.dueAt || 0));
    revealed = false;
    renderAll();
  }

  function flipCard() {
    if (!currentCard()) return;
    revealed = !revealed;
    renderCurrentCard();
  }

  function rateCard(rating) {
    const card = currentCard();
    if (!card || !revealed) return;
    const wasDue = isDue(card);
    const updated = scheduleCard(card, rating);
    const index = state.cards.findIndex((item) => item.id === card.id);
    state.cards[index] = updated;
    state.reviewDates[dateKey()] = true;
    reviewedInSession.add(card.id);
    saveState();
    onCardReviewed(card, wasDue);
    rebuildQueue();
  }

  async function fetchImageResults(card) {
    const query =
      wordHelp(card)[0] || card.imageQuery || normalizeTermForImage(card.term);
    const key = query.toLocaleLowerCase("de");
    if (imageResults.has(key)) return imageResults.get(key);
    for (const q of [query + " filetype:bitmap", query]) {
      try {
        const response = await fetch(buildCommonsImageUrl(q), {
          signal: AbortSignal.timeout(7500),
          referrerPolicy: "no-referrer",
        });
        const data = await response.json();
        if (!response.ok || data.error) continue;
        const results = parseCommonsImages(data)
          .map(safeImage)
          .filter(
            (img) => img && /\.(jpeg|jpg|webp)(?:\?|$)/i.test(img.originalUrl),
          );
        if (results.length) {
          imageResults.set(key, results);
          return results;
        }
      } catch {
        /* Retry once without the filter. */
      }
    }
    throw new Error("Kein Foto geladen. Bitte versuche es später noch einmal.");
  }

  async function findImage(card, advance = false, quiet = false) {
    if (imageLoading.has(card.id)) return;
    imageLoading.add(card.id);
    if (!quiet) renderCurrentCard();
    try {
      const results = await fetchImageResults(card);
      const start = advance
        ? results.findIndex((img) => img.url === card.image?.url) + 1
        : 0;
      let chosen;
      for (let i = 0; i < Math.min(3, results.length); i++) {
        const candidate = results[(start + i) % results.length];
        if (failedUrls.has(candidate.url) || candidate.url === card.image?.url)
          continue;
        const img = new Image();
        img.referrerPolicy = "no-referrer";
        img.src = candidate.url;
        try {
          await Promise.race([
            img.decode(),
            new Promise((_, fail) => setTimeout(fail, 6500)),
          ]);
          chosen = candidate;
          break;
        } catch {
          failedUrls.add(candidate.url);
        }
      }
      if (!chosen) throw Error("Kein weiteres Foto verfügbar.");
      const index = state.cards.findIndex((c) => c.id === card.id);
      if (
        index < 0 ||
        (quiet && (!elements.autoImage.checked || state.cards[index].hidePhoto))
      )
        return;
      state.cards[index] = {
        ...state.cards[index],
        image: chosen,
        hidePhoto: false,
      };
      saveState();
      elements.inputStatus.textContent = "Foto für " + card.term + " geladen.";
    } catch (error) {
      elements.inputStatus.textContent = error.message;
    } finally {
      imageLoading.delete(card.id);
      if (currentCard()?.id === card.id) renderCurrentCard();
      renderList();
    }
  }

  function removeImage(card) {
    const index = state.cards.findIndex((item) => item.id === card.id);
    if (index < 0) return;
    state.cards[index] = {
      ...state.cards[index],
      image: null,
      hidePhoto: true,
    };
    saveState();
    renderAll();
  }

  function deleteCard(card) {
    if (!window.confirm(`„${card.term}“ aus den Karten löschen?`)) return;
    state.cards = state.cards.filter((item) => item.id !== card.id);
    reviewedInSession.delete(card.id);
    saveState();
    rebuildQueue();
  }

  async function addCurrentModuleCards({ automatic = false } = {}) {
    const module = moduleLookup.get(currentModuleId)?.module;
    if (!module) return;
    const incoming = createModuleCards(module);
    const existingIds = new Set(state.cards.map((card) => card.id));
    const added = incoming.filter((card) => !existingIds.has(card.id));
    state.cards = mergeCards(
      state.cards,
      incoming.filter(
        (c) =>
          !state.cards.some(
            (x) => x.term === c.term && x.meaning === c.meaning,
          ),
      ),
    );
    saveState();
    rebuildQueue({ resetSession: true });
    elements.inputStatus.textContent = added.length
      ? `${added.length} Wörter aus ${module.title} hinzugefügt.`
      : "Die Modulwörter sind bereits vorhanden und werden nicht doppelt angelegt.";
    if (!automatic)
      elements.stage.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function createCustomCards() {
    const parsed = parseVocabularyInput(elements.input.value);
    if (!parsed.length) {
      elements.inputStatus.textContent =
        "Gib mindestens Wort | deutsche Erklärung ein, ein Wort pro Zeile.";
      return;
    }
    const module = moduleLookup.get(currentModuleId)?.module;
    const now = new Date().toISOString();
    const affected = [];
    for (const entry of parsed) {
      const existing = state.cards.find(
        (card) =>
          card.term.trim() === entry.term.trim() &&
          card.meaning.trim() === entry.meaning.trim(),
      );
      if (existing) {
        Object.assign(existing, {
          meaning: entry.meaning,
          example: entry.example || existing.example,
          imageQuery:
            entry.imageQuery ||
            existing.imageQuery ||
            normalizeTermForImage(entry.term),
        });
        affected.push(existing);
      } else {
        const card = {
          id: `custom-${randomId()}`,
          ...entry,
          imageQuery: entry.imageQuery || normalizeTermForImage(entry.term),
          moduleId: currentModuleId,
          moduleTitle: module?.title || "Meine Wörter",
          source: "custom",
          createdAt: now,
          dueAt: now,
          intervalDays: 0,
          ease: 2.5,
          repetitions: 0,
          lapses: 0,
          reviews: 0,
          image: null,
        };
        state.cards.push(card);
        affected.push(card);
      }
    }
    saveState();
    elements.input.value = "";
    elements.inputStatus.textContent = `${affected.length} Karten vorbereitet.`;
    rebuildQueue({ resetSession: true });
  }

  function populateModuleSelect() {
    elements.moduleSelect.replaceChildren();
    for (const chapter of chapters) {
      const group = document.createElement("optgroup");
      group.label = `Kapitel ${chapter.number}: ${chapter.title}`;
      for (const module of chapter.modules) {
        const option = document.createElement("option");
        option.value = module.id;
        option.textContent = `${module.kind}: ${module.title}`;
        group.append(option);
      }
      elements.moduleSelect.append(group);
    }
    elements.moduleSelect.value = currentModuleId;
  }

  function setModule(moduleId) {
    if (!moduleLookup.has(moduleId)) return;
    currentModuleId = moduleId;
    elements.moduleSelect.value = moduleId;
    rebuildQueue({ resetSession: true });
  }

  async function showVocabulary() {
    isVocabularyView = true;
    elements.lessonWorkspace.classList.add("workspace-hidden");
    elements.vocabularyWorkspace.classList.remove("workspace-hidden");
    elements.lessonViewButton.classList.remove("active");
    elements.vocabViewButton.classList.add("active");
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showLesson() {
    isVocabularyView = false;
    elements.vocabularyWorkspace.classList.add("workspace-hidden");
    elements.lessonWorkspace.classList.remove("workspace-hidden");
    elements.vocabViewButton.classList.remove("active");
    elements.lessonViewButton.classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function shareCoachPrompt() {
    const cards = deckCards();
    const due = cards.filter((card) => isDue(card));
    const selected = (due.length ? due : cards).slice(0, 15);
    if (!selected.length) {
      elements.inputStatus.textContent =
        "Füge zuerst die Modulwörter hinzu und teile anschließend das Sprechtraining.";
      return;
    }
    const title =
      moduleLookup.get(currentModuleId)?.module.title || "Deutscher Wortschatz";
    const original = elements.sharePrompt.textContent;
    try {
      const result = await shareText(
        `Worttraining: ${title}`,
        buildVocabularyCoachPrompt(selected, title),
      );
      elements.sharePrompt.textContent =
        result === "shared" ? "Geteilt ✓" : "Kopiert und ChatGPT geöffnet ✓";
    } catch (error) {
      if (error?.name !== "AbortError")
        elements.inputStatus.textContent =
          "Teilen fehlgeschlagen. Kopiere stattdessen den Modulprompt im Unterrichtsbereich.";
    }
    setTimeout(() => {
      elements.sharePrompt.textContent = original;
    }, 1800);
  }

  function exportState() {
    const blob = new Blob(
      [
        JSON.stringify(
          { version: 1, exportedAt: new Date().toISOString(), ...state },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DeutschMeister-Wortschatz-${dateKey()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function importState(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const cards = Array.isArray(parsed.cards)
        ? parsed.cards.map(validImportedCard).filter(Boolean)
        : [];
      if (!cards.length)
        throw new Error("Die Sicherungsdatei enthält keine gültigen Karten.");
      const same = (x, y) =>
        x.term.trim() === y.term.trim() &&
        x.meaning.trim() === y.meaning.trim();
      for (const c of cards) {
        const found = state.cards.find((x) => same(x, c));
        if (found) c.id = found.id;
        else if (state.cards.some((x) => x.id === c.id)) c.id = randomId();
        state.cards = mergeCards(state.cards, [c], { restoreReviews: true });
      }
      state.reviewDates = {
        ...state.reviewDates,
        ...(parsed.reviewDates || {}),
      };
      saveState();
      elements.inputStatus.textContent = `${cards.length} Karten erfolgreich importiert.`;
      rebuildQueue({ resetSession: true });
    } catch (error) {
      elements.inputStatus.textContent =
        error.message || "Die Wortschatzdatei konnte nicht gelesen werden.";
    } finally {
      elements.importInput.value = "";
    }
  }

  elements.lessonViewButton.addEventListener("click", showLesson);
  elements.vocabViewButton.addEventListener(
    "click",
    () => void showVocabulary(),
  );
  elements.moduleSelect.addEventListener("change", () =>
    setModule(elements.moduleSelect.value),
  );
  elements.addModuleWords.addEventListener(
    "click",
    () => void addCurrentModuleCards(),
  );
  elements.createCards.addEventListener(
    "click",
    () => void createCustomCards(),
  );
  elements.sharePrompt.addEventListener("click", () => void shareCoachPrompt());
  elements.exportButton.addEventListener("click", exportState);
  elements.importInput.addEventListener(
    "change",
    () => void importState(elements.importInput.files[0]),
  );
  elements.filters.addEventListener("click", (event) => {
    const filter = event.target.closest("[data-filter]")?.dataset.filter;
    if (!filter) return;
    reviewFilter = filter;
    elements.filters.querySelectorAll("[data-filter]").forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    rebuildQueue({ resetSession: true });
  });
  elements.ratingButtons.addEventListener("click", (event) => {
    const rating = event.target.closest("[data-rating]")?.dataset.rating;
    if (rating) rateCard(rating);
  });
  document.addEventListener("keydown", (event) => {
    if (
      document.querySelector(".app-shell").dataset.view !== "words" ||
      document.querySelector("dialog[open]") ||
      !isVocabularyView ||
      event.defaultPrevented ||
      event.target.closest(
        "input,textarea,select,button,a,summary,[contenteditable]",
      )
    )
      return;
    if (event.code === "Space") {
      event.preventDefault();
      flipCard();
      return;
    }
    const ratings = { 1: "again", 2: "hard", 3: "good", 4: "easy" };
    if (ratings[event.key]) rateCard(ratings[event.key]);
  });

  populateModuleSelect();
  rebuildQueue({ resetSession: true });

  return {
    cards: () => state.cards,
    manual(id, rating) {
      const i = state.cards.findIndex((c) => c.id === id);
      if (i < 0) return;
      const card = state.cards[i];
      state.cards[i] = scheduleCard(card, rating);
      state.reviewDates[dateKey()] = true;
      reviewedInSession.add(id);
      saveState();
      onCardReviewed(card, isDue(card));
      rebuildQueue();
    },
    setActiveModule(moduleId) {
      setModule(moduleId);
    },
    refresh() {
      renderAll();
    },
  };
}
