/* © 2026 HuaBofeng · https://github.com/HuaBofeng/neteasemusic-cloudflare */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const nowPlaying = $("nowPlaying");
  const api = {
    playerLike: $("playerLike"),
    playModeBtn: $("playModeBtn"),
    queueBtn: $("queueBtn"),
    queueDrawer: $("queueDrawer"),
    queueCount: $("queueCount"),
    commentsBtn: $("commentsBtn"),
    mvBtn: $("mvBtn"),
    playerMoreBtn: $("playerMoreBtn"),
    playerMoreMenu: $("playerMoreMenu"),
    npClose: $("npClose")
  };
  const ui = {
    like: $("npLike"),
    likeIcon: $("npLikeIcon"),
    likeLabel: $("npLikeLabel"),
    modeBtn: $("npModeBtn"),
    modeIcon: $("npModeIcon"),
    modeLabel: $("npModeLabel"),
    modePop: $("npModePop"),
    queueBtn: $("npQueueBtn"),
    queueCount: $("npQueueCount"),
    commentsBtn: $("npCommentsBtn"),
    mvBtn: $("npMvBtn"),
    moreBtn: $("npMoreBtn")
  };
  if (!nowPlaying || !ui.modeBtn) return;

  const MODE_LABELS = {
    loop: "列表循环",
    single: "单曲循环",
    shuffle: "随机播放"
  };
  const MODE_ICONS = {
    loop: "repeat",
    single: "repeat-one",
    shuffle: "shuffle"
  };

  const currentMode = () => {
    const label = api.playModeBtn?.getAttribute("aria-label") || "";
    if (label.includes("单曲")) return "single";
    if (label.includes("随机")) return "shuffle";
    return "loop";
  };

  const syncLike = () => {
    if (!ui.like) return;
    const liked = Boolean(api.playerLike?.classList.contains("liked"));
    ui.like.classList.toggle("liked", liked);
    ui.like.setAttribute("aria-pressed", liked ? "true" : "false");
    ui.like.setAttribute("aria-label", liked ? "取消喜欢" : "喜欢");
    if (ui.likeIcon) ui.likeIcon.setAttribute("href", liked ? "#i-heart-fill" : "#i-heart");
    if (ui.likeLabel) ui.likeLabel.textContent = liked ? "已喜欢" : "喜欢";
  };

  const syncMode = () => {
    const mode = currentMode();
    const label = MODE_LABELS[mode];
    if (ui.modeLabel) ui.modeLabel.textContent = label;
    if (ui.modeIcon) ui.modeIcon.setAttribute("href", `#i-${MODE_ICONS[mode]}`);
    if (ui.modeBtn) {
      ui.modeBtn.setAttribute("aria-label", `播放顺序：${label}`);
      ui.modeBtn.title = `播放顺序：${label}`;
      ui.modeBtn.classList.toggle("is-active", mode !== "loop");
    }
    ui.modePop?.querySelectorAll("[data-np-mode]").forEach((button) => {
      const active = button.dataset.npMode === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-checked", active ? "true" : "false");
    });
  };

  const syncQueueCount = () => {
    const raw = api.queueCount?.textContent || "0";
    const count = (raw.match(/\d+/) || ["0"])[0];
    if (ui.queueCount) ui.queueCount.textContent = count;
    if (ui.queueBtn) ui.queueBtn.setAttribute("aria-label", `播放列表，共 ${count} 首`);
  };

  const syncMv = () => {
    if (!ui.mvBtn) return;
    ui.mvBtn.hidden = api.mvBtn ? api.mvBtn.hidden : true;
  };

  const setMoreExpanded = (open) => {
    ui.moreBtn?.setAttribute("aria-expanded", open ? "true" : "false");
  };

  const closeModePop = () => {
    if (!ui.modePop) return;
    ui.modePop.hidden = true;
    ui.modeBtn?.setAttribute("aria-expanded", "false");
  };

  const syncOpenState = () => {
    const open = !nowPlaying.hidden;
    document.body.classList.toggle("np-open", open);
    closeModePop();
    if (api.queueDrawer) api.queueDrawer.hidden = true;
    if (api.playerMoreMenu) {
      api.playerMoreMenu.hidden = true;
      setMoreExpanded(false);
    }
    if (!open) return;
    syncLike();
    syncMode();
    syncQueueCount();
    syncMv();
  };

  if (typeof MutationObserver === "function") {
    if (api.playerLike) {
      new MutationObserver(syncLike).observe(api.playerLike, {
        attributes: true,
        attributeFilter: ["class"]
      });
    }
    if (api.playModeBtn) {
      new MutationObserver(syncMode).observe(api.playModeBtn, {
        attributes: true,
        attributeFilter: ["aria-label", "title"]
      });
    }
    if (api.queueCount) {
      new MutationObserver(syncQueueCount).observe(api.queueCount, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }
    if (api.mvBtn) {
      new MutationObserver(syncMv).observe(api.mvBtn, {
        attributes: true,
        attributeFilter: ["hidden"]
      });
    }
    if (api.playerMoreMenu) {
      new MutationObserver(() => {
        setMoreExpanded(!api.playerMoreMenu.hidden);
      }).observe(api.playerMoreMenu, {
        attributes: true,
        attributeFilter: ["hidden"]
      });
    }
    new MutationObserver(syncOpenState).observe(nowPlaying, {
      attributes: true,
      attributeFilter: ["hidden"]
    });
  }

  ui.like?.addEventListener("click", () => {
    api.playerLike?.click();
    syncLike();
  });

  ui.modeBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!ui.modePop) return;
    const willOpen = ui.modePop.hidden;
    ui.modePop.hidden = !willOpen;
    ui.modeBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    if (willOpen) syncMode();
  });

  ui.modePop?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-np-mode]");
    if (!button) return;
    event.stopPropagation();
    const targetMode = button.dataset.npMode;
    let guard = 0;
    while (currentMode() !== targetMode && guard < 4) {
      api.playModeBtn?.click();
      guard += 1;
    }
    syncMode();
    closeModePop();
  });

  ui.queueBtn?.addEventListener("click", () => {
    closeModePop();
    api.queueBtn?.click();
  });

  ui.commentsBtn?.addEventListener("click", () => {
    closeModePop();
    api.commentsBtn?.click();
  });

  ui.mvBtn?.addEventListener("click", () => {
    closeModePop();
    api.mvBtn?.click();
  });

  ui.moreBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    closeModePop();
    api.playerMoreBtn?.click();
  });

  document.addEventListener("click", (event) => {
    if (!ui.modePop || ui.modePop.hidden) return;
    if (event.target.closest("#npModePop") || event.target.closest("#npModeBtn")) return;
    closeModePop();
  });

  api.playerMoreMenu?.addEventListener(
    "click",
    (event) => {
      const action = event.target.closest("[data-player-action]")?.dataset.playerAction;
      if (action === "parse" && !nowPlaying.hidden) api.npClose?.click();
    },
    true
  );

  syncLike();
  syncMode();
  syncQueueCount();
  syncMv();
  syncOpenState();
})();
