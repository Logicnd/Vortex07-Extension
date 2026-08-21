/**
 * Vortex07 XP UI — balloons, hover tips, dialogs, window chrome, native popup retrofit.
 * Authentic Windows XP (Luna) era: #FFFFE1 tips, #ECE9D8 windows, blue titlebars.
 */
(function initVortex07Xp(global) {
  const Ext = global.Vortex07Ext;

  let notificationQueue = [];
  let activeBalloon = null;
  let balloonTimer = null;
  let hoverTipEl = null;
  let hoverAnchor = null;
  let tipsStarted = false;
  let popupsStarted = false;
  let tipPrepTimer = null;
  let popupPrepTimer = null;

  const BALLOON_DURATION = 4000;
  const BALLOON_FADE = 150;
  const HOVER_TIP_WIDTH = 240;

  /** Hover tips only — report is click-to-open, not a hover balloon. */
  const ACTION_TIP_SELECTOR = [
    ".has-tooltip",
    "[tooltip]",
    "[data-tooltip]",
    ".user-card-actions button:not(.report-btn)",
    ".user-card-actions .btn:not(.report-btn)",
    ".user-card-actions a:not(.report-btn)",
    ".profile-actions button:not(.report-btn)",
    ".profile-actions .btn:not(.report-btn)",
    ".profile-actions a:not(.report-btn)",
    ".vortex07-nav-tabs a[title]",
    ".vortex07-nav-tabs a[data-vortex07-tip]",
    "[data-vortex07-tip]",
    'button[aria-label*="support" i]',
    'a[aria-label*="support" i]',
    'button[title*="support" i]',
    'a[title*="support" i]',
    'button[aria-label*="help" i]',
    '[class*="support"][title]',
    '[id*="support"][title]',
  ].join(", ");

  const REPORT_BTN_SELECTOR = [
    ".report-btn",
    ".report-button",
    ".btn-report",
    ".report-link",
    ".report-abuse",
    ".abuse-report",
    ".vortex07-report-btn",
    "[data-action*='report' i]",
    "[data-report]",
    "a[href*='report' i]",
    "button[aria-label*='report' i]",
    "a[aria-label*='report' i]",
    "button[title*='report' i]",
    "a[title*='report' i]",
    "button[id*='report' i]",
    "a[id*='report' i]",
    ".report",
  ].join(", ");

  /** Image topbar strip — no XP hover balloons here. */
  function isTopbarChrome(el) {
    return Boolean(
      el?.closest?.(
        "#Banner, #Alerts, #Options, #Authentication, .vortex07-topbar-download, .vortex07-inbox-header-btn, .vortex07-players-online",
      ),
    );
  }

  const POPUP_SELECTOR = [
    ".modal-overlay .modal",
    "#Body .modal",
    ".modal",
    "[role='dialog']",
    ".vortex07-all-badges-modal",
  ].join(", ");

  function looksLikeReportDialog(el) {
    if (!(el instanceof Element)) return false;
    const text = safeString(el.textContent).toLowerCase();
    return (
      /report\s+user|submit\s+report|report\s+reason|inappropriate/.test(text) ||
      /report/i.test(el.getAttribute("aria-label") || "") ||
      /\breport\b/i.test(el.className || "")
    );
  }
  function assetUrl(path) {
    if (!path) return "";
    try {
      if (Ext?.getURL) {
        const url = Ext.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
    } catch {
      /* ignore */
    }
    try {
      if (chrome?.runtime?.getURL) {
        const url = chrome.runtime.getURL(path);
        if (url && !/\/\/invalid\b/i.test(url)) return url;
      }
    } catch {
      /* ignore */
    }
    return path;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeString(value) {
    return String(value ?? "");
  }

  function normalizeType(type) {
    const t = safeString(type).toLowerCase();
    if (t === "warn" || t === "warning") return "warning";
    if (t === "error") return "error";
    if (t === "question" || t === "confirm" || t === "ask") return "question";
    return "info";
  }

  function iconSvgHtml(type) {
    const t = normalizeType(type);
    if (t === "warning") {
      return `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path fill="#F0C000" stroke="#000" stroke-width="0.6" d="M8 1.5L1.2 14.2h13.6L8 1.5z"/><rect x="7.2" y="5.5" width="1.6" height="4.2" fill="#000"/><rect x="7.2" y="11" width="1.6" height="1.6" fill="#000"/></svg>`;
    }
    if (t === "error") {
      return `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#E81123"/><path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" stroke="#FFF" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    }
    /* Classic XP blue “i” info badge */
    return `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#2A5DB0"/><circle cx="8" cy="8" r="7" fill="none" stroke="#0B3D91" stroke-width="0.75"/><circle cx="8" cy="4.6" r="1.15" fill="#FFF"/><rect x="7.1" y="6.6" width="1.8" height="5.2" rx="0.4" fill="#FFF"/></svg>`;
  }

  function buildBalloonEl({ title, message, type, variant, withClose }) {
    const balloon = document.createElement("div");
    balloon.className = `vortex07-xp-balloon vortex07-xp-balloon--${variant}`;
    balloon.setAttribute("role", variant === "toast" ? "alert" : "tooltip");
    if (variant === "toast") balloon.setAttribute("aria-live", "polite");

    const closeHtml = withClose
      ? `<button type="button" class="vortex07-xp-balloon-close" aria-label="Close">×</button>`
      : "";

    balloon.innerHTML = `
      <div class="vortex07-xp-balloon-header">
        <span class="vortex07-xp-balloon-icon">${iconSvgHtml(type)}</span>
        <span class="vortex07-xp-balloon-title">${escapeHtml(title)}</span>
      </div>
      <div class="vortex07-xp-balloon-body">${escapeHtml(message)}</div>
      ${closeHtml}
    `;
    return balloon;
  }

  function showBalloon({
    title = "",
    message = "",
    type = "info",
    duration = BALLOON_DURATION,
    anchor = null,
  } = {}) {
    if (activeBalloon) {
      notificationQueue.push({ title, message, type, duration, anchor });
      return;
    }

    const useAnchor = anchor instanceof Element && document.contains(anchor);
    const balloon = buildBalloonEl({
      title: title || "Vortex07",
      message,
      type,
      variant: useAnchor ? "hover" : "toast",
      withClose: !useAnchor,
    });
    if (useAnchor) {
      balloon.classList.add("vortex07-xp-balloon--toast-anchored");
      balloon.setAttribute("role", "alert");
      balloon.setAttribute("aria-live", "polite");
    }

    document.body.appendChild(balloon);
    activeBalloon = balloon;
    balloon.querySelector(".vortex07-xp-balloon-close")?.addEventListener("click", () => hideBalloon());
    balloonTimer = setTimeout(() => hideBalloon(), duration);

    requestAnimationFrame(() => {
      if (useAnchor) positionHoverTip(balloon, anchor);
      balloon.classList.add("is-visible");
    });
  }

  function hideBalloon() {
    if (!activeBalloon) return;
    if (balloonTimer) {
      clearTimeout(balloonTimer);
      balloonTimer = null;
    }
    const balloon = activeBalloon;
    activeBalloon = null;
    balloon.classList.remove("is-visible");
    balloon.classList.add("is-hiding");
    setTimeout(() => {
      balloon.parentNode?.removeChild(balloon);
      if (notificationQueue.length > 0) showBalloon(notificationQueue.shift());
    }, BALLOON_FADE);
  }

  const TAIL_GAP = 10;

  function navBottomY() {
    const nav =
      document.querySelector("#Navigation, .vortex07-nav-tabs, #Header, #Banner") ||
      null;
    if (!nav) return 0;
    try {
      return nav.getBoundingClientRect().bottom || 0;
    } catch {
      return 0;
    }
  }

  function positionHoverTip(balloon, anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const estimatedHeight = balloon.offsetHeight || 56;
    const shortTip = (balloon.textContent || "").trim().length < 48;
    const tipWidth = Math.min(shortTip ? 180 : HOVER_TIP_WIDTH, window.innerWidth - 8);
    const anchorCenterX = rect.left + rect.width / 2;
    const underChrome = rect.top < navBottomY() + 8;

    // Prefer below — report/flag tips near the purple nav get clipped if flipped up
    let placeBelow = true;
    const forceBelow =
      underChrome ||
      anchorEl.matches?.(
        ".report-btn, .has-tooltip, [tooltip], [data-tooltip], .profile-actions button, .user-card-actions button",
      );
    if (
      !forceBelow &&
      rect.bottom + TAIL_GAP + estimatedHeight > window.innerHeight - 4 &&
      rect.top > estimatedHeight + TAIL_GAP + 4
    ) {
      placeBelow = false;
    }

    let left = anchorCenterX - tipWidth / 2;
    if (left + tipWidth > window.innerWidth - 4) left = window.innerWidth - tipWidth - 4;
    left = Math.max(4, left);

    let top = placeBelow
      ? rect.bottom + TAIL_GAP
      : rect.top - estimatedHeight - TAIL_GAP;

    const chromeFloor = navBottomY() + 4;
    if (top < chromeFloor) {
      placeBelow = true;
      top = Math.max(rect.bottom + TAIL_GAP, chromeFloor);
    }

    const tailX = Math.max(14, Math.min(tipWidth - 14, anchorCenterX - left));

    balloon.dataset.tail = placeBelow ? "top" : "bottom";
    balloon.style.width = `${tipWidth}px`;
    balloon.style.left = `${Math.round(left)}px`;
    balloon.style.top = `${Math.round(top)}px`;
    balloon.style.setProperty("--v07-tail-x", `${Math.round(tailX)}px`);
  }

  function showHoverTip(anchorEl, { title = "", message = "", type = "info" } = {}) {
    if (!anchorEl || !document.documentElement.classList.contains("vortex07-active")) return;
    const text = safeString(message || title).trim();
    if (!text) return;

    hideHoverTip(true);
    const tipTitle = safeString(title).trim() || "Vortex07";
    const tipMessage = safeString(message).trim() || tipTitle;
    const balloon = buildBalloonEl({
      title: tipTitle,
      message: tipMessage === tipTitle ? "" : tipMessage,
      type,
      variant: "hover",
      withClose: false,
    });

    if (!safeString(message).trim()) {
      const body = balloon.querySelector(".vortex07-xp-balloon-body");
      if (body) body.hidden = true;
    }

    document.body.appendChild(balloon);
    hoverTipEl = balloon;
    hoverAnchor = anchorEl;
    positionHoverTip(balloon, anchorEl);
    requestAnimationFrame(() => {
      if (hoverTipEl === balloon) {
        positionHoverTip(balloon, anchorEl);
        balloon.classList.add("is-visible");
      }
    });
  }

  function hideHoverTip(immediate = false) {
    const balloon = hoverTipEl;
    hoverTipEl = null;
    hoverAnchor = null;
    if (!balloon) return;
    balloon.classList.remove("is-visible");
    if (immediate) {
      balloon.remove();
      return;
    }
    balloon.classList.add("is-hiding");
    setTimeout(() => balloon.remove(), BALLOON_FADE);
  }

  function tipLabelFor(el) {
    return (
      safeString(el.getAttribute("data-vortex07-tip")).trim() ||
      safeString(el.getAttribute("tooltip")).trim() ||
      safeString(el.getAttribute("data-tooltip")).trim() ||
      safeString(el.getAttribute("title")).trim() ||
      safeString(el.getAttribute("aria-label")).trim()
    );
  }

  function promoteTitleToTip(el) {
    if (!(el instanceof Element)) return null;
    // No XP balloons on the image topbar strip
    if (isTopbarChrome(el)) return null;
    const existing = safeString(el.getAttribute("data-vortex07-tip")).trim();
    const tooltip = safeString(
      el.getAttribute("tooltip") || el.getAttribute("data-tooltip"),
    ).trim();
    const title = safeString(el.getAttribute("title")).trim();
    const label = existing || tooltip || title;
    if (!label) return null;

    el.setAttribute("data-vortex07-tip", label);
    el.removeAttribute("title");
    el.removeAttribute("tooltip");
    el.removeAttribute("data-tooltip");
    // Stop playvortex CSS/JS modern tooltip chrome
    el.classList.remove("has-tooltip");
    if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", label);
    return label;
  }

  function resolveTipTarget(node) {
    if (!(node instanceof Element)) return null;
    if (node.closest(".vortex07-xp-balloon, .vortex07-xp-overlay, .tippy-box, [data-tippy-root]")) {
      return null;
    }
    if (isTopbarChrome(node)) return null;
    // Report is a click menu — never hijack with hover balloons
    if (node.closest(REPORT_BTN_SELECTOR)) return null;
    const hit = node.closest(ACTION_TIP_SELECTOR);
    if (!(hit instanceof Element) || isTopbarChrome(hit)) return null;
    if (hit.matches?.(REPORT_BTN_SELECTOR)) return null;
    return hit;
  }

  function isTippyRoot(el) {
    if (!(el instanceof Element)) return false;
    return Boolean(
      el.matches?.(
        ".tippy-box, .tippy-content, [data-tippy-root], .tippy-popper, [id^='tippy-']",
      ) || el.closest?.(".tippy-box, [data-tippy-root], .tippy-popper, [id^='tippy-']"),
    );
  }

  function isInteractiveSiteOverlay(el) {
    if (!(el instanceof Element)) return false;
    if (isTippyRoot(el)) return true;
    if (el.matches?.("[popover], dialog, .modal-overlay, .modal")) return true;
    const text = safeString(el.textContent).toLowerCase();
    if (/report\s+user|submit\s+report|report\s+reason/.test(text)) return true;
    // Tippy / menus with actionable controls — never auto-hide
    if (el.querySelector?.("button, a, input, select, textarea, [role='menuitem']")) {
      return true;
    }
    return false;
  }

  /** Hide pure CSS/Mui hover chrome only — never kill tippy report menus. */
  function killModernTooltips(root = document) {
    const scope = root instanceof Element ? root : document;
    scope
      .querySelectorAll?.(
        ".MuiTooltip-popper, .MuiTooltip-tooltip, .tooltip-inner",
      )
      ?.forEach((el) => {
        if (el.closest?.(".vortex07-xp-balloon, .vortex07-xp-overlay")) return;
        if (isInteractiveSiteOverlay(el)) return;
        el.style.setProperty("display", "none", "important");
        el.style.setProperty("visibility", "hidden", "important");
      });
  }

  /** Restyle tippy / report popovers as XP balloons / dialogs. */
  function enhanceSiteOverlays(root = document) {
    const scope = root instanceof Element ? root : document;
    const boxes = [
      ...scope.querySelectorAll?.(
        ".tippy-box, [data-tippy-root] .tippy-box, [id^='tippy-'] .tippy-box",
      ),
    ];
    document.querySelectorAll("[popover]").forEach((el) => {
      try {
        if (el.matches?.(":popover-open")) boxes.push(el);
      } catch {
        /* ignore */
      }
    });

    boxes.forEach((box) => {
      if (!(box instanceof Element)) return;
      if (box.closest?.(".vortex07-xp-balloon, .vortex07-xp-overlay")) return;
      box.classList.add("vortex07-xp-tippy", "vortex07-xp-window");
      box.style.removeProperty("display");
      box.style.removeProperty("visibility");
      if (isInteractiveSiteOverlay(box) || looksLikeReportDialog(box)) {
        box.classList.add("v07-xp-dialog", "vortex07-xp-report-dialog");
      }
      // Strip modern tippy theme attrs that paint dark gradients
      box.removeAttribute("data-theme");
      box.style.setProperty("background", "#ffffe1", "important");
      box.style.setProperty("background-color", "#ffffe1", "important");
      box.style.setProperty("background-image", "none", "important");
      box.style.setProperty("border", "1px solid #000", "important");
      box.style.setProperty("border-radius", "0", "important");
      box.style.setProperty("box-shadow", "2px 2px 0 rgba(0,0,0,0.35)", "important");
      box.style.setProperty("color", "#000", "important");
      box.style.setProperty(
        "font",
        '9pt Tahoma, "MS Sans Serif", sans-serif',
        "important",
      );
    });
  }

  function scrubReportBtnChrome(root = document) {
    const scope = root instanceof Element || root === document ? root : document;
    const nodes =
      scope === document
        ? document.querySelectorAll(REPORT_BTN_SELECTOR)
        : [
            ...(scope.matches?.(REPORT_BTN_SELECTOR) ? [scope] : []),
            ...scope.querySelectorAll(REPORT_BTN_SELECTOR),
          ];
    nodes.forEach((el) => {
      // Keep aria-label for a11y; drop modern title/tooltip attrs so site chrome stays dead
      const label =
        safeString(el.getAttribute("aria-label")).trim() ||
        safeString(el.getAttribute("title")).trim() ||
        "Report";
      if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", label);
      el.removeAttribute("title");
      el.removeAttribute("tooltip");
      el.removeAttribute("data-tooltip");
      el.classList.remove("has-tooltip");
      el.classList.add("vortex07-report-btn");
    });
  }

  function prepActionTips(root = document) {
    if (!document.documentElement.classList.contains("vortex07-active")) return;
    const scope = root instanceof Element || root === document ? root : document;
    const nodes =
      scope === document
        ? document.querySelectorAll(ACTION_TIP_SELECTOR)
        : [
            ...(scope.matches?.(ACTION_TIP_SELECTOR) ? [scope] : []),
            ...scope.querySelectorAll(ACTION_TIP_SELECTOR),
          ];
    nodes.forEach((el) => {
      if (el.matches?.(REPORT_BTN_SELECTOR) || el.closest?.(REPORT_BTN_SELECTOR)) return;
      promoteTitleToTip(el);
    });
    scrubReportBtnChrome(scope);
    killModernTooltips(scope);
    enhanceSiteOverlays(scope);
    prepSupportFab();
  }

  function schedulePrepActionTips() {
    clearTimeout(tipPrepTimer);
    tipPrepTimer = setTimeout(() => prepActionTips(), 80);
  }

  function looksLikeSupportFab(el) {
    if (!(el instanceof Element)) return false;
    const label = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""} ${el.getAttribute("data-vortex07-tip") || ""} ${el.className || ""} ${el.id || ""}`.toLowerCase();
    if (/support|helpdesk|help-center|customer|chat-widget|launcher/.test(label)) return true;
    try {
      const style = global.getComputedStyle(el);
      if (!/^(fixed|sticky|absolute)$/.test(style.position)) return false;
      const rect = el.getBoundingClientRect();
      return (
        rect.bottom > window.innerHeight - 140 &&
        rect.right > window.innerWidth - 140 &&
        rect.width <= 80 &&
        rect.height <= 80 &&
        rect.width >= 18 &&
        rect.height >= 18
      );
    } catch {
      return false;
    }
  }

  function prepSupportFab() {
    document
      .querySelectorAll(
        'button, a, [role="button"], [class*="support"], [id*="support"], [class*="help"], [id*="help"]',
      )
      .forEach((el) => {
        if (!looksLikeSupportFab(el)) return;
        el.classList.add("vortex07-xp-support-fab");
        const label = tipLabelFor(el) || "Support";
        if (!el.getAttribute("data-vortex07-tip")) el.setAttribute("data-vortex07-tip", label);
        if (el.hasAttribute("title")) el.removeAttribute("title");
        if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", label);
      });
  }

  function onTipEnter(e) {
    const target = resolveTipTarget(e.target);
    if (!target) return;
    if (hoverAnchor === target && hoverTipEl) return;
    const label = promoteTitleToTip(target) || tipLabelFor(target);
    if (!label) return;
    const lower = label.toLowerCase();
    const type = /error|fail|blocked/.test(lower)
      ? "error"
      : /warn|report|flag|caution/.test(lower)
        ? "warning"
        : "info";
    let tipTitle = label;
    let tipMessage = "";
    if (/report/.test(lower)) {
      tipTitle = "Report";
      tipMessage = label;
    } else if (/support|help/.test(lower)) {
      tipTitle = "Support";
      tipMessage = label;
    }
    showHoverTip(target, { title: tipTitle, message: tipMessage, type });
  }

  function onTipLeave(e) {
    const target = resolveTipTarget(e.target);
    if (!target) return;
    const next = e.relatedTarget;
    if (next instanceof Node && target.contains(next)) return;
    if (hoverAnchor === target) hideHoverTip();
  }

  function onScrollOrResize() {
    if (hoverTipEl && hoverAnchor) positionHoverTip(hoverTipEl, hoverAnchor);
  }

  function onReportPointerDown(e) {
    const btn = e.target?.closest?.(REPORT_BTN_SELECTOR);
    if (!btn) return;
    // Drop any stray hover tip so it doesn't flash over the click menu
    hideHoverTip(true);
  }

  function startTips() {
    if (tipsStarted) return;
    tipsStarted = true;
    document.addEventListener("mouseover", onTipEnter, true);
    document.addEventListener("mouseout", onTipLeave, true);
    document.addEventListener("pointerdown", onReportPointerDown, true);
    document.addEventListener(
      "focusin",
      (e) => {
        if (resolveTipTarget(e.target)) onTipEnter({ target: e.target });
      },
      true,
    );
    document.addEventListener(
      "focusout",
      (e) => {
        const target = resolveTipTarget(e.target);
        if (target && hoverAnchor === target) hideHoverTip();
      },
      true,
    );
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    const mo = new MutationObserver((mutations) => {
      let touchedOverlay = false;
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (!(n instanceof Element)) continue;
          if (
            isTippyRoot(n) ||
            n.matches?.(".modal-overlay, .modal, [popover], [role='dialog']") ||
            n.querySelector?.(
              ".tippy-box, .modal-overlay, .modal, [popover], [role='dialog']",
            )
          ) {
            touchedOverlay = true;
            break;
          }
        }
        if (touchedOverlay) break;
      }
      schedulePrepActionTips();
      if (touchedOverlay) {
        // Restyle immediately so tippy never flashes modern purple
        enhanceSiteOverlays();
        scheduleEnhancePopups();
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    prepActionTips();
  }

  /* ---------- XP windows / dialogs ---------- */

  function showAlert({
    title = "Vortex07",
    message = "",
    type = "info",
    buttons = [{ label: "OK", value: "ok" }],
  }) {
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "vortex07-xp-overlay";
      overlay.setAttribute("role", "presentation");

      const iconMap = {
        info: assetUrl("assets/xp/info.svg"),
        warning: assetUrl("assets/xp/warning.ico"),
        error: assetUrl("assets/xp/error.svg"),
        question: assetUrl("assets/xp/question.svg"),
      };
      const iconSrc = iconMap[normalizeType(type)] || iconMap.info;
      const buttonsHtml = buttons
        .map(
          (btn) =>
            `<button type="button" class="vortex07-xp-dialog__btn rbx-2007-btn" data-value="${escapeHtml(btn.value)}">${escapeHtml(btn.label)}</button>`,
        )
        .join("");

      overlay.innerHTML = `
        <div class="vortex07-xp-dialog v07-xp-dialog" role="dialog" aria-modal="true" aria-labelledby="vortex07-xp-dialog-title">
          <div class="vortex07-xp-titlebar v07-xp-titlebar">
            <img src="${assetUrl("assets/xp/workstation.svg")}" alt="" width="16" height="16" class="vortex07-xp-titlebar__icon" />
            <span id="vortex07-xp-dialog-title" class="vortex07-xp-titlebar__text">${escapeHtml(title)}</span>
            <button type="button" class="vortex07-xp-titlebar__close" aria-label="Close">×</button>
          </div>
          <div class="vortex07-xp-dialog__body">
            <div class="vortex07-xp-dialog__icon">
              <img src="${escapeHtml(iconSrc)}" alt="" width="32" height="32" />
            </div>
            <div class="vortex07-xp-dialog__message">${escapeHtml(message)}</div>
          </div>
          <div class="vortex07-xp-dialog__footer">${buttonsHtml}</div>
        </div>`;

      document.body.appendChild(overlay);
      const dialog = overlay.querySelector(".vortex07-xp-dialog");

      function escapeHandler(e) {
        if (e.key === "Escape") cleanup("cancel");
      }

      function cleanup(value) {
        document.removeEventListener("keydown", escapeHandler);
        overlay.remove();
        resolve(value);
      }

      document.addEventListener("keydown", escapeHandler);

      dialog.addEventListener("click", (e) => {
        const btn = e.target.closest(".vortex07-xp-dialog__btn");
        if (btn) {
          cleanup(btn.getAttribute("data-value") || "ok");
          return;
        }
        if (e.target.closest(".vortex07-xp-titlebar__close")) cleanup("cancel");
      });
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) cleanup("cancel");
      });

      setTimeout(() => dialog.querySelector(".vortex07-xp-dialog__btn")?.focus(), 40);
    });
  }

  async function showConfirm(title, message) {
    return showAlert({
      title: title || "Vortex07",
      message: message || "",
      type: "question",
      buttons: [
        { label: "OK", value: "ok" },
        { label: "Cancel", value: "cancel" },
      ],
    });
  }

  /** @returns {Promise<boolean>} */
  async function confirm(message, title = "Confirm") {
    const result = await showConfirm(title, message);
    return result === "ok";
  }

  /**
   * Retrofit native / extension popups with XP window chrome classes.
   */
  function enhancePopupEl(el) {
    if (!(el instanceof Element)) return;
    if (el.closest(".vortex07-xp-overlay, .vortex07-xp-balloon")) return;
    if (el.classList.contains("vortex07-xp-dialog") && el.closest(".vortex07-xp-overlay")) {
      return;
    }

    const isReport = looksLikeReportDialog(el);
    const isModal =
      el.classList.contains("modal") ||
      el.getAttribute("role") === "dialog" ||
      isReport;

    el.classList.add("vortex07-xp-window");
    if (isModal) el.classList.add("v07-xp-dialog");
    if (isReport) el.classList.add("vortex07-xp-report-dialog");

    if (isModal) {
      let title = el.querySelector(
        ".modal-title, .dialog-title, [class*='modal-title'], [class*='dialog-title'], h2, h3, .modal-header",
      );
      if (!title) {
        const first = el.firstElementChild;
        if (first && /report|settings|confirm|email|password|account|auth/i.test(first.textContent || "")) {
          title = first;
        }
      }
      if (title) {
        title.classList.add("v07-xp-titlebar", "vortex07-xp-titlebar__text", "modal-title");
      }
      const close =
        el.querySelector(
          ".modal-close, .dialog-close, [aria-label='Close'], [aria-label='close'], button.close",
        ) ||
        [...el.querySelectorAll("button")].find((b) =>
          /^[×x✕]$/i.test((b.textContent || "").trim()),
        );
      if (close) {
        close.classList.add("modal-close");
        close.textContent = "×";
      }
      return;
    }

    if (el.classList.contains("v07-xp-dialog")) {
      const bar = el.querySelector(".v07-xp-titlebar, [class*='titlebar']");
      if (bar) bar.classList.add("v07-xp-titlebar");
    }
  }

  function enhancePopups(root = document) {
    if (!document.documentElement.classList.contains("vortex07-active")) return;
    const scope = root instanceof Element ? root : document;
    const list =
      scope === document
        ? document.querySelectorAll(POPUP_SELECTOR)
        : [
            ...(scope.matches?.(POPUP_SELECTOR) ? [scope] : []),
            ...scope.querySelectorAll(POPUP_SELECTOR),
          ];
    list.forEach((el) => enhancePopupEl(el));

    // Overlay skins + catch report dialogs that lack .modal
    document.querySelectorAll(".modal-overlay").forEach((ov) => {
      if (isTippyRoot(ov)) return;
      ov.classList.add("vortex07-xp-popup-overlay");
    });
    document.querySelectorAll("body > div, #Body > div, [class*='overlay']").forEach((ov) => {
      if (!(ov instanceof Element)) return;
      if (ov.classList.contains("vortex07-xp-overlay")) return;
      // Never promote tippy roots into full-screen modal overlays (that kills the menu)
      if (isTippyRoot(ov)) {
        enhanceSiteOverlays(ov);
        return;
      }
      const isOverlay =
        /overlay/i.test(ov.className || "") || /overlay/i.test(ov.id || "");
      const isSelfDialog = looksLikeReportDialog(ov) && !isTippyRoot(ov);
      const dialog =
        ov.querySelector(".modal, [role='dialog']") || (isSelfDialog ? ov : null);
      if (!dialog) return;
      if (isTippyRoot(dialog)) {
        enhanceSiteOverlays(dialog);
        return;
      }
      // Only promote a genuine overlay: the dialog is the container itself, a
      // direct child, or the container is actually named an overlay. Never
      // retrofit a page content wrapper — settings nests .modal elements deep
      // inside .page-content, and promoting that freezes the whole page as a
      // full-screen fixed overlay.
      if (dialog !== ov && dialog.parentElement !== ov && !isOverlay) return;
      ov.classList.add("vortex07-xp-popup-overlay", "modal-overlay");
      enhancePopupEl(dialog);
    });
    enhanceSiteOverlays();
  }

  function scheduleEnhancePopups() {
    clearTimeout(popupPrepTimer);
    popupPrepTimer = setTimeout(() => enhancePopups(), 60);
  }

  function startPopups() {
    if (popupsStarted) return;
    popupsStarted = true;
    enhancePopups();
  }

  function initCssVars() {
    const root = document.documentElement;
    if (!root.classList.contains("vortex07-active")) return;
    root.style.setProperty("--v07-xp-info", `url("${assetUrl("assets/xp/info.svg")}")`);
    root.style.setProperty("--v07-xp-warning", `url("${assetUrl("assets/xp/warning.ico")}")`);
    root.style.setProperty("--v07-xp-error", `url("${assetUrl("assets/xp/error.svg")}")`);
  }

  function onActiveChange() {
    if (document.documentElement.classList.contains("vortex07-active")) {
      initCssVars();
      startTips();
      startPopups();
      schedulePrepActionTips();
      scheduleEnhancePopups();
    } else {
      hideHoverTip(true);
      hideBalloon();
    }
  }

  const observer = new MutationObserver(onActiveChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  onActiveChange();

  const api = {
    showBalloon,
    showHoverTip,
    hideHoverTip,
    showAlert,
    showConfirm,
    confirm,
    hideBalloon,
    startTips,
    prepActionTips,
    enhancePopups,
    scheduleEnhancePopups,
  };

  global.Vortex07Xp = api;
  // Back-compat for call sites
  global.Vortex07XpNotifications = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
