/**
 * Thin Ext + settings schema for the popup page only.
 * Avoids loading the full content-script stack (api/roles/etc).
 */
(function initPopupShim(global) {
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
        } catch {
          pending = null;
        }
        if (pending && typeof pending.then === "function") {
          pending
            .then((value) => {
              resolve(
                method === "get" ? value ?? normalizeGetFallback(arg) : value,
              );
            })
            .catch(() => {
              resolve(method === "get" ? normalizeGetFallback(arg) : undefined);
            });
          return;
        }
        if (method === "get") {
          bound(arg, (data) => {
            resolve(
              ext.runtime?.lastError
                ? normalizeGetFallback(arg)
                : data ?? normalizeGetFallback(arg),
            );
          });
          return;
        }
        bound(arg, () => resolve());
      } catch {
        resolve(method === "get" ? normalizeGetFallback(arg) : undefined);
      }
    });
  }

  function getManifest() {
    try {
      return ext.runtime?.getManifest?.() || null;
    } catch {
      return null;
    }
  }

  function getURL(path) {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.runtime.getURL) {
        const url = chrome.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
      if (ext?.runtime?.id && typeof ext.runtime.getURL === "function") {
        const url = ext.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
    } catch {
      /* ignore */
    }
    return "";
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
      } catch {
        resolve([]);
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
      } catch {
        resolve();
      }
    });
  }

  function onTabActivated(callback) {
    try {
      const cbs = ext.tabs?.onActivated;
      if (cbs && typeof cbs.addListener === "function") {
        cbs.addListener(callback);
      }
    } catch {
      /* ignore */
    }
  }

  global.Vortex07Ext = {
    api: ext,
    storageGet: (area, keys) => runStorageMethod("get", area, keys),
    storageSet: (area, items) => runStorageMethod("set", area, items),
    getManifest,
    getURL,
    queryTabs,
    reloadTab,
    onTabActivated,
  };

  const DEFAULT_SETTINGS = { enabled: true };
  global.Vortex07SettingsSchema = {
    DEFAULT_SETTINGS,
    normalizeSettings(settings) {
      return { enabled: settings?.enabled !== false };
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
