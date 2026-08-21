/* Vortex07 categorical bundle: community.js  -  parts: forum.js, inbox.js, news.js */

(function initVortex07Forum(global) {
  const Api = global.Vortex07Api;
  const ROOT_ID = "vortex07-forum-root";
  const HASH_PREFIX = "v07-forum";
  const FORUM_ENTRY = "/home#v07-forum";

  const CATEGORIES = [
    { id: "general", label: "General Discussion" },
    { id: "help", label: "Help & Support" },
    { id: "offtopic", label: "Off Topic" },
  ];

  const DELETED_MARK = "[CONTENT DELETED]";
  const Roles = () => global.Vortex07Roles;

  const PAGE_LIMIT = 40;

  let enhanceTimer = null;
  let currentCategory = "general";
  let currentPage = 1;
  let lastRouteKey = "";
  let hashBound = false;
  /** @type {Map<string, string>} */
  const avatarMem = new Map();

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

  function readHashPath() {
    const raw = safeString(window.location.hash).replace(/^#/, "");
    return raw.replace(/^\/+/, "");
  }

  function isForumRoute() {
    const hash = readHashPath().toLowerCase();
    return hash === HASH_PREFIX || hash.startsWith(HASH_PREFIX + "/");
  }

  function forumHref(suffix) {
    const tail = suffix ? "/" + String(suffix).replace(/^\/+/, "") : "";
    return `/home#${HASH_PREFIX}${tail}`;
  }

  function parseForumRoute() {
    const hash = readHashPath();
    const rest = hash
      .slice(HASH_PREFIX.length)
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");

    if (!rest) {
      return {
        view: "list",
        categoryId: currentCategory || "general",
        key: "list:general",
      };
    }

    if (/^mod\/?$/i.test(rest)) {
      return { view: "mod", key: "mod" };
    }

    const threadMatch = rest.match(/^thread\/([^/]+)\/?$/i);
    if (threadMatch) {
      const threadId = decodeURIComponent(threadMatch[1]);
      return { view: "thread", threadId, key: "thread:" + threadId };
    }

    const cat = rest.toLowerCase().split("/")[0];
    if (CATEGORIES.some((c) => c.id === cat)) {
      return { view: "list", categoryId: cat, key: "list:" + cat };
    }

    return { view: "list", categoryId: "general", key: "list:general" };
  }

  function isDeletedText(value) {
    return safeString(value).trim().toUpperCase() === DELETED_MARK;
  }

  function isDeletedPost(post) {
    if (!post || typeof post !== "object") return false;
    if (post.deleted || post.isDeleted || post.contentDeleted) return true;
    return isDeletedText(post.body);
  }

  function isDeletedThread(thread, posts) {
    if (!thread) return false;
    if (thread.deleted || thread.isDeleted) return true;
    if (isDeletedText(thread.title)) return true;
    const list = Array.isArray(posts) ? posts : [];
    if (list.length && list.every(isDeletedPost)) return true;
    return false;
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

  function canModerateForum(_userId) {
    return Boolean(Roles()?.canForumSoftDelete?.() || Roles()?.canForumLogs?.());
  }

  function canForumWipe() {
    return Boolean(Roles()?.canForumWipe?.());
  }

  function canForumSoftDelete() {
    return Boolean(Roles()?.canForumSoftDelete?.());
  }

  function userFromMePayload(me, fallbackId) {
    if (!me || typeof me !== "object") return null;
    const id =
      safeNumber(me?.id ?? me?.user_id ?? me?.userId) ??
      safeNumber(fallbackId);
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

  /** Live profile link only  -  never arbitrary /users/ links (those can be other people). */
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
      // "My Vortex" tab label is not a username
      const name = /^my\s*vortex$/i.test(rawName) ? "" : rawName;
      return {
        authorId: id,
        authorName: cleanAuthorName(name, id),
      };
    }
    return null;
  }

  function getLoggedInUser() {
    const fromNav = readNavMe();
    const fromSession = readSessionMe();

    // Nav id is the account currently logged into the site. Stale session
    // (e.g. switched Kio  - ' Kiri in the same tab) must not win.
    if (fromNav) {
      if (
        fromSession &&
        fromSession.authorId === fromNav.authorId &&
        !isPlaceholderName(fromSession.authorName)
      ) {
        return fromSession;
      }
      if (!isPlaceholderName(fromNav.authorName)) return fromNav;
      if (fromSession && fromSession.authorId === fromNav.authorId) {
        return fromSession;
      }
      return fromNav;
    }

    if (fromSession) return fromSession;
    return { authorId: null, authorName: "Guest" };
  }

  let cachedAuthor = null;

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

    // Drop cache if the live profile id no longer matches (account switch).
    if (
      cachedAuthor?.authorId != null &&
      nav?.authorId != null &&
      cachedAuthor.authorId !== nav.authorId
    ) {
      cachedAuthor = null;
      Api?.clearMeCache?.();
      Roles()?.clear?.();
      try {
        sessionStorage.removeItem("vrtx_me");
      } catch (_err) {
        /* ignore */
      }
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

    // Always prefer the authenticated /me payload when available.
    const fromApi = await fetchMeFromApi();
    if (fromApi) {
      if (nav && fromApi.authorId !== nav.authorId) {
        // Cookie/session drift  -  trust the nav profile link for this page.
        cachedAuthor = {
          authorId: nav.authorId,
          authorName: !isPlaceholderName(nav.authorName)
            ? nav.authorName
            : fromApi.authorName,
        };
      } else {
        cachedAuthor = fromApi;
      }
      try {
        await Roles()?.refresh?.({ force: true });
      } catch {
        /* ignore */
      }
      return cachedAuthor;
    }

    const user = getLoggedInUser();
    cachedAuthor = user;
    try {
      await Roles()?.refresh?.({ force: true });
    } catch {
      /* ignore */
    }
    return user;
  }

  function api(path, options = {}) {
    if (!Api?.api) throw new Error("Vortex07Api missing");
    const method = String(options.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD" && Api.apiAuth) {
      return Api.apiAuth(path, options);
    }
    return Api.api(path, options);
  }

  function formatWhen(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString();
  }

  /** Classic Roblox forum date: MM/DD/YYYY h:mm AM */
  function formatForumDate(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || Number.isNaN(d.getTime())) return "";
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const yyyy = d.getFullYear();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return mm + "/" + dd + "/" + yyyy + " " + h + ":" + m + " " + ampm;
  }

  function isUsableAvatarSrc(src) {
    const s = safeString(src).trim();
    if (!s) return false;
    if (s.startsWith("data:image/")) return true;
    if (/^https?:\/\//i.test(s)) return true;
    if (s.startsWith("//") || (s.startsWith("/") && s.length > 1)) return true;
    return false;
  }

  async function hydrateForumAvatars(root) {
    if (!root) return;
    const imgs = [...root.querySelectorAll("img.vortex07-forum-avatar[data-uid]")];
    const need = [];
    const seen = new Set();

    imgs.forEach((img) => {
      const uid = String(img.getAttribute("data-uid") || "");
      if (!/^\d+$/.test(uid)) return;
      if (avatarMem.has(uid)) {
        img.src = avatarMem.get(uid);
        return;
      }
      if (seen.has(uid)) return;
      seen.add(uid);
      need.push(uid);
    });

    if (!need.length) return;

    try {
      const res = await fetch(
        `/api/users/avatar-pictures?ids=${need.join(",")}`,
        { credentials: "same-origin", cache: "default" },
      );
      if (!res.ok) return;
      const map = await res.json();
      if (!map || typeof map !== "object") return;
      need.forEach((uid) => {
        const src = String(map[uid] ?? map[String(uid)] ?? "").trim();
        if (!isUsableAvatarSrc(src)) return;
        const next = src.startsWith("//") ? "https:" + src : src;
        avatarMem.set(uid, next);
        root
          .querySelectorAll(`img.vortex07-forum-avatar[data-uid="${uid}"]`)
          .forEach((el) => {
            el.src = next;
          });
      });
    } catch (_err) {
      /* placeholders stay */
    }
  }

  function ensureBodyHost() {
    return (
      document.querySelector("#Container #Body") ||
      document.querySelector("#Body") ||
      document.querySelector(".page") ||
      document.body
    );
  }

  function teardownForum() {
    document.documentElement.classList.remove("vortex07-forum-page");
    document.getElementById(ROOT_ID)?.remove();
    document.querySelectorAll("[data-vortex07-forum-hidden]").forEach((el) => {
      el.hidden = false;
      el.removeAttribute("data-vortex07-forum-hidden");
    });
    lastRouteKey = "";
  }

  function ensureRoot() {
    const host = ensureBodyHost();
    [...host.children].forEach((child) => {
      if (child.id === ROOT_ID) return;
      if (child.getAttribute("data-vortex07-forum-hidden") === "1") return;
      if (child.id === "vortex07-inbox-root") return;
      child.setAttribute("data-vortex07-forum-hidden", "1");
      child.hidden = true;
    });

    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement("div");
      root.id = ROOT_ID;
      root.className = "vortex07-forum";
      host.appendChild(root);
    }
    return root;
  }

  function setStatus(root, text, isError) {
    const el = root.querySelector(".vortex07-forum-status");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("is-error", Boolean(isError));
    if (isError && text) {
      global.Vortex07XpNotifications?.showBalloon({
        title: "Vortex07 Forum",
        message: text,
        type: "warning",
        anchor: el,
      });
    }
  }

  function renderShell(root, { title, crumbsHtml, bodyHtml, titleExtraHtml }) {
    // Skip the redundant "Forum" h1  -  crumbs already start with Forum.
    const showTitle =
      Boolean(titleExtraHtml) ||
      (Boolean(title) && String(title).trim().toLowerCase() !== "forum");
    const titleRow = showTitle
      ? `<div class="vortex07-forum-title-row">
          <h1 class="vortex07-forum-title">${escapeHtml(title || "")}</h1>
          ${titleExtraHtml || ""}
        </div>`
      : "";
    root.innerHTML = `
      <div class="vortex07-forum-header">
        ${titleRow}
        <div class="vortex07-forum-crumbs">${crumbsHtml}</div>
      </div>
      <p class="vortex07-forum-status" aria-live="polite"></p>
      <div class="vortex07-forum-main">${bodyHtml}</div>
    `;
  }

  function categoryTabsHtml(activeId) {
    const links = CATEGORIES.map((cat, i) => {
      const link = `<a class="vortex07-forum-cat vx-nav-tab${
        cat.id === activeId ? " is-active" : ""
      }" href="${forumHref(cat.id)}">${escapeHtml(cat.label)}</a>`;
      return i === 0 ? link : ` <span class="vortex07-forum-cat-sep">|</span> ${link}`;
    }).join("");
    return `
      <div class="vortex07-forum-cats" role="navigation" aria-label="Forum groups">
        <span class="vortex07-forum-cats-label">Forum Group:</span> ${links}
      </div>
    `;
  }

  function renderPager(root, page, hasMore) {
    const pager = root.querySelector(".vortex07-forum-pager");
    if (!pager) return;
    pager.innerHTML = `
      <button type="button" class="rbx-2007-btn vortex07-forum-prev" ${
        page <= 1 ? "disabled" : ""
      }>Previous</button>
      <span class="vortex07-forum-page-info">Page ${page}</span>
      <button type="button" class="rbx-2007-btn vortex07-forum-next" ${
        hasMore ? "" : "disabled"
      }>Next</button>
    `;
    const prev = pager.querySelector(".vortex07-forum-prev");
    const next = pager.querySelector(".vortex07-forum-next");
    prev?.addEventListener("click", () => renderList(root, currentCategory, page - 1));
    next?.addEventListener("click", () => renderList(root, currentCategory, page + 1));
  }

  function authorRailHtml(authorId, authorName) {
    const id = safeNumber(authorId);
    const name = displayAuthorName(authorName, id);
    const href = id != null ? `/users/${id}/profile` : "#";
    const uidAttr = id != null ? String(id) : "";
    const badges =
      id != null ? global.Vortex07Badges?.badgeHtmlForUserId?.(id, 16) || "" : "";
    return `
      <div class="vortex07-forum-author-rail" data-author-id="${escapeHtml(uidAttr)}">
        <a class="vortex07-forum-avatar-link" href="${escapeHtml(href)}">
          <img class="vortex07-forum-avatar" data-uid="${escapeHtml(uidAttr)}" alt="" width="48" height="48" decoding="async" />
        </a>
        <div class="vortex07-forum-author-line">
          <div class="vortex07-forum-author-name-row">
            <a class="vortex07-forum-author" href="${escapeHtml(href)}" title="${escapeHtml(name)}">${escapeHtml(name)}</a>
            ${badges}
          </div>
        </div>
      </div>
    `;
  }

  function postCardHtml(post, index) {
    const id = safeNumber(post.authorId);
    const name = displayAuthorName(post.authorName, id);
    const whenPosted = formatForumDate(post.createdAt) || formatWhen(post.createdAt);
    const deleted = isDeletedPost(post);
    const body = deleted
      ? DELETED_MARK
      : safeString(post.body).replace(/\s+$/g, "");
    return `
      <article class="vortex07-forum-post${deleted ? " is-deleted" : ""}" id="v07-post-${escapeHtml(post.id || index)}" data-post-index="${index}" data-post-id="${escapeHtml(post.id || "")}" data-author-id="${escapeHtml(id != null ? String(id) : "")}">
        ${authorRailHtml(id, name)}
        <div class="vortex07-forum-post-main">
          <div class="vortex07-forum-post-head">
            <span class="vortex07-forum-post-when">Posted: ${escapeHtml(whenPosted)}</span>
          </div>
          <div class="vortex07-forum-post-body${deleted ? " is-deleted" : ""}">${escapeHtml(body)}</div>
        </div>
      </article>
    `;
  }

  function replyComposerHtml(_threadTitle, me, opts = {}) {
    if (opts.locked) {
      return `
        <div class="vortex07-forum-reply vortex07-forum-reply-locked">
          <div class="vortex07-forum-reply-banner">Post a Reply</div>
          <p class="vortex07-forum-reply-login">This thread has been deleted.</p>
        </div>
      `;
    }
    if (!me || me.authorId === null) {
      return `
        <div class="vortex07-forum-reply vortex07-forum-reply-locked">
          <div class="vortex07-forum-reply-banner">Post a Reply</div>
          <p class="vortex07-forum-reply-login">
            <a href="/login">Log in</a> to reply to this thread.
          </p>
        </div>
      `;
    }

    return `
      <div class="vortex07-forum-reply">
        <div class="vortex07-forum-reply-banner">Post a Reply</div>
        <div class="vortex07-forum-reply-card">
          ${authorRailHtml(me.authorId, me.authorName)}
          <div class="vortex07-forum-post-main">
            <textarea class="vortex07-forum-reply-input" maxlength="4000" rows="8" placeholder=""></textarea>
            <div class="vortex07-forum-compose-actions">
              <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-forum-reply-btn vortex07-forum-reply-primary">Post Reply</button>
              <button type="button" class="rbx-2007-btn vortex07-forum-reply-cancel">Cancel</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /** Soft-delete: replace body (and optional title) with [CONTENT DELETED], keep author. */
  async function softDeletePost(threadId, postId, actorId, { wipeTitle } = {}) {
    const payload = { actorId, body: DELETED_MARK };
    if (wipeTitle) payload.title = DELETED_MARK;
    try {
      await api(
        `/v1/forum/threads/${encodeURIComponent(threadId)}/posts/${encodeURIComponent(postId)}?actorId=${encodeURIComponent(actorId)}`,
        { method: "PATCH", body: JSON.stringify(payload) },
      );
      return { ok: true, mode: "soft" };
    } catch (err) {
      // Mods may not PATCH others' posts  -  fall back to hard delete.
      await api(
        `/v1/forum/threads/${encodeURIComponent(threadId)}/posts/${encodeURIComponent(postId)}?actorId=${encodeURIComponent(actorId)}`,
        {
          method: "DELETE",
          body: JSON.stringify({ actorId }),
        },
      );
      return { ok: true, mode: "hard", error: err };
    }
  }

  async function softDeleteThread(threadId, actorId) {
    const data = await api(
      `/v1/forum/threads/${encodeURIComponent(threadId)}`,
    );
    const posts = Array.isArray(data.posts) ? data.posts : [];
    if (!posts.length) {
      await api(
        `/v1/forum/threads/${encodeURIComponent(threadId)}?actorId=${encodeURIComponent(actorId)}`,
        { method: "DELETE", body: JSON.stringify({ actorId }) },
      );
      return { ok: true, mode: "hard" };
    }
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      const pid = p.id || p._id;
      if (!pid) continue;
      await softDeletePost(threadId, pid, actorId, { wipeTitle: i === 0 });
    }
    return { ok: true, mode: "soft" };
  }

  async function renderList(root, categoryId, page = 1) {
    currentCategory = categoryId;
    currentPage = page;
    const meEarly = await ensureAuthor();
    const showMod = canForumSoftDelete();
    const catLabel =
      CATEGORIES.find((c) => c.id === categoryId)?.label || categoryId;
    const modCrumb = showMod
      ? ` &nbsp;|&nbsp; <a href="${forumHref("mod")}">Moderation</a>`
      : "";
    renderShell(root, {
      title: "Forum",
      crumbsHtml: `<a href="${forumHref()}">Forum</a> &raquo; ${escapeHtml(catLabel)}${modCrumb}`,
      bodyHtml: `
        ${categoryTabsHtml(categoryId)}
        <div class="vortex07-forum-toolbar">
          <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-forum-new-btn">Create a New Thread</button>
          ${
            showMod
              ? `<a href="${forumHref("mod")}" class="rbx-2007-btn vortex07-forum-mod-btn" style="display:inline-flex;align-items:center;text-decoration:none;">Moderation</a>`
              : ""
          }
        </div>
        <div class="vortex07-forum-compose" hidden>
          <div class="vortex07-forum-compose-banner">Create a New Thread</div>
          <label>Subject: <input type="text" class="vortex07-forum-title-input" maxlength="120" /></label>
          <label>Message: <textarea class="vortex07-forum-body-input" maxlength="4000" rows="8"></textarea></label>
          <div class="vortex07-forum-compose-actions">
            <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-forum-post-btn">Post</button>
            <button type="button" class="rbx-2007-btn vortex07-forum-cancel-btn">Cancel</button>
          </div>
        </div>
        <table class="vortex07-forum-table" cellspacing="0" cellpadding="3">
          <thead>
            <tr>
              <th class="col-topic">Subject</th>
              <th class="col-author">Author</th>
              <th class="col-replies">Replies</th>
              <th class="col-updated">Last Post</th>
            </tr>
          </thead>
          <tbody class="vortex07-forum-tbody">
            <tr><td colspan="4">Loading...</td></tr>
          </tbody>
        </table>
        <div class="vortex07-forum-pager"></div>
      `,
    });

    setStatus(root, "Loading threads...");
    const tbody = root.querySelector(".vortex07-forum-tbody");

    try {
      const data = await api(
        `/v1/forum/threads?category=${encodeURIComponent(categoryId)}&limit=${PAGE_LIMIT}&page=${page}`,
      );
      const threads = Array.isArray(data.threads) ? data.threads : [];
      if (!threads.length) {
        tbody.innerHTML =
          '<tr><td colspan="4" class="vortex07-forum-empty">No threads yet. Create a New Thread to start one.</td></tr>';
      } else {
        tbody.innerHTML = threads
          .map((t) => {
            const authorId = t.authorId;
            const authorName = displayAuthorName(t.authorName, authorId);
            const replies = Math.max(0, Number(t.replyCount) || 0);
            const whenIso = t.updatedAt || t.createdAt;
            const whenAbs = formatForumDate(whenIso) || formatWhen(whenIso);
            const badges =
              authorId != null
                ? global.Vortex07Badges?.badgeHtmlForUserId?.(authorId, 11) || ""
                : "";
            const uidAttr = authorId != null ? String(authorId) : "";
            const avatar =
              authorId != null
                ? `<img class="vortex07-forum-avatar vortex07-forum-list-avatar" data-uid="${escapeHtml(uidAttr)}" alt="" width="24" height="24" decoding="async" />`
                : "";
            const authorCell =
              authorId != null
                ? `${avatar}<a href="/users/${escapeHtml(uidAttr)}/profile" title="${escapeHtml(authorName)}">${escapeHtml(authorName)}</a>${badges}`
                : escapeHtml(authorName);
            const subject = isDeletedText(t.title) || t.deleted || t.isDeleted
              ? DELETED_MARK
              : t.title;
            return `
          <tr class="vortex07-forum-thread-row${isDeletedText(subject) ? " is-deleted" : ""}">
            <td class="col-topic">
              <a class="vortex07-forum-topic-link${isDeletedText(subject) ? " is-deleted" : ""}" href="${forumHref(
                "thread/" + encodeURIComponent(t.id),
              )}">${escapeHtml(subject)}</a>
            </td>
            <td class="col-author">
              <div class="vortex07-forum-list-author" data-author-id="${escapeHtml(uidAttr)}">
                ${authorCell}
              </div>
            </td>
            <td class="col-replies${replies > 0 ? " has-replies" : ""}">${escapeHtml(String(replies))}</td>
            <td class="col-updated" title="${escapeHtml(whenAbs)}">${escapeHtml(whenAbs)}</td>
          </tr>`;
          })
          .join("");
      }
      const hasMore =
        typeof data.total === "number"
          ? page * PAGE_LIMIT < data.total
          : threads.length === PAGE_LIMIT;
      setStatus(root, "");
      renderPager(root, page, hasMore);
      void hydrateForumAvatars(root);
      global.Vortex07Badges?.scheduleEnhance?.(root);
    } catch (err) {
      tbody.innerHTML =
        '<tr><td colspan="4" class="vortex07-forum-empty">Could not load forum.</td></tr>';
      setStatus(root, String(err.message || "Load failed"), true);
    }

    const compose = root.querySelector(".vortex07-forum-compose");
    root
      .querySelector(".vortex07-forum-new-btn")
      ?.addEventListener("click", async () => {
        const user = await ensureAuthor();
        if (user.authorId === null) {
          setStatus(root, "Log in to post.", true);
          return;
        }
        compose.hidden = false;
        root.querySelector(".vortex07-forum-title-input")?.focus();
      });
    root
      .querySelector(".vortex07-forum-cancel-btn")
      ?.addEventListener("click", () => {
        compose.hidden = true;
      });
    root
      .querySelector(".vortex07-forum-post-btn")
      ?.addEventListener("click", async () => {
        const user = await ensureAuthor();
        if (user.authorId === null) {
          setStatus(root, "Log in to post.", true);
          return;
        }
        const title = root.querySelector(".vortex07-forum-title-input")?.value || "";
        const body = root.querySelector(".vortex07-forum-body-input")?.value || "";
        setStatus(root, "Posting...");
        try {
          const created = await api("/v1/forum/threads", {
            method: "POST",
            body: JSON.stringify({
              categoryId,
              title,
              body,
              authorId: user.authorId,
              authorName: user.authorName,
            }),
          });
          window.location.assign(
            forumHref("thread/" + encodeURIComponent(created.thread.id)),
          );
        } catch (err) {
          setStatus(root, String(err.message || "Post failed"), true);
        }
      });
  }

  async function renderThread(root, threadId, opts) {
    const scrollToLast = Boolean(opts?.scrollToLast);

    renderShell(root, {
      title: "Forum",
      crumbsHtml: `<a href="${forumHref()}">Forum</a> &raquo; Thread`,
      bodyHtml: `<div class="vortex07-forum-thread-loading">Loading thread...</div>`,
    });

    try {
      const data = await api(
        `/v1/forum/threads/${encodeURIComponent(threadId)}`,
      );
      const thread = data.thread;
      const posts = Array.isArray(data.posts) ? data.posts : [];
      currentCategory = thread.categoryId || "general";
      const me = await ensureAuthor();
      const catLabel =
        CATEGORIES.find((c) => c.id === thread.categoryId)?.label ||
        thread.categoryId;
      const threadGone = isDeletedThread(thread, posts);
      const displayTitle = threadGone ? DELETED_MARK : thread.title || "Thread";
      const modLink = canForumSoftDelete()
        ? ` &nbsp;|&nbsp; <a href="${forumHref("mod")}">Moderation</a>`
        : "";

      renderShell(root, {
        title: "Forum",
        crumbsHtml: `<a href="${forumHref()}">Forum</a> &raquo; <a href="${forumHref(
          escapeHtml(thread.categoryId),
        )}">${escapeHtml(catLabel)}</a> &raquo; ${escapeHtml(displayTitle)}${modLink}`,
        bodyHtml: `
          <div class="vortex07-forum-thread-banner${threadGone ? " is-deleted" : ""}">${escapeHtml(displayTitle)}</div>
          <div class="vortex07-forum-posts">
            ${posts.map((p, i) => postCardHtml(p, i + 1)).join("")}
          </div>
          ${replyComposerHtml(thread.title, me, { locked: threadGone })}
        `,
      });

      setStatus(root, "");
      void hydrateForumAvatars(root);
      global.Vortex07Badges?.scheduleEnhance?.(root);

      if (scrollToLast) {
        const last = root.querySelector(
          ".vortex07-forum-post:last-of-type",
        );
        last?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }

      root
        .querySelector(".vortex07-forum-reply-cancel")
        ?.addEventListener("click", () => {
          const input = root.querySelector(".vortex07-forum-reply-input");
          if (input) {
            input.value = "";
            input.blur();
          }
        });

      root
        .querySelector(".vortex07-forum-reply-btn")
        ?.addEventListener("click", async () => {
          const user = await ensureAuthor();
          if (user.authorId === null) {
            setStatus(root, "Log in to reply.", true);
            return;
          }
          const input = root.querySelector(".vortex07-forum-reply-input");
          const body = input?.value || "";
          if (!safeString(body).trim()) {
            setStatus(root, "Write a reply first.", true);
            input?.focus();
            return;
          }
          setStatus(root, "Posting reply...");
          try {
            await api(
              `/v1/forum/threads/${encodeURIComponent(threadId)}/posts`,
              {
                method: "POST",
                body: JSON.stringify({
                  body,
                  authorId: user.authorId,
                  authorName: user.authorName,
                }),
              },
            );
            await renderThread(root, threadId, { scrollToLast: true });
          } catch (err) {
            setStatus(root, String(err.message || "Reply failed"), true);
          }
        });
    } catch (err) {
      renderShell(root, {
        title: "Forum",
        crumbsHtml: `<a href="${forumHref()}">Forum</a>`,
        bodyHtml: `<div class="vortex07-forum-thread-banner is-deleted">${escapeHtml(DELETED_MARK)}</div>
          <p class="vortex07-forum-empty is-deleted">${escapeHtml(DELETED_MARK)}</p>`,
      });
      setStatus(root, String(err.message || "Load failed"), true);
    }
  }

  async function renderMod(root) {
    const me = await ensureAuthor();
    if (!canForumSoftDelete()) {
      renderShell(root, {
        title: "Forum",
        crumbsHtml: `<a href="${forumHref()}">Forum</a>`,
        bodyHtml: `<p class="vortex07-forum-empty">Forbidden.</p>`,
      });
      return;
    }

    const wipeHint = canForumWipe()
      ? " Dev wipe tools can blank an entire topic."
      : " Soft-delete blanks bodies while keeping author profiles.";

    renderShell(root, {
      title: "Forum",
      crumbsHtml: `<a href="${forumHref()}">Forum</a> &raquo; Moderation`,
      bodyHtml: `
        <div class="vortex07-forum-mod vortex07-xp-panel">
          <div class="vortex07-forum-mod-banner">Forum Moderation</div>
          <p class="vortex07-forum-mod-help">
            Soft-delete replaces content with ${escapeHtml(DELETED_MARK)} and keeps the author profile.
            ${escapeHtml(wipeHint)}
          </p>
          <div class="vortex07-forum-mod-tools">
            <label>Thread id
              <input type="text" id="vortex07-forum-mod-thread-id" name="threadId" class="vortex07-forum-mod-thread-id" placeholder="e.g. 3" />
            </label>
            <label>Post id <span class="vortex07-forum-mod-hint">(optional  -  blank = whole thread)</span>
              <input type="text" id="vortex07-forum-mod-post-id" name="postId" class="vortex07-forum-mod-post-id" placeholder="post id" />
            </label>
            <div class="vortex07-forum-mod-actions">
              <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-forum-mod-delete-btn">Delete content</button>
            </div>
          </div>
          <p class="vortex07-forum-mod-status" data-forum-mod-status></p>
          <h4 class="vortex07-forum-mod-heading">Recent threads</h4>
          <div class="vortex07-forum-mod-recent" data-forum-mod-recent>Loading...</div>
        </div>
      `,
    });

    const setModStatus = (text, isError) => {
      const el = root.querySelector("[data-forum-mod-status]");
      if (!el) return;
      el.textContent = text || "";
      el.classList.toggle("is-error", Boolean(isError));
      if (isError && text) {
        global.Vortex07XpNotifications?.showBalloon({
          title: "Vortex07 Forum Mod",
          message: text,
          type: "error",
          anchor: el,
        });
      }
    };

    const runDelete = async (threadId, postId) => {
      const tid = safeString(threadId).trim();
      const pid = safeString(postId).trim();
      if (!tid) {
        setModStatus("Enter a thread id.", true);
        return;
      }
      {
        const msg = pid
          ? "Soft-delete this post? Author profile stays; body becomes [CONTENT DELETED]."
          : "Soft-delete this entire thread? Title and posts become [CONTENT DELETED].";
        const ok = global.Vortex07Xp?.confirm
          ? await global.Vortex07Xp.confirm(msg, "Forum Mod")
          : window.confirm(msg);
        if (!ok) return;
      }
      setModStatus(pid ? "Deleting post..." : "Deleting thread...");
      try {
        if (pid) {
          let wipeTitle = false;
          try {
            const data = await api(
              `/v1/forum/threads/${encodeURIComponent(tid)}`,
            );
            const posts = Array.isArray(data.posts) ? data.posts : [];
            wipeTitle =
              posts.length > 0 &&
              String(posts[0].id || posts[0]._id || "") === String(pid);
          } catch {
            /* keep wipeTitle false */
          }
          await softDeletePost(tid, pid, me.authorId, { wipeTitle });
        } else {
          await softDeleteThread(tid, me.authorId);
        }
        setModStatus("Done.");
        await loadModRecent(root, me);
      } catch (err) {
        setModStatus(String(err.message || "Delete failed"), true);
      }
    };

    root
      .querySelector(".vortex07-forum-mod-delete-btn")
      ?.addEventListener("click", () => {
        void runDelete(
          root.querySelector(".vortex07-forum-mod-thread-id")?.value,
          root.querySelector(".vortex07-forum-mod-post-id")?.value,
        );
      });

    await loadModRecent(root, me);
  }

  async function loadModRecent(root, me) {
    const host = root.querySelector("[data-forum-mod-recent]");
    if (!host) return;
    host.textContent = "Loading...";
    try {
      const chunks = await Promise.all(
        CATEGORIES.map(async (cat) => {
          const data = await api(
            `/v1/forum/threads?category=${encodeURIComponent(cat.id)}&limit=8&page=1`,
          );
          return (Array.isArray(data.threads) ? data.threads : []).map((t) => ({
            ...t,
            categoryLabel: cat.label,
          }));
        }),
      );
      const threads = chunks
        .flat()
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt || 0) -
            new Date(a.updatedAt || a.createdAt || 0),
        )
        .slice(0, 24);

      if (!threads.length) {
        host.innerHTML = `<div class="vortex07-forum-empty">No threads.</div>`;
        return;
      }

      host.innerHTML = threads
        .map((t) => {
          const title = isDeletedText(t.title) ? DELETED_MARK : t.title;
          const authorName = displayAuthorName(t.authorName, t.authorId);
          return `
          <div class="vortex07-forum-mod-row" data-thread-id="${escapeHtml(t.id)}">
            <div class="vortex07-forum-mod-row-main">
              <a href="${forumHref("thread/" + encodeURIComponent(t.id))}">${escapeHtml(title)}</a>
              <span class="vortex07-forum-mod-meta">${escapeHtml(t.categoryLabel)} | ${escapeHtml(authorName)} | #${escapeHtml(String(t.id))}</span>
            </div>
            <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-forum-mod-wipe" data-wipe-thread="${escapeHtml(t.id)}">Wipe thread</button>
          </div>`;
        })
        .join("");

      host.querySelectorAll("[data-wipe-thread]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tid = btn.getAttribute("data-wipe-thread");
          root.querySelector(".vortex07-forum-mod-thread-id").value = tid || "";
          root.querySelector(".vortex07-forum-mod-post-id").value = "";
          void (async () => {
            {
              const msg =
                "Soft-delete this entire thread? Title and posts become [CONTENT DELETED].";
              const ok = global.Vortex07Xp?.confirm
                ? await global.Vortex07Xp.confirm(msg, "Forum Mod")
                : window.confirm(msg);
              if (!ok) return;
            }
            const statusEl = root.querySelector("[data-forum-mod-status]");
            if (statusEl) {
              statusEl.textContent = "Deleting thread...";
              statusEl.classList.remove("is-error");
            }
            try {
              await softDeleteThread(tid, me.authorId);
              if (statusEl) statusEl.textContent = "Done.";
              await loadModRecent(root, me);
            } catch (err) {
              if (statusEl) {
                statusEl.textContent = String(err.message || "Delete failed");
                statusEl.classList.add("is-error");
              }
            }
          })();
        });
      });
    } catch (err) {
      host.innerHTML = `<div class="vortex07-forum-empty">Could not load threads.</div>`;
    }
  }

  async function enhance(force) {
    if (!isForumRoute()) {
      teardownForum();
      return false;
    }

    if (
      !document.getElementById("Container") &&
      !document.querySelector("#Body, .page")
    ) {
      return false;
    }

    document.documentElement.classList.add("vortex07-forum-page");
    const root = ensureRoot();
    const route = parseForumRoute();
    if (
      !force &&
      route.key === lastRouteKey &&
      root.dataset.routeKey === route.key
    ) {
      return true;
    }
    lastRouteKey = route.key;
    root.dataset.routeKey = route.key;

    if (route.view === "mod") {
      await renderMod(root);
    } else if (route.view === "thread") {
      await renderThread(root, route.threadId);
    } else {
      await renderList(root, route.categoryId || "general");
    }

    global.Vortex07Layout?.markActiveNavTab?.();
    return true;
  }

  function scheduleEnhance(force) {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance(force);
    }, 40);
  }

  function bindHashListener() {
    if (hashBound) return;
    hashBound = true;
    window.addEventListener("hashchange", () => {
      scheduleEnhance(true);
      global.Vortex07Layout?.markActiveNavTab?.();
    });
  }

  bindHashListener();

  global.Vortex07Forum = {
    enhance,
    scheduleEnhance,
    isForumRoute,
    forumEntryHref: FORUM_ENTRY,
    forumHref,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


(function initVortex07Inbox(global) {
  const Api = global.Vortex07Api;
  const ROOT_ID = "vortex07-inbox-root";
  const HASH_PREFIX = "v07-inbox";
  const INBOX_ENTRY = "/home#v07-inbox";
  const BODY_MAX = 1000;
  /** Cap peers whose threads we expand into the flat message list. */
  const MAX_PEERS = 40;
  const PAGE_SIZE = 100;
  const FETCH_BATCH = 10;
  const DELETED_MARK = "[CONTENT DELETED]";
  const Roles = () => global.Vortex07Roles;

  let enhanceTimer = null;
  let lastRouteKey = "";
  let hashBound = false;
  let cachedMe = null;
  let profileBtnRetryTimer = null;
  let profileBtnRetryAttempt = 0;
  let profileBtnInjectToken = 0;
  let listPage = 1;
  let unreadBadgeAt = 0;
  let unreadBadgeInflight = null;
  let chatPollTimer = null;
  const UNREAD_TTL_MS = 60_000;

  /** @type {Array<{ peerId: number, peerName: string, unread: number }>} */
  let inboxConversations = [];
  /**
   * Flat inbox rows  -  one row per received message, newest first.
   * @type {Array<{ key: string, id: string, peerId: number, peerName: string, from: number, fromName: string, subject: string, body: string, createdAt: string, unread: boolean, sortAt: number }>}
   */
  let inboxMessages = [];
  /** @type {Map<number, { peerName: string, muted: boolean, messages: object[] }>} */
  const threadCache = new Map();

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

  function readHashPath() {
    return safeString(window.location.hash)
      .replace(/^#/, "")
      .replace(/^\/+/, "");
  }

  function isInboxRoute() {
    const hash = readHashPath().toLowerCase();
    return hash === HASH_PREFIX || hash.startsWith(HASH_PREFIX + "/");
  }

  function inboxHref(suffix) {
    const tail = suffix ? "/" + String(suffix).replace(/^\/+/, "") : "";
    return `/home#${HASH_PREFIX}${tail}`;
  }

  function parseInboxRoute() {
    const hash = readHashPath();
    const rest = hash
      .slice(HASH_PREFIX.length)
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");
    if (!rest) return { view: "list", key: "list:" + listPage };

    if (/^mod\/?$/i.test(rest)) {
      return { view: "mod", key: "mod" };
    }

    const withPeer = rest.match(/^with\/(\d+)\/?$/i);
    if (withPeer) {
      const peerId = safeNumber(withPeer[1]);
      if (peerId != null) {
        return { view: "peer", peerId, key: "with:" + peerId };
      }
    }

    const msg = rest.match(/^msg\/(\d+)\/([^/]+)\/?$/i);
    if (msg) {
      const peerId = safeNumber(msg[1]);
      const msgId = decodeURIComponent(msg[2]);
      if (peerId != null && msgId) {
        return { view: "read", peerId, msgId, key: "msg:" + peerId + ":" + msgId };
      }
    }

    const reply = rest.match(/^reply\/(\d+)\/([^/]+)\/?$/i);
    if (reply) {
      const peerId = safeNumber(reply[1]);
      const replyTo = decodeURIComponent(reply[2]);
      if (peerId != null && replyTo) {
        return {
          view: "compose",
          peerId,
          replyTo,
          key: "reply:" + peerId + ":" + replyTo,
        };
      }
    }

    const compose = rest.match(/^compose\/(\d+)\/?$/i);
    if (compose) {
      const peerId = safeNumber(compose[1]);
      if (peerId != null) {
        return {
          view: "compose",
          peerId,
          replyTo: "",
          key: "compose:" + peerId,
        };
      }
    }

    // Legacy chat deep-links  - ' compose to that peer.
    const dm = rest.match(/^dm\/(\d+)\/?$/i);
    if (dm) {
      const peerId = safeNumber(dm[1]);
      if (peerId != null) {
        return { view: "compose", peerId, replyTo: "", key: "compose:" + peerId };
      }
    }

    return { view: "list", key: "list:" + listPage };
  }

  function extractUserIdFromHref(href) {
    const match = safeString(href).match(/\/users\/(\d+)(?:\/|$)/i);
    return match ? safeNumber(match[1]) : null;
  }

  function getProfileUserId() {
    const pathMatch = safeString(window.location.pathname).match(
      /\/users\/(\d+)/i,
    );
    if (pathMatch) return safeNumber(pathMatch[1]);
    const link = document.querySelector(
      "#Body .profile-header a[href*='/users/'], .profile-header a[href*='/users/']",
    );
    return extractUserIdFromHref(link?.getAttribute("href") || "");
  }

  function isPlaceholderName(name) {
    const n = safeString(name).trim().toLowerCase();
    return (
      !n ||
      n === "profile" ||
      n === "my vortex" ||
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
    return userId != null ? "Player " + userId : "Player";
  }

  function formatDate(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || Number.isNaN(d.getTime())) return "";
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const yyyy = d.getFullYear();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return mm + "/" + dd + "/" + yyyy + " " + h + ":" + m + " " + ampm;
  }

  function subjectFromBody(body, isReply) {
    const line = safeString(body)
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((s) => s.trim())
      .find((s) => s && !/^-+original message-+$/i.test(s));
    let subject = safeString(line || "Message").slice(0, 60);
    if (subject.length >= 60) subject += "...";
    if (isReply && !/^re:/i.test(subject)) subject = "RE: " + subject;
    return subject;
  }

  function messageKey(peerId, msgId) {
    return String(peerId) + ":" + String(msgId);
  }

  function api(path, options = {}) {
    if (!Api?.api) return Promise.reject(new Error("API unavailable"));
    const method = String(options.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD" && Api.apiAuth) {
      return Api.apiAuth(path, options);
    }
    return Api.api(path, options);
  }

  function canSeeInboxMod() {
    return Boolean(Roles()?.canInboxLogs?.() || Roles()?.canInboxMute?.());
  }

  function canMuteInbox() {
    return Boolean(Roles()?.canInboxMute?.());
  }

  function canSeeInboxLogs() {
    return Boolean(Roles()?.canInboxLogs?.());
  }

  function isDeletedText(value) {
    return safeString(value).trim().toUpperCase() === DELETED_MARK;
  }

  async function resolveUsername(userId, fallback) {
    const id = safeNumber(userId);
    const fb = cleanAuthorName(fallback, id);
    if (id == null) return fb;
    try {
      const res = await fetch(`/api/users/${id}`, {
        credentials: "same-origin",
        cache: "default",
      });
      if (!res.ok) return fb;
      const data = await res.json();
      return cleanAuthorName(
        data?.username || data?.display_name || data?.name,
        id,
      );
    } catch {
      return fb;
    }
  }

  const avatarMem = new Map();

  function isUsableAvatarSrc(src) {
    const s = safeString(src).trim();
    if (!s) return false;
    if (s.startsWith("data:image/")) return true;
    if (/^https?:\/\//i.test(s)) return true;
    if (s.startsWith("//") || (s.startsWith("/") && s.length > 1)) return true;
    return false;
  }

  async function hydrateForumAvatars(root) {
    if (!root) return;
    const imgs = [...root.querySelectorAll("img.vortex07-forum-avatar[data-uid]")];
    const need = [];
    const seen = new Set();

    imgs.forEach((img) => {
      const uid = String(img.getAttribute("data-uid") || "");
      if (!/^\d+$/.test(uid)) return;
      if (avatarMem.has(uid)) {
        img.src = avatarMem.get(uid);
        return;
      }
      if (seen.has(uid)) return;
      seen.add(uid);
      need.push(uid);
    });

    if (!need.length) return;

    try {
      const res = await fetch(
        `/api/users/avatar-pictures?ids=${need.join(",")}`,
        { credentials: "same-origin", cache: "default" },
      );
      if (!res.ok) return;
      const map = await res.json();
      if (!map || typeof map !== "object") return;
      need.forEach((uid) => {
        const src = String(map[uid] ?? map[String(uid)] ?? "").trim();
        if (!isUsableAvatarSrc(src)) return;
        const next = src.startsWith("//") ? "https:" + src : src;
        avatarMem.set(uid, next);
        root
          .querySelectorAll(`img.vortex07-forum-avatar[data-uid="${uid}"]`)
          .forEach((el) => {
            el.src = next;
          });
      });
    } catch (_err) {
      /* placeholders stay */
    }
  }

  function readNavMe() {
    const selectors = [
      ".navbar #my-profile-btn",
      "a#my-profile-btn",
      ".navbar .navbar-avatar[href*='/users/']",
      "[data-vortex07-nav='profile'][href*='/users/']",
    ];
    for (const sel of selectors) {
      const link = document.querySelector(sel);
      if (!link) continue;
      const id = extractUserIdFromHref(link.getAttribute("href") || "");
      if (id === null) continue;
      return { authorId: id, authorName: "" };
    }
    return null;
  }

  async function ensureMe() {
    const nav = readNavMe();
    if (nav && cachedMe && cachedMe.authorId !== nav.authorId) {
      cachedMe = null;
      Api?.clearMeCache?.();
      Roles()?.clear?.();
    }
    if (cachedMe?.authorId != null) {
      try {
        await Roles()?.refresh?.();
      } catch {
        /* ignore */
      }
      return cachedMe;
    }

    // Page /me first (cached, first-party)  -  avoid SW force resolve on every call.
    try {
      const me = await Api?.getMe?.();
      if (me) {
        const id =
          safeNumber(me?.id ?? me?.user_id ?? me?.userId) ?? nav?.authorId;
        const name =
          me?.username ||
          me?.display_name ||
          me?.displayName ||
          me?.name ||
          "";
        if (id != null) {
          cachedMe = {
            authorId: id,
            authorName: cleanAuthorName(name, id),
          };
          try {
            await Roles()?.refresh?.({ force: true });
          } catch {
            /* ignore */
          }
          return cachedMe;
        }
      }
    } catch {
      /* fall through */
    }

    try {
      const writeMe = await Api?.resolveWriteMe?.();
      const id = safeNumber(writeMe?.id);
      if (id != null) {
        cachedMe = {
          authorId: id,
          authorName: cleanAuthorName(writeMe.username, id),
        };
        try {
          await Roles()?.refresh?.({ force: true });
        } catch {
          /* ignore */
        }
        return cachedMe;
      }
    } catch {
      /* fall through */
    }

    if (nav?.authorId != null) {
      cachedMe = {
        authorId: nav.authorId,
        authorName: "Player " + nav.authorId,
      };
      return cachedMe;
    }

    return { authorId: null, authorName: "" };
  }

  function ensureBodyHost() {
    return (
      document.querySelector("#Container #Body") ||
      document.querySelector("#Body") ||
      document.querySelector(".page") ||
      document.body
    );
  }

  function teardownInbox() {
    if (chatPollTimer) {
      clearInterval(chatPollTimer);
      chatPollTimer = null;
    }
    document.documentElement.classList.remove("vortex07-inbox-page");
    document.getElementById(ROOT_ID)?.remove();
    document.querySelectorAll("[data-vortex07-inbox-hidden]").forEach((el) => {
      el.hidden = false;
      el.removeAttribute("data-vortex07-inbox-hidden");
    });
    lastRouteKey = "";
  }

  function ensureRoot() {
    const host = ensureBodyHost();
    [...host.children].forEach((child) => {
      if (child.id === ROOT_ID) return;
      if (child.getAttribute("data-vortex07-inbox-hidden") === "1") return;
      if (child.id === "vortex07-forum-root") return;
      child.setAttribute("data-vortex07-inbox-hidden", "1");
      child.hidden = true;
    });

    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement("div");
      root.id = ROOT_ID;
      root.className = "vortex07-inbox";
      host.appendChild(root);
    }
    return root;
  }

  function setStatus(root, text, isError) {
    const el = root.querySelector(".vortex07-inbox-status");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("is-error", Boolean(isError && text));
    if (isError && text) {
      global.Vortex07XpNotifications?.showBalloon({
        title: "Vortex07 Inbox",
        message: text,
        type: "warning",
        anchor: el,
      });
    }
  }

  function goHash(tail) {
    const hash = tail ? HASH_PREFIX + "/" + String(tail).replace(/^\/+/, "") : HASH_PREFIX;
    if (safeString(window.location.pathname).replace(/\/$/, "") !== "/home") {
      window.location.assign("/home#" + hash);
      return;
    }
    window.location.hash = hash;
  }

  function navigateToInbox() {
    listPage = 1;
    goHash("");
  }

  function navigateToRead(peerId, msgId) {
    goHash("msg/" + peerId + "/" + encodeURIComponent(msgId));
  }

  function navigateToCompose(peerId, replyTo) {
    const id = safeNumber(peerId);
    if (id == null) return;
    if (replyTo) {
      goHash("reply/" + id + "/" + encodeURIComponent(replyTo));
      return;
    }
    goHash("compose/" + id);
  }

  async function loadThread(peerId, me, peerNameHint) {
    const id = safeNumber(peerId);
    if (id == null || me.authorId == null) return null;
    if (threadCache.has(id)) return threadCache.get(id);

    try {
      const data = await api(
        `/v1/dm/thread?peerId=${encodeURIComponent(id)}&actorId=${encodeURIComponent(me.authorId)}`,
      );
      const entry = {
        peerName: cleanAuthorName(
          data.peerName || data.title || peerNameHint || "",
          id,
        ),
        muted: Boolean(data.muted),
        messages: Array.isArray(data.messages) ? data.messages : [],
      };
      threadCache.set(id, entry);
      return entry;
    } catch {
      try {
        const data2 = await api(
          `/v1/dm/threads/${encodeURIComponent(id)}?actorId=${encodeURIComponent(me.authorId)}`,
        );
        const entry2 = {
          peerName: cleanAuthorName(
            data2.peerName || data2.title || peerNameHint || "",
            id,
          ),
          muted: Boolean(data2.muted),
          messages: Array.isArray(data2.messages) ? data2.messages : [],
        };
        threadCache.set(id, entry2);
        return entry2;
      } catch (_err) {
        return {
          peerName: peerNameHint || "Player " + id,
          muted: false,
          messages: [],
        };
      }
    }
  }

  function peerLabel(c) {
    const id = safeNumber(c?.peerId);
    return cleanAuthorName(
      c?.peerName || c?.name || c?.username || "",
      id,
    );
  }

  function messageSortAt(iso) {
    const t = iso ? new Date(iso).getTime() : NaN;
    return Number.isFinite(t) ? t : 0;
  }

  function messagesFromThread(peerId, thread, me, unreadHint) {
    const msgs = thread.messages || [];
    const rows = [];
    msgs.forEach((m, idx) => {
      const from = safeNumber(m.from);
      if (from == null) return;
      if (from === me.authorId) return;
      const msgId = safeString(m.id || m._id || idx);
      const createdAt = safeString(m.createdAt || "");
      rows.push({
        key: messageKey(peerId, msgId),
        id: msgId,
        peerId,
        peerName: thread.peerName,
        from,
        fromName: cleanAuthorName(m.authorName || thread.peerName, from),
        subject: subjectFromBody(m.body, idx > 0),
        body: safeString(m.body || ""),
        createdAt,
        unread: Boolean(unreadHint) && idx === msgs.length - 1,
        sortAt: messageSortAt(createdAt),
      });
    });
    return rows;
  }

  /**
   * Expand inbox conversations into individual messages, newest first.
   * Threads load in parallel batches so we stay quick.
   */
  async function loadFlatInbox(me) {
    try {
      const data = await api("/v1/dm/inbox");
      const conversations = (
        Array.isArray(data?.conversations) ? data.conversations : []
      ).filter((c) => c.kind !== "gc" && !c.groupId);

      inboxConversations = conversations
        .slice(0, MAX_PEERS)
        .map((c) => {
          const peerId = safeNumber(c.peerId);
          if (peerId == null) return null;
          return {
            peerId,
            peerName: peerLabel(c),
            unread: Math.max(0, Number(c.unread) || 0),
            lastPreview: c.lastPreview || "",
            updatedAt: c.updatedAt || "",
          };
        })
        .filter(Boolean);
      const rows = [];
      for (let i = 0; i < inboxConversations.length; i += FETCH_BATCH) {
        const batch = inboxConversations.slice(i, i + FETCH_BATCH);
        const parts = await Promise.all(
          batch.map(async (c) => {
            try {
              const thread = await loadThread(c.peerId, me, c.peerName);
              if (!thread) return [];
              return messagesFromThread(c.peerId, thread, me, c.unread > 0);
            } catch {
              return [];
            }
          }),
        );
        parts.forEach((list) => rows.push(...list));
      }

      rows.sort((a, b) => {
        if (b.sortAt !== a.sortAt) return b.sortAt - a.sortAt;
        return String(b.id).localeCompare(String(a.id));
      });
      inboxMessages = rows;
      return inboxConversations;
    } catch (err) {
      console.warn("loadFlatInbox fallback", err);
      inboxConversations = [];
      return [];
    }
  }

  function findMessage(peerId, msgId) {
    const key = messageKey(peerId, msgId);
    return inboxMessages.find((m) => m.key === key) || null;
  }

  function inboxTabsHtml(active, showMod) {
    return `
      <div class="vortex07-inbox-tabs" role="tablist">
        <a class="vortex07-inbox-tab${active === "inbox" ? " is-active" : ""}" href="${inboxHref()}" data-inbox-tab="inbox">Inbox</a>
        ${
          showMod
            ? `<a class="vortex07-inbox-tab${active === "mod" ? " is-active" : ""}" href="${inboxHref("mod")}" data-inbox-tab="mod">Moderation</a>`
            : ""
        }
      </div>
    `;
  }

  let activeChatPeerId = null;

  function updateSidebarConversations(main, me) {
    const listEl = main?.querySelector("[data-msg-conv-list]");
    if (!listEl) return;
    const searchInput = main.querySelector(".vortex07-msg-search");
    const query = (searchInput?.value || "").toLowerCase().trim();

    listEl.innerHTML = inboxConversations.length
      ? inboxConversations
          .map(
            (c) => `
      <div class="vortex07-msg-item${c.peerId === activeChatPeerId ? " is-active" : ""}" data-peer-id="${escapeHtml(c.peerId)}">
        <img class="vortex07-forum-avatar vortex07-msg-avatar" data-uid="${escapeHtml(c.peerId)}" alt="" width="34" height="34" decoding="async" />
        <div class="vortex07-msg-info">
          <div class="vortex07-msg-name-row">
            <span class="vortex07-msg-name">${escapeHtml(c.peerName)}</span>
            <span class="vortex07-msg-time">${escapeHtml(formatDate(c.updatedAt || ""))}</span>
          </div>
          <div class="vortex07-msg-snippet">${escapeHtml(c.lastPreview || "Conversation")}</div>
        </div>
        ${c.unread > 0 ? `<span class="vortex07-msg-badge">${c.unread}</span>` : ""}
      </div>
    `,
          )
          .join("")
      : `<div class="vortex07-msg-empty-state">No conversations yet.</div>`;

    void hydrateForumAvatars(listEl);

    if (query) {
      listEl.querySelectorAll(".vortex07-msg-item").forEach((item) => {
        const name =
          item
            .querySelector(".vortex07-msg-name")
            ?.textContent.toLowerCase() || "";
        const snippet =
          item
            .querySelector(".vortex07-msg-snippet")
            ?.textContent.toLowerCase() || "";
        const matches = name.includes(query) || snippet.includes(query);
        item.style.display = matches ? "flex" : "none";
      });
    }

    const chatPane = main.querySelector("[data-msg-chat-pane]");
    listEl.querySelectorAll(".vortex07-msg-item").forEach((item) => {
      item.addEventListener("click", () => {
        const peerId = safeNumber(item.getAttribute("data-peer-id"));
        if (peerId == null) return;
        activeChatPeerId = peerId;
        listEl
          .querySelectorAll(".vortex07-msg-item")
          .forEach((el) => el.classList.remove("is-active"));
        item.classList.add("is-active");
        if (chatPane) void renderMessengerChat(chatPane, peerId, me, main);
      });
    });
  }

  async function refreshActiveChat(chatPane, peerId, me, main) {
    if (!chatPane || peerId == null || me?.authorId == null) return;
    try {
      threadCache.delete(Number(peerId));
      const thread = await loadThread(peerId, me);
      if (!thread) return;
      const stream = chatPane.querySelector(".vortex07-msg-stream");
      if (!stream) return;
      const currentCount = stream.querySelectorAll(".vortex07-msg-bubble-wrap").length;
      const messages = thread.messages || [];
      if (messages.length === currentCount) return;

      const isScrolledToBottom =
        stream.scrollHeight - stream.scrollTop <= stream.clientHeight + 60;

      stream.innerHTML = messages.length
        ? messages
            .map((m) => {
              const fromMe = m.from === me.authorId;
              const deleted = isDeletedText(m.body);
              return `
        <div class="vortex07-msg-bubble-wrap ${fromMe ? "is-outgoing" : "is-incoming"}">
          ${!fromMe ? `<img class="vortex07-forum-avatar" data-uid="${escapeHtml(m.from)}" width="24" height="24" decoding="async" />` : ""}
          <div class="vortex07-msg-bubble">
            <div class="vortex07-msg-bubble-text${deleted ? " is-deleted" : ""}">${escapeHtml(deleted ? DELETED_MARK : m.body)}</div>
            <div class="vortex07-msg-bubble-time">${escapeHtml(formatDate(m.createdAt))}</div>
          </div>
        </div>
      `;
            })
            .join("")
        : `<div class="vortex07-msg-empty-state">No messages in this chat yet. Send the first message below!</div>`;

      if (global.Vortex07Badges?.scheduleEnhance) {
        global.Vortex07Badges.scheduleEnhance(stream);
      }
      void hydrateForumAvatars(stream);

      if (isScrolledToBottom) {
        stream.scrollTop = stream.scrollHeight;
      }

      await loadFlatInbox(me);
      if (main) updateSidebarConversations(main, me);
    } catch {
      /* background poll ignore */
    }
  }

  async function renderMessengerChat(chatPane, peerId, me, main) {
    chatPane.innerHTML = `<div class="vortex07-msg-empty-state">Loading conversation...</div>`;
    const thread = await loadThread(peerId, me);
    if (!thread) {
      chatPane.innerHTML = `<div class="vortex07-msg-empty-state">Failed to load conversation.</div>`;
      return;
    }
    const messages = thread.messages || [];
    const peerName = thread.peerName || ("Player " + peerId);

    chatPane.innerHTML = `
      <div class="vortex07-msg-header">
        <div class="vortex07-msg-header-user">
          <img class="vortex07-forum-avatar vortex07-msg-header-avatar" data-uid="${escapeHtml(peerId)}" alt="" width="26" height="26" decoding="async" />
          <div class="vortex07-msg-header-name">${escapeHtml(peerName)}</div>
        </div>
        <div class="vortex07-msg-header-actions">
          <a href="/users/${escapeHtml(peerId)}/profile" class="rbx-2007-btn" style="text-decoration:none;">View Profile</a>
        </div>
      </div>
      <div class="vortex07-msg-stream">
        ${
          messages.length
            ? messages
                .map((m) => {
                  const fromMe = m.from === me.authorId;
                  const deleted = isDeletedText(m.body);
                  return `
            <div class="vortex07-msg-bubble-wrap ${fromMe ? "is-outgoing" : "is-incoming"}">
              ${!fromMe ? `<img class="vortex07-forum-avatar" data-uid="${escapeHtml(m.from)}" width="24" height="24" decoding="async" />` : ""}
              <div class="vortex07-msg-bubble">
                <div class="vortex07-msg-bubble-text${deleted ? " is-deleted" : ""}">${escapeHtml(deleted ? DELETED_MARK : m.body)}</div>
                <div class="vortex07-msg-bubble-time">${escapeHtml(formatDate(m.createdAt))}</div>
              </div>
            </div>
          `;
                })
                .join("")
            : `<div class="vortex07-msg-empty-state">No messages in this chat yet. Send the first message below!</div>`
        }
      </div>
      <div class="vortex07-msg-composer">
        <textarea class="vortex07-msg-composer-input" placeholder="Type a message... (Press Enter to send)" maxlength="${BODY_MAX}" rows="2"></textarea>
        <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-msg-composer-send">Send</button>
      </div>
    `;

    const stream = chatPane.querySelector(".vortex07-msg-stream");
    if (stream) stream.scrollTop = stream.scrollHeight;

    if (global.Vortex07Badges?.scheduleEnhance) {
      global.Vortex07Badges.scheduleEnhance(chatPane);
    }
    void hydrateForumAvatars(chatPane);

    const input = chatPane.querySelector(".vortex07-msg-composer-input");
    const sendBtn = chatPane.querySelector(".vortex07-msg-composer-send");

    async function sendMsg() {
      const text = (input.value || "").trim();
      if (!text) return;
      input.value = "";
      sendBtn.disabled = true;

      try {
        await api(`/v1/dm/threads/${encodeURIComponent(peerId)}/messages`, {
          method: "POST",
          body: JSON.stringify({
            actorId: me.authorId,
            authorName: me.authorName,
            peerName: peerName || undefined,
            body: text,
          }),
        });
        threadCache.delete(Number(peerId));
        await renderMessengerChat(chatPane, peerId, me, main);
        await loadFlatInbox(me);
        if (main) updateSidebarConversations(main, me);
      } catch (err) {
        input.value = text;
        const code = err?.data?.error;
        let msg = err?.data?.reason || err?.data?.message || err?.message || "Network error";
        if (code === "muted") {
          msg = "You are restricted from sending messages.";
        } else if (code === "peer-muted") {
          msg = "This user cannot receive messages.";
        } else if (code === "rate-limited") {
          msg = "Slow down - try again in a second.";
        }
        if (typeof msg === "object") msg = JSON.stringify(msg);
        alert("Failed to send message: " + msg);
      } finally {
        sendBtn.disabled = false;
      }
    }

    sendBtn?.addEventListener("click", sendMsg);
    input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMsg();
      }
    });
  }

  async function renderList(root, initialPeerId) {
    const me = await ensureMe();
    await Roles()?.refresh?.();
    const showMod = canSeeInboxMod();

    root.innerHTML = `
      <div class="vortex07-inbox-topbar">
        ${inboxTabsHtml("inbox", showMod)}
        <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-msg-new-btn">+ New Message</button>
      </div>
      <p class="vortex07-inbox-status" aria-live="polite"></p>
      <div class="vortex07-inbox-main" data-inbox-list>
        <div class="vortex07-inbox-empty">Loading conversations...</div>
      </div>
    `;

    const main = root.querySelector("[data-inbox-list]");
    if (me.authorId === null) {
      main.innerHTML = `<div class="vortex07-inbox-empty">Log in to view messages.</div>`;
      return;
    }

    try {
      if (!inboxConversations.length) {
        await loadFlatInbox(me);
      }

      if (!activeChatPeerId && initialPeerId) {
        activeChatPeerId = initialPeerId;
      }
      if (!activeChatPeerId && inboxConversations.length) {
        activeChatPeerId = inboxConversations[0].peerId;
      }

      main.innerHTML = `
        <div class="vortex07-messenger">
          <div class="vortex07-msg-sidebar">
            <div class="vortex07-msg-search-wrap">
              <input type="text" class="vortex07-msg-search" placeholder="Search conversations..." />
            </div>
            <div class="vortex07-msg-list" data-msg-conv-list></div>
          </div>
          <div class="vortex07-msg-chat" data-msg-chat-pane>
            <div class="vortex07-msg-empty-state">Select a conversation on the left to start messaging.</div>
          </div>
        </div>
      `;

      updateSidebarConversations(main, me);

      const chatPane = main.querySelector("[data-msg-chat-pane]");
      if (activeChatPeerId && chatPane) {
        void renderMessengerChat(chatPane, activeChatPeerId, me, main);
      }

      const searchInput = main.querySelector(".vortex07-msg-search");
      if (searchInput) {
        searchInput.addEventListener("input", () => {
          const query = searchInput.value.toLowerCase().trim();
          main.querySelectorAll(".vortex07-msg-item").forEach((item) => {
            const name =
              item
                .querySelector(".vortex07-msg-name")
                ?.textContent.toLowerCase() || "";
            const snippet =
              item
                .querySelector(".vortex07-msg-snippet")
                ?.textContent.toLowerCase() || "";
            const matches = name.includes(query) || snippet.includes(query);
            item.style.display = matches ? "flex" : "none";
          });
        });
      }

      root
        .querySelector(".vortex07-msg-new-btn")
        ?.addEventListener("click", () => {
          const targetId = prompt(
            "Enter the User ID of the player you want to message:",
          );
          if (targetId && /^\d+$/.test(targetId.trim())) {
            const id = Number(targetId.trim());
            activeChatPeerId = id;
            void renderList(root, id);
          }
        });

      applyUnreadCount(
        inboxConversations.reduce((n, c) => n + (Number(c.unread) || 0), 0),
      );
      setStatus(root, "");

      if (chatPollTimer) clearInterval(chatPollTimer);
      chatPollTimer = setInterval(() => {
        if (document.hidden || !isInboxRoute()) return;
        const pane = root.querySelector("[data-msg-chat-pane]");
        if (activeChatPeerId && pane) {
          void refreshActiveChat(pane, activeChatPeerId, me, main);
        }
      }, 4000);
    } catch (err) {
      main.innerHTML = `<div class="vortex07-inbox-empty">Failed to load conversations.</div>`;
      setStatus(root, String(err.message || "Load failed"), true);
    }
  }

  async function resolveMessage(peerId, msgId, me) {
    let row = findMessage(peerId, msgId);
    if (row) return row;

    const thread = await loadThread(peerId, me, "");
    if (!thread) return null;
    const msgs = thread.messages;
    const idx = msgs.findIndex(
      (m, i) => safeString(m.id || m._id || i) === safeString(msgId),
    );
    const m = idx >= 0 ? msgs[idx] : null;
    if (!m) return null;
    const from = safeNumber(m.from);
    const createdAt = safeString(m.createdAt || "");
    return {
      key: messageKey(peerId, msgId),
      id: safeString(msgId),
      peerId,
      peerName: thread.peerName,
      from,
      fromName: cleanAuthorName(m.authorName || thread.peerName, from),
      subject: subjectFromBody(m.body, idx > 0),
      body: safeString(m.body || ""),
      createdAt,
      unread: false,
      sortAt: messageSortAt(createdAt),
    };
  }

  async function renderRead(root, peerId, msgId) {
    const me = await ensureMe();
    const showMod = canSeeInboxMod();
    root.innerHTML = `
      <p class="vortex07-inbox-status" aria-live="polite">Loading...</p>
      ${inboxTabsHtml("inbox", showMod)}
      <div class="vortex07-inbox-main" data-inbox-read></div>
    `;
    const host = root.querySelector("[data-inbox-read]");

    if (me.authorId === null) {
      host.innerHTML = `<div class="vortex07-inbox-empty">Log in to view messages.</div>`;
      setStatus(root, "Not signed in", true);
      return;
    }

    try {
      const msg = await resolveMessage(peerId, msgId, me);
      if (!msg) {
        host.innerHTML = `<div class="vortex07-inbox-empty">Message not found.</div>`;
        setStatus(root, "");
        return;
      }

      const deleted = isDeletedText(msg.body);
      const subject = deleted ? DELETED_MARK : msg.subject;
      const body = deleted ? DELETED_MARK : msg.body;

      host.innerHTML = `
        <h2 class="vortex07-inbox-heading">Private Message</h2>
        <table class="vortex07-inbox-meta">
          <tr><td class="lbl">From:</td><td><a href="/users/${escapeHtml(msg.from)}/profile">${escapeHtml(msg.fromName)}</a></td></tr>
          <tr><td class="lbl">Subject:</td><td class="${deleted ? "is-deleted" : ""}">${escapeHtml(subject)}</td></tr>
          <tr><td class="lbl">Date:</td><td>${escapeHtml(formatDate(msg.createdAt))}</td></tr>
        </table>
        <div class="vortex07-inbox-body${deleted ? " is-deleted" : ""}">${escapeHtml(body)}</div>
        <div class="vortex07-inbox-actions">
          ${deleted ? "" : `<button type="button" class="rbx-2007-btn rbx-2007-btn-primary" data-inbox-reply>Reply</button>`}
          <a class="rbx-2007-btn" href="${inboxHref()}">Back</a>
        </div>
      `;

      host.querySelector("[data-inbox-reply]")?.addEventListener("click", () => {
        navigateToCompose(msg.peerId, msg.id);
      });

      setStatus(root, "");
    } catch (err) {
      host.innerHTML = `<div class="vortex07-inbox-empty">Could not open message.</div>`;
      setStatus(root, String(err.message || "Load failed"), true);
    }
  }

  async function renderMod(root) {
    const me = await ensureMe();
    if (!canSeeInboxMod()) {
      root.innerHTML = `
        ${inboxTabsHtml("inbox", false)}
        <div class="vortex07-inbox-empty">Forbidden.</div>
      `;
      return;
    }

    const showMute = canMuteInbox();
    const showLogs = canSeeInboxLogs();
    const muteTools = showMute
      ? `
        <div class="vortex07-inbox-mod-tools">
          <label>User id
            <input type="number" id="vortex07-inbox-mute-id" name="userId" min="1" class="vortex07-inbox-mute-id" placeholder="12345" />
          </label>
          <label>Reason
            <input type="text" id="vortex07-inbox-mute-reason" name="reason" class="vortex07-inbox-mute-reason" maxlength="200" placeholder="Harassment / spam" />
          </label>
          <div class="vortex07-inbox-mod-actions">
            <button type="button" class="rbx-2007-btn rbx-2007-btn-primary vortex07-inbox-mute-btn">Restrict messaging</button>
             <button type="button" class="rbx-2007-btn vortex07-inbox-unmute-btn">Unrestrict</button>
          </div>
        </div>`
      : `<p class="vortex07-inbox-mod-help">Staff view: chat logs only. Mute tools require Mod or Dev.</p>`;

    const mutedCol = showMute
      ? `<div>
            <h4>Muted users</h4>
            <div class="vortex07-inbox-muted-list" data-inbox-muted></div>
          </div>`
      : "";

    const logsCol = showLogs
      ? `<div>
            <h4>Recent chat log</h4>
            <div class="vortex07-inbox-log-list" data-inbox-logs></div>
          </div>`
      : "";

    root.innerHTML = `
      <p class="vortex07-inbox-status" aria-live="polite"></p>
      ${inboxTabsHtml("mod", true)}
      <div class="vortex07-inbox-mod vortex07-xp-panel">
        <div class="vortex07-inbox-mod-banner">Inbox Moderation</div>
        ${muteTools}
        <p class="vortex07-inbox-mod-status" data-inbox-mod-status></p>
        <div class="vortex07-inbox-mod-cols">
          ${mutedCol}
          ${logsCol}
        </div>
      </div>
    `;

    if (showMute) {
      root
        .querySelector(".vortex07-inbox-mute-btn")
        ?.addEventListener("click", () => void modMute(root, true));
      root
        .querySelector(".vortex07-inbox-unmute-btn")
        ?.addEventListener("click", () => void modMute(root, false));
    }

    await loadMod(root);
  }

  function setModStatus(root, text, isError) {
    const el = root.querySelector("[data-inbox-mod-status]");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("is-error", Boolean(isError));
    if (isError && text) {
      global.Vortex07XpNotifications?.showBalloon({
        title: "Vortex07 Inbox Mod",
        message: text,
        type: "error",
        anchor: el,
      });
    }
  }

  async function loadMod(root) {
    const me = await ensureMe();
    if (!canSeeInboxMod()) return;
    setModStatus(root, "Loading...");
    try {
      const showMute = canMuteInbox();
      const showLogs = canSeeInboxLogs();
      const mutedData = showMute
        ? await api(
            `/v1/dm/mod/muted?actorId=${encodeURIComponent(me.authorId)}`,
          )
        : { muted: [] };
      const logsData = showLogs
        ? await api(
            `/v1/dm/mod/logs?actorId=${encodeURIComponent(me.authorId)}&limit=60`,
          )
        : { logs: [] };
      const mutedEl = root.querySelector("[data-inbox-muted]");
      const logsEl = root.querySelector("[data-inbox-logs]");
      const muted = Array.isArray(mutedData.muted) ? mutedData.muted : [];
      const logs = Array.isArray(logsData.logs) ? logsData.logs : [];

      if (showMute && mutedEl) {
        const mutedRows = await Promise.all(
          muted.map(async (m) => {
            const name =
              m.userName ||
              (await resolveUsername(m.userId, "")) ||
              String(m.userId);
            return `
          <div class="vortex07-inbox-mod-row">
            <a href="/users/${escapeHtml(m.userId)}/profile">${escapeHtml(name)}</a>
            <span>${escapeHtml(m.reason || "muted")}</span>
            <button type="button" class="rbx-2007-btn rbx-2007-btn-primary" data-unmute-id="${escapeHtml(m.userId)}">Unrestrict</button>
          </div>`;
          }),
        );
        mutedEl.innerHTML = mutedRows.length
          ? mutedRows.join("")
          : `<div class="vortex07-inbox-empty">Nobody muted.</div>`;
        mutedEl.querySelectorAll("[data-unmute-id]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const id = btn.getAttribute("data-unmute-id");
            const input = root.querySelector(".vortex07-inbox-mute-id");
            if (input) input.value = id;
            await modMute(root, false);
          });
        });
      }

      if (showLogs && logsEl) {
        const logRows = await Promise.all(
          logs.map(async (l) => {
            const fromId = safeNumber(l.from);
            const toId = safeNumber(l.to);
            const isGc = Boolean(l.groupId) || toId === null;
            const fromName =
              l.fromName ||
              (fromId !== null ? await resolveUsername(fromId, "") : "?") ||
              String(l.from || "?");
            const toName = isGc
              ? l.toName || l.groupName || "Group chat"
              : l.toName ||
                (toId !== null ? await resolveUsername(toId, "") : "?") ||
                String(l.to || "?");
            const body = isDeletedText(l.body) ? DELETED_MARK : l.body || "";
            const toLink = isGc
              ? `<span>${escapeHtml(toName)}</span>`
              : `<a href="/users/${escapeHtml(toId)}/profile">${escapeHtml(toName)}</a>`;
            return `
          <div class="vortex07-inbox-log-row">
            <div class="vortex07-inbox-log-meta">
              <a href="/users/${escapeHtml(fromId)}/profile">${escapeHtml(fromName)}</a>
               &rarr;
              ${toLink}
              | ${escapeHtml(formatDate(l.createdAt))}
            </div>
            <div class="vortex07-inbox-log-body${isDeletedText(body) ? " is-deleted" : ""}">${escapeHtml(body)}</div>
          </div>`;
          }),
        );
        logsEl.innerHTML = logRows.length
          ? logRows.join("")
          : `<div class="vortex07-inbox-empty">No recent messages.</div>`;
      }
      setModStatus(root, "");
    } catch (err) {
      setModStatus(root, String(err.message || "Mod load failed"), true);
    }
  }

  async function modMute(root, mute) {
    const me = await ensureMe();
    if (!canMuteInbox()) {
      setModStatus(root, "Forbidden", true);
      return;
    }
    const targetId = root.querySelector(".vortex07-inbox-mute-id")?.value;
    const reason = root.querySelector(".vortex07-inbox-mute-reason")?.value;
    if (!safeNumber(targetId)) {
      setModStatus(root, "Enter a user id.", true);
      return;
    }
    setModStatus(root, mute ? "Restricting..." : "Unrestricting...");
    try {
      await api(mute ? "/v1/dm/mod/mute" : "/v1/dm/mod/unmute", {
        method: "POST",
        body: JSON.stringify({
          actorId: me.authorId,
          targetId: Number(targetId),
          reason: reason || undefined,
        }),
      });
      setModStatus(root, mute ? "User restricted." : "User unrestricted.");
      await loadMod(root);
    } catch (err) {
      const raw = String(err.message || "Failed");
      let msg = raw;
      if (/cannot-mute-dev/i.test(raw)) {
        msg = "Cannot restrict another Extension Developer.";
      } else if (/cannot-mute-mod/i.test(raw)) {
        msg = "Cannot restrict staff or moderators.";
      } else if (/bad-target/i.test(raw)) {
        msg = "Invalid user ID.";
      }
      setModStatus(root, msg, true);
    }
  }

  async function renderCompose(root, peerId, replyTo) {
    const me = await ensureMe();
    let peerName = "Player " + peerId;
    let subject = "Message";
    let quoted = "";
    let muted = false;

    root.innerHTML = `
      <p class="vortex07-inbox-status" aria-live="polite">Loading...</p>
      <div class="vortex07-inbox-main" data-inbox-compose></div>
    `;
    const host = root.querySelector("[data-inbox-compose]");

    if (me.authorId === null) {
      host.innerHTML = `<div class="vortex07-inbox-empty">Log in to send messages.</div>`;
      setStatus(root, "Not signed in", true);
      return;
    }

    try {
      const thread = await loadThread(peerId, me, "");
      if (thread) {
        peerName = thread.peerName;
        muted = thread.muted;
      }

      if (replyTo) {
        const original = await resolveMessage(peerId, replyTo, me);
        if (original) {
          subject = /^re:/i.test(original.subject)
            ? original.subject
            : "RE: " + original.subject;
          quoted =
            "\n\n-----Original Message-----\nFrom: " +
            original.fromName +
            "\nSent: " +
            formatDate(original.createdAt) +
            "\n\n" +
            original.body;
        }
      }
    } catch {
      /* compose with defaults */
    }

    host.innerHTML = `
      <h2 class="vortex07-inbox-heading">${replyTo ? "Reply" : "New Message"}</h2>
      <table class="vortex07-inbox-meta">
        <tr><td class="lbl">To:</td><td><a href="/users/${escapeHtml(peerId)}/profile">${escapeHtml(peerName)}</a></td></tr>
        <tr>
          <td class="lbl">Subject:</td>
          <td><input type="text" class="vortex07-inbox-subject" maxlength="80" value="${escapeHtml(subject)}" /></td>
        </tr>
      </table>
      <textarea class="vortex07-inbox-input" maxlength="${BODY_MAX}" rows="12">${escapeHtml(quoted)}</textarea>
      <div class="vortex07-inbox-actions">
        <button type="button" class="rbx-2007-btn rbx-2007-btn-primary" data-inbox-send ${muted ? "disabled" : ""}>Send</button>
        <a class="rbx-2007-btn" href="${inboxHref()}">Cancel</a>
        <span class="vortex07-inbox-chars" data-inbox-chars>0 / ${BODY_MAX}</span>
      </div>
    `;

    const input = host.querySelector(".vortex07-inbox-input");
    const chars = host.querySelector("[data-inbox-chars]");
    const updateChars = () => {
      const n = safeString(input?.value).length;
      if (chars) {
        chars.textContent = n + " / " + BODY_MAX;
        chars.classList.toggle("is-warn", n > BODY_MAX - 80);
      }
    };
    input?.addEventListener("input", updateChars);
    updateChars();
    // Cursor at start so quoted history sits below (classic email habit).
    if (input && quoted) {
      input.focus();
      input.setSelectionRange(0, 0);
    } else {
      input?.focus();
    }

    if (muted) {
      setStatus(root, "You are restricted from sending messages.", true);
    } else {
      setStatus(root, "");
    }

    host.querySelector("[data-inbox-send]")?.addEventListener("click", () => {
      void sendMessage(root, peerId, peerName);
    });
  }

  async function sendMessage(root, peerId, peerName) {
    const me = await ensureMe();
    if (me.authorId === null) return;
    const input = root.querySelector(".vortex07-inbox-input");
    const subjectEl = root.querySelector(".vortex07-inbox-subject");
    const body = safeString(input?.value).trim();
    const subject = safeString(subjectEl?.value).trim();
    if (!body) {
      setStatus(root, "Write a message first.", true);
      input?.focus();
      return;
    }

    // Prefix subject into body when API has no subject field (classic look for reader).
    let payload = body;
    if (subject && !body.toLowerCase().startsWith(subject.toLowerCase())) {
      payload = subject + "\n\n" + body;
    }

    setStatus(root, "Sending...");
    try {
      await api(`/v1/dm/threads/${encodeURIComponent(peerId)}/messages`, {
        method: "POST",
        body: JSON.stringify({
          actorId: me.authorId,
          authorName: me.authorName,
          peerName: peerName || undefined,
          body: payload,
        }),
      });
      threadCache.delete(peerId);
      inboxConversations = [];
      inboxMessages = [];
      unreadBadgeAt = 0;
      navigateToInbox();
    } catch (err) {
      const code = err?.data?.error || err.message;
      if (code === "muted") {
        setStatus(root, "You are restricted from sending messages.", true);
        return;
      }
      if (code === "peer-muted") {
        setStatus(root, "This user cannot receive messages.", true);
        return;
      }
      if (code === "rate-limited") {
        setStatus(root, "Slow down  -  try again in a second.", true);
        return;
      }
      setStatus(root, String(err.message || "Send failed"), true);
    }
  }

  function mountHeaderButton() {
    const options =
      document.querySelector("#Container #Options") ||
      document.getElementById("Options");
    const auth =
      document.querySelector("#Container #Authentication") ||
      document.getElementById("Authentication");
    if (!options && !auth) return null;

    // Keep Inbox on the left (beside Sign Out). Clear any Alerts copy.
    document
      .querySelectorAll(
        "#Alerts .vortex07-inbox-header-btn, button.vortex07-inbox-header-btn",
      )
      .forEach((el) => el.remove());

    let btn =
      options?.querySelector("a.vortex07-inbox-header-btn") ||
      auth?.parentElement?.querySelector("a.vortex07-inbox-header-btn") ||
      auth?.querySelector("a.vortex07-inbox-header-btn");
    if (!btn) {
      btn = document.createElement("a");
      btn.className = "vortex07-inbox-header-btn vortex07-rbx-chip";
      btn.href = INBOX_ENTRY;
      btn.setAttribute("aria-label", "Inbox");
      btn.removeAttribute("title");
      btn.removeAttribute("data-vortex07-tip");
      btn.innerHTML =
        `<span class="vortex07-rbx-chip__icon vortex07-rbx-chip__icon--inbox" aria-hidden="true"></span><span class="vortex07-inbox-header-label">Inbox</span><span class="vortex07-inbox-badge" hidden>0</span>`;
    } else {
      btn.classList.add("vortex07-rbx-chip");
      btn.href = INBOX_ENTRY;
      btn.removeAttribute("title");
      btn.removeAttribute("data-vortex07-tip");
      if (!btn.querySelector(".vortex07-rbx-chip__icon--inbox")) {
        const icon = document.createElement("span");
        icon.className = "vortex07-rbx-chip__icon vortex07-rbx-chip__icon--inbox";
        icon.setAttribute("aria-hidden", "true");
        btn.insertBefore(icon, btn.firstChild);
      }
    }

    if (options) {
      if (auth && auth.parentElement === options) {
        if (btn.previousElementSibling !== auth) auth.after(btn);
      } else if (btn.parentElement !== options) {
        options.appendChild(btn);
      }
    } else if (auth && btn.parentElement !== auth) {
      auth.appendChild(btn);
    }

    btn.classList.toggle("is-active", isInboxRoute());
    return btn;
  }

  /** Rare  -  only after send / explicit refresh. Prefer applyUnreadCount from inbox. */
  async function refreshUnreadBadge(force) {
    const btn = mountHeaderButton();
    if (!btn) return;
    const now = Date.now();
    if (!force && now - unreadBadgeAt < UNREAD_TTL_MS) return;
    if (unreadBadgeInflight) return unreadBadgeInflight;

    unreadBadgeInflight = (async () => {
      try {
        const me = await ensureMe();
        if (me.authorId === null) {
          applyUnreadCount(0);
          return;
        }
        const data = await api(
          `/v1/dm/unread?actorId=${encodeURIComponent(me.authorId)}`,
        );
        applyUnreadCount(Math.max(0, Number(data.count) || 0));
      } catch {
        /* keep last badge */
      } finally {
        unreadBadgeInflight = null;
      }
    })();

    return unreadBadgeInflight;
  }

  function clearProfileBtnRetry() {
    if (profileBtnRetryTimer) {
      clearTimeout(profileBtnRetryTimer);
      profileBtnRetryTimer = null;
    }
    profileBtnRetryAttempt = 0;
  }

  function scheduleProfileBtnRetry() {
    if (profileBtnRetryAttempt >= 24) return;
    if (profileBtnRetryTimer) return;
    profileBtnRetryAttempt += 1;
    profileBtnRetryTimer = setTimeout(() => {
      profileBtnRetryTimer = null;
      if (injectProfileMessageButton()) {
        clearProfileBtnRetry();
        return;
      }
      scheduleProfileBtnRetry();
    }, 120);
  }

  function dedupeProfileMessageButtons(keep) {
    document
      .querySelectorAll("button.vortex07-inbox-profile-btn")
      .forEach((el) => {
        if (keep && el === keep) return;
        el.remove();
      });
  }

  function ensureProfileActionHost(header) {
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
    actions.className = "profile-actions vortex07-inbox-actions-host";
    anchor.after(actions);
    return actions;
  }

  function mountProfileMessageButton(header, actions, profileId) {
    let btn =
      actions.querySelector("button.vortex07-inbox-profile-btn") ||
      document.querySelector("button.vortex07-inbox-profile-btn");

    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rbx-2007-btn rbx-2007-btn-primary vortex07-inbox-profile-btn";
      btn.textContent = "Message";
      btn.addEventListener("click", () => {
        const id = safeNumber(btn.dataset.vortex07PeerId) ?? profileId;
        if (id == null) return;
        navigateToCompose(id, "");
      });
      actions.appendChild(btn);
    } else if (btn.parentElement !== actions) {
      actions.appendChild(btn);
    }

    btn.dataset.vortex07PeerId = String(profileId);
    btn.hidden = false;
    return btn;
  }

  function injectProfileMessageButton() {
    const profileId = getProfileUserId();
    if (profileId === null) {
      clearProfileBtnRetry();
      dedupeProfileMessageButtons(null);
      return false;
    }

    const header =
      document.querySelector("#Body .profile-header") ||
      document.querySelector(".profile-header");
    if (!header) {
      scheduleProfileBtnRetry();
      return false;
    }

    const actions = ensureProfileActionHost(header);
    if (!actions) {
      scheduleProfileBtnRetry();
      return false;
    }

    const nav = readNavMe();
    if (nav?.authorId != null && nav.authorId === profileId) {
      clearProfileBtnRetry();
      dedupeProfileMessageButtons(null);
      return true;
    }

    const btn = mountProfileMessageButton(header, actions, profileId);
    clearProfileBtnRetry();
    dedupeProfileMessageButtons(btn);

    const token = ++profileBtnInjectToken;
    void ensureMe().then((me) => {
      if (token !== profileBtnInjectToken) return;
      if (me.authorId === null || me.authorId === profileId) {
        dedupeProfileMessageButtons(null);
      }
    });

    const Mutuals = global.Vortex07Mutuals;
    if (Mutuals?.isFriend) {
      void Mutuals.isFriend(profileId)
        .then((friend) => {
          if (token !== profileBtnInjectToken) return;
          if (!friend) dedupeProfileMessageButtons(null);
        })
        .catch(() => {});
    }

    return true;
  }

  function applyUnreadCount(count) {
    const btn = mountHeaderButton();
    if (!btn) return;
    const n = Math.max(0, Number(count) || 0);
    const badge = btn.querySelector(".vortex07-inbox-badge");
    if (badge) {
      badge.textContent = n > 99 ? "99+" : String(n);
      badge.hidden = n <= 0;
    }
    btn.classList.toggle("has-unread", n > 0);
    unreadBadgeAt = Date.now();
  }

  /** Shell only  -  mount Inbox button, no /v1/dm/* calls. */
  function enhanceChrome() {
    if (!document.documentElement.classList.contains("vortex07-active")) {
      return false;
    }
    mountHeaderButton();
    // Profile Message button only on profile pages (no API until click/send).
    if (/\/users\/\d+/i.test(safeString(window.location.pathname))) {
      clearProfileBtnRetry();
      if (!injectProfileMessageButton()) {
        scheduleProfileBtnRetry();
      }
    } else {
      clearProfileBtnRetry();
      dedupeProfileMessageButtons(null);
    }
    if (!isInboxRoute()) {
      teardownInbox();
    }
    return true;
  }

  async function enhance(force) {
    if (!document.documentElement.classList.contains("vortex07-active")) {
      return false;
    }

    enhanceChrome();

    if (!isInboxRoute()) {
      return false;
    }

    if (
      !document.getElementById("Container") &&
      !document.querySelector("#Body, .page")
    ) {
      return false;
    }

    document.documentElement.classList.add("vortex07-inbox-page");
    const root = ensureRoot();
    const route = parseInboxRoute();
    if (
      !force &&
      route.key === lastRouteKey &&
      root.dataset.routeKey === route.key
    ) {
      mountHeaderButton()?.classList.add("is-active");
      global.Vortex07Layout?.markActiveNavTab?.();
      return true;
    }
    lastRouteKey = route.key;
    root.dataset.routeKey = route.key;

    if (route.view === "mod") {
      await renderMod(root);
    } else if (route.view === "read") {
      await renderRead(root, route.peerId, route.msgId);
    } else if (route.view === "compose") {
      await renderCompose(root, route.peerId, route.replyTo || "");
    } else {
      // Flat list only  -  no per-peer grouping view.
      await renderList(root);
    }

    mountHeaderButton()?.classList.add("is-active");
    global.Vortex07Layout?.markActiveNavTab?.();
    return true;
  }

  function scheduleEnhance(force) {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      void enhance(force);
    }, 40);
  }

  function bindHashListener() {
    if (hashBound) return;
    hashBound = true;
    window.addEventListener("hashchange", () => {
      scheduleEnhance(true);
      global.Vortex07Layout?.markActiveNavTab?.();
    });
  }

  bindHashListener();

  global.Vortex07Inbox = {
    enhance,
    enhanceChrome,
    scheduleEnhance,
    isInboxRoute,
    inboxEntryHref: INBOX_ENTRY,
    inboxHref,
    open: (opts = {}) => {
      if (opts.peerId != null) {
        navigateToCompose(opts.peerId, "");
        return;
      }
      navigateToInbox();
    },
    refreshUnreadBadge,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);


/**
 * Vortex07 Bulletin  -  short dated posts at /home#v07-news.
 */
(function initVortex07News(global) {
  const ROOT_ID = "vortex07-news-root";
  const HASH_PREFIX = "v07-news";
  const NEWS_ENTRY = "/home#v07-news";

  const POSTS = [
    {
      date: "2026-07-31",
      title: "Daily VP quests",
      body:
        "Three extra daily objectives sit under your VP chip (separate from the free daily claim). Browse profiles, rate or comment on a game, and visit Forum or send a DM  -  then Claim for generous VP.",
    },
    {
      date: "2026-07-31",
      title: "Discord parity",
      body:
        "v.game and /game share the same hub (Overview | Ratings | Comments). Comment delete works for authors and bound bot owners. v.scout / v.patch are retired  -  use daily + quests.",
    },
    {
      date: "2026-07-30",
      title: "Bind tips",
      body:
        "Volts are coming soon — stay tuned for the Vortex07 energy system.",
    },
  ];

  let enhanceTimer = null;
  let hashBound = false;

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function readHashPath() {
    return String(window.location.hash || "")
      .replace(/^#/, "")
      .replace(/^\/+/, "");
  }

  function isNewsRoute() {
    const hash = readHashPath().toLowerCase();
    return hash === HASH_PREFIX || hash.startsWith(HASH_PREFIX + "/");
  }

  function host() {
    return (
      document.querySelector("#Body") ||
      document.querySelector("#Container") ||
      document.body
    );
  }

  function teardown() {
    document.documentElement.classList.remove("vortex07-news-page");
    document.getElementById(ROOT_ID)?.remove();
  }

  function render() {
    const h = host();
    if (!h) return;
    document.documentElement.classList.add("vortex07-news-page");

    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement("div");
      root.id = ROOT_ID;
      root.className = "vortex07-news";
      h.prepend(root);
    }

    root.innerHTML = `
      <div class="vortex07-news__shell">
        <header class="vortex07-news__header">
          <h1 class="vortex07-news__title">Vortex07 Bulletin</h1>
          <p class="vortex07-news__lead">Short patch notes, quest season blurbs, and economy tips  -  not a second Forum.</p>
        </header>
        <div class="vortex07-news__list">
          ${POSTS.map(
            (p) => `
            <article class="vortex07-news__post">
              <time class="vortex07-news__date" datetime="${escapeHtml(p.date)}">${escapeHtml(p.date)}</time>
              <h2 class="vortex07-news__post-title">${escapeHtml(p.title)}</h2>
              <p class="vortex07-news__post-body">${escapeHtml(p.body)}</p>
            </article>`,
          ).join("")}
        </div>
      </div>
    `;
  }

  function enhance(force) {
    if (!isNewsRoute()) {
      if (document.documentElement.classList.contains("vortex07-news-page")) {
        teardown();
      }
      return;
    }
    if (force || !document.getElementById(ROOT_ID)) render();
  }

  function schedule() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => enhance(true), 80);
  }

  function bindHash() {
    if (hashBound) return;
    hashBound = true;
    window.addEventListener("hashchange", schedule);
  }

  bindHash();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", schedule);
  } else {
    schedule();
  }

  global.Vortex07News = {
    enhance,
    newsEntryHref: NEWS_ENTRY,
    open() {
      if (window.location.pathname !== "/home") {
        window.location.href = NEWS_ENTRY;
        return;
      }
      window.location.hash = HASH_PREFIX;
      enhance(true);
    },
  };
})(window);
