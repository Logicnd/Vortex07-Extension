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
