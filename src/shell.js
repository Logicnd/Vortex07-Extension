/* Vortex07 categorical bundle: shell.js — parts: legal.js, page-settings.js, layout.js */

/**
 * Force readable Terms / Privacy text (Termly markup + inline greys).
 */
(function initVortex07Legal(global) {
  const STYLE_ID = "vortex07-legal-fix";

  const CSS = `
html.vortex07-active main,
html.vortex07-active #Body main,
html.vortex07-active [data-custom-class="body"],
html.vortex07-active .body_text,
html.vortex07-active .MsoNormal {
  color: #111 !important;
  -webkit-text-fill-color: #111 !important;
  opacity: 1 !important;
  background: #fff !important;
}
html.vortex07-active main *,
html.vortex07-active #Body main *,
html.vortex07-active [data-custom-class="body"] *,
html.vortex07-active .body_text *:not(a):not(a *),
html.vortex07-active .MsoNormal *:not(a):not(a *),
html.vortex07-active span[style*="color"],
html.vortex07-active p[style*="color"],
html.vortex07-active div[style*="color"],
html.vortex07-active font[color],
html.vortex07-active .heading_1,
html.vortex07-active .heading_2,
html.vortex07-active .question,
html.vortex07-active .block-component {
  color: #111 !important;
  -webkit-text-fill-color: #111 !important;
  opacity: 1 !important;
}
html.vortex07-active main a,
html.vortex07-active main a *,
html.vortex07-active #Body main a,
html.vortex07-active #Body main a *,
html.vortex07-active .body_text a,
html.vortex07-active .body_text a *,
html.vortex07-active [data-custom-class="body"] a,
html.vortex07-active [data-custom-class="body"] a *,
html.vortex07-active .MsoNormal a,
html.vortex07-active .link,
html.vortex07-active a[style*="color"] {
  color: #0000cc !important;
  -webkit-text-fill-color: #0000cc !important;
  text-decoration: underline !important;
}
html.vortex07-active main h1,
html.vortex07-active main h1 *,
html.vortex07-active [data-custom-class="title"],
html.vortex07-active [data-custom-class="title"] * {
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
}
`.replace(/\s+/g, " ");

  function isLegalRoute() {
    return /\/(terms|privacy)\/?$/i.test(window.location.pathname || "");
  }

  function ensureStyle() {
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = CSS;
    }
    // Keep last so it wins over social.css / skin order races
    (document.documentElement || document.head).appendChild(el);
  }

  function scrubInlineGreys(root) {
    if (!root) return;
    root.querySelectorAll("[style*='color'], [color]").forEach((node) => {
      if (node.closest("a")) return;
      try {
        if (node.hasAttribute("color")) node.removeAttribute("color");
        const style = node.getAttribute("style") || "";
        if (!/color\s*:/i.test(style)) return;
        const next = style
          .replace(/color\s*:\s*[^;]+;?/gi, "")
          .replace(/;;+/g, ";")
          .trim();
        if (next) node.setAttribute("style", next);
        else node.removeAttribute("style");
      } catch (_err) {
        /* ignore */
      }
    });
  }

  function enhance() {
    if (!document.documentElement?.classList.contains("vortex07-active")) {
      document.getElementById(STYLE_ID)?.remove();
      return false;
    }
    if (!isLegalRoute()) {
      document.getElementById(STYLE_ID)?.remove();
      return false;
    }

    ensureStyle();
    const root =
      document.querySelector("main, #Body main, [data-custom-class='body']") ||
      document.querySelector(".body_text")?.closest("main, .page, #Body") ||
      document.body;
    scrubInlineGreys(root);
    return true;
  }

  function scheduleEnhance() {
    enhance();
    setTimeout(enhance, 50);
    setTimeout(enhance, 250);
    setTimeout(enhance, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleEnhance, { once: true });
  } else {
    scheduleEnhance();
  }

  global.Vortex07Legal = { enhance, scheduleEnhance };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Settings route cleanup (legacy settings panel remnants).
 */
(function initVortex07PageSettings(global) {
  function purgeLegacy() {
    document
      .querySelectorAll(
        [
          "#vortex07-settings-panel",
          ".vortex07-settings-panel",
          "#vortex07-settings-tabs",
          ".vortex07-settings-tabs",
          "#vortex07-follow-assistant-root",
          "#vortex07-follow-disclaimer",
          ".vortex07-follow-assistant-root",
        ].join(", "),
      )
      .forEach((el) => el.remove());
  }

  function enhanceDangerZone() {
    const headings = [
      ...document.querySelectorAll(
        ".settings-section h2, .settings-section h3, .settings-section div, #Body h2, #Body h3, #Body div",
      ),
    ];
    const dangerHead = headings.find((el) => {
      if (el.querySelector(".vortex07-danger-icon")) return false;
      const text = (el.textContent || "").trim();
      return /^danger\s*zone$/i.test(text);
    });

    if (dangerHead && !dangerHead.querySelector(".vortex07-danger-icon")) {
      const icon = document.createElement("img");
      try {
        icon.src =
          chrome?.runtime?.getURL?.("assets/xp/error.svg") ||
          "/assets/xp/error.svg";
      } catch {
        icon.src = "assets/xp/error.svg";
      }
      icon.className = "vortex07-danger-icon has-tooltip";
      icon.alt = "Critical Alert";
      icon.setAttribute(
        "data-vortex07-tip",
        "Caution: Deactivating or deleting your account is irreversible and permanently removes your Vortex account data.",
      );
      icon.setAttribute(
        "title",
        "Caution: Deactivating or deleting your account is irreversible and permanently removes your Vortex account data.",
      );
      dangerHead.prepend(icon);
      if (global.Vortex07XP?.promoteTitleToTip) {
        global.Vortex07XP.promoteTitleToTip(icon);
      }
    }
  }

  function enhance() {
    purgeLegacy();
    enhanceDangerZone();
    return false;
  }

  function scheduleEnhance() {
    purgeLegacy();
    enhanceDangerZone();
    [80, 250, 600, 1200].forEach((ms) =>
      setTimeout(() => {
        purgeLegacy();
        enhanceDangerZone();
      }, ms),
    );
  }

  global.Vortex07PageSettings = {
    enhance,
    scheduleEnhance,
    enhanceDangerZone,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


(function initVortex07Layout(global) {
  const Theme = global.Vortex07Theme;
  const Schema = global.Vortex07SettingsSchema;
  const Ext = global.Vortex07Ext;

  let currentSettings = { ...Schema.DEFAULT_SETTINGS };
  let is2007Applied = false;
  let layoutBootTimer = null;
  let lastKnownPathname = "";
  let layoutGuardStarted = false;
  let profileRecoverInFlight = false;
  let profileRecoverTimer = null;
  let gameRecoverTimer = null;
  let gameRecoverAttempts = 0;
  let gameBodyObserver = null;

  function safeString(value) {
    return String(value ?? "");
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function isPlayvortexUnavailable() {
    const root = document.documentElement;
    const body = document.body;

    if (root?.classList.contains("neterror") || body?.classList.contains("neterror")) {
      return true;
    }

    const errorCode = safeString(document.querySelector(".error-code")?.textContent);
    if (/HTTP ERROR [45]\d\d|ERR_[A-Z_]+|\b52[0-9]\b/i.test(errorCode)) {
      return true;
    }

    const hasSiteChrome = Boolean(
      document.querySelector(".navbar, .page, .catalog-container, #Container, .wrap"),
    );
    if (hasSiteChrome) return false;

    const title = safeString(document.title);
    if (/bad gateway|error 52[0-9]|connection timed out|cloudflare|503|504/i.test(title)) {
      return true;
    }

    if (document.querySelector("#cf-wrapper, .cf-error-overview, #cf-error-details")) {
      return true;
    }

    const h1 = safeString(document.querySelector("h1")?.textContent);
    if (/bad gateway|error/i.test(h1) && /52[0-9]|503|504/.test(document.body?.innerText || "")) {
      return true;
    }

    return false;
  }

  function showDownPage() {
    if (layoutBootTimer) {
      clearTimeout(layoutBootTimer);
      layoutBootTimer = null;
    }
    if (global.Vortex07Down?.show) {
      return global.Vortex07Down.show();
    }
    Theme.revealBody();
    return true;
  }

  function isAuthPage() {
    const path = safeString(window.location.pathname).toLowerCase();
    if (/\/(login|signin|signup|register|logout)(\/|$)/.test(path)) return true;
    if (document.getElementById("Container")) return false;
    if (
      document.querySelector(
        ".page, .games-grid, .friends-row, .profile-header, .catalog-container, .game-detail, .dl-hero, .dl-cards",
      )
    ) {
      return false;
    }
    const wrap = document.querySelector(".wrap");
    return Boolean(wrap?.querySelector("input[type='password']"));
  }

  function isSiteChromeNode(el) {
    if (!el || el.nodeType !== 1) return true;
    const tag = el.tagName;
    if (
      tag === "SCRIPT" ||
      tag === "STYLE" ||
      tag === "LINK" ||
      tag === "META" ||
      tag === "NOSCRIPT" ||
      tag === "TEMPLATE" ||
      tag === "IFRAME"
    ) {
      return true;
    }
    if (el.id === "Container" || el.id === "vortex07-down-root") return true;
    if (
      el.classList?.contains("vortex07-ext-chrome") ||
      el.classList?.contains("vortex07-shell-main") ||
      el.classList?.contains("vortex07-shell-row") ||
      el.dataset?.vortex07Chrome === "1"
    ) {
      return true;
    }
    if (el.matches?.("nav.navbar, .navbar, footer.site-footer, .site-footer")) {
      return true;
    }
    return false;
  }

  function wrapNodesAsPage(nodes, extraClass) {
    const page = document.createElement("div");
    page.className =
      "page vortex07-page-shell" + (extraClass ? " " + extraClass : "");
    nodes.forEach((el) => page.appendChild(el));
    const footer = document.querySelector("body > .site-footer, body > footer");
    if (footer) document.body.insertBefore(page, footer);
    else document.body.appendChild(page);
    return page;
  }

  function takeLoadNotice() {
    return (
      document.querySelector("body > .load-notice") ||
      document.querySelector("#Container #Body > .load-notice") ||
      null
    );
  }

  function getProfileIdFromPath(pathname) {
    const m = safeString(pathname || window.location.pathname).match(
      /\/users\/(\d+)(?:\/|$)/i,
    );
    return m ? m[1] : null;
  }

  function isBareUserNotFoundPage(root) {
    const scope = root || document;
    if (scope.querySelector?.(".profile-header")) return false;
    const page =
      scope.querySelector?.("#Body > .page, body > .page, .page") || null;
    if (!page) return false;
    if (page.querySelector?.(".profile-header, .games-grid, .catalog-container")) {
      return false;
    }
    const err = page.querySelector?.(".error-msg");
    return Boolean(err && /user\s*not\s*found/i.test(err.textContent || ""));
  }

  function pageQuality(el) {
    if (!el) return -1;
    if (el.querySelector?.(".profile-header")) return 50;
    if (
      el.classList?.contains("catalog-container") ||
      el.querySelector?.(".games-grid, .game-detail, .friends-row")
    ) {
      return 40;
    }
    if (
      el.querySelector?.(
        ".dl-hero, .vortex07-forum-root, .vortex07-inbox-page-root, .vortex07-messages-page-root, .vortex07-dm-root",
      )
    ) {
      return 30;
    }
    if (isBareUserNotFoundPage(el)) return 1;
    if (el.classList?.contains("page") || el.tagName === "MAIN") return 10;
    return 5;
  }

  /** Prefer a real profile/catalog page over a bare "User not found." stub. */
  function pickBestOrphanPage() {
    const orphans = [
      ...document.querySelectorAll(
        "body > .page, body > .catalog-container, body > main, body > .vortex07-page-shell",
      ),
    ];
    if (!orphans.length) return null;
    orphans.sort((a, b) => pageQuality(b) - pageQuality(a));
    return orphans[0];
  }

  function clearProfileReloadGuard() {
    const id = getProfileIdFromPath();
    if (!id) return;
    if (!document.querySelector(".profile-header")) return;
    try {
      sessionStorage.removeItem("vrtx07_prof_reload_" + id);
    } catch (_err) {
      /* ignore */
    }
  }

  /**
   * Site often paints "User not found." when /api/users/:id fails under load.
   * If the user actually exists, reload once so the real profile can render.
   */
  async function recoverFalseProfileNotFound() {
    const id = getProfileIdFromPath();
    if (!id || profileRecoverInFlight) return;
    if (!/\/users\/\d+/i.test(window.location.pathname)) return;
    if (!isBareUserNotFoundPage()) {
      clearProfileReloadGuard();
      return;
    }

    profileRecoverInFlight = true;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        if (!isBareUserNotFoundPage()) {
          clearProfileReloadGuard();
          return;
        }
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 450 * attempt));
        }
        // Re-adopt if the site finally painted a real profile outside the shell
        const better = pickBestOrphanPage();
        if (better && pageQuality(better) >= 40) {
          adoptPageIntoShell();
          clearProfileReloadGuard();
          return;
        }

        let res;
        try {
          res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
            credentials: "include",
            headers: { Accept: "application/json" },
            cache: "no-store",
          });
        } catch (_err) {
          continue;
        }

        if (res.status === 404) return;
        if (!res.ok) continue;

        let data = null;
        try {
          data = await res.json();
        } catch (_err) {
          continue;
        }
        if (!data || data.is_deleted) return;
        if (!(data.id || data.username)) continue;

        const reloadKey = "vrtx07_prof_reload_" + id;
        try {
          if (sessionStorage.getItem(reloadKey) === "1") {
            sessionStorage.removeItem(reloadKey);
            return;
          }
          sessionStorage.setItem(reloadKey, "1");
        } catch (_err) {
          /* still reload */
        }
        window.location.reload();
        return;
      }
    } finally {
      profileRecoverInFlight = false;
    }
  }

  function scheduleProfileRecovery() {
    clearTimeout(profileRecoverTimer);
    profileRecoverTimer = setTimeout(() => {
      void recoverFalseProfileNotFound();
    }, 120);
  }

  /** True when place page chrome still lacks About/Servers/Comments tabs. */
  function gamePageNeedsEnhance() {
    if (getRouteKind(window.location.pathname) !== "game") return false;
    const page =
      document.querySelector("#Body .page:has(> .game-banner)") ||
      document.querySelector("#Body .page:has(.game-banner)");
    if (!page) return true;
    const panels = page.querySelector(".vortex07-game-panels");
    if (!panels) return true;
    const servers =
      page.querySelector(".game-description-box.server-list-box") ||
      page.querySelector(".server-list-box");
    if (
      servers &&
      !panels.querySelector('[data-tab="servers"]')
    ) {
      return true;
    }
    if (!panels.querySelector('[data-tab="comments"]')) return true;
    return false;
  }

  function stopGameBodyObserver() {
    if (gameBodyObserver) {
      gameBodyObserver.disconnect();
      gameBodyObserver = null;
    }
  }

  /**
   * Game DOM often paints into #Body after shell adopt. Layout guard ignores
   * #Body churn (anti-lag), so retry place enhance until tabs land.
   */
  function scheduleGameRecovery() {
    clearTimeout(gameRecoverTimer);
    if (getRouteKind(window.location.pathname) !== "game") {
      gameRecoverAttempts = 0;
      stopGameBodyObserver();
      return;
    }

    if (!gameBodyObserver) {
      const body = document.getElementById("Body");
      if (body) {
        gameBodyObserver = new MutationObserver(() => {
          if (!gamePageNeedsEnhance()) {
            stopGameBodyObserver();
            return;
          }
          scheduleGameRecovery();
        });
        gameBodyObserver.observe(body, { childList: true, subtree: true });
      }
    }

    gameRecoverTimer = setTimeout(() => {
      if (getRouteKind(window.location.pathname) !== "game") {
        gameRecoverAttempts = 0;
        stopGameBodyObserver();
        return;
      }
      if (!gamePageNeedsEnhance()) {
        gameRecoverAttempts = 0;
        stopGameBodyObserver();
        // Tabs already live — still refresh rating/servers/comments modules
        global.Vortex07Rating?.enhance?.();
        global.Vortex07Servers?.enhance?.();
        return;
      }
      gameRecoverAttempts += 1;
      enhanceGameDetailPage();
      if (gameRecoverAttempts < 40 && gamePageNeedsEnhance()) {
        scheduleGameRecovery();
      } else {
        gameRecoverAttempts = 0;
        if (!gamePageNeedsEnhance()) stopGameBodyObserver();
      }
    }, gameRecoverAttempts === 0 ? 80 : 200);
  }

  /** Collect / create main content for any playvortex route. */
  function collectMainContent() {
    const inShell = document.querySelector(
      "#Container #Body > .page, #Container #Body > .catalog-container, #Container #Body > .vortex07-page-shell, #Container #Body > main",
    );
    const bestOrphan = pickBestOrphanPage();
    if (
      bestOrphan &&
      (!inShell || pageQuality(bestOrphan) > pageQuality(inShell))
    ) {
      return bestOrphan;
    }
    if (inShell) return inShell;

    const knownCandidates = [
      document.querySelector("body > .page"),
      document.querySelector("body > .catalog-container"),
      document.querySelector("body > main.home"),
      document.querySelector("body > main"),
      document.querySelector(".page"),
      document.querySelector(".catalog-container"),
      document.querySelector("main"),
    ];
    const known = knownCandidates.find(
      (el) => el && !el.closest("#Container"),
    );
    if (known) return known;

    const dlParts = [
      ...document.querySelectorAll(
        "body > .dl-hero, body > .dl-cards, body > .dl-footer-note",
      ),
    ];
    if (dlParts.length) {
      return wrapNodesAsPage(dlParts, "vortex07-download-shell");
    }

    const orphans = [...(document.body?.children || [])].filter(
      (el) => !isSiteChromeNode(el) && !el.classList?.contains("load-notice"),
    );
    if (orphans.length && document.querySelector(".navbar")) {
      return wrapNodesAsPage(orphans, "vortex07-orphan-shell");
    }

    return null;
  }

  function fillBodySlot(bodyEl, mainContent) {
    if (!bodyEl) return;

    let notice = takeLoadNotice();
    let keepMain =
      mainContent ||
      bodyEl.querySelector(
        ":scope > .page, :scope > .catalog-container, :scope > .vortex07-page-shell, :scope > main",
      );

    // Detach before clearing so we don't destroy the nodes we need
    if (notice?.parentElement) notice.remove();
    if (keepMain?.parentElement === bodyEl) keepMain.remove();

    Theme.clearElement(bodyEl);
    if (notice) bodyEl.appendChild(notice);
    if (keepMain) bodyEl.appendChild(keepMain);
  }

  function findLayoutParts() {
    if (isAuthPage()) {
      return {
        navbar: null,
        siteFooter: null,
        mainContent: null,
      };
    }

    return {
      navbar: document.querySelector(".navbar"),
      siteFooter: document.querySelector(".site-footer"),
      mainContent: collectMainContent(),
    };
  }

  /** Pull SPA-replaced content back into #Body and keep native chrome hidden. */
  function adoptPageIntoShell() {
    const container = document.getElementById("Container");
    const bodyEl = document.getElementById("Body");
    if (!container || !bodyEl) return false;

    const currentMain = bodyEl.querySelector(
      ":scope > .page, :scope > .catalog-container, :scope > .vortex07-page-shell, :scope > main",
    );
    const bodyHasContent = Boolean(currentMain);
    const currentQuality = pageQuality(currentMain);

    let orphan = pickBestOrphanPage();

    // Only scoop loose body nodes when #Body is empty — never steal Discord rails
    // or other extension chrome into the page slot (that wiped home content).
    if (!orphan && !bodyHasContent) {
      const dlParts = [
        ...document.querySelectorAll(
          "body > .dl-hero, body > .dl-cards, body > .dl-footer-note",
        ),
      ];
      if (dlParts.length) {
        orphan = wrapNodesAsPage(dlParts, "vortex07-download-shell");
      }
    }

    if (!orphan && !bodyHasContent) {
      const loose = [...document.body.children].filter(
        (el) =>
          !isSiteChromeNode(el) &&
          el !== container &&
          !el.classList?.contains("load-notice"),
      );
      if (loose.length) {
        orphan = wrapNodesAsPage(loose, "vortex07-orphan-shell");
      }
    }

    // Don't replace a good in-shell page with a bare "User not found." orphan.
    if (orphan && currentMain && pageQuality(orphan) <= currentQuality && pageQuality(orphan) < 10) {
      orphan = null;
    }

    // Swap a stuck not-found shell for a better orphan (real profile painted late).
    if (
      orphan &&
      currentMain &&
      isBareUserNotFoundPage(currentMain) &&
      pageQuality(orphan) > currentQuality
    ) {
      fillBodySlot(bodyEl, orphan);
    } else if (orphan || document.querySelector("body > .load-notice")) {
      fillBodySlot(bodyEl, orphan || null);
    }

    hideNativeChrome(
      document.querySelector(".navbar"),
      document.querySelector(".site-footer"),
    );

    return true;
  }

  function hideNativeChrome(navbar, siteFooter) {
    if (navbar && !navbar.classList.contains("vortex07-native-navbar-hidden")) {
      navbar.classList.add("vortex07-native-navbar-hidden");
      navbar.style.cssText =
        "position:absolute!important;left:-9999px!important;top:0!important;" +
        "width:1px!important;height:1px!important;overflow:hidden!important;" +
        "opacity:0!important;pointer-events:none!important;";
    }
    if (siteFooter && siteFooter.style.display !== "none") {
      siteFooter.style.display = "none";
    }
  }

  function createHeader() {
    const headerEl = document.createElement("div");
    headerEl.id = "Header";

    const banner = document.createElement("div");
    banner.id = "Banner";

    const options = document.createElement("div");
    options.id = "Options";

    const auth = document.createElement("div");
    auth.id = "Authentication";

    const guest = document.createElement("span");
    guest.className = "vortex07-auth-label";
    guest.textContent = "Welcome!";
    auth.appendChild(guest);
    options.appendChild(auth);

    const logoSlot = document.createElement("div");
    logoSlot.id = "Logo";

    const alertsSlot = document.createElement("div");
    alertsSlot.id = "Alerts";

    banner.appendChild(options);
    banner.appendChild(logoSlot);
    banner.appendChild(alertsSlot);

    const navigationSlot = document.createElement("div");
    navigationSlot.className = "Navigation";

    headerEl.appendChild(banner);
    headerEl.appendChild(navigationSlot);

    return { headerEl, logoSlot, alertsSlot, navigationSlot, authSlot: auth };
  }

  function isDiscordNavItem(el) {
    if (!el) return false;
    const href = safeString(el.getAttribute?.("href")).toLowerCase();
    const title = safeString(el.getAttribute?.("title")).toLowerCase();
    const label = navLabelFromNative(el).toLowerCase();
    return (
      href.includes("discord") ||
      title.includes("discord") ||
      label === "discord"
    );
  }

  /** Classic stack: Header → Body → Footer (centered shell). Idempotent — no DOM churn. */
  function ensureShellLayout(container) {
    if (!container) return null;

    const unwrap = (sel) => {
      const wrap = container.querySelector(sel);
      if (!wrap) return;
      while (wrap.firstChild) {
        container.insertBefore(wrap.firstChild, wrap);
      }
      wrap.remove();
    };

    unwrap(":scope > .vortex07-shell-main");
    unwrap(":scope > .vortex07-shell-row");

    container
      .querySelectorAll(".vortex07-discord-rail")
      .forEach((el) => el.remove());

    const header =
      document.getElementById("Header") || container.querySelector("#Header");
    const bodyEl =
      document.getElementById("Body") || container.querySelector("#Body");
    const footer =
      document.getElementById("Footer") ||
      container.querySelector("#Footer, .vortex07-footer");

    const ordered =
      header?.parentElement === container &&
      bodyEl?.parentElement === container &&
      (!footer || footer.parentElement === container) &&
      header.nextElementSibling === bodyEl &&
      (!footer || bodyEl.nextElementSibling === footer);

    if (!ordered) {
      if (header) container.appendChild(header);
      if (bodyEl) container.appendChild(bodyEl);
      if (footer) container.appendChild(footer);
    }

    return container;
  }

  function purgeDiscordSideBanners() {
    document
      .querySelectorAll(".vortex07-discord-rail")
      .forEach((el) => el.remove());
  }

  function isSignOutNavItem(el) {
    if (!el) return false;
    if (el.id === "logout-btn") return true;
    const title = safeString(el.getAttribute?.("title")).toLowerCase();
    const text = safeString(el.textContent).toLowerCase().replace(/\s+/g, " ");
    const href = safeString(el.getAttribute?.("href")).toLowerCase();
    return (
      title.includes("sign out") ||
      text.includes("sign out") ||
      text.includes("signout") ||
      text.includes("log out") ||
      href.includes("/logout") ||
      href.includes("signout")
    );
  }

  /** Hide native Sign In / login / register pills from the purple XP nav. */
  function isSignInNavItem(el) {
    if (!el) return false;
    const title = safeString(el.getAttribute?.("title")).toLowerCase();
    const text = safeString(el.textContent).toLowerCase().replace(/\s+/g, " ");
    const href = safeString(el.getAttribute?.("href")).toLowerCase();
    const label = navLabelFromNative(el).toLowerCase();
    return (
      title.includes("sign in") ||
      title.includes("log in") ||
      title.includes("login") ||
      title.includes("register") ||
      text.includes("sign in") ||
      text.includes("log in") ||
      text === "login" ||
      text === "register" ||
      text.includes("sign up") ||
      label === "sign in" ||
      label === "log in" ||
      label === "login" ||
      label === "register" ||
      href.includes("/login") ||
      href.includes("/signin") ||
      href.includes("/sign-in") ||
      href.includes("/register") ||
      href.includes("/signup")
    );
  }

  function navLabelFromNative(el) {
    if (!el) return "";
    if (el.id === "my-profile-btn" || el.classList?.contains("navbar-avatar")) {
      return "My Vortex";
    }
    const title = safeString(el.getAttribute("title")).trim();
    if (/^buletin$/i.test(title) || /^bulletin$/i.test(title)) return "Bulletin";
    if (title) return title;
    const href = safeString(el.getAttribute("href"));
    if (/\/catalog/i.test(href)) return "Catalog";
    if (/v07-forum|#v07-forum|\/forum/i.test(href)) return "Forum";
    if (/v07-messages|v07-inbox|#v07-messages|#v07-inbox/i.test(href)) {
      return "Inbox";
    }
    if (/v07-news|#v07-news|\/bulletin|\/buletin|\/news/i.test(href)) return "Bulletin";
    if (/\/download/i.test(href)) return "Download";
    if (/\/home\/?$/i.test(href) || href === "/") return "Home";
    if (/\/settings/i.test(href)) return "Settings";
    if (/\/social/i.test(href)) return "Social";
    if (/discord/i.test(href)) return "Discord";
    if (/\/users\/\d+\/profile/i.test(href)) return "My Vortex";
    const text = safeString(el.textContent).replace(/\s+/g, " ").trim();
    if (/^buletin$/i.test(text) || /^bulletin$/i.test(text)) return "Bulletin";
    return text || "Link";
  }

  function wireNavForward(shellEl, nativeEl) {
    if (!shellEl || !nativeEl || shellEl === nativeEl) return;
    if (shellEl.dataset.vortex07Wired === "1") return;
    shellEl.dataset.vortex07Wired = "1";
    shellEl.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const href = safeString(nativeEl.getAttribute?.("href"));
      if (href && href !== "#" && !href.toLowerCase().startsWith("javascript:")) {
        window.location.assign(href);
        return;
      }
      if (typeof nativeEl.click === "function") nativeEl.click();
    });
  }

  function readCookie(name) {
    try {
      const key = String(name || "").trim();
      if (!key) return "";
      const hit = document.cookie
        .split(";")
        .map((v) => v.trim())
        .find((pair) => pair.startsWith(key + "="));
      if (!hit) return "";
      return decodeURIComponent(hit.slice(key.length + 1));
    } catch {
      return "";
    }
  }

  function readCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"], meta[name="csrf"]');
    const fromMeta = safeString(meta?.getAttribute("content")).trim();
    if (fromMeta) return fromMeta;

    const hidden = document.querySelector('input[name="_csrf"], input[name="csrf"], input[name="csrfToken"]');
    const fromInput = safeString(hidden?.value).trim();
    if (fromInput) return fromInput;

    return (
      readCookie("csrfToken") ||
      readCookie("csrf") ||
      readCookie("XSRF-TOKEN") ||
      readCookie("CSRF-TOKEN") ||
      ""
    );
  }

  async function attemptRequest(url, init) {
    try {
      const res = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        redirect: "follow",
        ...init,
      });
      return res;
    } catch {
      return null;
    }
  }

  async function performRobustSignOut(nativeLogout) {
    const origin = window.location.origin;
    const csrf = readCsrfToken();
    const baseHeaders = {
      Accept: "application/json, text/plain, */*",
      "X-Requested-With": "XMLHttpRequest",
    };
    if (csrf) {
      baseHeaders["X-CSRF-Token"] = csrf;
      baseHeaders["X-XSRF-TOKEN"] = csrf;
    }

    const nativeHref = safeString(nativeLogout?.getAttribute?.("href")).trim();
    const logoutUrl =
      nativeHref && nativeHref !== "#" && !nativeHref.toLowerCase().startsWith("javascript:")
        ? new URL(nativeHref, origin).toString()
        : new URL("/logout", origin).toString();

    const candidates = [
      { url: new URL("/api/auth/logout", origin).toString(), method: "POST", body: JSON.stringify({}) },
      { url: new URL("/api/auth/signout", origin).toString(), method: "POST", body: JSON.stringify({}) },
      { url: new URL("/auth/logout", origin).toString(), method: "POST", body: "" },
      { url: new URL("/logout", origin).toString(), method: "POST", body: "" },
      { url: logoutUrl, method: "GET", body: null },
      { url: new URL("/logout", origin).toString(), method: "GET", body: null },
      { url: new URL("/signout", origin).toString(), method: "GET", body: null },
    ];

    let success = false;
    for (const req of candidates) {
      const headers = { ...baseHeaders };
      if (req.method === "POST") {
        headers["Content-Type"] = "application/json";
      }
      const res = await attemptRequest(req.url, {
        method: req.method,
        headers,
        body: req.body,
        keepalive: true,
      });
      if (!res) continue;
      if (res.ok || [204, 302, 303, 307, 308, 401].includes(res.status)) {
        success = true;
        break;
      }
    }

    try {
      sessionStorage.removeItem("vrtx_me");
      localStorage.removeItem("vrtx_me");
      localStorage.removeItem("vortex07_me");
    } catch {
      /* ignore */
    }

    const next = success ? "/signin" : "/logout";
    window.location.assign(next);
  }

  function appendNavItem(parent, link) {
    link.classList.add("MenuItem", "vortex07-nav-tab", "vx-nav-tab");
    parent.appendChild(link);
  }

  function makeShellTab(nativeEl) {
    const label = navLabelFromNative(nativeEl);
    const href = nativeEl.getAttribute?.("href");
    const isProfile =
      nativeEl.id === "my-profile-btn" ||
      nativeEl.classList?.contains("navbar-avatar") ||
      label === "My Vortex";

    const tab = document.createElement("a");
    if (href && href !== "#") {
      tab.href = href;
      if (nativeEl.target) tab.target = nativeEl.target;
      if (nativeEl.rel) tab.rel = nativeEl.rel;
    } else {
      tab.href = "#";
      wireNavForward(tab, nativeEl);
    }

    if (isProfile) tab.dataset.vortex07Nav = "profile";

    tab.textContent = label;
    tab.title = label;
    return tab;
  }

  function rebuildNavigation(_ignored, navigationSlot) {
    Theme.clearElement(navigationSlot);

    const tabs = document.createElement("div");
    tabs.className = "vortex07-nav-tabs";
    navigationSlot.appendChild(tabs);

    const seenLabels = new Set();
    const addTab = (nativeEl) => {
      if (
        !nativeEl ||
        isSignOutNavItem(nativeEl) ||
        isSignInNavItem(nativeEl) ||
        isDiscordNavItem(nativeEl)
      ) {
        return;
      }
      let label = navLabelFromNative(nativeEl);
      // Drop legacy Character / Wardrobe nav entries
      if (/^(character|wardrobe)$/i.test(label.trim())) return;
      const key = label.toLowerCase();
      // Play Now lives on the topbar as a yellow CTA, not in the purple nav
      if (key === "download" || /\/download/i.test(safeString(nativeEl.getAttribute?.("href")))) {
        return;
      }
      if (seenLabels.has(key)) return;
      seenLabels.add(key);
      const tab = makeShellTab(nativeEl);
      appendNavItem(tabs, tab);
    };

    // Primary destinations from the new pill cluster
    document
      .querySelectorAll(".navbar .navbar-pill .navbar-pill-btn")
      .forEach(addTab);

    // Utility links from icon actions (Settings, Profile) — Discord moved to side rails
    document
      .querySelectorAll(
        ".navbar .navbar-actions .navbar-icon-btn, .navbar .navbar-actions .navbar-avatar, .navbar .navbar-actions a, .navbar .navbar-actions button",
      )
      .forEach(addTab);

    // Ensure Home exists even if pill missing on some routes
    if (!seenLabels.has("home")) {
      const home = document.createElement("a");
      home.href = "/home";
      home.className = "MenuItem vortex07-nav-tab vx-nav-tab";
      home.textContent = "Home";
      tabs.insertBefore(home, tabs.firstChild);
    }

    // Vortex07 Forum — hash route on /home (playvortex has no /forum page)
    if (!seenLabels.has("forum")) {
      const forum = document.createElement("a");
      forum.href = global.Vortex07Forum?.forumEntryHref || "/home#v07-forum";
      forum.className = "MenuItem vortex07-nav-tab vx-nav-tab";
      forum.dataset.vortex07Nav = "forum";
      forum.textContent = "Forum";
      forum.title = "Hang out on the Forum";
      const catalogTab = [...tabs.querySelectorAll("a.MenuItem")].find((a) =>
        /catalog/i.test(a.getAttribute("href") || ""),
      );
      const homeTab = [...tabs.querySelectorAll("a.MenuItem")].find((a) =>
        /\/home\/?$/i.test((a.getAttribute("href") || "").split("#")[0]),
      );
      if (catalogTab?.nextSibling) {
        tabs.insertBefore(forum, catalogTab.nextSibling);
      } else if (homeTab?.nextSibling) {
        tabs.insertBefore(forum, homeTab.nextSibling);
      } else {
        tabs.appendChild(forum);
      }
      seenLabels.add("forum");
    }

    // Bulletin — short Vortex07 news
    if (!seenLabels.has("bulletin")) {
      const news = document.createElement("a");
      news.href = global.Vortex07News?.newsEntryHref || "/home#v07-news";
      news.className = "MenuItem vortex07-nav-tab vx-nav-tab";
      news.dataset.vortex07Nav = "news";
      news.textContent = "Bulletin";
      news.title =
        "Read the Vortex07 Bulletin";
      const forumTab = [...tabs.querySelectorAll("a.MenuItem")].find(
        (a) => a.dataset.vortex07Nav === "forum",
      );
      if (forumTab?.nextSibling) {
        tabs.insertBefore(news, forumTab.nextSibling);
      } else if (forumTab) {
        tabs.appendChild(news);
      } else {
        tabs.appendChild(news);
      }
      seenLabels.add("bulletin");
    }

    // XP-ify native nav tabs
    tabs.querySelectorAll("a.MenuItem").forEach((tab) => {
      tab.classList.add("vx-nav-tab");
    });

    // Direct Messages stays out of the purple nav (tight width) —
    // open via the top-bar DMs control instead.

    // Search on the right (new UI has no submit button)
    const searchHost = document.createElement("div");
    searchHost.className = "vortex07-nav-search";
    const nativeForm = document.querySelector(
      ".navbar .navbar-search form, #search-form",
    );
    if (nativeForm) {
      const cloneForm = nativeForm.cloneNode(true);
      cloneForm.id = "v07-search-form";
      cloneForm.querySelectorAll("[id]").forEach((el) => {
        el.id = "v07-" + el.id;
      });
      cloneForm.querySelectorAll("i, svg, .navbar-search-icon").forEach((el) => {
        el.remove();
      });

      let input = cloneForm.querySelector("input[type='text'], input[name='q'], input");
      if (input) {
        input.id = "v07-search-input";
        input.placeholder = input.placeholder || "Search players...";
      }

      let button = cloneForm.querySelector("button[type='submit'], button");
      if (!button) {
        button = document.createElement("button");
        button.type = "submit";
        button.textContent = "Search";
        cloneForm.appendChild(button);
      } else {
        button.type = "submit";
        button.textContent = "Search";
      }

      cloneForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const q = input?.value?.trim() || "";
        if (q) window.location.href = "/search?q=" + encodeURIComponent(q);
      });

      searchHost.appendChild(cloneForm);
    }
    navigationSlot.appendChild(searchHost);
  }

  function mountSignOutLink(authSlot) {
    Theme.clearElement(authSlot);

    const label = document.createElement("span");
    label.className = "vortex07-auth-label";

    const nativeLogout = document.querySelector(".navbar #logout-btn");
    const nativeProfile = document.querySelector(".navbar #my-profile-btn");
    const loggedIn = Boolean(nativeLogout || nativeProfile);

    if (loggedIn) {
      label.textContent = "Logged in";
      authSlot.appendChild(label);

      if (nativeLogout) {
        const link = document.createElement("a");
        link.href = "#";
        link.className = "vortex07-signout-link MenuItem";
        link.textContent = "Sign Out";
        link.addEventListener("click", (event) => {
          event.preventDefault();
          if (link.dataset.vortex07SigningOut === "1") return;
          link.dataset.vortex07SigningOut = "1";
          link.textContent = "Signing out...";
          performRobustSignOut(nativeLogout).catch(() => {
            window.location.assign("/logout");
          });
        });
        authSlot.appendChild(document.createTextNode(" "));
        authSlot.appendChild(link);
      }
    } else {
      label.textContent = "Welcome!";
      authSlot.appendChild(label);
    }
  }

  function findDownloadHref() {
    const candidates = document.querySelectorAll(
      'a[href*="download"], .vortex07-nav-tabs a, .Navigation a, .navbar a',
    );
    for (const a of candidates) {
      const href = safeString(a.getAttribute("href"));
      if (/download\.php|\/download\/?/i.test(href)) return href;
    }
    return "/download.php";
  }

  /** Yellow PLAY NOW CTA on the banner (classic Roblox header placement). */
  function mountTopbarDownload(alertsSlot) {
    const slot =
      alertsSlot ||
      document.querySelector("#Container #Alerts") ||
      document.getElementById("Alerts");
    if (!slot) return null;

    // Pull Download out of the purple nav if the PHP header still has it
    document
      .querySelectorAll(
        '.vortex07-nav-tabs a[href*="download"], .Navigation a[href*="download"]',
      )
      .forEach((a) => a.remove());

    let btn = slot.querySelector("a.vortex07-topbar-download");
    if (!btn) {
      btn = document.createElement("a");
      btn.className = "vortex07-topbar-download";
      const chip = slot.querySelector(".vortex07-theme-chip");
      if (chip) {
        slot.insertBefore(btn, chip);
      } else if (!slot.childNodes.length) {
        slot.appendChild(btn);
      } else {
        slot.insertBefore(btn, slot.firstChild);
      }
    }

    btn.href = findDownloadHref();
    btn.removeAttribute("title");
    btn.removeAttribute("data-vortex07-tip");
    btn.setAttribute("aria-label", "Play Now");
    // Image button: empty text, CSS shows yellow PLAY NOW asset
    btn.textContent = "";
    return btn;
  }

  /** Last known home Games-grid player sum (shown off-home as stale / —). */
  let lastPlayersOnline = null;
  let playersOnlineTimer = null;
  let lastStudioCount = null;
  let studioTimer = null;

  function isHomeRoute() {
    const path = safeString(window.location.pathname).replace(/\/+$/, "") || "/";
    return path === "/" || path === "/home";
  }

  /** Sum person-counts from the home Games grid DOM. */
  function sumHomeGamePlayers() {
    const grid =
      document.querySelector(
        "#Body .games-grid, #Body .home-games, #Body [class*='games-grid']",
      ) || null;
    const scope = grid || document.querySelector("#Body");
    if (!scope) return null;

    const cards = scope.querySelectorAll(
      ".game-card, a.game-card, [class*='game-card'], a[href*='/games/'], a[href*='/places/']",
    );

    let total = 0;
    let found = 0;
    const seen = new Set();

    const takeCount = (el) => {
      if (!(el instanceof Element) || seen.has(el)) return;
      seen.add(el);
      const text = safeString(el.textContent)
        .replace(/,/g, "")
        .replace(/\s+/g, " ")
        .trim();
      // Prefer "12 playing" / bare counts; skip huge IDs
      const playing = text.match(/(\d+)\s*(?:playing|players|online)?/i);
      if (!playing) return;
      const n = Number(playing[1]);
      if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return;
      // Skip year-like leftovers when the only digit run is a 4-digit year
      if (n >= 1900 && n <= 2100 && !/playing|players|online/i.test(text) && !/\b\d{1,3}\b/.test(text.replace(String(n), ""))) {
        return;
      }
      total += n;
      found += 1;
    };

    if (cards.length) {
      cards.forEach((card) => {
        const stat =
          card.querySelector(".game-card-stat, .game-card-meta, .game-card-players, [class*='player']") ||
          card.querySelector(".game-card-body");
        if (stat) takeCount(stat);
      });
    }

    // Fallback: any meta/stat lines inside the games grid
    if (found === 0 && grid) {
      grid
        .querySelectorAll(".game-card-stat, .game-card-meta, .game-card-players")
        .forEach((el) => takeCount(el));
    }

    return found > 0 ? total : null;
  }

  function mountPlayersOnlineChip(alertsSlot) {
    const slot = alertsSlot || document.getElementById("Alerts");
    slot?.querySelector(".vortex07-players-online")?.remove();
    return null;
  }

  function mountStudioChip(alertsSlot) {
    const slot = alertsSlot || document.getElementById("Alerts");
    slot?.querySelector(".vortex07-studio")?.remove();
    return null;
  }

  function mountVoltsPill(alertsSlot) {
    const slot = alertsSlot || document.getElementById("Alerts");
    if (!slot) return null;

    let pill = slot.querySelector(".navbar-volts-pill");
    const nativePill = document.querySelector(".navbar .navbar-volts-pill, .vortex07-native-navbar-hidden .navbar-volts-pill");
    if (nativePill && !pill) {
      pill = nativePill.cloneNode(true);
      slot.appendChild(pill);
    } else if (!pill) {
      pill = document.createElement("div");
      pill.className = "navbar-volts-pill";
      pill.id = "navbar-volts-pill";
      pill.setAttribute("data-vortex07-tip", "Volts");
      pill.setAttribute("aria-label", "Volts");
      pill.innerHTML =
        '<i class="fa-solid fa-coins" aria-hidden="true"></i><span id="navbar-volts-count">0</span>';
      slot.appendChild(pill);
    }

    return pill;
  }

  async function refreshStudioCount() {
    try {
      const res = await fetch("/api/studio-stats", {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const n = Number(data && data.active);
      if (Number.isFinite(n)) {
        lastStudioCount = n;
        const chip = document.querySelector(".vortex07-studio");
        if (chip) {
          const textEl = chip.querySelector(".vortex07-studio__text");
          const display = String(n);
          if (textEl) textEl.textContent = display;
          else chip.textContent = display;
          chip.setAttribute("aria-label", `In Studio: ${display}`);
        }
      }
    } catch {
      /* ignore */
    }
  }

  function startStudioPoll() {
    if (studioTimer) return;
    [400, 1200, 3000, 8000].forEach((ms) => {
      setTimeout(() => {
        mountStudioChip();
        void refreshStudioCount();
      }, ms);
    });
    studioTimer = setInterval(() => {
      if (document.getElementById("Alerts")) void refreshStudioCount();
    }, 30_000);
  }

  function startPlayersOnlinePoll() {
    if (playersOnlineTimer) return;
    // Games grid often paints after first enhance — burst then settle to 60s.
    const bursts = [400, 1200, 3000, 8000];
    bursts.forEach((ms) => {
      setTimeout(() => mountPlayersOnlineChip(), ms);
    });
    playersOnlineTimer = setInterval(() => {
      if (!document.getElementById("Alerts")) return;
      mountPlayersOnlineChip();
    }, 60_000);

    try {
      const body = document.getElementById("Body");
      if (body && !body.dataset.v07PlayersObs) {
        body.dataset.v07PlayersObs = "1";
        const mo = new MutationObserver(() => {
          if (!isHomeRoute()) return;
          mountPlayersOnlineChip();
        });
        mo.observe(body, { childList: true, subtree: true });
      }
    } catch {
      /* ignore */
    }
  }

  function createClassicFooter() {
    const footer = document.createElement("div");
    footer.id = "Footer";
    footer.className = "vortex07-footer";

    const legal = document.createElement("p");
    legal.className = "Legalese";
    legal.append(
      document.createTextNode(
        'Vortex, "Online Building Toy", characters, logos, names, and all related indicia are trademarks of ',
      ),
    );
    const corp = document.createElement("a");
    corp.href = "javascript:void(0);";
    corp.textContent = "Vortex Corporation";
    legal.appendChild(corp);
    legal.append(document.createTextNode(", ©2007. Patents pending."));
    legal.appendChild(document.createElement("br"));
    legal.append(
      document.createTextNode("Enhanced by Vortex07 — fan extension, not affiliated."),
    );

    const links = document.createElement("p");
    links.className = "FooterNav";

    const nativeLinks = document.querySelectorAll(".site-footer a");
    if (nativeLinks.length) {
      [...nativeLinks].forEach((native, i) => {
        if (i > 0) links.append(document.createTextNode(" | "));
        const a = document.createElement("a");
        a.href = native.getAttribute("href") || "#";
        a.textContent = safeString(native.textContent).trim();
        if (a.href.startsWith("http")) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        links.appendChild(a);
      });
    } else {
      [
        ["/tos", "Terms of Service"],
        ["/privacy", "Privacy Policy"],
        ["https://playvortex.wiki/", "Wiki"],
      ].forEach(([href, text], i) => {
        if (i > 0) links.append(document.createTextNode(" | "));
        const a = document.createElement("a");
        a.href = href;
        a.textContent = text;
        links.appendChild(a);
      });
    }

    footer.appendChild(legal);
    footer.appendChild(links);
    return footer;
  }

  function markActiveNavTab() {
    const path = safeString(window.location.pathname).toLowerCase();
    const hash = safeString(window.location.hash).toLowerCase();
    const forumOn = Boolean(global.Vortex07Forum?.isForumRoute?.());
    const inboxOn = Boolean(
      global.Vortex07Inbox?.isInboxRoute?.() ||
        global.Vortex07Messages?.isMessagesRoute?.(),
    );
    const newsOn = Boolean(global.Vortex07News && /v07-news/i.test(hash));
    const gamesOn = /#games$/i.test(hash);
    document.querySelectorAll("#Container .Navigation .MenuItem").forEach((el) => {
      const href = safeString(el.getAttribute("href")).toLowerCase();
      const isForumTab =
        el.dataset.vortex07Nav === "forum" || /v07-forum/.test(href);
      const isMessagesTab =
        el.dataset.vortex07Nav === "messages" ||
        el.dataset.vortex07Nav === "inbox" ||
        /v07-messages|v07-inbox/.test(href);
      const isNewsTab =
        el.dataset.vortex07Nav === "news" || /v07-news/.test(href);
      const isGamesTab =
        el.dataset.vortex07Nav === "games" || /#games/.test(href);
      let active = false;
      if (isForumTab) {
        active = forumOn;
      } else if (isMessagesTab) {
        active = inboxOn;
      } else if (isNewsTab) {
        active = newsOn;
      } else if (isGamesTab) {
        active = gamesOn;
      } else if (href && href !== "#") {
        const pathOnly = href.split("#")[0].replace(/\/$/, "") || "/";
        const cleanPath = path.replace(/\/$/, "") || "/";
        active =
          !forumOn &&
          !inboxOn &&
          !newsOn &&
          !gamesOn &&
          (cleanPath === pathOnly || cleanPath.startsWith(pathOnly + "/"));
      }
      el.classList.toggle("vortex07-nav-active", Boolean(active));
      el.classList.toggle("vx-nav-active", Boolean(active));
    });
  }

  function enhanceAuthPageChrome() {
    document.documentElement.classList.add("vortex07-auth-page");
    document.body?.classList.add("vortex07-auth-page");
    const wrap = document.querySelector(".wrap, .auth-card, .login-container, .auth-container, form.auth-form");
    if (wrap && !wrap.querySelector(".vortex07-xp-auth-titlebar")) {
      const titlebar = document.createElement("div");
      titlebar.className = "vortex07-xp-auth-titlebar v07-xp-titlebar";
      const iconUrl =
        global.Vortex07Ext?.getURL?.("assets/xp/workstation.svg") ||
        (typeof chrome !== "undefined" && chrome.runtime?.getURL?.("assets/xp/workstation.svg")) ||
        "";
      titlebar.innerHTML =
        (iconUrl ? `<img src="${iconUrl}" alt="" width="16" height="16" style="margin-right:6px;" />` : "") +
        "<span>Log On to Vortex</span>";
      wrap.insertBefore(titlebar, wrap.firstChild);
    }
    document.querySelectorAll(".wrap .btn, .wrap .btn-discord, .wrap button, .auth-card button, .auth-card .btn").forEach((el) => {
      el.classList.add("rbx-2007-btn");
    });
  }

  function inboxApi() {
    return global.Vortex07Inbox || global.Vortex07Messages || null;
  }

  /** Route bucket for page-gated feature work (avoids running all modules). */
  function getRouteKind(path) {
    const p = safeString(path).toLowerCase();
    const hash = safeString(window.location.hash);
    if (/v07-forum/i.test(hash)) return "forum";
    if (/v07-inbox|v07-messages/i.test(hash)) return "inbox";
    if (/v07-news/i.test(hash)) return "news";
    if (/^\/users(?:\/|$)/.test(p) || p.includes("/users/")) return "profile";
    if (/\/(?:games|places|game|place)\/\d+/i.test(p)) return "game";
    if (
      /\/(?:catalog|marketplace|avatar|character|inventory)/i.test(p)
    ) {
      return "catalog";
    }
    if (/\/(?:settings|account)/i.test(p)) return "settings";
    if (/^\/games\/?$/i.test(p) || /#games$/i.test(hash)) return "games";
    if (/\/(?:terms|privacy|legal|tos|dmca)/i.test(p)) return "legal";
    if (/^\/social\/?$/i.test(p) || /\/social(?:\/|$)/i.test(p)) return "social";
    if (p === "/" || p === "/home" || p.endsWith("/home")) return "home";
    return "other";
  }

  /**
   * Run only features that matter for the current route.
   * Shell chrome (messages badge, badges) stays light + shared.
   */
  function enhanceForCurrentRoute() {
    const path = safeString(window.location.pathname);
    const kind = getRouteKind(path);

    mountTopbarDownload();
    // Inbox mounts left (Sign Out); order Play Now → In-Game → Volts on the right
    try {
      inboxApi()?.enhanceChrome?.() || inboxApi()?.enhance?.();
    } catch {
      /* ignore */
    }
    mountVoltsPill();

    if (kind !== "game") {
      clearTimeout(gameRecoverTimer);
      gameRecoverTimer = null;
      gameRecoverAttempts = 0;
      stopGameBodyObserver();
    }

    // Hash pages tear down each other when inactive
    if (kind === "forum") {
      {
        const inbox = inboxApi();
        if (inbox?.enhanceChrome) inbox.enhanceChrome();
        else inbox?.enhance?.();
      }
      global.Vortex07News?.enhance?.();
      global.Vortex07Forum?.enhance?.(true);
      global.Vortex07Badges?.enhance?.();
      global.Vortex07Xp?.prepActionTips?.();
      global.Vortex07Xp?.scheduleEnhancePopups?.();
      return;
    }

    if (kind === "inbox") {
      global.Vortex07Forum?.enhance?.();
      global.Vortex07News?.enhance?.();
      inboxApi()?.enhance?.(true);
      global.Vortex07Badges?.enhance?.();
      global.Vortex07Xp?.prepActionTips?.();
      global.Vortex07Xp?.scheduleEnhancePopups?.();
      return;
    }

    if (kind === "news") {
      global.Vortex07Forum?.enhance?.();
      {
        const inbox = inboxApi();
        if (inbox?.enhanceChrome) inbox.enhanceChrome();
        else inbox?.enhance?.();
      }
      global.Vortex07News?.enhance?.(true);
      global.Vortex07Badges?.enhance?.();
      global.Vortex07Xp?.prepActionTips?.();
      global.Vortex07Xp?.scheduleEnhancePopups?.();
      return;
    }

    // Leave forum / inbox / news DOM if we navigated away
    global.Vortex07Forum?.enhance?.();
    global.Vortex07News?.enhance?.();

    // Header chrome only (badge) — do not run full inbox page enhance
    if (inboxApi()?.enhanceChrome) inboxApi().enhanceChrome();
    else inboxApi()?.enhance?.();
    global.Vortex07Badges?.enhance?.();
    Theme.schedulePlaceholders?.();
    global.Vortex07Xp?.prepActionTips?.();
    global.Vortex07Xp?.scheduleEnhancePopups?.();

    switch (kind) {
      case "home":
        global.Vortex07Carousel?.enhanceFriendsCarousels?.();
        break;
      case "profile":
        global.Vortex07Bio?.enhance?.();
        // Profile DOM often paints after route enhance; bio retries + watches
        global.Vortex07Bio?.scheduleEnhance?.();
        global.Vortex07Reputation?.enhance?.();
        global.Vortex07Reputation?.scheduleEnhance?.();
        global.Vortex07Mutuals?.enhance?.();
        global.Vortex07Mutuals?.scheduleEnhance?.();
        scheduleProfileRecovery();
        try {
          const m = path.match(/\/users\/(\d+)/i);
          const pid = m?.[1];
          if (pid) {
            const day = new Date().toISOString().slice(0, 10);
            const key = `v07-q-profile:${day}:${pid}`;
            if (!sessionStorage.getItem(key)) {
              sessionStorage.setItem(key, "1");
            }
          }
        } catch {
          /* ignore */
        }
        break;
      case "social":
        global.Vortex07Mutuals?.enhance?.();
        global.Vortex07Mutuals?.scheduleEnhance?.();
        break;
      case "game":
        enhanceGameDetailPage();
        scheduleGameRecovery();
        break;
      case "catalog":
        global.Vortex07Catalog?.enhanceCatalogPage?.();
        Theme.schedulePlaceholders?.();
        break;
      case "settings":
        global.Vortex07PageSettings?.enhance?.();
        break;
      case "games":
        global.Vortex07GamesPage?.enhance?.();
        break;
      case "legal":
        global.Vortex07Legal?.enhance?.();
        break;
      default:
        // Unknown routes: only try modules that no-op cheaply when DOM absent
        global.Vortex07Carousel?.enhanceFriendsCarousels?.();
        global.Vortex07Catalog?.enhanceCatalogPage?.();
        global.Vortex07PageSettings?.enhance?.();
        global.Vortex07Legal?.enhance?.();
        enhanceGameDetailPage();
        break;
    }
  }

  function build2007Layout() {
    if (is2007Applied || !currentSettings.enabled) return;

    if (isPlayvortexUnavailable()) {
      showDownPage();
      return;
    }

    if (isAuthPage()) {
      enhanceAuthPageChrome();
      Theme.revealBody();
      return;
    }

    if (document.getElementById("Container")) {
      is2007Applied = true;
      adoptPageIntoShell();
      Theme.ensureShellLogo();
      Theme.syncThemeStylesheet?.(true);
      purgeDiscordSideBanners();
      ensureShellLayout(document.getElementById("Container"));
      mountTopbarDownload();
      markActiveNavTab();
      clearProfileReloadGuard();
      enhanceForCurrentRoute();
      Theme.revealBody();
      return;
    }

    const { navbar, siteFooter, mainContent } = findLayoutParts();
    if (!navbar || !mainContent) return;

    // Already inside shell
    if (mainContent.closest("#Container")) {
      is2007Applied = true;
      adoptPageIntoShell();
      purgeDiscordSideBanners();
      ensureShellLayout(document.getElementById("Container"));
      mountTopbarDownload();
      clearProfileReloadGuard();
      enhanceForCurrentRoute();
      Theme.revealBody();
      return;
    }

    const container = document.createElement("div");
    container.id = "Container";

    const header = createHeader();
    mountSignOutLink(header.authSlot);
    Theme.clearElement(header.logoSlot);
    Theme.applyBrandLogo(header.logoSlot);
    rebuildNavigation(null, header.navigationSlot);
    mountTopbarDownload(header.alertsSlot);

    container.appendChild(header.headerEl);

    const bodyContainer = document.createElement("div");
    bodyContainer.id = "Body";
    fillBodySlot(bodyContainer, mainContent);
    container.appendChild(bodyContainer);
    container.appendChild(createClassicFooter());

    const body = document.body;
    if (!body) return;

    body.insertBefore(container, body.firstChild);

    hideNativeChrome(navbar, siteFooter);
    purgeDiscordSideBanners();
    ensureShellLayout(container);
    markActiveNavTab();
    global.Vortex07Carousel?.start?.();
    clearProfileReloadGuard();
    enhanceForCurrentRoute();

    is2007Applied = true;
    Theme.revealBody();
  }

  function startLayoutBootRetry() {
    if (layoutBootTimer) return;

    let attempts = 0;
    const maxAttempts = 60;
    const POLL_MS = 150;
    let observer = null;

    const stopObserving = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    };

    const tick = () => {
      if (!currentSettings.enabled) {
        layoutBootTimer = null;
        stopObserving();
        Theme.revealBody();
        return;
      }

      if (is2007Applied || document.getElementById("Container")) {
        layoutBootTimer = null;
        stopObserving();
        return;
      }

      attempts += 1;
      build2007Layout();

      if (is2007Applied) {
        layoutBootTimer = null;
        stopObserving();
        return;
      }

      if (attempts >= maxAttempts) {
        layoutBootTimer = null;
        stopObserving();
        Theme.revealBody();
        return;
      }

      layoutBootTimer = setTimeout(tick, POLL_MS);
    };

    // React the instant the site's own shell mounts instead of waiting for
    // the next poll tick — cuts perceived boot time from ~1s+ to near-instant.
    try {
      observer = new MutationObserver(() => {
        if (is2007Applied || document.getElementById("Container")) return;
        if (document.querySelector(".navbar")) tick();
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    } catch {
      observer = null;
    }

    tick();
  }

  function enhanceGameDetailPage() {
    const page =
      document.querySelector("#Body .page:has(> .game-banner)") ||
      document.querySelector("#Body .page:has(.game-banner)");
    if (!page) return;

    const stats = page.querySelector(".game-detail-stats");
    const about =
      page.querySelector(
        ".game-description-box:not(.server-list-box):not(.vortex07-game-tab-panel)",
      ) ||
      page.querySelector(
        ".vortex07-game-panels .game-description-box:not(.server-list-box)",
      );
    const servers =
      page.querySelector(".game-description-box.server-list-box") ||
      page.querySelector(".server-list-box");

    if (!about) {
      global.Vortex07Rating?.enhance?.();
      scheduleGameRecovery();
      return;
    }

    let panels = page.querySelector(".vortex07-game-panels");
    if (!panels) {
      panels = document.createElement("div");
      panels.className = "vortex07-game-panels";
      about.before(panels);

      const tablist = document.createElement("div");
      tablist.className = "vortex07-game-tabs";
      tablist.setAttribute("role", "tablist");
      tablist.setAttribute("aria-label", "Place sections");

      const makeTab = (id, label, selected) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className =
          "vortex07-game-tab" + (selected ? " is-active" : "");
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", selected ? "true" : "false");
        btn.dataset.tab = id;
        btn.id = "vortex07-game-tab-" + id;
        btn.textContent = label;
        return btn;
      };

      tablist.appendChild(makeTab("about", "About", true));
      if (servers) tablist.appendChild(makeTab("servers", "Servers", false));
      tablist.appendChild(makeTab("comments", "Comments", false));
      panels.appendChild(tablist);

      const panelHost = document.createElement("div");
      panelHost.className = "vortex07-game-tab-panels";
      panels.appendChild(panelHost);

      about.classList.add("vortex07-game-tab-panel", "is-active");
      about.dataset.tabPanel = "about";
      about.setAttribute("role", "tabpanel");
      about.setAttribute("aria-labelledby", "vortex07-game-tab-about");
      const aboutLabel = about.querySelector(".game-description-label");
      if (aboutLabel) aboutLabel.hidden = true;
      panelHost.appendChild(about);

      if (servers) {
        servers.classList.add("vortex07-game-tab-panel");
        servers.dataset.tabPanel = "servers";
        servers.setAttribute("role", "tabpanel");
        servers.setAttribute("aria-labelledby", "vortex07-game-tab-servers");
        servers.hidden = true;
        const serversLabel = servers.querySelector(".game-description-label");
        if (serversLabel) serversLabel.hidden = true;
        panelHost.appendChild(servers);
      }

      const comments = document.createElement("div");
      comments.className =
        "vortex07-game-tab-panel vortex07-game-comments game-description-box";
      comments.dataset.tabPanel = "comments";
      comments.setAttribute("role", "tabpanel");
      comments.setAttribute("aria-labelledby", "vortex07-game-tab-comments");
      comments.hidden = true;
      panelHost.appendChild(comments);

      tablist.addEventListener("click", (e) => {
        const tab = e.target?.closest?.(".vortex07-game-tab");
        if (!tab || !panels.contains(tab)) return;
        const id = tab.dataset.tab;
        if (!id) return;
        tablist.querySelectorAll(".vortex07-game-tab").forEach((btn) => {
          const on = btn === tab;
          btn.classList.toggle("is-active", on);
          btn.setAttribute("aria-selected", on ? "true" : "false");
        });
        panelHost
          .querySelectorAll(".vortex07-game-tab-panel")
          .forEach((panel) => {
            const on = panel.dataset.tabPanel === id;
            panel.classList.toggle("is-active", on);
            panel.hidden = !on;
          });
        if (id === "comments") {
          global.Vortex07Comments?.enhance?.();
        }
      });
    } else {
      // Ensure Comments tab/panel exist on re-enhance; inject late Servers before Comments
      const panelHost = panels.querySelector(".vortex07-game-tab-panels");
      const tablist = panels.querySelector(".vortex07-game-tabs");
      if (panelHost && tablist) {
        if (
          servers &&
          !tablist.querySelector('[data-tab="servers"]')
        ) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "vortex07-game-tab";
          btn.setAttribute("role", "tab");
          btn.setAttribute("aria-selected", "false");
          btn.dataset.tab = "servers";
          btn.id = "vortex07-game-tab-servers";
          btn.textContent = "Servers";
          const commentsTab = tablist.querySelector('[data-tab="comments"]');
          if (commentsTab) commentsTab.before(btn);
          else tablist.appendChild(btn);
        }
        if (!tablist.querySelector('[data-tab="comments"]')) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "vortex07-game-tab";
          btn.setAttribute("role", "tab");
          btn.setAttribute("aria-selected", "false");
          btn.dataset.tab = "comments";
          btn.id = "vortex07-game-tab-comments";
          btn.textContent = "Comments";
          tablist.appendChild(btn);
        }
        if (servers && !panelHost.contains(servers)) {
          servers.classList.add("vortex07-game-tab-panel");
          servers.dataset.tabPanel = "servers";
          servers.setAttribute("role", "tabpanel");
          servers.setAttribute("aria-labelledby", "vortex07-game-tab-servers");
          servers.hidden = !tablist
            .querySelector('[data-tab="servers"]')
            ?.classList.contains("is-active");
          const serversLabel = servers.querySelector(".game-description-label");
          if (serversLabel) serversLabel.hidden = true;
          const commentsPanel = panelHost.querySelector(
            '[data-tab-panel="comments"]',
          );
          if (commentsPanel) commentsPanel.before(servers);
          else panelHost.appendChild(servers);
        }
        if (!panelHost.querySelector('[data-tab-panel="comments"]')) {
          const comments = document.createElement("div");
          comments.className =
            "vortex07-game-tab-panel vortex07-game-comments game-description-box";
          comments.dataset.tabPanel = "comments";
          comments.setAttribute("role", "tabpanel");
          comments.setAttribute(
            "aria-labelledby",
            "vortex07-game-tab-comments",
          );
          comments.hidden = !tablist
            .querySelector('[data-tab="comments"]')
            ?.classList.contains("is-active");
          panelHost.appendChild(comments);
        }
      }
    }

    if (stats) {
      // OG place pages put visits/playing under the description / tab panels
      if (stats.previousElementSibling !== panels) {
        panels.after(stats);
      }
      stats.classList.add("vortex07-game-stats-bar");
    }

    global.Vortex07Rating?.enhance?.();
    global.Vortex07Servers?.enhance?.();
    global.Vortex07Comments?.enhance?.();

    if (gamePageNeedsEnhance()) {
      scheduleGameRecovery();
    }
  }

  function onSpaNavigation() {
    const path = safeString(window.location.pathname);
    const pathChanged = path !== lastKnownPathname;
    lastKnownPathname = path;

    if (!currentSettings.enabled) return;

    if (isPlayvortexUnavailable()) {
      showDownPage();
      return;
    }

    if (isAuthPage()) {
      enhanceAuthPageChrome();
      Theme.revealBody();
      return;
    }

    const container = document.getElementById("Container");
    if (container) {
      const hadOrphan = Boolean(
        document.querySelector(
          "body > .page, body > .catalog-container, body > main, body > .vortex07-page-shell, body > .load-notice, body > .dl-hero",
        ),
      );

      // Stable shell + same path: do not re-run every module on unrelated
      // head/script churn (was causing main-thread stutter / audio cuts).
      if (!hadOrphan && !pathChanged) {
        hideNativeChrome(
          document.querySelector(".navbar"),
          document.querySelector(".site-footer"),
        );
        return;
      }

      adoptPageIntoShell();
      ensureShellLayout(container);

      if (pathChanged) {
        const navSlot = container.querySelector(".Navigation");
        if (navSlot) rebuildNavigation(null, navSlot);
        mountSignOutLink(container.querySelector("#Authentication"));
        Theme.ensureShellLogo();
        markActiveNavTab();
      }
      clearProfileReloadGuard();
      enhanceForCurrentRoute();
      return;
    }

    is2007Applied = false;
    build2007Layout();
  }

  function startLayoutGuard() {
    if (layoutGuardStarted) return;
    layoutGuardStarted = true;

    let scheduled = false;
    let debounceTimer = null;
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        scheduled = false;
        if (!currentSettings.enabled) return;
        onSpaNavigation();
        if (!document.getElementById("Container") && !isAuthPage()) {
          is2007Applied = false;
          build2007Layout();
        }
      }, 150);
    };

    const observer = new MutationObserver((mutations) => {
      let hasPageRoot = null;
      const getHasPageRoot = () => {
        if (hasPageRoot === null) {
          hasPageRoot = Boolean(
            document.querySelector(
              "body > .page, body > .catalog-container, body > main, body > .load-notice, body > .dl-hero",
            ),
          );
        }
        return hasPageRoot;
      };

      // Ignore churn inside the shell body (avatars, carousel, site JS)
      const relevant = mutations.some((m) => {
        const t = m.target;
        if (!t || t.nodeType !== 1) {
          // childList on text nodes — check parent
          const p = t?.parentElement;
          if (p?.closest?.("#Body, .vortex07-nav-tabs, .vortex07-footer")) return false;
          return getHasPageRoot();
        }
        if (t.closest?.("#Body, .vortex07-nav-tabs, #Footer, .vortex07-footer, #Banner")) {
return true;
        }
        if (t.id === "Container" || t.closest?.("#Container")) {
          // Only care if a page root appeared under body, not shell-internal moves
          return getHasPageRoot();
        }
        return true;
      });
      if (relevant) schedule();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    const wrapHistory = (method) => {
      const original = history[method];
      if (typeof original !== "function") return;
      history[method] = function (...args) {
        const result = original.apply(this, args);
        queueMicrotask(schedule);
        return result;
      };
    };
    wrapHistory("pushState");
    wrapHistory("replaceState");
    window.addEventListener("popstate", schedule);
    // Forum is hash-routed on /home — path may not change
    window.addEventListener("hashchange", () => {
      const hash = safeString(window.location.hash);
      const special =
        /v07-forum|v07-inbox|v07-messages|v07-news|#games/i.test(hash) ||
        document.documentElement.classList.contains("vortex07-forum-page") ||
        document.documentElement.classList.contains("vortex07-inbox-page") ||
        document.documentElement.classList.contains("vortex07-messages-page") ||
        document.documentElement.classList.contains("vortex07-news-page");
      if (special) enhanceForCurrentRoute();
    });
  }

  async function initVortex07() {
    lastKnownPathname = safeString(window.location.pathname);

    const data = await Ext.storageGet("sync", {
      vortex07Settings: Schema.DEFAULT_SETTINGS,
    });
    currentSettings = Schema.normalizeSettings(data.vortex07Settings);

    Theme.applyThemePreferences(currentSettings);

    if (!currentSettings.enabled) {
      Theme.revealBody();
      return;
    }

    const tryDown = () => {
      if (isPlayvortexUnavailable()) {
        showDownPage();
        return true;
      }
      return false;
    };

    if (document.body) {
      if (tryDown()) return;
    } else {
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          if (tryDown()) return;
          build2007Layout();
        },
        { once: true },
      );
    }

    startLayoutBootRetry();
    startLayoutGuard();
    global.Vortex07Carousel?.start?.();

    if (document.body) {
      build2007Layout();
    }
  }

  Ext.onStorageChanged((changes, namespace) => {
    if (namespace !== "sync" || !changes.vortex07Settings) return;

    const oldSettings = currentSettings;
    const newSettings = Schema.normalizeSettings(changes.vortex07Settings.newValue);
    currentSettings = newSettings;

    if (oldSettings.enabled !== newSettings.enabled) {
      location.reload();
      return;
    }

    Theme.applyThemePreferences(newSettings);
    global.Vortex07PageSettings?.scheduleEnhance?.();
  });

  initVortex07().catch(() => {
    Theme.revealBody();
  });

  global.Vortex07Layout = {
    markActiveNavTab,
    rebuildNavigation,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
