/**
 * Friends carousel — 9 unique friends per page.
 * Arrows live in .carousel-nav / #friends-carousel (section header), not around the row.
 *
 * Page changes are instant (no smooth scroll). Avatars are hydrated for the visible
 * page (+1 lookahead) because our click handlers replace the site's loadCarouselAvatars.
 */
(function initVortex07Carousel(global) {
  const PAGE_SIZE = 9;
  const FRIENDS_ROW_SEL = ".friends-row, .friends-grid, #friends-row";
  const AVATAR_CACHE_KEY = "vrtx_avatar_cache";
  const AVATAR_CACHE_MAX = 400;
  const boundRows = new WeakSet();
  const rowCardCounts = new WeakMap();
  const avatarCache = new Map();
  let enhanceTimer = null;
  let pageObserver = null;
  let avatarFetchToken = 0;
  let cacheHydrated = false;

  function getArrowHost(row) {
    if (!row) return null;
    const byId = document.getElementById("friends-carousel");
    if (byId?.classList?.contains("carousel-nav") || byId?.querySelector?.(".carousel-arrow")) {
      return byId;
    }
    const section = row.closest(".home-intro-body, .home-intro, .page, .friends-section");
    const inSection = section?.querySelector?.(".carousel-nav, #friends-carousel");
    if (inSection) return inSection;
    return (
      row.closest(".carousel-wrap, .vortex07-friends-carousel-wrap") ||
      document.querySelector(".carousel-nav")
    );
  }

  function getUserIdFromCard(card) {
    if (!card) return null;
    const imgUid = card.querySelector?.("img[data-uid]")?.getAttribute("data-uid");
    if (imgUid && /^\d+$/.test(imgUid)) return imgUid;
    const href =
      card.getAttribute?.("href") ||
      card.querySelector?.("a[href*='/users/']")?.getAttribute("href") ||
      "";
    const m = String(href).match(/\/users\/(\d+)/i);
    if (m) return m[1];
    const dataId =
      card.dataset?.userId ||
      card.dataset?.userid ||
      card.getAttribute?.("data-user-id") ||
      card.getAttribute?.("data-id");
    if (dataId && /^\d+$/.test(String(dataId))) return String(dataId);
    return null;
  }

  function getUniqueFriendCards(row) {
    const raw = [
      ...row.querySelectorAll(
        ":scope > .friend-card, :scope > .v07-friends-page > .friend-card, :scope > a[href*='/users/']",
      ),
    ].filter((el) => {
      if (el.matches(".friend-card")) return true;
      if (el.matches("a[href*='/users/']") && !el.closest(".friend-card")) return true;
      return false;
    });

    const seen = new Set();
    const unique = [];
    raw.forEach((card) => {
      const id = getUserIdFromCard(card);
      if (id) {
        if (seen.has(id)) {
          card.remove();
          return;
        }
        seen.add(id);
      }
      unique.push(card);
    });
    return unique;
  }

  function readPersistedAvatarCache() {
    if (cacheHydrated) return;
    cacheHydrated = true;
    try {
      const raw = localStorage.getItem(AVATAR_CACHE_KEY);
      if (!raw) return;
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries)) return;
      entries.forEach((pair) => {
        if (!Array.isArray(pair) || pair.length < 2) return;
        const uid = String(pair[0] || "");
        const src = String(pair[1] || "");
        if (/^\d+$/.test(uid) && src.startsWith("data:image/")) {
          avatarCache.set(uid, src);
        }
      });
    } catch {
      /* ignore corrupt cache */
    }
  }

  function persistAvatarCache() {
    while (avatarCache.size > AVATAR_CACHE_MAX) {
      avatarCache.delete(avatarCache.keys().next().value);
    }
    try {
      localStorage.setItem(AVATAR_CACHE_KEY, JSON.stringify([...avatarCache]));
    } catch {
      try {
        avatarCache.clear();
        localStorage.removeItem(AVATAR_CACHE_KEY);
      } catch {
        /* ignore */
      }
    }
  }

  function applyAvatarSrc(img, src) {
    if (!img || !src) return;
    if (img.getAttribute("src") === src) return;
    img.decoding = "async";
    img.loading = "eager";
    img.src = src;
  }

  function collectAvatarTargets(row, lookaheadPages) {
    readPersistedAvatarCache();
    const rRect = row.getBoundingClientRect();
    const lookahead = Math.max(0, (rRect.width || row.clientWidth || 0) * lookaheadPages);
    const toFetch = [];
    const seen = new Set();

    row.querySelectorAll("img[data-uid]").forEach((img) => {
      if (img.getAttribute("src")) return;
      const uid = String(img.dataset.uid || "");
      if (!/^\d+$/.test(uid)) return;

      if (avatarCache.has(uid)) {
        applyAvatarSrc(img, avatarCache.get(uid));
        return;
      }

      const ir = img.getBoundingClientRect();
      const inWindow =
        ir.right > rRect.left - lookahead && ir.left < rRect.right + lookahead;
      if (!inWindow) return;
      if (seen.has(uid)) return;
      seen.add(uid);
      toFetch.push({ uid, img });
    });

    return toFetch;
  }

  async function hydrateCarouselAvatars(row, lookaheadPages = 1) {
    if (!row) return;
    const targets = collectAvatarTargets(row, lookaheadPages);
    if (targets.length === 0) return;

    const token = ++avatarFetchToken;
    const ids = targets.map((t) => t.uid).join(",");
    let map = null;
    try {
      const res = await fetch(`/api/users/avatar-pictures?ids=${ids}`, {
        credentials: "same-origin",
      });
      if (!res.ok) return;
      map = await res.json();
    } catch {
      return;
    }
    if (token !== avatarFetchToken || !map || typeof map !== "object") return;

    let wrote = false;
    Object.entries(map).forEach(([uid, dataUri]) => {
      const src = String(dataUri || "");
      if (!src.startsWith("data:image/")) return;
      avatarCache.set(String(uid), src);
      wrote = true;
      row.querySelectorAll(`img[data-uid="${uid}"]`).forEach((el) => {
        if (!el.getAttribute("src")) applyAvatarSrc(el, src);
      });
    });
    if (wrote) persistAvatarCache();
  }

  function unwrapFriendsRow(row) {
    if (!row?.dataset?.v07Paginated) return;
    const pages = row.querySelectorAll(":scope > .v07-friends-page");
    if (!pages.length) {
      delete row.dataset.v07Paginated;
      return;
    }
    row.dataset.v07Mutating = "1";
    try {
      pages.forEach((page) => {
        while (page.firstChild) row.appendChild(page.firstChild);
        page.remove();
      });
      delete row.dataset.v07Paginated;
      row.classList.remove("vortex07-friends-row-paged");
      row.scrollLeft = 0;
    } finally {
      delete row.dataset.v07Mutating;
    }
  }

  function paginateFriendsRow(row) {
    if (!row) return;
    if (row.querySelector(":scope > .skel-card")) return;

    const cards = getUniqueFriendCards(row);
    if (cards.length === 0) return;

    const alreadyPaged = Boolean(row.dataset.v07Paginated);
    const lastCount = rowCardCounts.get(row) || 0;
    const pageEls = row.querySelectorAll(":scope > .v07-friends-page");

    if (
      alreadyPaged &&
      cards.length === lastCount &&
      pageEls.length === Math.ceil(cards.length / PAGE_SIZE)
    ) {
      updateCarouselArrows(row);
      void hydrateCarouselAvatars(row, 1);
      return;
    }

    unwrapFriendsRow(row);

    const ordered = getUniqueFriendCards(row);
    if (ordered.length === 0) return;

    if (ordered.length <= PAGE_SIZE) {
      rowCardCounts.set(row, ordered.length);
      row.classList.remove("vortex07-friends-row-paged");
      updateCarouselArrows(row);
      void hydrateCarouselAvatars(row, 0);
      return;
    }

    row.dataset.v07Mutating = "1";
    try {
      const fragment = document.createDocumentFragment();
      for (let i = 0; i < ordered.length; i += PAGE_SIZE) {
        const page = document.createElement("div");
        page.className = "v07-friends-page";
        page.dataset.v07PageIndex = String(Math.floor(i / PAGE_SIZE));
        ordered.slice(i, i + PAGE_SIZE).forEach((card) => page.appendChild(card));
        fragment.appendChild(page);
      }
      while (row.firstChild) row.removeChild(row.firstChild);
      row.appendChild(fragment);

      row.dataset.v07Paginated = "1";
      row.classList.add("vortex07-friends-row-paged");
      row.style.overflowX = "hidden";
      row.scrollLeft = 0;
      rowCardCounts.set(row, ordered.length);
    } finally {
      delete row.dataset.v07Mutating;
    }

    updateCarouselArrows(row);
    void hydrateCarouselAvatars(row, 1);
  }

  function retrofitArrow(btn, glyph) {
    if (!btn) return;
    btn.querySelector("svg")?.remove();
    btn.querySelector("i")?.remove();
    btn.textContent = glyph;
    btn.type = "button";
  }

  function updateCarouselArrows(row) {
    const host = getArrowHost(row);
    if (!host) return;
    const prev = host.querySelector(".carousel-prev, .carousel-arrow.carousel-prev");
    const next = host.querySelector(".carousel-next, .carousel-arrow.carousel-next");
    retrofitArrow(prev, "«");
    retrofitArrow(next, "»");

    const pageCount = row.querySelectorAll(":scope > .v07-friends-page").length;
    const cardCount = getUniqueFriendCards(row).length;
    const single = pageCount <= 1 && cardCount <= PAGE_SIZE;
    host.classList.toggle("v07-friends-single", single);
    row.classList.toggle("v07-friends-single", single);

    if (single) {
      if (prev) prev.hidden = true;
      if (next) next.hidden = true;
      return;
    }

    const atStart = row.scrollLeft <= 2;
    const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
    if (prev) {
      prev.hidden = false;
      prev.disabled = atStart;
    }
    if (next) {
      next.hidden = false;
      next.disabled = atEnd;
    }
  }

  function scrollByPage(row, dir) {
    if (!row) return;
    const amount = row.clientWidth || row.offsetWidth;
    // Instant jump — smooth scrolling with many friend cards feels stuck / blank.
    row.scrollLeft += dir * amount;
    updateCarouselArrows(row);
    void hydrateCarouselAvatars(row, 1);
  }

  function bindFriendsRow(row) {
    if (!row || boundRows.has(row)) return;
    boundRows.add(row);

    const observer = new MutationObserver(() => {
      if (row.dataset.v07Mutating) return;
      scheduleRowUpdate(row);
    });
    observer.observe(row, { childList: true, subtree: false });

    let scrollQueued = false;
    row.addEventListener(
      "scroll",
      () => {
        if (scrollQueued) return;
        scrollQueued = true;
        requestAnimationFrame(() => {
          scrollQueued = false;
          updateCarouselArrows(row);
          void hydrateCarouselAvatars(row, 1);
        });
      },
      { passive: true },
    );

    const host = getArrowHost(row);
    if (host && !host.dataset.v07ArrowBound) {
      host.dataset.v07ArrowBound = "1";
      const prev = host.querySelector(".carousel-prev");
      const next = host.querySelector(".carousel-next");
      prev?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        scrollByPage(row, -1);
      });
      next?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        scrollByPage(row, 1);
      });
    }
  }

  function scheduleRowUpdate(row) {
    if (!row || row.dataset.v07UpdateQueued) return;
    row.dataset.v07UpdateQueued = "1";
    setTimeout(() => {
      delete row.dataset.v07UpdateQueued;
      paginateFriendsRow(row);
    }, 0);
  }

  function isHomeFriendsRow(row) {
    if (!row?.matches?.(".friends-row, .friends-grid")) return false;
    if (row.closest(".user-list, .user-grid, #tab-content, .tab-content")) return false;
    if (row.id === "friends-row") return true;
    if (row.closest(".home-intro, .home-intro-body")) return true;
    return Boolean(row.querySelector(".friend-card, a[href*='/users/']"));
  }

  function enhanceFriendsCarousels() {
    if (!document.documentElement.classList.contains("vortex07-active")) return;
    document.querySelectorAll(FRIENDS_ROW_SEL).forEach((row) => {
      if (!isHomeFriendsRow(row)) return;
      bindFriendsRow(row);
      paginateFriendsRow(row);
    });
  }

  function scheduleEnhance() {
    clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhanceFriendsCarousels();
    }, 60);
  }

  /** Chatty pages (DMs) fire constant mutations — only rescan on friends-row churn. */
  function touchesFriendsRow(mutations) {
    return mutations.some((m) => {
      const target = m.target;
      if (target?.nodeType === 1 && target.closest?.(FRIENDS_ROW_SEL)) return true;
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches?.(FRIENDS_ROW_SEL) || node.querySelector?.(FRIENDS_ROW_SEL)) {
          return true;
        }
      }
      return false;
    });
  }

  function start() {
    scheduleEnhance();
    if (pageObserver) return;
    pageObserver = new MutationObserver((mutations) => {
      if (touchesFriendsRow(mutations)) scheduleEnhance();
    });
    pageObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  global.Vortex07Carousel = {
    start,
    enhanceFriendsCarousels,
    PAGE_SIZE,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
