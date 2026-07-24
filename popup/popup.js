const POPUP_TOGGLE_IDS = ["enabled", "catalogAutosave"];

const POPUP_DEFAULT_SETTINGS =
  globalThis.Vortex07SettingsSchema?.DEFAULT_SETTINGS ?? {
    enabled: true,
    catalogAutosave: true,
    onlineVisibility: "everyone",
  };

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
  document.documentElement.classList.remove("popup-dark");

  POPUP_TOGGLE_IDS.forEach((id) => {
    const input = document.querySelector(`[data-setting="${id}"]`);
    if (input) input.checked = Boolean(settings[id]);
  });

  const vis = document.querySelector('[data-setting="onlineVisibility"]');
  if (vis) vis.value = settings.onlineVisibility || "everyone";

  const dependent = document.querySelectorAll(
    '[data-setting="catalogAutosave"], [data-setting="onlineVisibility"]',
  );
  dependent.forEach((el) => {
    el.disabled = !settings.enabled;
  });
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
  if (
    tab?.id !== undefined &&
    tab.url &&
    /playvortex\.io|connect98\.serv00\.net/i.test(tab.url)
  ) {
    await Vortex07Ext.reloadTab(tab.id);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const manifest = Vortex07Ext.getManifest();
  const version = manifest?.version || "?";

  [document.getElementById("popupVersion"), document.getElementById("popupStatusVer")].forEach(
    (el) => {
      if (el) el.textContent = `v${version}`;
    },
  );

  let currentSettings = await loadSettings();
  applySettingsToPopup(currentSettings);

  POPUP_TOGGLE_IDS.forEach((id) => {
    const input = document.querySelector(`[data-setting="${id}"]`);
    if (!input) return;

    input.addEventListener("change", async () => {
      const next = normalizeSettings({
        ...currentSettings,
        [id]: Boolean(input.checked),
      });

      try {
        await saveSettings(next);
        currentSettings = next;
        applySettingsToPopup(currentSettings);
        setSaveStatus("Saved");

        if (id === "enabled") {
          setSaveStatus("Reloading tab…");
          await reloadActivePlayvortexTab();
        }
      } catch (_err) {
        setSaveStatus("Save failed", false);
      }
    });
  });

  const vis = document.querySelector('[data-setting="onlineVisibility"]');
  if (vis) {
    vis.addEventListener("change", async () => {
      const next = normalizeSettings({
        ...currentSettings,
        onlineVisibility: vis.value,
      });
      try {
        await saveSettings(next);
        currentSettings = next;
        applySettingsToPopup(currentSettings);
        setSaveStatus("Online visibility saved");
      } catch (_err) {
        setSaveStatus("Save failed", false);
      }
    });
  }
});
