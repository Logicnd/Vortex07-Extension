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
