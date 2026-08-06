/**
 * Anti-FOUC + optimistic Vortex07 activation (document_start).
 * Runs before body exists whenever possible so refresh spam never paints the modern site.
 */
(function () {
  const html = document.documentElement;
  if (!html) return;

  const ENABLED_KEY = "vortex07-enabled";

  function extGetURL(path) {
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
        return chrome.runtime.getURL(path);
      }
    } catch {
      /* ignore */
    }
    try {
      if (typeof browser !== "undefined" && browser.runtime?.getURL) {
        return browser.runtime.getURL(path);
      }
    } catch {
      /* ignore */
    }
    return "";
  }

  let enabled = true;
  try {
    enabled = localStorage.getItem(ENABLED_KEY) !== "0";
  } catch {
    enabled = true;
  }

  html.classList.add("vortex07-loading");
  html.style.background = "#ece9d8";

  if (!enabled) {
    html.classList.add("vortex07-ext-off", "vortex07-ready");
    html.classList.remove("vortex07-loading", "vortex07-active");
    return;
  }

  // Optimistic: default-on so skin.css rules can win as soon as the link lands
  html.classList.add("vortex07-active");

  // Inject skin as early as possible (also re-asserted later by theme.js for cascade)
  const skinHref = extGetURL("skin.css");
  if (skinHref && !document.getElementById("vortex07-skin")) {
    const link = document.createElement("link");
    link.id = "vortex07-skin";
    link.rel = "stylesheet";
    link.href = skinHref;
    (document.head || html).appendChild(link);
  }

  // Extra safety style if content-script CSS is delayed
  if (!document.getElementById("vortex07-anti-fouc")) {
    const style = document.createElement("style");
    style.id = "vortex07-anti-fouc";
    style.textContent =
      "html.vortex07-loading,html:not(.vortex07-ready):not(.vortex07-ext-off){" +
      "background:#ece9d8!important;}" +
      "html.vortex07-loading,html.vortex07-loading body," +
      "html:not(.vortex07-ready):not(.vortex07-ext-off)," +
      "html:not(.vortex07-ready):not(.vortex07-ext-off) body{" +
      "visibility:hidden!important;opacity:0!important;}";
    (document.head || html).appendChild(style);
  }

  // Never leave the tab blank forever if layout boot fails
  setTimeout(() => {
    if (html.classList.contains("vortex07-ready")) return;
    html.classList.add("vortex07-ready");
    html.classList.remove("vortex07-loading");
    html.style.visibility = "";
    html.style.opacity = "";
  }, 8000);
})();
