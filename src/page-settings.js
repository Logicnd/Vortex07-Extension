/**
 * Vortex07 options on playvortex /settings — tabbed Account / Vortex07.
 */
(function initVortex07PageSettings(global) {
  const Ext = global.Vortex07Ext;
  const Schema = global.Vortex07SettingsSchema;
  const PANEL_ID = "vortex07-settings-panel";
  const TABS_ID = "vortex07-settings-tabs";
  const TAB_KEY = "vortex07SettingsTab";

  let enhanceTimer = null;
  let enhancing = false;
  let paintedOnce = false;
  let activeTab = "account";

  function isSettingsRoute() {
    return /\/settings\/?$/i.test(window.location.pathname || "");
  }

  function readStoredTab() {
    try {
      const t = sessionStorage.getItem(TAB_KEY);
      if (t === "account" || t === "vortex07") return t;
    } catch (_err) {
      /* ignore */
    }
    return "account";
  }

  function writeStoredTab(tab) {
    try {
      sessionStorage.setItem(TAB_KEY, tab);
    } catch (_err) {
      /* ignore */
    }
  }

  function purgeDuplicatePanels(keep) {
    document
      .querySelectorAll("#" + PANEL_ID + ", .vortex07-settings-panel")
      .forEach((el) => {
        if (el !== keep) el.remove();
      });
  }

  function getPage() {
    return (
      document.querySelector("#Body .page, .page") ||
      document.querySelector("#Body") ||
      document.body
    );
  }

  function getNativeSections(page) {
    return [
      ...page.querySelectorAll(
        ".settings-section:not(.vortex07-settings-panel):not(.vortex07-settings-tabs)",
      ),
    ];
  }

  function ensureTabs(page) {
    let tabs = document.getElementById(TABS_ID);
    if (!tabs) {
      tabs = document.createElement("div");
      tabs.id = TABS_ID;
      tabs.className = "tab-bar vortex07-settings-tabs";
      tabs.setAttribute("data-vortex07-chrome", "1");
      tabs.setAttribute("role", "tablist");

      const title =
        page.querySelector(".page-title, h1") || page.firstElementChild;
      if (title) title.insertAdjacentElement("afterend", tabs);
      else page.insertBefore(tabs, page.firstChild);
    }

    if (!tabs.dataset.vortex07TabsBuilt) {
      tabs.innerHTML = "";
      [
        { id: "account", label: "Account" },
        { id: "vortex07", label: "Vortex07" },
      ].forEach((tab) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tab-btn";
        btn.dataset.tab = tab.id;
        btn.setAttribute("role", "tab");
        btn.textContent = tab.label;
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          setActiveTab(tab.id);
        });
        tabs.appendChild(btn);
      });
      tabs.dataset.vortex07TabsBuilt = "1";
    }

    document
      .querySelectorAll("#" + TABS_ID)
      .forEach((el) => {
        if (el !== tabs) el.remove();
      });

    return tabs;
  }

  function ensurePanel(page) {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) panel = document.querySelector(".vortex07-settings-panel");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = PANEL_ID;
      panel.className = "vortex07-settings-panel settings-section";
      panel.setAttribute("data-vortex07-chrome", "1");
      panel.dataset.settingsTab = "vortex07";
      const tabs = document.getElementById(TABS_ID);
      if (tabs) tabs.insertAdjacentElement("afterend", panel);
      else {
        const firstNative = page.querySelector(
          ".settings-section:not(.vortex07-settings-panel)",
        );
        if (firstNative) firstNative.insertAdjacentElement("beforebegin", panel);
        else page.appendChild(panel);
      }
    } else {
      panel.id = PANEL_ID;
      panel.classList.add("vortex07-settings-panel", "settings-section");
      panel.dataset.settingsTab = "vortex07";
    }
    purgeDuplicatePanels(panel);
    return panel;
  }

  function setActiveTab(tab) {
    activeTab = tab === "vortex07" ? "vortex07" : "account";
    writeStoredTab(activeTab);

    const page = getPage();
    if (!page) return;

    document.querySelectorAll("#" + TABS_ID + " .tab-btn").forEach((btn) => {
      const on = btn.dataset.tab === activeTab;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });

    const panel = document.getElementById(PANEL_ID);
    if (panel) {
      panel.hidden = activeTab !== "vortex07";
      panel.classList.toggle("vortex07-settings-tab-hidden", activeTab !== "vortex07");
    }

    getNativeSections(page).forEach((section) => {
      const hide = activeTab !== "account";
      section.hidden = hide;
      section.classList.toggle("vortex07-settings-tab-hidden", hide);
      section.dataset.settingsTab = "account";
    });

    page.dataset.vortex07SettingsTab = activeTab;
  }

  async function loadSettings() {
    const data = await Ext.storageGet("sync", {
      vortex07Settings: Schema.DEFAULT_SETTINGS,
    });
    return Schema.normalizeSettings(data.vortex07Settings);
  }

  async function saveSettings(next) {
    const normalized = Schema.normalizeSettings(next);
    await Ext.storageSet("sync", { vortex07Settings: normalized });
    return normalized;
  }

  async function tryPushOnlineVisibility(visibility) {
    const bodies = [
      { online_visibility: visibility },
      { onlineVisibility: visibility },
      { presence_visibility: visibility },
      { show_online_to: visibility },
      { privacy: { online: visibility } },
    ];
    const urls = [
      "/api/users/me/privacy",
      "/api/users/me/settings",
      "/api/users/me/presence",
      "/api/users/me/online-visibility",
      "/api/settings/privacy",
    ];

    for (const url of urls) {
      for (const body of bodies) {
        try {
          const res = await fetch(url, {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (res.ok) return { ok: true, url, method: "PATCH" };
          if (res.status === 404 || res.status === 405) break;
        } catch (_err) {
          /* try next */
        }
      }
      for (const body of bodies) {
        try {
          const res = await fetch(url, {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (res.ok) return { ok: true, url, method: "PUT" };
          if (res.status === 404 || res.status === 405) break;
        } catch (_err) {
          /* try next */
        }
      }
    }
    return { ok: false };
  }

  function applyLocalPresenceHint(visibility) {
    document.documentElement.dataset.vortex07OnlineVisibility = visibility;
    const hideOwn = visibility === "nobody";
    document.querySelectorAll(".profile-avatar-wrap .status-dot").forEach((dot) => {
      if (!/\/users\/\d+\/profile/i.test(window.location.pathname)) return;
      dot.classList.toggle("vortex07-status-hidden-local", hideOwn);
    });
  }

  function paintPanel(panel, settings) {
    panel.innerHTML = "";
    panel.id = PANEL_ID;
    panel.className = "vortex07-settings-panel settings-section";
    panel.setAttribute("data-vortex07-chrome", "1");
    panel.dataset.settingsTab = "vortex07";

    const head = document.createElement("h2");
    head.className = "settings-heading vortex07-settings-heading";
    head.textContent = "Vortex07";
    panel.appendChild(head);

    const intro = document.createElement("p");
    intro.className = "vortex07-settings-intro";
    intro.textContent = "Extension options for catalog + presence.";
    panel.appendChild(intro);

    const rowAuto = document.createElement("label");
    rowAuto.className = "vortex07-settings-row";
    const autoCheck = document.createElement("input");
    autoCheck.type = "checkbox";
    autoCheck.id = "vortex07-opt-catalog-autosave";
    autoCheck.checked = Boolean(settings.catalogAutosave);
    const autoText = document.createElement("span");
    autoText.innerHTML =
      "<strong>Catalog autosave</strong> — equip/unequip saves automatically. Off = manual Save button.";
    rowAuto.appendChild(autoCheck);
    rowAuto.appendChild(autoText);
    panel.appendChild(rowAuto);

    const visWrap = document.createElement("div");
    visWrap.className = "vortex07-settings-block";
    const visLabel = document.createElement("div");
    visLabel.className = "vortex07-settings-label";
    visLabel.textContent = "Show online status to";
    visWrap.appendChild(visLabel);

    const visSelect = document.createElement("select");
    visSelect.id = "vortex07-opt-online-visibility";
    visSelect.className = "vortex07-settings-select";
    Object.entries(Schema.ONLINE_VISIBILITY).forEach(([value, label]) => {
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      if (value === settings.onlineVisibility) opt.selected = true;
      visSelect.appendChild(opt);
    });
    visWrap.appendChild(visSelect);

    const visHint = document.createElement("p");
    visHint.className = "vortex07-settings-hint";
    visHint.id = "vortex07-online-visibility-hint";
    visHint.textContent =
      "Everyone / Friends / Followers / Nobody. Saved in Vortex07; synced to Vortex if they support it.";
    visWrap.appendChild(visHint);
    panel.appendChild(visWrap);

    const status = document.createElement("p");
    status.className = "vortex07-settings-status";
    status.id = "vortex07-settings-status";
    status.textContent = "Ready";
    panel.appendChild(status);

    autoCheck.addEventListener("change", async () => {
      status.textContent = "Saving…";
      try {
        const next = await saveSettings({
          ...settings,
          catalogAutosave: autoCheck.checked,
        });
        Object.assign(settings, next);
        status.textContent = next.catalogAutosave
          ? "Catalog autosave on"
          : "Manual Save on";
        global.Vortex07Catalog?.syncAutosaveMode?.(next.catalogAutosave);
      } catch (_err) {
        status.textContent = "Save failed";
        autoCheck.checked = Boolean(settings.catalogAutosave);
      }
    });

    visSelect.addEventListener("change", async () => {
      status.textContent = "Saving…";
      const visibility = Schema.normalizeOnlineVisibility(visSelect.value);
      try {
        const next = await saveSettings({
          ...settings,
          onlineVisibility: visibility,
        });
        Object.assign(settings, next);
        applyLocalPresenceHint(next.onlineVisibility);

        const pushed = await tryPushOnlineVisibility(next.onlineVisibility);
        if (pushed.ok) {
          status.textContent = "Online visibility saved + sent to Vortex";
          visHint.textContent = "Vortex accepted this privacy setting.";
        } else {
          status.textContent = "Saved in Vortex07 (Vortex has no privacy API yet)";
          visHint.textContent =
            "Stored locally for now. When Vortex adds presence privacy, this will sync.";
        }
      } catch (_err) {
        status.textContent = "Save failed";
        visSelect.value = settings.onlineVisibility;
      }
    });
  }

  async function enhance(force) {
    if (!isSettingsRoute()) {
      paintedOnce = false;
      document
        .querySelectorAll(
          "#" + PANEL_ID + ", .vortex07-settings-panel, #" + TABS_ID,
        )
        .forEach((el) => el.remove());
      return false;
    }

    if (enhancing) return false;
    enhancing = true;
    try {
      const page = getPage();
      if (!page) return false;
      if (!page.querySelector(".settings-section, .page-title, h1")) return false;

      ensureTabs(page);
      const panel = ensurePanel(page);

      if (
        paintedOnce &&
        !force &&
        panel.querySelector("#vortex07-opt-catalog-autosave")
      ) {
        purgeDuplicatePanels(panel);
        setActiveTab(readStoredTab());
        return true;
      }

      const settings = await loadSettings();
      paintPanel(panel, settings);
      paintedOnce = true;
      applyLocalPresenceHint(settings.onlineVisibility);
      purgeDuplicatePanels(panel);
      setActiveTab(readStoredTab());
      return true;
    } finally {
      enhancing = false;
    }
  }

  function scheduleEnhance() {
    if (enhanceTimer) clearTimeout(enhanceTimer);
    enhanceTimer = setTimeout(() => {
      enhanceTimer = null;
      enhance();
    }, 40);
  }

  Ext.onStorageChanged?.((changes, area) => {
    if (area !== "sync" || !changes.vortex07Settings) return;
    if (isSettingsRoute()) {
      if (enhanceTimer) clearTimeout(enhanceTimer);
      enhanceTimer = setTimeout(() => {
        enhanceTimer = null;
        enhance(true);
      }, 40);
    }
    const next = Schema.normalizeSettings(changes.vortex07Settings.newValue);
    applyLocalPresenceHint(next.onlineVisibility);
  });

  global.Vortex07PageSettings = {
    enhance,
    scheduleEnhance,
    loadSettings,
    saveSettings,
    tryPushOnlineVisibility,
    setActiveTab,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
