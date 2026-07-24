(function initVortex07Theme(global) {
  const SKIN_ID = "vortex07-skin";
  const LOGO_PATH = "assets/logo.png";
  const TOPBAR_PATH = "assets/topbar.jpg";
  const PLAY_BTN_PATH = "assets/playbutton.png";

  const ASSET_VARS = {
    "--v07-play-btn": PLAY_BTN_PATH,
    "--v07-badge-staff": "assets/badges/staff.png",
    "--v07-badge-mod": "assets/badges/staff.png",
    "--v07-badge-boost": "assets/badges/boost.png",
    "--v07-badge-owner": "assets/badges/owner.png",
    "--v07-ph-avatar": "assets/placeholders/avatar.png",
    "--v07-ph-avatar96": "assets/placeholders/avatar96.png",
    "--v07-ph-game": "assets/placeholders/game-thumb.png",
    "--v07-ph-item": "assets/placeholders/item-thumb.png",
    "--v07-dl-windows": "assets/download/windows.svg",
    "--v07-dl-mac": "assets/download/mac.svg",
    "--v07-dl-linux": "assets/download/linux.png",
    "--v07-icon-players": "assets/ui/players.png",
    "--v07-icon-visits": "assets/ui/visits.png",
    "--v07-icon-info": "assets/ui/info.png",
    "--v07-btn-download": "assets/ui/download.png",
    "--v07-cat-hats": "assets/catalog/hats.png",
    "--v07-cat-faces": "assets/catalog/faces.png",
    "--v07-cat-shirts": "assets/catalog/shirts.png",
    "--v07-cat-pants": "assets/catalog/pants.png",
    "--v07-cat-gear": "assets/catalog/gear.png",
    "--v07-cat-all": "assets/catalog/all.png",
  };

  function getURL(path) {
    return global.Vortex07Ext?.getURL?.(path) || "";
  }

  function applyTopbarAsset(enabled) {
    const root = document.documentElement;
    if (!root) return;

    if (enabled) {
      const url = getURL(TOPBAR_PATH);
      if (url) {
        root.style.setProperty("--v07-topbar-bg", 'url("' + url + '")');
      }
    } else {
      root.style.removeProperty("--v07-topbar-bg");
    }
  }

  function applyPlayButtonAsset(enabled) {
    applyAssetVars(enabled);
  }

  function applyAssetVars(enabled) {
    const root = document.documentElement;
    if (!root) return;

    Object.keys(ASSET_VARS).forEach((cssVar) => {
      if (!enabled) {
        root.style.removeProperty(cssVar);
        return;
      }
      const url = getURL(ASSET_VARS[cssVar]);
      if (url) {
        const busted =
          /badge-(staff|mod|boost|owner)/.test(cssVar)
            ? url + (url.includes("?") ? "&" : "?") + "v=64crisp"
            : url;
        root.style.setProperty(cssVar, 'url("' + busted + '")');
      }
    });
  }

  function syncThemeStylesheet(enabled) {
    let link = document.getElementById(SKIN_ID);

    if (!enabled) {
      if (link) link.remove();
      return;
    }

    const href = getURL("skin.css");
    if (!href) return;

    if (!link) {
      link = document.createElement("link");
      link.id = SKIN_ID;
      link.rel = "stylesheet";
      (document.head || document.documentElement).appendChild(link);
    }

    if (link.getAttribute("href") !== href) {
      link.setAttribute("href", href);
    }

    // Keep skin after site styles so profile/status overrides win on SPA navigations
    (document.head || document.documentElement).appendChild(link);
  }

  function applyThemePreferences(settings) {
    const root = document.documentElement;
    if (!root) return;

    const enabled = Boolean(settings?.enabled);
    root.classList.toggle("vortex07-active", enabled);
    // Dark mode removed — always light 2007 skin
    root.classList.remove("vortex07-dark");
    root.dataset.vortex07Theme = "light";

    applyTopbarAsset(enabled);
    applyAssetVars(enabled);
    syncThemeStylesheet(enabled);
  }

  function clearElement(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function applyBrandLogo(targetEl) {
    if (!targetEl) return;

    const logoUrl = getURL(LOGO_PATH);
    if (!logoUrl) return;

    let link = targetEl.matches?.("a")
      ? targetEl
      : targetEl.querySelector("a, .navbar-logo, .vortex07-logo-link");

    if (!link) {
      link = document.createElement("a");
      link.href = "/home";
      link.className = "navbar-logo vortex07-logo-link";
      clearElement(targetEl);
      targetEl.appendChild(link);
    } else {
      link.classList.add("vortex07-logo-link");
      if (!link.getAttribute("href")) link.href = "/home";
    }

    let img = link.querySelector("img.vortex07-logo-img, img.navbar-logo-img, img");
    if (!img) {
      img = document.createElement("img");
      link.appendChild(img);
    }

    img.className = "vortex07-logo-img navbar-logo-img";
    img.alt = "Vortex";
    img.src = logoUrl;
    img.decoding = "async";
  }

  function ensureShellLogo() {
    const logoSlot = document.querySelector("#Container #Logo");
    if (logoSlot) applyBrandLogo(logoSlot);
  }

  function revealBody() {
    const html = document.documentElement;
    html.classList.remove("vortex07-loading");
    html.style.visibility = "";
    html.style.opacity = "";
    document.getElementById("vortex07-anti-fouc")?.remove();
  }

  global.Vortex07Theme = {
    applyThemePreferences,
    applyBrandLogo,
    ensureShellLogo,
    applyTopbarAsset,
    applyPlayButtonAsset,
    applyAssetVars,
    syncThemeStylesheet,
    revealBody,
    clearElement,
    getURL,
    LOGO_PATH,
    TOPBAR_PATH,
    PLAY_BTN_PATH,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
