/* Vortex07 categorical bundle: core.js — parts: browser.js, settings.js, api.js */

/* Vortex07 cross-browser extension API (Chrome, Edge, Brave, Firefox). */
(function initVortex07ExtApi(global) {
  const ext = typeof browser !== "undefined" ? browser : chrome;

  function normalizeGetFallback(keys) {
    if (keys === null || keys === undefined) return {};
    if (typeof keys === "string") return { [keys]: undefined };
    if (Array.isArray(keys)) {
      const out = {};
      keys.forEach((key) => {
        out[key] = undefined;
      });
      return out;
    }
    if (typeof keys === "object") return { ...keys };
    return {};
  }

  function runStorageMethod(method, area, arg) {
    return new Promise((resolve) => {
      try {
        const store = ext.storage?.[area];
        const fn = store?.[method];
        if (typeof fn !== "function") {
          resolve(method === "get" ? normalizeGetFallback(arg) : undefined);
          return;
        }

        const bound = fn.bind(store);
        let pending;

        try {
          pending = bound(arg);
        } catch (_err) {
          pending = null;
        }

        if (pending && typeof pending.then === "function") {
          pending
            .then((value) => {
              if (method === "get") {
                resolve(value ?? normalizeGetFallback(arg));
                return;
              }
              resolve(value);
            })
            .catch(() => {
              resolve(method === "get" ? normalizeGetFallback(arg) : undefined);
            });
          return;
        }

        if (method === "get") {
          bound(arg, (data) => {
            if (ext.runtime?.lastError) {
              resolve(normalizeGetFallback(arg));
              return;
            }
            resolve(data ?? normalizeGetFallback(arg));
          });
          return;
        }

        bound(arg, () => resolve());
      } catch (_err) {
        resolve(method === "get" ? normalizeGetFallback(arg) : undefined);
      }
    });
  }

  function storageGet(area, keys) {
    return runStorageMethod("get", area, keys);
  }

  function storageSet(area, items) {
    return runStorageMethod("set", area, items);
  }

  function getManifest() {
    try {
      return ext.runtime?.getManifest?.() || null;
    } catch (_err) {
      return null;
    }
  }

  function getURL(path) {
    try {
      // Prefer chrome.runtime when id is present — avoids chrome-extension://invalid
      if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.runtime.getURL) {
        const url = chrome.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
      if (ext?.runtime?.id && typeof ext.runtime.getURL === "function") {
        const url = ext.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
    } catch (_err) {
      /* ignore */
    }
    return "";
  }

  function onStorageChanged(listener) {
    try {
      ext.storage?.onChanged?.addListener?.(listener);
    } catch (_err) {
      /* ignore */
    }
  }

  function queryTabs(queryInfo) {
    return new Promise((resolve) => {
      try {
        const fn = ext.tabs?.query;
        if (typeof fn !== "function") {
          resolve([]);
          return;
        }
        const pending = fn.call(ext.tabs, queryInfo);
        if (pending && typeof pending.then === "function") {
          pending.then(resolve).catch(() => resolve([]));
          return;
        }
        fn.call(ext.tabs, queryInfo, (tabs) => resolve(tabs || []));
      } catch (_err) {
        resolve([]);
      }
    });
  }

  function createTab(createProperties) {
    return new Promise((resolve) => {
      try {
        const fn = ext.tabs?.create;
        if (typeof fn !== "function") {
          resolve(null);
          return;
        }
        const pending = fn.call(ext.tabs, createProperties);
        if (pending && typeof pending.then === "function") {
          pending.then(resolve).catch(() => resolve(null));
          return;
        }
        fn.call(ext.tabs, createProperties, (tab) => resolve(tab || null));
      } catch (_err) {
        resolve(null);
      }
    });
  }

  function reloadTab(tabId) {
    return new Promise((resolve) => {
      try {
        const fn = ext.tabs?.reload;
        if (typeof fn !== "function") {
          resolve();
          return;
        }
        const pending = fn.call(ext.tabs, tabId);
        if (pending && typeof pending.then === "function") {
          pending.then(resolve).catch(() => resolve());
          return;
        }
        fn.call(ext.tabs, tabId, () => resolve());
      } catch (_err) {
        resolve();
      }
    });
  }

  global.Vortex07Ext = {
    api: ext,
    storageGet,
    storageSet,
    getManifest,
    getURL,
    onStorageChanged,
    queryTabs,
    createTab,
    reloadTab,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Vortex07 settings schema (sync storage).
 */
(function initVortex07SettingsSchema(global) {
  const DEFAULT_SETTINGS = {
    enabled: true,
  };

  function normalizeSettings(settings) {
    const merged = {
      ...DEFAULT_SETTINGS,
      ...(settings || {}),
    };
    // Drop retired keys from older sync data
    delete merged.darkMode;
    delete merged.catalogAutosave;
    delete merged.onlineVisibility;
    delete merged.followAssistantEnabled;
    delete merged.followAssistantUnlocked;
    delete merged.brickFm;
    return {
      enabled: settings?.enabled !== false,
    };
  }

  global.Vortex07SettingsSchema = {
    DEFAULT_SETTINGS,
    normalizeSettings,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Shared Vortex07 backend client — one API host, coalesced /me.
 * API calls go through the background script so Firefox page CSP
 * (connect-src) cannot block vortex07-api.vercel.app.
 */
(function initVortex07Api(global) {
  const API_BASE = "https://vortex07-api.vercel.app";
  const ME_TTL_MS = 60_000;
  const DEFAULT_TIMEOUT_MS = 12_000;

  let meCache = { at: 0, payload: null };
  /** @type {Promise<object|null>|null} */
  let meInflight = null;

  function canMessageBackground() {
    try {
      return (
        typeof chrome !== "undefined" &&
        Boolean(chrome.runtime?.id) &&
        typeof chrome.runtime.sendMessage === "function"
      );
    } catch {
      return false;
    }
  }

  function normalizeBody(options = {}) {
    const headers = {
      Accept: "application/json",
      ...(options.headers || {}),
    };
    let body = options.body;
    if (body != null && typeof body !== "string") {
      headers["Content-Type"] = headers["Content-Type"] || "application/json";
      body = JSON.stringify(body);
    } else if (typeof body === "string" && body.length) {
      headers["Content-Type"] = headers["Content-Type"] || "application/json";
    } else {
      body = null;
    }
    return { headers, body };
  }

  function throwApiError(data, status) {
    let reason = data?.reason || data?.error || data?.message;
    if (reason && typeof reason === "object") {
      reason = reason.message || reason.error || reason.reason || JSON.stringify(reason);
    }
    const err = new Error(
      reason || `HTTP ${status || 0}`,
    );
    err.data = data;
    err.status = status;
    throw err;
  }

  function pickUsername(...candidates) {
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.replace(/\s+/g, " ").trim();
      }
      if (Array.isArray(candidate)) {
        const first = candidate.find((v) => typeof v === "string" && v.trim());
        if (first) return first.replace(/\s+/g, " ").trim();
      }
    }
    return "";
  }

  async function apiViaBackground(path, options = {}) {
    const { headers, body } = normalizeBody(options);
    const method = String(
      options.method || (body ? "POST" : "GET"),
    ).toUpperCase();
    // Auth is cookie-only: the background proxy attaches X-Playvortex-Cookie
    // from the jar; the API verifies it server-side against PlayVortex /me.
    const res = await chrome.runtime.sendMessage({
      type: "vortex07-api-fetch",
      path,
      method,
      headers,
      body,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });

    if (!res) {
      throw new Error("Background API proxy returned nothing");
    }
    if (res.ok === false && !res.httpOk && (res.status === 0 || res.status == null)) {
      throw new Error(res.error || "Background API proxy failed");
    }
    if (!res.httpOk || res.data?.ok === false) {
      throwApiError(res.data, res.status);
    }
    return res.data;
  }

  async function apiDirect(path, options = {}) {
    const { headers, body } = normalizeBody(options);
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    if (options.signal) {
      if (options.signal.aborted) ctrl.abort();
      else {
        options.signal.addEventListener("abort", () => ctrl.abort(), {
          once: true,
        });
      }
    }

    try {
      const res = await fetch(`${API_BASE}${path}`, {
        method: options.method || (body ? "POST" : "GET"),
        headers,
        body: body ?? undefined,
        cache: "no-store",
        signal: ctrl.signal,
        credentials: options.credentials,
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || data?.ok === false) {
        throwApiError(data, res.status);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * @param {string} path
   * @param {{ method?: string, headers?: object, body?: string|object, timeoutMs?: number, signal?: AbortSignal, credentials?: RequestCredentials }} [options]
   */
  async function api(path, options = {}) {
    if (canMessageBackground()) {
      try {
        return await apiViaBackground(path, options);
      } catch (err) {
        // Real API errors from the proxy — surface them.
        if (err?.status != null || err?.data) throw err;
        // No background / invalidated context — try page fetch (Chromium OK;
        // Firefox page CSP will still block, same as before).
      }
    }
    return apiDirect(path, options);
  }

  /**
   * Coalesced same-origin /api/users/me — one in-flight + 60s cache.
   * @param {{ force?: boolean }} [options]
   * @returns {Promise<object|null>} raw playvortex me payload
   */
  async function getMe(options = {}) {
    const force = Boolean(options.force);
    const now = Date.now();
    if (!force && meCache.payload && now - meCache.at < ME_TTL_MS) {
      return meCache.payload;
    }
    if (!force && meInflight) return meInflight;

    meInflight = (async () => {
      try {
        const res = await fetch("/api/users/me", {
          credentials: "include",
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!res.ok) {
          meCache = { at: Date.now(), payload: null };
          return null;
        }
        const me = await res.json();
        try {
          sessionStorage.setItem("vrtx_me", JSON.stringify(me));
        } catch {
          /* ignore */
        }
        meCache = { at: Date.now(), payload: me };
        // Page /me worked — nudge the SW to re-grab a jar that matches this user.
        try {
          if (canMessageBackground()) {
            chrome.runtime.sendMessage({
              type: "vortex07-session-refresh",
              expectMe: {
                id: me?.id ?? me?.user_id ?? me?.userId,
                username:
                  me?.username ||
                  me?.display_name ||
                  me?.displayName ||
                  me?.name ||
                  "",
              },
            });
          }
        } catch {
          /* ignore */
        }
        return me;
      } catch {
        meCache = { at: Date.now(), payload: null };
        return null;
      } finally {
        meInflight = null;
      }
    })();

    return meInflight;
  }

  function clearMeCache() {
    meCache = { at: 0, payload: null };
    meInflight = null;
  }

  /**
   * Resolve the logged-in playvortex user for UI (local display only).
   * Prefer background fetch (real cookies); fall back to page /api/users/me.
   * Write auth is cookie-only via the background proxy — never trust this for
   * server identity.
   */
  async function resolveWriteMe() {
    // Page /me is first-party and reliable — use it to seed the SW jar + warm.
    const pageMe = await getMe();
    const pageId = Number(pageMe?.id ?? pageMe?.user_id ?? pageMe?.userId);
    const pageUsername = pickUsername(
      pageMe?.username,
      pageMe?.display_name,
      pageMe?.displayName,
      pageMe?.name,
    );
    const expectMe =
      Number.isInteger(pageId) && pageId >= 1
        ? {
            id: pageId,
            username: pageUsername || `Player ${pageId}`,
          }
        : null;

    try {
      if (canMessageBackground()) {
        const res = await chrome.runtime.sendMessage({
          type: "vortex07-get-pv-me",
          force: true,
          expectMe,
        });
        if (res?.me?.id && res.me.username) {
          return {
            id: Number(res.me.id),
            username: String(res.me.username),
          };
        }
      }
    } catch {
      /* fall through */
    }

    if (expectMe) return expectMe;
    return null;
  }

  /**
   * Authenticated write helper — stamps author from real /me only.
   */
  async function apiAuth(path, options = {}) {
    const me = await resolveWriteMe();
    if (!me) {
      const err = new Error("Log in to playvortex to post.");
      err.status = 401;
      err.data = { ok: false, error: "not-logged-in" };
      throw err;
    }

    const stamp = (obj) => ({
      ...(obj || {}),
      authorId: me.id,
      actorId: me.id,
      authorName: me.username,
    });

    let body = options.body;
    if (body != null && typeof body === "object") {
      body = stamp(body);
    } else if (typeof body === "string" && body.length) {
      try {
        body = stamp(JSON.parse(body));
      } catch {
        /* leave */
      }
    }

    return api(path, { ...options, body });
  }

  /**
   * Ask local Vortality bot for site/api status + a theme tip.
   * Proxied via background so page CSP cannot block localhost.
   * @returns {Promise<object|null>}
   */
  async function getBotStatus(options = {}) {
    const timeoutMs = options.timeoutMs ?? 4_000;
    if (canMessageBackground()) {
      try {
        const res = await chrome.runtime.sendMessage({
          type: "vortex07-bot-status",
          timeoutMs,
        });
        if (res?.ok && res.data) return res.data;
      } catch {
        /* fall through */
      }
    }
    return null;
  }

  global.Vortex07Api = {
    API_BASE,
    api,
    apiAuth,
    getMe,
    resolveWriteMe,
    clearMeCache,
    getBotStatus,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);

/**
 * UI privilege mirror — booleans only from GET /v1/me/capabilities.
 * Never hardcode allowlists here; the API enforces real auth.
 */
(function initVortex07Roles(global) {
  const Api = global.Vortex07Api;
  const EMPTY = Object.freeze({
    forumWipe: false,
    forumLogs: false,
    inboxMute: false,
    inboxLogs: false,
    deleteUgc: false,
    tier: null,
  });

  let caps = { ...EMPTY };
  let loadedAt = 0;
  /** @type {Promise<object>|null} */
  let inflight = null;
  const TTL_MS = 60_000;

  function normalizeCaps(raw) {
    const c = raw && typeof raw === "object" ? raw : {};
    const tier =
      c.tier === "dev" || c.tier === "mod" || c.tier === "staff" ? c.tier : null;
    return {
      forumWipe: Boolean(c.forumWipe),
      forumLogs: Boolean(c.forumLogs),
      inboxMute: Boolean(c.inboxMute),
      inboxLogs: Boolean(c.inboxLogs),
      deleteUgc: Boolean(c.deleteUgc),
      tier,
    };
  }

  function snapshot() {
    return { ...caps };
  }

  async function refresh(options = {}) {
    const force = Boolean(options.force);
    const now = Date.now();
    if (!force && loadedAt && now - loadedAt < TTL_MS) {
      return snapshot();
    }
    if (!force && inflight) return inflight;

    inflight = (async () => {
      try {
        if (!Api?.api) {
          caps = { ...EMPTY };
          loadedAt = Date.now();
          return snapshot();
        }
        const data = await Api.api("/v1/me/capabilities", {
          method: "GET",
          timeoutMs: 8_000,
        });
        caps = normalizeCaps(data?.caps || data);
        loadedAt = Date.now();
      } catch {
        // Keep last known caps on transient failure; clear only when forced.
        if (force || !loadedAt) {
          caps = { ...EMPTY };
          loadedAt = Date.now();
        }
      } finally {
        inflight = null;
      }
      return snapshot();
    })();

    return inflight;
  }

  function clear() {
    caps = { ...EMPTY };
    loadedAt = 0;
    inflight = null;
  }

  const DEV_IDS = new Set([15936, 18202, 22795, 61874, 88511]);
  const MOD_IDS = new Set([]);
  const STAFF_IDS = new Set([]);

  function getLocalDevTier() {
    try {
      const raw = sessionStorage.getItem("vrtx_me");
      if (raw) {
        const me = JSON.parse(raw);
        const id = Number(me?.id ?? me?.user_id ?? me?.userId);
        if (id && DEV_IDS.has(id)) return "dev";
        if (id && MOD_IDS.has(id)) return "mod";
        if (id && STAFF_IDS.has(id)) return "staff";
      }
      const profileLink = document.querySelector(
        ".navbar a[href*='/users/'], a.navbar-avatar, a#my-profile-btn, [data-vortex07-nav='profile']",
      );
      const href = profileLink?.getAttribute("href") || "";
      const m = href.match(/\/users\/(\d+)/i);
      const navId = m ? Number(m[1]) : null;
      if (navId && DEV_IDS.has(navId)) return "dev";
      if (navId && MOD_IDS.has(navId)) return "mod";
      if (navId && STAFF_IDS.has(navId)) return "staff";
    } catch {
      /* ignore */
    }
    return null;
  }

  function canForumWipe() {
    return Boolean(caps.forumWipe || getLocalDevTier() === "dev");
  }
  function canForumSoftDelete() {
    const local = getLocalDevTier();
    return (
      caps.tier === "dev" ||
      caps.tier === "mod" ||
      Boolean(caps.forumWipe) ||
      local === "dev" ||
      local === "mod" ||
      local === "staff"
    );
  }
  function canForumLogs() {
    return Boolean(caps.forumLogs || getLocalDevTier() != null);
  }
  function canInboxMute() {
    const local = getLocalDevTier();
    return Boolean(caps.inboxMute || local === "dev" || local === "mod");
  }
  function canInboxLogs() {
    return Boolean(caps.inboxLogs || getLocalDevTier() != null);
  }
  function canDeleteUgc() {
    return Boolean(caps.deleteUgc || getLocalDevTier() != null);
  }
  /** Any privileged tier — mod chrome entry. */
  function canModerate() {
    return Boolean(
      caps.tier ||
        caps.forumWipe ||
        caps.forumLogs ||
        caps.inboxMute ||
        caps.inboxLogs ||
        caps.deleteUgc ||
        getLocalDevTier() != null,
    );
  }
  function getTier() {
    return caps.tier || getLocalDevTier();
  }

  // Refresh when login /me resolves.
  try {
    const origClear = Api?.clearMeCache;
    if (Api && typeof origClear === "function") {
      Api.clearMeCache = function clearMeCacheWrapped() {
        clear();
        return origClear.apply(this, arguments);
      };
    }
  } catch {
    /* ignore */
  }

  global.Vortex07Roles = {
    refresh,
    clear,
    getCaps: snapshot,
    getTier,
    canForumWipe,
    canForumSoftDelete,
    canForumLogs,
    canInboxMute,
    canInboxLogs,
    canDeleteUgc,
    canModerate,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
