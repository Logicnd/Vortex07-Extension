// Background entry for Chromium (service_worker) and Firefox (scripts).
// Resolves playvortex identity and proxies API fetches (Firefox page CSP
// blocks content-script connect-src to vortex07-api.vercel.app).
// Mutating API calls attach the PlayVortex cookie jar only.
// Server verifies identity via live /me — HMAC write proofs are retired
// (the secret was client-visible and enabled "send as Halo" spoofing).

const API_BASE = "https://vortex07-api.vercel.app";
const ECONOMY_BASE = "https://vortiety-economy.vercel.app";
const ECONOMY_LOCAL = "http://127.0.0.1:3210/api/economy";
const PV_ME_URLS = [
  "https://playvortex.io/api/users/me",
  "https://www.playvortex.io/api/users/me",
];
const PV_COOKIE_URLS = [
  "https://playvortex.io/",
  "https://www.playvortex.io/",
];
const PV_COOKIE_DOMAINS = ["playvortex.io", ".playvortex.io", "www.playvortex.io"];
const BOT_STATUS_URLS = [
  "http://127.0.0.1:3210/api/discord/vortex-status",
  "http://localhost:3210/api/discord/vortex-status",
];

/** Vortimon beta hub — opt-in only; never push cookies without a local bridge token. */
const VORTIMON_BRIDGE_URLS = [
  "http://127.0.0.1:8787/vortimon/bridge/session",
  "http://localhost:8787/vortimon/bridge/session",
];
const VORTIMON_SYNC_MIN_MS = 30_000;
let _vortimonLastSync = 0;
let _vortimonLastCookie = "";
let _vortimonBridgeCache = { at: 0, enabled: false, token: "" };

/** Skip analytics/noise when building a lean session Cookie header. */
function isNoiseCookieName(name) {
  const n = String(name || "").toLowerCase();
  return (
    n.startsWith("_ga") ||
    n.startsWith("_gid") ||
    n.startsWith("_gat") ||
    n.startsWith("_gcl") ||
    n.startsWith("_fbp") ||
    n.startsWith("_hj") ||
    n.startsWith("amplitude") ||
    n.startsWith("ajs_") ||
    n === "ph_phc" ||
    n.includes("fingerprint")
  );
}

function jarToHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function ingestCookies(jar, list) {
  for (const c of list || []) {
    if (!c?.name || c.value == null || c.value === "") continue;
    if (!/playvortex\.io$/i.test(String(c.domain || "").replace(/^\./, ""))) {
      // url-filtered getAll already scopes; domain filter may not set domain the same way
      if (c.domain && !/playvortex\.io/i.test(String(c.domain))) continue;
    }
    const name = String(c.name);
    const prev = jar.get(name);
    if (!prev || String(c.value).length > prev.length) {
      jar.set(name, String(c.value));
    }
  }
}

async function preferredCookieStoreIds() {
  /** @type {string[]} */
  const ordered = [];
  try {
    const tabs = await chrome.tabs.query({
      url: ["*://playvortex.io/*", "*://*.playvortex.io/*"],
    });
    const active = tabs.find((t) => t.active) || tabs[0];
    if (active?.cookieStoreId) ordered.push(String(active.cookieStoreId));
    for (const t of tabs) {
      const id = t?.cookieStoreId && String(t.cookieStoreId);
      if (id && !ordered.includes(id)) ordered.push(id);
    }
  } catch {
    /* tabs.query url filter may fail on some browsers */
  }
  try {
    const stores = await chrome.cookies.getAllCookieStores();
    for (const s of stores || []) {
      const id = s?.id && String(s.id);
      if (id && !ordered.includes(id)) ordered.push(id);
    }
  } catch {
    /* ignore */
  }
  if (!ordered.length) ordered.push("");
  return ordered;
}

/** Partition keys so CHIPS / partitioned cookies are not missed. */
const PV_PARTITION_KEYS = [
  { topLevelSite: "https://playvortex.io" },
  { topLevelSite: "https://www.playvortex.io" },
];

async function collectPlayvortexJar(storeId) {
  /** @type {Map<string, string>} */
  const jar = new Map();
  /** @type {Map<string, string>} */
  const lean = new Map();
  const opts = storeId ? { storeId } : {};

  // Fast path: a few domain/url lookups. The old ~27-query fanout (urls ×
  // partitions × domains) made cold session resolve multi-second even when
  // cookies were already in the default store.
  const fastQueries = [
    { ...opts, domain: "playvortex.io" },
    { ...opts, domain: ".playvortex.io" },
    { ...opts, url: "https://playvortex.io/" },
    { ...opts, url: "https://www.playvortex.io/" },
  ];
  const fastBatches = await Promise.all(
    fastQueries.map((query) => chrome.cookies.getAll(query).catch(() => [])),
  );
  for (const batch of fastBatches) {
    ingestCookies(jar, batch);
  }

  // Slow path only when the jar is empty (CHIPS / odd store layouts).
  if (!jar.size) {
    const slowQueries = [];
    for (const url of [
      ...PV_COOKIE_URLS,
      "https://playvortex.io/api/users/me",
      "https://www.playvortex.io/api/users/me",
    ]) {
      slowQueries.push({ ...opts, url });
      for (const partitionKey of PV_PARTITION_KEYS) {
        slowQueries.push({ ...opts, url, partitionKey });
      }
    }
    for (const domain of PV_COOKIE_DOMAINS) {
      for (const partitionKey of PV_PARTITION_KEYS) {
        slowQueries.push({ ...opts, domain, partitionKey });
      }
    }
    const slowBatches = await Promise.all(
      slowQueries.map((query) => chrome.cookies.getAll(query).catch(() => [])),
    );
    for (const batch of slowBatches) {
      ingestCookies(jar, batch);
    }
  }

  if (!jar.size) {
    try {
      ingestCookies(
        jar,
        (await chrome.cookies.getAll({ ...opts })).filter((c) =>
          /playvortex\.io/i.test(String(c.domain || "")),
        ),
      );
    } catch {
      /* ignore */
    }
  }
  for (const [k, v] of jar.entries()) {
    if (!isNoiseCookieName(k)) lean.set(k, v);
  }
  return { full: jarToHeader(jar), lean: jarToHeader(lean), size: jar.size };
}

/** @type {{ at: number, cookie: string, me: { id: number, username: string } | null }} */
let _verifiedSession = { at: 0, cookie: "", me: null };
const VERIFIED_SESSION_TTL_MS = 60_000;

async function probeMeWithCookie(cookie, { credentials = "omit" } = {}) {
  for (const url of PV_ME_URLS) {
    try {
      const headers = { Accept: "application/json" };
      if (cookie && credentials === "omit") headers.Cookie = cookie;
      const res = await fetch(url, {
        credentials,
        headers,
        cache: "no-store",
      });
      if (!res.ok) continue;
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      const parsed = parseMePayload(data);
      if (parsed) return parsed;
    } catch {
      /* try next */
    }
  }
  return null;
}

function meMatchesExpect(me, expectMe) {
  if (!expectMe) return true;
  const expectId = Number(expectMe?.id ?? expectMe?.user_id ?? expectMe?.userId);
  if (!Number.isInteger(expectId) || expectId < 1) return true;
  return Boolean(me?.id) && Number(me.id) === expectId;
}

/**
 * Best cookie jar for X-Playvortex-Cookie (API re-forwards as Cookie).
 *
 * MV3 SW fetch often cannot use a manual Cookie header / SameSite jar the way
 * a content script can, so we do NOT require a SW-side Cookie-header /me
 * success before attaching the jar. Page /me (expectMe) is the identity hint;
 * the API (+ /v1/identity/session warm) is the real verifier.
 */
async function resolveVerifiedSession({ force = false, expectMe = null } = {}) {
  const now = Date.now();
  if (
    !force &&
    _verifiedSession.cookie &&
    (!expectMe || meMatchesExpect(_verifiedSession.me, expectMe)) &&
    now - _verifiedSession.at < VERIFIED_SESSION_TTL_MS
  ) {
    // Refresh me from page hint when SW never resolved /me itself.
    if (
      expectMe &&
      (!_verifiedSession.me || !meMatchesExpect(_verifiedSession.me, expectMe))
    ) {
      const id = Number(expectMe?.id ?? expectMe?.user_id ?? expectMe?.userId);
      const username = String(
        expectMe?.username ||
          expectMe?.display_name ||
          expectMe?.displayName ||
          expectMe?.name ||
          "",
      ).trim();
      if (Number.isInteger(id) && id >= 1) {
        _verifiedSession = {
          ..._verifiedSession,
          me: {
            id,
            username: username || `Player ${id}`,
          },
          at: Date.now(),
        };
      }
    }
    return _verifiedSession;
  }

  if (typeof chrome === "undefined" || !chrome.cookies?.getAll) {
    _verifiedSession = { at: now, cookie: "", me: null };
    return _verifiedSession;
  }

  // Prefer the active tab's store first; only widen if that jar is empty.
  const storeIds = await preferredCookieStoreIds();
  /** @type {{ cookie: string, storeId: string }[]} */
  const candidates = [];
  const seen = new Set();
  for (const storeId of storeIds.slice(0, 3)) {
    const { full, lean, size } = await collectPlayvortexJar(storeId);
    if (!size) continue;
    for (const cookie of [lean, full]) {
      if (!cookie || seen.has(cookie)) continue;
      seen.add(cookie);
      candidates.push({ cookie, storeId: String(storeId || "") });
    }
    // One good jar is enough for the common path.
    if (candidates.length) break;
  }

  // Page already told us who they are — trust expectMe + first jar.
  // Skipping probeMeWithCookie here avoids extra multi-second /me round trips
  // on every proxied API call (API still verifies via cookie).
  if (expectMe && candidates[0]?.cookie) {
    const id = Number(expectMe?.id ?? expectMe?.user_id ?? expectMe?.userId);
    const username = String(
      expectMe?.username ||
        expectMe?.display_name ||
        expectMe?.displayName ||
        expectMe?.name ||
        "",
    ).trim();
    if (Number.isInteger(id) && id >= 1) {
      _verifiedSession = {
        at: Date.now(),
        cookie: candidates[0].cookie,
        me: { id, username: username || `Player ${id}` },
      };
      return _verifiedSession;
    }
  }

  // No page hint — probe at most the first two candidate jars.
  const probeTargets = candidates.slice(0, 2);
  const probeResults = await Promise.all(
    probeTargets.map((row) =>
      probeMeWithCookie(row.cookie, { credentials: "omit" }),
    ),
  );
  for (let i = 0; i < probeTargets.length; i++) {
    const me = probeResults[i];
    if (me && meMatchesExpect(me, expectMe)) {
      _verifiedSession = {
        at: Date.now(),
        cookie: probeTargets[i].cookie,
        me,
      };
      return _verifiedSession;
    }
  }

  const meInc = await probeMeWithCookie("", { credentials: "include" });
  if (meInc && meMatchesExpect(meInc, expectMe)) {
    const match = probeTargets.find(
      (_row, i) =>
        probeResults[i] && Number(probeResults[i].id) === Number(meInc.id),
    );
    if (match) {
      _verifiedSession = { at: Date.now(), cookie: match.cookie, me: meInc };
      return _verifiedSession;
    }
  }

  const fallbackCookie = candidates[0]?.cookie || "";
  let me = null;
  if (expectMe) {
    const id = Number(expectMe?.id ?? expectMe?.user_id ?? expectMe?.userId);
    const username = String(
      expectMe?.username ||
        expectMe?.display_name ||
        expectMe?.displayName ||
        expectMe?.name ||
        "",
    ).trim();
    if (Number.isInteger(id) && id >= 1) {
      me = { id, username: username || `Player ${id}` };
    }
  } else if (meInc) {
    me = meInc;
  } else if (
    _verifiedSession.me &&
    fallbackCookie &&
    fallbackCookie === _verifiedSession.cookie
  ) {
    me = _verifiedSession.me;
  }

  _verifiedSession = {
    at: Date.now(),
    cookie: fallbackCookie,
    me,
  };
  return _verifiedSession;
}

async function getPlayvortexSessionCookie() {
  const session = await resolveVerifiedSession();
  return session.cookie || "";
}

/** Seed API Redis session when the SW has a Cookie-header-verified jar. */
async function warmApiSession(session) {
  if (!session?.cookie || !session?.me?.id) return null;
  try {
    const res = await fetch(`${API_BASE}/v1/dm/session-warm`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Playvortex-Cookie": session.cookie,
      },
      body: JSON.stringify({
        id: session.me.id,
        username: session.me.username,
      }),
      cache: "no-store",
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    // 404 = old API build without this route — ignore until redeploy lands.
    if (res.status === 404) return { ok: false, data: { error: "not-deployed" } };
    return { ok: res.ok && data?.ok !== false, data };
  } catch {
    return null;
  }
}

/**
 * Avoid re-POSTing /v1/dm/session-warm on every proxied auth call.
 * `_warmInflight` coalesces concurrent callers onto one shared warm request
 * instead of each racing their own before the TTL guard has a chance to update.
 * (Endpoint path is legacy; still seeds Redis for likes/ratings/forum writes.)
 */
let _lastWarmedAt = 0;
let _lastWarmedCookie = "";
let _warmInflight = null;
const WARM_TTL_MS = 60_000;

async function resolveAndWarmSession(options = {}) {
  const session = await resolveVerifiedSession(options);
  if (session?.cookie && session?.me) {
    const now = Date.now();
    const needsWarm =
      Boolean(options.force) ||
      session.cookie !== _lastWarmedCookie ||
      now - _lastWarmedAt > WARM_TTL_MS;
    if (needsWarm) {
      if (!_warmInflight || _warmInflight.cookie !== session.cookie) {
        const cookie = session.cookie;
        const promise = warmApiSession(session)
          .then((result) => {
            if (result?.ok) {
              _lastWarmedAt = Date.now();
              _lastWarmedCookie = cookie;
            }
            return result;
          })
          .finally(() => {
            if (_warmInflight?.promise === promise) _warmInflight = null;
          });
        _warmInflight = { cookie, promise };
      }
      await _warmInflight.promise;
    }
  }
  return session;
}

/**
 * Some /api/users/me payloads wrap a scalar field in a single-element array
 * (e.g. username: ["real-name"]) or omit it entirely. Blindly String()-coercing
 * such a candidate mangles it (arrays join with "," via Array#toString, so a
 * one-element array literally containing the word "Array" stringifies to the
 * word "Array"). Pick the first candidate that is, or contains, a real string.
 */
function pickUsernameString(...candidates) {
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

function parseMePayload(data) {
  if (!data || typeof data !== "object") return null;
  const id = Number(data?.id ?? data?.user_id ?? data?.userId);
  const username = pickUsernameString(
    data?.username,
    data?.display_name,
    data?.displayName,
    data?.name,
    data?.user?.username,
    data?.user?.display_name,
    data?.user?.displayName,
    data?.user?.name,
  );
  if (!Number.isInteger(id) || id < 1) return null;
  if (!username) return { id, username: `Player ${id}`, raw: data };
  return { id, username, raw: data };
}

async function fetchPlayvortexMe() {
  const session = await resolveAndWarmSession();
  return session.me || null;
}

function needsAuthHeaders(method, path) {
  const m = String(method || "GET").toUpperCase();
  if (m === "OPTIONS" || m === "HEAD") return false;
  // Writes always need auth; private inbox GETs and personalized like/rating GETs too.
  if (m !== "GET") return true;
  return (
    path.startsWith("/v1/dm/") ||
    path.startsWith("/v1/likes/") ||
    path.startsWith("/v1/ratings/")
  );
}

/**
 * Proxy Vortex07-API requests so content scripts avoid page CSP connect-src.
 * Attaches X-Playvortex-Cookie on private/mutating calls. Identity is verified
 * by the API against PlayVortex /me — never by a client-minted proof.
 */
async function proxyApiFetch(message) {
  const path = String(message?.path || "");
  if (!path.startsWith("/") || path.startsWith("//")) {
    return { ok: false, error: "bad-path", status: 0, httpOk: false, data: null };
  }

  const method = String(message?.method || "GET").toUpperCase();
  const headers = {
    Accept: "application/json",
    ...(message?.headers && typeof message.headers === "object"
      ? message.headers
      : {}),
  };
  // Never forward client-supplied auth — only the SW cookie jar.
  // Proof headers are stripped; identity is verified server-side via /me.
  delete headers["X-Vortex07-Proof"];
  delete headers["x-vortex07-proof"];
  delete headers["X-Playvortex-Cookie"];
  delete headers["x-playvortex-cookie"];
  delete headers["X-Vortex07-System-Secret"];
  delete headers["x-vortex07-system-secret"];

  let body =
    message?.body == null || message.body === ""
      ? undefined
      : typeof message.body === "string"
        ? message.body
        : JSON.stringify(message.body);

  // Strip any client-supplied writeProof from JSON bodies (retired spoof vector).
  if (body && typeof body === "string" && /writeProof/i.test(body)) {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === "object") {
        delete parsed.writeProof;
        delete parsed.sessionCookie;
        body = JSON.stringify(parsed);
      }
    } catch {
      /* leave body as-is if not JSON */
    }
  }

  if (needsAuthHeaders(method, path)) {
    try {
      // GETs: attach cached cookie immediately; warm Redis in the background.
      // Awaiting warm on every inbox GET was stacking multi-second stalls.
      if (method === "GET") {
        const session = await resolveVerifiedSession();
        if (session.cookie) headers["X-Playvortex-Cookie"] = session.cookie;
        void resolveAndWarmSession();
      } else {
        const session = await resolveAndWarmSession();
        if (session.cookie) headers["X-Playvortex-Cookie"] = session.cookie;
      }
    } catch {
      /* API will 401 on private routes */
    }
  }

  const timeoutMs = Math.min(
    60_000,
    Math.max(1_000, Number(message?.timeoutMs) || 12_000),
  );

  async function once() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        body,
        cache: "no-store",
        signal: ctrl.signal,
      });
      let data = null;
      let bytes = 0;
      try {
        const text = await res.text();
        bytes = text ? new TextEncoder().encode(text).length : 0;
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      return {
        ok: true,
        status: res.status,
        httpOk: res.ok,
        data,
        bytes,
      };
    } catch (err) {
      return {
        ok: false,
        error: String(err?.message || err),
        status: 0,
        httpOk: false,
        data: null,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  let result = await once();

  // API could not reach PlayVortex — force a local Cookie-header verify + warm,
  // then retry once so likes/ratings pick up the Redis session cache.
  if (
    needsAuthHeaders(method, path) &&
    (result.status === 401 || result.status === 403) &&
    (result.data?.error === "session-unreachable" ||
      result.data?.error === "bad-session")
  ) {
    try {
      _verifiedSession = { at: 0, cookie: "", me: null };
      const session = await resolveAndWarmSession({ force: true });
      if (session.cookie) {
        headers["X-Playvortex-Cookie"] = session.cookie;
        // Ensure warm finished before retry (not fire-and-forget).
        await warmApiSession(session);
        result = await once();
      }
    } catch {
      /* keep first result */
    }
  }

  if (
    needsAuthHeaders(method, path) &&
    (result.status === 401 || result.status === 403) &&
    (result.data?.error === "bad-session" ||
      result.data?.error === "session-required")
  ) {
    _verifiedSession = {
      at: 0,
      cookie: _verifiedSession.cookie || headers["X-Playvortex-Cookie"] || "",
      me: null,
    };
  }

  return result;
}

async function fetchBotStatus(timeoutMs = 4_000) {
  for (const url of BOT_STATUS_URLS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: ctrl.signal,
      });
      if (!res.ok) continue;
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (data) return { ok: true, data, status: res.status };
    } catch {
      /* try next */
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, data: null };
}

async function proxyEconomyFetch(message) {
  const path = String(message?.path || "");
  if (!path.startsWith("/") || path.startsWith("//")) {
    return { ok: false, error: "bad-path", status: 0, httpOk: false, data: null };
  }

  const method = String(message?.method || "GET").toUpperCase();
  const headers = {
    Accept: "application/json",
    ...(message?.headers && typeof message.headers === "object"
      ? message.headers
      : {}),
  };
  delete headers["X-Vortex07-System-Secret"];
  delete headers["x-vortex07-system-secret"];

  const body =
    message?.body == null || message.body === ""
      ? undefined
      : typeof message.body === "string"
        ? message.body
        : JSON.stringify(message.body);

  const timeoutMs = Math.min(
    60_000,
    Math.max(1_000, Number(message?.timeoutMs) || 12_000),
  );

  const bases = [ECONOMY_BASE, ECONOMY_LOCAL];
  for (const base of bases) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...headers,
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body,
        cache: "no-store",
        signal: ctrl.signal,
      });
      let data = null;
      try {
        const text = await res.text();
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (res.ok || data?.ok === false || data != null) {
        return { ok: true, status: res.status, httpOk: res.ok, data };
      }
    } catch {
      /* try next */
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    error: "economy-unreachable",
    status: 0,
    httpOk: false,
    data: null,
  };
}

async function getVortimonBridgeConfig() {
  const now = Date.now();
  if (now - _vortimonBridgeCache.at < 5_000) {
    return _vortimonBridgeCache;
  }
  let enabled = false;
  let token = "";
  try {
    const stored = await chrome.storage?.local?.get?.([
      "vortimonBridgeEnabled",
      "vortimonBridgeToken",
    ]);
    enabled = Boolean(stored?.vortimonBridgeEnabled);
    token = String(stored?.vortimonBridgeToken || "").trim();
  } catch {
    enabled = false;
    token = "";
  }
  _vortimonBridgeCache = { at: now, enabled, token };
  return _vortimonBridgeCache;
}

async function syncSessionToVortimon(force = false) {
  const bridge = await getVortimonBridgeConfig();
  if (!bridge.enabled || !bridge.token) {
    return { ok: false, error: "bridge-disabled" };
  }

  const now = Date.now();
  if (!force && now - _vortimonLastSync < VORTIMON_SYNC_MIN_MS) {
    return { ok: true, skipped: true };
  }
  const [cookie, me] = await Promise.all([
    getPlayvortexSessionCookie(),
    fetchPlayvortexMe(),
  ]);
  if (!cookie) {
    return { ok: false, error: "no-cookie" };
  }
  if (
    !force &&
    cookie === _vortimonLastCookie &&
    now - _vortimonLastSync < VORTIMON_SYNC_MIN_MS * 4
  ) {
    return { ok: true, skipped: true };
  }

  const body = JSON.stringify({
    cookie,
    me: me ? { id: me.id, username: me.username } : null,
    source: "vortex07",
    extension: "Vortex07",
  });

  let lastErr = "unreachable";
  for (const url of VORTIMON_BRIDGE_URLS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-Vortimon-Bridge-Token": bridge.token,
        },
        body,
        cache: "no-store",
      });
      if (res.ok) {
        _vortimonLastSync = Date.now();
        _vortimonLastCookie = cookie;
        return { ok: true, me, status: res.status };
      }
      lastErr = `http-${res.status}`;
    } catch (err) {
      lastErr = String(err?.message || err);
    }
  }
  return { ok: false, error: lastErr };
}

function handleVortex07Message(message, sendResponse) {
  if (!message || typeof message.type !== "string") return false;

  if (message.type === "vortex07-session-refresh") {
    resolveAndWarmSession({
      force: true,
      expectMe: message?.expectMe || message?.me || null,
    })
      .then((session) =>
        sendResponse({
          ok: Boolean(session.me && session.cookie),
          me: session.me,
          cookie: session.cookie || "",
        }),
      )
      .catch((err) =>
        sendResponse({
          ok: false,
          me: null,
          cookie: "",
          error: String(err?.message || err),
        }),
      );
    return true;
  }

  if (message.type === "vortex07-get-pv-cookie") {
    getPlayvortexSessionCookie()
      .then((cookie) => {
        sendResponse({ ok: true, cookie });
      })
      .catch((err) =>
        sendResponse({
          ok: false,
          cookie: "",
          error: String(err?.message || err),
        }),
      );
    return true;
  }

  if (message.type === "vortex07-get-pv-me") {
    resolveAndWarmSession({
      force: Boolean(message?.force),
      expectMe: message?.expectMe || message?.me || null,
    })
      .then((session) => {
        sendResponse({
          ok: Boolean(session.me),
          me: session.me,
          cookie: session.cookie || "",
        });
      })
      .catch((err) =>
        sendResponse({
          ok: false,
          me: null,
          cookie: "",
          error: String(err?.message || err),
        }),
      );
    return true;
  }

  if (message.type === "vortex07-sync-vortimon") {
    syncSessionToVortimon(Boolean(message?.force))
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: String(err?.message || err) }),
      );
    return true;
  }

  return null;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handled = handleVortex07Message(message, sendResponse);
  if (handled === true) return true;
  if (handled === false) return undefined;

  if (message.type === "vortex07-api-fetch") {
    proxyApiFetch(message)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: String(err?.message || err),
          status: 0,
          httpOk: false,
          data: null,
        }),
      );
    return true;
  }

  if (message.type === "vortex07-economy-fetch") {
    proxyEconomyFetch(message)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: String(err?.message || err),
          status: 0,
          httpOk: false,
          data: null,
        }),
      );
    return true;
  }

  if (message.type === "vortex07-bot-status") {
    fetchBotStatus(Number(message?.timeoutMs) || 4_000)
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false, data: null }));
    return true;
  }

  return undefined;
});

// Hub pages (Vortimon :8787) can pull cookie/me only when bridge is opted-in
// and the caller presents the matching local token.
if (chrome.runtime.onMessageExternal) {
  chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    const origin = String(sender?.origin || sender?.url || "");
    if (
      !origin.includes("127.0.0.1:8787") &&
      !origin.includes("localhost:8787")
    ) {
      sendResponse({ ok: false, error: "origin-denied" });
      return false;
    }

    getVortimonBridgeConfig()
      .then((bridge) => {
        const offered = String(message?.bridgeToken || "").trim();
        if (!bridge.enabled || !bridge.token || offered !== bridge.token) {
          sendResponse({ ok: false, error: "bridge-denied" });
          return;
        }
        const handled = handleVortex07Message(message, sendResponse);
        if (handled !== true) {
          sendResponse({ ok: false, error: "unknown-type" });
        }
      })
      .catch(() => sendResponse({ ok: false, error: "bridge-denied" }));
    return true;
  });
}

if (chrome.cookies?.onChanged) {
  chrome.cookies.onChanged.addListener((changeInfo) => {
    const c = changeInfo?.cookie;
    if (!c?.domain || !String(c.domain).includes("playvortex")) return;
    syncSessionToVortimon(true).catch(() => {});
  });
}

chrome.runtime.onInstalled.addListener(() => {
  syncSessionToVortimon(true).catch(() => {});
});
chrome.runtime.onStartup?.addListener(() => {
  syncSessionToVortimon(true).catch(() => {});
});

// Keep Vortimon cookie fresh only when the bridge is opted-in.
syncSessionToVortimon(true).catch(() => {});
setInterval(() => {
  syncSessionToVortimon(false).catch(() => {});
}, VORTIMON_SYNC_MIN_MS);
