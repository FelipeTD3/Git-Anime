/* GitAnime — app.js corrigido
   Correções principais:
   - Carrossel sem clones gigantes e sem saltos visuais.
   - Centralização recalculada com getBoundingClientRect.
   - Fetch com controle de carregamento e tratamento de erro 429/HTTP.
   - Modais, listas, favoritos, filtros e histórico funcionando de forma isolada.
*/

const API = "https://api.jikan.moe/v4";
const FALLBACK_IMAGE = "https://placehold.co/320x480/1c2230/34d399?text=N%2FA";

const $ = (id) => document.getElementById(id);

const els = {
  searchInput: $("searchInput"),
  clearSearchBtn: $("clearSearchBtn"),
  sectionTitle: $("sectionTitle"),
  showFavoritesBtn: $("showFavoritesBtn"),
  showListsBtn: $("showListsBtn"),
  backToTopBtn: $("backToTopBtn"),
  toggleFiltersBtn: $("toggleFiltersBtn"),
  filtersBar: $("filtersBar"),
  applyFiltersBtn: $("applyFiltersBtn"),
  clearFiltersBtn: $("clearFiltersBtn"),
  surpriseBtn: $("surpriseBtn"),
  loadMoreContainer: $("loadMoreContainer"),
  loadMoreBtn: $("loadMoreBtn"),
  favCount: $("favCount"),
  toast: $("toast"),
  genreScroll: $("genreScroll"),
  themeToggleBtn: $("themeToggleBtn"),
  searchHistory: $("searchHistory"),
  carouselTrack: $("carouselTrack"),
  carouselViewport: $("carouselViewport"),
  arrowLeft: $("arrowLeft"),
  arrowRight: $("arrowRight"),
  infoPanelInner: $("infoPanelInner"),
  infoPanelBg: $("infoPanelBg"),
  infoTitle: $("infoTitle"),
  infoMeta: $("infoMeta"),
  infoTags: $("infoTags"),
  infoFavBtn: $("infoFavBtn"),
  infoListBtn: $("infoListBtn"),
  infoDetailBtn: $("infoDetailBtn"),
  modal: $("modal"),
  modalBackdrop: $("modalBackdrop"),
  modalClose: $("modalClose"),
  modalBody: $("modalBody"),
  listsModal: $("listsModal"),
  listsModalBackdrop: $("listsModalBackdrop"),
  listsModalClose: $("listsModalClose"),
  listsContent: $("listsContent"),
  addToListModal: $("addToListModal"),
  addToListBackdrop: $("addToListBackdrop"),
  addToListClose: $("addToListClose"),
  addToListTitle: $("addToListAnimeTitle"),
  animeNote: $("animeNote"),
  saveNoteBtn: $("saveNoteBtn"),
  filterType: $("filterType"),
  filterStatus: $("filterStatus"),
  filterYear: $("filterYear"),
  filterRating: $("filterRating"),
  filterOrder: $("filterOrder"),
  exportBtn: $("exportBtn"),
  importFile: $("importFile")
};

const GENRES = [
  { id: 1, name: "Action" },
  { id: 2, name: "Adventure" },
  { id: 4, name: "Comedy" },
  { id: 8, name: "Drama" },
  { id: 10, name: "Fantasy" },
  { id: 14, name: "Horror" },
  { id: 22, name: "Romance" },
  { id: 24, name: "Sci-Fi" },
  { id: 36, name: "Slice of Life" },
  { id: 37, name: "Supernatural" },
  { id: 27, name: "Shounen" },
  { id: 42, name: "Seinen" },
  { id: 7, name: "Mystery" },
  { id: 40, name: "Psychological" },
  { id: 23, name: "School" },
  { id: 62, name: "Isekai" }
];

const defaultLists = {
  watching: [],
  planToWatch: [],
  completed: []
};

let favorites = readStorage("anidex-favorites", []);
let userLists = normalizeLists(readStorage("anidex-lists", defaultLists));
let searchHistory = readStorage("anidex-history", []);
let notes = readStorage("anidex-notes", {});
let allAnimes = [];
let focusedIndex = 0;
let currentMode = "top";
let currentQuery = "";
let currentGenre = null;
let currentPage = 1;
let hasNextPage = false;
let isLoading = false;
let toastTimer = null;
let activeListTab = "watching";
let addToListTarget = null;
let selectedListForAdd = null;
let dragStartX = 0;
let dragDeltaX = 0;
let mouseDragging = false;
let lastRequestToken = 0;

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : structuredCloneSafe(fallback);
  } catch {
    return structuredCloneSafe(fallback);
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    showToast("Não foi possível salvar localmente.");
  }
}

function structuredCloneSafe(value) {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}

function normalizeLists(value) {
  return {
    watching: Array.isArray(value?.watching) ? value.watching : [],
    planToWatch: Array.isArray(value?.planToWatch) ? value.planToWatch : [],
    completed: Array.isArray(value?.completed) ? value.completed : []
  };
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function showToast(message, duration = 2400) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  requestAnimationFrame(() => els.toast.classList.add("show"));
  toastTimer = setTimeout(() => {
    els.toast.classList.remove("show");
    setTimeout(() => els.toast.classList.add("hidden"), 280);
  }, duration);
}

function safeImage(anime) {
  return anime?.images?.jpg?.large_image_url
    || anime?.images?.webp?.large_image_url
    || anime?.images?.jpg?.image_url
    || FALLBACK_IMAGE;
}

function animeKey(anime) {
  return Number(anime?.mal_id);
}

function dedupeAnimes(list) {
  const map = new Map();
  list.forEach((anime) => {
    const id = animeKey(anime);
    if (id && !map.has(id)) map.set(id, anime);
  });
  return [...map.values()];
}

function updateFavCount() {
  const count = favorites.length;
  els.favCount.textContent = count;
  els.favCount.classList.toggle("hidden", count === 0);
}

function applyTheme(theme) {
  const finalTheme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", finalTheme);
  els.themeToggleBtn.textContent = finalTheme === "dark" ? "🌙" : "☀️";
  writeStorage("anidex-theme", finalTheme);
}

function buildFilterQuery() {
  const params = new URLSearchParams();

  if (els.filterType.value) params.set("type", els.filterType.value);
  if (els.filterStatus.value) params.set("status", els.filterStatus.value);
  if (els.filterYear.value) params.set("start_date", `${els.filterYear.value}-01-01`);
  if (els.filterRating.value) params.set("min_score", els.filterRating.value);

  if (els.filterOrder.value) {
    params.set("order_by", els.filterOrder.value);
    params.set("sort", "desc");
  }

  const query = params.toString();
  return query ? `&${query}` : "";
}

async function requestJikan(path) {
  const response = await fetch(`${API}${path}`);

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("A API limitou muitas buscas seguidas. Aguarde alguns segundos e tente novamente.");
    }
    throw new Error("Não foi possível carregar os dados agora.");
  }

  return response.json();
}

function setLoadingState(loading) {
  isLoading = loading;
  els.loadMoreBtn.disabled = loading;
  els.loadMoreBtn.textContent = loading ? "Carregando…" : "Carregar mais fitas";
}

function showSkeletons() {
  els.infoPanelInner.classList.add("hidden");
  els.infoPanelBg.classList.remove("visible");
  els.arrowLeft.classList.add("hidden");
  els.arrowRight.classList.add("hidden");
  els.loadMoreContainer.classList.add("hidden");

  els.carouselTrack.classList.add("no-transition");
  els.carouselTrack.style.transform = "translateX(0)";
  els.carouselTrack.innerHTML = Array.from({ length: 10 }, (_, index) => (
    `<div class="vhs-skel${index === 4 ? " vhs-skel--center" : ""}"></div>`
  )).join("");
  els.carouselTrack.offsetHeight;
  els.carouselTrack.classList.remove("no-transition");
}

function showEmpty(message = "Nenhum anime encontrado.<br>Tente outro termo ou ajuste os filtros.") {
  allAnimes = [];
  focusedIndex = 0;
  els.carouselTrack.classList.add("no-transition");
  els.carouselTrack.style.transform = "translateX(0)";
  els.carouselTrack.innerHTML = `<p class="shelf-empty">${message}</p>`;
  els.infoPanelInner.classList.add("hidden");
  els.infoPanelBg.classList.remove("visible");
  els.arrowLeft.classList.add("hidden");
  els.arrowRight.classList.add("hidden");
  els.loadMoreContainer.classList.add("hidden");
  els.carouselTrack.offsetHeight;
  els.carouselTrack.classList.remove("no-transition");
}

function showError(message = "Erro ao carregar.<br>Verifique sua conexão e tente novamente.") {
  els.carouselTrack.innerHTML = `<p class="shelf-empty">${message}</p>`;
  els.infoPanelInner.classList.add("hidden");
  els.arrowLeft.classList.add("hidden");
  els.arrowRight.classList.add("hidden");
  els.loadMoreContainer.classList.add("hidden");
}

function ingestAnimes(incoming, { reset = false } = {}) {
  const cleanIncoming = Array.isArray(incoming) ? incoming.filter(Boolean) : [];

  if (reset) {
    allAnimes = cleanIncoming;
    focusedIndex = 0;
  } else {
    allAnimes = dedupeAnimes([...allAnimes, ...cleanIncoming]);
  }

  if (!allAnimes.length) {
    showEmpty();
    return;
  }

  renderCarousel();
  updateLoadMoreVisibility();
}

function renderCarousel() {
  const fragment = document.createDocumentFragment();

  allAnimes.forEach((anime, index) => {
    fragment.appendChild(createCard(anime, index));
  });

  els.carouselTrack.innerHTML = "";
  els.carouselTrack.appendChild(fragment);

  focusedIndex = clampIndex(focusedIndex);
  updateCardFocus();
  positionTrack(false);
  updateInfoPanel();
  updateArrows();
}

function createCard(anime, index) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "vhs-card";
  card.dataset.index = String(index);
  card.dataset.malId = String(animeKey(anime));
  card.style.animationDelay = `${Math.min(index, 12) * 0.035}s`;

  card.innerHTML = `
    <div class="vhs-case">
      <img class="vhs-cover" src="${escapeHTML(safeImage(anime))}" alt="${escapeHTML(anime.title || "Anime")}" loading="lazy">
      <div class="vhs-gloss"></div>
      <div class="vhs-tint"></div>
      <div class="vhs-spine">${escapeHTML(anime.title || "Sem título")}</div>
    </div>
  `;

  const img = card.querySelector("img");
  img.addEventListener("error", () => {
    img.src = FALLBACK_IMAGE;
  }, { once: true });

  card.addEventListener("click", () => {
    if (index === focusedIndex) {
      openModal(allAnimes[focusedIndex]);
      return;
    }

    focusedIndex = index;
    updateCardFocus();
    positionTrack(true);
    updateInfoPanel();
  });

  return card;
}

function clampIndex(index) {
  if (!allAnimes.length) return 0;
  return Math.min(Math.max(index, 0), allAnimes.length - 1);
}

function updateCardFocus() {
  const cards = [...els.carouselTrack.querySelectorAll(".vhs-card")];

  cards.forEach((card, index) => {
    const anime = allAnimes[index];
    const isCenter = index === focusedIndex;
    card.classList.toggle("vhs-card--center", isCenter);
    card.setAttribute("aria-current", isCenter ? "true" : "false");

    const caseEl = card.querySelector(".vhs-case");
    card.querySelectorAll(".vhs-score, .vhs-list-dot, .vhs-fav-star").forEach((node) => node.remove());

    if (!isCenter || !caseEl || !anime) return;

    if (anime.score) {
      caseEl.insertAdjacentHTML("beforeend", `<div class="vhs-score">⭐ ${escapeHTML(anime.score)}</div>`);
    }

    const listName = getAnimeList(animeKey(anime));
    if (listName) {
      caseEl.insertAdjacentHTML("beforeend", `<div class="vhs-list-dot">${escapeHTML(listLabel(listName).split(" ")[0])}</div>`);
    }

    if (isFavorite(animeKey(anime))) {
      caseEl.insertAdjacentHTML("beforeend", `<div class="vhs-fav-star">★</div>`);
    }
  });
}

function positionTrack(animate = true) {
  if (!allAnimes.length) return;

  const card = els.carouselTrack.querySelector(`.vhs-card[data-index="${focusedIndex}"]`);
  if (!card) return;

  if (!animate) els.carouselTrack.classList.add("no-transition");

  const viewportRect = els.carouselViewport.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const currentTransform = getTranslateX(els.carouselTrack);
  const viewportCenter = viewportRect.left + viewportRect.width / 2;
  const cardCenter = cardRect.left + cardRect.width / 2;
  const nextTransform = currentTransform + (viewportCenter - cardCenter);

  els.carouselTrack.style.transform = `translateX(${nextTransform}px)`;

  if (!animate) {
    els.carouselTrack.offsetHeight;
    els.carouselTrack.classList.remove("no-transition");
  }
}

function getTranslateX(element) {
  const style = getComputedStyle(element);
  const matrix = new DOMMatrixReadOnly(style.transform === "none" ? undefined : style.transform);
  return matrix.m41;
}

function updateArrows() {
  const show = allAnimes.length > 1;
  els.arrowLeft.classList.toggle("hidden", !show);
  els.arrowRight.classList.toggle("hidden", !show);
}

function updateLoadMoreVisibility() {
  els.loadMoreContainer.classList.toggle("hidden", !hasNextPage || currentMode === "favorites");
}

function navigate(direction) {
  if (!allAnimes.length) return;

  focusedIndex = (focusedIndex + direction + allAnimes.length) % allAnimes.length;
  updateCardFocus();
  positionTrack(true);
  updateInfoPanel();

  const nearingEnd = direction > 0 && focusedIndex >= allAnimes.length - 3;
  if (nearingEnd && hasNextPage && !isLoading && currentMode !== "favorites") {
    loadMore({ silent: true });
  }
}

function updateInfoPanel() {
  const anime = allAnimes[focusedIndex];
  if (!anime) {
    els.infoPanelInner.classList.add("hidden");
    return;
  }

  const id = animeKey(anime);
  const metadata = [
    anime.score ? `⭐ ${anime.score}` : null,
    anime.episodes ? `🎬 ${anime.episodes} eps` : null,
    anime.type ? `📺 ${anime.type}` : null,
    anime.year ? `📅 ${anime.year}` : null,
    anime.status ? `🟢 ${anime.status}` : null
  ].filter(Boolean).join("  ·  ");

  els.infoTitle.textContent = anime.title || "Sem título";
  els.infoMeta.textContent = metadata || "Informações indisponíveis";
  els.infoTags.innerHTML = (anime.genres || [])
    .slice(0, 5)
    .map((genre) => `<span class="info-tag">${escapeHTML(genre.name)}</span>`)
    .join("");

  els.infoFavBtn.textContent = isFavorite(id) ? "★ Favoritado" : "☆ Favoritar";
  els.infoFavBtn.classList.toggle("is-fav", isFavorite(id));
  els.infoFavBtn.onclick = () => toggleFavorite(anime);

  els.infoListBtn.onclick = () => openAddToList(anime);
  els.infoDetailBtn.onclick = () => openModal(anime);

  els.infoPanelBg.style.backgroundImage = `url("${safeImage(anime)}")`;
  els.infoPanelBg.classList.add("visible");

  els.infoPanelInner.classList.remove("hidden");
  els.infoPanelInner.style.animation = "none";
  els.infoPanelInner.offsetHeight;
  els.infoPanelInner.style.animation = "";
}

async function fetchTop(page = 1) {
  const token = ++lastRequestToken;
  currentMode = "top";
  currentPage = page;
  currentQuery = "";
  currentGenre = null;
  els.sectionTitle.textContent = "TOP ANIMES";
  els.backToTopBtn.classList.add("hidden");

  if (page === 1) showSkeletons();

  try {
    setLoadingState(true);
    const data = await requestJikan(`/top/anime?limit=12&page=${page}${buildFilterQuery()}`);
    if (token !== lastRequestToken) return;

    hasNextPage = Boolean(data.pagination?.has_next_page);
    currentPage = page;
    ingestAnimes(data.data, { reset: page === 1 });
  } catch (error) {
    if (token === lastRequestToken) showError(error.message);
  } finally {
    if (token === lastRequestToken) setLoadingState(false);
  }
}

async function searchAnime(query, page = 1) {
  const cleanQuery = query.trim();
  if (!cleanQuery) return;

  const token = ++lastRequestToken;
  currentMode = "search";
  currentQuery = cleanQuery;
  currentPage = page;
  currentGenre = null;
  els.sectionTitle.textContent = `"${cleanQuery.toUpperCase()}"`;
  els.backToTopBtn.classList.remove("hidden");
  clearActiveGenres();

  if (page === 1) {
    addToHistory(cleanQuery);
    showSkeletons();
  }

  try {
    setLoadingState(true);
    const data = await requestJikan(`/anime?q=${encodeURIComponent(cleanQuery)}&sfw=true&limit=12&page=${page}${buildFilterQuery()}`);
    if (token !== lastRequestToken) return;

    hasNextPage = Boolean(data.pagination?.has_next_page);
    currentPage = page;
    ingestAnimes(data.data, { reset: page === 1 });
  } catch (error) {
    if (token === lastRequestToken) showError(error.message);
  } finally {
    if (token === lastRequestToken) setLoadingState(false);
  }
}

async function searchGenre(genre, page = 1) {
  const token = ++lastRequestToken;
  currentMode = "genre";
  currentGenre = genre;
  currentPage = page;
  currentQuery = "";
  els.sectionTitle.textContent = genre.name.toUpperCase();
  els.backToTopBtn.classList.remove("hidden");

  if (page === 1) showSkeletons();

  try {
    setLoadingState(true);
    const data = await requestJikan(`/anime?genres=${genre.id}&sfw=true&limit=12&page=${page}&order_by=score&sort=desc${buildFilterQuery()}`);
    if (token !== lastRequestToken) return;

    hasNextPage = Boolean(data.pagination?.has_next_page);
    currentPage = page;
    ingestAnimes(data.data, { reset: page === 1 });
  } catch (error) {
    if (token === lastRequestToken) showError(error.message);
  } finally {
    if (token === lastRequestToken) setLoadingState(false);
  }
}

async function fetchRandom() {
  els.surpriseBtn.disabled = true;
  els.surpriseBtn.textContent = "⏳";

  try {
    const data = await requestJikan("/random/anime");
    if (data.data) openModal(data.data);
  } catch (error) {
    showToast(error.message || "Não foi possível buscar um anime aleatório.");
  } finally {
    els.surpriseBtn.disabled = false;
    els.surpriseBtn.textContent = "🎲";
  }
}

async function fetchDetails(id) {
  try {
    const [full, relations] = await Promise.allSettled([
      requestJikan(`/anime/${id}/full`),
      requestJikan(`/anime/${id}/relations`)
    ]);

    return {
      detail: full.status === "fulfilled" ? full.value.data : null,
      related: relations.status === "fulfilled" ? relations.value.data : []
    };
  } catch {
    return { detail: null, related: [] };
  }
}

function isFavorite(id) {
  return favorites.some((anime) => animeKey(anime) === Number(id));
}

function toggleFavorite(anime) {
  const id = animeKey(anime);
  if (!id) return;

  if (isFavorite(id)) {
    favorites = favorites.filter((item) => animeKey(item) !== id);
    showToast(`"${anime.title}" removido dos favoritos.`);
  } else {
    favorites = dedupeAnimes([anime, ...favorites]);
    showToast(`"${anime.title}" favoritado!`);
  }

  writeStorage("anidex-favorites", favorites);
  updateFavCount();

  if (currentMode === "favorites") {
    allAnimes = [...favorites];
    focusedIndex = clampIndex(focusedIndex);
    if (!allAnimes.length) showEmpty("Você ainda não favoritou nenhum anime.");
    else renderCarousel();
  } else {
    updateCardFocus();
    updateInfoPanel();
  }
}

function showFavorites() {
  currentMode = "favorites";
  currentQuery = "";
  currentGenre = null;
  hasNextPage = false;
  els.sectionTitle.textContent = "FAVORITOS";
  els.backToTopBtn.classList.remove("hidden");
  clearActiveGenres();

  if (!favorites.length) {
    showEmpty("Você ainda não favoritou nenhum anime.");
    return;
  }

  allAnimes = [...favorites];
  focusedIndex = 0;
  renderCarousel();
  updateLoadMoreVisibility();
}

function listLabel(key) {
  return {
    watching: "👁 Assistindo",
    planToWatch: "📌 Quero ver",
    completed: "✅ Assistido"
  }[key] || key;
}

function getAnimeList(id) {
  const numericId = Number(id);
  return Object.keys(userLists).find((key) => userLists[key].some((anime) => animeKey(anime) === numericId)) || null;
}

function addToList(anime, key) {
  if (!userLists[key]) return;

  const id = animeKey(anime);
  Object.keys(userLists).forEach((listKey) => {
    userLists[listKey] = userLists[listKey].filter((item) => animeKey(item) !== id);
  });

  userLists[key].unshift(anime);
  userLists[key] = dedupeAnimes(userLists[key]);
  writeStorage("anidex-lists", userLists);
}

function removeFromList(id) {
  const numericId = Number(id);
  Object.keys(userLists).forEach((key) => {
    userLists[key] = userLists[key].filter((anime) => animeKey(anime) !== numericId);
  });
  writeStorage("anidex-lists", userLists);
}

function openAddToList(anime) {
  addToListTarget = anime;
  selectedListForAdd = getAnimeList(animeKey(anime));
  els.addToListTitle.textContent = `"${anime.title}"`;
  els.animeNote.value = notes[animeKey(anime)] || "";

  document.querySelectorAll(".atl-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.list === selectedListForAdd);
  });

  openDialog(els.addToListModal);
}

function closeAddToList() {
  closeDialog(els.addToListModal);
  addToListTarget = null;
  selectedListForAdd = null;
}

function saveListAndNote() {
  if (!addToListTarget) return;

  const id = animeKey(addToListTarget);
  if (selectedListForAdd) {
    addToList(addToListTarget, selectedListForAdd);
    showToast(`Adicionado: ${listLabel(selectedListForAdd)}`);
  }

  const note = els.animeNote.value.trim();
  if (note) notes[id] = note;
  else delete notes[id];

  writeStorage("anidex-notes", notes);
  closeAddToList();

  if (currentMode === "favorites" && allAnimes.length) renderCarousel();
  else {
    updateCardFocus();
    updateInfoPanel();
  }
}

function openListsModal() {
  openDialog(els.listsModal);
  renderLists();
}

function closeListsModal() {
  closeDialog(els.listsModal);
}

function renderLists() {
  const items = userLists[activeListTab] || [];

  if (!items.length) {
    els.listsContent.innerHTML = `<p class="shelf-empty" style="padding: 26px 0">Nenhum anime aqui ainda.</p>`;
    return;
  }

  els.listsContent.innerHTML = items.map((anime) => {
    const id = animeKey(anime);
    return `
      <div class="list-item">
        <img src="${escapeHTML(safeImage(anime))}" alt="${escapeHTML(anime.title || "Anime")}" loading="lazy">
        <div class="list-item-info">
          <strong>${escapeHTML(anime.title || "Sem título")}</strong>
          ${notes[id] ? `<p class="list-item-note">${escapeHTML(notes[id])}</p>` : ""}
        </div>
        <button class="list-item-remove" type="button" data-id="${id}" aria-label="Remover">✕</button>
      </div>
    `;
  }).join("");

  els.listsContent.querySelectorAll("img").forEach((img) => {
    img.addEventListener("error", () => { img.src = FALLBACK_IMAGE; }, { once: true });
  });
}

function exportData() {
  const data = { favorites, userLists, notes, exportedAt: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = "gitanime-backup.json";
  anchor.click();

  URL.revokeObjectURL(url);
}

function importData(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || "{}"));

      favorites = Array.isArray(data.favorites) ? dedupeAnimes(data.favorites) : favorites;
      userLists = normalizeLists(data.userLists);
      notes = typeof data.notes === "object" && data.notes ? data.notes : notes;

      writeStorage("anidex-favorites", favorites);
      writeStorage("anidex-lists", userLists);
      writeStorage("anidex-notes", notes);

      updateFavCount();
      renderLists();
      if (currentMode === "favorites") showFavorites();
      else {
        updateCardFocus();
        updateInfoPanel();
      }

      showToast("Dados importados com sucesso.");
    } catch {
      showToast("Arquivo inválido. Importe um JSON exportado pelo GitAnime.");
    } finally {
      event.target.value = "";
    }
  };

  reader.readAsText(file);
}

async function openModal(anime) {
  if (!anime) return;

  openDialog(els.modal);
  els.modalBody.innerHTML = `
    <div class="md-inner">
      <img class="md-cover" src="${escapeHTML(safeImage(anime))}" alt="${escapeHTML(anime.title || "Anime")}">
      <div class="md-info">
        <h2 class="md-title" id="modalTitle">${escapeHTML(anime.title || "Sem título")}</h2>
        <p class="md-row">Carregando detalhes…</p>
      </div>
    </div>
  `;

  els.modalBody.querySelector("img")?.addEventListener("error", (event) => {
    event.currentTarget.src = FALLBACK_IMAGE;
  }, { once: true });

  const id = animeKey(anime);
  const { detail, related } = await fetchDetails(id);
  const data = detail || anime;
  const isFav = isFavorite(id);
  const synopsis = data.synopsis || "Sinopse indisponível.";
  const shortSynopsis = synopsis.length > 460 ? `${synopsis.slice(0, 460).trim()}…` : synopsis;

  els.modalBody.innerHTML = `
    <div class="md-inner">
      <img class="md-cover" src="${escapeHTML(safeImage(data))}" alt="${escapeHTML(data.title || "Anime")}" loading="lazy">

      <div class="md-info">
        <h2 class="md-title" id="modalTitle">${escapeHTML(data.title || "Sem título")}</h2>
        <p class="md-row">⭐ Nota: ${escapeHTML(data.score ?? "N/A")} · 📺 ${escapeHTML(data.type ?? "N/A")} · 🎬 ${escapeHTML(data.episodes ?? "N/A")} eps</p>
        <p class="md-row">📅 ${escapeHTML(data.year ?? data.aired?.string ?? "Ano indisponível")}</p>
        <p class="md-row">📌 ${escapeHTML(data.status ?? "Status indisponível")}</p>

        <div class="md-genres">
          ${(data.genres || []).slice(0, 8).map((genre) => `<span class="md-genre">${escapeHTML(genre.name)}</span>`).join("")}
        </div>

        <p class="md-synopsis" id="mdSynopsis">${escapeHTML(shortSynopsis)}</p>
        ${synopsis.length > 460 ? `<button class="synopsis-toggle" type="button" id="synopsisToggle">Ler sinopse completa</button>` : ""}

        <div class="md-actions">
          <button class="md-btn md-btn-primary ${isFav ? "is-fav" : ""}" type="button" id="modalFavBtn">${isFav ? "★ Favoritado" : "☆ Favoritar"}</button>
          <button class="md-btn md-btn-ghost" type="button" id="modalListBtn">📋 Lista</button>
          ${data.url ? `<a class="md-btn md-btn-ghost" href="${escapeHTML(data.url)}" target="_blank" rel="noopener noreferrer">🌐 MyAnimeList</a>` : ""}
        </div>
      </div>
    </div>

    <div id="mdTrailer"></div>
    <div id="mdRelated"></div>
  `;

  els.modalBody.querySelector(".md-cover")?.addEventListener("error", (event) => {
    event.currentTarget.src = FALLBACK_IMAGE;
  }, { once: true });

  $("modalFavBtn")?.addEventListener("click", () => {
    toggleFavorite(data);
    openModal(data);
  });

  $("modalListBtn")?.addEventListener("click", () => {
    closeModal();
    openAddToList(data);
  });

  $("synopsisToggle")?.addEventListener("click", (event) => {
    const expanded = event.currentTarget.dataset.expanded === "true";
    $("mdSynopsis").textContent = expanded ? shortSynopsis : synopsis;
    event.currentTarget.textContent = expanded ? "Ler sinopse completa" : "Mostrar menos";
    event.currentTarget.dataset.expanded = expanded ? "false" : "true";
  });

  renderTrailer(data);
  renderRelated(related);
}

function renderTrailer(data) {
  const trailerEl = $("mdTrailer");
  const youtubeId = data?.trailer?.youtube_id;

  if (!trailerEl || !youtubeId) return;

  trailerEl.innerHTML = `
    <div class="md-trailer">
      <iframe
        src="https://www.youtube.com/embed/${encodeURIComponent(youtubeId)}"
        title="Trailer de ${escapeHTML(data.title || "anime")}"
        allowfullscreen
        loading="lazy">
      </iframe>
    </div>
  `;
}

function renderRelated(related) {
  const relatedEl = $("mdRelated");
  if (!relatedEl || !Array.isArray(related)) return;

  const entries = related
    .flatMap((item) => item.entry || [])
    .filter((item) => item.type === "anime" && item.mal_id)
    .slice(0, 10);

  if (!entries.length) return;

  relatedEl.innerHTML = `
    <div class="md-related">
      <h3>Animes relacionados</h3>
      <div class="related-scroll" id="relatedScroll">
        ${entries.map((item) => `
          <article class="related-card" data-id="${item.mal_id}" tabindex="0" role="button">
            <img src="${FALLBACK_IMAGE}" alt="${escapeHTML(item.name)}" id="related-${item.mal_id}" loading="lazy">
            <p>${escapeHTML(item.name)}</p>
          </article>
        `).join("")}
      </div>
    </div>
  `;

  entries.forEach(async (item) => {
    try {
      const data = await requestJikan(`/anime/${item.mal_id}`);
      const image = safeImage(data.data);
      const img = $(`related-${item.mal_id}`);
      if (img) img.src = image;
    } catch {
      /* mantém fallback */
    }
  });

  $("relatedScroll")?.addEventListener("click", async (event) => {
    const card = event.target.closest(".related-card");
    if (!card) return;

    try {
      const data = await requestJikan(`/anime/${card.dataset.id}`);
      if (data.data) openModal(data.data);
    } catch {
      showToast("Não foi possível abrir esse anime relacionado.");
    }
  });
}

function openDialog(element) {
  element.classList.remove("hidden");
  document.body.style.overflow = "hidden";
}

function closeDialog(element) {
  element.classList.add("hidden");

  const anyOpen = [els.modal, els.listsModal, els.addToListModal].some((modal) => !modal.classList.contains("hidden"));
  if (!anyOpen) document.body.style.overflow = "";
}

function closeModal() {
  closeDialog(els.modal);
  els.modalBody.innerHTML = "";
}

function addToHistory(query) {
  searchHistory = [query, ...searchHistory.filter((item) => item.toLowerCase() !== query.toLowerCase())].slice(0, 8);
  writeStorage("anidex-history", searchHistory);
}

function renderHistory() {
  const value = els.searchInput.value.trim().toLowerCase();
  const matches = searchHistory.filter((item) => item.toLowerCase().includes(value));

  if (!matches.length) {
    els.searchHistory.classList.add("hidden");
    return;
  }

  els.searchHistory.innerHTML = matches.map((item) => `
    <div class="history-item" data-query="${escapeHTML(item)}">
      <span>🕑 ${escapeHTML(item)}</span>
      <button class="history-delete" type="button" data-query="${escapeHTML(item)}" aria-label="Remover histórico">✕</button>
    </div>
  `).join("");

  els.searchHistory.classList.remove("hidden");
}

function populateYears() {
  const currentYear = new Date().getFullYear();

  for (let year = currentYear; year >= 1990; year -= 1) {
    const option = document.createElement("option");
    option.value = String(year);
    option.textContent = String(year);
    els.filterYear.appendChild(option);
  }
}

function renderGenres() {
  els.genreScroll.innerHTML = GENRES.map((genre) => (
    `<button class="genre-pill" type="button" data-id="${genre.id}" data-name="${escapeHTML(genre.name)}">${escapeHTML(genre.name)}</button>`
  )).join("");
}

function clearActiveGenres() {
  document.querySelectorAll(".genre-pill").forEach((pill) => pill.classList.remove("active"));
}

function reloadCurrentMode() {
  if (currentMode === "search" && currentQuery) {
    searchAnime(currentQuery, 1);
    return;
  }

  if (currentMode === "genre" && currentGenre) {
    searchGenre(currentGenre, 1);
    return;
  }

  fetchTop(1);
}

async function loadMore({ silent = false } = {}) {
  if (isLoading || !hasNextPage || currentMode === "favorites") return;

  const nextPage = currentPage + 1;
  if (!silent) setLoadingState(true);

  if (currentMode === "search" && currentQuery) await searchAnime(currentQuery, nextPage);
  else if (currentMode === "genre" && currentGenre) await searchGenre(currentGenre, nextPage);
  else await fetchTop(nextPage);
}

function bindEvents() {
  els.themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  els.toggleFiltersBtn.addEventListener("click", () => {
    els.filtersBar.classList.toggle("hidden");
    els.toggleFiltersBtn.textContent = els.filtersBar.classList.contains("hidden") ? "⚙ Filtros" : "⚙ Ocultar";
  });

  els.applyFiltersBtn.addEventListener("click", reloadCurrentMode);

  els.clearFiltersBtn.addEventListener("click", () => {
    [els.filterType, els.filterStatus, els.filterYear, els.filterRating, els.filterOrder].forEach((select) => {
      select.value = "";
    });
    reloadCurrentMode();
  });

  els.searchInput.addEventListener("focus", renderHistory);

  els.searchInput.addEventListener("input", () => {
    els.clearSearchBtn.classList.toggle("hidden", !els.searchInput.value);
    renderHistory();
  });

  els.searchInput.addEventListener("input", debounce(() => {
    const query = els.searchInput.value.trim();
    if (query.length >= 3) searchAnime(query, 1);
  }, 520));

  els.searchInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const query = els.searchInput.value.trim();
    if (query) {
      els.searchHistory.classList.add("hidden");
      searchAnime(query, 1);
    }
  });

  els.clearSearchBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    els.searchHistory.classList.add("hidden");
    els.searchInput.focus();
  });

  els.searchHistory.addEventListener("click", (event) => {
    const deleteButton = event.target.closest(".history-delete");
    const item = event.target.closest(".history-item");

    if (deleteButton) {
      event.stopPropagation();
      const query = deleteButton.dataset.query;
      searchHistory = searchHistory.filter((entry) => entry !== query);
      writeStorage("anidex-history", searchHistory);
      renderHistory();
      return;
    }

    if (item) {
      const query = item.dataset.query;
      els.searchInput.value = query;
      els.clearSearchBtn.classList.remove("hidden");
      els.searchHistory.classList.add("hidden");
      searchAnime(query, 1);
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search-wrapper")) els.searchHistory.classList.add("hidden");
  });

  els.genreScroll.addEventListener("click", (event) => {
    const pill = event.target.closest(".genre-pill");
    if (!pill) return;

    const genre = { id: Number(pill.dataset.id), name: pill.dataset.name };

    if (currentMode === "genre" && currentGenre?.id === genre.id) {
      clearActiveGenres();
      fetchTop(1);
      return;
    }

    clearActiveGenres();
    pill.classList.add("active");
    searchGenre(genre, 1);
  });

  els.arrowLeft.addEventListener("click", () => navigate(-1));
  els.arrowRight.addEventListener("click", () => navigate(1));
  els.showFavoritesBtn.addEventListener("click", showFavorites);
  els.showListsBtn.addEventListener("click", openListsModal);
  els.surpriseBtn.addEventListener("click", fetchRandom);
  els.loadMoreBtn.addEventListener("click", () => loadMore());

  els.backToTopBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    clearActiveGenres();
    fetchTop(1);
  });

  els.modalClose.addEventListener("click", closeModal);
  els.modalBackdrop.addEventListener("click", closeModal);
  els.listsModalClose.addEventListener("click", closeListsModal);
  els.listsModalBackdrop.addEventListener("click", closeListsModal);
  els.addToListClose.addEventListener("click", closeAddToList);
  els.addToListBackdrop.addEventListener("click", closeAddToList);

  document.querySelectorAll(".atl-btn").forEach((button) => {
    button.addEventListener("click", () => {
      selectedListForAdd = button.dataset.list;
      document.querySelectorAll(".atl-btn").forEach((btn) => btn.classList.remove("active"));
      button.classList.add("active");
    });
  });

  els.saveNoteBtn.addEventListener("click", saveListAndNote);

  document.querySelectorAll(".list-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeListTab = tab.dataset.list;
      document.querySelectorAll(".list-tab").forEach((item) => item.classList.toggle("active", item === tab));
      renderLists();
    });
  });

  els.listsContent.addEventListener("click", (event) => {
    const button = event.target.closest(".list-item-remove");
    if (!button) return;

    const id = Number(button.dataset.id);
    removeFromList(id);
    delete notes[id];
    writeStorage("anidex-notes", notes);
    renderLists();
    updateCardFocus();
    updateInfoPanel();
    showToast("Removido da lista.");
  });

  els.exportBtn.addEventListener("click", exportData);
  els.importFile.addEventListener("change", importData);

  document.addEventListener("keydown", (event) => {
    const isTyping = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
    const modalOpen = [els.modal, els.listsModal, els.addToListModal].some((modal) => !modal.classList.contains("hidden"));

    if (event.key === "Escape") {
      closeModal();
      closeListsModal();
      closeAddToList();
      return;
    }

    if (isTyping || modalOpen) return;

    if (event.key === "ArrowLeft") navigate(-1);
    if (event.key === "ArrowRight") navigate(1);
    if (event.key === "Enter" && allAnimes[focusedIndex]) openModal(allAnimes[focusedIndex]);
  });

  els.carouselViewport.addEventListener("touchstart", (event) => {
    dragStartX = event.touches[0].clientX;
    dragDeltaX = 0;
  }, { passive: true });

  els.carouselViewport.addEventListener("touchmove", (event) => {
    dragDeltaX = event.touches[0].clientX - dragStartX;
  }, { passive: true });

  els.carouselViewport.addEventListener("touchend", () => {
    if (dragDeltaX < -42) navigate(1);
    if (dragDeltaX > 42) navigate(-1);
    dragDeltaX = 0;
  });

  els.carouselViewport.addEventListener("mousedown", (event) => {
    mouseDragging = true;
    dragStartX = event.clientX;
    dragDeltaX = 0;
  });

  window.addEventListener("mousemove", (event) => {
    if (!mouseDragging) return;
    dragDeltaX = event.clientX - dragStartX;
  });

  window.addEventListener("mouseup", () => {
    if (!mouseDragging) return;
    if (dragDeltaX < -58) navigate(1);
    if (dragDeltaX > 58) navigate(-1);
    mouseDragging = false;
    dragDeltaX = 0;
  });

  window.addEventListener("resize", debounce(() => {
    if (allAnimes.length) positionTrack(false);
  }, 140));
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      /* PWA é opcional, então não interrompe a aplicação */
    });
  });
}

function init() {
  bindEvents();
  applyTheme(readStorage("anidex-theme", "dark"));
  populateYears();
  renderGenres();
  updateFavCount();
  registerServiceWorker();
  fetchTop(1);
}

init();
