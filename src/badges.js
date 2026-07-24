/**
 * Swap site staff/mod/boost icons for Vortex07 badge PNGs.
 * Folder: assets/badges/{staff,boost,owner}.png — mod uses staff.
 * Owner crown is forced for user id 1 (TheHaloDeveloper).
 */
(function initVortex07Badges(global) {
  const Ext = global.Vortex07Ext;

  const BADGE_SIZE = 20;
  const BADGE_SIZE_PROFILE = 32;
  const BADGE_SIZE_FRIEND = 18;

  const ASSETS = {
    owner: "assets/badges/owner.png",
    staff: "assets/badges/staff.png",
    moderator: "assets/badges/staff.png",
    booster: "assets/badges/boost.png",
  };

  /** Site owner — always gets the crown (playvortex user id 1). */
  const OWNER_IDS = new Set([1]);

  const STAFF_SEL =
    ".staff-badge-icon:not(.vortex07-retro-badge-wrap), .profile-badges .fa-shield-halved, i.fa-shield-halved";
  const MOD_SEL =
    ".moderator-badge-icon:not(.vortex07-retro-badge-wrap), .profile-badges .fa-gavel, i.fa-gavel";
  const BOOST_SEL =
    "svg.boost-badge-icon, .boost-badge-icon:not(.vortex07-retro-badge-wrap), svg.profile-badge-icon[title='Server Booster']";

  let enhanceTimer = null;
  let observer = null;
  let lastHydratedUserId = null;
  let hydrateToken = 0;

  function assetUrl(path) {
    const url = Ext?.getURL?.(path) || "";
    // Bust cached hi-res soft scales after switching to crisp 64px masters
    return url ? url + (url.includes("?") ? "&" : "?") + "v=64crisp" : "";
  }

  function safeNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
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

  function resolveSize(host) {
    if (!host) return BADGE_SIZE;
    if (host.closest?.(".profile-username, .profile-header")) {
      return BADGE_SIZE_PROFILE;
    }
    if (
      host.closest?.(
        ".friend-name, .user-card-name, .friends-row, .friends-grid",
      )
    ) {
      return BADGE_SIZE_FRIEND;
    }
    return BADGE_SIZE;
  }

  function applySize(wrap, size) {
    if (!wrap || !size) return;
    wrap.style.width = size + "px";
    wrap.style.height = size + "px";
    const img = wrap.querySelector(".vortex07-retro-badge-img");
    if (img) {
      img.setAttribute("width", String(size));
      img.setAttribute("height", String(size));
      img.style.width = size + "px";
      img.style.height = size + "px";
    }
  }

  function createBadge(kind, title, size) {
    const assetKind = kind === "moderator" ? "staff" : kind;
    const path = ASSETS[assetKind] || ASSETS.staff;
    const url = assetUrl(path);
    if (!url) return null;

    const wrap = document.createElement("span");
    wrap.className =
      "profile-badge-icon vortex07-retro-badge-wrap vortex07-retro-badge-" +
      assetKind;
    wrap.title =
      title ||
      (assetKind === "owner"
        ? "Owner"
        : assetKind === "booster"
          ? "Server Booster"
          : assetKind === "staff"
            ? "Staff"
            : "Moderator");
    wrap.dataset.vortex07Retro = "1";
    wrap.dataset.vortex07BadgeKind = assetKind;
    wrap.setAttribute("aria-hidden", "true");

    const img = document.createElement("img");
    img.className = "vortex07-retro-badge-img vortex07-retro-badge-" + assetKind;
    img.src = url;
    img.alt = "";
    img.decoding = "async";
    img.loading = "eager";
    img.referrerPolicy = "no-referrer";
    img.addEventListener(
      "error",
      () => {
        if (img.dataset.vortex07BadgeFallback === "1") return;
        img.dataset.vortex07BadgeFallback = "1";
        // Keep booster on booster asset — don't silently swap to staff
        const retry = assetUrl(path);
        if (retry) img.src = retry + (retry.includes("?") ? "&" : "?") + "v=1";
      },
      { once: true },
    );

    wrap.appendChild(img);
    applySize(wrap, size);
    return wrap;
  }

  function ensureBadgeHost(usernameEl) {
    if (!usernameEl) return null;
    let host = usernameEl.querySelector(".profile-badges");
    if (!host) {
      host = document.createElement("span");
      host.className = "profile-badges";
      usernameEl.appendChild(host);
    }
    return host;
  }

  function replaceElement(el, kind, title) {
    if (!el || el.dataset?.vortex07Retro === "1") return null;
    if (el.classList?.contains("vortex07-retro-badge-wrap")) return el;

    const size = resolveSize(el.parentElement || el);
    const wrap = createBadge(kind, title, size);
    if (!wrap) return null;

    el.replaceWith(wrap);
    return wrap;
  }

  function hostHasKind(host, kind) {
    return Boolean(
      host?.querySelector?.(
        '.vortex07-retro-badge-wrap[data-vortex07-badge-kind="' + kind + '"]',
      ),
    );
  }

  function appendKind(host, kind, title, prepend) {
    if (!host || hostHasKind(host, kind)) return;
    const size = resolveSize(host);
    const wrap = createBadge(kind, title, size);
    if (!wrap) return;
    if (prepend && host.firstChild) {
      host.insertBefore(wrap, host.firstChild);
    } else {
      host.appendChild(wrap);
    }
  }

  function isOwnerId(userId) {
    const id = safeNumber(userId);
    return id !== null && OWNER_IDS.has(id);
  }

  function extractUserIdFromNode(node) {
    if (!node) return null;
    const uid =
      node.getAttribute?.("data-uid") ||
      node.dataset?.uid ||
      node.dataset?.userId ||
      node.dataset?.userid;
    if (uid && /^\d+$/.test(uid)) return safeNumber(uid);

    const link =
      node.matches?.('a[href*="/users/"]')
        ? node
        : node.querySelector?.('a[href*="/users/"]') ||
          node.closest?.('a[href*="/users/"]');
    const href = link?.getAttribute?.("href") || "";
    const match = String(href).match(/\/users\/(\d+)/i);
    return match ? safeNumber(match[1]) : null;
  }

  function ensureNameBadgeHost(nameEl) {
    if (!nameEl) return null;
    if (nameEl.classList.contains("profile-username")) {
      return ensureBadgeHost(nameEl);
    }
    let host = nameEl.querySelector(".vortex07-inline-badges");
    if (!host) {
      host = document.createElement("span");
      host.className = "vortex07-inline-badges profile-badges";
      nameEl.appendChild(host);
    }
    return host;
  }

  function injectOwnerEverywhere(root) {
    const scope = root || document;

    // Profile page
    const profileId = getProfileUserId();
    if (isOwnerId(profileId)) {
      const usernameEl = scope.querySelector?.(
        ".profile-header .profile-username",
      ) || document.querySelector(".profile-header .profile-username");
      const host = ensureBadgeHost(usernameEl);
      appendKind(host, "owner", "Owner", true);
    }

    // Friend / user cards linking to owner
    scope
      .querySelectorAll?.(
        '.friend-card[href*="/users/1"], a[href*="/users/1/"] .friend-name, a[href="/users/1/profile"] .user-card-name, .user-card a[href*="/users/1"]',
      )
      ?.forEach((el) => {
        const card =
          el.closest?.(".friend-card, .user-card, a[href*='/users/']") || el;
        const id = extractUserIdFromNode(card) || extractUserIdFromNode(el);
        if (!isOwnerId(id)) return;
        const nameEl =
          card.querySelector?.(".friend-name, .user-card-name, .profile-username") ||
          (el.classList?.contains("friend-name") ? el : null);
        if (!nameEl) return;
        const host = ensureNameBadgeHost(nameEl);
        appendKind(host, "owner", "Owner", true);
      });

    // Direct friend-name under owner card
    scope.querySelectorAll?.(".friend-card, .user-card").forEach((card) => {
      const id = extractUserIdFromNode(card);
      if (!isOwnerId(id)) return;
      const nameEl = card.querySelector(".friend-name, .user-card-name");
      const host = ensureNameBadgeHost(nameEl);
      appendKind(host, "owner", "Owner", true);
    });
  }

  function replaceNative(root) {
    if (!root?.querySelectorAll) return;

    root.querySelectorAll(STAFF_SEL).forEach((el) => {
      if (el.closest?.(".vortex07-retro-badge-wrap")) return;
      replaceElement(el, "staff", el.getAttribute("title") || "Staff");
    });

    root.querySelectorAll(MOD_SEL).forEach((el) => {
      if (el.closest?.(".vortex07-retro-badge-wrap")) return;
      const host =
        el.closest(
          ".profile-badges, .profile-username, .friend-name, .user-card-name",
        ) || el.parentElement;
      if (hostHasKind(host, "staff")) {
        el.remove();
        return;
      }
      replaceElement(el, "staff", el.getAttribute("title") || "Staff");
    });

    root.querySelectorAll(BOOST_SEL).forEach((el) => {
      if (el.closest?.(".vortex07-retro-badge-wrap")) return;
      replaceElement(
        el,
        "booster",
        el.getAttribute("title") || "Server Booster",
      );
    });
  }

  function refreshExisting(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll(".vortex07-retro-badge-wrap").forEach((wrap) => {
      const kind = wrap.dataset.vortex07BadgeKind || "staff";
      const path = ASSETS[kind] || ASSETS.staff;
      const url = assetUrl(path);
      const img = wrap.querySelector(".vortex07-retro-badge-img");
      if (img && url && img.getAttribute("src") !== url) {
        img.setAttribute("src", url);
      }
      applySize(wrap, resolveSize(wrap.parentElement || wrap));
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
    const host = ensureBadgeHost(usernameEl);
    if (!host) return;

    // Always replace whatever the site already painted
    replaceNative(host);
    replaceNative(usernameEl);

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

      if (data.is_staff || data.is_moderator) {
        appendKind(host, "staff", data.is_moderator ? "Moderator" : "Staff");
      }
      if (data.is_booster) {
        appendKind(host, "booster", "Server Booster");
      }
      if (isOwnerId(userId)) {
        appendKind(host, "owner", "Owner", true);
      }

      // Drop native leftovers the site may have re-injected
      replaceNative(host);
      lastHydratedUserId = userId;
    } catch (_err) {
      /* ignore — local replace still ran */
      if (isOwnerId(userId)) {
        appendKind(host, "owner", "Owner", true);
      }
    }
  }

  function ensureObserver() {
    if (observer || !document.body) return;

    observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        const t = m.target;
        if (!t || t.nodeType !== 1) return false;
        if (
          t.matches?.(
            ".profile-badges, .profile-username, .profile-header, .boost-badge-icon, .staff-badge-icon",
          )
        ) {
          return true;
        }
        if (
          t.querySelector?.(
            ".profile-badges, .boost-badge-icon, .staff-badge-icon, svg.boost-badge-icon",
          )
        ) {
          return true;
        }
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (
            node.matches?.(
              ".boost-badge-icon, .staff-badge-icon, .moderator-badge-icon, .profile-badges, svg.boost-badge-icon",
            ) ||
            node.querySelector?.(
              ".boost-badge-icon, .staff-badge-icon, .moderator-badge-icon, svg.boost-badge-icon",
            )
          ) {
            return true;
          }
        }
        return false;
      });
      if (relevant) scheduleEnhance();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  function enhance(root) {
    ensureObserver();
    const scope = root || document;
    replaceNative(scope);
    refreshExisting(scope);
    injectOwnerEverywhere(scope);

    const userId = getProfileUserId();
    if (userId !== null) {
      if (
        lastHydratedUserId !== userId ||
        !document.querySelector(".profile-badges")
      ) {
        hydrateProfileFromApi();
      } else if (document.querySelector(BOOST_SEL)) {
        hydrateProfileFromApi();
      } else if (isOwnerId(userId)) {
        // Owner crown is local — no need to re-hit the API
        const host = ensureBadgeHost(
          document.querySelector(".profile-header .profile-username"),
        );
        appendKind(host, "owner", "Owner", true);
      }
    }
  }

  function scheduleEnhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance();
    }, 60);
  }

  global.Vortex07Badges = {
    enhance,
    scheduleEnhance,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
