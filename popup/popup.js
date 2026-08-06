const POPUP_DEFAULT_SETTINGS =
  globalThis.Vortex07SettingsSchema?.DEFAULT_SETTINGS ?? {
    enabled: true,
  };

const API_BASE = "https://vortex07-api.vercel.app";
const ECONOMY_BASE = "https://vortiety-economy.vercel.app";

const STATUS_CHECKS = [
  { id: "api", label: "Vortex07 API host", url: `${API_BASE}/` },
  { id: "forum", label: "Forum", url: `${API_BASE}/v1/forum/threads?category=general&limit=1` },
  { id: "ratings", label: "Game ratings", url: `${API_BASE}/v1/ratings/1` },
  { id: "comments", label: "Game comments", url: `${API_BASE}/v1/comments/1?limit=1` },
  { id: "rep", label: "Reputation / likes", url: `${API_BASE}/v1/likes/1` },
  { id: "economy", label: "Economy (VP)", url: `${ECONOMY_BASE}/v1/economy/me?playvortexId=1` },
];

/* ================================================================= *
 * Windows XP Balloon Tip System                                     *
 * ================================================================= */
function showXpBalloon(targetEl, { title = "Vortex07 Notification", text = "", type = "info" }) {
  document.querySelector(".vortex07-xp-balloon")?.remove();

  const balloon = document.createElement("div");
  balloon.className = "vortex07-xp-balloon";

  const header = document.createElement("div");
  header.className = "vortex07-xp-balloon-header";

  const iconSvg = document.createElement("span");
  iconSvg.className = "vortex07-xp-balloon-icon";
  if (type === "warn") {
    iconSvg.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path fill="#F0C000" stroke="#000" stroke-width="0.6" d="M8 1.5L1.2 14.2h13.6L8 1.5z"/><rect x="7.2" y="5.5" width="1.6" height="4.2" fill="#000"/><rect x="7.2" y="11" width="1.6" height="1.6" fill="#000"/></svg>`;
  } else if (type === "error") {
    iconSvg.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#E81123"/><path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" stroke="#FFF" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  } else {
    iconSvg.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#2A5DB0"/><circle cx="8" cy="8" r="7" fill="none" stroke="#0B3D91" stroke-width="0.75"/><circle cx="8" cy="4.6" r="1.15" fill="#FFF"/><rect x="7.1" y="6.6" width="1.8" height="5.2" rx="0.4" fill="#FFF"/></svg>`;
  }

  const titleText = document.createElement("span");
  titleText.textContent = title;
  header.append(iconSvg, titleText);

  const body = document.createElement("div");
  body.className = "vortex07-xp-balloon-body";
  body.textContent = text;

  balloon.append(header, body);
  document.body.appendChild(balloon);

  const rect = targetEl.getBoundingClientRect();
  const bodyRect = document.body.getBoundingClientRect();
  const tipWidth = 240;
  const tailGap = 10;
  const anchorCenter = rect.left + rect.width / 2 - bodyRect.left;

  let left = anchorCenter - tipWidth / 2;
  if (left + tipWidth > 296) left = 296 - tipWidth;
  left = Math.max(2, left);

  const placeBelow = rect.bottom + 80 < window.innerHeight;
  const top = placeBelow
    ? rect.bottom - bodyRect.top + tailGap
    : rect.top - bodyRect.top - (balloon.offsetHeight || 56) - tailGap;

  const tailX = Math.max(14, Math.min(tipWidth - 14, anchorCenter - left));
  balloon.dataset.tail = placeBelow ? "top" : "bottom";
  balloon.style.left = `${left}px`;
  balloon.style.top = `${Math.max(2, top)}px`;
  balloon.style.setProperty("--v07-tail-x", `${Math.round(tailX)}px`);

  requestAnimationFrame(() => {
    // Re-measure after layout so flipped tips sit correctly
    if (!placeBelow) {
      const h = balloon.offsetHeight || 56;
      balloon.style.top = `${Math.max(2, rect.top - bodyRect.top - h - tailGap)}px`;
    }
    balloon.classList.add("is-visible");
  });
}

function hideXpBalloon() {
  const balloon = document.querySelector(".vortex07-xp-balloon");
  if (!balloon) return;
  balloon.classList.remove("is-visible");
  setTimeout(() => balloon.remove(), 150);
}

function normalizeSettings(settings) {
  if (globalThis.Vortex07SettingsSchema?.normalizeSettings) {
    return globalThis.Vortex07SettingsSchema.normalizeSettings(settings);
  }
  return { ...POPUP_DEFAULT_SETTINGS, ...(settings || {}) };
}

async function loadSettings() {
  const data = await Vortex07Ext.storageGet("sync", {
    vortex07Settings: POPUP_DEFAULT_SETTINGS,
  });
  return normalizeSettings(data.vortex07Settings);
}

async function saveSettings(settings) {
  await Vortex07Ext.storageSet("sync", { vortex07Settings: settings });
}

function applySettingsToPopup(settings) {
  const shell = document.getElementById("popupShell");
  shell?.classList.toggle("popup-off", !settings.enabled);
  const enabledInput = document.querySelector('[data-setting="enabled"]');
  if (enabledInput) enabledInput.checked = Boolean(settings.enabled);
}

function setSaveStatus(text, ok = true) {
  const el = document.getElementById("saveStatus");
  if (!el) return;
  el.textContent = text;
  el.classList.toggle("save-ok", ok);
  el.classList.toggle("save-err", !ok);
}

async function reloadActivePlayvortexTab() {
  const tabs = await Vortex07Ext.queryTabs({ active: true, currentWindow: true });
  const tab = tabs?.[0];
  if (tab?.id !== undefined && tab.url && /playvortex\.io/i.test(tab.url)) {
    await Vortex07Ext.reloadTab(tab.id);
  }
}

async function persistSetting(key, value, { reload = false } = {}) {
  const currentSettings = await loadSettings();
  const next = normalizeSettings({ ...currentSettings, [key]: value });

  const targetEl = document.getElementById("toggleRow") || document.body;

  try {
    await saveSettings(next);
    applySettingsToPopup(next);
    if (reload) {
      setSaveStatus("Reloading tab…");
      showXpBalloon(targetEl, {
        title: "Vortex07 Settings",
        text: "Settings saved! Reloading playvortex.io tab...",
        type: "info"
      });
      setTimeout(hideXpBalloon, 3500);
      await reloadActivePlayvortexTab();
    } else {
      setSaveStatus("Saved");
      showXpBalloon(targetEl, {
        title: "Vortex07 Settings",
        text: "Settings saved successfully.",
        type: "info"
      });
      setTimeout(hideXpBalloon, 3000);
    }
  } catch (_err) {
    setSaveStatus("Save failed", false);
    showXpBalloon(targetEl, {
      title: "Vortex07 Settings",
      text: "Save failed. Please try again.",
      type: "error"
    });
    setTimeout(hideXpBalloon, 4000);
  }
}

function showView(viewId) {
  const home = document.getElementById("popupHome");
  const statusView = document.getElementById("popupStatusView");
  const privacyView = document.getElementById("popupPrivacyView");

  const isStatus = viewId === "status";
  const isPrivacy = viewId === "privacy";

  if (home) home.hidden = isStatus || isPrivacy;
  if (statusView) statusView.hidden = !isStatus;
  if (privacyView) privacyView.hidden = !isPrivacy;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return null;
  return n < 1024 ? `${n}B` : `${(n / 1024).toFixed(1)}KB`;
}

async function probeEndpoint(check) {
  const started = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(check.url, {
      method: "GET",
      cache: "no-store",
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    const text = await res.text().catch(() => "");
    const ms = Math.round(performance.now() - started);
    const size = formatBytes(new TextEncoder().encode(text).length);
    const sizeSuffix = size ? ` · ${size}` : "";

    if (res.status >= 500) {
      return { id: check.id, label: check.label, state: "down", detail: `${res.status} · ${ms}ms${sizeSuffix}` };
    }
    return { id: check.id, label: check.label, state: "up", detail: `${res.status} · ${ms}ms${sizeSuffix}` };
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    return { id: check.id, label: check.label, state: "down", detail: `unreachable · ${ms}ms` };
  } finally {
    clearTimeout(timer);
  }
}

function renderStatusRows(results) {
  const list = document.getElementById("statusList");
  if (!list) return;

  list.replaceChildren();
  const fragment = document.createDocumentFragment();

  results.forEach((r) => {
    const li = document.createElement("li");
    li.className = `popup-status-row ${r.state === "up" ? "is-up" : "is-down"}`;

    const markSpan = document.createElement("span");
    markSpan.className = "popup-status-mark";
    markSpan.textContent = r.state === "up" ? "[OK]" : "[Fail]";
    markSpan.setAttribute("aria-label", r.state === "up" ? "OK" : "Fail");
    markSpan.title = r.state === "up" ? "OK" : "Fail";

    const labelSpan = document.createElement("span");
    labelSpan.className = "popup-status-label";
    labelSpan.textContent = r.label;

    const detailSpan = document.createElement("span");
    detailSpan.className = "popup-status-detail";
    detailSpan.textContent = r.detail || "";

    li.append(markSpan, labelSpan, detailSpan);
    fragment.appendChild(li);
  });

  list.appendChild(fragment);
}

function resetStatusbarText() {
  const barText = document.getElementById("popupStatus");
  if (!barText) return;
  barText.replaceChildren();

  const icon = document.createElement("span");
  icon.className = "popup-status-icon";
  icon.textContent = "i";

  barText.append(icon, document.createTextNode(" Fan extension - not affiliated"));
}

async function runStatusChecks() {
  const pending = STATUS_CHECKS.map((c) => ({
    id: c.id,
    label: c.label,
    state: "pending",
    detail: "checking…",
  }));
  renderStatusRows(pending);

  const results = await Promise.all(STATUS_CHECKS.map((c) => probeEndpoint(c)));
  renderStatusRows(results);

  const down = results.filter((r) => r.state === "down").length;
  const barText = document.getElementById("popupStatus");
  if (barText) {
    barText.replaceChildren();
    const icon = document.createElement("span");
    icon.className = "popup-status-icon";
    icon.textContent = "i";
    barText.append(
      icon,
      document.createTextNode(
        down > 0
          ? ` ${down} API${down === 1 ? "" : "s"} down`
          : " All APIs reachable",
      ),
    );
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const manifest = Vortex07Ext.getManifest();
  const version = String(manifest?.version || "?").replace(/[^\d.]+/g, "") || "?";
  const verLabel = `v${version}`;

  [document.getElementById("popupVersion"), document.getElementById("popupStatusVer")].forEach(
    (el) => {
      if (el) el.textContent = verLabel;
    },
  );

  const currentSettings = await loadSettings();
  applySettingsToPopup(currentSettings);

  document.querySelector('[data-setting="enabled"]')?.addEventListener("change", async (e) => {
    await persistSetting("enabled", Boolean(e.target.checked), { reload: true });
  });

  /* XP Balloon Tip Hover Bindings */
  const toggleRow = document.getElementById("toggleRow");
  if (toggleRow) {
    toggleRow.addEventListener("mouseenter", () => {
      showXpBalloon(toggleRow, {
        title: "Vortex07 Engine State",
        text: "Toggling this switches playvortex.io between the modern layout and the classic 2006–2007 XP retro shell.",
        type: "info"
      });
    });
    toggleRow.addEventListener("mouseleave", hideXpBalloon);
  }

  const infoBox = document.getElementById("infoBox");
  if (infoBox) {
    infoBox.addEventListener("mouseenter", () => {
      showXpBalloon(infoBox, {
        title: "Security & Trust Notice",
        text: "Vortex07 operates locally via secure storage. It never exposes your credentials or tracks personal browsing.",
        type: "info"
      });
    });
    infoBox.addEventListener("mouseleave", hideXpBalloon);
  }

  /* Server status view bindings */
  document.getElementById("openStatus")?.addEventListener("click", () => {
    showView("status");
    void runStatusChecks();
  });
  document.getElementById("statusBack")?.addEventListener("click", () => {
    showView("home");
    resetStatusbarText();
  });
  document.getElementById("statusRefresh")?.addEventListener("click", () => {
    void runStatusChecks();
  });

  /* Data & Privacy view bindings */
  document.getElementById("openPrivacy")?.addEventListener("click", (e) => {
    e.preventDefault();
    showView("privacy");
  });
  document.getElementById("privacyBack")?.addEventListener("click", () => {
    showView("home");
  });
});
