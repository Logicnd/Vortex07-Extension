/**
 * Profile likes — local-only for now (chrome.storage.local).
 * Outline thumb → filled when liked; toggle anytime (+1 / −1).
 */
(function initVortex07Reputation(global) {
  const Ext = global.Vortex07Ext;

  const VOTES_KEY = "vortex07MyReputationVotes";
  const COUNTS_KEY = "vortex07ReputationCounts";

  let lastPanelUserId = null;
  let enhanceTimer = null;
  let retryTimer = null;
  let retryAttempts = 0;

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

  function repThumbUpSvg(size = 14) {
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

    const widget = header.querySelector(".vortex07-rep-inline-widget");
    if (widget?.dataset.vortex07UserId) {
      return safeNumber(widget.dataset.vortex07UserId);
    }

    return null;
  }

  function getLoggedInUserIdFromNav() {
    const selectors = [
      '.navbar #my-profile-btn',
      '.navbar-actions a[href*="/users/"]',
      '#Alerts a[href*="/users/"]',
      '#Authentication a[href*="/users/"]',
      'a#my-profile-btn',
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

  function readStatus(store, userId) {
    const key = String(userId);
    const liked = store.votes[key] === "up";
    const count = Math.max(0, Number(store.counts[key]) || 0);
    return { count, myVote: liked ? "up" : null, liked };
  }

  async function toggleLike(userId) {
    const numericId = safeNumber(userId);
    if (numericId === null) return { ok: false, reason: "bad-id" };
    if (isOwnProfile(numericId)) return { ok: false, reason: "self" };

    const store = await loadStore();
    const key = String(numericId);
    const wasLiked = store.votes[key] === "up";
    let count = Math.max(0, Number(store.counts[key]) || 0);

    if (wasLiked) {
      delete store.votes[key];
      count = Math.max(0, count - 1);
    } else {
      store.votes[key] = "up";
      count += 1;
    }

    store.counts[key] = count;
    await saveStore(store.votes, store.counts);

    return {
      ok: true,
      count,
      myVote: wasLiked ? null : "up",
      liked: !wasLiked,
    };
  }

  function paintWidget(panel, status) {
    const countEl = panel.querySelector(".vortex07-rep-inline-count");
    const thumbBtn = panel.querySelector(".vortex07-rep-thumb-btn");
    const count = Math.max(0, Number(status.count) || 0);
    const liked = Boolean(status.liked) || status.myVote === "up";
    const busy = Boolean(status.busy);
    const own = Boolean(status.own);

    if (countEl) countEl.textContent = String(count);

    if (thumbBtn) {
      thumbBtn.classList.toggle("is-on", liked);
      thumbBtn.disabled = busy || own;
      thumbBtn.title = own
        ? "You can't like your own profile"
        : liked
          ? "Remove your like"
          : "Like";
      thumbBtn.setAttribute("aria-label", thumbBtn.title);
      thumbBtn.setAttribute("aria-pressed", String(liked));
    }

    panel.dataset.myVote = liked ? "up" : "";
    panel.dataset.count = String(count);
  }

  async function refreshWidget(panel, userId) {
    const store = await loadStore();
    const status = readStatus(store, userId);
    paintWidget(panel, { ...status, own: isOwnProfile(userId) });
  }

  async function handleClick(panel, userId) {
    if (isOwnProfile(userId)) return;

    const previous = {
      count: Number(panel.dataset.count) || 0,
      myVote: panel.dataset.myVote === "up" ? "up" : null,
      liked: panel.dataset.myVote === "up",
      own: false,
    };

    paintWidget(panel, { ...previous, busy: true });

    const result = await toggleLike(userId);
    if (!result.ok) {
      paintWidget(panel, { ...previous, busy: false });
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

  function injectReputationWidget() {
    const userId = getProfileUserIdFromPage();
    if (userId === null) return false;

    const header = document.querySelector(".profile-header");
    if (!header) return false;

    const stats = header.querySelector(".profile-stats");
    const actions = header.querySelector(".profile-actions");
    const host = stats || actions;
    if (!host) return false;

    let panel =
      host.querySelector(".vortex07-rep-inline-widget") ||
      header.querySelector(".vortex07-rep-inline-widget");

    if (panel && stats && panel.parentElement !== stats) {
      stats.appendChild(panel);
    }

    if (!panel) {
      panel = document.createElement("span");
      panel.className = "vortex07-rep-inline-widget";
      panel.dataset.vortex07UserId = String(userId);
      panel.setAttribute("aria-live", "polite");

      panel.innerHTML = `
      <span class="vortex07-profile-stat-sep" aria-hidden="true">|</span>
      <button type="button" class="vortex07-rep-thumb-btn rbx-2007-btn" title="Like" aria-label="Like" aria-pressed="false">
        ${repThumbUpSvg(14)}
      </button><span class="vortex07-rep-inline-count">0</span>`;

      panel
        .querySelector(".vortex07-rep-thumb-btn")
        ?.addEventListener("click", () => {
          const id = safeNumber(panel.dataset.vortex07UserId);
          if (id === null) return;
          handleClick(panel, id);
        });

      host.appendChild(panel);
      lastPanelUserId = userId;
      refreshWidget(panel, userId);
      return true;
    }

    if (panel.dataset.vortex07UserId !== String(userId)) {
      panel.dataset.vortex07UserId = String(userId);
      lastPanelUserId = null;
    }

    if (!panel.querySelector(".vortex07-profile-stat-sep") && stats) {
      const sep = document.createElement("span");
      sep.className = "vortex07-profile-stat-sep";
      sep.setAttribute("aria-hidden", "true");
      sep.textContent = "|";
      panel.prepend(sep);
    }

    if (lastPanelUserId !== userId) {
      lastPanelUserId = userId;
      refreshWidget(panel, userId);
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
    if (retryAttempts >= 20) {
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
    }, 150);
  }

  function enhance() {
    if (!isProfileRoute()) {
      lastPanelUserId = null;
      clearRetry();
      return;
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
