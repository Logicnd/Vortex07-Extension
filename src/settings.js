/**
 * Vortex07 settings schema (sync storage).
 */
(function initVortex07SettingsSchema(global) {
  const ONLINE_VISIBILITY = {
    everyone: "Everyone",
    friends: "Friends",
    followers: "Followers",
    nobody: "Nobody",
  };

  const DEFAULT_SETTINGS = {
    enabled: true,
    catalogAutosave: true,
    onlineVisibility: "everyone",
  };

  function normalizeOnlineVisibility(value) {
    const key = String(value || "").toLowerCase();
    return Object.prototype.hasOwnProperty.call(ONLINE_VISIBILITY, key)
      ? key
      : "everyone";
  }

  function normalizeSettings(settings) {
    const merged = {
      ...DEFAULT_SETTINGS,
      ...(settings || {}),
    };
    // darkMode removed — always strip so old sync data can't re-enable it
    delete merged.darkMode;
    return {
      enabled: settings?.enabled !== false,
      catalogAutosave: settings?.catalogAutosave !== false,
      onlineVisibility: normalizeOnlineVisibility(settings?.onlineVisibility),
    };
  }

  global.Vortex07SettingsSchema = {
    DEFAULT_SETTINGS,
    ONLINE_VISIBILITY,
    normalizeSettings,
    normalizeOnlineVisibility,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
