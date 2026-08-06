/**
 * Vortex07 VP wallet — Discord bind + balance (daily / quests).
 * Identity (/me, bind) is cloud-only so Discord + chip share Redis.
 */
(function () {
  const API_BASE = window.Vortex07Api?.API_BASE || "https://vortex07-api.vercel.app";
  const CLOUD = API_BASE;
  const LOCAL = "http://127.0.0.1:3210/api/economy";

  function isIdentityPath(path) {
    return /\/(me|bind\/|daily|quests)\b/.test(String(path || ""));
  }

  function canMessageBackground() {
    try {
      return Boolean(chrome?.runtime?.id && chrome.runtime.sendMessage);
    } catch {
      return false;
    }
  }

  async function economyFetch(path, { method = "GET", body } = {}) {
    if (canMessageBackground()) {
      try {
        const res = await chrome.runtime.sendMessage({
          type: "vortex07-economy-fetch",
          path,
          method,
          body: body || null,
        });
        if (res?.ok && res.data != null) return res.data;
        if (res?.data) return res.data;
      } catch {
        /* fall through */
      }
    }

    const bases = isIdentityPath(path) ? [CLOUD] : [CLOUD, LOCAL];
    for (const base of bases) {
      try {
        const url =
          base === LOCAL
            ? `${base}${path.replace(/^\/v1\/economy/, "")}`
            : `${base}${path}`;
        const res = await fetch(url, {
          method,
          headers: {
            Accept: "application/json",
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok || data?.ok === false) return data;
      } catch {
        /* try next */
      }
    }
    return { ok: false, error: "unreachable" };
  }

  async function resolvePvId() {
    try {
      if (window.Vortex07Api?.resolveWriteMe) {
        const me = await window.Vortex07Api.resolveWriteMe();
        if (me?.id) return Number(me.id);
      }
    } catch {
      /* ignore */
    }
    try {
      if (canMessageBackground()) {
        const res = await chrome.runtime.sendMessage({
          type: "vortex07-get-pv-me",
        });
        if (res?.me?.id) return Number(res.me.id);
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  function ensureChip() {
    const slot =
      document.querySelector("#Container #Alerts") ||
      document.getElementById("Alerts");
    if (!slot) return null;

    let root = slot.querySelector(".vortex07-vp-chip");
    if (root) {
      const btn = root.querySelector(".vortex07-vp-chip__btn");
      if (btn) {
        btn.classList.add("vortex07-rbx-chip", "vortex07-rbx-chip--gold");
        btn.classList.remove("rbx-2007-btn");
        if (!btn.querySelector(".vortex07-rbx-chip__icon--vp")) {
          const icon = document.createElement("span");
          icon.className = "vortex07-rbx-chip__icon vortex07-rbx-chip__icon--vp";
          icon.setAttribute("aria-hidden", "true");
          btn.insertBefore(icon, btn.firstChild);
        }
      }
      return root;
    }

    root = document.createElement("div");
    root.className = "vortex07-vp-chip";
    root.innerHTML = `
      <button type="button" class="vortex07-vp-chip__btn vortex07-rbx-chip vortex07-rbx-chip--gold" aria-label="Vertex Points">
        <span class="vortex07-rbx-chip__icon vortex07-rbx-chip__icon--vp" aria-hidden="true"></span>
        <span class="vortex07-vp-chip__label">VP</span>
        <span class="vortex07-vp-chip__bal">—</span>
      </button>
      <div class="vortex07-vp-chip__panel" hidden>
        <div class="vortex07-vp-chip__titlebar">
          <span class="vortex07-vp-chip__titlebar-text">Vertex Points</span>
          <button type="button" class="vortex07-vp-chip__close" title="Close" aria-label="Close">×</button>
        </div>
        <div class="vortex07-vp-chip__body">
          <div class="vortex07-vp-chip__balance-row">
            <span class="vortex07-vp-chip__balance-label">Balance</span>
            <span class="vortex07-vp-chip__balance-val">—</span>
          </div>
          <p class="vortex07-vp-chip__status">Loading…</p>
          <div class="vortex07-vp-chip__bind" hidden>
            <label class="vortex07-vp-chip__field-label">Discord link code</label>
            <div class="vortex07-vp-chip__bind-row">
              <input class="vortex07-vp-chip__input" type="text" maxlength="12" placeholder="From v.bind" spellcheck="false" autocomplete="off" />
              <button type="button" class="vortex07-vp-chip__link rbx-2007-btn">Link</button>
            </div>
          </div>
          <div class="vortex07-vp-chip__actions" hidden>
            <button type="button" class="vortex07-vp-chip__daily rbx-2007-btn">Daily</button>
          </div>
          <div class="vortex07-vp-chip__quests" hidden>
            <div class="vortex07-vp-chip__quests-head">Quests</div>
            <div class="vortex07-vp-chip__quests-list"></div>
            <p class="vortex07-vp-chip__quests-soon">Discord bot VP extras — Coming soon</p>
          </div>
          <button type="button" class="vortex07-vp-chip__relink" hidden>Relink Discord</button>
          <p class="vortex07-vp-chip__hint"></p>
        </div>
      </div>
    `;

    const download = slot.querySelector("a.vortex07-topbar-download");
    if (download?.nextSibling) {
      slot.insertBefore(root, download.nextSibling);
    } else if (download) {
      slot.appendChild(root);
    } else {
      slot.appendChild(root);
    }

    wire(root);
    return root;
  }

  function wire(root) {
    const btn = root.querySelector(".vortex07-vp-chip__btn");
    const panel = root.querySelector(".vortex07-vp-chip__panel");
    const closeBtn = root.querySelector(".vortex07-vp-chip__close");
    const linkBtn = root.querySelector(".vortex07-vp-chip__link");
    const dailyBtn = root.querySelector(".vortex07-vp-chip__daily");
    const relinkBtn = root.querySelector(".vortex07-vp-chip__relink");
    const input = root.querySelector(".vortex07-vp-chip__input");

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = panel.hasAttribute("hidden");
      document
        .querySelectorAll(".vortex07-vp-chip__panel")
        .forEach((p) => p.setAttribute("hidden", ""));
      if (open) {
        panel.removeAttribute("hidden");
        refresh(root);
      }
    });

    closeBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      panel.setAttribute("hidden", "");
    });

    document.addEventListener("click", (e) => {
      if (!root.contains(e.target)) panel.setAttribute("hidden", "");
    });

    relinkBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const bindBox = root.querySelector(".vortex07-vp-chip__bind");
      bindBox.hidden = false;
      relinkBtn.hidden = true;
      input?.focus();
    });

    linkBtn.addEventListener("click", async () => {
      const code = String(input.value || "").trim();
      const hint = root.querySelector(".vortex07-vp-chip__hint");
      const pv = await resolvePvId();
      if (!pv) {
        hint.textContent = "Log in to playvortex first.";
        return;
      }
      if (code.length < 6) {
        hint.textContent = "Paste the code from Discord v.bind";
        return;
      }
      hint.textContent = "Linking…";
      linkBtn.disabled = true;
      const data = await economyFetch("/v1/economy/bind/complete", {
        method: "POST",
        body: { playvortexId: pv, code },
      });
      linkBtn.disabled = false;
      if (!data?.ok) {
        hint.textContent =
          data?.error === "invalid-or-expired"
            ? "Code invalid or expired — run v.bind again"
            : data?.error || "Link failed";
        return;
      }
      hint.textContent = data.rebound
        ? `Relinked · ${data.balance ?? 0} VP`
        : `Linked · ${data.balance ?? 0} VP`;
      input.value = "";
      await refresh(root);
    });

    dailyBtn.addEventListener("click", async () => {
      const hint = root.querySelector(".vortex07-vp-chip__hint");
      const pv = await resolvePvId();
      if (!pv) {
        hint.textContent = "Log in to playvortex first.";
        return;
      }
      dailyBtn.disabled = true;
      hint.textContent = "Claiming…";
      const data = await economyFetch("/v1/economy/daily", {
        method: "POST",
        body: { playvortexId: pv },
      });
      dailyBtn.disabled = false;
      if (!data?.ok) {
        hint.textContent =
          data?.error === "already-claimed"
            ? "Already claimed today"
            : data?.error === "not-bound"
              ? "Link Discord first"
              : data?.error || "Daily failed";
        return;
      }
      hint.textContent = `+${data.reward} VP · balance ${data.balance}`;
      await refresh(root);
    });

    root.addEventListener("click", async (e) => {
      const claimBtn = e.target?.closest?.(".vortex07-vp-chip__quest-claim");
      if (!claimBtn) return;
      e.stopPropagation();
      const questId = claimBtn.getAttribute("data-quest-id");
      const hint = root.querySelector(".vortex07-vp-chip__hint");
      const pv = await resolvePvId();
      if (!pv || !questId) return;
      claimBtn.disabled = true;
      hint.textContent = "Claiming quest…";
      const data = await economyFetch("/v1/economy/quests/claim", {
        method: "POST",
        body: { playvortexId: pv, questId },
      });
      claimBtn.disabled = false;
      if (!data?.ok) {
        hint.textContent =
          data?.error === "already-claimed"
            ? "Already claimed"
            : data?.error === "incomplete"
              ? "Quest not finished yet"
              : data?.error || "Claim failed";
        return;
      }
      hint.textContent = `+${data.reward} VP · balance ${data.balance}`;
      await refresh(root);
    });
  }

  function renderQuests(root, quests) {
    const box = root.querySelector(".vortex07-vp-chip__quests");
    const list = root.querySelector(".vortex07-vp-chip__quests-list");
    if (!box || !list) return;
    if (!Array.isArray(quests) || !quests.length) {
      box.hidden = true;
      list.innerHTML = "";
      return;
    }
    box.hidden = false;
    list.innerHTML = quests
      .map((q) => {
        const id = String(q.id || "");
        const title = String(q.title || id);
        const progress = Number(q.progress) || 0;
        const goal = Number(q.goal) || 1;
        const status = String(q.status || "active");
        const reward = Number(q.rewardVp) || 0;
        const ready = status === "complete";
        const claimed = status === "claimed";
        const btn = claimed
          ? `<span class="vortex07-vp-chip__quest-done">Claimed</span>`
          : ready
            ? `<button type="button" class="vortex07-vp-chip__quest-claim rbx-2007-btn" data-quest-id="${id}">Claim ${reward}</button>`
            : `<span class="vortex07-vp-chip__quest-prog">${progress}/${goal}</span>`;
        return `<div class="vortex07-vp-chip__quest-row" data-status="${status}">
          <div class="vortex07-vp-chip__quest-meta">
            <span class="vortex07-vp-chip__quest-title">${title}</span>
            <span class="vortex07-vp-chip__quest-reward">+${reward} VP</span>
          </div>
          ${btn}
        </div>`;
      })
      .join("");
  }

  async function loadQuests(root, pv) {
    if (!pv) {
      renderQuests(root, []);
      return;
    }
    const data = await economyFetch(
      `/v1/economy/quests?playvortexId=${encodeURIComponent(pv)}`,
    );
    if (!data?.ok) {
      renderQuests(root, []);
      return;
    }
    renderQuests(root, data.quests || []);
  }

  async function reportQuestProgress(event) {
    const ev = String(event || "").toLowerCase().trim();
    if (!ev) return null;
    const pv = await resolvePvId();
    if (!pv) return null;
    return economyFetch("/v1/economy/quests/progress", {
      method: "POST",
      body: { playvortexId: pv, event: ev },
    });
  }

  async function refresh(root) {
    const balEl = root.querySelector(".vortex07-vp-chip__bal");
    const balBig = root.querySelector(".vortex07-vp-chip__balance-val");
    const status = root.querySelector(".vortex07-vp-chip__status");
    const bindBox = root.querySelector(".vortex07-vp-chip__bind");
    const actions = root.querySelector(".vortex07-vp-chip__actions");
    const relinkBtn = root.querySelector(".vortex07-vp-chip__relink");
    const hint = root.querySelector(".vortex07-vp-chip__hint");
    const dailyBtn = root.querySelector(".vortex07-vp-chip__daily");
    const linkBtn = root.querySelector(".vortex07-vp-chip__link");
    const input = root.querySelector(".vortex07-vp-chip__input");

    const pv = await resolvePvId();
    if (!pv) {
      balEl.textContent = "—";
      if (balBig) balBig.textContent = "—";
      status.textContent = "Log in to playvortex to use VP.";
      bindBox.hidden = true;
      actions.hidden = true;
      if (relinkBtn) relinkBtn.hidden = true;
      renderQuests(root, []);
      return;
    }

    const data = await economyFetch(
      `/v1/economy/me?playvortexId=${encodeURIComponent(pv)}`,
    );

    if (!data?.ok) {
      balEl.textContent = "—";
      if (balBig) balBig.textContent = "—";
      status.textContent = "Economy offline";
      bindBox.hidden = false;
      actions.hidden = true;
      if (relinkBtn) relinkBtn.hidden = true;
      hint.textContent = "Try again shortly.";
      renderQuests(root, []);
      return;
    }

    if (!data.bound) {
      balEl.textContent = "link";
      if (balBig) balBig.textContent = "—";
      status.textContent = "Link Discord to earn VP";
      bindBox.hidden = false;
      actions.hidden = false;
      if (relinkBtn) relinkBtn.hidden = true;
      if (linkBtn) linkBtn.textContent = "Link";
      if (input) input.placeholder = "From v.bind";
      dailyBtn.disabled = true;
      dailyBtn.textContent = "Daily";
      hint.textContent = "Run v.bind in Discord, paste code above.";
      renderQuests(root, []);
      return;
    }

    const bal = Number(data.balance ?? data.bal) || 0;
    const disc = data.discordId ? String(data.discordId) : "";
    const discHint = disc.length > 4 ? `…${disc.slice(-4)}` : disc;

    balEl.textContent = String(bal);
    if (balBig) balBig.textContent = `${bal} VP`;
    status.textContent = discHint
      ? `Linked · Discord ${discHint}`
      : "Wallet linked";

    bindBox.hidden = true;
    actions.hidden = false;
    if (relinkBtn) relinkBtn.hidden = false;
    if (linkBtn) linkBtn.textContent = "Relink";
    if (input) input.placeholder = "New Discord code";

    dailyBtn.disabled = data.canClaimDaily === false;
    dailyBtn.textContent =
      data.canClaimDaily === false ? "Daily ✓" : "Claim daily";
    hint.textContent = data.canClaimDaily
      ? "Claim your daily VP, then finish quests below."
      : "Daily claimed · check quests below.";

    await loadQuests(root, pv);
  }

  let bootTimer = null;
  function boot() {
    ensureChip();
    const chip = ensureChip() || document.querySelector(".vortex07-vp-chip");
    if (chip) refresh(chip);
  }

  function scheduleBoot() {
    if (bootTimer) clearTimeout(bootTimer);
    bootTimer = setTimeout(boot, 400);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleBoot);
  } else {
    scheduleBoot();
  }

  let chipObs = null;
  function ensureChipObserver() {
    if (chipObs) return;
    chipObs = new MutationObserver(() => {
      if (
        !document.querySelector(".vortex07-vp-chip") &&
        document.getElementById("Alerts")
      ) {
        scheduleBoot();
      }
    });
    const alerts = document.getElementById("Alerts");
    if (alerts) {
      chipObs.observe(alerts, { childList: true });
    } else {
      chipObs.observe(document.documentElement, { childList: true, subtree: true });
    }
  }
  ensureChipObserver();

  window.Vortex07Economy = {
    refresh: () => {
      const chip = ensureChip() || document.querySelector(".vortex07-vp-chip");
      if (!chip) return Promise.resolve();
      return refresh(chip);
    },
    reportQuestProgress,
  };
})();
