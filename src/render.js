/* Vortex07 categorical bundle: render.js — parts: theme.js, down.js, carousel.js */

(function initVortex07Theme(global) {
  const SKIN_ID = "vortex07-skin";
  const LOGO_PATH = "assets/logo.png";
  const TOPBAR_PATH = "assets/topbar.jpg";
  const PLAY_BTN_PATH = "assets/playbutton.png";
  const PAGE_BG_PATH = "assets/bg.jpg";

  const ASSET_VARS = {
    "--v07-play-btn": PLAY_BTN_PATH,
    "--v07-badge-staff": "assets/badges/staff.png",
    "--v07-badge-mod": "assets/badges/staff.png",
    "--v07-badge-boost": "assets/badges/boost.png",
    "--v07-badge-owner": "assets/badges/owner.png",
    "--v07-badge-creator": "assets/badges/ContentCreator.png",
    "--v07-badge-dev": "assets/badges/dev.png",
    "--v07-ph-avatar": "assets/placeholders/avatar.png",
    "--v07-ph-avatar96": "assets/placeholders/avatar96.png",
    "--v07-ph-game": "assets/placeholders/game-thumb.png",
    "--v07-ph-item": "assets/placeholders/item-thumb.png",
    "--v07-dl-windows": "assets/download/windows.svg",
    "--v07-dl-mac": "assets/download/mac.svg",
    "--v07-dl-linux": "assets/download/linux.png",
    "--v07-icon-players": "assets/ui/players.png",
    "--v07-icon-visits": "assets/ui/visits.png",
    "--v07-icon-info": "assets/ui/info.png",
    "--v07-icon-inbox": "assets/ui/icon-inbox.png",
    "--v07-icon-online": "assets/ui/icon-online.png",
    "--v07-icon-studio": "assets/ui/players.png",
    "--v07-icon-vp": "assets/ui/icon-vp.png",
    "--v07-btn-download": "assets/ui/download.png",
    "--v07-cat-hats": "assets/catalog/hats.png",
    "--v07-cat-faces": "assets/catalog/faces.png",
    "--v07-cat-shirts": "assets/catalog/shirts.png",
    "--v07-cat-pants": "assets/catalog/pants.png",
    "--v07-cat-gear": "assets/catalog/gear.png",
    "--v07-cat-all": "assets/catalog/all.png",
  };

  function getURL(path) {
    return global.Vortex07Ext?.getURL?.(path) || "";
  }

  function applyTopbarAsset(enabled) {
    const root = document.documentElement;
    if (!root) return;

    if (enabled) {
      const url = getURL(TOPBAR_PATH);
      if (url) {
        root.style.setProperty("--v07-topbar-bg", 'url("' + url + '")');
      }
    } else {
      root.style.removeProperty("--v07-topbar-bg");
    }
  }

  function applyPlayButtonAsset(enabled) {
    applyAssetVars(enabled);
  }

  function applyPageBgAsset(enabled) {
    const root = document.documentElement;
    if (!root) return;

    if (enabled) {
      const url = getURL(PAGE_BG_PATH);
      if (url) {
        root.style.setProperty("--v07-page-bg-img", 'url("' + url + '")');
      }
    } else {
      root.style.removeProperty("--v07-page-bg-img");
    }
  }

  function applyAssetVars(enabled) {
    const root = document.documentElement;
    if (!root) return;

    Object.keys(ASSET_VARS).forEach((cssVar) => {
      if (!enabled) {
        root.style.removeProperty(cssVar);
        return;
      }
      const url = getURL(ASSET_VARS[cssVar]);
      if (url) {
        const busted =
          /badge-(staff|mod|boost|owner|creator|dev)/.test(cssVar)
            ? url + (url.includes("?") ? "&" : "?") + "v=badgeAero1"
            : url;
        root.style.setProperty(cssVar, 'url("' + busted + '")');
      }
    });
  }

  function syncThemeStylesheet(enabled) {
    let link = document.getElementById(SKIN_ID);

    if (!enabled) {
      if (link) link.remove();
      return;
    }

    const href = getURL("skin.css");
    if (!href) return;

    if (!link) {
      link = document.createElement("link");
      link.id = SKIN_ID;
      link.rel = "stylesheet";
      (document.head || document.documentElement).appendChild(link);
    }

    if (link.getAttribute("href") !== href) {
      link.setAttribute("href", href);
    }

    // Keep skin after site styles so profile/status overrides win on SPA navigations
    (document.head || document.documentElement).appendChild(link);
  }

  function persistEnabledHint(enabled) {
    try {
      localStorage.setItem("vortex07-enabled", enabled ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  function applyThemePreferences(settings) {
    const root = document.documentElement;
    if (!root) return;

    const enabled = Boolean(settings?.enabled);
    persistEnabledHint(enabled);
    root.classList.toggle("vortex07-active", enabled);
    root.classList.toggle("vortex07-ext-off", !enabled);
    root.classList.remove("vortex07-dark");
    root.classList.remove("vortex07-brickfm");
    root.dataset.vortex07Theme = "light";

    if (!enabled) {
      root.classList.add("vortex07-ready");
      root.classList.remove("vortex07-loading", "vortex07-ph-stress");
    }

    applyTopbarAsset(enabled);
    applyPageBgAsset(enabled);
    applyAssetVars(enabled);
    syncThemeStylesheet(enabled);
    if (enabled) schedulePlaceholders();
  }

  function clearElement(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function applyBrandLogo(targetEl) {
    if (!targetEl) return;

    const logoUrl = getURL(LOGO_PATH);
    if (!logoUrl) return;

    let link = targetEl.matches?.("a")
      ? targetEl
      : targetEl.querySelector("a, .navbar-logo, .vortex07-logo-link");

    if (!link) {
      link = document.createElement("a");
      link.href = "/home";
      link.className = "navbar-logo vortex07-logo-link";
      clearElement(targetEl);
      targetEl.appendChild(link);
    } else {
      link.classList.add("vortex07-logo-link");
      if (!link.getAttribute("href")) link.href = "/home";
    }

    let img = link.querySelector("img.vortex07-logo-img, img.navbar-logo-img, img");
    if (!img) {
      img = document.createElement("img");
      link.appendChild(img);
    }

    img.className = "vortex07-logo-img navbar-logo-img";
    img.alt = "Vortex";
    img.src = logoUrl;
    img.decoding = "async";
  }

  function ensureShellLogo() {
    const logoSlot = document.querySelector("#Container #Logo");
    if (logoSlot) applyBrandLogo(logoSlot);
  }

  function revealBody() {
    const html = document.documentElement;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      html.classList.remove("vortex07-loading");
      html.classList.add("vortex07-ready");
      html.style.visibility = "";
      html.style.opacity = "";
      html.style.background = "";
      document.getElementById("vortex07-anti-fouc")?.remove();
    };

    // Prefer waiting a beat for skin.css so the first visible frame is already skinned
    const link = document.getElementById(SKIN_ID);
    const needSkin =
      html.classList.contains("vortex07-active") &&
      link &&
      !link.sheet;
    if (needSkin) {
      link.addEventListener("load", finish, { once: true });
      link.addEventListener("error", finish, { once: true });
      setTimeout(finish, 350);
      return;
    }
    finish();
  }

  /**
   * Placeholders only when Vortex media is stressed (CDN errors / down mode),
   * not on every normal image load.
   */
  const PH_IMG_SEL = [
    "#Body .friend-avatar",
    "#Body .profile-avatar",
    "#Body .user-card-avatar",
    "#Body .navbar-avatar img",
    "#Body .game-card-thumb",
    "#Body .game-card > img",
    "#Body .game-banner img",
    "#Body .market-card img",
    "#Body .face-card img",
    "#Body .item-image-wrap img",
    "#Body .vortex07-forum-avatar",
    "#Body img.friend-avatar",
    "#Body img.profile-avatar",
    "#Body img.user-card-avatar",
  ].join(", ");

  const PH_WRAP_SEL = "#Body .item-image-wrap";
  const READY = "vortex07-img-ready";
  const BROKEN = "vortex07-img-broken";
  const STRESS = "vortex07-ph-stress";
  const BOUND = "data-vortex07-ph";
  const FAIL_THRESHOLD = 5;
  const FAIL_WINDOW_MS = 12000;
  const CLEAR_AFTER_OK = 8;

  let phObserver = null;
  let phTimer = null;
  let failTimes = [];
  let okStreak = 0;

  function setPlaceholderStress(on) {
    document.documentElement.classList.toggle(STRESS, Boolean(on));
  }

  function noteImageFailure() {
    const now = Date.now();
    failTimes.push(now);
    failTimes = failTimes.filter((t) => now - t < FAIL_WINDOW_MS);
    okStreak = 0;
    if (failTimes.length >= FAIL_THRESHOLD) setPlaceholderStress(true);
  }

  function noteImageSuccess() {
    if (!document.documentElement.classList.contains(STRESS)) return;
    okStreak += 1;
    if (okStreak >= CLEAR_AFTER_OK) {
      failTimes = [];
      okStreak = 0;
      // Keep stress while the full down shell is up
      if (!document.documentElement.classList.contains("vortex07-down")) {
        setPlaceholderStress(false);
      }
    }
  }

  function imgHasBitmap(img) {
    return Boolean(
      img &&
        img.tagName === "IMG" &&
        img.complete &&
        img.naturalWidth > 0 &&
        img.naturalHeight > 0,
    );
  }

  function markReady(el, ready) {
    if (!el?.classList) return;
    el.classList.toggle(READY, Boolean(ready));
    if (ready) el.classList.remove(BROKEN);
  }

  function markBroken(el, broken) {
    if (!el?.classList) return;
    el.classList.toggle(BROKEN, Boolean(broken));
    if (broken) el.classList.remove(READY);
  }

  function syncWrap(wrap) {
    if (!wrap) return;
    const img = wrap.querySelector("img");
    const ok = imgHasBitmap(img);
    markReady(wrap, ok);
    if (img?.classList?.contains(BROKEN)) markBroken(wrap, true);
    else if (ok) markBroken(wrap, false);
  }

  function bindImg(img) {
    if (!img || img.tagName !== "IMG") return;
    if (img.getAttribute(BOUND) === "1") {
      markReady(img, imgHasBitmap(img));
      const wrap = img.closest(".item-image-wrap");
      if (wrap) syncWrap(wrap);
      return;
    }
    img.setAttribute(BOUND, "1");

    const refresh = () => {
      const ok = imgHasBitmap(img);
      markReady(img, ok);
      if (ok) {
        markBroken(img, false);
        noteImageSuccess();
      }
      const wrap = img.closest(".item-image-wrap");
      if (wrap) syncWrap(wrap);
    };

    img.addEventListener("load", refresh, { passive: true });
    img.addEventListener(
      "error",
      () => {
        markReady(img, false);
        markBroken(img, true);
        noteImageFailure();
        const wrap = img.closest(".item-image-wrap");
        if (wrap) {
          markReady(wrap, false);
          markBroken(wrap, true);
        }
      },
      { passive: true },
    );

    // src swaps (SPA / avatar hydration) — re-check; don't flash placeholder on every swap
    try {
      const mo = new MutationObserver(() => {
        markBroken(img, false);
        refresh();
      });
      mo.observe(img, { attributes: true, attributeFilter: ["src"] });
    } catch (_err) {
      /* ignore */
    }

    refresh();
  }

  function bindAvatarHost(host) {
    if (!host || host.tagName === "IMG") return;
    const img = host.querySelector("img");
    if (img) {
      bindImg(img);
      markReady(host, imgHasBitmap(img));
      if (img.classList.contains(BROKEN)) markBroken(host, true);
      if (img.getAttribute(BOUND) === "1" && !img.dataset.vortex07PhHost) {
        img.dataset.vortex07PhHost = "1";
        img.addEventListener(
          "load",
          () => {
            markReady(host, imgHasBitmap(img));
            markBroken(host, false);
          },
          { passive: true },
        );
        img.addEventListener(
          "error",
          () => {
            markReady(host, false);
            markBroken(host, true);
          },
          { passive: true },
        );
      }
      return;
    }
    markReady(host, true);
  }

  function enhancePlaceholders(root) {
    if (!document.documentElement.classList.contains("vortex07-active")) return;
    const scope = root && root.querySelectorAll ? root : document;

    scope.querySelectorAll?.(PH_IMG_SEL)?.forEach((el) => {
      if (el.tagName === "IMG") bindImg(el);
      else bindAvatarHost(el);
    });

    scope.querySelectorAll?.(PH_WRAP_SEL)?.forEach((wrap) => {
      const img = wrap.querySelector("img");
      if (img) bindImg(img);
      else markReady(wrap, false);
      syncWrap(wrap);
    });

    ensurePhObserver();
  }

  function ensurePhObserver() {
    if (phObserver || !document.body) return;
    phObserver = new MutationObserver((mutations) => {
      let hit = false;
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (
            node.matches?.(PH_IMG_SEL) ||
            node.matches?.(PH_WRAP_SEL) ||
            node.querySelector?.(PH_IMG_SEL) ||
            node.querySelector?.(PH_WRAP_SEL)
          ) {
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      if (!hit) return;
      if (phTimer) clearTimeout(phTimer);
      phTimer = setTimeout(() => {
        phTimer = null;
        enhancePlaceholders(document.getElementById("Body") || document);
      }, 60);
    });
    const body = document.getElementById("Body") || document.body;
    phObserver.observe(body, { childList: true, subtree: true });
  }

  function schedulePlaceholders(root) {
    if (phTimer) clearTimeout(phTimer);
    phTimer = setTimeout(() => {
      phTimer = null;
      enhancePlaceholders(root);
    }, 30);
  }

  global.Vortex07Theme = {
    applyThemePreferences,
    applyBrandLogo,
    ensureShellLogo,
    applyTopbarAsset,
    applyPlayButtonAsset,
    applyPageBgAsset,
    applyAssetVars,
    syncThemeStylesheet,
    revealBody,
    clearElement,
    enhancePlaceholders,
    schedulePlaceholders,
    setPlaceholderStress,
    getURL,
    LOGO_PATH,
    TOPBAR_PATH,
    PLAY_BTN_PATH,
    PAGE_BG_PATH,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * In-page "site down" shell — CSS + DOM only (no extension HTML navigation).
 */
(function initVortex07Down(global) {
  const DOWN_CSS_ID = "vortex07-down-css";
  const DOWN_ROOT_ID = "vortex07-down-root";
  let shown = false;

  function getURL(path) {
    const fromExt = global.Vortex07Ext?.getURL?.(path);
    if (fromExt && !/\/\/invalid\b/i.test(fromExt)) return fromExt;
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.runtime.getURL) {
        const url = chrome.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
    } catch (_err) {
      /* ignore */
    }
    return "";
  }

  function ensureDownCss() {
    if (document.getElementById(DOWN_CSS_ID)) return;
    const href = getURL("down/down.css");
    if (!href) return;
    const link = document.createElement("link");
    link.id = DOWN_CSS_ID;
    link.rel = "stylesheet";
    link.href = href;
    (document.head || document.documentElement).appendChild(link);
  }

  function detectCode() {
    const errorCode = String(
      document.querySelector(".error-code")?.textContent || "",
    ).trim();
    if (errorCode) return errorCode;

    const title = String(document.title || "");
    const m = title.match(/\b(52\d|503|504)\b/);
    if (m) return "HTTP " + m[1];

    const text = String(document.body?.innerText || "").slice(0, 2000);
    if (/bad gateway/i.test(text)) return "502 Bad Gateway";
    if (/503/i.test(text)) return "503 Service Unavailable";
    if (/504/i.test(text)) return "504 Gateway Timeout";
    return "Host unreachable";
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function buildRoot() {
    const logoUrl = getURL("assets/logo.png");
    const topbarUrl = getURL("assets/topbar.jpg");
    const code = detectCode();
    const host = location.hostname || "playvortex.io";
    const when = new Date().toLocaleString();

    const root = el("div", "");
    root.id = DOWN_ROOT_ID;

    const banner = el("div", "v07-down-banner");
    if (topbarUrl) {
      root.style.setProperty("--v07-topbar-bg", 'url("' + topbarUrl + '")');
      document.documentElement.style.setProperty(
        "--v07-topbar-bg",
        'url("' + topbarUrl + '")',
      );
    }
    if (logoUrl) {
      const img = el("img", "v07-down-logo");
      img.src = logoUrl;
      img.alt = "Vortex";
      img.decoding = "async";
      banner.appendChild(img);
    } else {
      banner.appendChild(el("div", "v07-down-logo", "VORTEX"));
    }
    root.appendChild(banner);

    const nav = el("div", "v07-down-nav");
    nav.appendChild(el("span", "v07-down-nav-tab", "Status"));
    root.appendChild(nav);

    const body = el("div", "v07-down-body");
    const panel = el("div", "v07-down-panel");

    const title = el("h1", "v07-down-title", "Vortex is temporarily down");
    const badge = el("span", "v07-down-badge", code);
    title.appendChild(badge);
    panel.appendChild(title);

    panel.appendChild(
      el(
        "p",
        "v07-down-sub",
        host +
          " isn’t responding right now. Your browser is fine — the site host (or its gateway) is offline.",
      ),
    );
    panel.appendChild(
      el(
        "p",
        "v07-down-detail",
        "Vortex07 swapped the error page for this retro status screen. Hit Try again when the host is back and the usual 2007 shell will return.",
      ),
    );
    panel.appendChild(el("p", "v07-down-meta", "Checked: " + when + " · " + host));

    const status = el(
      "div",
      "v07-down-status",
      "code: " +
        code +
        "\nurl:  " +
        location.href +
        "\next:  Vortex07 down shell",
    );
    panel.appendChild(status);

    const actions = el("div", "v07-down-actions");
    const retry = el("button", "v07-down-btn v07-down-btn-primary", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => {
      location.reload();
    });
    actions.appendChild(retry);

    const home = el("a", "v07-down-btn", "Home");
    home.href = location.origin + "/home";
    actions.appendChild(home);

    const discord = el("a", "v07-down-btn", "Discord");
    discord.href = "https://discord.gg/bVq4fTeDVS";
    discord.target = "_blank";
    discord.rel = "noopener noreferrer";
    actions.appendChild(discord);

    panel.appendChild(actions);
    panel.appendChild(
      el(
        "p",
        "v07-down-hint",
        "Fan extension — not affiliated with Vortex. This screen is drawn by Vortex07 CSS/JS on the error page.",
      ),
    );

    body.appendChild(panel);
    root.appendChild(body);

    const footer = el("div", "v07-down-footer");
    footer.appendChild(
      document.createTextNode("Enhanced by Vortex07 · "),
    );
    const wiki = el("a", "", "Wiki");
    wiki.href = "https://playvortex.wiki/";
    wiki.target = "_blank";
    wiki.rel = "noopener noreferrer";
    footer.appendChild(wiki);
    root.appendChild(footer);

    return root;
  }

  function show() {
    if (shown && document.getElementById(DOWN_ROOT_ID)) {
      global.Vortex07Theme?.revealBody?.();
      return true;
    }

    ensureDownCss();

    const html = document.documentElement;
    html.classList.add("vortex07-down");
    html.classList.remove("vortex07-loading");
    global.Vortex07Theme?.setPlaceholderStress?.(true);

    // Prefer attaching once body exists
    const mount = () => {
      const body = document.body;
      if (!body) return false;

      document.getElementById(DOWN_ROOT_ID)?.remove();
      body.appendChild(buildRoot());
      shown = true;
      global.Vortex07Theme?.revealBody?.();
      return true;
    };

    if (!mount()) {
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          mount();
        },
        { once: true },
      );
      // Also try shortly in case DOMContentLoaded already fired oddly
      setTimeout(mount, 50);
    }

    return true;
  }

  function isShown() {
    return shown || Boolean(document.getElementById(DOWN_ROOT_ID));
  }

  global.Vortex07Down = { show, isShown };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Friends carousel — 9 unique friends per page.
 * Arrows live in .carousel-nav / #friends-carousel (section header), not around the row.
 *
 * Page changes are instant (no smooth scroll). Avatars are hydrated for the visible
 * page (+1 lookahead) because our click handlers replace the site's loadCarouselAvatars.
 */
(function initVortex07Carousel(global) {
  const PAGE_SIZE = 9;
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

  function getFriendsPages(row) {
    return [...row.querySelectorAll(":scope > .v07-friends-page")];
  }

  function getActivePageIndex(row) {
    const pages = getFriendsPages(row);
    if (!pages.length) return 0;
    const active = pages.findIndex((p) => p.classList.contains("is-active"));
    if (active >= 0) return active;
    const stored = Number(row.dataset.v07Page);
    if (Number.isFinite(stored) && stored >= 0 && stored < pages.length) return stored;
    return 0;
  }

  function showFriendsPage(row, index) {
    const pages = getFriendsPages(row);
    if (!pages.length) return;
    const next = Math.max(0, Math.min(pages.length - 1, index | 0));
    pages.forEach((page, i) => {
      page.classList.toggle("is-active", i === next);
    });
    row.dataset.v07Page = String(next);
    row.scrollLeft = 0;
    updateCarouselArrows(row);
    void hydrateCarouselAvatars(row, 1);
  }

  function paginateFriendsRow(row) {
    if (!row) return;
    if (row.querySelector(":scope > .skel-card")) return;

    const cards = getUniqueFriendCards(row);
    if (cards.length === 0) return;

    const alreadyPaged = Boolean(row.dataset.v07Paginated);
    const lastCount = rowCardCounts.get(row) || 0;
    const pageEls = getFriendsPages(row);
    const prevIndex = getActivePageIndex(row);

    if (
      alreadyPaged &&
      cards.length === lastCount &&
      pageEls.length === Math.ceil(cards.length / PAGE_SIZE)
    ) {
      // Ensure at least one page is visible (CSS hides non-.is-active pages)
      if (!row.querySelector(":scope > .v07-friends-page.is-active")) {
        showFriendsPage(row, prevIndex);
      } else {
        updateCarouselArrows(row);
        void hydrateCarouselAvatars(row, 1);
      }
      return;
    }

    unwrapFriendsRow(row);

    const ordered = getUniqueFriendCards(row);
    if (ordered.length === 0) return;

    if (ordered.length <= PAGE_SIZE) {
      rowCardCounts.set(row, ordered.length);
      row.classList.remove("vortex07-friends-row-paged");
      delete row.dataset.v07Paginated;
      delete row.dataset.v07Page;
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

    const pageCount = getFriendsPages(row).length;
    showFriendsPage(row, Math.min(prevIndex, pageCount - 1));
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

    const pageCount = getFriendsPages(row).length;
    const cardCount = getUniqueFriendCards(row).length;
    const single = pageCount <= 1 && cardCount <= PAGE_SIZE;
    host.classList.toggle("v07-friends-single", single);
    row.classList.toggle("v07-friends-single", single);

    if (single) {
      if (prev) prev.hidden = true;
      if (next) next.hidden = true;
      return;
    }

    const index = getActivePageIndex(row);
    if (prev) {
      prev.hidden = false;
      prev.disabled = index <= 0;
    }
    if (next) {
      next.hidden = false;
      next.disabled = index >= pageCount - 1;
    }
  }

  function scrollByPage(row, dir) {
    if (!row) return;
    showFriendsPage(row, getActivePageIndex(row) + (dir < 0 ? -1 : 1));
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
    document.querySelectorAll(".friends-row, .friends-grid, #friends-row").forEach((row) => {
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

  let lastObservedAt = 0;
  let observeTimeout = null;

  function onPageMutation(mutations) {
    const hasCarouselChange = mutations.some((m) => {
      if (m.addedNodes.length === 0) return false;
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (
          node.matches?.(".friends-row, .friends-grid, #friends-row, .friend-card") ||
          node.querySelector?.(".friends-row, .friends-grid, #friends-row, .friend-card")
        ) {
          return true;
        }
      }
      return false;
    });
    if (!hasCarouselChange) return;

    const now = Date.now();
    if (now - lastObservedAt < 150) {
      if (!observeTimeout) {
        observeTimeout = setTimeout(() => {
          observeTimeout = null;
          lastObservedAt = Date.now();
          scheduleEnhance();
        }, 150 - (now - lastObservedAt));
      }
      return;
    }
    lastObservedAt = now;
    scheduleEnhance();
  }

  function start() {
    scheduleEnhance();
    if (pageObserver) return;
    pageObserver = new MutationObserver(onPageMutation);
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
