/**
 * Force readable Terms / Privacy text (Termly markup + inline greys).
 */
(function initVortex07Legal(global) {
  const STYLE_ID = "vortex07-legal-fix";

  const CSS = `
html.vortex07-active main,
html.vortex07-active #Body main,
html.vortex07-active [data-custom-class="body"],
html.vortex07-active .body_text,
html.vortex07-active .MsoNormal {
  color: #111 !important;
  -webkit-text-fill-color: #111 !important;
  opacity: 1 !important;
  background: #fff !important;
}
html.vortex07-active main *,
html.vortex07-active #Body main *,
html.vortex07-active [data-custom-class="body"] *,
html.vortex07-active .body_text *:not(a):not(a *),
html.vortex07-active .MsoNormal *:not(a):not(a *),
html.vortex07-active span[style*="color"],
html.vortex07-active p[style*="color"],
html.vortex07-active div[style*="color"],
html.vortex07-active font[color],
html.vortex07-active .heading_1,
html.vortex07-active .heading_2,
html.vortex07-active .question,
html.vortex07-active .block-component {
  color: #111 !important;
  -webkit-text-fill-color: #111 !important;
  opacity: 1 !important;
}
html.vortex07-active main a,
html.vortex07-active main a *,
html.vortex07-active #Body main a,
html.vortex07-active #Body main a *,
html.vortex07-active .body_text a,
html.vortex07-active .body_text a *,
html.vortex07-active [data-custom-class="body"] a,
html.vortex07-active [data-custom-class="body"] a *,
html.vortex07-active .MsoNormal a,
html.vortex07-active .link,
html.vortex07-active a[style*="color"] {
  color: #0000cc !important;
  -webkit-text-fill-color: #0000cc !important;
  text-decoration: underline !important;
}
html.vortex07-active main h1,
html.vortex07-active main h1 *,
html.vortex07-active [data-custom-class="title"],
html.vortex07-active [data-custom-class="title"] * {
  color: #000 !important;
  -webkit-text-fill-color: #000 !important;
}
`.replace(/\s+/g, " ");

  function isLegalRoute() {
    return /\/(terms|privacy)\/?$/i.test(window.location.pathname || "");
  }

  function ensureStyle() {
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      el.textContent = CSS;
    }
    // Keep last so it wins over social.css / skin order races
    (document.documentElement || document.head).appendChild(el);
  }

  function scrubInlineGreys(root) {
    if (!root) return;
    root.querySelectorAll("[style*='color'], [color]").forEach((node) => {
      if (node.closest("a")) return;
      try {
        if (node.hasAttribute("color")) node.removeAttribute("color");
        const style = node.getAttribute("style") || "";
        if (!/color\s*:/i.test(style)) return;
        const next = style
          .replace(/color\s*:\s*[^;]+;?/gi, "")
          .replace(/;;+/g, ";")
          .trim();
        if (next) node.setAttribute("style", next);
        else node.removeAttribute("style");
      } catch (_err) {
        /* ignore */
      }
    });
  }

  function enhance() {
    if (!document.documentElement?.classList.contains("vortex07-active")) {
      document.getElementById(STYLE_ID)?.remove();
      return false;
    }
    if (!isLegalRoute()) {
      document.getElementById(STYLE_ID)?.remove();
      return false;
    }

    ensureStyle();
    const root =
      document.querySelector("main, #Body main, [data-custom-class='body']") ||
      document.querySelector(".body_text")?.closest("main, .page, #Body") ||
      document.body;
    scrubInlineGreys(root);
    return true;
  }

  function scheduleEnhance() {
    enhance();
    setTimeout(enhance, 50);
    setTimeout(enhance, 250);
    setTimeout(enhance, 800);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleEnhance, { once: true });
  } else {
    scheduleEnhance();
  }

  global.Vortex07Legal = { enhance, scheduleEnhance };
})(typeof globalThis !== "undefined" ? globalThis : window);
