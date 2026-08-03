/**
 * Catalog polish — Clothing / Faces / Body Colors + blocky color editor.
 */
(function initVortex07Catalog(global) {
  // Simple mode — classic 12
  const BRICK_COLORS_SIMPLE = [
    { id: 1, name: "White", hex: "#F2F3F3" },
    { id: 26, name: "Black", hex: "#1B2A35" },
    { id: 1003, name: "Really black", hex: "#111111" },
    { id: 194, name: "Medium stone grey", hex: "#A3A2A5" },
    { id: 21, name: "Bright red", hex: "#C4281C" },
    { id: 23, name: "Bright blue", hex: "#0D69AC" },
    { id: 24, name: "Bright yellow", hex: "#F5CD30" },
    { id: 37, name: "Bright green", hex: "#4B974B" },
    { id: 106, name: "Bright orange", hex: "#DA8541" },
    { id: 104, name: "Bright violet", hex: "#6B327C" },
    { id: 18, name: "Nougat", hex: "#CC8E69" },
    { id: 5, name: "Brick yellow", hex: "#D7C59A" },
  ];

  // Advanced — used 2006 BrickColors + full 2009 set
  // Source: https://oldrobloxpalette.neocities.org/
  const BRICK_COLORS_ADVANCED = [
    // --- 2006 (non–struck-out) ---
    { id: 1, name: "White", hex: "#F2F3F3" },
    { id: 5, name: "Brick yellow", hex: "#D7C59A" },
    { id: 9, name: "Light reddish violet", hex: "#E8BAC8" },
    { id: 11, name: "Pastel Blue", hex: "#80BBDB" },
    { id: 18, name: "Nougat", hex: "#CC8E69" },
    { id: 21, name: "Bright red", hex: "#C4281C" },
    { id: 23, name: "Bright blue", hex: "#0D69AC" },
    { id: 24, name: "Bright yellow", hex: "#F5CD30" },
    { id: 26, name: "Black", hex: "#1B2A35" },
    { id: 28, name: "Dark green", hex: "#287F47" },
    { id: 29, name: "Medium green", hex: "#A1C48C" },
    { id: 37, name: "Bright green", hex: "#4B974B" },
    { id: 38, name: "Dark orange", hex: "#A05F35" },
    { id: 45, name: "Light blue", hex: "#B4D2E4" },
    { id: 101, name: "Medium red", hex: "#DA867A" },
    { id: 102, name: "Medium blue", hex: "#6E99CA" },
    { id: 104, name: "Bright violet", hex: "#6B327C" },
    { id: 105, name: "Br. yellowish orange", hex: "#E29B40" },
    { id: 106, name: "Bright orange", hex: "#DA8541" },
    { id: 107, name: "Bright bluish green", hex: "#008F9C" },
    { id: 119, name: "Br. yellowish green", hex: "#A4BD47" },
    { id: 125, name: "Light orange", hex: "#EAB892" },
    { id: 135, name: "Sand blue", hex: "#74869D" },
    { id: 141, name: "Earth green", hex: "#27462D" },
    { id: 151, name: "Sand green", hex: "#789082" },
    { id: 153, name: "Sand red", hex: "#957977" },
    { id: 192, name: "Reddish brown", hex: "#694028" },
    { id: 194, name: "Medium stone grey", hex: "#A3A2A5" },
    { id: 199, name: "Dark stone grey", hex: "#635F62" },
    { id: 208, name: "Light stone grey", hex: "#E5E4DF" },
    { id: 217, name: "Brown", hex: "#7C5C46" },
    { id: 226, name: "Cool yellow", hex: "#FDEA8D" },
    // --- 2009 ---
    { id: 1001, name: "Institutional white", hex: "#F8F8F8" },
    { id: 1002, name: "Mid gray", hex: "#CDCDCD" },
    { id: 1003, name: "Really black", hex: "#111111" },
    { id: 1004, name: "Really red", hex: "#FF0000" },
    { id: 1005, name: "Neon orange", hex: "#FFB000" },
    { id: 1006, name: "Alder", hex: "#B480FF" },
    { id: 1007, name: "Dusty Rose", hex: "#A34B4B" },
    { id: 1008, name: "Olive", hex: "#C1BE42" },
    { id: 1009, name: "New Yeller", hex: "#FFFF00" },
    { id: 1010, name: "Really blue", hex: "#0000FF" },
    { id: 1011, name: "Navy blue", hex: "#002060" },
    { id: 1012, name: "Deep blue", hex: "#2154B9" },
    { id: 1013, name: "Cyan", hex: "#04AFEC" },
    { id: 1014, name: "CGA brown", hex: "#AA5500" },
    { id: 1015, name: "Magenta", hex: "#AA00AA" },
    { id: 1016, name: "Pink", hex: "#FF66CC" },
    { id: 1017, name: "Deep orange", hex: "#FFAF00" },
    { id: 1018, name: "Teal", hex: "#12EED4" },
    { id: 1019, name: "Toothpaste", hex: "#00FFFF" },
    { id: 1020, name: "Lime green", hex: "#00FF00" },
    { id: 1021, name: "Camo", hex: "#3A7D15" },
    { id: 1022, name: "Grime", hex: "#7F8E64" },
    { id: 1023, name: "Lavender", hex: "#8C5B9F" },
    { id: 1024, name: "Pastel light blue", hex: "#AFDDFF" },
    { id: 1025, name: "Pastel orange", hex: "#FFC9C9" },
    { id: 1026, name: "Pastel violet", hex: "#B1A7FF" },
    { id: 1027, name: "Pastel blue-green", hex: "#9FF3E9" },
    { id: 1028, name: "Pastel green", hex: "#CCFFCC" },
    { id: 1029, name: "Pastel yellow", hex: "#FFFFCC" },
    { id: 1030, name: "Pastel brown", hex: "#FFCC99" },
    { id: 1031, name: "Royal purple", hex: "#6225D1" },
    { id: 1032, name: "Hot pink", hex: "#FF00BF" },
  ];

  const BODY_SLOTS = [0, 1, 2, 3, 4, 5];

  // Faces and Body Colors are separate top-level sections — never nested together.
  const GROUPS = [
    {
      id: "clothing",
      label: "Clothing",
      subs: [
        { id: "shirts", label: "Shirts", match: ["shirt", "shirts"] },
        { id: "pants", label: "Pants", match: ["pant", "pants"] },
      ],
    },
    {
      id: "faces",
      label: "Faces",
      subs: [{ id: "faces", label: "Faces", match: ["face", "faces"] }],
    },
    {
      id: "colors",
      label: "Body Colors",
      subs: [{ id: "colors", label: "Body Colors", match: null }],
    },
  ];

  let activeGroup = "clothing";
  let activeSub = "shirts";
  let selectedSlot = 0;
  let advancedMode = false;
  let gridObserver = null;
  let swatchObserver = null;

  function isCatalogRoute() {
    const path = String(location.pathname || "");
    return path === "/catalog" || path.startsWith("/catalog/");
  }

  function currentGroup() {
    return GROUPS.find((g) => g.id === activeGroup) || GROUPS[0];
  }

  function currentSub() {
    const group = currentGroup();
    return (
      group.subs.find((s) => s.id === activeSub) || group.subs[0] || null
    );
  }

  function normalizeHex(value) {
    const raw = String(value || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toUpperCase();
    if (/^#[0-9a-f]{3}$/i.test(raw)) {
      return (
        "#" +
        raw
          .slice(1)
          .split("")
          .map((ch) => ch + ch)
          .join("")
          .toUpperCase()
      );
    }
    const rgb = String(value || "").match(
      /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i,
    );
    if (rgb) {
      return (
        "#" +
        [rgb[1], rgb[2], rgb[3]]
          .map((n) => Number(n).toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase()
      );
    }
    return null;
  }

  function sectionKeyFromLabel(label) {
    const text = String(label || "")
      .trim()
      .toLowerCase();
    if (!text) return "";
    if (text.endsWith("s")) return text.slice(0, -1);
    return text;
  }

  function getSlotColor(slot) {
    const swatch =
      document.getElementById("swatch-" + slot) ||
      document.querySelector(
        `.body-color-cell[data-slot="${slot}"] .color-swatch`,
      );
    if (!swatch) return null;

    const candidates = [
      swatch.style.backgroundColor,
      swatch.style.background,
      swatch.getAttribute("style"),
      getComputedStyle(swatch).backgroundColor,
    ];

    for (const candidate of candidates) {
      const hex = normalizeHex(candidate);
      if (hex) return hex;
    }
    return null;
  }

  function getUniformBodyColor() {
    const first = getSlotColor(0);
    if (!first) return null;
    for (const slot of BODY_SLOTS) {
      if (getSlotColor(slot) !== first) return null;
    }
    return first;
  }

  function syncBodyMapColors() {
    document.querySelectorAll(".vortex07-body-part").forEach((part) => {
      const slot = Number.parseInt(part.dataset.slot, 10);
      if (!Number.isFinite(slot)) return;
      const hex = getSlotColor(slot);
      if (!hex) return;
      part.style.setProperty("background-color", hex, "important");
      part.style.setProperty("background", hex, "important");
    });
    syncPaletteSelection();
  }

  function syncPaletteSelection() {
    const equipped = advancedMode
      ? getSlotColor(selectedSlot)
      : getUniformBodyColor() || getSlotColor(1) || getSlotColor(0);

    document.querySelectorAll(".vortex07-palette-swatch").forEach((swatch) => {
      const hex =
        normalizeHex(swatch.dataset.hex) ||
        normalizeHex(swatch.style.backgroundColor) ||
        normalizeHex(swatch.style.background);
      const on = Boolean(equipped && hex && equipped === hex);
      swatch.classList.toggle("selected", on);
      swatch.classList.toggle("vortex07-palette-equipped", on);
      swatch.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  function markSelectedSlot(slot) {
    selectedSlot = Number.isFinite(slot) ? slot : 0;

    document.querySelectorAll(".body-color-cell").forEach((el) => {
      const on = Number.parseInt(el.dataset.slot, 10) === selectedSlot;
      el.classList.toggle("selected", on);
      el.classList.toggle("vortex07-color-selected", on);
    });

    document.querySelectorAll(".vortex07-body-part").forEach((part) => {
      const on = Number.parseInt(part.dataset.slot, 10) === selectedSlot;
      part.classList.toggle("selected", on);
      part.setAttribute("aria-pressed", on ? "true" : "false");
    });

    syncPaletteSelection();
  }

  function selectBodySlot(slot) {
    const cell = document.querySelector(`.body-color-cell[data-slot="${slot}"]`);
    if (!cell) return;
    markSelectedSlot(slot);
    cell.click();
  }

  function makePart(slot, className, label) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vortex07-body-part " + className;
    btn.dataset.slot = String(slot);
    btn.title = label;
    btn.setAttribute("aria-label", label);
    return btn;
  }

  function currentPaletteColors() {
    return advancedMode ? BRICK_COLORS_ADVANCED : BRICK_COLORS_SIMPLE;
  }

  function fillPalette(palette) {
    if (!palette) return;
    palette.replaceChildren();
    palette.dataset.vortex07BrickPalette = advancedMode
      ? "2006-2009"
      : "2007-og12";

    currentPaletteColors().forEach((color) => {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.className = "vortex07-palette-swatch";
      swatch.style.background = color.hex;
      swatch.dataset.hex = color.hex;
      swatch.title = color.name;
      swatch.dataset.brickId = String(color.id);
      swatch.setAttribute("role", "option");
      swatch.setAttribute("aria-label", color.name);
      swatch.setAttribute("aria-checked", "false");
      swatch.addEventListener("click", (event) => {
        event.preventDefault();
        applyPaletteColor(color.hex);
      });
      palette.appendChild(swatch);
    });
  }

  function setAdvancedMode(on, panel) {
    advancedMode = Boolean(on);
    const root = panel || document.querySelector(".vortex07-body-colors-panel");
    if (!root) return;

    root.classList.toggle("vortex07-body-advanced", advancedMode);
    const map = root.querySelector(".vortex07-body-map");
    const hint = root.querySelector(".vortex07-palette-hint");
    const toggle = root.querySelector(".vortex07-body-advanced-toggle");
    const palette = root.querySelector(".vortex07-color-palette");
    if (map) map.hidden = !advancedMode;
    if (hint) {
      hint.textContent = advancedMode
        ? "Select a part, then a color"
        : "Pick a color to paint your whole avatar";
    }
    if (toggle) toggle.checked = advancedMode;
    fillPalette(palette);
    syncPaletteSelection();
  }

  function ensureBodyColorsPanel(main) {
    let panel = main.querySelector(".vortex07-body-colors-panel");
    if (panel) {
      if (panel.dataset.vortex07BodyPanel === "clean-v7") return panel;
      panel.remove();
      panel = null;
    }

    panel = document.createElement("div");
    panel.className = "vortex07-body-colors-panel";
    panel.dataset.vortex07BodyPanel = "clean-v7";
    panel.hidden = true;

    const tools = document.createElement("div");
    tools.className = "vortex07-body-colors-tools";

    const label = document.createElement("div");
    label.className = "vortex07-body-colors-label";
    label.textContent = "Colors";

    const palette = document.createElement("div");
    palette.className = "vortex07-color-palette";
    palette.setAttribute("role", "listbox");
    palette.setAttribute("aria-label", "Body colors");
    fillPalette(palette);

    const hint = document.createElement("div");
    hint.className = "vortex07-palette-hint";
    hint.textContent = "Pick a color to paint your whole avatar";

    const advancedRow = document.createElement("label");
    advancedRow.className = "vortex07-body-advanced-row";

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.className = "vortex07-body-advanced-toggle";
    toggle.addEventListener("change", () => {
      setAdvancedMode(toggle.checked, panel);
    });

    const advancedText = document.createElement("span");
    advancedText.textContent = "Advanced — color individual parts";

    advancedRow.append(toggle, advancedText);

    const map = document.createElement("div");
    map.className = "vortex07-body-map";
    map.hidden = true;
    map.setAttribute("role", "group");
    map.setAttribute("aria-label", "Body parts");

    const legs = document.createElement("div");
    legs.className = "vortex07-body-legs";
    legs.append(
      makePart(4, "vortex07-body-lleg", "Left Leg"),
      makePart(5, "vortex07-body-rleg", "Right Leg"),
    );

    map.append(
      makePart(0, "vortex07-body-head", "Head"),
      makePart(2, "vortex07-body-larm", "Left Arm"),
      makePart(1, "vortex07-body-torso", "Torso"),
      makePart(3, "vortex07-body-rarm", "Right Arm"),
      legs,
    );

    map.addEventListener("click", (event) => {
      const part = event.target.closest(".vortex07-body-part");
      if (!part || !map.contains(part)) return;
      event.preventDefault();
      const slot = Number.parseInt(part.dataset.slot, 10);
      if (Number.isFinite(slot)) selectBodySlot(slot);
    });

    tools.append(label, palette, hint, advancedRow);
    panel.append(tools, map);

    const grid = document.getElementById("market-grid");
    if (grid && grid.parentElement === main) grid.before(panel);
    else main.appendChild(panel);

    setAdvancedMode(false, panel);
    return panel;
  }

  function paintSlot(slot, color) {
    const cell = document.querySelector(`.body-color-cell[data-slot="${slot}"]`);
    if (!cell) return false;

    markSelectedSlot(slot);
    cell.click();

    const picker = document.getElementById("body-color-picker");
    if (picker) {
      picker.value = color;
      picker.dispatchEvent(new Event("input", { bubbles: true }));
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const swatch =
      document.getElementById("swatch-" + slot) ||
      cell.querySelector(".color-swatch");
    if (swatch) {
      swatch.style.background = color;
      swatch.style.backgroundColor = color;
    }
    return true;
  }

  function applyPaletteColor(hex) {
    const color = normalizeHex(hex);
    if (!color) return;

    if (advancedMode) {
      const slot = Number.isFinite(selectedSlot) ? selectedSlot : 0;
      paintSlot(slot, color);
      syncBodyMapColors();
      return;
    }

    // Simple mode: paint every body part the same color (staggered for site handlers)
    let i = 0;
    const next = () => {
      if (i >= BODY_SLOTS.length) {
        syncBodyMapColors();
        return;
      }
      paintSlot(BODY_SLOTS[i], color);
      i += 1;
      setTimeout(next, 40);
    };
    next();
  }

  function startBodyColorSyncLoop() {
    let ticks = 0;
    const tick = () => {
      syncBodyMapColors();
      ticks += 1;
      if (ticks < 40) setTimeout(tick, 250);
    };
    tick();
  }

  function bindNativeBodyColorHooks() {
    const section = document.querySelector(".body-colors-section");
    if (!section) return;

    // Keep native swatches for site JS, but hide the old left-panel UI.
    section.classList.add("vortex07-body-colors-relocated");

    if (section.dataset.vortex07Colors === "1") {
      syncBodyMapColors();
      return;
    }
    section.dataset.vortex07Colors = "1";

    const picker = document.getElementById("body-color-picker");
    if (picker && picker.dataset.vortex07PickerGuard !== "1") {
      picker.dataset.vortex07PickerGuard = "1";
      picker.addEventListener(
        "click",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
        },
        true,
      );
      picker.addEventListener("input", () => {
        requestAnimationFrame(syncBodyMapColors);
        setTimeout(syncBodyMapColors, 0);
        setTimeout(syncBodyMapColors, 50);
      });
    }

    section.querySelectorAll(".body-color-cell").forEach((cell) => {
      if (cell.dataset.vortex07Bound === "1") return;
      cell.dataset.vortex07Bound = "1";
      cell.addEventListener(
        "click",
        () => {
          const slot = Number.parseInt(cell.dataset.slot, 10);
          if (Number.isFinite(slot)) markSelectedSlot(slot);
          requestAnimationFrame(syncBodyMapColors);
        },
        true,
      );
    });

    if (!swatchObserver) {
      const grid = section.querySelector(".body-colors-grid");
      if (grid) {
        swatchObserver = new MutationObserver(() => syncBodyMapColors());
        swatchObserver.observe(grid, {
          attributes: true,
          subtree: true,
          attributeFilter: ["style", "class"],
        });
      }
    }

    markSelectedSlot(0);
    startBodyColorSyncLoop();
  }

  function makeTabBtn(id, label, isActive, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vortex07-catalog-cat" + (isActive ? " active" : "");
    btn.dataset.category = id;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
    btn.appendChild(document.createTextNode(label));
    btn.addEventListener("click", onClick);
    return btn;
  }

  function ensureCategoryBars(main) {
    let wrap = main.querySelector(".vortex07-catalog-nav");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "vortex07-catalog-nav";

      const groupBar = document.createElement("div");
      groupBar.className = "vortex07-catalog-cats vortex07-catalog-groups";
      groupBar.setAttribute("role", "tablist");
      groupBar.setAttribute("aria-label", "Catalog groups");

      const subBar = document.createElement("div");
      subBar.className = "vortex07-catalog-cats vortex07-catalog-subs";
      subBar.setAttribute("role", "tablist");
      subBar.setAttribute("aria-label", "Catalog categories");

      wrap.append(groupBar, subBar);

      const grid = document.getElementById("market-grid");
      if (grid && grid.parentElement === main) main.insertBefore(wrap, grid);
      else {
        const shimmer = document.getElementById("shimmer-view");
        if (shimmer && shimmer.parentElement === main) {
          main.insertBefore(wrap, shimmer);
        } else {
          main.prepend(wrap);
        }
      }
    }

    // Remove legacy flat bar if present
    main.querySelectorAll(".vortex07-catalog-cats").forEach((bar) => {
      if (!bar.closest(".vortex07-catalog-nav")) bar.remove();
    });

    const groupBar = wrap.querySelector(".vortex07-catalog-groups");
    const subBar = wrap.querySelector(".vortex07-catalog-subs");
    if (!groupBar || !subBar) return wrap;

    groupBar.replaceChildren();
    GROUPS.forEach((group) => {
      groupBar.appendChild(
        makeTabBtn(group.id, group.label, group.id === activeGroup, () => {
          setGroup(group.id);
        }),
      );
    });

    rebuildSubBar(subBar);
    return wrap;
  }

  function rebuildSubBar(subBar) {
    const bar =
      subBar ||
      document.querySelector(".vortex07-catalog-subs");
    if (!bar) return;

    const group = currentGroup();
    if (!group.subs.some((s) => s.id === activeSub)) {
      activeSub = group.subs[0].id;
    }

    // Single-item groups (Faces / Body Colors) don't need a second row
    if (group.subs.length <= 1) {
      bar.hidden = true;
      bar.replaceChildren();
      return;
    }

    bar.hidden = false;
    bar.replaceChildren();
    group.subs.forEach((sub) => {
      bar.appendChild(
        makeTabBtn(sub.id, sub.label, sub.id === activeSub, () => {
          setSub(sub.id);
        }),
      );
    });
  }

  function setGroup(groupId) {
    const group = GROUPS.find((g) => g.id === groupId) || GROUPS[0];
    activeGroup = group.id;
    activeSub = group.subs[0].id;

    document
      .querySelectorAll(".vortex07-catalog-groups .vortex07-catalog-cat")
      .forEach((btn) => {
        const on = btn.dataset.category === activeGroup;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-selected", on ? "true" : "false");
      });

    rebuildSubBar();
    applyCategoryFilter();
  }

  function setSub(subId) {
    const group = currentGroup();
    const sub = group.subs.find((s) => s.id === subId) || group.subs[0];
    activeSub = sub.id;

    document
      .querySelectorAll(".vortex07-catalog-subs .vortex07-catalog-cat")
      .forEach((btn) => {
        const on = btn.dataset.category === activeSub;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-selected", on ? "true" : "false");
      });

    applyCategoryFilter();
  }

  function applyCategoryFilter() {
    const grid = document.getElementById("market-grid");
    const panel = document.querySelector(".vortex07-body-colors-panel");
    const main =
      document.querySelector(".catalog-main") ||
      grid?.parentElement ||
      document.querySelector(".catalog-container");
    const sub = currentSub();
    const isColors = sub?.id === "colors";
    const isFaces = sub?.id === "faces";

    if (panel) panel.hidden = !isColors;
    // Class + !important CSS — inline display loses to .market-grid { display:flex !important }
    document.documentElement.classList.toggle(
      "vortex07-catalog-colors-only",
      isColors,
    );
    if (main) main.classList.toggle("vortex07-catalog-colors-only", isColors);

    if (isColors) {
      syncBodyMapColors();
      return;
    }

    if (!grid || !sub) return;

    let currentLabel = "";
    let showSection = true;

    [...grid.children].forEach((el) => {
      if (el.classList?.contains("catalog-section-divider")) {
        currentLabel = String(el.textContent || "").trim();
        const key = sectionKeyFromLabel(currentLabel);
        showSection = Boolean(
          sub.match?.some(
            (m) => m === key || m === currentLabel.toLowerCase(),
          ),
        );
        el.style.display = showSection ? "" : "none";
        return;
      }

      if (
        el.classList?.contains("market-card") ||
        el.classList?.contains("face-card") ||
        el.classList?.contains("skel-market-card")
      ) {
        // Faces section only ever shows face cards; clothing only market cards
        if (isFaces) {
          const isFace =
            el.classList.contains("face-card") ||
            currentLabel.toLowerCase().includes("face");
          el.style.display = showSection && isFace ? "" : "none";
        } else {
          el.style.display = showSection ? "" : "none";
        }
        return;
      }

      if (currentLabel) el.style.display = showSection ? "" : "none";
    });
  }

  function watchMarketGrid() {
    const grid = document.getElementById("market-grid");
    if (!grid) return;

    if (gridObserver) {
      gridObserver.disconnect();
      gridObserver = null;
    }

    gridObserver = new MutationObserver(() => applyCategoryFilter());
    gridObserver.observe(grid, { childList: true });
    applyCategoryFilter();
  }

  let catalogAutosaveTimer = null;
  let catalogAutosaveObserver = null;
  let catalogAutosaveBusy = false;
  let catalogAutosaveQueued = false;
  let catalogEquipClickBound = false;
  let catalogAutosaveEnabled = true;

  function ensureCatalogAutosaveStatus(saveBtn) {
    let status = document.getElementById("vortex07-catalog-autosave");
    if (status) return status;

    status = document.createElement("div");
    status.id = "vortex07-catalog-autosave";
    status.className = "vortex07-catalog-autosave";
    status.textContent = "Equip autosaves";
    saveBtn.insertAdjacentElement("afterend", status);
    return status;
  }

  function scheduleCatalogAutosave(delay = 40) {
    if (!catalogAutosaveEnabled) return;
    const saveBtn = document.getElementById("save-btn");
    const status = document.getElementById("vortex07-catalog-autosave");
    if (!saveBtn || !status) return;

    if (catalogAutosaveBusy) {
      catalogAutosaveQueued = true;
      status.textContent = "Saving…";
      status.dataset.state = "pending";
      return;
    }
    if (catalogAutosaveTimer) clearTimeout(catalogAutosaveTimer);
    status.textContent = "Saving…";
    status.dataset.state = "pending";
    catalogAutosaveTimer = setTimeout(() => {
      catalogAutosaveTimer = null;
      if (!catalogAutosaveEnabled) return;
      if (catalogAutosaveBusy) {
        catalogAutosaveQueued = true;
        return;
      }
      if (saveBtn.disabled) {
        status.textContent = "Saved";
        status.dataset.state = "saved";
        return;
      }
      catalogAutosaveBusy = true;
      catalogAutosaveQueued = false;
      status.textContent = "Saving…";
      status.dataset.state = "saving";
      saveBtn.click();
      setTimeout(() => {
        catalogAutosaveBusy = false;
        if (!catalogAutosaveEnabled) return;
        if (!saveBtn.disabled || catalogAutosaveQueued) {
          catalogAutosaveQueued = false;
          scheduleCatalogAutosave(40);
          return;
        }
        status.textContent = "Saved";
        status.dataset.state = "saved";
      }, 700);
    }, delay);
  }

  function setCatalogAutosaveUi(enabled) {
    const saveBtn = document.getElementById("save-btn");
    if (!saveBtn) return false;

    catalogAutosaveEnabled = Boolean(enabled);
    const status = ensureCatalogAutosaveStatus(saveBtn);

    if (catalogAutosaveEnabled) {
      saveBtn.classList.add("vortex07-catalog-save-hidden");
      saveBtn.setAttribute("aria-hidden", "true");
      saveBtn.tabIndex = -1;
      status.hidden = false;
      status.textContent = "Equip autosaves";
      status.dataset.state = "idle";
      if (!saveBtn.disabled) scheduleCatalogAutosave(40);
    } else {
      if (catalogAutosaveTimer) {
        clearTimeout(catalogAutosaveTimer);
        catalogAutosaveTimer = null;
      }
      catalogAutosaveQueued = false;
      saveBtn.classList.remove("vortex07-catalog-save-hidden");
      saveBtn.removeAttribute("aria-hidden");
      saveBtn.tabIndex = 0;
      status.hidden = true;
      status.textContent = "Manual save";
      status.dataset.state = "manual";
    }
    return true;
  }

  function installCatalogAutosave() {
    const saveBtn = document.getElementById("save-btn");
    if (!saveBtn) return false;

    if (!catalogEquipClickBound) {
      catalogEquipClickBound = true;
      document.addEventListener(
        "click",
        (event) => {
          if (!catalogAutosaveEnabled || !isCatalogRoute()) return;
          const target = event.target;
          if (!(target instanceof Element)) return;
          const equipClick = target.closest(
            ".market-card, .face-card, .body-type-btn",
          );
          if (!equipClick) return;
          setTimeout(() => scheduleCatalogAutosave(40), 0);
        },
        true,
      );
    }

    if (catalogAutosaveObserver) catalogAutosaveObserver.disconnect();
    catalogAutosaveObserver = new MutationObserver(() => {
      if (!catalogAutosaveEnabled) return;
      if (!saveBtn.disabled) scheduleCatalogAutosave(100);
    });
    catalogAutosaveObserver.observe(saveBtn, {
      attributes: true,
      attributeFilter: ["disabled"],
    });

    setCatalogAutosaveUi(catalogAutosaveEnabled);
    return true;
  }

  async function syncAutosaveMode(enabled) {
    if (typeof enabled === "boolean") {
      catalogAutosaveEnabled = enabled;
    } else {
      const Schema = global.Vortex07SettingsSchema;
      const data = await global.Vortex07Ext.storageGet("sync", {
        vortex07Settings: Schema?.DEFAULT_SETTINGS || {},
      });
      const settings = Schema?.normalizeSettings
        ? Schema.normalizeSettings(data.vortex07Settings)
        : data.vortex07Settings || {};
      catalogAutosaveEnabled = settings.catalogAutosave !== false;
    }
    if (!isCatalogRoute()) return catalogAutosaveEnabled;
    setCatalogAutosaveUi(catalogAutosaveEnabled);
    return catalogAutosaveEnabled;
  }

  function enhanceCatalogPage() {
    if (!isCatalogRoute()) return false;
    if (
      !document.querySelector(".catalog-container, .avatar-panel, #market-grid")
    ) {
      return false;
    }

    const main =
      document.querySelector(".catalog-main") ||
      document.querySelector("#market-grid")?.parentElement;
    if (!main) return false;

    ensureCategoryBars(main);
    ensureBodyColorsPanel(main);
    bindNativeBodyColorHooks();
    watchMarketGrid();
    applyCategoryFilter();
    installCatalogAutosave();
    return true;
  }

  function startCatalogWatch() {
    syncAutosaveMode().finally(() => {
      enhanceCatalogPage();

      let attempts = 0;
      const tick = () => {
        if (!isCatalogRoute()) return;
        enhanceCatalogPage();
        attempts += 1;
        if (attempts < 20) setTimeout(tick, 250);
      };
      setTimeout(tick, 100);
    });
  }

  global.Vortex07Ext?.onStorageChanged?.((changes, area) => {
    if (area !== "sync" || !changes.vortex07Settings) return;
    const Schema = global.Vortex07SettingsSchema;
    const next = Schema?.normalizeSettings
      ? Schema.normalizeSettings(changes.vortex07Settings.newValue)
      : changes.vortex07Settings.newValue;
    syncAutosaveMode(next?.catalogAutosave !== false);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startCatalogWatch, {
      once: true,
    });
  } else {
    startCatalogWatch();
  }

  global.Vortex07Catalog = {
    enhanceCatalogPage,
    setGroup,
    setSub,
    startCatalogWatch,
    syncAutosaveMode,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
