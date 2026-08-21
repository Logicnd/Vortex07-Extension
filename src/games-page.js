/* Vortex07 Games page — top rated */

(function initVortex07GamesPage(global) {
  const Api = global.Vortex07Api;

  const TOP_RATED_PATH = "/v1/games/top/rated";

  function safeString(value) {
    return String(value ?? "");
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function escapeHtml(value) {
    return safeString(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isGamesRoute() {
    const path = safeString(window.location.pathname).toLowerCase();
    const hash = safeString(window.location.hash).toLowerCase();
    return path === "/games" || path === "/games/" || hash === "#games" || hash.startsWith("#games");
  }

  function extractIdFromHref(href) {
    const m = safeString(href).match(/\/games\/(\d+)/i);
    return m ? safeNumber(m[1]) : null;
  }

  function gameCardHtml(game) {
    const id = extractIdFromHref(game.href) || safeNumber(game.id);
    const href = id != null ? `/games/${encodeURIComponent(id)}` : "#";
    const title = safeString(game.title || game.name || "Untitled").trim();
    let thumb = safeString(game.thumb || game.thumbnail || "");
    if (!thumb && id != null) {
      thumb = `/assets/thumbnails/${encodeURIComponent(id)}.png`;
    }

    const imgHtml = thumb
      ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(title)}" loading="lazy" width="184" height="115" />`
      : `<div class="vx-games-thumb-fallback">${escapeHtml(title.slice(0, 2))}</div>`;

    return `<a class="vx-games-card" href="${escapeHtml(href)}" title="${escapeHtml(title)}">
      <div class="vx-games-thumb">${imgHtml}</div>
      <div class="vx-games-body">
        <div class="vx-games-title">${escapeHtml(title)}</div>
      </div>
    </a>`;
  }

  function sectionHtml(label, games) {
    const cards = (Array.isArray(games) ? games : []).map(gameCardHtml).join("");
    return `<section class="vx-games-section">
      <h2 class="vx-games-section-title">${escapeHtml(label)}</h2>
      <div class="vx-games-grid">${cards || '<p class="vx-games-empty">No games yet.</p>'}</div>
    </section>`;
  }

  async function apiGet(path) {
    if (!Api?.api) throw new Error("Vortex07Api missing");
    const data = await Api.api(path, { method: "GET" });
    return data || {};
  }

  async function fetchTopRated() {
    try {
      const data = await apiGet(TOP_RATED_PATH);
      return Array.isArray(data?.games) ? data.games : Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function scrapeHomeGames() {
    const cards = [];
    document.querySelectorAll(".game-card, a[href*='/games/'], a[href*='/places/']").forEach((el) => {
      const href = el.getAttribute("href") || "";
      if (!/\/games\//i.test(href) && !/\/places\//i.test(href)) return;

      const title =
        el.querySelector(".game-card-title")?.textContent?.trim() ||
        el.querySelector(".game-card-body")?.textContent?.trim() ||
        "Untitled";

      const thumb =
        el.querySelector("img")?.getAttribute("src") ||
        el.querySelector("img")?.getAttribute("data-src") ||
        "";

      cards.push({ href, title, thumb });
    });
    return cards.slice(0, 5);
  }

  async function render(root) {
    if (!isGamesRoute()) return;

    let topRated = await fetchTopRated();
    if (!topRated.length) topRated = scrapeHomeGames();

    root.innerHTML = `
      <div class="vx-games-page">
        ${sectionHtml("Top Rated", topRated)}
      </div>
    `;
  }

  function enhance() {
    if (!document.documentElement.classList.contains("vortex07-active")) return;
    const root = document.querySelector("#Body .page, #Body main, body > .page") || document.body;
    void render(root);
  }

  function scheduleEnhance() {
    setTimeout(enhance, 80);
  }

  global.Vortex07GamesPage = {
    enhance,
    scheduleEnhance,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
