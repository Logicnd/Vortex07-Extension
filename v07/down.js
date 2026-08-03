/**
 * In-page "site down" shell — CSS + DOM only (no extension HTML navigation).
 */
(function initVortex07Down(global) {
  const DOWN_CSS_ID = "vortex07-down-css";
  const DOWN_ROOT_ID = "vortex07-down-root";
  let shown = false;

  function getURL(path) {
    const fromExt = global.Vortex07Ext?.getURL?.(path);
    if (fromExt && !/\/\/invalid\b/i.test(fromExt)) return fromExt;
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.runtime.getURL) {
        const url = chrome.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
    } catch (_err) {
      /* ignore */
    }
    return "";
  }

  function ensureDownCss() {
    if (document.getElementById(DOWN_CSS_ID)) return;
    const href = getURL("down/down.css");
    if (!href) return;
    const link = document.createElement("link");
    link.id = DOWN_CSS_ID;
    link.rel = "stylesheet";
    link.href = href;
    (document.head || document.documentElement).appendChild(link);
  }

  function detectCode() {
    const errorCode = String(
      document.querySelector(".error-code")?.textContent || "",
    ).trim();
    if (errorCode) return errorCode;

    const title = String(document.title || "");
    const m = title.match(/\b(52\d|503|504)\b/);
    if (m) return "HTTP " + m[1];

    const text = String(document.body?.innerText || "").slice(0, 2000);
    if (/bad gateway/i.test(text)) return "502 Bad Gateway";
    if (/503/i.test(text)) return "503 Service Unavailable";
    if (/504/i.test(text)) return "504 Gateway Timeout";
    return "Host unreachable";
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function buildRoot() {
    const logoUrl = getURL("assets/logo.png");
    const topbarUrl = getURL("assets/topbar.jpg");
    const code = detectCode();
    const host = location.hostname || "playvortex.io";
    const when = new Date().toLocaleString();

    const root = el("div", "");
    root.id = DOWN_ROOT_ID;

    const banner = el("div", "v07-down-banner");
    if (topbarUrl) {
      root.style.setProperty("--v07-topbar-bg", 'url("' + topbarUrl + '")');
      document.documentElement.style.setProperty(
        "--v07-topbar-bg",
        'url("' + topbarUrl + '")',
      );
    }
    if (logoUrl) {
      const img = el("img", "v07-down-logo");
      img.src = logoUrl;
      img.alt = "Vortex";
      img.decoding = "async";
      banner.appendChild(img);
    } else {
      banner.appendChild(el("div", "v07-down-logo", "VORTEX"));
    }
    root.appendChild(banner);

    const nav = el("div", "v07-down-nav");
    nav.appendChild(el("span", "v07-down-nav-tab", "Status"));
    root.appendChild(nav);

    const body = el("div", "v07-down-body");
    const panel = el("div", "v07-down-panel");

    const title = el("h1", "v07-down-title", "Vortex is temporarily down");
    const badge = el("span", "v07-down-badge", code);
    title.appendChild(badge);
    panel.appendChild(title);

    panel.appendChild(
      el(
        "p",
        "v07-down-sub",
        host +
          " isn’t responding right now. Your browser is fine — the site host (or its gateway) is offline.",
      ),
    );
    panel.appendChild(
      el(
        "p",
        "v07-down-detail",
        "Vortex07 swapped the error page for this retro status screen. Hit Try again when the host is back and the usual 2007 shell will return.",
      ),
    );
    panel.appendChild(el("p", "v07-down-meta", "Checked: " + when + " · " + host));

    const status = el(
      "div",
      "v07-down-status",
      "code: " +
        code +
        "\nurl:  " +
        location.href +
        "\next:  Vortex07 down shell",
    );
    panel.appendChild(status);

    const actions = el("div", "v07-down-actions");
    const retry = el("button", "v07-down-btn v07-down-btn-primary", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => {
      location.reload();
    });
    actions.appendChild(retry);

    const home = el("a", "v07-down-btn", "Home");
    home.href = location.origin + "/home";
    actions.appendChild(home);

    const discord = el("a", "v07-down-btn", "Discord");
    discord.href = "https://discord.gg/bVq4fTeDVS";
    discord.target = "_blank";
    discord.rel = "noopener noreferrer";
    actions.appendChild(discord);

    panel.appendChild(actions);
    panel.appendChild(
      el(
        "p",
        "v07-down-hint",
        "Fan extension — not affiliated with Vortex. This screen is drawn by Vortex07 CSS/JS on the error page.",
      ),
    );

    body.appendChild(panel);
    root.appendChild(body);

    const footer = el("div", "v07-down-footer");
    footer.appendChild(
      document.createTextNode("Enhanced by Vortex07 · "),
    );
    const wiki = el("a", "", "Wiki");
    wiki.href = "https://playvortex.wiki/";
    wiki.target = "_blank";
    wiki.rel = "noopener noreferrer";
    footer.appendChild(wiki);
    root.appendChild(footer);

    return root;
  }

  function show() {
    if (shown && document.getElementById(DOWN_ROOT_ID)) {
      global.Vortex07Theme?.revealBody?.();
      return true;
    }

    ensureDownCss();

    const html = document.documentElement;
    html.classList.add("vortex07-down");
    html.classList.remove("vortex07-loading");

    // Prefer attaching once body exists
    const mount = () => {
      const body = document.body;
      if (!body) return false;

      document.getElementById(DOWN_ROOT_ID)?.remove();
      body.appendChild(buildRoot());
      shown = true;
      global.Vortex07Theme?.revealBody?.();
      return true;
    };

    if (!mount()) {
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          mount();
        },
        { once: true },
      );
      // Also try shortly in case DOMContentLoaded already fired oddly
      setTimeout(mount, 50);
    }

    return true;
  }

  function isShown() {
    return shown || Boolean(document.getElementById(DOWN_ROOT_ID));
  }

  global.Vortex07Down = { show, isShown };
})(typeof globalThis !== "undefined" ? globalThis : window);
