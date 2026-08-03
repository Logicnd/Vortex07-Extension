(function initVortex07Layout(global) {
  const Theme = global.Vortex07Theme;
  const Schema = global.Vortex07SettingsSchema;
  const Ext = global.Vortex07Ext;

  let currentSettings = { ...Schema.DEFAULT_SETTINGS };
  let is2007Applied = false;
  let layoutBootTimer = null;
  let lastKnownPathname = "";
  let layoutGuardStarted = false;

  /** Page roots the site drops straight under <body> during SPA navigation. */
  const ORPHAN_PAGE_SEL =
    "body > .page, body > .catalog-container, body > main, body > .load-notice, body > .dl-hero";

  const GUARD_DEBOUNCE_MS = 50;
  const GUARD_MIN_GAP_MS = 250;
  const SWEEP_MIN_GAP_MS = 500;
  let lastEnhanceSweepAt = 0;
  let trailingSweepTimer = null;

  function safeString(value) {
    return String(value ?? "");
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

  /** Collect / create main content for any playvortex route. */
  function collectMainContent() {
    const inShell = document.querySelector(
      "#Container #Body > .page, #Container #Body > .catalog-container, #Container #Body > .vortex07-page-shell, #Container #Body > main",
    );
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

    const bodyHasContent = Boolean(
      bodyEl.querySelector(
        ":scope > .page, :scope > .catalog-container, :scope > .vortex07-page-shell, :scope > main",
      ),
    );

    let orphan =
      document.querySelector("body > .page") ||
      document.querySelector("body > .catalog-container") ||
      document.querySelector("body > main") ||
      document.querySelector("body > .vortex07-page-shell");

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

    if (orphan || document.querySelector("body > .load-notice")) {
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

  function navLabelFromNative(el) {
    if (!el) return "";
    if (el.id === "my-profile-btn" || el.classList?.contains("navbar-avatar")) {
      return "My Vortex";
    }
    const title = safeString(el.getAttribute("title")).trim();
    if (title) return title;
    const href = safeString(el.getAttribute("href"));
    if (/\/catalog/i.test(href)) return "Catalog";
    if (/\/download/i.test(href)) return "Download";
    if (/\/home\/?$/i.test(href) || href === "/") return "Home";
    if (/\/settings/i.test(href)) return "Settings";
    if (/\/social/i.test(href)) return "Social";
    if (/discord/i.test(href)) return "Discord";
    if (/\/users\/\d+\/profile/i.test(href)) return "My Vortex";
    const text = safeString(el.textContent).replace(/\s+/g, " ").trim();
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

  function appendNavItem(parent, link) {
    link.classList.add("MenuItem", "vortex07-nav-tab");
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
      if (!nativeEl || isSignOutNavItem(nativeEl) || isDiscordNavItem(nativeEl)) {
        return;
      }
      const label = navLabelFromNative(nativeEl);
      const key = label.toLowerCase();
      // Download lives on the topbar as a yellow CTA, not in the purple nav
      if (key === "download" || /\/download/i.test(safeString(nativeEl.getAttribute?.("href")))) {
        return;
      }
      if (seenLabels.has(key)) return;
      seenLabels.add(key);
      appendNavItem(tabs, makeShellTab(nativeEl));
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
      home.className = "MenuItem vortex07-nav-tab";
      home.textContent = "Home";
      tabs.insertBefore(home, tabs.firstChild);
    }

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
        wireNavForward(link, nativeLogout);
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

  /** Yellow Download CTA on the banner (classic Roblox header placement). */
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
    btn.title = "Download";
    btn.setAttribute("aria-label", "Download");
    // Image button: empty text, CSS shows yellow asset
    btn.textContent = "";
    return btn;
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
    document.querySelectorAll("#Container .Navigation .MenuItem").forEach((el) => {
      const href = safeString(el.getAttribute("href")).toLowerCase();
      let active = false;
      if (href && href !== "#") {
        const clean = href.replace(/\/$/, "") || "/";
        const cleanPath = path.replace(/\/$/, "") || "/";
        active = cleanPath === clean || cleanPath.startsWith(clean + "/");
      }
      el.classList.toggle("vortex07-nav-active", Boolean(active));
    });
  }

  function enhanceAuthPageChrome() {
    document.body?.classList.add("vortex07-auth-page");
    document.querySelectorAll(".wrap .btn, .wrap .btn-discord").forEach((el) => {
      el.classList.add("rbx-2007-btn");
    });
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
      global.Vortex07Carousel?.enhanceFriendsCarousels?.();
      global.Vortex07Badges?.enhance?.();
      global.Vortex07Reputation?.enhance?.();
      global.Vortex07Bio?.enhance?.();
      global.Vortex07PageSettings?.enhance?.();
      global.Vortex07Legal?.enhance?.();
      Theme.revealBody();
      enhanceGameDetailPage();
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
      global.Vortex07Badges?.enhance?.();
      global.Vortex07Reputation?.enhance?.();
      global.Vortex07Bio?.enhance?.();
      global.Vortex07PageSettings?.enhance?.();
      global.Vortex07Legal?.enhance?.();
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
    enhanceGameDetailPage();
    global.Vortex07Catalog?.enhanceCatalogPage?.();
    global.Vortex07Badges?.enhance?.();
    global.Vortex07Reputation?.enhance?.();
    global.Vortex07Bio?.enhance?.();
    global.Vortex07PageSettings?.enhance?.();
    global.Vortex07Legal?.enhance?.();

    is2007Applied = true;
    Theme.revealBody();
  }

  function startLayoutBootRetry() {
    if (layoutBootTimer) return;

    let attempts = 0;
    const maxAttempts = 45;

    const tick = () => {
      if (!currentSettings.enabled) {
        layoutBootTimer = null;
        Theme.revealBody();
        return;
      }

      if (is2007Applied || document.getElementById("Container")) {
        layoutBootTimer = null;
        return;
      }

      attempts += 1;
      build2007Layout();

      if (is2007Applied) {
        layoutBootTimer = null;
        return;
      }

      if (attempts >= maxAttempts) {
        layoutBootTimer = null;
        Theme.revealBody();
        return;
      }

      layoutBootTimer = setTimeout(tick, 1000);
    };

    tick();
  }

  function enhanceGameDetailPage() {
    const page =
      document.querySelector("#Body .page:has(> .game-banner)") ||
      document.querySelector("#Body .page:has(.game-banner)");
    if (!page) return;

    const stats = page.querySelector(".game-detail-stats");
    const about = page.querySelector(".game-description-box");
    if (!stats || !about) return;

    // OG place pages put visits/playing under the description block
    if (stats.previousElementSibling !== about) {
      about.after(stats);
    }
    stats.classList.add("vortex07-game-stats-bar");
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
          ORPHAN_PAGE_SEL + ", body > .vortex07-page-shell",
        ),
      );
      if (hadOrphan || pathChanged) {
        adoptPageIntoShell();
        ensureShellLayout(container);
      } else {
        hideNativeChrome(
          document.querySelector(".navbar"),
          document.querySelector(".site-footer"),
        );
      }

      if (pathChanged) {
        const navSlot = container.querySelector(".Navigation");
        if (navSlot) rebuildNavigation(null, navSlot);
        mountSignOutLink(container.querySelector("#Authentication"));
        Theme.ensureShellLogo();
        markActiveNavTab();
        global.Vortex07Carousel?.enhanceFriendsCarousels?.();
      }

      // Chatty pages (DMs) mutate constantly; a full re-scan per batch stalls typing.
      const now = Date.now();
      const sinceSweep = now - lastEnhanceSweepAt;
      if (!pathChanged && !hadOrphan && sinceSweep < SWEEP_MIN_GAP_MS) {
        scheduleTrailingSweep(SWEEP_MIN_GAP_MS - sinceSweep);
        return;
      }
      lastEnhanceSweepAt = now;

      enhanceGameDetailPage();
      global.Vortex07Catalog?.enhanceCatalogPage?.();
      global.Vortex07Badges?.enhance?.();
      global.Vortex07Reputation?.enhance?.();
      global.Vortex07Bio?.enhance?.();
      global.Vortex07PageSettings?.enhance?.();
      global.Vortex07Legal?.enhance?.();
      return;
    }

    is2007Applied = false;
    build2007Layout();
  }

  /** Make sure a throttled sweep still lands once the page goes quiet. */
  function scheduleTrailingSweep(delay) {
    if (trailingSweepTimer) return;
    trailingSweepTimer = setTimeout(
      () => {
        trailingSweepTimer = null;
        onSpaNavigation();
      },
      Math.max(0, delay),
    );
  }

  function startLayoutGuard() {
    if (layoutGuardStarted) return;
    layoutGuardStarted = true;

    let debounceTimer = null;
    let pendingWhileHidden = false;
    let lastRunAt = 0;

    const run = () => {
      debounceTimer = null;
      lastRunAt = Date.now();
      if (!currentSettings.enabled) return;
      if (document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      onSpaNavigation();
      if (!document.getElementById("Container") && !isAuthPage()) {
        is2007Applied = false;
        build2007Layout();
      }
    };

    const schedule = (urgent) => {
      if (debounceTimer) {
        if (!urgent) return;
        clearTimeout(debounceTimer);
      }
      const wait = urgent
        ? 0
        : Math.max(GUARD_DEBOUNCE_MS, GUARD_MIN_GAP_MS - (Date.now() - lastRunAt));
      debounceTimer = setTimeout(run, wait);
    };

    document.addEventListener("visibilitychange", () => {
      if (document.hidden || !pendingWhileHidden) return;
      pendingWhileHidden = false;
      schedule(true);
    });

    const observer = new MutationObserver((mutations) => {
      // One orphan lookup per batch — this used to run per mutation record.
      let orphanState = null;
      const hasOrphanPage = () => {
        if (orphanState === null) {
          orphanState = Boolean(document.querySelector(ORPHAN_PAGE_SEL));
        }
        return orphanState;
      };

      // Ignore churn inside the shell body (avatars, carousel, site JS)
      const relevant = mutations.some((m) => {
        const t = m.target;
        if (!t || t.nodeType !== 1) {
          // childList on text nodes — check parent
          const p = t?.parentElement;
          if (p?.closest?.("#Body, .vortex07-nav-tabs, .vortex07-footer")) return false;
          return hasOrphanPage();
        }
        if (t.closest?.("#Body, .vortex07-nav-tabs, #Footer, .vortex07-footer, #Banner")) {
          return false;
        }
        if (t.id === "Container" || t.closest?.("#Container")) {
          // Only care if a page root appeared under body, not shell-internal moves
          return hasOrphanPage();
        }
        return true;
      });
      if (relevant) schedule(false);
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
        queueMicrotask(() => schedule(true));
        return result;
      };
    };
    wrapHistory("pushState");
    wrapHistory("replaceState");
    window.addEventListener("popstate", () => schedule(true));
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
    global.Vortex07Catalog?.syncAutosaveMode?.(newSettings.catalogAutosave !== false);
    global.Vortex07PageSettings?.scheduleEnhance?.();
  });

  initVortex07().catch(() => {
    Theme.revealBody();
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
