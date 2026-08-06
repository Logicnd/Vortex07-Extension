/* Vortex07 categorical bundle: profile.js — parts: badges.js, bio.js, reputation.js, mutuals.js */

/**
 * Swap site staff/mod/boost icons for Vortex07 badge PNGs.
 * Folder: assets/badges/{owner,staff,boost,dev,ContentCreator}.png — mod uses staff.
 * Owner crown: user id 1. Vortex07 Developer gear: 15936, 18202, 22795, 61874.
 * Content creator: playvortex `/api/users/{id}` → is_content_creator.
 * Rules: exactly one of each kind per host; staff absorbs moderator.
 */
(function initVortex07Badges(global) {
  const Ext = global.Vortex07Ext;

  const BADGE_VER = "badgeAero1";

  const ASSETS = {
    owner: "assets/badges/owner.png",
    staff: "assets/badges/staff.png",
    booster: "assets/badges/boost.png",
    creator: "assets/badges/ContentCreator.png",
    dev: "assets/badges/dev.png",
  };

  /** Display order left → right. */
  const KIND_ORDER = ["owner", "staff", "booster", "creator", "dev"];

  const TITLES = {
    owner: "Owner",
    staff: "Staff",
    booster: "Server Booster",
    creator: "Content Creator",
    dev: "Vortex07 Developer",
  };

  /** Site owner — always gets the crown (playvortex user id 1). */
  const OWNER_IDS = new Set([1]);

  /** Vortex07 extension developers. */
  const DEV_IDS = new Set([15936, 18202, 22795, 88511]);

  const SIZE_CLASSES = [
    "vortex07-badge-row--profile",
    "vortex07-badge-row--friend",
    "vortex07-badge-row--default",
  ];

  const NATIVE_SEL = [
    ".staff-badge-icon:not(.vortex07-retro-badge-wrap)",
    ".moderator-badge-icon:not(.vortex07-retro-badge-wrap)",
    ".boost-badge-icon:not(.vortex07-retro-badge-wrap)",
    ".content-creator-badge-icon:not(.vortex07-retro-badge-wrap)",
    "svg.boost-badge-icon:not(.vortex07-retro-badge-wrap)",
    ".profile-badges .fa-shield-halved",
    ".profile-badges .fa-gavel",
    ".profile-badges .fa-video",
    "i.fa-shield-halved",
    "i.fa-gavel",
    "i.fa-video",
    "svg.profile-badge-icon[title='Server Booster']",
    "svg.profile-badge-icon[title='Content Creator']",
  ].join(", ");

  let observer = null;
  let lastHydratedUserId = null;
  let hydrateToken = 0;
  let suppressObserver = 0;
  let enhanceTimer = null;

  function withSuppressedObserver(fn) {
    suppressObserver += 1;
    try {
      return fn();
    } finally {
      queueMicrotask(() => {
        suppressObserver -= 1;
      });
    }
  }

  function isOwnBadgeNode(node) {
    if (!node || node.nodeType !== 1) return false;
    return Boolean(
      node.classList?.contains("vortex07-retro-badge-wrap") ||
        node.classList?.contains("vortex07-retro-badge-img") ||
        node.classList?.contains("vortex07-inline-badges") ||
        node.classList?.contains("vortex07-badge-row") ||
        node.classList?.contains("vortex07-badge-more") ||
        node.classList?.contains("vortex07-all-badges-modal") ||
        node.closest?.(
          ".vortex07-retro-badge-wrap, .vortex07-inline-badges, .vortex07-badge-row, .vortex07-badge-more, .vortex07-all-badges-modal",
        ),
    );
  }

  function nodeIntroducesNativeBadges(node) {
    if (!node || node.nodeType !== 1 || isOwnBadgeNode(node)) return false;
    if (
      node.matches?.(
        ".boost-badge-icon, .staff-badge-icon, .moderator-badge-icon, .content-creator-badge-icon, svg.boost-badge-icon, .profile-header, .friend-card, .user-card, .profile-username, .profile-badges",
      )
    ) {
      return true;
    }
    return Boolean(
      node.querySelector?.(
        ".boost-badge-icon, .staff-badge-icon, .moderator-badge-icon, .content-creator-badge-icon, svg.boost-badge-icon, .profile-header, .friend-card, .user-card",
      ),
    );
  }

  function assetUrl(path) {
    const raw = String(path || "");
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw) || raw.startsWith("chrome-extension:") || raw.startsWith("moz-extension:")) {
      return raw.includes("?") ? raw : raw + "?v=" + BADGE_VER;
    }
    const url = Ext?.getURL?.(raw) || "";
    return url ? url + (url.includes("?") ? "&" : "?") + "v=" + BADGE_VER : "";
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function normalizeKind(kind) {
    if (kind === "moderator") return "staff";
    if (kind === "boost") return "booster";
    if (
      kind === "content_creator" ||
      kind === "content-creator" ||
      kind === "contentCreator"
    ) {
      return "creator";
    }
    return kind;
  }

  function getProfileUserId() {
    const parts = String(window.location.pathname || "")
      .split("/")
      .filter(Boolean);
    if (parts[0] === "users" && parts[1]) {
      return safeNumber(parts[1]);
    }
    return null;
  }

  function resolveSizeClass(host) {
    if (!host) return "vortex07-badge-row--default";
    if (host.closest?.(".profile-username, .profile-header")) {
      return "vortex07-badge-row--profile";
    }
    if (
      host.closest?.(
        ".friend-name, .user-card-name, .friends-row, .friends-grid, .vortex07-forum-badges",
      )
    ) {
      return "vortex07-badge-row--friend";
    }
    return "vortex07-badge-row--default";
  }

  function applyRowClass(host) {
    if (!host) return;
    const cls = resolveSizeClass(host);
    SIZE_CLASSES.forEach((c) => host.classList.remove(c));
    host.classList.add("vortex07-badge-row", cls);
  }

  function createBadge(kind, title) {
    const assetKind = normalizeKind(kind);
    const path = ASSETS[assetKind];
    if (!path) return null;
    const url = assetUrl(path);
    if (!url) return null;

    const wrap = document.createElement("span");
    wrap.className =
      "profile-badge-icon vortex07-retro-badge-wrap vortex07-retro-badge-" +
      assetKind;
    wrap.title = title || TITLES[assetKind] || assetKind;
    wrap.dataset.vortex07Retro = "1";
    wrap.dataset.vortex07BadgeKind = assetKind;
    wrap.setAttribute("aria-hidden", "true");

    const img = document.createElement("img");
    img.className =
      "vortex07-retro-badge-img vortex07-retro-badge-" + assetKind;
    img.src = url;
    img.alt = "";
    img.draggable = false;
    img.decoding = "async";
    img.loading = "eager";
    img.referrerPolicy = "no-referrer";

    wrap.appendChild(img);
    return wrap;
  }

  /** Economy badge slot — same row, after role badges. */
  function createEcoBadge({ badgeAsset, name }) {
    if (!badgeAsset) return null;
    const url = assetUrl(badgeAsset);
    if (!url) return null;

    const wrap = document.createElement("span");
    wrap.className = "vortex07-eco-badge-wrap";
    wrap.dataset.vortex07Eco = "1";
    wrap.title = name || "";

    const img = document.createElement("img");
    img.className = "vortex07-eco-badge";
    img.src = url;
    img.alt = name || "";
    img.draggable = false;
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";

    wrap.appendChild(img);
    return wrap;
  }

  function ensureBadgeHost(usernameEl) {
    if (!usernameEl) return null;
    let host = usernameEl.querySelector(":scope > .profile-badges");
    if (!host) {
      host = usernameEl.querySelector(".profile-badges");
    }
    if (!host) {
      host = document.createElement("span");
      host.className = "profile-badges vortex07-badge-row";
      usernameEl.appendChild(host);
    }
    applyRowClass(host);
    return host;
  }

  function ensureNameBadgeHost(nameEl) {
    if (!nameEl) return null;
    if (nameEl.classList.contains("profile-username")) {
      return ensureBadgeHost(nameEl);
    }
    let host = nameEl.querySelector(":scope > .vortex07-inline-badges");
    if (!host) {
      host = document.createElement("span");
      host.className =
        "vortex07-inline-badges profile-badges vortex07-badge-row";
      nameEl.appendChild(host);
    }
    applyRowClass(host);
    return host;
  }

  function isEcoNode(child) {
    return Boolean(
      child?.classList?.contains("vortex07-eco-badge") ||
        child?.classList?.contains("vortex07-eco-title") ||
        child?.classList?.contains("vortex07-eco-badge-wrap"),
    );
  }

  /** Keep exactly one wrap per kind; strip native leftovers; fix order/size. */
  function sanitizeHost(host) {
    if (!host) return;
    applyRowClass(host);

    const seen = new Set();
    const keep = [];
    const keepEco = [];

    const keepMore = [];
    [...host.children].forEach((child) => {
      if (isEcoNode(child)) {
        keepEco.push(child);
        return;
      }
      if (child.classList?.contains("vortex07-badge-more")) {
        keepMore.push(child);
        return;
      }
      if (!child.classList?.contains("vortex07-retro-badge-wrap")) {
        child.remove();
        return;
      }
      const kind = normalizeKind(child.dataset.vortex07BadgeKind || "");
      if (!ASSETS[kind] || seen.has(kind)) {
        child.remove();
        return;
      }
      seen.add(kind);
      child.dataset.vortex07BadgeKind = kind;
      keep.push(child);
    });

    keep
      .sort(
        (a, b) =>
          KIND_ORDER.indexOf(a.dataset.vortex07BadgeKind) -
          KIND_ORDER.indexOf(b.dataset.vortex07BadgeKind),
      )
      .forEach((el) => host.appendChild(el));

    keepEco.forEach((el) => host.appendChild(el));
    keepMore.forEach((el) => host.appendChild(el));
  }

  function hostHasKind(host, kind) {
    const k = normalizeKind(kind);
    return Boolean(
      host?.querySelector?.(
        '.vortex07-retro-badge-wrap[data-vortex07-badge-kind="' + k + '"]',
      ),
    );
  }

  function appendKind(host, kind, title) {
    if (!host) return;
    const k = normalizeKind(kind);
    if (!ASSETS[k] || hostHasKind(host, k)) {
      sanitizeHost(host);
      return;
    }
    const wrap = createBadge(k, title);
    if (!wrap) return;
    host.appendChild(wrap);
    sanitizeHost(host);
  }

  function isOwnerId(userId) {
    const id = safeNumber(userId);
    return id !== null && OWNER_IDS.has(id);
  }

  function isDevId(userId) {
    const id = safeNumber(userId);
    return id !== null && DEV_IDS.has(id);
  }

  function extractUserIdFromNode(node) {
    if (!node) return null;
    const uid =
      node.getAttribute?.("data-uid") ||
      node.dataset?.uid ||
      node.dataset?.userId ||
      node.dataset?.userid;
    if (uid && /^\d+$/.test(uid)) return safeNumber(uid);

    const link = node.matches?.('a[href*="/users/"]')
      ? node
      : node.querySelector?.('a[href*="/users/"]') ||
        node.closest?.('a[href*="/users/"]');
    const href = link?.getAttribute?.("href") || "";
    const match = String(href).match(/\/users\/(\d+)/i);
    return match ? safeNumber(match[1]) : null;
  }

  function guessNativeKind(el) {
    if (!el) return null;
    const cls = String(el.className || "");
    const title = String(el.getAttribute?.("title") || "");
    if (
      el.matches?.(".boost-badge-icon, svg.boost-badge-icon") ||
      /booster/i.test(title)
    ) {
      return "booster";
    }
    if (
      el.matches?.(".content-creator-badge-icon, .fa-video, i.fa-video") ||
      /content\s*creator/i.test(title)
    ) {
      return "creator";
    }
    if (
      el.matches?.(".moderator-badge-icon, .fa-gavel, i.fa-gavel") ||
      /moderator/i.test(title)
    ) {
      return "staff";
    }
    if (
      el.matches?.(
        ".staff-badge-icon, .fa-shield-halved, i.fa-shield-halved",
      ) ||
      /staff/i.test(title)
    ) {
      return "staff";
    }
    if (/boost/i.test(cls)) return "booster";
    if (/content-creator|fa-video|creator/i.test(cls)) return "creator";
    if (/mod|staff|shield|gavel/i.test(cls)) return "staff";
    return null;
  }

  function stripNativeIn(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll(NATIVE_SEL).forEach((el) => {
      if (el.classList?.contains("vortex07-retro-badge-wrap")) return;
      if (el.closest?.(".vortex07-retro-badge-wrap")) return;
      el.remove();
    });
  }

  function replaceNative(root) {
    if (!root?.querySelectorAll) return;

    root.querySelectorAll(NATIVE_SEL).forEach((el) => {
      if (el.classList?.contains("vortex07-retro-badge-wrap")) return;
      if (el.closest?.(".vortex07-retro-badge-wrap")) return;

      const kind = guessNativeKind(el);
      const host =
        el.closest?.(
          ".profile-badges, .vortex07-inline-badges, .profile-username, .friend-name, .user-card-name",
        ) || el.parentElement;

      if (!kind || !host) {
        el.remove();
        return;
      }

      const badgeHost =
        host.classList?.contains("profile-badges") ||
        host.classList?.contains("vortex07-inline-badges")
          ? host
          : ensureNameBadgeHost(host) || host;

      if (hostHasKind(badgeHost, kind)) {
        el.remove();
        sanitizeHost(badgeHost);
        return;
      }

      const wrap = createBadge(
        kind,
        el.getAttribute("title") || TITLES[kind],
      );
      if (!wrap) {
        el.remove();
        return;
      }
      el.replaceWith(wrap);
      if (wrap.parentElement !== badgeHost && badgeHost) {
        badgeHost.appendChild(wrap);
      }
      sanitizeHost(badgeHost);
    });
  }

  function injectForcedBadges(root) {
    const scope = root || document;

    const profileId = getProfileUserId();
    if (isOwnerId(profileId) || isDevId(profileId)) {
      const usernameEl =
        scope.querySelector?.(".profile-header .profile-username") ||
        document.querySelector(".profile-header .profile-username");
      const host = ensureBadgeHost(usernameEl);
      if (isOwnerId(profileId)) appendKind(host, "owner");
      if (isDevId(profileId)) appendKind(host, "dev");
      sanitizeHost(host);
    }

    scope.querySelectorAll?.(".friend-card, .user-card").forEach((card) => {
      const id = extractUserIdFromNode(card);
      if (!isOwnerId(id) && !isDevId(id)) return;
      const nameEl = card.querySelector(
        ".friend-name, .user-card-name, .profile-username",
      );
      const host = ensureNameBadgeHost(nameEl);
      if (isOwnerId(id)) appendKind(host, "owner");
      if (isDevId(id)) appendKind(host, "dev");
      sanitizeHost(host);
    });

    scope
      .querySelectorAll?.(
        'a[href*="/users/15936"], a[href*="/users/18202"], a[href*="/users/22795"], a[href*="/users/61874"], a[href*="/users/1/"]',
      )
      ?.forEach((link) => {
        const id = extractUserIdFromNode(link);
        if (!isOwnerId(id) && !isDevId(id)) return;

        if (link.classList?.contains("vortex07-forum-author")) {
          const row =
            link.closest?.(".vortex07-forum-author-name-row") ||
            link.closest?.(".vortex07-forum-author-line") ||
            link.parentElement;
          let host = row?.querySelector?.(":scope > .vortex07-inline-badges");
          if (!host && row) {
            host = document.createElement("span");
            host.className =
              "vortex07-inline-badges vortex07-forum-badges profile-badges vortex07-badge-row vortex07-badge-row--friend";
            link.insertAdjacentElement("afterend", host);
          }
          if (isOwnerId(id)) appendKind(host, "owner");
          if (isDevId(id)) appendKind(host, "dev");
          sanitizeHost(host);
          return;
        }

        const card = link.closest?.(
          ".friend-card, .user-card, .profile-username",
        );
        const nameEl =
          card?.querySelector?.(
            ".friend-name, .user-card-name, .profile-username",
          ) || null;
        if (!nameEl || nameEl === link) return;
        const host = ensureNameBadgeHost(nameEl);
        if (isOwnerId(id)) appendKind(host, "owner");
        if (isDevId(id)) appendKind(host, "dev");
        sanitizeHost(host);
      });
  }

  function refreshExisting(root) {
    if (!root?.querySelectorAll) return;
    root
      .querySelectorAll(".profile-badges, .vortex07-inline-badges")
      .forEach((host) => sanitizeHost(host));
    root.querySelectorAll(".vortex07-retro-badge-wrap").forEach((wrap) => {
      const kind = normalizeKind(wrap.dataset.vortex07BadgeKind || "staff");
      wrap.dataset.vortex07BadgeKind = kind;
      const path = ASSETS[kind];
      const url = path ? assetUrl(path) : "";
      const img = wrap.querySelector(".vortex07-retro-badge-img");
      if (img && url && img.getAttribute("src") !== url) {
        img.setAttribute("src", url);
      }
    });
  }

  async function hydrateProfileFromApi() {
    const userId = getProfileUserId();
    if (userId === null) {
      lastHydratedUserId = null;
      return;
    }

    const usernameEl = document.querySelector(
      ".profile-header .profile-username",
    );
    const host = withSuppressedObserver(() => {
      const h = ensureBadgeHost(usernameEl);
      if (!h) return null;
      replaceNative(h);
      replaceNative(usernameEl);
      stripNativeIn(usernameEl);
      sanitizeHost(h);
      return h;
    });
    if (!host) return;

    const token = ++hydrateToken;
    try {
      const res = await fetch("/api/users/" + userId, {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (token !== hydrateToken) return;
      if (!data || typeof data !== "object") return;

      withSuppressedObserver(() => {
        if (data.is_staff || data.is_moderator) {
          appendKind(host, "staff", data.is_moderator ? "Moderator" : "Staff");
        }
        if (data.is_booster) appendKind(host, "booster");
        if (data.is_content_creator || data.isContentCreator) {
          appendKind(host, "creator");
        }
        if (isOwnerId(userId)) appendKind(host, "owner");
        if (isDevId(userId)) appendKind(host, "dev");

        stripNativeIn(host);
        stripNativeIn(usernameEl);
        sanitizeHost(host);
      });
      lastHydratedUserId = userId;
    } catch (_err) {
      withSuppressedObserver(() => {
        if (isOwnerId(userId)) appendKind(host, "owner");
        if (isDevId(userId)) appendKind(host, "dev");
        sanitizeHost(host);
      });
    }
  }

  function ensureObserver() {
    if (observer || !document.body) return;

    observer = new MutationObserver((mutations) => {
      if (suppressObserver > 0) return;
      const relevant = mutations.some((m) => {
        for (const node of m.addedNodes) {
          if (nodeIntroducesNativeBadges(node)) return true;
        }
        return false;
      });
      if (relevant) scheduleEnhance();
    });

    // #Body holds all SPA page content (profile/forum/friends);
    // scoping here (vs. document.body) skips header/nav/footer/DM-panel churn.
    const scope = document.getElementById("Body") || document.body;
    observer.observe(scope, {
      childList: true,
      subtree: true,
    });
  }

  function enhance(root) {
    ensureObserver();
    withSuppressedObserver(() => {
      const scope = root || document;
      replaceNative(scope);
      injectForcedBadges(scope);
      refreshExisting(scope);
      stripNativeIn(
        scope.querySelector?.(".profile-header") ||
          document.querySelector(".profile-header") ||
          scope,
      );

      const userId = getProfileUserId();
      if (userId === null) return;

      if (
        lastHydratedUserId !== userId ||
        !document.querySelector(".profile-header .profile-badges")
      ) {
        hydrateProfileFromApi();
        return;
      }

      if (document.querySelector(".profile-header " + NATIVE_SEL)) {
        hydrateProfileFromApi();
        return;
      }

      if (isOwnerId(userId) || isDevId(userId)) {
        const host = ensureBadgeHost(
          document.querySelector(".profile-header .profile-username"),
        );
        if (isOwnerId(userId)) appendKind(host, "owner");
        if (isDevId(userId)) appendKind(host, "dev");
        sanitizeHost(host);
      }
    });
  }

  function scheduleEnhance(root) {
    if (suppressObserver > 0) return;
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance(root);
      void hydrateForumAuthors(root);
    }, 150);
  }

  function kindsForUserId(userId) {
    const kinds = [];
    if (isOwnerId(userId)) kinds.push("owner");
    if (isDevId(userId)) kinds.push("dev");
    return kinds;
  }

  function badgeHtmlForUserId(userId, sizeClass = "vortex07-badge-row--friend") {
    const kinds = kindsForUserId(userId);
    if (!kinds.length) return "";
    const parts = kinds
      .map((kind) => {
        const url = assetUrl(ASSETS[kind]);
        if (!url) return "";
        const title = TITLES[kind] || kind;
        return (
          `<span class="profile-badge-icon vortex07-retro-badge-wrap vortex07-retro-badge-${kind}"` +
          ` title="${title}" data-vortex07-retro="1" data-vortex07-badge-kind="${kind}"` +
          ` aria-hidden="true">` +
          `<img class="vortex07-retro-badge-img vortex07-retro-badge-${kind}" src="${url}" alt=""` +
          ` draggable="false" decoding="async" loading="eager" referrerpolicy="no-referrer" />` +
          `</span>`
        );
      })
      .filter(Boolean);
    if (!parts.length) return "";
    return (
      `<span class="vortex07-inline-badges vortex07-forum-badges profile-badges vortex07-badge-row ${sizeClass}">` +
      parts.join("") +
      `</span>`
    );
  }

  const forumRoleCache = new Map();
  const FORUM_ROLE_TTL_MS = 10 * 60 * 1000;
  let forumHydrateToken = 0;

  async function fetchForumRoles(userId) {
    const id = Number(userId);
    if (!Number.isFinite(id) || id <= 0) return null;
    const hit = forumRoleCache.get(id);
    if (hit && Date.now() - hit.at < FORUM_ROLE_TTL_MS) return hit;

    try {
      const res = await fetch("/api/users/" + id, {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        const miss = {
          at: Date.now(),
          staff: false,
          booster: false,
          creator: false,
          staffTitle: "Staff",
        };
        forumRoleCache.set(id, miss);
        return miss;
      }
      const data = await res.json();
      const entry = {
        at: Date.now(),
        staff: Boolean(data?.is_staff || data?.is_moderator),
        booster: Boolean(data?.is_booster),
        creator: Boolean(data?.is_content_creator || data?.isContentCreator),
        staffTitle: data?.is_moderator ? "Moderator" : "Staff",
      };
      forumRoleCache.set(id, entry);
      return entry;
    } catch (_err) {
      return null;
    }
  }

  function forumBadgeHost(el) {
    if (!el) return null;
    if (el.classList?.contains("vortex07-forum-author-rail")) {
      const row =
        el.querySelector(".vortex07-forum-author-name-row") ||
        el.querySelector(".vortex07-forum-author-line");
      if (!row) return null;
      let host = row.querySelector(":scope > .vortex07-inline-badges");
      if (!host) {
        host = document.createElement("span");
        host.className =
          "vortex07-inline-badges vortex07-forum-badges profile-badges vortex07-badge-row vortex07-badge-row--friend";
        const link = row.querySelector(".vortex07-forum-author");
        if (link) link.insertAdjacentElement("afterend", host);
        else row.appendChild(host);
      }
      return host;
    }
    if (el.classList?.contains("vortex07-forum-list-author")) {
      let host = el.querySelector(":scope > .vortex07-inline-badges");
      if (!host) {
        host = document.createElement("span");
        host.className =
          "vortex07-inline-badges vortex07-forum-badges profile-badges vortex07-badge-row vortex07-badge-row--friend";
        const nameLink = el.querySelector("a");
        if (nameLink) nameLink.insertAdjacentElement("afterend", host);
        else el.appendChild(host);
      }
      return host;
    }
    return null;
  }

  async function hydrateForumAuthors(root) {
    const scope =
      (root && root.querySelector?.(".vortex07-forum")) ||
      root?.closest?.(".vortex07-forum") ||
      (root?.classList?.contains("vortex07-forum") ? root : null) ||
      document.querySelector(".vortex07-forum");
    if (!scope) return;

    const nodes = scope.querySelectorAll(
      ".vortex07-forum-author-rail[data-author-id], .vortex07-forum-list-author[data-author-id]",
    );
    if (!nodes.length) return;

    const byId = new Map();
    nodes.forEach((el) => {
      const id = Number(el.getAttribute("data-author-id"));
      if (!Number.isFinite(id) || id <= 0) return;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(el);
    });
    if (!byId.size) return;

    const token = ++forumHydrateToken;
    const ids = [...byId.keys()];
    const CONCURRENCY = 4;
    for (let i = 0; i < ids.length; i += CONCURRENCY) {
      if (token !== forumHydrateToken) return;
      const chunk = ids.slice(i, i + CONCURRENCY);
      const roles = await Promise.all(chunk.map((id) => fetchForumRoles(id)));
      if (token !== forumHydrateToken) return;

      withSuppressedObserver(() => {
        chunk.forEach((id, idx) => {
          const role = roles[idx];
          if (!role || (!role.staff && !role.booster && !role.creator)) return;
          (byId.get(id) || []).forEach((el) => {
            const host = forumBadgeHost(el);
            if (!host) return;
            if (role.staff) appendKind(host, "staff", role.staffTitle);
            if (role.booster) appendKind(host, "booster");
            if (role.creator) appendKind(host, "creator");
            if (isOwnerId(id)) appendKind(host, "owner");
            if (isDevId(id)) appendKind(host, "dev");
            sanitizeHost(host);
          });
        });
      });
    }
  }

  global.Vortex07Badges = {
    enhance,
    scheduleEnhance,
    hydrateForumAuthors,
    kindsForUserId,
    badgeHtmlForUserId,
    isOwnerId,
    isDevId,
    createEcoBadge,
    ensureBadgeHost,
    sanitizeHost,
    assetUrl,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * About Me — full swap. Hide Vortex's filtered bio box and run our own
 * panel from chrome.storage.local. Own profile never hits PATCH /me/bio.
 */
(function initVortex07Bio(global) {
  const Ext = global.Vortex07Ext;
  const VAULT_KEY = "vortex07BioVault";
  const MAX_LEN = 1000;
  const PANEL_ID = "vortex07-about-panel";

  let cachedVault = null;
  let enhanceTimer = null;
  let rendering = false;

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

  function isTaggedBio(text) {
    const t = safeString(text).trim();
    if (!t) return false;
    if (/^\*+$/.test(t)) return true;
    const stars = (t.match(/\*/g) || []).length;
    return stars >= 4 && stars / Math.max(t.length, 1) >= 0.25;
  }

  function getProfileUserId() {
    const parts = safeString(window.location.pathname)
      .split("/")
      .filter(Boolean);
    if (parts[0] === "users" && parts[1]) return safeNumber(parts[1]);
    return null;
  }

  let cachedSelfId = null;

  function getLoggedInUserId() {
    if (cachedSelfId !== null) return cachedSelfId;

    try {
      const raw = sessionStorage.getItem("vrtx_me");
      if (raw) {
        const me = JSON.parse(raw);
        const id = safeNumber(me?.id ?? me?.user_id ?? me?.userId);
        if (id !== null) {
          cachedSelfId = id;
          return id;
        }
      }
    } catch (_err) {
      /* ignore */
    }

    const selectors = [
      ".navbar #my-profile-btn",
      '.navbar-actions a[href*="/users/"]',
      "#Alerts a[href*='/users/']",
      "a#my-profile-btn",
      "a.vortex07-nav-tab[href*='/users/']",
      "[data-vortex07-nav='profile'][href*='/users/']",
    ];
    for (const sel of selectors) {
      for (const link of document.querySelectorAll(sel)) {
        const href = link.getAttribute("href") || "";
        const m = href.match(/\/users\/(\d+)/i);
        if (m) {
          cachedSelfId = safeNumber(m[1]);
          return cachedSelfId;
        }
      }
    }
    return null;
  }

  function resolveSaveUserId(panel) {
    return (
      safeNumber(panel?.dataset?.vortex07UserId) ??
      getLoggedInUserId() ??
      getProfileUserId()
    );
  }

  async function loadVault() {
    if (cachedVault) return cachedVault;
    const data = await Ext.storageGet("local", { [VAULT_KEY]: {} });
    cachedVault =
      data[VAULT_KEY] && typeof data[VAULT_KEY] === "object"
        ? data[VAULT_KEY]
        : {};
    return cachedVault;
  }

  async function saveVaultEntry(userId, text) {
    const id = safeNumber(userId);
    if (id === null) return false;
    const clean = safeString(text).slice(0, MAX_LEN);

    const vault = { ...(await loadVault()) };
    if (!clean.trim()) {
      delete vault[String(id)];
    } else {
      vault[String(id)] = { text: clean, updatedAt: Date.now() };
    }
    cachedVault = vault;
    await Ext.storageSet("local", { [VAULT_KEY]: vault });
    return true;
  }

  async function getVaultText(userId) {
    const id = safeNumber(userId);
    if (id === null) return "";
    const vault = await loadVault();
    return safeString(vault[String(id)]?.text);
  }

  function readSiteBioText(siteBox) {
    if (!siteBox) return "";
    const textEl = siteBox.querySelector("#bio-text, .bio-text");
    if (!textEl) return "";
    const fromData = safeString(
      textEl.getAttribute("data-bio") ?? textEl.dataset.bio ?? "",
    ).trim();
    if (fromData) return fromData;
    return safeString(textEl.textContent).trim();
  }

  function linkifyBioHtml(text) {
    return escapeHtml(text).replace(
      /(https?:\/\/[^\s<]+)|((?:discord\.gg|discord\.com\/invite)\/[^\s<]+)/gi,
      (match, url, discord) => {
        const href = url || "https://" + discord;
        const label = url || discord;
        return (
          '<a class="vortex07-bio-link" href="' +
          href.replace(/"/g, "") +
          '" target="_blank" rel="noopener noreferrer">' +
          label +
          "</a>"
        );
      },
    );
  }

  function renderAboutHtml(raw) {
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter(
        (line, i, arr) => line.length > 0 || (i > 0 && i < arr.length - 1),
      );
    const meaningful = lines.filter((line) => line.trim().length > 0);

    if (meaningful.length >= 2 && meaningful[0].trim().length <= 90) {
      return (
        '<div class="vortex07-about-quote">“' +
        escapeHtml(meaningful[0].trim()) +
        '”</div><div class="vortex07-about-body">' +
        linkifyBioHtml(meaningful.slice(1).join("\n")) +
        "</div>"
      );
    }
    return (
      '<div class="vortex07-about-body">' + linkifyBioHtml(raw) + "</div>"
    );
  }

  function hideSiteBioBoxes() {
    document.querySelectorAll(".bio-box").forEach((box) => {
      if (box.id === PANEL_ID) return;
      box.classList.add("vortex07-site-bio-hidden");
      box.setAttribute("hidden", "");
      box.setAttribute("aria-hidden", "true");
    });
  }

  function findInsertAnchor() {
    const siteBox = document.querySelector(
      "#Body .bio-box:not(#" + PANEL_ID + "), .bio-box:not(#" + PANEL_ID + ")",
    );
    if (siteBox) return { siteBox, parent: siteBox.parentNode, before: siteBox };

    const header = document.querySelector("#Body .profile-header, .profile-header");
    if (header?.parentNode) {
      return { siteBox: null, parent: header.parentNode, before: header.nextSibling };
    }
    return null;
  }

  function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (panel) return panel;

    const anchor = findInsertAnchor();
    if (!anchor?.parent) return null;

    panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.className = "vortex07-about-panel vortex07-about-box";
    panel.setAttribute("data-vortex07-chrome", "1");

    if (anchor.siteBox) {
      anchor.siteBox.insertAdjacentElement("afterend", panel);
    } else if (anchor.before) {
      anchor.parent.insertBefore(panel, anchor.before);
    } else {
      anchor.parent.appendChild(panel);
    }
    return panel;
  }

  function paintView(panel, { text, isSelf, emptyHint, userId }) {
    panel.innerHTML = "";
    panel.dataset.mode = "view";
    if (userId !== null && userId !== undefined) {
      panel.dataset.vortex07UserId = String(userId);
    }

    const head = document.createElement("div");
    head.className = "vortex07-about-head";
    const title = document.createElement("span");
    title.textContent = "About Me";
    head.appendChild(title);

    if (isSelf) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "vortex07-about-edit-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openEditor(panel, text);
      });
      head.appendChild(editBtn);
    }
    panel.appendChild(head);

    const body = document.createElement("div");
    body.className = "vortex07-about-text";
    const clean = safeString(text).trim();
    if (!clean) {
      body.classList.add("vortex07-about-empty");
      body.textContent =
        emptyHint ||
        (isSelf
          ? "Tell people about yourself…"
          : "This user has not written anything yet.");
    } else {
      body.classList.add("vortex07-about-vaulted");
      body.innerHTML = renderAboutHtml(clean);
    }
    panel.appendChild(body);
  }

  function openEditor(panel, currentText) {
    panel.innerHTML = "";
    panel.dataset.mode = "edit";

    const head = document.createElement("div");
    head.className = "vortex07-about-head";
    const title = document.createElement("span");
    title.textContent = "About Me";
    head.appendChild(title);
    panel.appendChild(head);

    const editor = document.createElement("div");
    editor.className = "vortex07-about-editor";

    const ta = document.createElement("textarea");
    ta.className = "vortex07-about-textarea";
    ta.maxLength = MAX_LEN;
    ta.value = safeString(currentText);
    ta.placeholder = "Tell people about yourself…";
    ta.rows = 5;
    editor.appendChild(ta);

    const footer = document.createElement("div");
    footer.className = "vortex07-about-editor-footer";

    const counter = document.createElement("span");
    counter.className = "vortex07-about-counter";
    const syncCounter = () => {
      counter.textContent = ta.value.length + " / " + MAX_LEN;
    };
    syncCounter();
    ta.addEventListener("input", syncCounter);

    const actions = document.createElement("div");
    actions.className = "vortex07-about-editor-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "vortex07-about-cancel-btn";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      panel.dataset.mode = "view";
      enhanceProfileAbout();
    });

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "vortex07-about-save-btn";
    saveBtn.textContent = "Save";
    saveBtn.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();

      const userId = resolveSaveUserId(panel);
      if (userId === null) {
        saveBtn.textContent = "No user id";
        setTimeout(() => {
          saveBtn.textContent = "Save";
        }, 1200);
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      try {
        const ok = await saveVaultEntry(userId, ta.value);
        if (!ok) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Failed";
          setTimeout(() => {
            saveBtn.textContent = "Save";
          }, 1200);
          return;
        }
        panel.dataset.mode = "view";
        await enhanceProfileAbout();
      } catch (_err) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Error";
        setTimeout(() => {
          saveBtn.textContent = "Save";
        }, 1200);
      }
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);
    footer.appendChild(counter);
    footer.appendChild(actions);
    editor.appendChild(footer);
    panel.appendChild(editor);

    queueMicrotask(() => {
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    });
  }

  async function resolveDisplayText(profileId, isSelf, siteBio) {
    const vaulted = profileId !== null ? await getVaultText(profileId) : "";

    // Seed vault once from a clean site bio (never from ****)
    if (isSelf && profileId !== null && !vaulted && siteBio && !isTaggedBio(siteBio)) {
      await saveVaultEntry(profileId, siteBio);
      return siteBio;
    }

    if (vaulted.trim()) return vaulted;

    // Other profiles / no vault: show site text only if Vortex did not tag it
    if (siteBio && !isTaggedBio(siteBio)) return siteBio;
    return "";
  }

  async function enhanceProfileAbout() {
    if (rendering) return;
    if (!/\/users\/\d+\/profile/i.test(window.location.pathname)) {
      document.getElementById(PANEL_ID)?.remove();
      return;
    }

    hideSiteBioBoxes();

    const profileId = getProfileUserId();
    const selfId = getLoggedInUserId();
    const isSelf = profileId !== null && selfId !== null && profileId === selfId;

    const siteBox = document.querySelector(
      ".bio-box:not(#" + PANEL_ID + ")",
    );
    const siteBio = readSiteBioText(siteBox);

    // Wait until Vortex has painted the native box (or header exists)
    if (!siteBox && !document.querySelector(".profile-header")) return;

    const panel = ensurePanel();
    if (!panel) return;

    // Don't clobber an open editor mid-type
    if (panel.dataset.mode === "edit" && panel.querySelector(".vortex07-about-textarea")) {
      hideSiteBioBoxes();
      return;
    }

    rendering = true;
    try {
      hideSiteBioBoxes();
      const text = await resolveDisplayText(profileId, isSelf, siteBio);
      let emptyHint = "";
      if (isSelf && !text.trim() && isTaggedBio(siteBio)) {
        emptyHint =
          "Vortex filtered your site bio. Write yours here — saved only in Vortex07 (no filter).";
      } else if (!isSelf && isTaggedBio(siteBio)) {
        emptyHint = "This bio was filtered by Vortex.";
      }
      paintView(panel, {
        text,
        isSelf,
        emptyHint,
        userId: profileId ?? selfId,
      });
    } finally {
      rendering = false;
    }
  }

  function enhance() {
    enhanceProfileAbout();
  }

  function scheduleEnhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance();
    }, 40);
  }

  Ext.onStorageChanged?.((changes, area) => {
    if (area !== "local" || !changes[VAULT_KEY]) return;
    cachedVault = null;
    scheduleEnhance();
  });

  global.Vortex07Bio = {
    enhance,
    scheduleEnhance,
    getVaultText,
    saveVaultEntry,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Profile likes — Vortex07-API only (no local fake counts).
 * Idempotent like/unlike; identity comes from session/proof on the server.
 * Always injects a visible Rep button into .profile-actions.
 */
(function initVortex07Reputation(global) {
  const Ext = global.Vortex07Ext;
  const Api = global.Vortex07Api;

  const CACHE_KEY = "vortex07ReputationCache";
  const MY_LIKES_KEY = "vortex07MyLikes";

  let lastPanelUserId = null;
  let enhanceTimer = null;
  let retryTimer = null;
  let retryAttempts = 0;
  /** @type {Set<number>} */
  const inFlight = new Set();
  /** @type {Set<string>|null} */
  let myLikesMemo = null;

  function safeString(value) {
    return String(value ?? "");
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function extractUserIdFromHref(href) {
    const match = safeString(href).match(/\/users\/(\d+)(?:\/|$)/i);
    return match ? safeNumber(match[1]) : null;
  }

  function repThumbUpSvg(size = 12) {
    return `<svg class="vortex07-rep-svg vortex07-rep-svg-up" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path class="vortex07-rep-svg-fill" d="M3 6.5h2.4V4.2c0-1.1.9-2 2.1-2s2.1.9 2.1 2v2.3H13c.6 0 1 .4 1 1v.6c0 1.7-.9 3.2-2.2 4.1L11.2 15H2V6.5h1z"/><path class="vortex07-rep-svg-stroke" d="M3 6.5h2.4V4.2c0-1.1.9-2 2.1-2s2.1.9 2.1 2v2.3H13c.6 0 1 .4 1 1v.6c0 1.7-.9 3.2-2.2 4.1L11.2 15H2V6.5h1z"/></svg>`;
  }

  function getProfileUserIdFromPage() {
    const pathParts = safeString(window.location.pathname)
      .split("/")
      .filter(Boolean);
    if (pathParts[0] === "users" && pathParts[1]) {
      const fromParts = safeNumber(pathParts[1]);
      if (fromParts !== null) return fromParts;
    }

    const fromPath = extractUserIdFromHref(window.location.pathname);
    if (fromPath !== null) return fromPath;

    const header = document.querySelector(".profile-header");
    if (!header) return null;

    const statLink = header.querySelector('a.profile-stat[href*="user="]');
    if (statLink) {
      const match = safeString(statLink.getAttribute("href")).match(
        /[?&]user=(\d+)/i,
      );
      if (match) return safeNumber(match[1]);
    }

    const widget =
      header.querySelector(".vortex07-rep-action-btn") ||
      header.querySelector(".vortex07-rep-inline-widget");
    if (widget?.dataset.vortex07UserId) {
      return safeNumber(widget.dataset.vortex07UserId);
    }

    return null;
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
        if (href && !href.includes("/profile") && !/\/users\/\d+/i.test(href)) {
          continue;
        }
        const id = extractUserIdFromHref(href);
        if (id !== null) return id;
      }
    }

    return null;
  }

  function isOwnProfile(userId) {
    const actorId = getLoggedInUserIdFromNav();
    const targetId = safeNumber(userId);
    return actorId !== null && targetId !== null && actorId === targetId;
  }

  function normalizeStatus(data) {
    const liked = Boolean(data?.liked) || data?.myVote === "up";
    return {
      count: Math.max(0, Number(data?.count) || 0),
      myVote: liked ? "up" : null,
      liked,
    };
  }

  /** Read-only cache for display if the network blips — never used to invent writes. */
  async function cacheStatus(userId, status) {
    try {
      const data = await Ext.storageGet("local", { [CACHE_KEY]: {} });
      const cache =
        data[CACHE_KEY] && typeof data[CACHE_KEY] === "object"
          ? data[CACHE_KEY]
          : {};
      cache[String(userId)] = {
        count: status.count,
        liked: Boolean(status.liked),
        at: Date.now(),
      };
      await Ext.storageSet("local", { [CACHE_KEY]: cache });
    } catch {
      /* ignore */
    }
  }

  async function readCachedStatus(userId) {
    try {
      const data = await Ext.storageGet("local", { [CACHE_KEY]: {} });
      const row = data[CACHE_KEY]?.[String(userId)];
      if (!row || typeof row !== "object") return null;
      if (Date.now() - Number(row.at || 0) > 120_000) return null;
      return normalizeStatus(row);
    } catch {
      return null;
    }
  }

  async function loadMyLikes() {
    if (myLikesMemo) return myLikesMemo;
    try {
      const data = await Ext.storageGet("local", { [MY_LIKES_KEY]: {} });
      const raw =
        data[MY_LIKES_KEY] && typeof data[MY_LIKES_KEY] === "object"
          ? data[MY_LIKES_KEY]
          : {};
      myLikesMemo = new Set(
        Object.keys(raw).filter((k) => raw[k] === true),
      );
    } catch {
      myLikesMemo = new Set();
    }
    return myLikesMemo;
  }

  async function setMyLikeLocal(userId, liked) {
    const id = String(userId);
    const set = await loadMyLikes();
    if (liked) set.add(id);
    else set.delete(id);
    myLikesMemo = set;
    try {
      const data = await Ext.storageGet("local", { [MY_LIKES_KEY]: {} });
      const raw =
        data[MY_LIKES_KEY] && typeof data[MY_LIKES_KEY] === "object"
          ? { ...data[MY_LIKES_KEY] }
          : {};
      if (liked) raw[id] = true;
      else delete raw[id];
      await Ext.storageSet("local", { [MY_LIKES_KEY]: raw });
    } catch {
      /* ignore */
    }
  }

  async function mergeLocalLiked(userId, status) {
    const set = await loadMyLikes();
    const localLiked = set.has(String(userId));
    if (status.liked) {
      if (!localLiked) void setMyLikeLocal(userId, true);
      return status;
    }
    if (localLiked) {
      return {
        ...status,
        liked: true,
        myVote: "up",
      };
    }
    return status;
  }

  async function apiGetLike(targetId) {
    return Api.api(`/v1/likes/${targetId}`, { method: "GET" });
  }

  async function apiSetLike(targetId, liked) {
    if (Api?.apiAuth) {
      return Api.apiAuth(`/v1/likes/${targetId}`, {
        method: "POST",
        body: { liked: Boolean(liked), action: liked ? "like" : "unlike" },
      });
    }
    const err = new Error("Log in to like profiles.");
    err.status = 401;
    throw err;
  }

  async function setLike(userId, liked) {
    const numericId = safeNumber(userId);
    if (numericId === null) return { ok: false, reason: "bad-id" };
    if (isOwnProfile(numericId)) return { ok: false, reason: "self" };

    const me = Api?.resolveWriteMe
      ? await Api.resolveWriteMe().catch(() => null)
      : null;
    if (!me?.id && getLoggedInUserIdFromNav() === null) {
      return { ok: false, reason: "not-logged-in" };
    }

    try {
      const data = await apiSetLike(numericId, liked);
      if (!data || data.ok === false) {
        return {
          ok: false,
          reason: data?.error || data?.reason || "api-error",
        };
      }
      const status = { ok: true, ...normalizeStatus(data) };
      await setMyLikeLocal(numericId, status.liked);
      await cacheStatus(numericId, status);
      return status;
    } catch (err) {
      return {
        ok: false,
        reason:
          err?.data?.error ||
          err?.data?.reason ||
          err?.message ||
          "api-error",
      };
    }
  }

  async function fetchStatus(userId) {
    // Warm session (page /me → SW jar → API cache) before personalized GET.
    try {
      await Api?.resolveWriteMe?.();
    } catch {
      /* ignore */
    }

    try {
      const data = await apiGetLike(userId);
      const status = await mergeLocalLiked(userId, normalizeStatus(data));
      await cacheStatus(userId, status);
      return status;
    } catch {
      try {
        const pub = await Api.api(`/v1/likes/${userId}`, { method: "GET" });
        return mergeLocalLiked(
          userId,
          normalizeStatus({ ...pub, liked: false, myVote: null }),
        );
      } catch {
        const cached = await readCachedStatus(userId);
        if (cached) return mergeLocalLiked(userId, cached);
        return mergeLocalLiked(userId, {
          count: 0,
          myVote: null,
          liked: false,
        });
      }
    }
  }

  function paintWidget(panel, status) {
    const countEl = panel.querySelector(".vortex07-rep-count");
    const btn =
      panel.matches?.(".vortex07-rep-action-btn")
        ? panel
        : panel.querySelector(".vortex07-rep-action-btn") ||
          panel.querySelector(".vortex07-rep-thumb-btn");
    const count = Math.max(0, Number(status.count) || 0);
    const liked = Boolean(status.liked) || status.myVote === "up";
    const busy = Boolean(status.busy);
    const locked = Boolean(status.own);
    const err = safeString(status.error);

    if (countEl) countEl.textContent = String(count);

    if (btn) {
      btn.classList.toggle("is-on", liked);
      btn.disabled = busy || locked;
      btn.title = locked
        ? "Nice try — can't +1 yourself"
        : err
          ? err
          : liked
            ? "Take your +1 back"
            : "Give this player a +1!";
      btn.setAttribute("aria-label", btn.title);
      btn.setAttribute("aria-pressed", String(liked));
    }

    panel.dataset.myVote = liked ? "up" : "";
    panel.dataset.count = String(count);
  }

  async function refreshWidget(panel, userId) {
    const status = await fetchStatus(userId);
    paintWidget(panel, { ...status, own: isOwnProfile(userId) });
  }

  async function handleClick(panel, userId) {
    if (isOwnProfile(userId)) return;
    const id = safeNumber(userId);
    if (id === null) return;
    if (inFlight.has(id)) return;

    const previous = {
      count: Number(panel.dataset.count) || 0,
      myVote: panel.dataset.myVote === "up" ? "up" : null,
      liked: panel.dataset.myVote === "up",
      own: false,
    };

    const wantLiked = !previous.liked;
    inFlight.add(id);
    paintWidget(panel, {
      ...previous,
      liked: wantLiked,
      myVote: wantLiked ? "up" : null,
      busy: true,
    });

    const result = await setLike(id, wantLiked);
    inFlight.delete(id);

    if (!result.ok) {
      paintWidget(panel, {
        ...previous,
        busy: false,
        error: (() => {
          if (result.reason === "not-logged-in") {
            return "Log in first, then +1 'em";
          }
          if (result.reason === "rate-limited") {
            return "Whoa — slow down, turbo";
          }
          if (result.reason === "self") {
            return "Nice try — can't +1 yourself";
          }
          if (
            result.reason === "bad-session" ||
            result.reason === "session-required" ||
            result.reason === "bad-proof"
          ) {
            return "Session went poof — refresh the page";
          }
          return "Whoops — +1 didn't stick. Try again!";
        })(),
      });
      void refreshWidget(panel, id);
      return;
    }

    paintWidget(panel, {
      count: result.count,
      myVote: result.myVote,
      liked: result.liked,
      busy: false,
      own: false,
    });
  }

  function isProfileRoute() {
    return /\/users\/\d+/i.test(safeString(window.location.pathname));
  }

  function findProfileHeader() {
    return (
      document.querySelector("#Body .profile-header") ||
      document.querySelector(".profile-header")
    );
  }

  function ensureActionHost(header) {
    if (!header) return null;
    let actions =
      header.querySelector(".profile-actions") ||
      document.querySelector("#Body .profile-actions");
    if (actions) return actions;

    const stats =
      header.querySelector(".profile-stats") ||
      document.querySelector("#Body .profile-stats");
    const username =
      header.querySelector(".profile-username") ||
      header.querySelector("h1, h2");
    const anchor = stats || username;
    if (!anchor) return null;

    actions = document.createElement("div");
    actions.className = "profile-actions vortex07-rep-actions-host";
    anchor.after(actions);
    return actions;
  }

  function injectReputationWidget() {
    const userId = getProfileUserIdFromPage();
    if (userId === null) return false;

    const header = findProfileHeader();
    const host = ensureActionHost(header);
    if (!host) return false;

    // Drop legacy inline widget if present
    document
      .querySelectorAll(".vortex07-rep-inline-widget")
      .forEach((el) => el.remove());

    let btn =
      host.querySelector(".vortex07-rep-action-btn") ||
      header?.querySelector(".vortex07-rep-action-btn") ||
      document.querySelector(".vortex07-rep-action-btn");

    if (btn && btn.parentElement !== host) {
      host.appendChild(btn);
    }

    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rbx-2007-btn vortex07-rep-action-btn";
      btn.dataset.vortex07UserId = String(userId);
      btn.setAttribute("aria-live", "polite");
      btn.innerHTML = `${repThumbUpSvg(14)}<span class="vortex07-rep-count">0</span>`;
      btn.title = "Give this player a +1!";
      btn.addEventListener("click", () => {
        const id = safeNumber(btn.dataset.vortex07UserId);
        if (id === null) return;
        handleClick(btn, id);
      });
      host.appendChild(btn);
      lastPanelUserId = userId;
      btn.dataset.vortex07FetchedAt = String(Date.now());
      // Paint from cache immediately so a prior like shows filled before network.
      void readCachedStatus(userId).then((cached) => {
        if (!cached) return;
        if (btn.dataset.vortex07UserId !== String(userId)) return;
        paintWidget(btn, { ...cached, own: isOwnProfile(userId) });
      });
      refreshWidget(btn, userId);
      return true;
    }

    if (btn.dataset.vortex07UserId !== String(userId)) {
      btn.dataset.vortex07UserId = String(userId);
      lastPanelUserId = null;
    }

    // Drop legacy "Rep" label — thumb + count only.
    btn.querySelectorAll(".vortex07-rep-label").forEach((el) => el.remove());
    if (!btn.querySelector(".vortex07-rep-count")) {
      btn.innerHTML = `${repThumbUpSvg(14)}<span class="vortex07-rep-count">0</span>`;
    } else if (!btn.querySelector(".vortex07-rep-svg")) {
      const count = btn.querySelector(".vortex07-rep-count");
      btn.innerHTML = `${repThumbUpSvg(14)}`;
      if (count) btn.appendChild(count);
    }

    const fetchedAt = Number(btn.dataset.vortex07FetchedAt) || 0;
    const stale = Date.now() - fetchedAt > 8_000;
    if (lastPanelUserId !== userId || stale) {
      lastPanelUserId = userId;
      btn.dataset.vortex07FetchedAt = String(Date.now());
      void readCachedStatus(userId).then((cached) => {
        if (!cached) return;
        if (btn.dataset.vortex07UserId !== String(userId)) return;
        paintWidget(btn, { ...cached, own: isOwnProfile(userId) });
      });
      refreshWidget(btn, userId);
    }

    return true;
  }

  function clearRetry() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    retryAttempts = 0;
  }

  function scheduleRetry() {
    if (!isProfileRoute()) {
      clearRetry();
      return;
    }
    if (retryAttempts >= 24) {
      clearRetry();
      return;
    }
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      retryAttempts += 1;
      if (injectReputationWidget()) {
        clearRetry();
        return;
      }
      scheduleRetry();
    }, 120);
  }

  function enhance() {
    if (!isProfileRoute()) {
      lastPanelUserId = null;
      clearRetry();
      return;
    }

    // Prime SW cookie jar + API session cache ASAP (liked fill depends on it).
    try {
      void Api?.getMe?.();
    } catch {
      /* ignore */
    }

    if (injectReputationWidget()) {
      clearRetry();
      return;
    }

    scheduleRetry();
  }

  function scheduleEnhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance();
    }, 40);
  }

  global.Vortex07Reputation = {
    enhance,
    scheduleEnhance,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Mutual friends — intersection of your friends and theirs.
 * Profile stats count + Social tab (before Requests).
 * Uses /api/friends when available; falls back to scraping social HTML.
 */
(function initVortex07Mutuals(global) {
  const Api = global.Vortex07Api;
  const CACHE_TTL_MS = 5 * 60 * 1000;
  const CACHE_KEY = "vortex07FriendsCache_v2";

  /** @type {Map<string, { at: number, friends: Friend[] }>} */
  const memCache = new Map();
  let enhanceTimer = null;
  let retryTimer = null;
  let retryAttempts = 0;
  let lastProfileId = null;
  let inflight = null;

  /**
   * @typedef {{ id: number, name: string, avatar: string }} Friend
   */

  function safeString(value) {
    return String(value ?? "");
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 ? n : null;
  }

  function escapeHtml(value) {
    return safeString(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getProfileUserId() {
    const parts = safeString(window.location.pathname)
      .split("/")
      .filter(Boolean);
    if (parts[0] === "users" && parts[1]) return safeNumber(parts[1]);
    const q = new URLSearchParams(window.location.search);
    return (
      safeNumber(q.get("user")) ??
      safeNumber(q.get("userId")) ??
      safeNumber(q.get("id"))
    );
  }

  function isProfileRoute() {
    return /\/users\/\d+/i.test(safeString(window.location.pathname));
  }

  function isSocialRoute() {
    const p = safeString(window.location.pathname);
    return /^\/social\/?$/i.test(p) || /\/users\/\d+\/social/i.test(p);
  }

  function isMutualsRoute() {
    return isProfileRoute() || isSocialRoute();
  }

  async function getMeId() {
    try {
      if (Api?.resolveWriteMe) {
        const me = await Api.resolveWriteMe();
        const id = safeNumber(me?.id);
        if (id !== null) return id;
      }
      if (Api?.getMe) {
        const me = await Api.getMe();
        const id = safeNumber(me?.id ?? me?.user_id ?? me?.userId);
        if (id !== null) return id;
      }
    } catch {
      /* ignore */
    }

    const selectors = [
      ".navbar #my-profile-btn",
      "a#my-profile-btn",
      '[data-vortex07-nav="profile"][href*="/users/"]',
      'a[href*="/users/"][href*="/profile"]',
    ];
    for (const sel of selectors) {
      for (const link of document.querySelectorAll(sel)) {
        const m = safeString(link.getAttribute("href")).match(
          /\/users\/(\d+)/i,
        );
        if (m) return safeNumber(m[1]);
      }
    }
    return null;
  }

  function extractIdFromItem(item) {
    if (typeof item === "number") return safeNumber(item);
    if (typeof item === "string" && /^\d+$/.test(item.trim())) {
      return safeNumber(item.trim());
    }
    if (!item || typeof item !== "object") return null;
    return (
      safeNumber(item.id) ??
      safeNumber(item.userId) ??
      safeNumber(item.user_id) ??
      safeNumber(item.friendId) ??
      safeNumber(item.friend_id)
    );
  }

  function extractNameFromItem(item, id) {
    if (!item || typeof item !== "object") return "User " + id;
    const name = safeString(
      item.username ||
        item.display_name ||
        item.displayName ||
        item.name ||
        item.user?.username ||
        "",
    )
      .replace(/\s+/g, " ")
      .trim();
    return name || "User " + id;
  }

  function extractAvatarFromItem(item) {
    if (!item || typeof item !== "object") return "";
    return safeString(
      item.avatar ||
        item.avatarUrl ||
        item.avatar_url ||
        item.thumbnail ||
        item.image ||
        item.user?.avatar ||
        "",
    ).trim();
  }

  function friendsFromPayload(data) {
    /** @type {Friend[]} */
    const out = [];
    const seen = new Set();
    const lists = [];
    if (Array.isArray(data)) lists.push(data);
    else if (data && typeof data === "object") {
      for (const key of [
        "friends",
        "data",
        "items",
        "users",
        "results",
        "list",
        "rows",
      ]) {
        if (Array.isArray(data[key])) lists.push(data[key]);
      }
    }
    for (const list of lists) {
      for (const item of list) {
        const id = extractIdFromItem(item);
        if (id === null || seen.has(id)) continue;
        seen.add(id);
        out.push({
          id,
          name: extractNameFromItem(item, id),
          avatar: extractAvatarFromItem(item),
        });
      }
    }
    return out;
  }

  function friendsFromHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return friendsFromDocument(doc);
  }

  function friendsFromDocument(root) {
    /** @type {Friend[]} */
    const out = [];
    const seen = new Set();
    const nodes = root.querySelectorAll(
      ".friend-card, .user-card, a[href*='/users/']",
    );
    nodes.forEach((el) => {
      const href =
        el.getAttribute("href") ||
        el.querySelector?.("a[href*='/users/']")?.getAttribute("href") ||
        "";
      const m = safeString(href).match(/\/users\/(\d+)/i);
      const id = m ? safeNumber(m[1]) : null;
      if (id === null || seen.has(id)) return;
      seen.add(id);
      const name = safeString(
        el.querySelector?.(".friend-name, .user-card-name, .username")
          ?.textContent ||
          el.getAttribute?.("title") ||
          "",
      )
        .replace(/\s+/g, " ")
        .trim();
      const avatar = safeString(
        el.querySelector?.("img")?.getAttribute("src") || "",
      );
      out.push({
        id,
        name: name || "User " + id,
        avatar,
      });
    });
    return out;
  }

  const FETCH_TIMEOUT_MS = 5_000;

  async function fetchJson(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        credentials: "include",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      try {
        return await res.json();
      } catch {
        return null;
      }
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchText(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        credentials: "include",
        headers: { Accept: "text/html" },
        cache: "no-store",
        signal: ctrl.signal,
      });
      if (!res.ok) return "";
      return await res.text();
    } catch {
      return "";
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadFriends(userId) {
    const id = safeNumber(userId);
    if (id === null) return [];

    const key = String(id);
    const hit = memCache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.friends;

    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const entry = parsed?.[key];
        if (
          entry?.at &&
          Date.now() - entry.at < CACHE_TTL_MS &&
          Array.isArray(entry.friends)
        ) {
          memCache.set(key, entry);
          return entry.friends;
        }
      }
    } catch {
      /* ignore */
    }

    /** @type {Friend[]} */
    let friends = [];
    const meId = await getMeId();

    // /api/friends = YOUR list only (query params are ignored — do not use for others).
    // /api/friends/{id} = that user's friends.
    const apiUrls =
      meId !== null && meId === id
        ? ["/api/friends"]
        : [`/api/friends/${id}`];

    for (const url of apiUrls) {
      const data = await fetchJson(url);
      const list = friendsFromPayload(data);
      if (list.length) {
        friends = list;
        break;
      }
    }

    if (!friends.length) {
      for (const url of [
        `/social?user=${id}&tab=friends`,
        `/users/${id}/profile`,
      ]) {
        const html = await fetchText(url);
        if (!html) continue;
        const list = friendsFromHtml(html);
        if (list.length) {
          friends = list;
          break;
        }
      }
    }

    if (!friends.length && getProfileUserId() === id) {
      friends = friendsFromDocument(document);
    }

    const entry = { at: Date.now(), friends };
    memCache.set(key, entry);
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      const store = raw ? JSON.parse(raw) : {};
      store[key] = entry;
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(store));
    } catch {
      /* ignore quota */
    }
    return friends;
  }

  async function computeMutuals(profileId) {
    const meId = await getMeId();
    const targetId = safeNumber(profileId);
    if (meId === null || targetId === null) {
      return { meId, targetId, mutuals: [], error: "login" };
    }
    if (meId === targetId) {
      return { meId, targetId, mutuals: [], error: "self" };
    }

    const [mine, theirs] = await Promise.all([
      loadFriends(meId),
      loadFriends(targetId),
    ]);
    const mySet = new Set(mine.map((f) => f.id));
    const byId = new Map();
    mine.forEach((f) => byId.set(f.id, f));
    theirs.forEach((f) => {
      if (!byId.has(f.id)) byId.set(f.id, f);
    });

    const mutuals = theirs
      .filter((f) => mySet.has(f.id) && f.id !== meId && f.id !== targetId)
      .map((f) => byId.get(f.id) || f);

    return { meId, targetId, mutuals, error: null };
  }

  function findProfileStats() {
    return (
      document.querySelector(".profile-header .profile-stats") ||
      document.querySelector(".profile-stats")
    );
  }

  function findFollowingStat(stats) {
    if (!stats) return null;
    const links = [...stats.querySelectorAll("a, .profile-stat")];
    return (
      links.find((el) => /following/i.test(el.textContent || "")) ||
      links[links.length - 1] ||
      null
    );
  }

  function socialHrefFor(userId) {
    const id = safeNumber(userId);
    if (id === null) return "/social";
    return `/social?user=${id}&tab=friends#vortex07-mutuals`;
  }

  function removeMutualsUi() {
    document
      .querySelectorAll(
        "a.vortex07-mutuals-stat, .vortex07-mutuals-tab, .vortex07-mutuals-panel",
      )
      .forEach((el) => el.remove());
    document.querySelectorAll(".vortex07-mutuals-hide").forEach((el) => {
      el.classList.remove("vortex07-mutuals-hide");
    });
  }

  function isOwnSocialHub(meId) {
    if (!isSocialRoute()) return false;
    const qUser =
      safeNumber(new URLSearchParams(window.location.search).get("user")) ??
      safeNumber(new URLSearchParams(window.location.search).get("userId"));
    // Bare /social (no ?user=) is always your hub
    if (qUser === null) return true;
    return meId !== null && qUser === meId;
  }

  function isOwnContext(meId, targetId) {
    if (meId === null) return false;
    if (targetId !== null && targetId === meId) return true;
    if (isOwnSocialHub(meId)) return true;
    return false;
  }

  function ensureStatsLink(profileId, count) {
    const stats = findProfileStats();
    if (!stats) return false;

    let link = stats.querySelector("a.vortex07-mutuals-stat");
    if (!link) {
      link = document.createElement("a");
      link.className = "profile-stat vortex07-mutuals-stat";
      link.href = socialHrefFor(profileId);
      const after = findFollowingStat(stats);
      const sep = stats.querySelector(".vortex07-profile-stat-sep");
      if (after?.nextSibling) {
        stats.insertBefore(link, after.nextSibling);
      } else if (sep) {
        stats.insertBefore(link, sep);
      } else {
        stats.appendChild(link);
      }
    }

    link.href = socialHrefFor(profileId);
    link.dataset.count = String(count);
    link.innerHTML = `<strong>${escapeHtml(count)}</strong> Mutuals`;
    link.title =
      "Friends you both know";
    return true;
  }

  function findSocialRoot() {
    const tabBar = document.querySelector(".tab-bar");
    if (tabBar) {
      const tabs = findTabButtons(tabBar);
      if (tabs.length >= 3) {
        return (
          tabBar.closest(".page, .wrap, main, section, .card") ||
          tabBar.parentElement ||
          tabBar
        );
      }
    }

    const headings = [
      ...document.querySelectorAll(
        "h1, h2, h3, h4, .section-header, .section-title, .page-title",
      ),
    ];
    const socialHead = headings.find((h) =>
      /^social$/i.test(safeString(h.textContent).trim()),
    );
    if (socialHead) {
      return (
        socialHead.closest(
          "section, .card, .panel, .wrap, .page, .profile-section, .social-section, div",
        ) || socialHead.parentElement
      );
    }
    return null;
  }

  function findTabButtons(root) {
    if (!root) return [];
    const scope = root.classList?.contains("tab-bar")
      ? root
      : root.querySelector?.(".tab-bar") || root;
    return [...scope.querySelectorAll("button.tab-btn, button, a.tab-btn")].filter(
      (el) => {
        const t = safeString(el.textContent).replace(/\s+/g, " ").trim();
        return /^(friends|followers|following|requests|mutuals)$/i.test(
          t.replace(/\d+/g, "").trim(),
        );
      },
    );
  }

  function findRequestsTab(tabs) {
    return tabs.find((el) =>
      /^requests$/i.test(safeString(el.textContent).replace(/\d+/g, "").trim()),
    );
  }

  function findFollowingTab(tabs) {
    return tabs.find((el) =>
      /^following$/i.test(safeString(el.textContent).trim()),
    );
  }

  function getTabLabel(el) {
    return safeString(el.textContent).replace(/\s+/g, " ").trim();
  }

  function ensureMutualsTab(root) {
    if (!root) return null;
    const tabBar = root.querySelector?.(".tab-bar") || root;
    const tabs = findTabButtons(tabBar);
    if (!tabs.length) return null;

    let mutualTab = tabs.find((el) =>
      /^mutuals$/i.test(getTabLabel(el).replace(/\d+/g, "").trim()),
    );
    if (mutualTab) return mutualTab;

    const sample = tabs[0];
    mutualTab = document.createElement("button");
    mutualTab.type = "button";
    mutualTab.className = sample.className
      .split(/\s+/)
      .filter((c) => c && c !== "active" && c !== "is-active")
      .join(" ");
    if (!/\btab-btn\b/.test(mutualTab.className)) {
      mutualTab.className = (mutualTab.className + " tab-btn").trim();
    }
    mutualTab.textContent = "Mutuals";
    mutualTab.classList.add("vortex07-mutuals-tab");
    mutualTab.dataset.vortex07MutualsTab = "1";

    const requests = findRequestsTab(tabs);
    const following = findFollowingTab(tabs);
    if (requests?.parentElement) {
      requests.parentElement.insertBefore(mutualTab, requests);
    } else if (following?.parentElement) {
      following.parentElement.insertBefore(mutualTab, following.nextSibling);
    } else {
      tabBar.appendChild(mutualTab);
    }
    return mutualTab;
  }

  function ensureMutualsPanel(root) {
    let panel = document.querySelector(".vortex07-mutuals-panel");
    if (panel && root.contains(panel)) return panel;
    if (panel && !root.contains(panel)) panel.remove();

    panel = document.createElement("div");
    panel.className = "vortex07-mutuals-panel";
    panel.hidden = true;
    panel.innerHTML = `
      <div class="vortex07-mutuals-status">Loading mutuals…</div>
      <div class="vortex07-mutuals-grid" data-vortex07-mutuals-grid></div>
    `;

    const tabBar = root.querySelector?.(".tab-bar");
    if (tabBar?.parentElement) {
      tabBar.parentElement.insertBefore(panel, tabBar.nextSibling);
    } else {
      root.appendChild(panel);
    }
    return panel;
  }

  function setNativePanelsVisible(root, show) {
    root.querySelectorAll(".vortex07-mutuals-hide").forEach((el) => {
      el.classList.remove("vortex07-mutuals-hide");
    });
    if (show) return;

    const panel = root.querySelector(".vortex07-mutuals-panel");
    [...root.children].forEach((child) => {
      if (child === panel) return;
      if (child.contains?.(panel)) return;
      // Don't hide the header / tab row
      if (findTabButtons(child).length) return;
      if (/^social$/i.test(safeString(child.textContent).trim().slice(0, 12))) {
        return;
      }
      // Hide list / empty-state siblings when Mutuals is active
      if (
        child.matches?.(
          ".friends-row, .friends-grid, .user-list, .followers-list, .following-list, .empty, p, ul, .list",
        ) ||
        /not (following|friends|followers)|no (friends|followers|requests)/i.test(
          safeString(child.textContent),
        )
      ) {
        child.classList.add("vortex07-mutuals-hide");
      }
    });

    // Also hide obvious list containers that aren't our panel
    root
      .querySelectorAll(
        ".friends-row, .friends-grid, .user-card, .friend-card, .followers-list, .following-list",
      )
      .forEach((el) => {
        if (el.closest(".vortex07-mutuals-panel")) return;
        el.classList.add("vortex07-mutuals-hide");
      });
  }

  /** @type {Map<number, string>} */
  const avatarCache = new Map();

  async function fetchAvatars(ids) {
    const need = [
      ...new Set(ids.map((id) => safeNumber(id)).filter((id) => id !== null)),
    ].filter((id) => !avatarCache.has(id));
    if (!need.length) return;
    try {
      const res = await fetch(
        `/api/users/avatar-pictures?ids=${need.join(",")}`,
        { credentials: "include", cache: "default" },
      );
      if (!res.ok) return;
      const map = await res.json();
      if (!map || typeof map !== "object") return;
      need.forEach((id) => {
        const src = map[id] ?? map[String(id)];
        if (typeof src === "string" && src.trim()) {
          avatarCache.set(id, src.trim());
        }
      });
    } catch {
      /* ignore */
    }
  }

  async function renderMutualsPanel(panel, result) {
    const status = panel.querySelector(".vortex07-mutuals-status");
    const grid = panel.querySelector("[data-vortex07-mutuals-grid]");
    if (!status || !grid) return;

    if (result.error === "login") {
      status.textContent = "Log in to see mutual friends.";
      grid.innerHTML = "";
      return;
    }
    if (result.error === "self") {
      status.textContent =
        "Mutuals are friends you share with someone else — open another profile.";
      grid.innerHTML = "";
      return;
    }

    const list = result.mutuals || [];
    if (!list.length) {
      status.textContent = "No mutual friends.";
      grid.innerHTML = "";
      return;
    }

    status.textContent =
      list.length + " mutual friend" + (list.length === 1 ? "" : "s");
    grid.innerHTML = `<div class="vortex07-mutuals-loading">Loading avatars…</div>`;

    await fetchAvatars(list.map((f) => f.id));

    grid.innerHTML = list
      .map((f) => {
        const href = `/users/${escapeHtml(f.id)}/profile`;
        const src = f.avatar || avatarCache.get(f.id) || "";
        const av = src
          ? `<img class="vortex07-mutuals-img" src="${escapeHtml(src)}" alt="" width="64" height="64" loading="lazy" decoding="async" data-uid="${escapeHtml(f.id)}" />`
          : `<span class="vortex07-mutuals-ph" aria-hidden="true"></span>`;
        return `
          <a class="vortex07-mutuals-card friend-card" href="${href}">
            <span class="vortex07-mutuals-av">${av}</span>
            <span class="vortex07-mutuals-name friend-name">${escapeHtml(f.name)}</span>
          </a>`;
      })
      .join("");
  }

  function findPageTitle() {
    return (
      document.querySelector("#page-title") ||
      document.querySelector("h1.page-title") ||
      document.querySelector("h1")
    );
  }

  function rememberSocialOwnerName() {
    const title = findPageTitle();
    if (!title) return "";
    if (title.dataset.vortex07Owner) return title.dataset.vortex07Owner;
    const text = safeString(title.textContent).trim();
    const m = text.match(
      /^(.+?)'s\s+(Friends|Followers|Following|Mutuals|Requests)\s*$/i,
    );
    if (m) {
      title.dataset.vortex07Owner = m[1];
      return m[1];
    }
    return "";
  }

  function setSocialPageTitle(section) {
    const title = findPageTitle();
    if (!title) return;
    const owner = rememberSocialOwnerName();
    const label = safeString(section).replace(/\s+/g, " ").trim() || "Friends";
    if (!owner) {
      // Still try a sensible fallback
      title.textContent = label;
      return;
    }
    title.textContent = owner + "'s " + label;
  }

  async function activateMutualsTab(root, mutualTab, panel, result) {
    const tabs = findTabButtons(root);
    tabs.forEach((tab) => {
      tab.classList.toggle("active", tab === mutualTab);
      tab.classList.toggle("is-active", tab === mutualTab);
      if (tab === mutualTab) {
        tab.setAttribute("aria-selected", "true");
      } else {
        tab.removeAttribute("aria-selected");
      }
    });
    rememberSocialOwnerName();
    setSocialPageTitle("Mutuals");
    panel.hidden = false;
    setNativePanelsVisible(root, false);
    await renderMutualsPanel(panel, result);
  }

  function deactivateMutualsTab(root, panel, nextSection) {
    if (panel) panel.hidden = true;
    setNativePanelsVisible(root, true);
    root.querySelectorAll(".vortex07-mutuals-tab").forEach((tab) => {
      tab.classList.remove("active", "is-active");
      tab.removeAttribute("aria-selected");
    });
    if (nextSection) setSocialPageTitle(nextSection);
  }

  function bindMutualsTab(root, mutualTab, panel, result) {
    if (mutualTab.dataset.bound === "1") {
      mutualTab._vortex07MutualsResult = result;
      return;
    }
    mutualTab.dataset.bound = "1";
    rememberSocialOwnerName();

    mutualTab.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const latest = mutualTab._vortex07MutualsResult || result;
      void activateMutualsTab(root, mutualTab, panel, latest);
    });

    // When other tabs are clicked, hide our panel + retitle to that tab
    findTabButtons(root).forEach((tab) => {
      if (tab === mutualTab) return;
      if (tab.dataset.vortex07NativeBound === "1") return;
      tab.dataset.vortex07NativeBound = "1";
      tab.addEventListener(
        "click",
        () => {
          const label = getTabLabel(tab).replace(/\d+/g, "").trim() || "Friends";
          deactivateMutualsTab(root, panel, label);
        },
        true,
      );
    });
  }

  async function enhanceSocial(profileId, result) {
    const root = findSocialRoot();
    if (!root) return false;

    const mutualTab = ensureMutualsTab(root);
    const panel = ensureMutualsPanel(root);
    if (!mutualTab || !panel) return false;

    mutualTab._vortex07MutualsResult = result;
    bindMutualsTab(root, mutualTab, panel, result);

    if (
      /vortex07-mutuals/i.test(window.location.hash) ||
      mutualTab.classList.contains("active")
    ) {
      void activateMutualsTab(root, mutualTab, panel, result);
    }
    return true;
  }

  async function enhanceOnce() {
    if (!isMutualsRoute()) {
      lastProfileId = null;
      retryAttempts = 0;
      removeMutualsUi();
      return;
    }

    const meId = await getMeId();
    const profileId =
      getProfileUserId() ??
      safeNumber(new URLSearchParams(window.location.search).get("user")) ??
      safeNumber(new URLSearchParams(window.location.search).get("userId"));

    // Never show on your own profile or your own /social hub
    if (isOwnContext(meId, profileId)) {
      removeMutualsUi();
      retryAttempts = 0;
      return;
    }

    // Need another person's id (profile page or /social?user=OTHER)
    const targetId = profileId;
    if (targetId === null) {
      removeMutualsUi();
      return;
    }

    const statsReady = Boolean(findProfileStats());
    const socialReady = Boolean(findSocialRoot());
    if (!statsReady && !socialReady) {
      if (retryAttempts < 25) {
        retryAttempts += 1;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void enhanceOnce();
        }, 200);
      }
      return;
    }
    retryAttempts = 0;

    if (inflight) {
      await inflight;
    }

    inflight = (async () => {
      const result = await computeMutuals(targetId);
      lastProfileId = targetId;

      // Bail if we somehow resolved self mid-flight
      if (result.error === "self" || isOwnContext(meId, targetId)) {
        removeMutualsUi();
        return;
      }

      const count = result.mutuals.length;

      if (statsReady) {
        ensureStatsLink(targetId, count);
      }

      if (socialReady || isSocialRoute()) {
        await enhanceSocial(targetId, result);
      }
    })();

    try {
      await inflight;
    } finally {
      inflight = null;
    }
  }

  function enhance() {
    if (!isMutualsRoute()) return;
    void enhanceOnce();
  }

  function scheduleEnhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance();
    }, 60);
  }

  /** @type {{ at: number, ids: Set<number> } | null} */
  let myFriendIdsCache = null;

  /** Your own friend id set — cached alongside loadFriends' own TTL cache. */
  async function getMyFriendIds({ force = false } = {}) {
    if (
      !force &&
      myFriendIdsCache &&
      Date.now() - myFriendIdsCache.at < CACHE_TTL_MS
    ) {
      return myFriendIdsCache.ids;
    }
    const meId = await getMeId();
    if (meId === null) return new Set();
    const friends = await loadFriends(meId);
    const ids = new Set(friends.map((f) => f.id));
    myFriendIdsCache = { at: Date.now(), ids };
    return ids;
  }

  async function isFriend(userId) {
    const id = safeNumber(userId);
    if (id === null) return false;
    const ids = await getMyFriendIds();
    return ids.has(id);
  }

  /** Cache-only, network-free — returns null when nothing's cached yet. */
  function getMyFriendIdsCached() {
    if (myFriendIdsCache && Date.now() - myFriendIdsCache.at < CACHE_TTL_MS) {
      return myFriendIdsCache.ids;
    }
    return null;
  }

  global.Vortex07Mutuals = {
    enhance,
    scheduleEnhance,
    isFriend,
    getMyFriendIds,
    getMyFriendIdsCached,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
