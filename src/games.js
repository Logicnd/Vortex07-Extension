/* Vortex07 categorical bundle: games.js — do not edit partials; source order: rating.js, servers.js, comments.js */

/**
 * Classic Roblox-style game likes / dislikes bar.
 * API: GET/POST https://vortex07-api.vercel.app/v1/ratings/:gameId
 * Local fallback when API is down.
 */
(function initVortex07Rating(global) {
  const Ext = global.Vortex07Ext;
  const Api = global.Vortex07Api;

  const VOTES_KEY = "vortex07MyGameVotes";
  const COUNTS_KEY = "vortex07GameVoteCounts";

  let enhanceTimer = null;
  let lastGameId = null;

  function safeString(value) {
    return String(value ?? "");
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function extractIdFromHref(href) {
    const match = safeString(href).match(
      /\/(?:games|places|game|place)\/(\d+)(?:\/|$|\?)/i,
    );
    return match ? safeNumber(match[1]) : null;
  }

  function getGameIdFromPage() {
    const path = safeString(window.location.pathname);
    const fromPath = extractIdFromHref(path);
    if (fromPath !== null) return fromPath;

    const page =
      document.querySelector("#Body .page:has(> .game-banner)") ||
      document.querySelector("#Body .page:has(.game-banner)");
    if (!page) return null;

    const attr =
      page.getAttribute("data-game-id") ||
      page.getAttribute("data-place-id") ||
      page.dataset?.gameId ||
      page.dataset?.placeId;
    const fromAttr = safeNumber(attr);
    if (fromAttr !== null) return fromAttr;

    const play = page.querySelector(
      '.btn-play[href*="/games/"], .btn-play[href*="/places/"], a.btn-play',
    );
    const fromPlay = extractIdFromHref(play?.getAttribute("href") || "");
    if (fromPlay !== null) return fromPlay;

    const any = page.querySelector('a[href*="/games/"], a[href*="/places/"]');
    return extractIdFromHref(any?.getAttribute("href") || "");
  }

  function getLoggedInUserIdFromNav() {
    const selectors = [
      ".navbar #my-profile-btn",
      '.navbar-actions a[href*="/users/"]',
      '#Alerts a[href*="/users/"]',
      '#Authentication a[href*="/users/"]',
      "a#my-profile-btn",
    ];

    for (const selector of selectors) {
      const nodes = document.querySelectorAll(selector);
      for (const link of nodes) {
        const href = link.getAttribute("href") || "";
        const match = safeString(href).match(/\/users\/(\d+)(?:\/|$)/i);
        if (match) return safeNumber(match[1]);
      }
    }
    return null;
  }

  function thumbUpSvg() {
    const d =
      "M3 6.5h2.4V4.2c0-1.1.9-2 2.1-2s2.1.9 2.1 2v2.3H13c.6 0 1 .4 1 1v.6c0 1.7-.9 3.2-2.2 4.1L11.2 15H2V6.5h1z";
    return `<svg class="vortex07-game-rating-svg vortex07-game-rating-svg-up" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false"><path class="vortex07-game-rating-fill" d="${d}"/><path class="vortex07-game-rating-stroke" d="${d}"/></svg>`;
  }

  function thumbDownSvg() {
    const d =
      "M13 9.5h-2.4v2.3c0 1.1-.9 2-2.1 2s-2.1-.9-2.1-2V9.5H3c-.6 0-1-.4-1-1v-.6C2 6.2 2.9 4.7 4.2 3.8L4.8 1H14v8.5h-1z";
    return `<svg class="vortex07-game-rating-svg vortex07-game-rating-svg-down" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false"><path class="vortex07-game-rating-fill" d="${d}"/><path class="vortex07-game-rating-stroke" d="${d}"/></svg>`;
  }

  async function loadStore() {
    const data = await Ext.storageGet("local", {
      [VOTES_KEY]: {},
      [COUNTS_KEY]: {},
    });
    return {
      votes:
        data[VOTES_KEY] && typeof data[VOTES_KEY] === "object"
          ? data[VOTES_KEY]
          : {},
      counts:
        data[COUNTS_KEY] && typeof data[COUNTS_KEY] === "object"
          ? data[COUNTS_KEY]
          : {},
    };
  }

  async function saveStore(votes, counts) {
    await Ext.storageSet("local", {
      [VOTES_KEY]: votes,
      [COUNTS_KEY]: counts,
    });
  }

  function normalizeStatus(data) {
    return {
      likes: Math.max(0, Number(data?.likes) || 0),
      dislikes: Math.max(0, Number(data?.dislikes) || 0),
      myVote:
        data?.myVote === "up" || data?.myVote === "down" ? data.myVote : null,
    };
  }

  function readLocalStatus(store, gameId) {
    const key = String(gameId);
    const counts = store.counts[key] || {};
    return normalizeStatus({
      likes: counts.likes,
      dislikes: counts.dislikes,
      myVote: store.votes[key] || null,
    });
  }

  async function cacheStatus(gameId, status) {
    const store = await loadStore();
    const key = String(gameId);
    if (status.myVote) store.votes[key] = status.myVote;
    else delete store.votes[key];
    store.counts[key] = {
      likes: status.likes,
      dislikes: status.dislikes,
    };
    await saveStore(store.votes, store.counts);
  }

  async function apiGet(gameId, actorId) {
    const qs =
      actorId !== null ? `?actorId=${encodeURIComponent(actorId)}` : "";
    const data = await Api.api(`/v1/ratings/${gameId}${qs}`, {
      method: "GET",
    });
    return normalizeStatus(data);
  }

  async function apiSet(gameId, actorId, vote) {
    // Prefer apiAuth so background attaches cookie + write proof.
    if (Api?.apiAuth) {
      return normalizeStatus(
        await Api.apiAuth(`/v1/ratings/${gameId}`, {
          method: "POST",
          body: { actorId, vote },
        }),
      );
    }
    const data = await Api.api(`/v1/ratings/${gameId}`, {
      method: "POST",
      body: { actorId, vote },
    });
    return normalizeStatus(data);
  }

  async function setVoteLocal(gameId, vote) {
    const store = await loadStore();
    const key = String(gameId);
    const prev = store.votes[key] || null;
    let likes = Math.max(0, Number(store.counts[key]?.likes) || 0);
    let dislikes = Math.max(0, Number(store.counts[key]?.dislikes) || 0);

    if (prev === "up") likes = Math.max(0, likes - 1);
    if (prev === "down") dislikes = Math.max(0, dislikes - 1);

    let next = vote;
    if (vote && vote === prev) next = null;

    if (next === "up") likes += 1;
    if (next === "down") dislikes += 1;

    if (next) store.votes[key] = next;
    else delete store.votes[key];
    store.counts[key] = { likes, dislikes };
    await saveStore(store.votes, store.counts);

    return { likes, dislikes, myVote: next };
  }

  async function fetchStatus(gameId) {
    const actorId = getLoggedInUserIdFromNav();
    try {
      const status = await apiGet(gameId, actorId);
      await cacheStatus(gameId, status);
      return status;
    } catch {
      const store = await loadStore();
      return readLocalStatus(store, gameId);
    }
  }

  async function castVote(gameId, vote) {
    const actorId = getLoggedInUserIdFromNav();
    if (actorId === null) return { ok: false, reason: "not-logged-in" };

    try {
      const status = await apiSet(gameId, actorId, vote);
      await cacheStatus(gameId, status);
      try {
        window.Vortex07Economy?.reportQuestProgress?.("rate");
      } catch {
        /* ignore */
      }
      return { ok: true, ...status };
    } catch {
      const status = await setVoteLocal(gameId, vote);
      return { ok: true, ...status };
    }
  }

  function likeRatio(status) {
    const likes = Math.max(0, Number(status.likes) || 0);
    const dislikes = Math.max(0, Number(status.dislikes) || 0);
    const total = likes + dislikes;
    if (total <= 0) return null;
    return (likes / total) * 100;
  }

  function paintPanel(panel, status) {
    const likes = Math.max(0, Number(status.likes) || 0);
    const dislikes = Math.max(0, Number(status.dislikes) || 0);
    const myVote = status.myVote === "up" || status.myVote === "down"
      ? status.myVote
      : null;
    const busy = Boolean(status.busy);
    const ratio = likeRatio(status);

    const likeCount = panel.querySelector(".vortex07-game-rating-like-count");
    const dislikeCount = panel.querySelector(
      ".vortex07-game-rating-dislike-count",
    );
    const fill = panel.querySelector(".vortex07-game-rating-likes");
    const track = panel.querySelector(".vortex07-game-rating-track");
    const upBtn = panel.querySelector(".vortex07-game-rating-up");
    const downBtn = panel.querySelector(".vortex07-game-rating-down");

    if (likeCount) likeCount.textContent = String(likes);
    if (dislikeCount) dislikeCount.textContent = String(dislikes);

    if (track) {
      track.classList.toggle("is-empty", ratio === null);
    }
    if (fill) {
      fill.style.width = ratio === null ? "0%" : ratio.toFixed(2) + "%";
    }

    if (upBtn) {
      upBtn.classList.toggle("is-on", myVote === "up");
      upBtn.disabled = busy;
      upBtn.setAttribute("aria-pressed", String(myVote === "up"));
      upBtn.title =
        myVote === "up"
          ? "Undo your thumbs up"
          : "Thumbs up this place!";
    }
    if (downBtn) {
      downBtn.classList.toggle("is-on", myVote === "down");
      downBtn.disabled = busy;
      downBtn.setAttribute("aria-pressed", String(myVote === "down"));
      downBtn.title =
        myVote === "down"
          ? "Undo your thumbs down"
          : "Thumbs down this place";
    }

    panel.dataset.likes = String(likes);
    panel.dataset.dislikes = String(dislikes);
    panel.dataset.myVote = myVote || "";
  }

  async function refreshPanel(panel, gameId) {
    const status = await fetchStatus(gameId);
    paintPanel(panel, status);
  }

  async function handleVote(panel, gameId, vote) {
    const previous = {
      likes: Number(panel.dataset.likes) || 0,
      dislikes: Number(panel.dataset.dislikes) || 0,
      myVote: panel.dataset.myVote === "up" || panel.dataset.myVote === "down"
        ? panel.dataset.myVote
        : null,
    };

    paintPanel(panel, { ...previous, busy: true });
    const result = await castVote(gameId, vote);
    if (!result.ok) {
      paintPanel(panel, { ...previous, busy: false });
      if (result.reason === "not-logged-in") {
        panel.classList.add("is-login-hint");
        window.setTimeout(() => panel.classList.remove("is-login-hint"), 1600);
      }
      return;
    }
    paintPanel(panel, { ...result, busy: false });
  }

  function buildPanel(gameId) {
    const panel = document.createElement("div");
    panel.className = "vortex07-game-rating";
    panel.dataset.vortex07GameId = String(gameId);
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "Game likes and dislikes");

    panel.innerHTML = `
      <div class="vortex07-game-rating-side vortex07-game-rating-side-up">
        <button type="button" class="vortex07-game-rating-btn vortex07-game-rating-up" aria-label="Like">
          ${thumbUpSvg()}
        </button>
        <span class="vortex07-game-rating-like-count">0</span>
      </div>
      <div class="vortex07-game-rating-bar" aria-hidden="true">
        <div class="vortex07-game-rating-track is-empty">
          <div class="vortex07-game-rating-likes"></div>
          <div class="vortex07-game-rating-segments">
            <span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
      </div>
      <div class="vortex07-game-rating-side vortex07-game-rating-side-down">
        <button type="button" class="vortex07-game-rating-btn vortex07-game-rating-down" aria-label="Dislike">
          ${thumbDownSvg()}
        </button>
        <span class="vortex07-game-rating-dislike-count">0</span>
      </div>
    `;

    panel
      .querySelector(".vortex07-game-rating-up")
      ?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        void handleVote(panel, gameId, "up");
      });
    panel
      .querySelector(".vortex07-game-rating-down")
      ?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        void handleVote(panel, gameId, "down");
      });

    return panel;
  }

  function ensureActionsRow(header, playBtn) {
    let row = header.querySelector(":scope > .vortex07-game-actions");
    if (!row) {
      row = document.createElement("div");
      row.className = "vortex07-game-actions";
      header.appendChild(row);
    }

    if (playBtn && playBtn.parentElement !== row) {
      row.insertBefore(playBtn, row.firstChild);
    }
    return row;
  }

  function injectRatingPanel() {
    const gameId = getGameIdFromPage();
    if (gameId === null) return false;

    const page =
      document.querySelector("#Body .page:has(> .game-banner)") ||
      document.querySelector("#Body .page:has(.game-banner)");
    if (!page) return false;

    const header = page.querySelector(".game-detail-header");
    if (!header) return false;

    const playBtn =
      header.querySelector(".btn-play") ||
      page.querySelector(".game-detail-header .btn-play");

    // Migrate older inject under About / loose in header
    page.querySelectorAll(".vortex07-game-rating").forEach((el) => {
      if (!el.closest(".vortex07-game-actions")) {
        el.remove();
        lastGameId = null;
      }
    });

    const row = ensureActionsRow(header, playBtn);
    let panel = row.querySelector(".vortex07-game-rating");

    if (!panel) {
      panel = buildPanel(gameId);
      row.appendChild(panel);
    } else if (panel.dataset.vortex07GameId !== String(gameId)) {
      panel.dataset.vortex07GameId = String(gameId);
      lastGameId = null;
    }

    // Play left, rating right
    if (playBtn && row.firstElementChild !== playBtn) {
      row.insertBefore(playBtn, row.firstChild);
    }
    if (panel.parentElement === row && playBtn && panel.previousElementSibling !== playBtn) {
      playBtn.insertAdjacentElement("afterend", panel);
    }

    // Migrate old row markup â†’ side columns (counts under thumbs)
    if (!panel.querySelector(".vortex07-game-rating-side")) {
      const next = buildPanel(gameId);
      panel.replaceWith(next);
      panel = next;
      lastGameId = null;
    }

    const up = panel.querySelector(".vortex07-game-rating-up");
    const down = panel.querySelector(".vortex07-game-rating-down");
    if (up && !up.querySelector(".vortex07-game-rating-stroke")) {
      up.innerHTML = thumbUpSvg();
    }
    if (down && !down.querySelector(".vortex07-game-rating-stroke")) {
      down.innerHTML = thumbDownSvg();
    }

    if (lastGameId !== gameId) {
      lastGameId = gameId;
      void refreshPanel(panel, gameId);
    }

    return true;
  }

  function enhance() {
    if (!document.documentElement.classList.contains("vortex07-active")) {
      return;
    }
    injectRatingPanel();
  }

  function scheduleEnhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance();
    }, 80);
  }

  global.Vortex07Rating = {
    enhance,
    scheduleEnhance,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Vortex07 Servers tab â€” full instance cards (3Ã—3 faces, Join, profile links).
 * Username fetches are concurrency-limited (no UI compression under load).
 */
(function initVortex07Servers(global) {
  const MAX_FACES = 9;
  const NAME_CONCURRENCY = 3;
  const REFRESH_MIN_MS = 4000;

  /** @type {Map<string, string>} */
  const nameCache = new Map();
  /** @type {Map<string, Promise<string>>} */
  const nameInflight = new Map();

  let refreshTimer = null;
  let lastRefreshAt = 0;
  let refreshInFlight = false;

  function safeString(value) {
    return String(value ?? "");
  }

  function escapeHtml(value) {
    return safeString(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function gameIdFromPath() {
    const m = safeString(window.location.pathname).match(/\/games\/(\d+)/i);
    return m ? m[1] : null;
  }

  async function mapPool(items, concurrency, worker) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return [];
    const out = new Array(list.length);
    let cursor = 0;
    const n = Math.max(1, Math.min(concurrency, list.length));

    async function run() {
      while (cursor < list.length) {
        const idx = cursor;
        cursor += 1;
        out[idx] = await worker(list[idx], idx);
      }
    }

    await Promise.all(Array.from({ length: n }, () => run()));
    return out;
  }

  async function fetchAvatars(ids) {
    if (!ids.length) return {};
    try {
      const res = await fetch(
        `/api/users/avatar-pictures?ids=${ids.map(String).join(",")}`,
        { credentials: "include", cache: "no-store" },
      );
      if (res.status === 429) return {};
      if (!res.ok) return {};
      return await res.json();
    } catch (_err) {
      return {};
    }
  }

  async function fetchUsername(rawId) {
    const id = String(rawId);
    if (nameCache.has(id)) return nameCache.get(id);
    if (nameInflight.has(id)) return nameInflight.get(id);

    const pending = (async () => {
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
          credentials: "include",
          cache: "force-cache",
        });
        if (res.status === 429) {
          // Soft backoff â€” keep cache empty so a later pass can retry
          await new Promise((r) => setTimeout(r, 800));
          const fallback = `Player ${id}`;
          return fallback;
        }
        if (res.ok) {
          const data = await res.json();
          const name =
            safeString(data?.username || data?.display_name || "").trim() ||
            `Player ${id}`;
          nameCache.set(id, name);
          return name;
        }
      } catch (_err) {
        /* fall through */
      }
      const fallback = `Player ${id}`;
      nameCache.set(id, fallback);
      return fallback;
    })();

    nameInflight.set(id, pending);
    try {
      return await pending;
    } finally {
      nameInflight.delete(id);
    }
  }

  async function fetchUsernames(ids) {
    const unique = [...new Set(ids.map(String))];
    const out = {};
    await mapPool(unique, NAME_CONCURRENCY, async (id) => {
      out[id] = await fetchUsername(id);
    });
    return out;
  }

  function cellHtml(uid, src, name) {
    const id = String(uid);
    const label = escapeHtml(name || `Player ${id}`);
    const href = `/users/${encodeURIComponent(id)}/profile`;
    const img = src
      ? `<img src="${escapeHtml(src)}" alt="${label}" width="48" height="48" decoding="async" />`
      : "";
    return `<a class="server-avatar-cell" href="${href}" title="${label}" aria-label="${label}">${img}</a>`;
  }

  function moreCellHtml(extra) {
    const n = Math.max(0, Number(extra) || 0);
    return `<div class="server-avatar-cell server-avatar-more" title="${n} more player${
      n === 1 ? "" : "s"
    }">+${n}</div>`;
  }

  /** Upgrade native cards in-place when API refresh fails (keep Join + links). */
  function polishNativeCards(gameId) {
    const list = document.getElementById("server-list");
    if (!list || !gameId) return;

    list.querySelectorAll(".server-card").forEach((card, index) => {
      if (!card.querySelector(".btn-join, a.btn-join")) {
        let instanceId =
          card.getAttribute("data-instance") ||
          card.dataset?.instance ||
          String(index);
        const join = document.createElement("a");
        join.className = "btn-join";
        join.href = `/games/${encodeURIComponent(gameId)}/play?instance=${encodeURIComponent(instanceId)}`;
        join.textContent = "Join";
        card.appendChild(join);
      }

      card.querySelectorAll(".server-avatar-cell").forEach((cell) => {
        if (cell.tagName === "A" || cell.classList.contains("server-avatar-more")) {
          return;
        }
        const img = cell.querySelector("img");
        const href =
          cell.getAttribute("data-user-id") ||
          img?.getAttribute("data-user-id") ||
          "";
        const idMatch = safeString(
          href || img?.getAttribute("alt") || "",
        ).match(/(\d{2,})/);
        if (!idMatch) return;
        const uid = idMatch[1];
        const name =
          safeString(img?.getAttribute("alt") || cell.getAttribute("title") || "")
            .trim() || `Player ${uid}`;
        const link = document.createElement("a");
        link.className = cell.className || "server-avatar-cell";
        link.href = `/users/${encodeURIComponent(uid)}/profile`;
        link.title = name;
        link.setAttribute("aria-label", name);
        while (cell.firstChild) link.appendChild(cell.firstChild);
        cell.replaceWith(link);
      });
    });
  }

  async function renderServerList(gameId, instances) {
    const list = document.getElementById("server-list");
    if (!list) return;

    const sorted = [...(instances || [])].sort(
      (a, b) => (Number(b.players) || 0) - (Number(a.players) || 0),
    );

    if (!sorted.length) {
      list.innerHTML = `<p class="empty-msg">No servers online.</p>`;
      return;
    }

    const allIds = [
      ...new Set(
        sorted.flatMap((inst) =>
          (Array.isArray(inst.user_ids) ? inst.user_ids : []).slice(0, MAX_FACES),
        ),
      ),
    ];
    const [pfps, names] = await Promise.all([
      fetchAvatars(allIds),
      fetchUsernames(allIds),
    ]);

    const cards = sorted
      .map((inst) => {
        const ids = Array.isArray(inst.user_ids)
          ? inst.user_ids.map(String)
          : [];
        const playerCount = Math.max(Number(inst.players) || 0, ids.length);
        const needsMore = playerCount > MAX_FACES || ids.length > MAX_FACES;
        const showIds = needsMore
          ? ids.slice(0, MAX_FACES - 1)
          : ids.slice(0, MAX_FACES);
        const extra = Math.max(0, playerCount - showIds.length);

        const cells = showIds.map((uid) =>
          cellHtml(uid, pfps[String(uid)], names[String(uid)]),
        );
        if (extra > 0) {
          cells.push(moreCellHtml(extra));
        }

        const instanceId =
          inst.instance_id != null
            ? inst.instance_id
            : inst.id != null
              ? inst.id
              : 0;

        return `
        <div class="server-card" data-instance="${escapeHtml(instanceId)}">
          <div class="server-avatar-grid">${cells.join("")}</div>
          <div class="server-card-count">${escapeHtml(playerCount)}/50 players</div>
          <a class="btn-join" href="/games/${escapeHtml(gameId)}/play?instance=${escapeHtml(instanceId)}">Join</a>
        </div>`;
      })
      .join("");

    list.innerHTML = cards;
  }

  async function refreshFromApi(force) {
    const gameId = gameIdFromPath();
    const list = document.getElementById("server-list");
    if (!gameId || !list) return;

    const now = Date.now();
    if (!force && refreshInFlight) return;
    if (!force && now - lastRefreshAt < REFRESH_MIN_MS) {
      polishNativeCards(gameId);
      return;
    }

    refreshInFlight = true;
    lastRefreshAt = now;
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 429) {
        polishNativeCards(gameId);
        return;
      }
      if (!res.ok) {
        polishNativeCards(gameId);
        return;
      }
      const data = await res.json();
      const instances = Array.isArray(data?.instances) ? data.instances : [];
      await renderServerList(gameId, instances);
    } catch (_err) {
      polishNativeCards(gameId);
    } finally {
      refreshInFlight = false;
    }
  }

  function install() {
    try {
      global.renderServerList = renderServerList;
    } catch (_err) {
      /* ignore */
    }
  }

  function enhance() {
    install();
    const list = document.getElementById("server-list");
    if (!list) return;
    const gameId = gameIdFromPath();
    polishNativeCards(gameId);
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      void refreshFromApi(false);
    }, 50);
  }

  install();

  global.Vortex07Servers = {
    enhance,
    renderServerList,
    refreshFromApi,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Place Comments tab â€” people can say whatever about the game.
 * API: GET/POST https://vortex07-api.vercel.app/v1/comments/:gameId
 */
(function initVortex07Comments(global) {
  const Api = global.Vortex07Api;
  const Roles = () => global.Vortex07Roles;
  const BODY_MAX = 1000;

  let enhanceTimer = null;
  let lastGameId = null;
  let loading = false;
  /** @type {{ authorId: number|null, authorName: string } | null} */
  let cachedAuthor = null;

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

  function extractIdFromHref(href) {
    const match = safeString(href).match(
      /\/(?:games|places|game|place)\/(\d+)(?:\/|$|\?)/i,
    );
    return match ? safeNumber(match[1]) : null;
  }

  function getGameIdFromPage() {
    const path = safeString(window.location.pathname);
    const fromPath = extractIdFromHref(path);
    if (fromPath !== null) return fromPath;

    const page =
      document.querySelector("#Body .page:has(> .game-banner)") ||
      document.querySelector("#Body .page:has(.game-banner)");
    if (!page) return null;

    const attr =
      page.getAttribute("data-game-id") ||
      page.getAttribute("data-place-id") ||
      page.dataset?.gameId ||
      page.dataset?.placeId;
    const fromAttr = safeNumber(attr);
    if (fromAttr !== null) return fromAttr;

    const play = page.querySelector(
      '.btn-play[href*="/games/"], .btn-play[href*="/places/"], a.btn-play',
    );
    return extractIdFromHref(play?.getAttribute("href") || "");
  }

  function extractUserIdFromHref(href) {
    const match = safeString(href).match(/\/users\/(\d+)(?:\/|$)/i);
    return match ? safeNumber(match[1]) : null;
  }

  function isPlaceholderName(name) {
    const n = safeString(name).trim().toLowerCase();
    return (
      !n ||
      n === "profile" ||
      n === "my vortex" ||
      n === "my profile" ||
      n === "guest" ||
      n === "you" ||
      n === "user" ||
      /^player\s+\d+$/i.test(n) ||
      /^(array|object|undefined|null|nan|true|false|function|string|number)$/i.test(
        n,
      )
    );
  }

  function cleanAuthorName(name, userId) {
    let raw = name;
    if (Array.isArray(raw)) raw = raw[0];
    if (raw != null && typeof raw === "object") {
      raw = raw.username || raw.name || raw.displayName || "";
    }
    const trimmed = safeString(raw).replace(/\s+/g, " ").trim().slice(0, 40);
    if (!isPlaceholderName(trimmed)) return trimmed;
    return userId != null ? `Player ${userId}` : "Guest";
  }

  function displayAuthorName(name, userId) {
    return cleanAuthorName(name, userId);
  }

  function canModerate(_userId) {
    return Boolean(Roles()?.canDeleteUgc?.());
  }

  function userFromMePayload(me) {
    if (!me || typeof me !== "object") return null;
    const id = safeNumber(me?.id ?? me?.user_id ?? me?.userId);
    if (id === null) return null;
    const name =
      me?.username ||
      me?.display_name ||
      me?.displayName ||
      me?.name ||
      me?.user?.username ||
      "";
    return { authorId: id, authorName: cleanAuthorName(name, id) };
  }

  function readSessionMe() {
    try {
      const raw = sessionStorage.getItem("vrtx_me");
      if (!raw) return null;
      return userFromMePayload(JSON.parse(raw));
    } catch (_err) {
      return null;
    }
  }

  function readNavMe() {
    const selectors = [
      ".navbar #my-profile-btn",
      "a#my-profile-btn",
      ".navbar .navbar-avatar[href*='/users/']",
      "[data-vortex07-nav='profile'][href*='/users/']",
      "a.vortex07-nav-tab[data-vortex07-nav='profile'][href*='/users/']",
    ];
    for (const selector of selectors) {
      const link = document.querySelector(selector);
      if (!link) continue;
      const id = extractUserIdFromHref(link.getAttribute("href") || "");
      if (id === null) continue;
      const img = link.querySelector?.("img");
      const rawName =
        safeString(link.getAttribute("title")).trim() ||
        safeString(link.getAttribute("aria-label")).trim() ||
        safeString(img?.getAttribute("alt")).trim() ||
        safeString(link.dataset?.username).trim() ||
        "";
      const name = /^my\s*vortex$/i.test(rawName) ? "" : rawName;
      return {
        authorId: id,
        authorName: cleanAuthorName(name, id),
      };
    }
    return null;
  }

  async function fetchMeFromApi() {
    try {
      const me = await Api?.getMe?.();
      if (!me) return null;
      return userFromMePayload(me);
    } catch (_err) {
      return null;
    }
  }

  async function ensureAuthor() {
    const nav = readNavMe();
    if (
      cachedAuthor?.authorId != null &&
      nav?.authorId != null &&
      cachedAuthor.authorId !== nav.authorId
    ) {
      cachedAuthor = null;
      Roles()?.clear?.();
    }

    if (
      cachedAuthor?.authorId != null &&
      !isPlaceholderName(cachedAuthor.authorName) &&
      (!nav || cachedAuthor.authorId === nav.authorId)
    ) {
      try {
        await Roles()?.refresh?.();
      } catch {
        /* ignore */
      }
      return cachedAuthor;
    }

    const fromApi = await fetchMeFromApi();
    if (fromApi) {
      cachedAuthor = fromApi;
      try {
        await Roles()?.refresh?.({ force: true });
      } catch {
        /* ignore */
      }
      return cachedAuthor;
    }

    const fromSession = readSessionMe();
    if (nav) {
      if (
        fromSession &&
        fromSession.authorId === nav.authorId &&
        !isPlaceholderName(fromSession.authorName)
      ) {
        cachedAuthor = fromSession;
      } else {
        cachedAuthor = nav;
      }
      try {
        await Roles()?.refresh?.({ force: true });
      } catch {
        /* ignore */
      }
      return cachedAuthor;
    }

    cachedAuthor = fromSession || { authorId: null, authorName: "Guest" };
    try {
      await Roles()?.refresh?.({ force: true });
    } catch {
      /* ignore */
    }
    return cachedAuthor;
  }

  function api(path, options = {}) {
    if (!Api?.api) throw new Error("Vortex07Api missing");
    const method = String(options.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD" && Api.apiAuth) {
      return Api.apiAuth(path, options);
    }
    return Api.api(path, options);
  }

  function formatRelative(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const diff = Date.now() - d.getTime();
    const sec = Math.round(diff / 1000);
    if (sec < 45) return "just now";
    const min = Math.round(sec / 60);
    if (min < 60) return min + "m ago";
    const hr = Math.round(min / 60);
    if (hr < 48) return hr + "h ago";
    const day = Math.round(hr / 24);
    if (day < 14) return day + "d ago";
    return d.toLocaleDateString();
  }

  function formatWhen(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString();
  }

  function findPanel() {
    return document.querySelector(
      ".vortex07-game-panels .vortex07-game-comments[data-tab-panel='comments']",
    );
  }

  function setStatus(root, message, isError) {
    const el = root.querySelector(".vortex07-comments-status");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError && message));
    if (isError && message) {
      global.Vortex07XpNotifications?.showBalloon({
        title: "Vortex07 Comments",
        message: message,
        type: "warning"
      });
    }
  }

  function commentRowHtml(comment, me) {
    const id = safeNumber(comment.authorId);
    const name = displayAuthorName(comment.authorName, id);
    const href = id != null ? `/users/${id}/profile` : "#";
    const whenFull = formatWhen(comment.createdAt);
    const whenRel = formatRelative(comment.createdAt);
    const canDelete =
      (me?.authorId != null && me.authorId === id) || canModerate();
    const delBtn = canDelete
      ? `<button type="button" class="vortex07-comments-delete" data-comment-id="${escapeHtml(comment.id)}">Delete</button>`
      : "";
    return `
      <article class="vortex07-comments-item" data-comment-id="${escapeHtml(comment.id || "")}">
        <div class="vortex07-comments-meta">
          <a class="vortex07-comments-author" href="${escapeHtml(href)}">${escapeHtml(name)}</a>
          <span class="vortex07-comments-when" title="${escapeHtml(whenFull)}">${escapeHtml(whenRel || whenFull)}</span>
          ${delBtn}
        </div>
        <div class="vortex07-comments-body">${escapeHtml(safeString(comment.body))}</div>
      </article>
    `;
  }

  function composerHtml(me) {
    if (!me || me.authorId === null) {
      return `
        <div class="vortex07-comments-compose is-locked">
          <p class="vortex07-comments-login">
            <a href="/login">Log in</a> to leave a comment about this place.
          </p>
        </div>
      `;
    }
    return `
      <div class="vortex07-comments-compose">
        <label class="vortex07-comments-label" for="vortex07-comments-input">
          Comment as ${escapeHtml(displayAuthorName(me.authorName, me.authorId))}
        </label>
        <textarea id="vortex07-comments-input" class="vortex07-comments-input" maxlength="${BODY_MAX}" rows="3" placeholder="Say whatever about this gameâ€¦"></textarea>
        <div class="vortex07-comments-actions">
          <button type="button" class="rbx-2007-btn vortex07-comments-post">Post Comment</button>
        </div>
      </div>
    `;
  }

  function renderShell(root, { me, comments, status, isError }) {
    const list =
      comments && comments.length
        ? comments.map((c) => commentRowHtml(c, me)).join("")
        : `<p class="vortex07-comments-empty">No comments yet. Be the first!</p>`;

    root.innerHTML = `
      <div class="vortex07-comments">
        <div class="vortex07-comments-status${isError ? " is-error" : ""}">${escapeHtml(status || "")}</div>
        ${composerHtml(me)}
        <div class="vortex07-comments-list">${list}</div>
      </div>
    `;
  }

  function bindUi(root, gameId) {
    const postBtn = root.querySelector(".vortex07-comments-post");
    const input = root.querySelector(".vortex07-comments-input");

    postBtn?.addEventListener("click", async () => {
      const body = safeString(input?.value).trim();
      if (!body) {
        setStatus(root, "Write something first.", true);
        return;
      }
      postBtn.disabled = true;
      setStatus(root, "Postingâ€¦");
      try {
        const me = await ensureAuthor();
        if (me.authorId === null) {
          setStatus(root, "Log in to comment.", true);
          return;
        }
        await api(`/v1/comments/${encodeURIComponent(gameId)}`, {
          method: "POST",
          body: JSON.stringify({
            authorId: me.authorId,
            authorName: me.authorName,
            body,
          }),
        });
        if (input) input.value = "";
        try {
          window.Vortex07Economy?.reportQuestProgress?.("comment");
        } catch {
          /* ignore */
        }
        await loadAndRender(root, gameId, "Posted!");
      } catch (err) {
        setStatus(root, "Could not post: " + (err?.message || "error"), true);
      } finally {
        postBtn.disabled = false;
      }
    });

    root.querySelectorAll(".vortex07-comments-delete").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const commentId = btn.getAttribute("data-comment-id");
        if (!commentId) return;
        if (!window.confirm("Delete this comment?")) return;
        btn.disabled = true;
        try {
          const me = await ensureAuthor();
          if (me.authorId === null) {
            setStatus(root, "Log in to delete.", true);
            return;
          }
          await api(
            `/v1/comments/${encodeURIComponent(gameId)}/${encodeURIComponent(commentId)}?actorId=${encodeURIComponent(me.authorId)}`,
            {
              method: "DELETE",
              body: JSON.stringify({ actorId: me.authorId }),
            },
          );
          await loadAndRender(root, gameId, "Deleted.");
        } catch (err) {
          setStatus(
            root,
            "Could not delete: " + (err?.message || "error"),
            true,
          );
          btn.disabled = false;
        }
      });
    });
  }

  async function loadAndRender(root, gameId, statusMsg) {
    const me = await ensureAuthor();
    try {
      const data = await api(
        `/v1/comments/${encodeURIComponent(gameId)}?limit=50`,
      );
      renderShell(root, {
        me,
        comments: data.comments || [],
        status: statusMsg || "",
        isError: false,
      });
      bindUi(root, gameId);
      if (statusMsg) setStatus(root, statusMsg, false);
    } catch (err) {
      renderShell(root, {
        me,
        comments: [],
        status: "Could not load comments: " + (err?.message || "error"),
        isError: true,
      });
      bindUi(root, gameId);
    }
  }

  async function enhanceOnce() {
    const panel = findPanel();
    if (!panel) return;

    const gameId = getGameIdFromPage();
    if (gameId === null) return;

    if (loading) return;
    if (
      panel.dataset.vortex07CommentsGameId === String(gameId) &&
      panel.querySelector(".vortex07-comments-list")
    ) {
      return;
    }

    loading = true;
    panel.dataset.vortex07CommentsGameId = String(gameId);
    lastGameId = gameId;
    panel.innerHTML = `<div class="vortex07-comments"><div class="vortex07-comments-status">Loading commentsâ€¦</div></div>`;

    try {
      await loadAndRender(panel, gameId);
    } finally {
      loading = false;
    }
  }

  function enhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      void enhanceOnce();
    }, 40);
  }

  // Refresh when the Comments tab is selected
  document.addEventListener(
    "click",
    (e) => {
      const tab = e.target?.closest?.('.vortex07-game-tab[data-tab="comments"]');
      if (!tab) return;
      const panel = findPanel();
      if (!panel) return;
      const gameId = getGameIdFromPage();
      if (
        gameId !== null &&
        panel.dataset.vortex07CommentsGameId === String(gameId) &&
        panel.querySelector(".vortex07-comments-list")
      ) {
        return;
      }
      enhance();
    },
    true,
  );

  global.Vortex07Comments = {
    enhance,
    get lastGameId() {
      return lastGameId;
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : window);

