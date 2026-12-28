/* © 2026 HuaBofeng · https://github.com/HuaBofeng/neteasemusic-cloudflare */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const QUALITY = {
    standard: { label: "标准", detail: "128 kbps" },
    higher: { label: "较高", detail: "192 kbps" },
    exhigh: { label: "极高", detail: "320 kbps" },
    lossless: { label: "无损", detail: "FLAC" },
    hires: { label: "Hi-Res", detail: "高解析度" },
    jymaster: { label: "超清母带", detail: "Master" },
    sky: { label: "沉浸环绕", detail: "空间音频" },
    jyeffect: { label: "高清环绕", detail: "环绕声" }
  };
  const LEVEL_TAG = {
    jymaster: { text: "母带", className: "master" },
    hires: { text: "Hi-Res", className: "hires" },
    lossless: { text: "SQ", className: "lossless" },
    sky: { text: "沉浸", className: "hires" },
    jyeffect: { text: "环绕", className: "hires" },
    exhigh: { text: "HQ", className: "exhigh" },
    higher: { text: "192", className: "" },
    standard: { text: "128", className: "" }
  };
  const LEVEL_ORDER = [
    "standard",
    "higher",
    "exhigh",
    "lossless",
    "hires",
    "jyeffect",
    "sky",
    "jymaster"
  ];
  const PARSE_LEVELS = [
    { key: "jymaster", label: "超清母带", hint: "Master" },
    { key: "hires", label: "Hi-Res", hint: "高解析" },
    { key: "lossless", label: "无损", hint: "FLAC" },
    { key: "sky", label: "沉浸环绕", hint: "空间音频" },
    { key: "jyeffect", label: "高清环绕", hint: "环绕声" },
    { key: "exhigh", label: "极高", hint: "320k" },
    { key: "higher", label: "较高", hint: "192k" },
    { key: "standard", label: "标准", hint: "128k" }
  ];
  const SEARCH_TYPES = [
    { type: 1, label: "单曲" },
    { type: 1000, label: "歌单" },
    { type: 100, label: "歌手" },
    { type: 10, label: "专辑" },
    { type: 1004, label: "MV" },
    { type: 1002, label: "用户" },
    { type: 1009, label: "电台" }
  ];

  const state = {
    route: { name: "home", id: "", q: "", type: 1 },
    routeSeq: 0,
    pageSongs: [],
    queue: [],
    queueIndex: -1,
    current: null,
    audioInfo: null,
    duration: 0,
    pendingSeek: 0,
    loadSeq: 0,
    lyrics: [],
    lyricEls: [],
    activeLyric: -1,
    lyricSongId: "",
    likedIds: new Set(),
    likedSongs: [],
    likedPlaylist: null,
    likedOffset: 0,
    likedHasMore: false,
    likedTotal: 0,
    user: null,
    authSeq: 0,
    authEpoch: 0,
    apiConfigured: false,
    level: readPref("yx-level", "exhigh"),
    volume: Number(readPref("yx-volume", "0.8")),
    playbackRate: Number(readPref("sy-playback-rate", "1")) || 1,
    abLoopA: null,
    abLoopB: null,
    accent: readPref("sy-accent", "#ff5b62"),
    checkUpdateOnStart: readPref("sy-check-update", "1") !== "0",
    toastTimer: 0,
    qrKey: "",
    qrTimer: 0,
    qrBusy: false,
    qrStarting: false,
    captchaTimer: 0,
    captchaLeft: 0,
    activeAuthTab: "qr",
    parseTab: "single",
    parseSongInput: "",
    parsePlaylistInput: "",
    parseSongResult: null,
    parsePlaylistResult: null,
    parseTrackCache: new Map(),
    parseAutoKey: "",
    playMode: readPref("sy-play-mode", "loop"),
    rememberLogin: readPref("sy-remember-login", "1") !== "0",
    searchHistory: getSearchHistory(),
    contextSong: null,
    addToPlaylistSong: null,
    sleepTimerId: 0,
    sleepMinutes: 0,
    theme: readPref("sy-theme", "dark"),
    dataSource: readPref("sy-data-source", "api"),
    apiBase: readPref("sy-api-base", "https://musicapi.huabofeng.eu.org"),
    adaptiveColor: readPref("sy-adaptive-color", "1") !== "0",
    fadeEnabled: readPref("sy-fade", "1") !== "0",
    favoritesTab: "playlists",
    profileTab: "overview",
    favoritesPlaylists: [],
    favoritesArtists: [],
    playlistEditId: "",
    profileData: null,
    profileIsMine: true,
    cloudSongs: [],
    cloudLoading: false,
    cloudQuery: "",
    cloudTotal: 0,
    cloudHasMore: false,
    cloudSelectMode: false,
    cloudSelected: new Set(),
    searchItems: [],
    searchTotal: 0,
    searchOffset: 0,
    searchHasMore: false,
    searchLoading: false,
    searchSuggest: [],
    searchSuggestTimer: 0,
    searchSuggestSeq: 0,
    playlistSongs: [],
    playlistData: null,
    playlistOffset: 0,
    playlistHasMore: false,
    playlistLoading: false,
    playlistSelected: new Set(),
    playlistSelectMode: false,
    parseLevel: readPref("sy-parse-level", "lossless"),
    parseSelected: new Set(),
    parseBatchRunning: false,
    downloadAllRunning: false,
    parsePlaylistOffset: 0,
    parsePlaylistHasMore: false,
    playbackTimer: 0,
    playbackRestored: false,
    fmSongs: [],
    apiCatalog: null,
    apiPathMap: {},
    apiCategory: "全部",
    apiQuery: "",
    apiSelected: null,
    apiResult: null,
    apiRunning: false,
    commentsSong: null,
    comments: null,
    commentsType: "music",
    commentsOffset: 0,
    commentsHasMore: false,
    commentsLoading: false,
    deferredInstallPrompt: null,
    fadeTimer: 0,
    desktopLyricsWindow: null,
  };

  const els = {
    page: $("page"),
    searchForm: $("searchForm"),
    searchInput: $("searchInput"),
    searchSuggest: $("searchSuggest"),
    backBtn: $("backBtn"),
    forwardBtn: $("forwardBtn"),
    apiStatus: $("apiStatus"),
    apiStatusText: $("apiStatusText"),
    loginBtn: $("loginBtn"),
    topUser: $("topUser"),
    topAvatar: $("topAvatar"),
    topAvatarImg: $("topAvatarImg"),
    topAvatarFallback: $("topAvatarFallback"),
    topUserName: $("topUserName"),
    accountMenu: $("accountMenu"),
    accountMenuAvatar: $("accountMenuAvatar"),
    accountMenuAvatarImg: $("accountMenuAvatarImg"),
    accountMenuAvatarFallback: $("accountMenuAvatarFallback"),
    accountMenuName: $("accountMenuName"),
    accountMenuMeta: $("accountMenuMeta"),
    switchAccountBtn: $("switchAccountBtn"),
    accountProfileBtn: $("accountProfileBtn"),
    accountSettingsBtn: $("accountSettingsBtn"),
    accountLogoutBtn: $("accountLogoutBtn"),
    sidebarPlaylists: $("sidebarPlaylists"),
    refreshPlaylists: $("refreshPlaylists"),
    player: $("player"),
    playerAvatar: $("playerAvatar"),
    playerCoverImg: $("playerCoverImg"),
    playerTitle: $("playerTitle"),
    playerArtists: $("playerArtists"),
    playerLike: $("playerLike"),
    playModeBtn: $("playModeBtn"),
    playModeIcon: $("playModeIcon"),
    oneClickParseBtn: $("oneClickParseBtn"),
    sleepTimerBtn: $("sleepTimerBtn"),
    playerMoreBtn: $("playerMoreBtn"),
    playerMoreMenu: $("playerMoreMenu"),
    playerMoreMv: $("playerMoreMv"),
    prevBtn: $("prevBtn"),
    playBtn: $("playBtn"),
    playIcon: $("playIcon"),
    nextBtn: $("nextBtn"),
    progress: $("progress"),
    currentTime: $("currentTime"),
    duration: $("duration"),
    qualitySelect: $("qualitySelect"),
    volume: $("volume"),
    muteBtn: $("muteBtn"),
    queueBtn: $("queueBtn"),
    lyricsBtn: $("lyricsBtn"),
    songLink: $("songLink"),
    queueDrawer: $("queueDrawer"),
    queueList: $("queueList"),
    queueCount: $("queueCount"),
    queueClear: $("queueClear"),
    queueClose: $("queueClose"),
    nowPlaying: $("nowPlaying"),
    npBackdrop: $("npBackdrop"),
    npCover: $("npCover"),
    npTitle: $("npTitle"),
    npArtists: $("npArtists"),
    npAlbum: $("npAlbum"),
    npQuality: $("npQuality"),
    npQualitySelect: $("npQualitySelect"),
    npLyrics: $("npLyrics"),
    npClose: $("npClose"),
    npProgress: $("npProgress"),
    npCurrent: $("npCurrent"),
    npDuration: $("npDuration"),
    npPlay: $("npPlay"),
    npPlayIcon: $("npPlayIcon"),
    npPrev: $("npPrev"),
    npNext: $("npNext"),
    audio: $("audio"),
    mobilePlayBtn: $("mobilePlayBtn"),
    mobilePrevBtn: $("mobilePrevBtn"),
    mobileNextBtn: $("mobileNextBtn"),
    mobileQueueBtn: $("mobileQueueBtn"),
    mobileMoreBtn: $("mobileMoreBtn"),
    mobileMenuBtn: $("mobileMenuBtn"),
    mobileDrawer: $("mobileDrawer"),
    toast: $("toast"),
    songContextMenu: $("songContextMenu"),
    contextSongName: $("contextSongName"),
    commentsModal: $("commentsModal"),
    commentsList: $("commentsList"),
    commentsTitle: $("commentsTitle"),
    commentForm: $("commentForm"),
    commentInput: $("commentInput"),
    mvModal: $("mvModal"),
    mvVideo: $("mvVideo"),
    mvTitle: $("mvTitle"),
    playlistModal: $("playlistModal"),
    playlistModalTitle: $("playlistModalTitle"),
    playlistForm: $("playlistForm"),
    playlistNameInput: $("playlistNameInput"),
    playlistDescInput: $("playlistDescInput"),
    playlistPrivateInput: $("playlistPrivateInput"),
    playlistTagsInput: $("playlistTagsInput"),
    playlistCoverInput: $("playlistCoverInput"),
    mvBtn: $("mvBtn"),
    commentsBtn: $("commentsBtn"),
    desktopLyricsBtn: $("desktopLyricsBtn"),
    addToPlaylistModal: $("addToPlaylistModal"),
    addToPlaylistList: $("addToPlaylistList"),
    loginModal: $("loginModal"),
    loginDialog: $("loginDialog"),
    loginBackdrop: $("loginBackdrop"),
    loginClose: $("loginClose"),
    loginConfigNote: $("loginConfigNote"),
    loginTabs: document.querySelector(".login-tabs"),
    qrLoading: $("qrLoading"),
    qrImage: $("qrImage"),
    qrUser: $("qrUser"),
    qrAvatar: $("qrAvatar"),
    qrNickname: $("qrNickname"),
    qrTip: $("qrTip"),
    qrRefresh: $("qrRefresh"),
    phoneLoginForm: $("phoneLoginForm"),
    phoneCountry: $("phoneCountry"),
    phoneInput: $("phoneInput"),
    captchaInput: $("captchaInput"),
    sendCaptcha: $("sendCaptcha"),
    phoneMessage: $("phoneMessage"),
    passwordLoginForm: $("passwordLoginForm"),
    passwordCountry: $("passwordCountry"),
    accountInput: $("accountInput"),
    passwordInput: $("passwordInput"),
    passwordMessage: $("passwordMessage"),
    cookieInput: $("cookieInput"),
    cookieMessage: $("cookieMessage"),
    cookieLoginBtn: $("cookieLoginBtn"),
    rememberLogin: $("rememberLogin")
  };

  const audio = els.audio;
  const APP_VERSION = "2.9.8";
  const REPO_URL = "https://github.com/HuaBofeng/neteasemusic-cloudflare";

  const PAGE_COPYRIGHT_HTML = `
    <footer class="page-copyright">
      <div class="page-copyright-main">
        <span>&copy; 2026 Shengyu / 声屿</span>
        <a href="${REPO_URL}" target="_blank" rel="noreferrer">GitHub</a>
        <span>v${APP_VERSION}</span>
      </div>
      <span class="page-copyright-note">非官方客户端 · 音乐版权归原权利人所有 · Not affiliated with NetEase</span>
    </footer>`;

  function ensurePageCopyright() {
    const inner = els.page?.querySelector(".page-inner");
    if (!inner || inner.querySelector(".page-copyright")) return;
    inner.insertAdjacentHTML("beforeend", PAGE_COPYRIGHT_HTML);
  }

  function syncModalLayer() {
    const hasModal =
      Boolean(document.querySelector(".app-modal:not([hidden])")) ||
      Boolean(els.loginModal && !els.loginModal.hidden);
    document.body.classList.toggle("modal-open", hasModal);
  }

  init();

  async function loadDataSource() {
    try {
      const data = await api("/api/data-source");
      state.dataSource = data.mode === "direct" ? "direct" : "api";
      state.apiBase = data.apiBase || "";
      writePref("sy-data-source", state.dataSource);
      writePref("sy-api-base", state.apiBase);
    } catch {
      /* keep local preference */
    }
  }

  async function init() {
    const touchCapable =
      navigator.maxTouchPoints > 0 ||
      "ontouchstart" in window ||
      window.matchMedia?.("(any-pointer: coarse)")?.matches;
    document.documentElement.classList.toggle("touch-capable", Boolean(touchCapable));
    if (touchCapable) {
      const markTouch = (event) => {
        if (event.pointerType === "touch" || event.pointerType === "pen") {
          document.documentElement.classList.add("using-touch");
        } else if (event.pointerType === "mouse") {
          document.documentElement.classList.remove("using-touch");
        }
      };
      document.addEventListener("pointerdown", markTouch, {
        capture: true,
        passive: true
      });
      document.addEventListener(
        "touchstart",
        () => document.documentElement.classList.add("using-touch"),
        { capture: true, passive: true }
      );
    }
    if (!QUALITY[state.level]) state.level = "exhigh";
    els.qualitySelect.value = state.level;
    els.npQualitySelect.value = state.level;
    const volume = Number.isFinite(state.volume)
      ? Math.max(0, Math.min(state.volume, 1))
      : 0.8;
    state.volume = volume;
    audio.volume = volume;
    els.volume.value = String(volume);
    updateVolumeUI(volume);
    if (els.rememberLogin) els.rememberLogin.checked = state.rememberLogin;
    if (!["loop", "single", "shuffle"].includes(state.playMode)) {
      state.playMode = "loop";
    }
    bindEvents();
    new MutationObserver(ensurePageCopyright).observe(els.page, {
      childList: true,
      subtree: true
    });
    ensurePageCopyright();
    new MutationObserver(syncModalLayer).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"]
    });
    syncModalLayer();
    updatePlayerIcon();
    updatePlayModeUI();
    updateProgressUI(0, 0);
    applyAccent();
    applyTheme();
    audio.playbackRate = state.playbackRate;
    updatePlaybackRateUI();
    updateABLoopUI();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener?.("change", () => {
        if (state.theme === "auto") applyTheme();
      });
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
    });
    await loadDataSource();
    route();
    initAuth().catch(() => {});
    restorePlayback().catch(() => {});
    window.addEventListener("beforeunload", savePlayback);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) savePlayback();
    });
    if (state.checkUpdateOnStart) {
      setTimeout(() => checkUpdate(null, true), 3200);
    }
  }

  function bindEvents() {
    window.addEventListener("hashchange", route);
    $("qualitySheetModal")?.addEventListener("click", (event) => {
      const action = event.target.closest("[data-quality-action]");
      if (action) runQualityAction(action);
    });
    $("updateNoticeConfirm")?.addEventListener("click", dismissUpdateNotice);
    document.querySelectorAll("[data-dismiss-update]").forEach((button) => {
      button.addEventListener("click", dismissUpdateNotice);
    });

    document.querySelectorAll(".nav-item[data-route]").forEach((button) => {
      button.addEventListener("click", () => navigate(button.dataset.route));
    });
    document.querySelectorAll(".mobile-tabbar [data-route]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.route === "search") {
          els.searchInput.focus();
          if (!location.hash.startsWith("#/search")) navigate("search");
          return;
        }
        navigate(button.dataset.route);
      });
    });

    els.searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const q = els.searchInput.value.trim();
      if (!q) return;
      recordSearch(q);
      dismissSearchSuggest();
      els.searchInput.blur();
      navigate(`search?q=${encodeURIComponent(q)}`);
    });

    els.searchInput.addEventListener("input", () => {
      clearTimeout(state.searchSuggestTimer);
      const q = els.searchInput.value.trim();
      if (!q) {
        dismissSearchSuggest();
        return;
      }
      state.searchSuggestTimer = setTimeout(() => updateSearchSuggest(q), 220);
    });
    els.searchInput.addEventListener("focus", () => {
      const q = els.searchInput.value.trim();
      if (q) updateSearchSuggest(q);
    });
    els.searchSuggest.addEventListener("click", (event) => {
      const button = event.target.closest("[data-suggest-keyword]");
      if (!button) return;
      const keyword = button.dataset.suggestKeyword;
      els.searchInput.value = keyword;
      recordSearch(keyword);
      dismissSearchSuggest();
      els.searchInput.blur();
      navigate(`search?q=${encodeURIComponent(keyword)}`);
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#searchSuggest") && !event.target.closest("#searchForm")) {
        dismissSearchSuggest();
      }
    });

    els.backBtn.addEventListener("click", () => history.back());
    els.forwardBtn.addEventListener("click", () => history.forward());

    els.page.addEventListener("click", onPageClick);
    els.page.addEventListener("input", onPageInput);
    els.page.addEventListener("keydown", onPageKeydown);
    els.page.addEventListener("contextmenu", onPageContextMenu);
    els.page.addEventListener("change", onPageChange);
    els.songContextMenu.addEventListener("click", onContextMenuClick);
    document.addEventListener("click", closeSongContextMenu);
    window.addEventListener("scroll", closeSongContextMenu, true);

    els.loginBtn.addEventListener("click", openLogin);
    els.topUser.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleAccountMenu();
    });
    els.switchAccountBtn.addEventListener("click", switchAccount);
    els.accountProfileBtn.addEventListener("click", () => {
      closeAccountMenu();
      navigate("profile");
    });
    els.accountSettingsBtn.addEventListener("click", () => {
      closeAccountMenu();
      navigate("settings");
    });
    els.accountLogoutBtn.addEventListener("click", () => {
      closeAccountMenu();
      onLogout();
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#accountMenu") && !event.target.closest("#topUser")) {
        closeAccountMenu();
      }
    });
    els.loginClose.addEventListener("click", closeLogin);
    els.loginBackdrop.addEventListener("click", closeLogin);
    document.querySelectorAll("[data-close-modal]").forEach((button) => {
      button.addEventListener("click", () => {
        closeAppModal(button.dataset.closeModal);
      });
    });
    els.commentsList.addEventListener("click", (event) => {
      if (event.target.closest("[data-load-more-comments]")) loadMoreComments();
    });
    els.commentForm.addEventListener("submit", onSubmitComment);
    els.playlistForm.addEventListener("submit", onSubmitPlaylist);
    $("profileEditForm")?.addEventListener("submit", onSubmitProfileEdit);
    els.addToPlaylistList.addEventListener("click", onAddToPlaylistClick);
    els.desktopLyricsBtn.addEventListener("click", openDesktopLyrics);
    els.loginTabs.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-auth-tab]");
      if (button) switchAuthTab(button.dataset.authTab);
    });
    els.qrRefresh.addEventListener("click", () => loadQr());
    els.phoneLoginForm.addEventListener("submit", onPhoneLogin);
    els.sendCaptcha.addEventListener("click", onSendCaptcha);
    els.passwordLoginForm.addEventListener("submit", onPasswordLogin);
    els.cookieLoginBtn.addEventListener("click", onCookieLogin);
    els.rememberLogin?.addEventListener("change", () => {
      state.rememberLogin = els.rememberLogin.checked;
      writePref("sy-remember-login", state.rememberLogin ? "1" : "0");
      if (state.user) updateAccountMenuMeta();
    });
    els.refreshPlaylists.addEventListener("click", () => {
      if (!state.user) openLogin();
      else loadSidebarPlaylists();
    });

    els.playerLike.addEventListener("click", () => {
      if (state.current) toggleLike(state.current);
    });
    els.playerAvatar.addEventListener("click", openNowPlaying);
    els.lyricsBtn.addEventListener("click", openNowPlaying);
    els.commentsBtn.addEventListener("click", () => {
      if (state.current) openComments(state.current);
      else showToast("先播放一首歌");
    });
    els.mvBtn.addEventListener("click", () => {
      if (state.current?.mvid) openMv(state.current.mvid);
      else showToast("当前歌曲没有 MV");
    });
    els.npClose.addEventListener("click", closeNowPlaying);

    els.playBtn.addEventListener("click", togglePlay);
    els.mobilePlayBtn?.addEventListener("click", togglePlay);
    els.mobilePrevBtn?.addEventListener("click", () => playAdjacent(-1));
    els.mobileNextBtn?.addEventListener("click", () => playAdjacent(1));
    els.mobileQueueBtn?.addEventListener("click", () => {
      els.queueDrawer.hidden = !els.queueDrawer.hidden;
      if (!els.queueDrawer.hidden) renderQueue();
    });
    els.mobileMoreBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      els.playerMoreMenu.hidden = !els.playerMoreMenu.hidden;
    });
    els.mobileMenuBtn?.addEventListener("click", openMobileDrawer);
    els.mobileDrawer?.addEventListener("click", (event) => {
      if (event.target.closest("[data-close-mobile-drawer]")) {
        closeMobileDrawer();
        return;
      }
      const routeButton = event.target.closest("[data-route]");
      if (routeButton) {
        closeMobileDrawer();
        navigate(routeButton.dataset.route);
      }
    });
    els.playModeBtn.addEventListener("click", cyclePlayMode);
    els.oneClickParseBtn.addEventListener("click", oneClickParseCurrent);
    els.sleepTimerBtn.addEventListener("click", cycleSleepTimer);
    els.playerMoreBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      els.playerMoreMenu.hidden = !els.playerMoreMenu.hidden;
    });
    els.playerMoreMenu.addEventListener("click", onPlayerMoreAction);
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#playerMoreMenu") && !event.target.closest("#playerMoreBtn")) {
        els.playerMoreMenu.hidden = true;
      }
    });
    els.prevBtn.addEventListener("click", () => playAdjacent(-1));
    els.nextBtn.addEventListener("click", () => playAdjacent(1));
    els.npPlay.addEventListener("click", togglePlay);
    els.npPrev.addEventListener("click", () => playAdjacent(-1));
    els.npNext.addEventListener("click", () => playAdjacent(1));

    els.progress.addEventListener("input", seekFromRange(els.progress));
    els.npProgress.addEventListener("input", seekFromRange(els.npProgress));

    els.volume.addEventListener("input", () => {
      const value = Number(els.volume.value);
      audio.volume = value;
      audio.muted = value === 0;
      state.volume = value;
      if (value > 0) writePref("yx-volume", String(value));
      updateVolumeUI(value);
    });

    els.muteBtn.addEventListener("click", () => {
      if (audio.volume > 0) {
        state.lastVolume = audio.volume;
        audio.volume = 0;
        els.volume.value = "0";
        updateVolumeUI(0);
      } else {
        const value = state.lastVolume || 0.8;
        audio.volume = value;
        els.volume.value = String(value);
        updateVolumeUI(value);
      }
    });

    els.qualitySelect.addEventListener("change", () => {
      setQuality(els.qualitySelect.value);
    });
    els.npQualitySelect.addEventListener("change", () => {
      setQuality(els.npQualitySelect.value);
    });

    els.queueBtn.addEventListener("click", () => {
      els.queueDrawer.hidden = !els.queueDrawer.hidden;
      if (!els.queueDrawer.hidden) renderQueue();
    });
    els.queueClose.addEventListener("click", () => {
      els.queueDrawer.hidden = true;
    });
    els.queueClear.addEventListener("click", () => {
      state.queue = [];
      state.queueIndex = -1;
      renderQueue();
      showToast("播放队列已清空");
    });
    els.queueList.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-queue-remove]");
      if (remove) {
        event.stopPropagation();
        removeQueueItem(Number(remove.dataset.queueRemove));
        return;
      }
      const item = event.target.closest("[data-queue-index]");
      if (!item) return;
      const index = Number(item.dataset.queueIndex);
      const song = state.queue[index];
      if (!song) return;
      state.queueIndex = index;
      loadTrack(song);
      els.queueDrawer.hidden = true;
    });
    let queueDragIndex = -1;
    els.queueList.addEventListener("dragstart", (event) => {
      const item = event.target.closest("[data-queue-index]");
      if (!item) return;
      queueDragIndex = Number(item.dataset.queueIndex);
      item.classList.add("dragging");
      event.dataTransfer.effectAllowed = "move";
      try {
        event.dataTransfer.setData("text/plain", String(queueDragIndex));
      } catch {
        /* ignore */
      }
    });
    els.queueList.addEventListener("dragover", (event) => {
      if (queueDragIndex < 0) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      els.queueList.querySelectorAll(".queue-item").forEach((item) => item.classList.remove("drag-over"));
      const target = event.target.closest("[data-queue-index]");
      target?.classList.add("drag-over");
    });
    els.queueList.addEventListener("drop", (event) => {
      if (queueDragIndex < 0) return;
      event.preventDefault();
      const target = event.target.closest("[data-queue-index]");
      if (!target) return;
      const dropIndex = Number(target.dataset.queueIndex);
      if (!Number.isInteger(dropIndex) || dropIndex === queueDragIndex) return;
      const [moved] = state.queue.splice(queueDragIndex, 1);
      state.queue.splice(dropIndex, 0, moved);
      if (state.queueIndex === queueDragIndex) state.queueIndex = dropIndex;
      else if (queueDragIndex < state.queueIndex && dropIndex >= state.queueIndex) state.queueIndex -= 1;
      else if (queueDragIndex > state.queueIndex && dropIndex <= state.queueIndex) state.queueIndex += 1;
      queueDragIndex = -1;
      renderQueue();
      savePlayback();
      showToast("播放队列顺序已更新");
    });
    els.queueList.addEventListener("dragend", () => {
      queueDragIndex = -1;
      els.queueList.querySelectorAll(".queue-item").forEach((item) => {
        item.classList.remove("dragging");
        item.classList.remove("drag-over");
      });
    });

    audio.addEventListener("loadedmetadata", () => {
      state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (state.pendingSeek > 0) {
        const position = Math.min(
          state.pendingSeek,
          Math.max(0, state.duration - 0.25)
        );
        state.pendingSeek = 0;
        if (position > 0) {
          try {
            audio.currentTime = position;
          } catch {
            /* ignore */
          }
        }
      }
      updateProgressUI(audio.currentTime || 0, state.duration);
    });

    audio.addEventListener("durationchange", () => {
      state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      updateProgressUI(audio.currentTime || 0, state.duration);
    });

    audio.addEventListener("timeupdate", () => {
      if (
        state.abLoopA !== null &&
        state.abLoopB !== null &&
        audio.currentTime >= state.abLoopB
      ) {
        try {
          audio.currentTime = state.abLoopA;
        } catch {
          /* ignore */
        }
      }
      updateProgressUI(audio.currentTime || 0, state.duration);
      updateActiveLyric(audio.currentTime || 0);
      scheduleSavePlayback();
    });

    audio.addEventListener("seeking", scheduleSavePlayback);
    audio.addEventListener("volumechange", scheduleSavePlayback);

    audio.addEventListener("play", () => {
      els.player.classList.add("is-playing");
      if (state.fadeEnabled) fadeAudioTo(state.volume, 500);
      updatePlayerIcon();
      syncRows();
      updateMediaPosition();
    });

    audio.addEventListener("pause", () => {
      els.player.classList.remove("is-playing");
      updatePlayerIcon();
      syncRows();
    });

    audio.addEventListener("ended", () => {
      if (state.audioInfo?.trialSeconds) {
        showToast(`试听 ${state.audioInfo.trialSeconds} 秒结束`);
      }
      handlePlaybackEnded();
    });

    audio.addEventListener("error", () => {
      if (!state.current) return;
      showToast("音频加载失败，可能是版权限制或链接已过期");
    });

    document.addEventListener("keydown", (event) => {
      const tag = document.activeElement?.tagName;
      const typing =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (event.key === "Escape") {
        dismissUpdateNotice();
        closeSongContextMenu();
        closeMobileDrawer();
        if (!els.loginModal.hidden) closeLogin();
        const openModal = document.querySelector(".app-modal:not([hidden])");
        if (openModal) {
          openModal.hidden = true;
          state.comments = null;
          if (openModal.id === "mvModal") {
            try {
              els.mvVideo.pause();
              els.mvVideo.removeAttribute("src");
              els.mvVideo.load();
            } catch {
              /* ignore */
            }
          }
        }
        if (!els.queueDrawer.hidden) els.queueDrawer.hidden = true;
        else if (!els.nowPlaying.hidden) closeNowPlaying();
      }

      if (!els.loginModal.hidden) return;

      if (event.code === "Space" && !typing) {
        event.preventDefault();
        togglePlay();
      }

      if (event.key === "/" && !typing) {
        event.preventDefault();
        els.searchInput.focus();
      }

      if (typing) return;

      const key = event.key.toLowerCase();
      if (key === "p") {
        event.preventDefault();
        if (els.nowPlaying.hidden) openNowPlaying();
        else closeNowPlaying();
      } else if (key === "l") {
        event.preventDefault();
        els.queueDrawer.hidden = !els.queueDrawer.hidden;
        if (!els.queueDrawer.hidden) renderQueue();
      } else if ((event.ctrlKey || event.metaKey) && event.code === "Space") {
        event.preventDefault();
        togglePlay();
      } else if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        playAdjacent(1);
      } else if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        playAdjacent(-1);
      } else if (key === "m") {
        event.preventDefault();
        els.muteBtn.click();
      }
    });

    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.setActionHandler("play", () => audio.play());
        navigator.mediaSession.setActionHandler("pause", () => audio.pause());
        navigator.mediaSession.setActionHandler("previoustrack", () =>
          playAdjacent(-1)
        );
        navigator.mediaSession.setActionHandler("nexttrack", () =>
          playAdjacent(1)
        );
      } catch {
        /* ignore */
      }
    }
  }

  /* ---------------- routing ---------------- */

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, "") || "home";
    const [pathPart, queryPart = ""] = raw.split("?");
    const segments = pathPart.split("/").filter(Boolean);
    const query = new URLSearchParams(queryPart);
    return {
      name: segments[0] || "home",
      id: segments[1] || query.get("id") || "",
      q: query.get("q") || "",
      type: Number(query.get("type") || 1),
      tab: query.get("tab") || "",
      auto: query.get("auto") || ""
    };
  }

  function navigate(path) {
    const next = `#/${path}`;
    if (location.hash === next) route();
    else location.hash = next;
  }

  async function route() {
    const routeInfo = parseHash();
    state.route = routeInfo;
    const seq = ++state.routeSeq;
    setActiveNav(routeInfo);
    const pageTitle =
      {
        home: "声屿 · 网易云音乐",
        discover: "发现音乐 · 声屿",
        daily: "每日推荐 · 声屿",
        toplist: "排行榜 · 声屿",
        parse: "音质解析 · 声屿",
        convert: "音频转码 · 声屿",
        search: "搜索 · 声屿",
        liked: "喜欢的音乐 · 声屿",
        recent: "最近播放 · 声屿",
            album: "专辑 · 声屿",
        favorites: "我的收藏 · 声屿",
        cloud: "音乐云盘 · 声屿",
        queue: "播放队列 · 声屿",
        profile: "个人中心 · 声屿",
        user: "用户主页 · 声屿",
        settings: "设置 · 声屿",
        fm: "私人漫游 · 声屿",
        heart: "心动模式 · 声屿",
        api: "API 控制台 · 声屿",
        mv: "MV 播放 · 声屿"
      }[routeInfo.name] || "声屿 · 网易云音乐";
    document.title = pageTitle;
    els.queueDrawer.hidden = true;
    closeAllModals();
    closeMobileDrawer();
    els.page.scrollTop = 0;
    renderLoading();

    if (routeInfo.name === "search") {
      els.searchInput.value = routeInfo.q;
    }

    try {
      if (routeInfo.name === "home") {
        const data = await api("/api/home");
        if (seq !== state.routeSeq) return;
        state.pageSongs = data.newSongs || [];
        renderHome(data);
      } else if (routeInfo.name === "discover") {
        const data = await api("/api/discover");
        if (seq !== state.routeSeq) return;
        state.pageSongs = data.newSongs || [];
        renderDiscover(data, data.charts || []);
      } else if (routeInfo.name === "daily") {
        const data = await api("/api/daily");
        if (seq !== state.routeSeq) return;
        state.pageSongs = data.songs || [];
        renderCollectionPage({
          eyebrow: "DAILY MIX",
          title: "每日推荐",
          subtitle: "根据你的音乐口味生成，每天 6:00 更新",
          cover: data.songs?.[0]?.cover || "",
          songs: data.songs || [],
          playlist: null
        });
      } else if (routeInfo.name === "toplist") {
        const data = await api("/api/toplist");
        if (seq !== state.routeSeq) return;
        state.pageSongs = [];
        renderToplist(data.items || []);
      } else if (routeInfo.name === "parse") {
        state.pageSongs = [];
        if (routeInfo.tab === "playlist" || routeInfo.tab === "single") {
          state.parseTab = routeInfo.tab;
        }
        if (routeInfo.id) {
          if (state.parseTab === "playlist") {
            state.parsePlaylistInput = routeInfo.id;
          } else {
            state.parseSongInput = routeInfo.id;
          }
        }
        renderParsePage();
        if (
          routeInfo.auto === "1" &&
          routeInfo.id &&
          state.parseAutoKey !== `${state.parseTab}:${routeInfo.id}`
        ) {
          state.parseAutoKey = `${state.parseTab}:${routeInfo.id}`;
          setTimeout(() => {
            if (state.parseTab === "playlist") runParsePlaylist();
            else runParseSong();
          }, 80);
        }
      } else if (routeInfo.name === "search") {
        if (routeInfo.q) recordSearch(routeInfo.q);
        state.searchItems = [];
        state.searchTotal = 0;
        state.searchOffset = 0;
        state.searchHasMore = false;
        if (!routeInfo.q) {
          const hot = await api("/api/search/hot").catch(() => ({ items: [] }));
          if (seq !== state.routeSeq) return;
          renderSearch(routeInfo, { items: [], hot: hot.items || [] });
          return;
        }
        const type = SEARCH_TYPES.some((item) => item.type === routeInfo.type)
          ? routeInfo.type
          : 1;
        const data = await api(
          `/api/search?q=${encodeURIComponent(routeInfo.q)}&type=${type}&limit=40&offset=0`
        );
        if (seq !== state.routeSeq) return;
        state.searchItems = data.items || [];
        state.searchTotal = data.total || 0;
        state.searchOffset = state.searchItems.length;
        state.searchHasMore = Boolean(data.hasMore);
        state.pageSongs = type === 1 ? state.searchItems : [];
        renderSearch(routeInfo, data);
      } else if (routeInfo.name === "playlist") {
        const data = await api(
          `/api/playlist?id=${encodeURIComponent(routeInfo.id)}&limit=100&offset=0`
        );
        if (seq !== state.routeSeq) return;
        state.playlistData = data.playlist;
        state.playlistSongs = data.songs || [];
        state.playlistOffset = Number(data.nextOffset ?? state.playlistSongs.length);
        state.playlistHasMore = Boolean(data.hasMore);
        state.playlistSelected.clear();
        state.pageSongs = state.playlistSongs;
        renderPlaylistPage(data.playlist, state.playlistSongs);
      } else if (routeInfo.name === "artist") {
        const data = await api(
          `/api/artist?id=${encodeURIComponent(routeInfo.id)}`
        );
        if (seq !== state.routeSeq) return;
        state.pageSongs = data.songs || [];
        renderArtistPage(data.artist, data.songs || [], data);
      } else if (routeInfo.name === "album") {
        const data = await api(
          `/api/album?id=${encodeURIComponent(routeInfo.id)}`
        );
        if (seq !== state.routeSeq) return;
        state.pageSongs = data.songs || [];
        renderAlbumPage(data.album, data.songs || []);
      } else if (routeInfo.name === "mv") {
        const data = await api(`/api/mv?id=${encodeURIComponent(routeInfo.id)}`);
        if (seq !== state.routeSeq) return;
        renderMvPage(data);
      } else if (routeInfo.name === "fm") {
        await loadFmPage(false);
      } else if (routeInfo.name === "heart") {
        state.pageSongs = [];
        renderHeartPage();
      } else if (routeInfo.name === "api") {
        await loadApiCatalog();
        renderApiConsole();
      } else if (routeInfo.name === "liked") {
        const data = await api("/api/liked?limit=200&offset=0");
        if (seq !== state.routeSeq) return;
        state.likedSongs = data.songs || [];
        state.likedPlaylist = data.playlist;
        state.likedOffset = state.likedSongs.length;
        state.likedHasMore = Boolean(data.hasMore);
        state.likedTotal = Number(data.total || state.likedSongs.length);
        state.pageSongs = state.likedSongs;
        for (const song of state.likedSongs) state.likedIds.add(song.id);
        renderCollectionPage({
          eyebrow: "MY FAVORITES",
          title: "喜欢的音乐",
          subtitle: `${state.likedTotal} 首歌曲`,
          cover: data.playlist?.cover || state.likedSongs[0]?.cover || "",
          songs: state.likedSongs,
          playlist: data.playlist,
          hasMore: state.likedHasMore,
          loadMoreType: "liked"
        });
      } else if (routeInfo.name === "recent") {
        state.pageSongs = getRecent();
        renderRecentPage();
      } else if (routeInfo.name === "favorites") {
        const [playlistData, artistData] = await Promise.all([
          api("/api/user/playlists"),
          api("/api/artist/sublist").catch(() => ({ items: [] }))
        ]);
        if (seq !== state.routeSeq) return;
        state.pageSongs = [];
        state.favoritesPlaylists = playlistData.items || [];
        state.favoritesArtists = artistData.items || [];
        renderFavoritesPage(state.favoritesPlaylists, state.favoritesArtists);
      } else if (routeInfo.name === "cloud") {
        await loadCloudPage(false);
      } else if (routeInfo.name === "queue") {
        state.pageSongs = state.queue.slice();
        renderQueuePage();
      } else if (routeInfo.name === "profile") {
        const [data, playlistData] = await Promise.all([
          api("/api/user"),
          api("/api/user/playlists").catch(() => ({ items: [] }))
        ]);
        if (seq !== state.routeSeq) return;
        state.profileData = data;
        state.profileIsMine = true;
        state.profileTab = ["overview", "playlists", "favorites", "account"].includes(routeInfo.tab)
          ? routeInfo.tab
          : "overview";
        state.pageSongs = [];
        renderProfilePage(data, playlistData.items || [], { mine: true });
      } else if (routeInfo.name === "user") {
        const data = await api(`/api/user?id=${encodeURIComponent(routeInfo.id)}`);
        if (seq !== state.routeSeq) return;
        state.profileData = data;
        state.profileIsMine = false;
        state.profileTab = routeInfo.tab === "playlists" ? "playlists" : "overview";
        state.pageSongs = [];
        renderProfilePage(data, data.playlists || [], { mine: false });
      } else if (routeInfo.name === "convert") {
        state.pageSongs = [];
        renderConvertPage();
      } else if (routeInfo.name === "settings") {
        state.pageSongs = [];
        renderSettingsPage();
      } else {
        navigate("home");
      }
    } catch (error) {
      if (seq !== state.routeSeq) return;
      if (error?.status === 401) setGuest();
      if (error?.status === 401 && ["daily", "liked", "favorites", "cloud", "profile"].includes(routeInfo.name)) {
        renderLoginPrompt(
          routeInfo.name === "daily"
            ? "登录后查看每日推荐"
            : routeInfo.name === "liked"
              ? "登录后查看喜欢的音乐"
              : routeInfo.name === "cloud"
                ? "登录后使用音乐云盘"
                : routeInfo.name === "profile"
                  ? "登录后查看个人主页"
                  : "登录后查看我的收藏",
          "使用网易云账号登录后，这里会根据你的账号生成内容。"
        );
      } else {
        renderError(error?.message || "页面加载失败，请稍后重试");
      }
    }
  }

  function setActiveNav(routeInfo) {
    const activeName =
      routeInfo.name === "playlist" || routeInfo.name === "artist"
        ? ""
        : routeInfo.name;
    document.querySelectorAll(".nav-item[data-route]").forEach((button) => {
      button.classList.toggle("active", button.dataset.route === activeName);
    });
    document.querySelectorAll(".mobile-tabbar [data-route]").forEach((button) => {
      button.classList.toggle("active", button.dataset.route === activeName);
    });
    document.querySelectorAll(".mobile-drawer-nav [data-route]").forEach((button) => {
      button.classList.toggle("active", button.dataset.route === activeName);
    });
    document
      .querySelectorAll(".sidebar-playlist")
      .forEach((button) =>
        button.classList.toggle(
          "active",
          routeInfo.name === "playlist" && button.dataset.sidePlaylist === routeInfo.id
        )
      );
  }

  /* ---------------- page events ---------------- */

  function onPageContextMenu(event) {
    const row = event.target.closest(".song-row[data-index]");
    const track = event.target.closest(".parse-track-row[data-song-id]");
    if (!row && !track) return;
    event.preventDefault();
    let song = null;
    if (row) {
      song =
        state.pageSongs[Number(row.dataset.index)] ||
        state.pageSongs.find((item) => item.id === row.dataset.id);
    } else {
      song = (state.parsePlaylistResult?.songs || []).find(
        (item) => item.id === track.dataset.songId
      );
      if (song) {
        const parsed = state.parseTrackCache.get(song.id)?.song;
        if (parsed) song = { ...song, ...parsed };
      }
    }
    if (!song) return;
    showSongContextMenu(song, event.clientX, event.clientY);
  }

  function showSongContextMenu(song, x, y) {
    state.contextSong = song;
    els.contextSongName.textContent = `${song.name} · ${song.artistText || "未知歌手"}`;
    const removeButton = els.songContextMenu.querySelector(
      '[data-context-action="remove-playlist"]'
    );
    if (removeButton) {
      const canRemove =
        state.route.name === "playlist" &&
        Boolean(state.playlistData?.isMine);
      removeButton.hidden = !canRemove;
    }
    els.songContextMenu.hidden = false;
    const width = 232;
    const height = els.songContextMenu.offsetHeight || 420;
    els.songContextMenu.style.left = `${Math.max(
      8,
      Math.min(x, window.innerWidth - width - 10)
    )}px`;
    els.songContextMenu.style.top = `${Math.max(
      8,
      Math.min(y, window.innerHeight - height - 10)
    )}px`;
  }

  function closeSongContextMenu() {
    if (!els.songContextMenu) return;
    els.songContextMenu.hidden = true;
  }

  function insertPlayNext(song) {
    if (!song?.id) return;
    if (!state.queue.length) {
      state.queue = [song];
      state.queueIndex = 0;
      updateQueueUI();
      savePlayback();
      showToast("已加入播放队列，将在稍后播放");
      return;
    }
    const currentIndex =
      state.queueIndex >= 0
        ? state.queueIndex
        : state.queue.findIndex((item) => item.id === state.current?.id);
    const at = Math.max(0, currentIndex);
    state.queue = state.queue.filter(
      (item, index) => index === at || item.id !== song.id
    );
    state.queue.splice(at + 1, 0, { ...song });
    updateQueueUI();
    if (!els.queueDrawer.hidden) renderQueue();
    savePlayback();
    showToast(`下一首播放：${song.name}`);
  }

  function openSongDetail(song) {
    if (!song) return;
    const badges = song.badges || {};
    const body = $("songDetailBody");
    const qualityRows = PARSE_LEVELS.map((level) => {
      const known = Object.prototype.hasOwnProperty.call(
        song.qualities || {},
        level.key
      );
      const available = known ? Boolean(song.qualities[level.key]) : null;
      const supported =
        available === null
          ? LEVEL_ORDER.indexOf(level.key) <= LEVEL_ORDER.indexOf(song.maxLevel || "standard")
          : available;
      return `<div class="song-detail-quality ${supported ? "is-on" : "is-off"}">
        <span><strong>${level.label}</strong><small>${level.hint}</small></span>
        <em>${supported ? "支持" : "不支持"}</em>
      </div>`;
    }).join("");
    body.innerHTML = `
      <div class="song-detail-hero">
        <img src="${esc(imgUrl(song.cover, 220))}" alt="" />
        <div class="song-detail-copy">
          <p class="eyebrow">TRACK</p>
          <h2>${esc(song.name)}</h2>
          <p>${esc(song.artistText)} · ${esc(song.album || "未知专辑")}</p>
          <div class="song-detail-tags">
            ${(badges.tags || []).map((tag) => `<span>${esc(tag)}</span>`).join("") || "<span>普通歌曲</span>"}
          </div>
        </div>
      </div>
      <div class="song-detail-grid">
        <div><span>歌曲 ID</span><strong>${esc(song.id)}</strong></div>
        <div><span>时长</span><strong>${formatTime((song.duration || 0) / 1000)}</strong></div>
        <div><span>最高音质</span><strong>${esc(badges.maxLevelLabel || LEVEL_TAG[badges.maxLevel]?.text || "未知")}</strong></div>
        <div><span>可播放</span><strong>${badges.canPlay === false ? "否" : "是"}</strong></div>
        <div><span>可下载</span><strong>${badges.canDownload === false ? "否" : "是"}</strong></div>
        <div><span>费用</span><strong>${badges.vip ? "VIP / 会员" : badges.paid ? "付费" : "免费"}</strong></div>
      </div>
      <div class="song-detail-section">
        <h3>音质支持</h3>
        <div class="song-detail-qualities">${qualityRows}</div>
      </div>
      <div class="song-detail-actions">
        <button class="primary-button" data-detail-play type="button">${icon("play")}播放</button>
        <button class="ghost-button" data-detail-parse type="button">${icon("wave")}解析全部音质</button>
        <button class="ghost-button" data-detail-download type="button">${icon("download")}下载</button>
        <button class="ghost-button" data-detail-like type="button">${icon("heart")}喜欢</button>
      </div>`;
    openAppModal("songDetail");
    body.querySelector("[data-detail-play]").addEventListener("click", () => {
      closeAppModal("songDetail");
      state.pageSongs = [song];
      playQueue([song], 0);
    });
    body.querySelector("[data-detail-parse]").addEventListener("click", () => {
      closeAppModal("songDetail");
      openSongParse(song.id);
    });
    body.querySelector("[data-detail-download]").addEventListener("click", () => {
      openQualitySheet(song, "download");
    });
    body.querySelector("[data-detail-like]").addEventListener("click", () => {
      toggleLike(song);
    });
  }

  async function removeSongFromCurrentPlaylist(song) {
    const playlist = state.playlistData;
    if (!playlist?.id || !state.playlistData?.isMine) {
      showToast("只有自己的歌单可以移除歌曲");
      return;
    }
    if (!window.confirm(`从「${playlist.name}」移除《${song.name}》？`)) return;
    try {
      await postJson("/api/playlist/tracks", {
        op: "del",
        pid: playlist.id,
        ids: [song.id]
      });
      state.playlistSongs = state.playlistSongs.filter(
        (item) => item.id !== song.id
      );
      state.pageSongs = state.playlistSongs;
      renderPlaylistPage(playlist, state.playlistSongs);
      showToast("已从歌单移除");
    } catch (error) {
      showToast(error?.message || "移除失败");
    }
  }

  function openQualitySheet(song, mode = "download") {
    if (!song?.id) return;
    if (mode === "cloud" && !state.user) {
      openLogin();
      return;
    }
    state.qualitySheetSong = song;
    state.qualitySheetMode = mode;
    const modal = $("qualitySheetModal");
    const title = $("qualitySheetTitle");
    const eyebrow = $("qualitySheetEyebrow");
    const songBox = $("qualitySheetSong");
    const options = $("qualitySheetOptions");
    if (!modal || !options) return;
    eyebrow.textContent =
      mode === "cloud" ? "SAVE TO CLOUD" : mode === "batch" ? "BATCH DOWNLOAD" : "DOWNLOAD";
    title.textContent =
      mode === "cloud"
        ? "选择转存音质"
        : mode === "batch"
          ? `批量下载 ${state.batchDownloadSongs?.length || 0} 首`
          : "选择下载音质";
    const tag = LEVEL_TAG[song.maxLevel];
    songBox.innerHTML = `
      <img src="${esc(imgUrl(song.cover, 100))}" alt="" />
      <div><strong>${esc(song.name)}</strong><span>${esc(song.artistText)} · ${esc(song.album || "未知专辑")}</span>
      <small>最高音质 ${tag?.text || "未知"} · ${song.badges?.vip ? "VIP 歌曲" : song.badges?.paid ? "付费歌曲" : "免费歌曲"}</small></div>`;
    const levels = ["jymaster", "hires", "lossless", "sky", "jyeffect", "exhigh", "higher", "standard"];
    options.innerHTML = levels
      .map((level) => {
        const info = QUALITY[level];
        const isBatch = mode === "batch";
        const available =
          isBatch || !song.badges || !song.badges.maxLevel
            ? true
            : LEVEL_ORDER.indexOf(level) <=
              LEVEL_ORDER.indexOf(song.maxLevel || "standard");
        return `<button class="quality-option ${available ? "" : "is-locked"}" data-quality-action="${mode}" data-level="${level}" type="button" ${available ? "" : "disabled"}>
          <span><strong>${info.label}</strong><small>${info.detail}</small></span>
          <em>${available ? (mode === "cloud" ? "转存" : "下载") : "账号权限未知"}</em>
        </button>`;
      })
      .join("");
    openAppModal("qualitySheet");
  }

  function audioExtension(type, url) {
    const map = {
      mpeg: "mp3",
      "audio/mpeg": "mp3",
      mp3: "mp3",
      flac: "flac",
      m4a: "m4a",
      mp4: "m4a",
      aac: "aac",
      ogg: "ogg",
      opus: "opus",
      webm: "webm",
      wav: "wav",
      wave: "wav",
      ape: "ape"
    };
    const normalized = String(type || "")
      .trim()
      .toLowerCase()
      .replace(/^\./, "");
    if (normalized) {
      const mapped = map[normalized] || (/^[a-z0-9]{2,5}$/.test(normalized) ? normalized : "");
      if (mapped) return mapped;
    }
    if (url) {
      try {
        const match = new URL(url, location.href).pathname.match(/\.([a-z0-9]{2,5})$/i);
        if (match) return match[1].toLowerCase();
      } catch {
        /* ignore */
      }
    }
    return "mp3";
  }

  function downloadFilename(song, level, audioType = "", url = "", actualLabel = "") {
    const label = actualLabel || QUALITY[level]?.label || level || "音频";
    const ext = audioExtension(audioType, url);
    return `${song?.name || "音频"} - ${song?.artistText || "未知歌手"} [${label}].${ext}`
      .replace(/[\\/:*?"<>|\r\n]/g, "_")
      .replace(/\s+/g, " ")
      .trim();
  }

  function audioUrlKey(url) {
    try {
      const parsed = new URL(url, location.href);
      return `${parsed.origin}${parsed.pathname}`;
    } catch {
      return String(url || "");
    }
  }

  async function chooseDownloadDirectory() {
    if (state.downloadDirectory) return state.downloadDirectory;
    if (typeof window.showDirectoryPicker !== "function") return null;
    try {
      const handle = await window.showDirectoryPicker({
        id: "shengyu-downloads",
        mode: "readwrite",
        startIn: "downloads"
      });
      state.downloadDirectory = handle;
      return handle;
    } catch {
      return undefined;
    }
  }

  async function resolveDownloadName(filename) {
    const directory = state.downloadDirectory;
    const used = state.usedDownloadNames || (state.usedDownloadNames = new Set());
    let name = filename;
    let index = 2;
    while (true) {
      if (!used.has(name)) {
        let exists = false;
        try {
          await directory.getFileHandle(name);
          exists = true;
        } catch {
          /* file does not exist */
        }
        if (!used.has(name) && !exists) {
          used.add(name);
          return name;
        }
      }
      const dot = filename.lastIndexOf(".");
      name = dot > 0
        ? `${filename.slice(0, dot)} (${index})${filename.slice(dot)}`
        : `${filename} (${index})`;
      index += 1;
    }
  }

  async function saveDirectAudio(url, filename) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`下载失败（HTTP ${response.status}）`);
    const blob = await response.blob();
    if (blob.size < 1024) throw new Error("音频文件为空");
    if (state.downloadDirectory) {
      let writable = null;
      try {
        const targetName = await resolveDownloadName(filename);
        const fileHandle = await state.downloadDirectory.getFileHandle(targetName, {
          create: true
        });
        writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        return blob.size;
      } catch {
        try {
          await writable?.abort?.();
        } catch {
          /* ignore */
        }
      }
    }
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
    return blob.size;
  }

  async function resolveDirectAudio(songId, level) {
    const data = await api(
      `/api/song?id=${encodeURIComponent(songId)}&level=${encodeURIComponent(level)}`
    );
    if (!data?.audio?.url) {
      throw new Error(data?.audioError || "网易云没有返回可用直链");
    }
    return data.audio;
  }

  async function runQualityAction(button) {
    if (button.disabled) return;
    const mode = button.dataset.qualityAction;
    const level = button.dataset.level;
    const song = state.qualitySheetSong;
    if (!song) return;
    if (mode === "download") {
      button.disabled = true;
      try {
        const audio = await resolveDirectAudio(song.id, level);
        showToast("正在下载网易音频…");
        await saveDirectAudio(
          audio.url,
          downloadFilename(song, level, audio.type, audio.url, audio.actualLabel)
        );
        showToast("下载已开始");
      } catch (error) {
        showToast(error?.message || "直链下载失败");
      } finally {
        button.disabled = false;
        closeAppModal("qualitySheet");
      }
      return;
    }
    if (mode === "batch") {
      const list = state.batchDownloadSongs || [];
      closeAppModal("qualitySheet");
      if (!list.length) return;
      if (state.batchDownloadRunning) {
        showToast("已有下载任务正在进行，请稍候");
        return;
      }
      state.batchDownloadRunning = true;
      const directory = await chooseDownloadDirectory();
      if (directory === undefined) {
        state.batchDownloadRunning = false;
        showToast("已取消下载");
        return;
      }
      if (directory === null) {
        showToast("当前浏览器不支持文件夹保存，将使用浏览器默认下载，请允许多文件下载");
      }
      let saved = 0;
      let failed = 0;
      const batchSize = 5;
      for (let offset = 0; offset < list.length; offset += batchSize) {
        const chunk = list.slice(offset, offset + batchSize);
        showToast(`正在解析第 ${offset + 1}-${offset + chunk.length} 首…`);
        const urls = new Map();
        const types = new Map();
        const labels = new Map();
        try {
          const data = await postJson(
            `/api/parse/batch?ids=${encodeURIComponent(chunk.map((item) => String(item.id)).join(","))}&level=${encodeURIComponent(level)}`,
            {
              ids: chunk.map((item) => String(item.id)),
              level
            }
          );
          for (const item of data.items || []) {
            if (item.url) {
              const id = String(item.id);
              urls.set(id, item.url);
              types.set(id, item.type || "");
              labels.set(id, item.actualLabel || "");
            }
          }
        } catch {
          /* fall back to one-by-one resolution below */
        }
        for (const item of chunk) {
          const id = String(item.id);
          if (urls.has(id)) continue;
          try {
            const audio = await resolveDirectAudio(item.id, level);
            if (audio?.url) {
              urls.set(id, audio.url);
              types.set(id, audio.type || "");
              labels.set(id, audio.actualLabel || "");
            }
          } catch {
            /* handled as failed download below */
          }
        }
        for (const [index, item] of chunk.entries()) {
          const id = String(item.id);
          if (!urls.has(id)) {
            failed += 1;
            continue;
          }
          try {
            showToast(`正在下载 ${offset + index + 1}/${list.length}：${item.name || item.id}`);
            await saveDirectAudio(
              urls.get(id),
              downloadFilename(item, level, types.get(id), urls.get(id), labels.get(id))
            );
            saved += 1;
          } catch {
            failed += 1;
          }
        }
      }
      showToast(
        failed
          ? `下载完成：成功 ${saved} 首，失败 ${failed} 首`
          : `下载完成：共 ${saved} 首`
      );
      state.batchDownloadRunning = false;
      return;
    }
    button.disabled = true;
    const original = button.innerHTML;
    button.innerHTML = "<span><strong>正在转存…</strong><small>请稍候，大文件需要一点时间</small></span>";
    try {
      await postJson("/api/cloud/import", { id: song.id, level });
      state.cloudSongs = [];
      localStorage.removeItem("sy-cloud-cache");
      showToast("已转存到音乐云盘");
      closeAppModal("qualitySheet");
    } catch (error) {
      showToast(error?.message || "转存失败");
      button.disabled = false;
      button.innerHTML = original;
    }
  }

  function runPlaylistBatchDownload() {
    if (state.batchDownloadRunning) {
      showToast("已有下载任务正在进行，请稍候");
      return;
    }
    const isParsePage = state.route.name === "parse";
    const allSongs = isParsePage
      ? state.parsePlaylistResult?.songs || []
      : state.playlistSongs;
    const selected = isParsePage ? state.parseSelected : state.playlistSelected;
    let list = allSongs.filter((song) => selected.has(String(song.id)));
    if (!list.length) {
      showToast("请先勾选要下载的歌曲");
      return;
    }
    if (list.length > 300) {
      showToast("单次最多下载 300 首，已选择前 300 首");
      list = list.slice(0, 300);
    }
    state.batchDownloadSongs = list;
    openQualitySheet(list[0], "batch");
  }

  function onContextMenuClick(event) {
    const button = event.target.closest("[data-context-action]");
    if (!button || !state.contextSong) return;
    const song = state.contextSong;
    const action = button.dataset.contextAction;
    if (action === "play-next") {
      insertPlayNext(song);
    } else if (action === "like") {
      toggleLike(song);
    } else if (action === "parse") {
      openSongParse(song.id);
    } else if (action === "add-to-playlist") {
      openAddToPlaylist(song);
    } else if (action === "details") {
      openSongDetail(song);
    } else if (action === "artist") {
      const artistId = song.artistIds?.[0] || song.artistId;
      if (artistId) navigate(`artist/${artistId}`);
      else showToast("没有找到歌手信息");
    } else if (action === "album") {
      if (song.albumId) navigate(`album/${song.albumId}`);
      else showToast("没有找到专辑信息");
    } else if (action === "comments") {
      openComments(song, "music");
    } else if (action === "mv") {
      if (song.mvid) openMv(song.mvid);
      else showToast("这首歌没有 MV");
    } else if (action === "download") {
      openQualitySheet(song, "download");
    } else if (action === "cloud") {
      openQualitySheet(song, "cloud");
    } else if (action === "remove-playlist") {
      removeSongFromCurrentPlaylist(song);
    } else if (action === "copy-id") {
      copyText(String(song.id), "歌曲 ID 已复制");
    } else if (action === "copy-link") {
      copyText(
        `https://music.163.com/#/song?id=${encodeURIComponent(song.id)}`,
        "歌曲链接已复制"
      );
    } else if (action === "copy-name") {
      copyText(song.name, "歌名已复制");
    }
    closeSongContextMenu();
  }

  async function openAddToPlaylist(song, batchIds = null) {
    if (!state.user) {
      openLogin();
      return;
    }
    state.addToPlaylistSong = song;
    state.addToPlaylistIds = Array.isArray(batchIds) && batchIds.length
      ? batchIds.map(String)
      : [String(song.id)];
    els.addToPlaylistList.innerHTML = '<div class="parse-loading" style="min-height:100px;border:0"><span class="spinner"></span><span>正在读取歌单…</span></div>';
    openAppModal("addToPlaylist");
    try {
      const data = await api("/api/user/playlists");
      const items = data.items || [];
      const createRow = `<button class="add-playlist-row add-playlist-new" data-add-to-new type="button"><span class="add-playlist-plus">${icon("plus")}</span><span><strong>新建歌单</strong><small>创建后自动加入所选歌曲</small></span></button>`;
      els.addToPlaylistList.innerHTML =
        createRow +
        (items.length
          ? items
              .map(
                (playlist) => `
              <button class="add-playlist-row" data-add-to-pid="${esc(playlist.id)}" type="button">
                <img src="${esc(imgUrl(playlist.cover, 60))}" alt="" />
                <span><strong>${esc(playlist.name)}</strong><small>${playlist.trackCount || 0} 首</small></span>
              </button>`
              )
              .join("")
          : '<div class="parse-empty">还没有可添加的歌单</div>');
    } catch (error) {
      els.addToPlaylistList.innerHTML = `<div class="parse-error">${esc(error?.message || "歌单加载失败")}</div>`;
    }
  }

  async function onAddToPlaylistClick(event) {
    if (event.target.closest("[data-add-to-new]")) {
      closeAppModal("addToPlaylist");
      state.pendingAddSongs = state.addToPlaylistIds || [];
      openPlaylistModal(null);
      return;
    }
    const row = event.target.closest("[data-add-to-pid]");
    if (!row || !state.addToPlaylistSong) return;
    const pid = row.dataset.addToPid;
    const ids = state.addToPlaylistIds?.length
      ? state.addToPlaylistIds
      : [state.addToPlaylistSong.id];
    row.disabled = true;
    try {
      await postJson("/api/playlist/tracks", {
        op: "add",
        pid,
        ids
      });
      showToast(ids.length > 1 ? `已添加 ${ids.length} 首歌曲` : "已添加到歌单");
      closeAppModal("addToPlaylist");
      if (state.route.name === "playlist" && String(state.route.id) === String(pid)) {
        loadMorePlaylistPage(true);
      }
    } catch (error) {
      showToast(error?.message || "添加失败");
      row.disabled = false;
    }
  }

  function onPageClick(event) {
    const directDownload = event.target.closest("[data-download-url]");
    if (directDownload) {
      const original = directDownload.innerHTML;
      directDownload.disabled = true;
      saveDirectAudio(
        directDownload.dataset.downloadUrl,
        directDownload.dataset.downloadName || "音频"
      )
        .then(() =>
          showToast(state.downloadDirectory ? "已保存到所选文件夹" : "下载已开始")
        )
        .catch((error) => showToast(error?.message || "下载失败"))
        .finally(() => {
          directDownload.disabled = false;
          directDownload.innerHTML = original;
        });
      return;
    }

    const rowParseButton = event.target.closest("[data-parse-song-id]");
    if (rowParseButton) {
      rowParseButton.blur();
      openSongParse(rowParseButton.dataset.parseSongId);
      return;
    }

    const favoritesTab = event.target.closest("[data-favorites-tab]");
    if (favoritesTab) {
      state.favoritesTab = favoritesTab.dataset.favoritesTab;
      renderFavoritesPage(state.favoritesPlaylists, state.favoritesArtists);
      return;
    }

    const profileTab = event.target.closest("[data-profile-tab]");
    if (profileTab) {
      state.profileTab = profileTab.dataset.profileTab;
      const mine = state.profileIsMine;
      const profileId = state.profileData?.profile?.userId;
      const hash = mine
        ? `#/profile?tab=${state.profileTab}`
        : `#/user/${encodeURIComponent(profileId || "")}?tab=${state.profileTab}`;
      history.replaceState(null, "", hash);
      if (state.profileData) {
        renderProfilePage(
          state.profileData,
          mine ? state.favoritesPlaylists : state.profileData.playlists || [],
          { mine }
        );
      }
      return;
    }

    const switchFromCenter = event.target.closest("[data-switch-account]");
    if (switchFromCenter) {
      switchAccount();
      return;
    }

    const recentPlay = event.target.closest("[data-recent-play]");
    if (recentPlay) {
      const recent = getRecent();
      const index = Number(recentPlay.dataset.recentPlay);
      if (recent[index]) {
        state.pageSongs = recent;
        playQueue(recent, index);
      }
      return;
    }

    const createPlaylist = event.target.closest("[data-create-playlist]");
    if (createPlaylist) {
      openPlaylistModal();
      return;
    }

    const editPlaylist = event.target.closest("[data-edit-playlist]");
    if (editPlaylist) {
      const playlist = (state.favoritesPlaylists || []).find(
        (item) => item.id === editPlaylist.dataset.editPlaylist
      );
      openPlaylistModal(playlist || { id: editPlaylist.dataset.editPlaylist, name: "" });
      return;
    }

    const playCloud = event.target.closest("[data-cloud-play]");
    if (playCloud) {
      const index = Number(playCloud.dataset.cloudPlay);
      const song = state.cloudSongs[index];
      if (song) {
        state.pageSongs = state.cloudSongs.slice();
        playQueue(state.cloudSongs, index);
      }
      return;
    }

    const matchCloud = event.target.closest("[data-cloud-match]");
    if (matchCloud) {
      openCloudMatchDialog(Number(matchCloud.dataset.cloudMatch));
      return;
    }

    const deleteCloud = event.target.closest("[data-cloud-delete]");
    if (deleteCloud) {
      deleteCloudSong(deleteCloud.dataset.cloudDelete, deleteCloud);
      return;
    }

    const pickCloud = event.target.closest("#cloudPickBtn");
    if (pickCloud) {
      document.getElementById("cloudFile")?.click();
      return;
    }

    const queuePagePlay = event.target.closest("[data-queue-page-play]");
    if (queuePagePlay) {
      const index = Number(queuePagePlay.dataset.queuePagePlay);
      const song = state.queue[index];
      if (song) {
        state.pageSongs = state.queue.slice();
        state.queueIndex = index;
        loadTrack(song);
      }
      return;
    }

    const queuePageRemove = event.target.closest("[data-queue-page-remove]");
    if (queuePageRemove) {
      removeQueueItem(Number(queuePageRemove.dataset.queuePageRemove));
      renderQueuePage();
      return;
    }

    const queuePageClear = event.target.closest("[data-queue-page-clear]");
    if (queuePageClear) {
      state.queue = [];
      state.queueIndex = -1;
      renderQueuePage();
      showToast("播放队列已清空");
      return;
    }

    const resetAccent = event.target.closest("[data-reset-accent]");
    if (resetAccent) {
      state.accent = "#ff5b62";
      writePref("sy-accent", state.accent);
      applyAccent();
      renderSettingsPage();
      return;
    }

    const themeMode = event.target.closest("[data-theme-mode]");
    if (themeMode) {
      state.theme = themeMode.dataset.themeMode;
      writePref("sy-theme", state.theme);
      applyTheme();
      renderSettingsPage();
      return;
    }

    const dataSourceButton = event.target.closest("[data-data-source]");
    if (dataSourceButton) {
      state.dataSource = dataSourceButton.dataset.dataSource;
      writePref("sy-data-source", state.dataSource);
      renderSettingsPage();
      return;
    }

    const saveSource = event.target.closest("[data-save-source]");
    if (saveSource) {
      const input = document.getElementById("settingsApiBase");
      if (input) state.apiBase = input.value.trim();
      writePref("sy-api-base", state.apiBase);
      saveDataSource();
      return;
    }

    const checkUpdateButton = event.target.closest("[data-check-update]");
    if (checkUpdateButton) {
      checkUpdate(checkUpdateButton);
      return;
    }

    const changelogButton = event.target.closest("[data-toggle-changelog]");
    if (changelogButton) {
      toggleChangelog(changelogButton);
      return;
    }

    const toggleSetting = event.target.closest("[data-toggle-setting]");
    if (toggleSetting) {
      if (toggleSetting.dataset.toggleSetting === "adaptive") {
        state.adaptiveColor = !state.adaptiveColor;
        writePref("sy-adaptive-color", state.adaptiveColor ? "1" : "0");
        if (!state.adaptiveColor) clearCoverColor();
        else if (state.current?.cover) applyCoverColor(state.current.cover);
      } else if (toggleSetting.dataset.toggleSetting === "fade") {
        state.fadeEnabled = !state.fadeEnabled;
        writePref("sy-fade", state.fadeEnabled ? "1" : "0");
        if (!state.fadeEnabled) audio.volume = state.volume;
      } else if (toggleSetting.dataset.toggleSetting === "check-update") {
        state.checkUpdateOnStart = !state.checkUpdateOnStart;
        writePref("sy-check-update", state.checkUpdateOnStart ? "1" : "0");
      }
      renderSettingsPage();
      return;
    }

    const installPwa = event.target.closest("[data-install-pwa]");
    if (installPwa) {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        state.deferredInstallPrompt = null;
      } else {
        showToast("浏览器地址栏菜单中可以安装此应用");
      }
      return;
    }

    const clearLocal = event.target.closest("[data-clear-local]");
    if (clearLocal) {
      localStorage.removeItem("yx-recent");
      localStorage.removeItem("sy-search-history");
      state.searchHistory = [];
      showToast("搜索 / 播放记录已清理");
      return;
    }

    const settingsLogout = event.target.closest("[data-settings-logout]");
    if (settingsLogout) {
      onLogout();
      return;
    }

    const collect = event.target.closest("[data-collect-playlist]");
    if (collect) {
      toggleCollectPlaylist(collect.dataset.collectPlaylist, collect);
      return;
    }

    const playlistComments = event.target.closest("[data-comments-playlist]");
    if (playlistComments) {
      openComments(
        {
          id: playlistComments.dataset.commentsPlaylist,
          name: playlistComments.dataset.commentsName || "歌单"
        },
        "playlist"
      );
      return;
    }

    const collectArtist = event.target.closest("[data-collect-artist]");
    if (collectArtist) {
      toggleCollectArtist(collectArtist.dataset.collectArtist, collectArtist);
      return;
    }

    const importCloud = event.target.closest("[data-cloud-import]");
    if (importCloud) {
      importToCloud(importCloud.dataset.cloudImport, importCloud.dataset.level, importCloud);
      return;
    }

    const like = event.target.closest("[data-like]");
    if (like) {
      const id = like.dataset.like;
      const song =
        state.pageSongs.find((item) => item.id === id) ||
        state.queue.find((item) => item.id === id) ||
        (state.current?.id === id ? state.current : null);
      if (song) toggleLike(song);
      return;
    }

    const playAll = event.target.closest("[data-play-all]");
    if (playAll) {
      if (state.pageSongs.length) playQueue(state.pageSongs, 0);
      else showToast("这个列表暂时没有歌曲");
      return;
    }

    const shuffle = event.target.closest("[data-play-shuffle]");
    if (shuffle) {
      const shuffled = [...state.pageSongs];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      if (shuffled.length) playQueue(shuffled, 0);
      return;
    }

    const playlist = event.target.closest("[data-playlist]");
    if (playlist) {
      navigate(`playlist/${playlist.dataset.playlist}`);
      return;
    }

    const artist = event.target.closest("[data-artist]");
    if (artist) {
      navigate(`artist/${artist.dataset.artist}`);
      return;
    }

    const album = event.target.closest("[data-album]");
    if (album) {
      navigate(`album/${album.dataset.album}`);
      return;
    }

    const mv = event.target.closest("[data-mv]");
    if (mv) {
      navigate(`mv/${mv.dataset.mv}`);
      return;
    }

    const userProfile = event.target.closest("[data-user-profile]");
    if (userProfile) {
      navigate(`user/${userProfile.dataset.userProfile}`);
      return;
    }

    const radio = event.target.closest("[data-radio]");
    if (radio) {
      showToast("电台详情接口已接入 API 控制台，可在其中查看完整数据");
      return;
    }

    const nav = event.target.closest("[data-nav]");
    if (nav) {
      navigate(nav.dataset.nav);
      return;
    }

    const searchType = event.target.closest("[data-search-type]");
    if (searchType) {
      navigate(
        `search?q=${encodeURIComponent(state.route.q)}&type=${searchType.dataset.searchType}`
      );
      return;
    }

    const searchHistory = event.target.closest("[data-search-history]");
    if (searchHistory) {
      const q = searchHistory.dataset.searchHistory;
      recordSearch(q);
      navigate(`search?q=${encodeURIComponent(q)}`);
      return;
    }

    const clearSearchHistory = event.target.closest("[data-clear-search-history]");
    if (clearSearchHistory) {
      localStorage.removeItem("sy-search-history");
      state.searchHistory = [];
      renderSearch(state.route, { items: state.searchItems, hot: [] });
      showToast("搜索历史已清空");
      return;
    }

    const parseTab = event.target.closest("[data-parse-tab]");
    if (parseTab) {
      navigate(`parse?tab=${parseTab.dataset.parseTab}`);
      return;
    }

    const parsePlaylistOpen = event.target.closest("[data-parse-playlist-open]");
    if (parsePlaylistOpen) {
      openPlaylistParse(parsePlaylistOpen.dataset.parsePlaylistOpen);
      return;
    }

    const parseSongButton = event.target.closest("[data-parse-song]");
    if (parseSongButton) {
      runParseSong();
      return;
    }

    const parseDownloadAllLinks = event.target.closest("[data-parse-download-all-links]");
    if (parseDownloadAllLinks) {
      downloadAllParseLinks(parseDownloadAllLinks);
      return;
    }

    const parsePlaylistButton = event.target.closest("[data-parse-playlist]");
    if (parsePlaylistButton) {
      runParsePlaylist();
      return;
    }

    const parseTrackButton = event.target.closest("[data-parse-track]");
    if (parseTrackButton) {
      parseTrackInline(parseTrackButton.dataset.parseTrack, parseTrackButton);
      return;
    }

    const copyButton = event.target.closest("[data-copy-url]");
    if (copyButton) {
      copyText(copyButton.dataset.copyUrl);
      return;
    }

    const playParsed = event.target.closest("[data-play-parsed]");
    if (playParsed) {
      const song = state.parseSongResult?.song;
      if (song) playQueue([song], 0);
      return;
    }

    const login = event.target.closest("[data-open-login]");
    if (login) {
      openLogin();
      return;
    }

    const retry = event.target.closest("[data-retry]");
    if (retry) {
      route();
      return;
    }

    const queueItem = event.target.closest("[data-queue-index]");
    if (queueItem) {
      playIndex(Number(queueItem.dataset.queueIndex));
      return;
    }

    const qualityAction = event.target.closest("[data-quality-action]");
    if (qualityAction) {
      runQualityAction(qualityAction);
      return;
    }

    const songMore = event.target.closest("[data-song-more]");
    if (songMore) {
      event.stopPropagation();
      event.preventDefault();
      const id = songMore.dataset.songMore;
      const song =
        state.pageSongs.find((item) => item.id === id) ||
        state.queue.find((item) => item.id === id) ||
        state.cloudSongs.find((item) => item.id === id) ||
        (state.current?.id === id ? state.current : null);
      if (song) {
        const rect = songMore.getBoundingClientRect();
        showSongContextMenu(song, rect.right - 8, rect.bottom + 6);
      }
      return;
    }

    const playNextBtn = event.target.closest("[data-play-next]");
    if (playNextBtn) {
      const id = playNextBtn.dataset.playNext;
      const song =
        state.pageSongs.find((item) => item.id === id) ||
        state.queue.find((item) => item.id === id) ||
        state.cloudSongs.find((item) => item.id === id);
      if (song) insertPlayNext(song);
      return;
    }

    const applyPlaylistEdit = event.target.closest("[data-playlist-edit]");
    if (applyPlaylistEdit) {
      openPlaylistModal(state.playlistData || null);
      return;
    }

    const deletePlaylistBtn = event.target.closest("[data-playlist-delete]");
    if (deletePlaylistBtn) {
      deleteCurrentPlaylist();
      return;
    }

    const playlistSelectAll = event.target.closest("[data-playlist-select-all]");
    if (playlistSelectAll) {
      const allSelected =
        state.playlistSelected.size === state.playlistSongs.length &&
        state.playlistSongs.length > 0;
      state.playlistSelected = allSelected
        ? new Set()
        : new Set(state.playlistSongs.map((song) => String(song.id)));
      renderPlaylistPage(state.playlistData, state.playlistSongs);
      return;
    }

    const playlistBatchAdd = event.target.closest("[data-playlist-batch-add]");
    if (playlistBatchAdd) {
      const ids = [...state.playlistSelected];
      if (!ids.length) {
        showToast("请先选择歌曲");
        return;
      }
      const song =
        state.playlistSongs.find((item) => String(item.id) === ids[0]) || null;
      if (!song) return;
      openAddToPlaylist(song, ids);
      return;
    }

    const playlistBatchRemove = event.target.closest("[data-playlist-batch-remove]");
    if (playlistBatchRemove) {
      batchRemovePlaylistTracks();
      return;
    }

    const playlistBatchParse = event.target.closest("[data-playlist-batch-parse]");
    if (playlistBatchParse) {
      runPlaylistBatchDownload();
      return;
    }

    const playlistShare = event.target.closest("[data-playlist-share]");
    if (playlistShare && state.playlistData) {
      copyText(
        `https://music.163.com/#/playlist?id=${encodeURIComponent(state.playlistData.id)}`,
        "歌单分享链接已复制"
      );
      return;
    }

    const playlistRefresh = event.target.closest("[data-playlist-refresh]");
    if (playlistRefresh) {
      loadMorePlaylistPage(true);
      showToast("正在刷新歌单…");
      return;
    }

    const loadMoreSearch = event.target.closest("[data-load-more-search]");
    if (loadMoreSearch) {
      loadMoreSearchPage();
      return;
    }

    const loadMorePlaylist = event.target.closest("[data-load-more-playlist]");
    if (loadMorePlaylist) {
      loadMorePlaylistPage();
      return;
    }

    const loadMoreCloud = event.target.closest("[data-load-more-cloud]");
    if (loadMoreCloud) {
      loadCloudPage(true);
      return;
    }

    const loadMoreLiked = event.target.closest("[data-load-more-liked]");
    if (loadMoreLiked) {
      loadMoreLikedSongs(loadMoreLiked);
      return;
    }

    const cloudDownload = event.target.closest("[data-cloud-download]");
    if (cloudDownload) {
      const id = cloudDownload.dataset.cloudDownload;
      (async () => {
        try {
          const data = await api(`/api/cloud/url?id=${encodeURIComponent(id)}`);
          const song = state.cloudSongs.find((item) => String(item.id) === String(id));
          await saveDirectAudio(
            data.url,
            downloadFilename(song, "exhigh", data.type || "", data.url)
          );
          showToast("云盘歌曲下载已开始");
        } catch (error) {
          showToast(error?.message || "云盘直链解析失败");
        }
      })();
      return;
    }

    const cloudMatchId = event.target.closest("[data-cloud-match-id]");
    if (cloudMatchId) {
      openCloudMatchDialog(Number(cloudMatchId.dataset.cloudMatchId));
      return;
    }

    const cloudSearchClear = event.target.closest("[data-cloud-search-clear]");
    if (cloudSearchClear) {
      state.cloudQuery = "";
      loadCloudPage(false);
      return;
    }

    const profileEditBtn = event.target.closest("[data-profile-edit]");
    if (profileEditBtn) {
      openProfileEdit();
      return;
    }

    const avatarPick = event.target.closest("[data-avatar-pick]");
    if (avatarPick) {
      $("profileAvatarFile")?.click();
      return;
    }

    const parseLevel = event.target.closest("[data-parse-level]");
    if (parseLevel) {
      state.parseLevel = parseLevel.dataset.parseLevel;
      writePref("sy-parse-level", state.parseLevel);
      renderParsePage();
      return;
    }

    const parseDownloadAll = event.target.closest("[data-parse-download-all]");
    if (parseDownloadAll) {
      downloadAllPlaylistSongs(parseDownloadAll);
      return;
    }

    const parseBatchDownload = event.target.closest("[data-parse-batch-download]");
    if (parseBatchDownload) {
      runPlaylistBatchDownload();
      return;
    }

    const parseSelectAll = event.target.closest("[data-parse-select-all]");
    if (parseSelectAll) {
      const songs = state.parsePlaylistResult?.songs || [];
      const all = state.parseSelected.size === songs.length && songs.length > 0;
      state.parseSelected = all
        ? new Set()
        : new Set(songs.map((song) => String(song.id)));
      const container = $("parsePlaylistResult");
      if (container) {
        container.innerHTML = renderParsePlaylistResult(state.parsePlaylistResult);
      }
      return;
    }

    const loadMoreParse = event.target.closest("[data-load-more-parse]");
    if (loadMoreParse) {
      loadMoreParsePlaylist();
      return;
    }

    const loadArtistSongs = event.target.closest("[data-load-artist-songs]");
    if (loadArtistSongs) {
      loadMoreArtistSongs(loadArtistSongs);
      return;
    }

    const fmRefresh = event.target.closest("[data-fm-refresh]");
    if (fmRefresh) {
      loadFmPage(true);
      return;
    }

    const heartStart = event.target.closest("[data-heart-start]");
    if (heartStart) {
      startHeartMode();
      return;
    }

    const apiSelect = event.target.closest("[data-api-path]");
    if (apiSelect) {
      state.apiSelected = (state.apiCatalog || []).find(
        (item) => `${item.method} ${item.path}` === apiSelect.dataset.apiPath
      ) || null;
      state.apiResult = null;
      renderApiConsole();
      return;
    }

    const apiCategory = event.target.closest("[data-api-category]");
    if (apiCategory) {
      state.apiCategory = apiCategory.dataset.apiCategory;
      renderApiConsole();
      return;
    }

    const apiRun = event.target.closest("[data-api-run]");
    if (apiRun) {
      runApiConsole();
      return;
    }

    const copyApiPath = event.target.closest("[data-copy-api-path]");
    if (copyApiPath) {
      if (state.apiSelected) {
        copyText(`${state.apiSelected.method} ${state.apiSelected.path}`, "接口路径已复制");
      }
      return;
    }

    const back = event.target.closest("[data-back]");
    if (back) {
      history.back();
      return;
    }

    const row = event.target.closest(".song-row[data-index]");
    if (row && !event.target.closest("input, button, a, select, textarea, label")) {
      playIndex(Number(row.dataset.index));
    }
  }

  /* ---------------- renderers ---------------- */

  function renderLoading() {
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="loading-state"><span class="spinner"></span><span>正在加载音乐…</span></div>
      </div>`;
  }

  function renderError(message) {
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="empty-state">
          <span class="empty-icon">${icon("alert")}</span>
          <h2>加载失败</h2>
          <p>${esc(message)}</p>
          <button class="primary-button" data-retry type="button">${icon("refresh")}重试</button>
        </div>
      </div>`;
  }

  function renderLoginPrompt(title, copy) {
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="empty-state">
          <span class="empty-icon">${icon("login")}</span>
          <h2>${esc(title)}</h2>
          <p>${esc(copy)}</p>
          <button class="primary-button" data-open-login type="button">${icon("login")}登录网易云</button>
        </div>
      </div>`;
  }

  function renderHome(data) {
    const hour = new Date().getHours();
    const greeting = hour < 6 ? "夜深了" : hour < 12 ? "早上好" : hour < 18 ? "下午好" : "晚上好";
    const date = new Intl.DateTimeFormat("zh-CN", {
      month: "long",
      day: "numeric",
      weekday: "long"
    }).format(new Date());
    const playlists = data.playlists || [];
    const newSongs = data.newSongs || [];
    const spotlight = playlists[0] || null;
    const today = new Date().getDate();

    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div>
            <p class="eyebrow">FOR YOU / DAILY MIX</p>
            <h1>${greeting}</h1>
            <p class="sub">${date} · 今天想听点什么？</p>
          </div>
          <span class="date-chip">${date}</span>
        </div>

        <div class="home-feature-grid">
          <div class="feature-stack">
            <button class="feature-card" data-nav="daily" type="button">
              <span class="feature-icon">${String(today).padStart(2, "0")}</span>
              <span class="feature-copy"><strong>每日推荐</strong><p>根据你的音乐口味生成，每天更新</p></span>
            </button>
            <button class="feature-card" data-nav="liked" type="button">
              <span class="feature-icon">${icon("heart")}</span>
              <span class="feature-copy"><strong>喜欢的音乐</strong><p>${state.user ? "回到你收藏的旋律" : "登录后查看你收藏的歌曲"}</p></span>
            </button>
          </div>
          ${
            spotlight
              ? `<button class="feature-spotlight" data-playlist="${esc(spotlight.id)}" type="button">
                  <img src="${esc(imgUrl(spotlight.cover, 500))}" alt="" />
                  <span class="feature-spotlight-copy">
                    <span>FEATURED PLAYLIST</span>
                    <strong>${esc(spotlight.name)}</strong>
                    <p>${esc(spotlight.creator)} · ${formatCount(spotlight.playCount)} 次播放</p>
                  </span>
                </button>`
              : `<div class="feature-spotlight"><span class="feature-spotlight-copy"><span>FEATURED</span><strong>发现你的下一首歌</strong><p>从搜索开始</p></span></div>`
          }
        </div>

        <div class="section-head">
          <div><h2>推荐歌单</h2><p>根据口味挑选的今日歌单</p></div>
          <button class="section-more" data-nav="discover" type="button">发现更多</button>
        </div>
        ${renderPlaylistGrid(playlists, 10)}

        <div class="section-head">
          <div><h2>新歌速递</h2><p>刚刚上新的声音</p></div>
          <button class="section-more" data-nav="discover" type="button">查看全部</button>
        </div>
        ${renderSongTable(newSongs)}
      </div>`;
  }

  function renderDiscover(home, charts) {
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">DISCOVER / EXPLORE</p><h1>发现音乐</h1><p class="sub">从歌单、排行榜、新歌、新专辑和歌手里找到下一首单曲循环</p></div>
          <button class="primary-button" data-nav="fm" type="button">${icon("spark")}开始私人漫游</button>
        </div>
        <div class="section-head"><div><h2>推荐歌单</h2><p>编辑挑选的今日歌单</p></div><button class="section-more" data-nav="search" type="button">搜索歌单</button></div>
        ${renderPlaylistGrid(home.playlists || [], 10)}
        <div class="section-head"><div><h2>排行榜</h2><p>正在流行的声音</p></div><button class="section-more" data-nav="toplist" type="button">全部榜单</button></div>
        ${renderChartGrid((charts || []).slice(0, 3))}
        <div class="section-head"><div><h2>新歌速递</h2><p>最近上新的歌曲</p></div></div>
        ${renderSongTable(home.newSongs || [])}
        ${
          home.albums?.length
            ? `<div class="section-head"><div><h2>新碟上架</h2><p>刚刚发行的专辑</p></div><button class="section-more" data-nav="search" type="button">搜索专辑</button></div>${renderAlbumGrid(home.albums.slice(0, 10))}`
            : ""
        }
        ${
          home.artists?.length
            ? `<div class="section-head"><div><h2>热门歌手</h2><p>正在被更多人听见</p></div></div>${renderArtistGrid(home.artists.slice(0, 10))}`
            : ""
        }
        ${
          home.mvs?.length
            ? `<div class="section-head"><div><h2>推荐 MV</h2><p>用画面听歌</p></div><button class="section-more" data-nav="search" type="button">搜索 MV</button></div>${renderMvGrid(home.mvs.slice(0, 8))}`
            : ""
        }
      </div>`;
  }

  function renderToplist(items) {
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">CHARTS / TRENDING</p><h1>排行榜</h1><p class="sub">网易云音乐实时榜单</p></div>
        </div>
        <div class="chart-grid">${items.map(renderChartCard).join("")}</div>
      </div>`;
  }

  function renderPlaylistPage(playlist, songs) {
    const selectedCount = state.playlistSelected.size;
    const isMine = Boolean(playlist.isMine);
    const canEdit = Boolean(playlist.canEdit);
    const allSelected =
      songs.length > 0 && selectedCount === songs.length;
    els.page.innerHTML = `
      <div class="page-inner">
        ${renderDetailHeader({
          eyebrow: "PLAYLIST",
          title: playlist.name,
          cover: playlist.cover,
          meta: `${playlist.creator} · ${formatCount(playlist.playCount)} 次播放 · ${playlist.trackCount || songs.length} 首`,
          description: playlist.description,
          playlistId: playlist.id,
          parsePlaylistId: playlist.id,
          collectPlaylistId: playlist.isMine ? "" : playlist.id,
          collected: playlist.subscribed
        })}
        ${playlist.tags?.length ? `<div class="playlist-tags">${playlist.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>` : ""}
        <div class="playlist-owner-actions">
          ${canEdit ? `<button class="ghost-button" data-playlist-edit type="button">${icon("settings")}编辑歌单信息</button>` : ""}
          ${canEdit ? `<button class="ghost-button danger" data-playlist-delete type="button">${icon("trash")}删除歌单</button>` : ""}
          <button class="ghost-button" data-playlist-batch-parse type="button">${icon("download")}批量下载选中</button>
          <button class="ghost-button" data-playlist-select-all type="button">${allSelected ? "取消全选" : "全选"}</button>
          <button class="ghost-button" data-playlist-share type="button">${icon("link")}复制分享链接</button>
          <button class="ghost-button" data-playlist-refresh type="button">${icon("refresh")}刷新</button>
          <span class="playlist-selected-count">已选 ${selectedCount} 首</span>
        </div>
        ${
          selectedCount
            ? `<div class="playlist-batch-bar">
                <span>已选择 ${selectedCount} 首</span>
                <button class="ghost-button" data-playlist-batch-add type="button">${icon("plus")}加入其他歌单</button>
                ${canEdit ? `<button class="ghost-button danger" data-playlist-batch-remove type="button">${icon("trash")}从歌单移除</button>` : ""}
                <button class="primary-button" data-playlist-batch-parse type="button">${icon("download")}下载</button>
              </div>`
            : `<div class="playlist-batch-bar" hidden>
                <span>已选择 0 首</span>
                <button class="ghost-button" data-playlist-batch-add type="button">${icon("plus")}加入其他歌单</button>
                ${canEdit ? `<button class="ghost-button danger" data-playlist-batch-remove type="button">${icon("trash")}从歌单移除</button>` : ""}
                <button class="primary-button" data-playlist-batch-parse type="button">${icon("download")}下载</button>
              </div>`
        }
        ${renderSongTable(songs, { selectable: true })}
        ${
          state.playlistHasMore
            ? `<div class="load-more-wrap"><button class="load-more-button" data-load-more-playlist type="button">加载更多歌曲 · 已显示 ${songs.length} / ${playlist.trackCount || songs.length}</button></div>`
            : `<p class="list-end">已加载全部 ${songs.length} 首歌曲</p>`
        }
      </div>`;
  }

  async function loadMorePlaylistPage(reload = false) {
    if (state.playlistLoading || !state.playlistData) return;
    state.playlistLoading = true;
    const previousOffset = reload ? 0 : state.playlistOffset;
    try {
      const offset = previousOffset;
      const data = await api(
        `/api/playlist?id=${encodeURIComponent(state.playlistData.id)}&limit=100&offset=${offset}`
      );
      const incoming = data.songs || [];
      state.playlistData = data.playlist;
      state.playlistSongs = reload
        ? incoming
        : [...state.playlistSongs, ...incoming.filter((song) => !state.playlistSongs.some((item) => item.id === song.id))];
      if (reload) {
        const ids = new Set(incoming.map((song) => String(song.id)));
        state.playlistSelected = new Set(
          [...state.playlistSelected].filter((id) => ids.has(id))
        );
      }
      state.playlistOffset = Number(data.nextOffset ?? (offset + incoming.length));
      state.playlistHasMore = Boolean(data.hasMore);
      state.pageSongs = state.playlistSongs;
      renderPlaylistPage(state.playlistData, state.playlistSongs);
    } catch (error) {
      showToast(error?.message || "加载更多失败");
    } finally {
      state.playlistLoading = false;
    }
  }

  async function deleteCurrentPlaylist() {
    const playlist = state.playlistData;
    if (!playlist?.id || !playlist.isMine) {
      showToast("只有自己的歌单可以删除");
      return;
    }
    if (!window.confirm(`删除歌单「${playlist.name}」？此操作不可撤销。`)) return;
    try {
      await postJson("/api/playlist/delete", { id: playlist.id });
      showToast("歌单已删除");
      state.playlistData = null;
      state.playlistSongs = [];
      navigate("favorites");
    } catch (error) {
      showToast(error?.message || "删除失败");
    }
  }

  async function batchRemovePlaylistTracks() {
    const ids = [...state.playlistSelected];
    if (!ids.length) {
      showToast("请先选择歌曲");
      return;
    }
    if (!window.confirm(`从歌单移除 ${ids.length} 首歌曲？`)) return;
    try {
      await postJson("/api/playlist/tracks", {
        op: "del",
        pid: state.playlistData.id,
        ids
      });
      state.playlistSongs = state.playlistSongs.filter(
        (song) => !state.playlistSelected.has(String(song.id))
      );
      state.playlistSelected.clear();
      state.pageSongs = state.playlistSongs;
      renderPlaylistPage(state.playlistData, state.playlistSongs);
      showToast("已移除所选歌曲");
    } catch (error) {
      showToast(error?.message || "移除失败");
    }
  }

  function renderArtistPage(artist, songs, extra = {}) {
    state.artistCurrent = artist;
    state.artistSongs = songs.slice();
    state.artistExtra = extra;
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="detail-header">
          <div class="detail-cover" style="border-radius:50%"><img src="${esc(imgUrl(artist.cover, 400))}" alt="" /></div>
          <div class="detail-copy">
            <p class="eyebrow">ARTIST</p>
            <h1>${esc(artist.name)}</h1>
            <div class="detail-meta"><span>${formatCount(artist.fansCount)} 位粉丝</span>${artist.alias?.length ? `<span class="dot"></span><span>${esc(artist.alias.join(" / "))}</span>` : ""}</div>
            <p class="detail-desc">${esc(artist.briefDesc || "网易云音乐歌手")}</p>
            <div class="detail-actions">
              <button class="primary-button" data-play-all type="button">${icon("play")}播放全部</button>
              <button class="ghost-button" data-play-shuffle type="button">随机播放</button>
              <button class="ghost-button collect-button ${artist.followed ? "active" : ""}" data-collect-artist="${esc(artist.id)}" type="button">${icon("star")}${artist.followed ? "已关注" : "收藏歌手"}</button>
            </div>
          </div>
        </div>
        <div class="section-head"><div><h2>热门歌曲</h2><p>${songs.length} 首</p></div></div>
        ${renderSongTable(songs)}
        ${
          songs.length >= 50
            ? `<div class="load-more-wrap"><button class="load-more-button" data-load-artist-songs type="button">加载更多歌曲</button></div>`
            : ""
        }
        ${
          extra.albums?.length
            ? `<div class="section-head"><div><h2>专辑</h2><p>${extra.albums.length} 张</p></div></div>${renderAlbumGrid(extra.albums)}`
            : ""
        }
        ${
          extra.mvs?.length
            ? `<div class="section-head"><div><h2>MV</h2><p>${extra.mvs.length} 个</p></div></div>${renderMvGrid(extra.mvs)}`
            : ""
        }
      </div>`;
  }

  async function loadMoreArtistSongs(button) {
    if (!state.artistCurrent?.id) return;
    button.disabled = true;
    button.textContent = "加载中…";
    try {
      const data = await api(
        `/api/artist/songs?id=${encodeURIComponent(state.artistCurrent.id)}&limit=100&offset=${state.artistSongs.length}`
      );
      const existing = new Set(state.artistSongs.map((song) => song.id));
      state.artistSongs = [
        ...state.artistSongs,
        ...(data.songs || []).filter((song) => !existing.has(song.id))
      ];
      state.pageSongs = state.artistSongs;
      renderArtistPage(state.artistCurrent, state.artistSongs, state.artistExtra || {});
    } catch (error) {
      showToast(error?.message || "加载更多失败");
      button.disabled = false;
      button.textContent = "加载更多歌曲";
    }
  }

  function renderAlbumPage(album, songs) {
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="detail-header">
          <div class="detail-cover"><img src="${esc(imgUrl(album.cover, 500))}" alt="" /></div>
          <div class="detail-copy">
            <p class="eyebrow">ALBUM</p>
            <h1>${esc(album.name)}</h1>
            <div class="detail-meta"><span>${esc(album.artist)}</span><span class="dot"></span><span>${songs.length} 首</span>${album.company ? `<span class="dot"></span><span>${esc(album.company)}</span>` : ""}</div>
            <div class="detail-actions">
              <button class="primary-button" data-play-all type="button">${icon("play")}播放全部</button>
              <button class="ghost-button" data-play-shuffle type="button">随机播放</button>
              ${album.artistId ? `<button class="ghost-button" data-artist="${esc(album.artistId)}" type="button">${icon("user")}歌手</button>` : ""}
            </div>
          </div>
        </div>
        ${renderSongTable(songs)}
      </div>`;
  }


  function renderCollectionPage({ eyebrow, title, subtitle, cover, songs, playlist, hasMore, loadMoreType }) {
    els.page.innerHTML = `
      <div class="page-inner">
        ${renderDetailHeader({
          eyebrow,
          title,
          cover,
          meta: subtitle,
          description: playlist?.description || "",
          playlistId: playlist?.id || ""
        })}
        ${renderSongTable(songs)}
        ${
          hasMore
            ? `<div class="load-more-wrap"><button class="load-more-button" data-load-more-${loadMoreType || "collection"} type="button">加载更多歌曲</button></div>`
            : songs.length
              ? '<p class="list-end">已加载全部歌曲</p>'
              : ""
        }
      </div>`;
  }

  async function loadMoreLikedSongs(button) {
    if (!state.likedHasMore) return;
    button.disabled = true;
    button.textContent = "加载中…";
    try {
      const data = await api(
        `/api/liked?limit=200&offset=${state.likedOffset}`
      );
      const existing = new Set(state.likedSongs.map((song) => song.id));
      state.likedSongs = [
        ...state.likedSongs,
        ...(data.songs || []).filter((song) => !existing.has(song.id))
      ];
      state.likedOffset = state.likedSongs.length;
      state.likedHasMore = Boolean(data.hasMore);
      state.likedTotal = Number(data.total || state.likedSongs.length);
      state.pageSongs = state.likedSongs;
      for (const song of state.likedSongs) state.likedIds.add(song.id);
      renderCollectionPage({
        eyebrow: "MY FAVORITES",
        title: "喜欢的音乐",
        subtitle: `${state.likedTotal} 首歌曲`,
        cover: state.likedPlaylist?.cover || state.likedSongs[0]?.cover || "",
        songs: state.likedSongs,
        playlist: state.likedPlaylist,
        hasMore: state.likedHasMore,
        loadMoreType: "liked"
      });
    } catch (error) {
      showToast(error?.message || "加载更多失败");
      button.disabled = false;
      button.textContent = "加载更多歌曲";
    }
  }

  function renderRecentPage() {
    const songs = getRecent();
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">HISTORY / RECENT</p><h1>最近播放</h1><p class="sub">保存在本机浏览器中的播放记录</p></div>
        </div>
        ${songs.length ? renderSongTable(songs) : renderInlineEmpty("还没有播放记录", "播放过的歌曲会出现在这里。")}
      </div>`;
  }

  function renderProfilePage(data, playlists, options = {}) {
    const mine = options.mine === true;
    state.profileIsMine = mine;
    state.favoritesPlaylists = playlists || [];
    state.profileData = data;
    const profile = data.profile || {};
    const sub = data.subcount || {};
    const detail = data.detail || {};
    const tab = state.profileTab || "overview";
    const level = profile.level || detail.level || 0;
    const listenSongs = profile.listenSongs || detail.listenSongs || 0;
    const tabContent =
      tab === "playlists"
        ? `<div class="section-head"><div><h2>${mine ? "我的歌单" : "TA 的歌单"}</h2><p>创建和收藏的歌单</p></div>${mine ? `<button class="section-more" data-create-playlist type="button">+ 新建歌单</button>` : ""}</div>${renderOwnPlaylistList(playlists, mine)}`
        : !mine
          ? `<div class="section-head"><div><h2>TA 的歌单</h2><p>公开歌单</p></div></div>${renderOwnPlaylistList(playlists, false)}`
          : tab === "favorites"
            ? `<div class="center-grid">
                <button class="center-card" data-nav="favorites" type="button"><span>${icon("star")}</span><strong>我的收藏</strong><small>${formatCount(sub.subPlaylistCount || 0)} 个歌单 · ${formatCount(sub.artistCount || 0)} 位歌手</small></button>
                <button class="center-card" data-nav="liked" type="button"><span>${icon("heart")}</span><strong>喜欢的音乐</strong><small>收藏的单曲</small></button>
                <button class="center-card" data-nav="recent" type="button"><span>${icon("clock")}</span><strong>最近播放</strong><small>本机播放记录</small></button>
              </div>`
            : tab === "account"
              ? `<div class="settings-grid">
                  <section class="setting-card">
                    <h3>账号</h3>
                    <p>当前登录：${esc(profile.nickname || "网易云用户")}</p>
                    <div class="setting-row"><span>用户 ID</span><code>${esc(profile.userId || "")}</code></div>
                    <div class="setting-row"><span>Cookie 保存</span><span>${state.rememberLogin ? "30 天" : "本次会话"}</span></div>
                    <div class="setting-row"><span>切换账号</span><button class="ghost-button" data-switch-account type="button">切换</button></div>
                    <div class="setting-row"><span>退出登录</span><button class="ghost-button" data-settings-logout type="button">退出</button></div>
                  </section>
                  <section class="setting-card">
                    <h3>更多</h3>
                    <p>管理播放、外观与安装。</p>
                    <div class="setting-row"><span>设置</span><button class="ghost-button" data-nav="settings" type="button">打开设置</button></div>
                    <div class="setting-row"><span>播放队列</span><button class="ghost-button" data-nav="queue" type="button">查看队列</button></div>
                  </section>
                </div>`
              : `<div class="center-grid">
                  <button class="center-card" data-nav="favorites" type="button"><span>${icon("star")}</span><strong>我的收藏</strong><small>${formatCount(sub.subPlaylistCount || 0)} 个歌单 · ${formatCount(sub.artistCount || 0)} 位歌手</small></button>
                  <button class="center-card" data-nav="liked" type="button"><span>${icon("heart")}</span><strong>喜欢的音乐</strong><small>收藏的单曲</small></button>
                  <button class="center-card" data-nav="cloud" type="button"><span>${icon("cloud")}</span><strong>音乐云盘</strong><small>上传与转存</small></button>
                  <button class="center-card" data-nav="queue" type="button"><span>${icon("list")}</span><strong>播放队列</strong><small>${state.queue.length} 首待播放</small></button>
                  <button class="center-card" data-nav="settings" type="button"><span>${icon("settings")}</span><strong>设置</strong><small>主题、音质、PWA</small></button>
                </div>
                <div class="section-head"><div><h2>最近播放</h2><p>继续上次的音乐</p></div><button class="section-more" data-nav="recent" type="button">全部记录</button></div>
                ${renderRecentPreview()}`;

    els.page.innerHTML = `
      <div class="page-inner">
        <div class="profile-hero" style="${profile.backgroundUrl ? `--profile-bg:url('${esc(profile.backgroundUrl)}')` : ""}">
          <div class="profile-hero-bg"></div>
          <span class="profile-avatar">
            <img src="${esc(imgUrl(profile.avatarUrl, 240))}" alt="" />
            ${mine ? `<button class="avatar-edit" data-avatar-pick type="button" title="更换头像">${icon("plus")}</button>` : ""}
          </span>
          <div class="profile-copy">
            <p class="eyebrow">${mine ? "PERSONAL CENTER" : "USER PROFILE"}</p>
            <h1>${esc(profile.nickname || "网易云用户")}</h1>
            <p>${esc(profile.signature || "用音乐记录此刻。")}</p>
            <div class="profile-stats">
              <span><strong>Lv.${level || "—"}</strong>等级</span>
              <span><strong>${formatCount(listenSongs)}</strong>听歌</span>
              <span><strong>${formatCount(profile.follows || 0)}</strong>关注</span>
              <span><strong>${formatCount(profile.followeds || 0)}</strong>粉丝</span>
              <span><strong>${formatCount(playlists.length)}</strong>歌单</span>
            </div>
            <div class="profile-links">
              ${mine
                ? `<button data-profile-edit type="button">${icon("settings")}编辑资料</button>
                   <button data-nav="favorites" type="button">${icon("star")}我的收藏</button>
                   <button data-nav="cloud" type="button">${icon("cloud")}音乐云盘</button>
                   <button data-nav="settings" type="button">${icon("settings")}设置</button>`
                : `<button data-nav="profile" type="button">${icon("user")}我的主页</button>`}
            </div>
          </div>
        </div>
        ${mine ? `<input id="profileAvatarFile" type="file" accept="image/*" hidden />` : ""}

        <div class="profile-tabs">
          <button class="${tab === "overview" ? "active" : ""}" data-profile-tab="overview" type="button">概览</button>
          <button class="${tab === "playlists" ? "active" : ""}" data-profile-tab="playlists" type="button">${mine ? "我的歌单" : "TA 的歌单"}</button>
          ${mine ? `<button class="${tab === "favorites" ? "active" : ""}" data-profile-tab="favorites" type="button">收藏</button>` : ""}
          ${mine ? `<button class="${tab === "account" ? "active" : ""}" data-profile-tab="account" type="button">账号</button>` : ""}
        </div>
        ${tabContent}
      </div>`;

    if (mine) {
      const fileInput = $("profileAvatarFile");
      if (fileInput) {
        fileInput.addEventListener("change", async () => {
          const file = fileInput.files?.[0];
          if (file) await uploadProfileAvatar(file);
          fileInput.value = "";
        });
      }
    }
  }

  async function uploadProfileAvatar(file) {
    const form = new FormData();
    form.append("imgFile", file);
    showToast("正在上传头像…");
    try {
      const response = await fetch("/api/user/avatar", {
        method: "POST",
        body: form
      });
      const data = await response.json();
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || "头像上传失败");
      }
      showToast("头像已更新");
      await refreshProfileSummary();
      route();
    } catch (error) {
      showToast(error?.message || "头像上传失败");
    }
  }

  function openProfileEdit() {
    const profile = state.profileData?.profile || state.user || {};
    openAppModal("profileEdit");
    $("profileNicknameInput").value = profile.nickname || "";
    $("profileSignatureInput").value = profile.signature || "";
    $("profileGenderInput").value = String(profile.gender || 0);
    const birthday = Number(profile.birthday || 0);
    const date = birthday
      ? new Date(birthday).toISOString().slice(0, 10)
      : "";
    $("profileBirthdayInput").value = date;
  }

  async function refreshProfileSummary() {
    if (!state.user) return;
    const epoch = state.authEpoch;
    try {
      const data = await api("/api/user");
      if (epoch !== state.authEpoch || !state.user || !data.profile) return;
      state.user = data.profile;
      syncAuthUI();
    } catch {
      /* keep the current profile */
    }
  }

  async function onSubmitProfileEdit(event) {
    event.preventDefault();
    const nickname = $("profileNicknameInput").value.trim();
    if (!nickname) {
      showToast("昵称不能为空");
      return;
    }
    const birthdayValue = $("profileBirthdayInput").value;
    const payload = {
      nickname,
      signature: $("profileSignatureInput").value.trim(),
      gender: Number($("profileGenderInput").value)
    };
    if (birthdayValue) payload.birthday = new Date(`${birthdayValue}T12:00:00`).getTime();
    const button = event.target.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await postJson("/api/user/update", payload);
      showToast("个人资料已更新");
      closeAppModal("profileEdit");
      await refreshProfileSummary();
      route();
    } catch (error) {
      showToast(error?.message || "资料更新失败");
    } finally {
      button.disabled = false;
    }
  }

  function renderRecentPreview() {
    const recent = getRecent().slice(0, 6);
    if (!recent.length) {
      return renderInlineEmpty("还没有播放记录", "播放过的歌曲会出现在这里。");
    }
    return `<div class="center-recent-list">${recent
      .map(
        (song, index) => `
        <button class="center-recent-row" data-recent-play="${index}" type="button">
          <span class="parse-track-cover"><img src="${esc(imgUrl(song.cover, 80))}" alt="" loading="lazy" /></span>
          <span class="parse-track-copy"><strong>${esc(song.name)}</strong><small>${esc(song.artistText)}</small></span>
          <span>${formatTime((song.duration || 0) / 1000)}</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderOwnPlaylistList(items, mine = true) {
    if (!items.length) {
      return renderInlineEmpty("还没有歌单", "创建第一个歌单，把喜欢的歌收进去。");
    }
    return `<div class="own-playlist-list">${items
      .map(
        (playlist) => `
        <div class="own-playlist-row">
          <img src="${esc(imgUrl(playlist.cover, 80))}" alt="" loading="lazy" />
          <span class="own-playlist-copy"><strong>${esc(playlist.name)}</strong><small>${playlist.trackCount || 0} 首 · ${formatCount(playlist.playCount || 0)} 次播放</small></span>
          <button class="cloud-action" data-playlist="${esc(playlist.id)}" type="button">打开</button>
          ${mine ? `<button class="cloud-action" data-edit-playlist="${esc(playlist.id)}" type="button">编辑</button>` : ""}
        </div>`
      )
      .join("")}</div>`;
  }

  function renderFavoritesPage(playlists, artists) {
    const tab = state.favoritesTab;
    const content =
      tab === "artists"
        ? artists.length
          ? renderArtistGrid(artists)
          : renderInlineEmpty("还没有收藏歌手", "在歌手页点击收藏，就会出现在这里。")
        : playlists.length
          ? renderPlaylistGrid(playlists, 50)
          : renderInlineEmpty("还没有收藏歌单", "去发现页收藏喜欢的歌单。");
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">COLLECTION</p><h1>我的收藏</h1><p class="sub">收藏的歌单和歌手</p></div>
          <button class="primary-button" data-create-playlist type="button">${icon("plus")}新建歌单</button>
        </div>
        <div class="favorites-tabs">
          <button class="${tab === "playlists" ? "active" : ""}" data-favorites-tab="playlists" type="button">收藏歌单</button>
          <button class="${tab === "artists" ? "active" : ""}" data-favorites-tab="artists" type="button">关注歌手</button>
        </div>
        ${content}
      </div>`;
  }

  async function loadCloudPage(append = false) {
    if (!state.user) {
      renderLoginPrompt("登录后使用音乐云盘", "云盘支持上传、播放、下载、纠正与搜索。");
      return;
    }
    if (!append && !state.cloudSongs.length) {
      const cached = getCachedCloudSongs();
      if (cached.length) state.cloudSongs = cached;
    }
    state.cloudLoading = true;
    renderCloudPage();
    try {
      const offset = append ? state.cloudSongs.length : 0;
      const data = await api(
        `/api/cloud/songs?limit=100&offset=${offset}&q=${encodeURIComponent(state.cloudQuery || "")}`
      );
      const incoming = data.items || [];
      if (append) {
        const existing = new Set(state.cloudSongs.map((song) => song.id));
        state.cloudSongs = [
          ...state.cloudSongs,
          ...incoming.filter((song) => !existing.has(song.id))
        ];
      } else {
        state.cloudSongs = incoming;
      }
      state.cloudTotal = data.total || state.cloudSongs.length;
      state.cloudHasMore = Boolean(data.hasMore);
      state.pageSongs = state.cloudSongs;
      writeJsonPref("sy-cloud-cache", state.cloudSongs.slice(0, 300));
    } catch (error) {
      showToast(error?.message || "云盘加载失败");
    } finally {
      state.cloudLoading = false;
      if (state.route.name === "cloud") renderCloudPage();
    }
  }

  function renderCloudPage() {
    const items = state.cloudSongs || [];
    const totalSize = items.reduce((sum, song) => sum + (song.fileSize || 0), 0);
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head cloud-head">
          <div><p class="eyebrow">CLOUD MUSIC</p><h1>音乐云盘</h1><p class="sub">上传、播放、下载、纠正与搜索你的云盘歌曲</p></div>
          <span class="date-chip">${formatCount(state.cloudTotal || items.length)} 首 · ${formatBytes(totalSize)}</span>
        </div>
        <div class="cloud-toolbar">
          <label class="cloud-search">
            ${icon("search")}
            <input id="cloudSearchInput" type="search" value="${esc(state.cloudQuery || "")}" placeholder="搜索云盘歌曲、歌手、专辑或文件名" />
            ${state.cloudQuery ? `<button data-cloud-search-clear type="button" aria-label="清空">${icon("close")}</button>` : ""}
          </label>
          <button class="primary-button" id="cloudPickBtn" type="button">${icon("cloud")}上传音频</button>
          <button class="ghost-button" data-load-more-cloud type="button">${icon("refresh")}刷新</button>
          <input id="cloudFile" type="file" accept="audio/*,.flac,.mp3,.m4a,.wav" hidden />
          <span class="cloud-upload-progress" id="cloudUploadProgress"></span>
        </div>
        ${
          items.length
            ? `<div class="cloud-list">${items
                .map(
                  (song, index) => `
                  <div class="cloud-row">
                    <span class="parse-track-index">${index + 1}</span>
                    <span class="parse-track-cover"><img src="${esc(imgUrl(song.cover, 80))}" alt="" loading="lazy" /></span>
                    <span class="parse-track-copy">
                      <span class="song-name-line"><strong>${esc(song.name)}</strong>${songBadgeMarkup(song)}</span>
                      <small>${esc(song.artistText)}</small>
                    </span>
                    <span class="cloud-album parse-track-album">${esc(song.album || "云盘")}</span>
                    <span class="cloud-size parse-size">${song.fileSize ? formatBytes(song.fileSize) : "—"}</span>
                    <span class="cloud-actions">
                      <button class="cloud-action" data-cloud-play="${index}" type="button">播放</button>
                      <button class="cloud-action" data-cloud-download="${esc(song.id)}" type="button">下载</button>
                      <button class="cloud-action" data-cloud-match="${index}" type="button">纠正</button>
                      <button class="cloud-action danger" data-cloud-delete="${esc(song.id)}" type="button">删除</button>
                    </span>
                  </div>`
                )
                .join("")}</div>`
            : state.cloudLoading
              ? '<div class="loading-state"><span class="spinner"></span><span>云盘同步中，首次加载可能需要 20 秒…</span></div>'
              : state.cloudQuery
                ? renderInlineEmpty("没有找到云盘歌曲", `没有匹配「${state.cloudQuery}」的歌曲，试试其他关键词。`)
                : renderInlineEmpty("云盘还是空的", "上传第一首歌曲，或从音质解析页一键转存。")
        }
        ${
          state.cloudHasMore
            ? `<div class="load-more-wrap"><button class="load-more-button" data-load-more-cloud type="button" ${state.cloudLoading ? "disabled" : ""}>${state.cloudLoading ? "加载中…" : "加载更多云盘歌曲"}</button></div>`
            : items.length
              ? '<p class="list-end">已显示全部云盘歌曲</p>'
              : ""
        }
      </div>`;
  }

  function openCloudMatchDialog(index) {
    const song = state.cloudSongs[index];
    if (!song) return;
    const body = $("cloudMatchBody");
    body.innerHTML = `
      <div class="cloud-match-current">
        <img src="${esc(imgUrl(song.cover, 80))}" alt="" />
        <div><strong>${esc(song.name)}</strong><span>${esc(song.artistText)} · ${esc(song.album || "云盘")}</span><small>云盘歌曲 ID：${esc(song.songId || song.id)}</small></div>
      </div>
      <div class="cloud-match-form">
        <label class="field"><span>目标歌曲 ID</span>
          <div class="cloud-match-target-row">
            <input id="cloudMatchTarget" type="text" inputmode="numeric" placeholder="填写正确的网易云歌曲 ID，例如 108485" value="" />
            <button class="ghost-button" id="cloudMatchLookup" type="button">查询</button>
          </div>
        </label>
        <div class="cloud-match-preview" id="cloudMatchPreview"><p class="muted-copy">填写 ID 后点击查询，可先确认歌曲信息再纠正。</p></div>
        <div class="cloud-match-search">
          <input id="cloudMatchSearch" type="search" placeholder="或者搜索正确的歌曲，例如：孤勇者 陈奕迅" />
          <button class="ghost-button" id="cloudMatchSearchBtn" type="button">搜索</button>
        </div>
        <div class="cloud-match-results" id="cloudMatchResults"><p class="muted-copy">搜索后点击结果即可填入歌曲 ID</p></div>
        <p class="cloud-match-message" id="cloudMatchMessage" hidden></p>
        <button class="primary-button" id="cloudMatchConfirm" type="button">${icon("check")}确认纠正</button>
      </div>`;
    openAppModal("cloudMatch");
    const target = $("cloudMatchTarget");
    const searchInput = $("cloudMatchSearch");
    const results = $("cloudMatchResults");
    const preview = $("cloudMatchPreview");
    const message = $("cloudMatchMessage");
    let targetInfo = null;
    let duplicate = false;

    function showMessage(text, tone = "error") {
      if (!message) return;
      message.hidden = false;
      message.className = `cloud-match-message ${tone}`;
      message.textContent = text;
    }

    function hideMessage() {
      if (!message) return;
      message.hidden = true;
      message.textContent = "";
    }

    async function lookupTarget() {
      const id = target.value.trim();
      if (!/^\d{1,20}$/.test(id)) {
        showMessage("请输入正确的数字歌曲 ID");
        return;
      }
      hideMessage();
      duplicate = false;
      targetInfo = null;
      preview.innerHTML = '<div class="parse-loading" style="border:0"><span class="spinner"></span><span>正在查询歌曲…</span></div>';
      try {
        const data = await api(`/api/song?id=${encodeURIComponent(id)}&level=standard`);
        const info = data.song || {};
        targetInfo = info;
        const cloudCheck = await api(
          `/api/cloud/detail?ids=${encodeURIComponent(id)}`
        ).catch(() => ({ items: [] }));
        duplicate = (cloudCheck.items || []).some(
          (item) => String(item.songId || item.id) === String(id)
        );
        preview.innerHTML = `
          <div class="cloud-match-target-card ${duplicate ? "is-duplicate" : ""}">
            <img src="${esc(imgUrl(info.cover, 80))}" alt="" />
            <div>
              <strong>${esc(info.name)}</strong>
              <span>${esc(info.artistText)} · ${esc(info.album || "未知专辑")}</span>
              <small>ID ${esc(id)} · 最高 ${esc(info.badges?.maxLevelLabel || info.maxLevel || "未知")}${info.badges?.vip ? " · VIP" : ""}</small>
            </div>
          </div>
          ${duplicate ? '<p class="cloud-match-warning">这首歌已经存在于你的云盘，网易云会拒绝重复纠正。请先删除云盘中的重复文件，或换一个目标。</p>' : '<p class="cloud-match-ok">歌曲信息确认无误，点击下方按钮完成纠正。</p>'}`;
      } catch (error) {
        preview.innerHTML = `<p class="parse-error">${esc(error?.message || "歌曲查询失败")}</p>`;
      }
    }

    async function search() {
      const q = searchInput.value.trim();
      if (!q) return;
      results.innerHTML = '<div class="parse-loading" style="border:0"><span class="spinner"></span><span>搜索中…</span></div>';
      try {
        const data = await api(`/api/search?q=${encodeURIComponent(q)}&type=1&limit=8`);
        results.innerHTML = (data.items || [])
          .map(
            (item) => `<button class="cloud-match-result" data-target-id="${esc(item.id)}" data-target-name="${esc(item.name)}" type="button">
              <img src="${esc(imgUrl(item.cover, 60))}" alt="" />
              <span><strong>${esc(item.name)}</strong><small>${esc(item.artistText)} · ${esc(item.album || "")}</small></span>
              <em>${esc(item.id)}</em>
            </button>`
          )
          .join("") || '<p class="muted-copy">没有找到歌曲</p>';
      } catch (error) {
        results.innerHTML = `<p class="parse-error">${esc(error?.message || "搜索失败")}</p>`;
      }
    }

    $("cloudMatchLookup").addEventListener("click", lookupTarget);
    target.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        lookupTarget();
      }
    });
    $("cloudMatchSearchBtn").addEventListener("click", search);
    searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        search();
      }
    });
    results.addEventListener("click", (event) => {
      const row = event.target.closest("[data-target-id]");
      if (!row) return;
      target.value = row.dataset.targetId;
      results.querySelectorAll(".cloud-match-result").forEach((item) => item.classList.remove("active"));
      row.classList.add("active");
      lookupTarget();
    });
    $("cloudMatchConfirm").addEventListener("click", async (event) => {
      const asid = target.value.trim();
      if (!/^\d{1,20}$/.test(asid)) {
        showMessage("请输入正确的数字歌曲 ID");
        return;
      }
      if (duplicate) {
        showMessage("目标歌曲已存在于云盘，请先删除重复文件或换一个目标。");
        return;
      }
      const button = event.currentTarget;
      button.disabled = true;
      button.innerHTML = `${icon("refresh")}正在纠正…`;
      hideMessage();
      try {
        await postJson("/api/cloud/match", {
          uid: state.user.userId,
          sid: song.songId || song.id,
          asid
        });
        showToast("云盘歌曲已纠正");
        closeAppModal("cloudMatch");
        loadCloudPage(false);
      } catch (error) {
        showMessage(error?.message || "纠正失败，请稍后重试");
        button.disabled = false;
        button.innerHTML = `${icon("check")}确认纠正`;
      }
    });
  }

  function renderQueuePage() {
    const queue = state.queue;
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">PLAY QUEUE</p><h1>播放队列</h1><p class="sub">当前播放列表，共 ${queue.length} 首</p></div>
          <button class="ghost-button" data-queue-page-clear type="button">清空队列</button>
        </div>
        ${
          queue.length
            ? `<div class="parse-result">${queue
                .map(
                  (song, index) => `
                  <div class="queue-page-row">
                    <span class="parse-track-index">${index + 1}</span>
                    <span class="parse-track-cover"><img src="${esc(imgUrl(song.cover, 80))}" alt="" loading="lazy" /></span>
                    <span class="parse-track-copy"><strong>${esc(song.name)}</strong><small>${esc(song.artistText)}</small></span>
                    <span class="parse-track-album queue-page-album">${esc(song.album || "—")}</span>
                    <span class="parse-track-duration">${formatTime((song.duration || 0) / 1000)}</span>
                    <span class="queue-page-actions">
                      <button class="cloud-action" data-queue-page-play="${index}" type="button">播放</button>
                      <button class="cloud-action danger" data-queue-page-remove="${index}" type="button">移除</button>
                    </span>
                  </div>`
                )
                .join("")}</div>`
            : renderInlineEmpty("队列是空的", "播放歌曲后会加入这里。")
        }
      </div>`;
  }

  function compareVersion(left, right) {
    const a = String(left || "0").split(".").map((part) => Number(part) || 0);
    const b = String(right || "0").split(".").map((part) => Number(part) || 0);
    const length = Math.max(a.length, b.length);
    for (let index = 0; index < length; index += 1) {
      if ((a[index] || 0) !== (b[index] || 0)) {
        return (a[index] || 0) > (b[index] || 0) ? 1 : -1;
      }
    }
    return 0;
  }

  async function checkUpdate(button, silent = false) {
    const status = document.getElementById("settingsUpdateStatus");
    if (status && !silent) {
      status.hidden = false;
      status.className = "settings-update-status";
      status.textContent = "正在检查更新…";
    }
    if (button) button.disabled = true;
    try {
      let latest = "";
      let notes = "";
      let downloadUrl = REPO_URL + "/releases";
      let prerelease = false;
      try {
        const releaseResponse = await fetch(
          "https://api.github.com/repos/HuaBofeng/neteasemusic-cloudflare/releases/latest",
          { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" }
        );
        if (releaseResponse.ok) {
          const release = await releaseResponse.json();
          latest = String(release.tag_name || "").replace(/^v/i, "");
          notes = String(release.body || "");
          downloadUrl = String(release.html_url || downloadUrl);
          prerelease = Boolean(release.prerelease);
        }
      } catch {
        /* fall back to package.json */
      }
      if (!latest) {
        const response = await fetch(
          "https://api.github.com/repos/HuaBofeng/neteasemusic-cloudflare/contents/package.json?ref=main",
          { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" }
        );
        if (!response.ok) throw new Error("GitHub HTTP " + response.status);
        const payload = await response.json();
        const binary = atob(String(payload.content || "").replace(/\s/g, ""));
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        const remote = JSON.parse(new TextDecoder().decode(bytes));
        latest = String(remote.version || "");
      }
      if (!latest) throw new Error("远程版本号为空");
      const hasNew = compareVersion(latest, APP_VERSION) > 0;
      if (status && !silent) {
        if (hasNew) {
          status.className = "settings-update-status is-new";
          status.innerHTML = `发现新版本 <a href="${downloadUrl}" target="_blank" rel="noreferrer">v${esc(latest)}</a>，当前 v${APP_VERSION}`;
        } else {
          status.className = "settings-update-status is-latest";
          status.textContent = `已是最新版本 v${APP_VERSION}`;
        }
      }
      if (hasNew) {
        showUpdateDialog({
          current: APP_VERSION,
          latest,
          notes: notes || "该版本暂无发布说明，请前往 GitHub Releases 查看。",
          url: downloadUrl,
          prerelease
        });
      }
    } catch {
      if (status && !silent) {
        status.className = "settings-update-status is-error";
        status.innerHTML = `检查失败，请前往 <a href="${REPO_URL}" target="_blank" rel="noreferrer">GitHub</a> 查看`;
      }
      if (!silent) showToast("检查更新失败，请稍后重试");
    } finally {
      if (button) button.disabled = false;
    }
  }

  function dismissUpdateNotice() {
    const notice = document.getElementById("updateNotice");
    if (notice) notice.hidden = true;
  }

  function showUpdateDialog(info) {
    const notice = document.getElementById("updateNotice");
    const title = document.getElementById("updateNoticeTitle");
    const text = document.getElementById("updateNoticeText");
    const link = document.getElementById("updateNoticeLink");
    if (!notice || !title || !text) {
      showToast(`发现新版本 v${info.latest}，请前往 GitHub Releases`);
      return;
    }
    title.textContent = `发现新版本 v${info.latest}`;
    text.textContent =
      String(info.notes || "").trim().slice(0, 600) ||
      `当前 v${info.current}，建议前往 GitHub 查看更新内容。`;
    if (link) link.href = info.url || REPO_URL + "/releases";
    notice.hidden = false;
  }

  async function toggleChangelog(button) {
    const panel = document.getElementById("settingsChangelog");
    if (!panel) return;
    if (!panel.hidden) {
      panel.hidden = true;
      if (button) button.textContent = "查看更新日志";
      return;
    }
    panel.hidden = false;
    if (button) button.textContent = "收起更新日志";
    if (panel.dataset.loaded === "1") return;
    panel.innerHTML = '<div class="parse-loading"><span class="spinner"></span><span>正在读取更新日志…</span></div>';
    try {
      const response = await fetch("/CHANGELOG.md", { cache: "no-store" });
      if (!response.ok) throw new Error("CHANGELOG.md");
      const text = await response.text();
      panel.dataset.loaded = "1";
      panel.innerHTML = `<pre class="changelog-text">${esc(text)}</pre>`;
    } catch {
      panel.innerHTML = `<p class="copyright-note">更新日志读取失败，请访问 <a href="${REPO_URL}/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer">GitHub</a>。</p>`;
    }
  }

  async function saveDataSource() {
    try {
      const data = await postJson(
        `/api/data-source?mode=${encodeURIComponent(state.dataSource)}&apiBase=${encodeURIComponent(state.apiBase)}`,
        {
          mode: state.dataSource,
          apiBase: state.apiBase
        }
      );
      state.dataSource = data.mode === "direct" ? "direct" : "api";
      state.apiBase = data.apiBase || state.apiBase;
      writePref("sy-data-source", state.dataSource);
      writePref("sy-api-base", state.apiBase);
      renderSettingsPage();
      showToast(
        state.dataSource === "api"
          ? "已切换到 API Enhanced"
          : "已切换到网易云直连"
      );
    } catch (error) {
      showToast(error?.message || "数据源保存失败");
      await loadDataSource();
      renderSettingsPage();
    }
  }

  function renderConvertPage() {
    if (window.ShengyuConverter && typeof window.ShengyuConverter.render === "function") {
      window.ShengyuConverter.render(els.page);
    } else {
      els.page.innerHTML = `<div class="page-inner"><div class="parse-error">转码组件加载失败，请刷新页面重试。</div></div>`;
    }
  }

  function renderSettingsPage() {
    const theme = state.theme;
    const quality = state.level;
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">PREFERENCES</p><h1>设置</h1><p class="sub">外观、播放、账号与 PWA</p></div>
        </div>
        <div class="settings-grid">
          <section class="setting-card">
            <h3>外观主题</h3>
            <p>Light / Dark / Auto，跟随系统或手动选择。</p>
            <div class="theme-options">
              <button class="${theme === "auto" ? "active" : ""}" data-theme-mode="auto" type="button">${icon("auto")}自动</button>
              <button class="${theme === "light" ? "active" : ""}" data-theme-mode="light" type="button">${icon("sun")}浅色</button>
              <button class="${theme === "dark" ? "active" : ""}" data-theme-mode="dark" type="button">${icon("moon")}深色</button>
            </div>
            <div class="setting-row"><span>封面主题色自适应</span><button class="setting-toggle ${state.adaptiveColor ? "on" : ""}" data-toggle-setting="adaptive" type="button" aria-label="封面主题色自适应"></button></div>
            <div class="setting-row"><span>强调色</span><div class="accent-control"><input id="settingsAccent" type="color" value="${state.accent}" /><button class="ghost-button" data-reset-accent type="button">默认</button></div></div>
          </section>
          <section class="setting-card">
            <h3>播放</h3>
            <p>默认音质与渐入渐出。</p>
            <div class="setting-row"><span>默认音质</span>
              <select id="settingsQuality">
                <option value="standard" ${quality === "standard" ? "selected" : ""}>标准 128k</option>
                <option value="higher" ${quality === "higher" ? "selected" : ""}>较高 192k</option>
                <option value="exhigh" ${quality === "exhigh" ? "selected" : ""}>极高 320k</option>
                <option value="lossless" ${quality === "lossless" ? "selected" : ""}>无损 FLAC</option>
                <option value="hires" ${quality === "hires" ? "selected" : ""}>Hi-Res</option>
                <option value="jymaster" ${quality === "jymaster" ? "selected" : ""}>超清母带</option>
                <option value="sky" ${quality === "sky" ? "selected" : ""}>沉浸环绕</option>
                <option value="jyeffect" ${quality === "jyeffect" ? "selected" : ""}>高清环绕</option>
              </select>
            </div>
            <div class="setting-row"><span>音乐渐入渐出</span><button class="setting-toggle ${state.fadeEnabled ? "on" : ""}" data-toggle-setting="fade" type="button" aria-label="音乐渐入渐出"></button></div>
          </section>
          <section class="setting-card">
            <h3>数据源</h3>
            <p>选择 API Enhanced 或网易云直连；API 地址可以自定义。</p>
            <div class="theme-options source-options">
              <button class="${state.dataSource === "api" ? "active" : ""}" data-data-source="api" type="button">${icon("cloud")}API Enhanced</button>
              <button class="${state.dataSource === "direct" ? "active" : ""}" data-data-source="direct" type="button">${icon("music")}网易云直连</button>
            </div>
            <div class="setting-row source-base-row">
              <span>API 地址</span>
          <input id="settingsApiBase" type="url" value="${esc(state.apiBase)}" placeholder="https://musicapi.huabofeng.eu.org" ${state.dataSource === "direct" ? "disabled" : ""} />
            </div>
            <div class="setting-row">
              <span>${state.dataSource === "api" ? "当前使用 API Enhanced" : "当前使用网易云直连"}</span>
              <button class="ghost-button" data-save-source type="button">保存数据源</button>
            </div>
          </section>
          <section class="setting-card">
            <h3>PWA</h3>
            <p>安装到桌面/主屏幕，像原生应用一样打开。</p>
            <div class="setting-row"><span>安装声屿</span><button class="ghost-button" data-install-pwa type="button">安装</button></div>
          </section>
          <section class="setting-card">
            <h3>关于声屿</h3>
            <p class="copyright-line">&copy; 2026 声屿 / Shengyu · v${APP_VERSION}</p>
            <div class="setting-row"><span>项目源码</span><a class="ghost-button" href="${REPO_URL}" target="_blank" rel="noreferrer">GitHub</a></div>
            <div class="setting-row"><span>当前版本</span><span>v${APP_VERSION}</span></div>
            <div class="setting-row"><span>检查更新</span><button class="ghost-button" data-check-update type="button">检查更新</button></div>
            <div class="setting-row"><span>更新日志</span><button class="ghost-button" data-toggle-changelog type="button">查看更新日志</button></div>
            <div class="settings-update-status" id="settingsUpdateStatus" hidden></div>
            <div class="setting-row"><span>启动时检查更新</span><button class="setting-toggle ${state.checkUpdateOnStart ? "on" : ""}" data-toggle-setting="check-update" type="button" aria-label="启动时检查更新"></button></div>
            <div class="settings-changelog" id="settingsChangelog" hidden></div>
            <div class="setting-row"><span>数据接口</span><span>${state.dataSource === "api" ? "NeteaseCloudMusicApi Enhanced" : "网易云官方直连"}</span></div>
            <div class="setting-row"><span>第三方项目</span><span>NeteaseCloudMusicApi Enhanced</span></div>
            <p class="copyright-note">本项目为非官方客户端，与网易云音乐无隶属关系；音乐版权归原权利人所有。</p>
          </section>
          <section class="setting-card">
            <h3>账号与数据</h3>
            <p>${state.user ? `已登录：${esc(state.user.nickname || "")}` : "当前未登录"}</p>
            <div class="setting-row"><span>最近搜索 / 播放记录</span><button class="ghost-button" data-clear-local type="button">清理记录</button></div>
            <div class="setting-row"><span>登录状态</span>${state.user ? `<button class="ghost-button" data-settings-logout type="button">退出登录</button>` : `<button class="ghost-button" data-open-login type="button">去登录</button>`}</div>
          </section>
        </div>
      </div>`;
  }

  function renderSearch(routeInfo, data) {
    const type = routeInfo.type;
    const q = routeInfo.q;
    const tabs = SEARCH_TYPES.map(
      (item) =>
        `<button class="${type === item.type ? "active" : ""}" data-search-type="${item.type}" type="button">${item.label}</button>`
    ).join("");

    if (!q) {
      const hot = data.hot || [];
      els.page.innerHTML = `
        <div class="page-inner">
          <div class="page-head">
            <div><p class="eyebrow">SEARCH / EXPLORE</p><h1>搜索音乐</h1><p class="sub">歌曲、歌单、歌手、专辑、MV、用户、电台，一次搜全</p></div>
          </div>
          <div class="search-landing">
            <section class="search-panel">
              <div class="section-head"><div><h2>热门搜索</h2><p>网易云实时热搜</p></div></div>
              <div class="hot-search-grid">
                ${hot
                  .slice(0, 18)
                  .map(
                    (item, index) => `<button data-search-history="${esc(item.keyword)}" type="button"><em>${index + 1}</em><span>${esc(item.keyword)}</span>${item.iconType ? "<i>热</i>" : ""}</button>`
                  )
                  .join("") || '<p class="muted-copy">热搜加载中…</p>'}
              </div>
            </section>
            <section class="search-panel">
              <div class="section-head"><div><h2>搜索历史</h2><p>仅保存在本机</p></div>${state.searchHistory.length ? `<button class="section-more" data-clear-search-history type="button">清空</button>` : ""}</div>
              <div class="search-history-list">
                ${state.searchHistory.length
                  ? state.searchHistory.map((item) => `<button data-search-history="${esc(item)}" type="button">${icon("clock")}${esc(item)}</button>`).join("")
                  : '<p class="muted-copy">还没有搜索记录</p>'}
              </div>
            </section>
          </div>
        </div>`;
      return;
    }

    let content = "";
    if (!state.searchItems.length) {
      content = renderInlineEmpty("没有找到相关内容", "换一个关键词，或者切换到其他搜索类型试试。");
    } else if (type === 1000) {
      content = renderPlaylistGrid(state.searchItems, 60);
    } else if (type === 100) {
      content = renderArtistGrid(state.searchItems);
    } else if (type === 10) {
      content = renderAlbumGrid(state.searchItems);
    } else if (type === 1004) {
      content = renderMvGrid(state.searchItems);
    } else if (type === 1002) {
      content = renderUserGrid(state.searchItems);
    } else if (type === 1009) {
      content = renderRadioGrid(state.searchItems);
    } else {
      content = renderSongTable(state.searchItems);
    }

    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">SEARCH / RESULTS</p><h1>“${esc(q)}”</h1><p class="sub">共找到 ${formatCount(state.searchTotal || state.searchItems.length)} 条结果 · 当前${SEARCH_TYPES.find((item) => item.type === type)?.label || "单曲"}</p></div>
        </div>
        <div class="search-tabs">${tabs}</div>
        ${
          state.searchHistory.length
            ? `<div class="search-history"><span>最近搜索</span>${state.searchHistory
                .slice(0, 8)
                .map(
                  (item) =>
                    `<button data-search-history="${esc(item)}" type="button">${esc(item)}</button>`
                )
                .join("")}<button class="search-history-clear" data-clear-search-history type="button">清空</button></div>`
            : ""
        }
        ${content}
        ${
          state.searchHasMore
            ? `<div class="load-more-wrap"><button class="load-more-button" data-load-more-search type="button" ${state.searchLoading ? "disabled" : ""}>${state.searchLoading ? "加载中…" : "加载更多结果"}</button></div>`
            : state.searchItems.length
              ? '<p class="list-end">已加载全部结果</p>'
              : ""
        }
      </div>`;
  }

  async function loadMoreSearchPage() {    if (state.searchLoading || !state.searchHasMore) return;
    state.searchLoading = true;
    const routeInfo = state.route;
    const type = routeInfo.type;
    try {
      const data = await api(
        `/api/search?q=${encodeURIComponent(routeInfo.q)}&type=${type}&limit=40&offset=${state.searchOffset}`
      );
      const incoming = data.items || [];
      const existing = new Set(state.searchItems.map((item) => item.id));
      state.searchItems = [
        ...state.searchItems,
        ...incoming.filter((item) => !existing.has(item.id))
      ];
      state.searchOffset += incoming.length;
      state.searchHasMore = Boolean(data.hasMore);
      state.searchTotal = Math.max(state.searchTotal, data.total || 0);
      if (type === 1) state.pageSongs = state.searchItems;
      renderSearch(routeInfo, data);
    } catch (error) {
      showToast(error?.message || "加载更多失败");
    } finally {
      state.searchLoading = false;
    }
  }

  function dismissSearchSuggest() {
    clearTimeout(state.searchSuggestTimer);
    state.searchSuggestSeq += 1;
    els.searchSuggest.hidden = true;
  }

  async function updateSearchSuggest(q) {
    const seq = ++state.searchSuggestSeq;
    if (!q) {
      els.searchSuggest.hidden = true;
      return;
    }
    try {
      const data = await api(`/api/search/suggest?q=${encodeURIComponent(q)}`);
      if (seq !== state.searchSuggestSeq) return;
      const items = data.items || [];
      if (!items.length) {
        els.searchSuggest.hidden = true;
        return;
      }
      els.searchSuggest.innerHTML = `
        <div class="suggest-head"><span>搜索建议</span><small>${items.length} 条</small></div>
        ${items
          .map(
            (item) => `<button class="suggest-row" data-suggest-keyword="${esc(item.keyword || item.label)}" type="button">
              <span class="suggest-cover">${item.cover ? `<img src="${esc(imgUrl(item.cover, 48))}" alt="" />` : icon("search")}</span>
              <span class="suggest-copy"><strong>${esc(item.label || item.keyword)}</strong><small>${esc(item.sub || "")}</small></span>
              <em>${esc((SEARCH_TYPES.find((type) => type.type === item.type) || {}).label || "搜索")}</em>
            </button>`
          )
          .join("")}
        <button class="suggest-all" data-suggest-keyword="${esc(q)}" type="button">${icon("search")}搜索“${esc(q)}”</button>`;
      if (seq === state.searchSuggestSeq) els.searchSuggest.hidden = false;
    } catch {
      if (seq === state.searchSuggestSeq) els.searchSuggest.hidden = true;
    }
  }

  function renderParseLevelPicker() {
    return `
      <div class="parse-level-picker">
        <div class="parse-level-title"><span>1. 先选择解析音质</span><small>解析单曲或歌单时优先请求该档位</small></div>
        <div class="parse-level-chips">
          ${PARSE_LEVELS.map((level) => `<button class="${state.parseLevel === level.key ? "active" : ""}" data-parse-level="${level.key}" type="button"><strong>${level.label}</strong><small>${level.hint}</small></button>`).join("")}
        </div>
      </div>`;
  }

  function renderParsePage() {
    const tab = state.parseTab === "playlist" ? "playlist" : "single";
    state.parseTab = tab;

    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div>
            <p class="eyebrow">QUALITY LAB / DOWNLOAD</p>
            <h1>音质解析</h1>
            <p class="sub">先选音质，再解析。支持单曲 8 档音质与歌单批量下载</p>
          </div>
          <span class="date-chip">分步解析 · 批量下载</span>
        </div>

        ${renderParseLevelPicker()}

        <div class="parse-tabs">
          <button class="${tab === "single" ? "active" : ""}" data-parse-tab="single" type="button">${icon("wave")}单曲解析</button>
          <button class="${tab === "playlist" ? "active" : ""}" data-parse-tab="playlist" type="button">${icon("list")}歌单解析</button>
        </div>

        <section class="parse-panel">
          ${tab === "single" ? renderParseSinglePane() : renderParsePlaylistPane()}
        </section>
      </div>`;

    const songInput = $("parseSongInput");
    const playlistInput = $("parsePlaylistInput");
    if (songInput) songInput.value = state.parseSongInput;
    if (playlistInput) playlistInput.value = state.parsePlaylistInput;
  }

  function renderParseSinglePane() {
    return `
      <div class="parse-intro">
        <div>
          <h2>单曲音质解析</h2>
          <p>输入歌曲 ID 或网易云歌曲链接，一次解析母带、Hi-Res、无损、空间环绕等 8 个档位。当前目标音质：<strong>${QUALITY[state.parseLevel]?.label || state.parseLevel}</strong>。</p>
        </div>
        <span class="parse-badge">SINGLE TRACK</span>
      </div>
      <div class="parse-search">
        <input id="parseSongInput" type="text" placeholder="歌曲 ID 或链接，例如 1330348068 / https://music.163.com/song?id=..." autocomplete="off" spellcheck="false" />
        <button class="primary-button" data-parse-song type="button">${icon("wave")}开始解析</button>
      </div>
      <p class="parse-hint">支持 songs/xxx、song?id=xxx、纯数字 ID。解析会同时请求全部档位，并高亮你选择的音质。</p>
      <div id="parseSingleResult">${state.parseSongResult ? renderParseSongResult(state.parseSongResult) : renderParseEmpty("输入歌曲 ID 开始解析", "解析后会列出全部音质、真实码率、文件大小与下载入口。")}</div>`;
  }

  function renderParsePlaylistPane() {
    const count = state.parsePlaylistResult?.songs?.length || 0;
    return `
      <div class="parse-intro">
        <div>
          <h2>歌单批量解析</h2>
          <p>输入歌单 ID 或链接，按所选音质批量解析当前页歌曲。解析完成后可勾选歌曲，一键批量下载。当前音质：<strong>${QUALITY[state.parseLevel]?.label || state.parseLevel}</strong>。</p>
        </div>
        <span class="parse-badge">PLAYLIST MODE</span>
      </div>
      <div class="parse-search">
        <input id="parsePlaylistInput" type="text" placeholder="歌单 ID 或链接，例如 3778678 / https://music.163.com/playlist?id=..." autocomplete="off" spellcheck="false" />
        <button class="primary-button" data-parse-playlist type="button">${icon("list")}${count ? "重新解析" : "开始解析"}</button>
      </div>
      <p class="parse-hint">每次解析 100 首，逐首校验真实可用音质。点击「下载全部」会每 5 首解析并保存，完成后自动继续下一批（最多 300 首）。</p>
      <div id="parsePlaylistResult">${state.parsePlaylistResult ? renderParsePlaylistResult(state.parsePlaylistResult) : renderParseEmpty("输入歌单 ID 开始解析", "选择了音质后，会批量解析当前页歌曲并显示每首的可用状态。")}</div>`;
  }

  function renderParseSongResult(data) {
    const song = data.song || {};
    const tag = LEVEL_TAG[song.maxLevel];
    const linkCount = new Set(
      (data.items || []).filter((item) => item.url).map((item) => audioUrlKey(item.url))
    ).size;
    return `
      <div class="parse-result">
        <div class="parse-song-head">
          <span class="parse-cover"><img src="${esc(imgUrl(song.cover, 200))}" alt="" /></span>
          <div class="parse-song-copy">
            <h3>${esc(song.name)}</h3>
            <p>${esc(song.artistText)} · ${esc(song.album || "未知专辑")}</p>
            <div class="parse-meta">
              <span>ID ${esc(song.id)}</span>
              <span>${formatTime((song.duration || 0) / 1000)}</span>
              ${tag ? `<span>${tag.text} 最高</span>` : ""}
              <span>目标 ${QUALITY[state.parseLevel]?.label || state.parseLevel}</span>
            </div>
          </div>
          <div class="parse-actions">
            <button class="primary-button" data-parse-download-all-links type="button">${icon("download")}下载全部链接${linkCount ? `（${linkCount}）` : ""}</button>
            <button class="ghost-button" data-play-parsed type="button">${icon("play")}播放</button>
          </div>
        </div>
        ${renderQualityTable(data.items, song)}
        ${renderParseNote()}
      </div>`;
  }

  function renderParsePlaylistResult(data) {
    const playlist = data.playlist || {};
    const songs = data.songs || [];
    const selected = state.parseSelected.size;
    return `
      <div class="parse-result">
        <div class="parse-song-head">
          <span class="parse-cover"><img src="${esc(imgUrl(playlist.cover, 200))}" alt="" /></span>
          <div class="parse-song-copy">
            <h3>${esc(playlist.name)}</h3>
            <p>${esc(playlist.creator || "网易云音乐")} · ${formatCount(playlist.playCount)} 次播放</p>
            <div class="parse-meta">
              <span>${songs.length} 首已解析</span>
              <span>共 ${data.trackCount || songs.length} 首</span>
              <span>目标音质 ${QUALITY[state.parseLevel]?.label || state.parseLevel}</span>
              ${data.partial ? "<span>分批加载</span>" : ""}
            </div>
          </div>
          <div class="parse-actions">
            <button class="ghost-button" data-playlist="${esc(playlist.id)}" type="button">${icon("music")}打开歌单</button>
          </div>
        </div>
        <div class="parse-batch-bar">
          <button class="ghost-button" data-parse-select-all type="button">${selected === songs.length && songs.length ? "取消全选" : "全选"}（${selected}/${songs.length}）</button>
          <button class="primary-button" data-parse-batch-download type="button">${icon("download")}批量下载所选${selected ? ` ${selected} 首` : ""}</button>
          <button class="ghost-button" data-parse-download-all type="button">${icon("download")}下载全部${data.trackCount ? ` ${data.trackCount} 首` : ""}</button>
          <span>优先使用已解析的 ${QUALITY[state.parseLevel]?.label || state.parseLevel} 音频</span>
        </div>
        <div class="parse-track-list">
          ${songs.map((song, index) => renderParseTrackBlock(song, index)).join("")}
        </div>
        ${
          data.hasMore
            ? `<div class="load-more-wrap"><button class="load-more-button" data-load-more-parse type="button">加载更多（已加载 ${songs.length} / ${data.trackCount || songs.length} 首）</button></div>`
            : songs.length
              ? `<p class="list-end">已加载全部 ${songs.length} 首</p>`
              : ""
        }
        ${renderParseNote("批量下载会每 5 首解析并下载，完成后继续下一批；选择保存文件夹可避免浏览器多文件下载限制。")}
      </div>`;
  }

  function renderParseTrackBlock(song, index) {
    const cached = state.parseTrackCache.get(song.id);
    const quality = cached?.items?.find((item) => item.key === state.parseLevel);
    const parsed = song.parsedQuality;
    const directQuality = quality?.url ? quality : parsed?.url ? parsed : null;
    const tag = LEVEL_TAG[song.maxLevel];
    const selected = state.parseSelected.has(String(song.id));
    const pending = state.parseTrackPending?.has(String(song.id));
    const statusText = quality
      ? quality.status === "available"
        ? "完整"
        : quality.status === "fallback"
          ? "回落"
          : quality.status === "trial"
            ? "试听"
            : "不可用"
      : parsed
        ? parsed.status === "available"
          ? "完整"
          : parsed.status === "fallback"
            ? "回落"
            : parsed.status === "trial"
              ? "试听"
              : "不可用"
        : "";
    return `
      <div class="parse-track-block ${selected ? "selected" : ""}" id="parse-track-${esc(song.id)}">
        <div class="parse-track-row" data-song-id="${esc(song.id)}">
          <span class="parse-track-index"><input class="song-select" type="checkbox" data-parse-select="${esc(song.id)}" ${selected ? "checked" : ""} aria-label="选择歌曲" /></span>
          <span class="parse-track-cover"><img src="${esc(imgUrl(song.cover, 80))}" alt="" loading="lazy" /></span>
          <span class="parse-track-copy"><span class="song-name-line"><strong>${esc(song.name)}</strong>${songBadgeMarkup(song)}</span><small>${esc(song.artistText)}</small></span>
          <span class="parse-track-album">${esc(song.album || "—")}</span>
          <span class="parse-track-quality">${tag ? `<span class="quality-tag ${tag.className}">${tag.text}</span>` : "—"}${statusText ? `<span class="parse-status ${parsed?.status || quality?.status || ""}">${statusText}</span>` : ""}</span>
          <span class="parse-track-duration">${formatTime((song.duration || 0) / 1000)}</span>
          <span class="parse-track-actions">
            ${directQuality?.url ? `<button class="parse-download" type="button" data-download-url="${esc(directQuality.url)}" data-download-name="${esc(downloadFilename(song, directQuality.key || state.parseLevel, directQuality.type, directQuality.url, directQuality.actualLabel))}" title="下载当前音质">${icon("download")}下载</button>` : ""}
            <button class="parse-track-button" data-parse-track="${esc(song.id)}" type="button" ${pending ? "disabled" : ""}>${pending ? "解析中…" : cached ? "重新解析" : "解析全部"}</button>
          </span>
        </div>
        <div class="parse-track-panel-container">${pending ? `<div class="parse-loading" style="min-height:100px;margin:0 0 10px"><span class="spinner"></span><span>正在解析 8 个音质档位…</span></div>` : cached ? renderParseQualityPanel(cached) : ""}</div>
      </div>`;
  }

  function renderParseQualityPanel(data) {
    return `
      <div class="parse-track-panel">
        ${renderQualityTable(data.items, data.song, true)}
        <div class="parse-note">${icon("alert")}<span>下载的是当前账号与版权允许的音频；试听档位会下载试听片段。</span></div>
      </div>`;
  }

  function renderQualityTable(items, song, compact = false) {
    return `
      <div class="parse-quality-table${compact ? " is-compact" : ""}">
        <div class="parse-quality-head"><span>音质档位</span><span>状态</span><span>实际信息</span><span>大小</span><span>操作</span></div>
        ${(items || []).map((item) => renderQualityRow(item, song)).join("")}
      </div>`;
  }

  function renderQualityRow(item, song) {
    const songId = song?.id || "";
    const info = parseStatusInfo(item.status);
    const actual = item.actualLabel || info.label;
    const detail = item.url
      ? `${actual} · ${formatBitrate(item.br)}`
      : "未返回可用地址";
    const sub = item.url
      ? `${String(item.type || "—").toUpperCase()} · ${item.sr || "—"} Hz${item.trialSeconds ? ` · 试听 ${item.trialSeconds}s` : ""}`
      : item.reason || "当前账号或版权未返回链接";
    const downloadUrl = item.url || "";
    const downloadName = downloadUrl
      ? downloadFilename(song, item.key, item.type, downloadUrl, item.actualLabel)
      : "";
    return `
      <div class="parse-quality-row is-${esc(item.status)} ${item.key === state.parseLevel ? "is-active-level" : ""}">
        <span class="parse-level"><i class="parse-level-dot"></i><span><strong>${esc(item.label)}</strong><small>${esc(item.expected)}</small></span></span>
        <span class="parse-status ${esc(item.status)}">${esc(info.text)}</span>
        <span class="parse-detail">${esc(detail)}<small>${esc(sub)}</small></span>
        <span class="parse-size">${item.size ? formatBytes(item.size) : "—"}</span>
        <span class="parse-row-actions">
          ${item.url ? `<button class="parse-copy" data-copy-url="${esc(item.url)}" type="button">${icon("link")}复制</button>` : ""}
          ${item.url ? `<button class="parse-copy" data-cloud-import="${esc(songId)}" data-level="${esc(item.key)}" type="button">${icon("cloud")}转存</button>` : ""}
          ${item.url ? `<button class="parse-download" type="button" data-download-url="${esc(downloadUrl)}" data-download-name="${esc(downloadName)}" title="下载到浏览器或已选文件夹">${icon("download")}下载</button>` : `<span class="parse-download is-disabled">${icon("download")}下载</span>`}
        </span>
      </div>`;
  }

  function renderParseNote(copy = "") {
    return `<div class="parse-note">${icon("alert")}<span>${esc(copy || "解析结果直接使用网易云 CDN 直链，不经过本站 Worker 转发。直链约 20 分钟失效；若浏览器直接打开音频，请右键另存。")}</span></div>`;
  }

  function renderParseEmpty(title, copy) {
    return `<div class="parse-empty">${icon("wave")}<strong>${esc(title)}</strong><p>${esc(copy)}</p></div>`;
  }

  function parseStatusInfo(status) {
    if (status === "available") return { text: "完整", label: "完整音频" };
    if (status === "fallback") return { text: "回落", label: "回落音质" };
    if (status === "trial") return { text: "试听", label: "试听片段" };
    return { text: "不可用", label: "不可用" };
  }

  function onPlayerMoreAction(event) {
    const action = event.target.closest("[data-player-action]")?.dataset.playerAction;
    if (!action) return;
    els.playerMoreMenu.hidden = true;
    if (action === "parse") oneClickParseCurrent();
    else if (action === "comments") {
      if (state.current) openComments(state.current);
      else showToast("先播放一首歌");
    } else if (action === "mv") {
      if (state.current?.mvid) openMv(state.current.mvid);
      else showToast("当前歌曲没有 MV");
    } else if (action === "desktop-lyrics") {
      openDesktopLyrics();
    } else if (action === "rate") {
      cyclePlaybackRate();
    } else if (action === "ab") {
      cycleABLoop();
    } else if (action === "sleep") {
      cycleSleepTimer();
    }
  }

  function oneClickParseCurrent() {
    if (!state.current?.id) {
      showToast("先播放一首歌再一键解析");
      return;
    }
    openSongParse(state.current.id);
  }

  function openSongParse(id) {
    if (!id) return;
    state.parseTab = "single";
    state.parseSongInput = String(id);
    state.parseSongResult = null;
    state.parseAutoKey = "";
    navigate(`parse?tab=single&id=${encodeURIComponent(id)}&auto=1`);
  }

  function openPlaylistParse(id) {
    if (!id) return;
    state.parseTab = "playlist";
    state.parsePlaylistInput = id;
    state.parsePlaylistResult = null;
    state.parseTrackCache.clear();
    state.parseAutoKey = "";
    navigate(`parse?tab=playlist&id=${encodeURIComponent(id)}&auto=1`);
  }

  async function downloadAllParseLinks(button = null) {
    if (state.parseAllDownloading || state.batchDownloadRunning) {
      showToast("已有下载任务正在进行，请稍候");
      return;
    }
    const song = state.parseSongResult?.song;
    const items = state.parseSongResult?.items || [];
    if (!song) {
      showToast("请先解析歌曲");
      return;
    }
    const seen = new Set();
    const ready = [];
    for (const item of items) {
      const key = item.url ? audioUrlKey(item.url) : "";
      if (!key || seen.has(key)) continue;
      seen.add(key);
      ready.push(item);
    }
    if (!ready.length) {
      showToast("没有可下载的链接");
      return;
    }
    state.parseAllDownloading = true;
    state.batchDownloadRunning = true;
    const original = button?.innerHTML || "";
    if (button) {
      button.disabled = true;
      button.textContent = "正在下载全部…";
    }
    const directory = await chooseDownloadDirectory();
    if (directory === undefined) {
      state.parseAllDownloading = false;
      state.batchDownloadRunning = false;
      if (button) {
        button.disabled = false;
        button.innerHTML = original || `${icon("download")}下载全部链接`;
      }
      showToast("已取消下载");
      return;
    }
    if (directory === null) {
      showToast("当前浏览器不支持文件夹保存，将使用浏览器默认下载，请允许多文件下载");
    }
    showToast(`正在同时下载全部 ${ready.length} 个音频链接…`);
    const results = await Promise.allSettled(
      ready.map((item) =>
        saveDirectAudio(
          item.url,
          downloadFilename(song, item.key, item.type, item.url, item.actualLabel)
        )
      )
    );
    const saved = results.filter((result) => result.status === "fulfilled").length;
    const failed = results.length - saved;
    state.parseAllDownloading = false;
    state.batchDownloadRunning = false;
    if (button) {
      button.disabled = false;
      button.innerHTML = original || `${icon("download")}下载全部链接`;
    }
    showToast(
      failed
        ? `下载完成：成功 ${saved} 个，失败 ${failed} 个`
        : `下载完成：共 ${saved} 个链接`
    );
  }

  async function runParseSong() {
    const input = $("parseSongInput");
    const container = $("parseSingleResult");
    const button = document.querySelector("[data-parse-song]");
    const raw = input?.value.trim() || "";
    state.parseSongInput = raw;
    const id = extractSongId(raw);

    if (!id) {
      if (container) container.innerHTML = `<div class="parse-error">请输入有效的歌曲 ID 或网易云歌曲链接。</div>`;
      input?.focus();
      return;
    }
    if (state.parseSongRunning) return;
    state.parseSongRunning = true;
    if (button) {
      button.disabled = true;
      button.textContent = "解析中…";
    }
    if (container) {
      container.innerHTML = `<div class="parse-loading"><span class="spinner"></span><span>正在请求 8 个音质档位…</span></div>`;
    }

    try {
      const data = await api(`/api/parse/song?id=${encodeURIComponent(id)}`);
      state.parseSongResult = data;
      if (container) container.innerHTML = renderParseSongResult(data);
    } catch (error) {
      if (container) {
        container.innerHTML = `<div class="parse-error">${esc(error?.message || "解析失败，请稍后重试")}</div>`;
      }
    } finally {
      state.parseSongRunning = false;
      if (button) {
        button.disabled = false;
        button.innerHTML = `${icon("wave")}开始解析`;
      }
    }
  }

  async function runParsePlaylist() {
    const input = $("parsePlaylistInput");
    const container = $("parsePlaylistResult");
    const button = document.querySelector("[data-parse-playlist]");
    const raw = input?.value.trim() || "";
    state.parsePlaylistInput = raw;
    const id = extractPlaylistId(raw);

    if (!id) {
      if (container) container.innerHTML = `<div class="parse-error">请输入有效的歌单 ID 或网易云歌单链接。</div>`;
      input?.focus();
      return;
    }
    if (state.parsePlaylistRunning) return;
    state.parsePlaylistRunning = true;
    if (button) {
      button.disabled = true;
      button.textContent = "读取中…";
    }
    if (container) {
      container.innerHTML = `<div class="parse-loading"><span class="spinner"></span><span>正在按 ${QUALITY[state.parseLevel]?.label || state.parseLevel} 批量解析 ${state.parseLevel} 档位…</span></div>`;
    }

    try {
      const data = await api(
        `/api/parse/playlist?id=${encodeURIComponent(id)}&limit=100&offset=0&level=${encodeURIComponent(state.parseLevel)}`
      );
      state.parsePlaylistResult = data;
      state.parsePlaylistOffset = Number(data.nextOffset ?? (data.songs?.length || 0));
      state.parsePlaylistHasMore = Boolean(data.hasMore);
      state.parseTrackCache.clear();
      state.parseSelected.clear();
      if (container) container.innerHTML = renderParsePlaylistResult(data);
    } catch (error) {
      if (container) {
        container.innerHTML = `<div class="parse-error">${esc(error?.message || "歌单解析失败，请稍后重试")}</div>`;
      }
    } finally {
      state.parsePlaylistRunning = false;
      if (button) {
        button.disabled = false;
        button.innerHTML = `${icon("list")}重新解析`;
      }
    }
  }

  async function downloadAllPlaylistSongs(button) {
    if (state.downloadAllRunning || state.batchDownloadRunning) {
      showToast("已有下载任务正在进行，请稍候");
      return;
    }
    const playlistId = state.parsePlaylistResult?.playlist?.id;
    if (!playlistId) {
      showToast("请先解析一个歌单");
      return;
    }
    const level = state.parseLevel;
    const base = state.parsePlaylistResult || {};
    const maxSongs = 300;
    const batchSize = 5;
    const total = Math.min(Number(base.trackCount || base.total || 0) || maxSongs, maxSongs);
    state.downloadAllRunning = true;
    state.batchDownloadRunning = true;
    if (button) {
      button.disabled = true;
      button.textContent = "准备下载…";
    }
    const directory = await chooseDownloadDirectory();
    if (directory === undefined) {
      showToast("已取消下载");
      state.downloadAllRunning = false;
      state.batchDownloadRunning = false;
      if (button) {
        button.disabled = false;
        button.innerHTML = `${icon("download")}下载全部${total ? ` ${total} 首` : ""}`;
      }
      return;
    }
    if (directory === null) {
      showToast("当前浏览器不支持文件夹保存，将使用浏览器默认下载，请允许多文件下载");
    }
    let saved = 0;
    let failed = 0;
    let offset = 0;
    showToast(`准备按每批 ${batchSize} 首解析并下载，最多 ${maxSongs} 首…`);
    try {
      while (offset < maxSongs) {
        const data = await api(
          `/api/parse/playlist?id=${encodeURIComponent(playlistId)}&limit=${batchSize}&offset=${offset}&level=${encodeURIComponent(level)}`
        );
        const batch = (data.songs || []).slice(0, maxSongs - offset);
        if (!batch.length) break;
        if (button) button.textContent = `正在下载 ${offset + 1}/${total || maxSongs}…`;
        for (const [index, song] of batch.entries()) {
          const current = offset + index + 1;
          try {
            if (!song.parsedQuality?.url) throw new Error("没有可用链接");
            showToast(`正在下载 ${current}/${total || maxSongs}：${song.name}`);
            const quality = song.parsedQuality;
            await saveDirectAudio(
              quality.url,
              downloadFilename(song, level, quality.type, quality.url, quality.actualLabel)
            );
            saved += 1;
          } catch {
            failed += 1;
          }
        }
        offset = Number(data.nextOffset ?? offset + batch.length);
        if (!data.hasMore) break;
      }
      if (!saved && !failed) {
        showToast("没有解析到可下载的歌曲");
      } else {
        showToast(
          failed
            ? `全部下载完成：成功 ${saved} 首，失败 ${failed} 首`
            : `全部下载完成：共 ${saved} 首`
        );
      }
    } catch (error) {
      showToast(error?.message || "全部解析失败");
    } finally {
      state.downloadAllRunning = false;
      state.batchDownloadRunning = false;
      const currentButton = button?.isConnected
        ? button
        : document.querySelector("[data-parse-download-all]");
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.innerHTML = `${icon("download")}下载全部${total ? ` ${total} 首` : ""}`;
      }
    }
  }

  async function loadMoreParsePlaylist() {
    if (!state.parsePlaylistResult?.playlist?.id || state.parseBatchRunning) return;
    state.parseBatchRunning = true;
    const previousOffset = state.parsePlaylistOffset;
    const button = document.querySelector("[data-load-more-parse]");
    if (button) {
      button.disabled = true;
      button.textContent = "正在解析下一页…";
    }
    try {
      const data = await api(
        `/api/parse/playlist?id=${encodeURIComponent(state.parsePlaylistResult.playlist.id)}&limit=100&offset=${state.parsePlaylistOffset}&level=${encodeURIComponent(state.parseLevel)}`
      );
      const existing = new Set(
        (state.parsePlaylistResult.songs || []).map((song) => song.id)
      );
      state.parsePlaylistResult = {
        ...state.parsePlaylistResult,
        ...data,
        songs: [
          ...(state.parsePlaylistResult.songs || []),
          ...(data.songs || []).filter((song) => !existing.has(song.id))
        ]
      };
      state.parsePlaylistOffset = Number(
        data.nextOffset ?? previousOffset + (data.songs || []).length
      );
      state.parsePlaylistHasMore = Boolean(data.hasMore);
      const container = $("parsePlaylistResult");
      if (container) {
        container.innerHTML = renderParsePlaylistResult(state.parsePlaylistResult);
      }
    } catch (error) {
      showToast(error?.message || "加载更多失败");
    } finally {
      state.parseBatchRunning = false;
    }
  }

  async function parseTrackInline(songId, button) {
    if (!songId) return;
    if (state.parseTrackPending?.has(songId)) return;
    const block = document.getElementById(`parse-track-${songId}`);
    const panel = block?.querySelector(".parse-track-panel-container");
    if (!block || !panel) return;
    (state.parseTrackPending ||= new Set()).add(songId);

    if (state.parseTrackCache.has(songId)) {
      panel.innerHTML = renderParseQualityPanel(state.parseTrackCache.get(songId));
    }

    button.disabled = true;
    button.textContent = "解析中…";
    panel.innerHTML = `<div class="parse-loading" style="min-height:100px;margin:0 0 10px"><span class="spinner"></span><span>正在解析 8 个音质档位…</span></div>`;

    try {
      const data = await api(`/api/parse/song?id=${encodeURIComponent(songId)}`);
      state.parseTrackCache.set(songId, data);
      const currentBlock = document.getElementById(`parse-track-${songId}`);
      const currentPanel = currentBlock?.querySelector(".parse-track-panel-container");
      const currentButton = currentBlock?.querySelector("[data-parse-track]");
      if (currentPanel) currentPanel.innerHTML = renderParseQualityPanel(data);
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = "重新解析";
      }
    } catch (error) {
      const currentBlock = document.getElementById(`parse-track-${songId}`);
      const currentPanel = currentBlock?.querySelector(".parse-track-panel-container");
      const currentButton = currentBlock?.querySelector("[data-parse-track]");
      if (currentPanel) {
        currentPanel.innerHTML = `<div class="parse-error">${esc(error?.message || "解析失败")}</div>`;
      }
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = "重试";
      }
    } finally {
      state.parseTrackPending?.delete(songId);
      const currentButton = document.querySelector(`#parse-track-${CSS.escape(String(songId))} [data-parse-track]`);
      if (currentButton) currentButton.disabled = false;
    }
  }

  function extractSongId(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const linked = text.match(/[?&#]id=(\d{1,20})/);
    if (linked) return linked[1];
    if (/^\d{1,20}$/.test(text)) return text;
    const path = text.match(/\/song\/(\d{1,20})/);
    if (path) return path[1];
    return "";
  }

  function extractPlaylistId(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const linked = text.match(/[?&#]id=(\d{1,20})/);
    if (linked) return linked[1];
    if (/^\d{1,20}$/.test(text)) return text;
    const path = text.match(/\/playlist\/(\d{1,20})/);
    if (path) return path[1];
    return "";
  }

  function onPageInput(event) {
    if (event.target.id === "parseSongInput") {
      state.parseSongInput = event.target.value;
    } else if (event.target.id === "parsePlaylistInput") {
      state.parsePlaylistInput = event.target.value;
    } else if (event.target.id === "cloudSearchInput") {
      state.cloudQuery = event.target.value.trim();
    } else if (event.target.id === "apiSearchInput") {
      state.apiQuery = event.target.value.trim();
      const list = $("apiEndpointList");
      if (list) list.innerHTML = renderApiEndpointList();
    }
  }

  function onPageKeydown(event) {
    if (event.key !== "Enter" || event.isComposing) return;
    if (event.target.id === "parseSongInput") {
      event.preventDefault();
      runParseSong();
    } else if (event.target.id === "parsePlaylistInput") {
      event.preventDefault();
      runParsePlaylist();
    } else if (event.target.id === "cloudSearchInput") {
      event.preventDefault();
      state.cloudQuery = event.target.value.trim();
      loadCloudPage(false);
    }
  }

  async function copyText(text, message = "音频直链已复制") {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast(message);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
        showToast(message);
      } catch {
        showToast("复制失败，请手动选择");
      }
      area.remove();
    }
  }

  function formatBytes(value) {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return "—";
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /* ---------------- theme / color ---------------- */

  function applyAccent() {
    const color = /^#[0-9a-f]{6}$/i.test(state.accent)
      ? state.accent
      : "#ff5b62";
    const value = color.slice(1);
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    const mix = (channel) => Math.round(channel + (255 - channel) * 0.38);
    document.documentElement.style.setProperty("--accent", color);
    document.documentElement.style.setProperty(
      "--accent-soft",
      `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`
    );
  }

  function applyTheme() {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const resolved =
      state.theme === "auto" ? (prefersDark ? "dark" : "light") : state.theme;
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themePreference = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "light" ? "#f3f5fa" : "#111722");
  }

  function clearCoverColor() {
    document.body.classList.remove("has-cover-color");
    document.body.style.removeProperty("--cover-accent");
  }

  function applyCoverColor(url) {
    if (!state.adaptiveColor || !url) return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(image, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const rr = data[i];
          const gg = data[i + 1];
          const bb = data[i + 2];
          const max = Math.max(rr, gg, bb);
          const min = Math.min(rr, gg, bb);
          if (max - min < 18 || max < 30) continue;
          r += rr;
          g += gg;
          b += bb;
          count += 1;
        }
        if (!count) {
          applyFallbackCoverColor(state.current?.id);
          return;
        }
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);
        document.body.style.setProperty("--cover-accent", `rgb(${r} ${g} ${b})`);
        document.body.classList.add("has-cover-color");
      } catch {
        applyFallbackCoverColor(state.current?.id);
      }
    };
    image.onerror = () => applyFallbackCoverColor(state.current?.id);
    image.src = imgUrl(url, 120);
  }

  function applyFallbackCoverColor(seed) {
    const text = String(seed || "shengyu");
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
      hash = (hash * 31 + text.charCodeAt(i)) % 360;
    }
    document.body.style.setProperty("--cover-accent", `hsl(${hash} 58% 48%)`);
    document.body.classList.add("has-cover-color");
  }

  /* ---------------- app modals / comments / mv ---------------- */

  function closeAllModals() {
    document.querySelectorAll(".app-modal").forEach((modal) => {
      modal.hidden = true;
    });
    if (!els.mvModal.hidden) {
      try {
        els.mvVideo.pause();
        els.mvVideo.removeAttribute("src");
        els.mvVideo.load();
      } catch {
        /* ignore */
      }
    }
    state.comments = null;
  }

  function openAppModal(name) {
    const map = {
      comments: els.commentsModal,
      mv: els.mvModal,
      playlist: els.playlistModal,
      addToPlaylist: els.addToPlaylistModal,
      qualitySheet: $("qualitySheetModal"),
      profileEdit: $("profileEditModal"),
      cloudMatch: $("cloudMatchModal"),
      songDetail: $("songDetailModal"),
    };
    const modal = map[name];
    if (modal) modal.hidden = false;
  }

  function closeAppModal(name) {
    if (name === "comments") {
      els.commentsModal.hidden = true;
      state.comments = null;
    } else if (name === "mv") {
      els.mvModal.hidden = true;
      try {
        els.mvVideo.pause();
        els.mvVideo.removeAttribute("src");
        els.mvVideo.load();
      } catch {
        /* ignore */
      }
    } else if (name === "playlist") {
      els.playlistModal.hidden = true;
    } else if (name === "addToPlaylist") {
      els.addToPlaylistModal.hidden = true;
    } else if (name === "qualitySheet") {
      const modal = $("qualitySheetModal");
      if (modal) modal.hidden = true;
    } else if (name === "profileEdit") {
      const modal = $("profileEditModal");
      if (modal) modal.hidden = true;
    } else if (name === "cloudMatch") {
      const modal = $("cloudMatchModal");
      if (modal) modal.hidden = true;
    } else if (name === "songDetail") {
      const modal = $("songDetailModal");
      if (modal) modal.hidden = true;
    }
  }

  async function openComments(target, type = "music") {
    if (!target?.id) return;
    state.commentsSong = target;
    state.commentsType = type;
    els.commentsTitle.textContent = `${target.name} · 评论`;
    els.commentsList.innerHTML =
      '<div class="parse-loading" style="min-height:140px;border:0"><span class="spinner"></span><span>正在加载评论…</span></div>';
    openAppModal("comments");
    try {
      const data = await api(
        `/api/comments?id=${encodeURIComponent(target.id)}&type=${encodeURIComponent(type)}&limit=30&offset=0`
      );
      state.comments = data;
      state.commentsOffset = (data.items || []).length;
      state.commentsHasMore = Boolean(data.hasMore);
      els.commentsList.innerHTML =
        renderComments(data) +
        (data.hasMore
          ? '<div class="load-more-wrap"><button class="load-more-button" data-load-more-comments type="button">加载更多评论</button></div>'
          : "");
    } catch (error) {
      els.commentsList.innerHTML = `<div class="parse-error">${esc(error?.message || "评论加载失败")}</div>`;
    }
  }

  async function loadMoreComments() {
    if (state.commentsLoading || !state.commentsHasMore || !state.commentsSong) return;
    state.commentsLoading = true;
    const button = els.commentsList.querySelector("[data-load-more-comments]");
    if (button) {
      button.disabled = true;
      button.textContent = "加载中…";
    }
    try {
      const data = await api(
        `/api/comments?id=${encodeURIComponent(state.commentsSong.id)}&type=${encodeURIComponent(state.commentsType)}&limit=30&offset=${state.commentsOffset}`
      );
      state.comments = {
        ...state.comments,
        items: [...(state.comments.items || []), ...(data.items || [])]
      };
      state.commentsOffset += (data.items || []).length;
      state.commentsHasMore = Boolean(data.hasMore);
      els.commentsList.innerHTML =
        renderComments(state.comments) +
        (data.hasMore
          ? '<div class="load-more-wrap"><button class="load-more-button" data-load-more-comments type="button">加载更多评论</button></div>'
          : '<p class="list-end">已加载全部评论</p>');
    } catch (error) {
      showToast(error?.message || "加载更多评论失败");
    } finally {
      state.commentsLoading = false;
    }
  }

  function renderComments(data) {
    const all = [...(data.hot || []), ...(data.items || [])];
    const seen = new Set();
    const items = all.filter((item) => {
      if (!item.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    if (!items.length) return '<div class="parse-empty">还没有评论</div>';
    return items
      .map(
        (item) => `
        <div class="comment-item">
          <span class="comment-avatar"><img src="${esc(imgUrl(item.user.avatarUrl, 60))}" alt="" loading="lazy" /></span>
          <div class="comment-copy">
            <strong>${esc(item.user.nickname)}</strong>
            <p>${esc(item.content)}</p>
            ${item.replied ? `<div class="comment-reply">回复 ${esc(item.replied.nickname)}：${esc(item.replied.content)}</div>` : ""}
            <small>${formatDate(item.time)} · 赞 ${formatCount(item.likedCount)}</small>
          </div>
        </div>`
      )
      .join("");
  }

  function formatDate(timestamp) {
    const value = Number(timestamp);
    if (!value) return "";
    return new Intl.DateTimeFormat("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(value));
  }

  async function onSubmitComment(event) {
    event.preventDefault();
    if (!state.user) {
      openLogin();
      return;
    }
    const content = els.commentInput.value.trim();
    if (!content || !state.commentsSong) return;
    const button = els.commentForm.querySelector("button");
    button.disabled = true;
    try {
      await postJson("/api/comment", {
        id: state.commentsSong.id,
        type: state.commentsType === "playlist" ? 2 : 0,
        content
      });
      els.commentInput.value = "";
      showToast("评论已发布");
      await openComments(state.commentsSong, state.commentsType);
    } catch (error) {
      showToast(error?.message || "评论失败");
    } finally {
      button.disabled = false;
    }
  }

  async function openMv(mvid) {
    if (!mvid) return;
    els.mvTitle.textContent = "正在加载 MV…";
    els.mvVideo.removeAttribute("src");
    openAppModal("mv");
    try {
      const data = await api(`/api/mv?id=${encodeURIComponent(mvid)}`);
      els.mvTitle.textContent = `${data.mv.name}${data.mv.artist ? ` · ${data.mv.artist}` : ""}`;
      if (data.url) {
        els.mvVideo.src = data.url;
        els.mvVideo.load();
      } else {
        showToast("MV 地址暂不可用");
      }
    } catch (error) {
      showToast(error?.message || "MV 加载失败");
    }
  }

  /* ---------------- playlist / collect / cloud ---------------- */

  function openPlaylistModal(playlist = null) {
    if (!state.user) {
      openLogin();
      return;
    }
    state.playlistEditId = playlist?.id || "";
    els.playlistModalTitle.textContent = playlist?.id ? "编辑歌单" : "新建歌单";
    els.playlistNameInput.value = playlist?.name || "";
    els.playlistDescInput.value = playlist?.description || "";
    els.playlistTagsInput.value = (playlist?.tags || []).join(",");
    els.playlistPrivateInput.checked = Boolean(playlist?.privacy);
    els.playlistCoverInput.value = "";
    openAppModal("playlist");
    setTimeout(() => els.playlistNameInput.focus(), 80);
  }

  async function onSubmitPlaylist(event) {
    event.preventDefault();
    if (!state.user) {
      openLogin();
      return;
    }
    const name = els.playlistNameInput.value.trim();
    if (!name) {
      showToast("请输入歌单名称");
      return;
    }
    const button = els.playlistForm.querySelector("button[type=submit]");
    button.disabled = true;
    const coverFile = els.playlistCoverInput?.files?.[0] || null;
    const tagsValue = els.playlistTagsInput?.value.trim() || "";
    try {
      if (state.playlistEditId) {
        await postJson("/api/playlist/update", {
          id: state.playlistEditId,
          name,
          desc: els.playlistDescInput.value.trim(),
          tags: tagsValue,
          privacy: els.playlistPrivateInput.checked ? 10 : 0
        });
        if (coverFile) await uploadPlaylistCover(state.playlistEditId, coverFile);
        showToast("歌单信息已更新");
        closeAppModal("playlist");
        if (state.playlistData?.id === state.playlistEditId) {
          state.playlistData = {
            ...state.playlistData,
            name,
            description: els.playlistDescInput.value.trim(),
            tags: tagsValue ? tagsValue.split(",").map((tag) => tag.trim()).filter(Boolean) : []
          };
          renderPlaylistPage(state.playlistData, state.playlistSongs);
        } else {
          route();
        }
      } else {
        const data = await postJson("/api/playlist/create", {
          name,
          desc: els.playlistDescInput.value.trim(),
          private: els.playlistPrivateInput.checked
        });
        const newId = data?.playlist?.id;
        if (newId && els.playlistDescInput.value.trim()) {
          await postJson("/api/playlist/update", {
            id: newId,
            desc: els.playlistDescInput.value.trim()
          }).catch(() => {});
        }
        if (newId && tagsValue) {
          await postJson("/api/playlist/update", {
            id: newId,
            tags: tagsValue
          }).catch(() => {});
        }
        if (newId && coverFile) await uploadPlaylistCover(newId, coverFile);
        const pending = state.pendingAddSongs || [];
        if (newId && pending.length) {
          await postJson("/api/playlist/tracks", {
            op: "add",
            pid: newId,
            ids: pending
          });
          state.pendingAddSongs = [];
          showToast(`歌单已创建，并加入 ${pending.length} 首歌曲`);
        } else {
          showToast("歌单已创建");
        }
        closeAppModal("playlist");
        if (newId) navigate(`playlist/${newId}`);
        else route();
      }
    } catch (error) {
      showToast(error?.message || "保存失败");
    } finally {
      button.disabled = false;
    }
  }

  async function uploadPlaylistCover(id, file) {
    const form = new FormData();
    form.append("id", id);
    form.append("imgFile", file);
    const response = await fetch("/api/playlist/cover", {
      method: "POST",
      body: form
    });
    const data = await response.json();
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || "封面上传失败");
    }
    return data;
  }

  async function toggleCollectPlaylist(id, button) {
    if (!state.user) {
      openLogin();
      return;
    }
    const active = button.classList.contains("active");
    button.disabled = true;
    try {
      await postJson("/api/playlist/subscribe", { id, like: !active });
      button.classList.toggle("active", !active);
      button.innerHTML = `${icon("star")}${!active ? "已收藏" : "收藏歌单"}`;
      showToast(!active ? "已收藏歌单" : "已取消收藏");
    } catch (error) {
      showToast(error?.message || "操作失败");
    } finally {
      button.disabled = false;
    }
  }

  async function toggleCollectArtist(id, button) {
    if (!state.user) {
      openLogin();
      return;
    }
    const active = button.classList.contains("active");
    button.disabled = true;
    try {
      await postJson("/api/artist/subscribe", { id, like: !active });
      button.classList.toggle("active", !active);
      button.innerHTML = `${icon("star")}${!active ? "已关注" : "收藏歌手"}`;
      showToast(!active ? "已收藏歌手" : "已取消收藏");
    } catch (error) {
      showToast(error?.message || "操作失败");
    } finally {
      button.disabled = false;
    }
  }

  async function onPageChange(event) {
    if (event.target.matches("[data-song-select]")) {
      const id = String(event.target.dataset.songSelect);
      if (event.target.checked) state.playlistSelected.add(id);
      else state.playlistSelected.delete(id);
      const row = event.target.closest(".song-row");
      row?.classList.toggle("selected", event.target.checked);
      const count = state.playlistSelected.size;
      const bar = document.querySelector(".playlist-batch-bar");
      const counter = document.querySelector(".playlist-selected-count");
      if (counter) counter.textContent = `已选 ${count} 首`;
      if (bar) {
        bar.hidden = count === 0;
        const label = bar.querySelector("span");
        if (label) label.textContent = `已选择 ${count} 首`;
      }
      return;
    }
    if (event.target.matches("[data-parse-select]")) {
      const id = String(event.target.dataset.parseSelect);
      if (event.target.checked) state.parseSelected.add(id);
      else state.parseSelected.delete(id);
      event.target.closest(".parse-track-block")?.classList.toggle("selected", event.target.checked);
      const count = state.parseSelected.size;
      const total = (state.parsePlaylistResult?.songs || []).length;
      const selectAll = document.querySelector("[data-parse-select-all]");
      if (selectAll) {
        selectAll.textContent = `${count === total && total ? "取消全选" : "全选"}（${count}/${total}）`;
      }
      const batchButton = document.querySelector("[data-parse-batch-download]");
      if (batchButton) {
        batchButton.innerHTML = `${icon("download")}批量下载所选${count ? ` ${count} 首` : ""}`;
      }
      return;
    }
    if (event.target.id === "cloudSearchInput") {
      state.cloudQuery = event.target.value.trim();
      loadCloudPage(false);
      return;
    }
    if (event.target.id === "cloudFile") {
      const file = event.target.files?.[0];
      if (file) await uploadCloudFile(file);
      event.target.value = "";
    } else if (event.target.id === "settingsAccent") {
      state.accent = event.target.value;
      writePref("sy-accent", state.accent);
      applyAccent();
    } else if (event.target.id === "settingsQuality") {
      setQuality(event.target.value);
      showToast("默认音质已更新");
    }
  }

  async function uploadCloudFile(file) {
    if (!state.user) {
      openLogin();
      return;
    }
    const progress = $("cloudUploadProgress");
    if (progress) progress.textContent = "上传中…";
    const form = new FormData();
    form.append("songFile", file, file.name);
    try {
      const response = await fetch("/api/cloud/upload", {
        method: "POST",
        body: form
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || "上传失败");
      showToast("已上传到音乐云盘");
      route();
    } catch (error) {
      if (progress) progress.textContent = "";
      showToast(error?.message || "上传失败");
    }
  }

  async function importToCloud(id, level, button) {
    if (!state.user) {
      openLogin();
      return;
    }
    if (!id) return;
    button.disabled = true;
    button.textContent = "转存中…";
    try {
      await postJson("/api/cloud/import", { id, level });
      state.cloudSongs = [];
      localStorage.removeItem("sy-cloud-cache");
      showToast("已转存到音乐云盘");
      button.textContent = "已转存";
    } catch (error) {
      showToast(error?.message || "转存失败");
      button.textContent = "转存云盘";
    } finally {
      button.disabled = false;
    }
  }

  async function deleteCloudSong(id, button) {
    if (!id) return;
    if (!window.confirm("确定从云盘删除这首歌吗？")) return;
    button.disabled = true;
    try {
      await postJson("/api/cloud/delete", { id });
      showToast("已从云盘删除");
      route();
    } catch (error) {
      showToast(error?.message || "删除失败");
      button.disabled = false;
    }
  }

  function renderDetailHeader({ eyebrow, title, cover, meta, description, playlistId, parsePlaylistId, collectPlaylistId, collected }) {
    return `
      <div class="detail-header">
        <div class="detail-cover"><img src="${esc(imgUrl(cover, 500))}" alt="" /></div>
        <div class="detail-copy">
          <p class="eyebrow">${esc(eyebrow)}</p>
          <h1>${esc(title)}</h1>
          <div class="detail-meta">${meta ? `<span>${esc(meta)}</span>` : ""}${playlistId ? `<span class="dot"></span><span>ID ${esc(playlistId)}</span>` : ""}</div>
          ${description ? `<p class="detail-desc">${esc(description)}</p>` : ""}
          <div class="detail-actions">
            <button class="primary-button" data-play-all type="button">${icon("play")}播放全部</button>
            <button class="ghost-button" data-play-shuffle type="button">随机播放</button>
            ${collectPlaylistId ? `<button class="ghost-button collect-button ${collected ? "active" : ""}" data-collect-playlist="${esc(collectPlaylistId)}" type="button">${icon("star")}${collected ? "已收藏" : "收藏歌单"}</button>` : ""}
            ${playlistId ? `<button class="ghost-button" data-comments-playlist="${esc(playlistId)}" data-comments-name="${esc(title)}" type="button">${icon("comment")}评论</button>` : ""}
            ${parsePlaylistId ? `<button class="ghost-button" data-parse-playlist-open="${esc(parsePlaylistId)}" type="button">${icon("wave")}一键解析歌单</button>` : ""}
          </div>
        </div>
      </div>`;
  }

  function renderPlaylistGrid(items, limit = 10) {
    if (!items.length) return renderInlineEmpty("暂无歌单", "稍后再来看看。");
    return `<div class="playlist-grid">${items
      .slice(0, limit)
      .map(
        (playlist) => `
        <button class="playlist-card" data-playlist="${esc(playlist.id)}" type="button">
          <span class="playlist-cover">
            <img src="${esc(imgUrl(playlist.cover, 300))}" alt="" loading="lazy" />
            <span class="play-count">${icon("play")}${formatCount(playlist.playCount)}</span>
            <span class="play-fab">${icon("play")}</span>
          </span>
          <strong class="playlist-name">${esc(playlist.name)}</strong>
          <span class="playlist-creator">${esc(playlist.creator)}</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderArtistGrid(items) {
    return `<div class="artist-grid">${items
      .map(
        (artist) => `
        <button class="artist-card" data-artist="${esc(artist.id)}" type="button">
          <img src="${esc(imgUrl(artist.cover, 200))}" alt="" loading="lazy" />
          <strong>${esc(artist.name)}</strong>
          <span>${formatCount(artist.fansCount)} 粉丝</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderAlbumGrid(items) {
    return `<div class="playlist-grid">${items
      .map(
        (album) => `
        <button class="playlist-card" data-album="${esc(album.id)}" type="button">
          <span class="playlist-cover">
            <img src="${esc(imgUrl(album.cover, 300))}" alt="" loading="lazy" />
            <span class="play-count">${album.size || 0} 首</span>
          </span>
          <strong class="playlist-name">${esc(album.name)}</strong>
          <span class="playlist-creator">${esc(album.artist)}</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderMvGrid(items) {
    if (!items.length) return renderInlineEmpty("暂无 MV", "换一个关键词试试。");
    return `<div class="mv-grid">${items
      .map(
        (mv) => `
        <button class="mv-card" data-mv="${esc(mv.id)}" type="button">
          <span class="mv-cover"><img src="${esc(imgUrl(mv.cover, 400))}" alt="" loading="lazy" /><span class="mv-play">${icon("play")}</span></span>
          <strong>${esc(mv.name)}</strong>
          <span>${esc(mv.artist || "网易云音乐")} · ${formatCount(mv.playCount)} 次播放</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderUserGrid(items) {
    if (!items.length) return renderInlineEmpty("暂无用户", "换一个关键词试试。");
    return `<div class="user-grid">${items
      .map(
        (user) => `
        <button class="user-card" data-user-profile="${esc(user.id)}" type="button">
          <img src="${esc(imgUrl(user.avatarUrl, 160))}" alt="" loading="lazy" />
          <strong>${esc(user.nickname)}</strong>
          <span>${formatCount(user.follows || 0)} 关注 · ${formatCount(user.followeds || 0)} 粉丝</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderRadioGrid(items) {
    if (!items.length) return renderInlineEmpty("暂无电台", "换一个关键词试试。");
    return `<div class="playlist-grid">${items
      .map(
        (radio) => `
        <button class="playlist-card" data-radio="${esc(radio.id)}" type="button">
          <span class="playlist-cover"><img src="${esc(imgUrl(radio.cover, 300))}" alt="" loading="lazy" /><span class="play-count">${formatCount(radio.programCount)} 期</span></span>
          <strong class="playlist-name">${esc(radio.name)}</strong>
          <span class="playlist-creator">${esc(radio.creator || "网易云电台")}</span>
        </button>`
      )
      .join("")}</div>`;
  }

  function renderChartGrid(items) {
    if (!items.length) return renderInlineEmpty("暂无榜单", "稍后再来看看。");
    return `<div class="chart-grid">${items.map(renderChartCard).join("")}</div>`;
  }

  function renderChartCard(item) {
    return `
      <button class="chart-card" data-playlist="${esc(item.id)}" type="button">
        <img src="${esc(imgUrl(item.cover, 200))}" alt="" loading="lazy" />
        <span class="chart-info"><strong>${esc(item.name)}</strong><span>${esc(item.updateFrequency || "网易云音乐榜单")}</span><span>${formatCount(item.playCount)} 次播放</span></span>
      </button>`;
  }

  function songBadgeMarkup(song) {
    const badges = song.badges || {};
    const tags = [];
    if (badges.vip && !badges.paid) tags.push({ text: "VIP", cls: "vip" });
    if (badges.paid) tags.push({ text: "付费", cls: "paid" });
    if (badges.trial) tags.push({ text: "试听", cls: "trial" });
    if (badges.noCopyright) tags.push({ text: "无版权", cls: "muted" });
    if (!tags.length) return "";
    return `<span class="song-badges">${tags
      .map((tag) => `<em class="song-badge ${tag.cls}">${tag.text}</em>`)
      .join("")}</span>`;
  }

  function songDetailTitle(song) {
    const badges = song.badges || {};
    const parts = [
      `歌曲 ID：${song.id}`,
      `最高音质：${badges.maxLevelLabel || LEVEL_TAG[badges.maxLevel]?.text || "未知"}`,
      `可播放：${badges.canPlay === false ? "否" : "是"}`,
      `可下载：${badges.canDownload === false ? "否" : "是"}`,
      `费用：${badges.fee === 1 || badges.fee === 8 ? "VIP" : badges.fee === 4 ? "付费" : "免费"}`
    ];
    if (song.album) parts.push(`专辑：${song.album}`);
    return parts.join("\n");
  }

  function renderSongTable(songs, options = {}) {
    if (!songs.length) return renderInlineEmpty("暂无歌曲", "换一个页面看看。");
    const rows = songs
      .map((song, index) => {
        const active = state.current?.id === song.id;
        const playing = active && !audio.paused;
        const tag = LEVEL_TAG[song.maxLevel] || null;
        const liked = state.likedIds.has(song.id);
        const selected = state.playlistSelected.has(String(song.id));
        return `
          <div class="song-row ${active ? "active" : ""} ${selected ? "selected" : ""}" data-index="${index}" data-id="${esc(song.id)}" title="${esc(songDetailTitle(song))}">
            <span class="song-index">${
              options.selectable
                ? `<input class="song-select" type="checkbox" data-song-select="${esc(song.id)}" ${selected ? "checked" : ""} aria-label="选择歌曲" />`
                : playing
                  ? equalizerMarkup()
                  : index + 1
            }</span>
            <div class="song-title-cell">
              <span class="song-thumb"><img src="${esc(imgUrl(song.cover, 100))}" alt="" loading="lazy" /></span>
              <span class="song-copy">
                <span class="song-name-line"><strong>${esc(song.name)}</strong>${songBadgeMarkup(song)}</span>
                <small>${esc(song.artistText)}${song.alia?.length ? ` · ${esc(song.alia.join(" / "))}` : ""}</small>
              </span>
            </div>
            <span class="song-album" data-album-link="${esc(song.albumId || "")}">${esc(song.album || "—")}</span>
            <span class="song-quality">${tag ? `<span class="quality-tag ${tag.className}">${tag.text}</span>` : ""}${song.badges?.trial ? `<span class="quality-trial">试听</span>` : ""}</span>
            <span class="song-duration">${formatTime((song.duration || 0) / 1000)}</span>
            <span class="row-actions-cell">
              <button class="row-parse" data-play-next="${esc(song.id)}" type="button" aria-label="下一首播放" title="下一首播放">${icon("list")}</button>
              <button class="row-parse" data-parse-song-id="${esc(song.id)}" type="button" aria-label="一键解析" title="音质解析">${icon("wave")}</button>
              <button class="row-like ${liked ? "liked" : ""}" data-like="${esc(song.id)}" type="button" aria-label="喜欢" title="喜欢/取消喜欢">${icon(liked ? "heart-fill" : "heart")}</button>
              <button class="row-more" data-song-more="${esc(song.id)}" type="button" aria-label="更多操作" title="更多操作">${icon("more")}</button>
            </span>
          </div>`;
      })
      .join("");

    return `
      <div class="song-table">
        <div class="song-table-head"><span>#</span><span>标题</span><span>专辑</span><span>音质</span><span>时长</span><span></span></div>
        ${rows}
      </div>`;
  }

  function renderInlineEmpty(title, copy) {
    return `<div class="empty-state" style="min-height:240px"><span class="empty-icon">${icon("music")}</span><h2>${esc(title)}</h2><p>${esc(copy)}</p></div>`;
  }

  /* ---------------- private roam / heart / API console / MV ---------------- */

  async function loadFmPage(refresh = false) {
    if (!state.user) {
      renderLoginPrompt("登录后开启私人漫游", "私人漫游会根据你的听歌偏好持续推荐歌曲。");
      return;
    }
    if (!refresh && state.fmSongs.length) {
      renderFmPage();
      return;
    }
    renderLoading();
    try {
      const batches = await Promise.all([
        api("/api/personal-fm"),
        api("/api/personal-fm"),
        api("/api/personal-fm"),
        api("/api/personal-fm")
      ]);
      const seen = new Set();
      const songs = [];
      for (const batch of batches) {
        for (const song of batch.songs || []) {
          if (seen.has(song.id)) continue;
          seen.add(song.id);
          songs.push(song);
        }
      }
      state.fmSongs = songs;
      state.pageSongs = state.fmSongs;
      if (state.route.name === "fm") renderFmPage();
    } catch (error) {
      if (state.route.name === "fm") renderError(error?.message || "私人漫游加载失败");
    }
  }

  function renderFmPage() {
    const songs = state.fmSongs || [];
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="fm-hero">
          <div class="fm-orb">${icon("spark")}</div>
          <div class="fm-copy">
            <p class="eyebrow">PRIVATE ROAM</p>
            <h1>私人漫游</h1>
            <p>根据你的口味持续推荐。播放完当前列表后，再点一次换一批。</p>
            <div class="detail-actions">
              <button class="primary-button" data-play-all type="button">${icon("play")}播放这批</button>
              <button class="ghost-button" data-fm-refresh type="button">${icon("refresh")}换一批</button>
              <button class="ghost-button" data-nav="heart" type="button">${icon("spark")}心动模式</button>
            </div>
          </div>
        </div>
        <div class="section-head"><div><h2>为你漫游</h2><p>${songs.length} 首歌曲</p></div></div>
        ${songs.length ? renderSongTable(songs) : renderInlineEmpty("暂时没有漫游歌曲", "稍后再试，或先播放几首歌让系统更了解你。")}
      </div>`;
  }

  function renderHeartPage() {
    const current = state.current;
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="fm-hero heart-hero">
          <div class="fm-orb">${icon("heart-fill")}</div>
          <div class="fm-copy">
            <p class="eyebrow">HEARTBEAT MODE</p>
            <h1>心动模式</h1>
            <p>以当前歌曲为种子，从你的歌单里找相似又心动的歌。</p>
            <div class="detail-actions">
              <button class="primary-button" data-heart-start type="button" ${current ? "" : "disabled"}>${icon("spark")}${current ? `从《${esc(current.name)}》开始` : "先播放一首歌"}</button>
              <button class="ghost-button" data-nav="fm" type="button">${icon("spark")}私人漫游</button>
            </div>
          </div>
        </div>
        <div class="heart-preview">
          <h2>心动提示</h2>
          <p>心动模式会读取你喜欢的音乐歌单，并根据当前歌曲的旋律、节奏和风格生成推荐。登录状态与歌单权限会影响推荐结果。</p>
          <div class="heart-steps">
            <span><em>1</em>播放任意歌曲</span>
            <span><em>2</em>点击开始</span>
            <span><em>3</em>自动加入播放队列</span>
          </div>
        </div>
      </div>`;
  }

  async function startHeartMode() {
    if (!state.current?.id) {
      showToast("先播放一首歌，再开启心动模式");
      return;
    }
    showToast("正在生成心动歌单…");
    try {
      const data = await api(
        `/api/heart?start=${encodeURIComponent(state.current.id)}&count=20`
      );
      const songs = data.songs || [];
      if (!songs.length) {
        showToast("没有找到心动歌曲，换一首歌试试");
        return;
      }
      state.pageSongs = songs;
      playQueue(songs, 0);
      showToast(`心动模式已开始，共 ${songs.length} 首`);
    } catch (error) {
      showToast(error?.message || "心动模式启动失败");
    }
  }

  function renderMvPage(data) {
    const mv = data.mv || {};
    els.page.innerHTML = `
      <div class="page-inner">
        <div class="page-head">
          <div><p class="eyebrow">MUSIC VIDEO</p><h1>${esc(mv.name || "MV")}</h1><p class="sub">${esc(mv.artist || "网易云音乐")} · ${formatCount(mv.playCount || 0)} 次播放</p></div>
          <button class="ghost-button" data-back type="button">${icon("arrow-left")}返回</button>
        </div>
        <div class="mv-page-player">
          ${data.url ? `<video src="${esc(data.url)}" controls autoplay playsinline preload="metadata"></video>` : renderInlineEmpty("MV 地址暂不可用", "可能受版权或地区限制。")}
        </div>
        ${mv.briefDesc ? `<p class="detail-desc">${esc(mv.briefDesc)}</p>` : ""}
      </div>`;
  }

  const API_PATH_MAP = {
    "/search": "/api/cloudsearch/pc",
    "/search/suggest": "/api/search/suggest/web",
    "/search/hot": "/api/hotsearchlist/get",
    "/song/url/v1": "/api/song/enhance/player/url/v1",
    "/song/detail": "/api/v3/song/detail",
    "/song/lyric": "/api/song/lyric",
    "/lyric": "/api/song/lyric",
    "/playlist/detail": "/api/v6/playlist/detail",
    "/playlist/track/all": "/api/v6/playlist/detail",
    "/playlist/create": "/api/playlist/create",
    "/playlist/tracks": "/api/playlist/manipulate/tracks",
    "/playlist/subscribe": "/api/playlist/subscribe",
    "/user/account": "/api/nuser/account/get",
    "/user/playlist": "/api/user/playlist",
    "/user/cloud": "/api/v1/cloud/get",
    "/user/detail": "/api/v1/user/detail/{uid}",
    "/user/subcount": "/api/subcount",
    "/user/level": "/api/user/level",
    "/toplist": "/api/toplist",
    "/toplist/detail": "/api/toplist/detail",
    "/personalized": "/api/personalized/playlist",
    "/personalized/newsong": "/api/personalized/newsong",
    "/personalized/mv": "/api/personalized/mv",
    "/personalized/privatecontent": "/api/personalized/privatecontent",
    "/recommend/songs": "/api/v1/discovery/recommend/songs",
    "/recommend/resource": "/api/v1/discovery/recommend/resource",
    "/album": "/api/v1/album/{id}",
    "/artists": "/api/v1/artist/{id}",
    "/artist/songs": "/api/v1/artist/songs",
    "/artist/albums": "/api/artist/albums/{id}",
    "/artist/mvs": "/api/artist/mvs",
    "/artist/sub": "/api/artist/sub",
    "/artist/sublist": "/api/artist/sublist",
    "/mv/detail": "/api/v1/mv/detail",
    "/mv/url": "/api/song/enhance/play/mv/url",
    "/mv/all": "/api/mv/all",
    "/comment/music": "/api/v1/resource/comments/R_SO_4_{id}",
    "/comment/playlist": "/api/v1/resource/comments/A_PL_0_{id}",
    "/comment/album": "/api/v1/resource/comments/R_AL_3_{id}",
    "/comment/mv": "/api/v1/resource/comments/R_MV_5_{id}",
    "/like": "/api/radio/like",
    "/likelist": "/api/song/like/get",
    "/personal_fm": "/api/v1/radio/get",
    "/playmode/intelligence/list": "/api/playmode/intelligence/list",
    "/cloud": "/api/cloud/upload/check",
    "/cloud/match": "/api/cloud/user/song/match",
    "/cloud/delete": "/api/cloud/del",
    "/banner": "/api/v2/banner/get",
    "/album/new": "/api/album/new",
    "/playlist/catlist": "/api/playlist/catalogue",
    "/playlist/list": "/api/playlist/list",
    "/dj/recommend": "/api/djradio/recommend/v1",
    "/event": "/api/v1/event/get",
    "/msg/private": "/api/msg/private/users"
  };

  async function loadApiCatalog() {
    if (state.apiCatalog) return;
    try {
      const [catalogResponse, mapResponse] = await Promise.all([
        fetch("/api-catalog.json"),
        fetch("/api-map.json").catch(() => null)
      ]);
      state.apiCatalog = await catalogResponse.json();
      state.apiPathMap = mapResponse ? await mapResponse.json() : {};
      if (!state.apiSelected) {
        state.apiSelected =
          state.apiCatalog.find((item) => item.path === "/toplist") ||
          state.apiCatalog.find((item) => item.path === "/search") ||
          state.apiCatalog.find((item) => item.method === "GET" && !item.path.includes("login")) ||
          state.apiCatalog[0] ||
          null;
      }
    } catch {
      state.apiCatalog = [];
      state.apiPathMap = {};
    }
  }

  function apiCategories() {
    return ["全部", ...new Set((state.apiCatalog || []).map((item) => item.category))];
  }

  function renderApiEndpointList() {
    const query = (state.apiQuery || "").toLowerCase();
    const items = (state.apiCatalog || []).filter((item) => {
      if (state.apiCategory !== "全部" && item.category !== state.apiCategory) return false;
      if (!query) return true;
      return `${item.name} ${item.path} ${item.description}`.toLowerCase().includes(query);
    });
    if (!items.length) return '<p class="muted-copy">没有匹配的接口</p>';
    return items
      .slice(0, 300)
      .map(
        (item) => `<button class="api-endpoint ${state.apiSelected && state.apiSelected.path === item.path && state.apiSelected.method === item.method ? "active" : ""}" data-api-path="${esc(`${item.method} ${item.path}`)}" type="button">
          <em class="api-method ${item.method.toLowerCase()}">${esc(item.method)}</em>
          <span><strong>${esc(item.name)}</strong><small>${esc(item.path)}</small></span>
        </button>`
      )
      .join("");
  }

  function apiDefaultParams(endpoint) {
    const params = {};
    for (const param of endpoint?.params || []) {
      if (param.default !== undefined && param.default !== null && param.default !== "") {
        params[param.name] = param.default;
      } else {
        params[param.name] = "";
      }
    }
    if (endpoint?.path === "/search") {
      params.s = params.keywords || params.s || "";
      delete params.keywords;
    }
    if (endpoint?.path === "/song/url/v1" && params.id !== undefined) {
      params.ids = `[${params.id}]`;
      params.encodeType = "flac";
      delete params.id;
    }
    if (endpoint?.path === "/song/detail" && params.ids !== undefined) {
      params.c = JSON.stringify(
        String(params.ids)
          .split(",")
          .filter(Boolean)
          .map((id) => ({ id: id.trim() }))
      );
    }
    return params;
  }

  function apiUpstreamPath(endpoint) {
    if (!endpoint) return "";
    const params = apiDefaultParams(endpoint);
    const mapped =
      state.apiPathMap?.[endpoint.path] ||
      API_PATH_MAP[endpoint.path] ||
      `/api${endpoint.path}`;
    return mapped
      .replace("{uid}", params.uid || state.user?.userId || "")
      .replace("{id}", params.id || params.uid || params.songId || params.pid || "");
  }

  function renderApiConsole() {
    const catalog = state.apiCatalog || [];
    if (!catalog.length) {
      els.page.innerHTML = `<div class="page-inner"><div class="loading-state"><span class="spinner"></span><span>正在加载接口目录…</span></div></div>`;
      return;
    }
    const selected = state.apiSelected;
    const result = state.apiResult;
    els.page.innerHTML = `
      <div class="page-inner api-page">
        <div class="page-head">
          <div><p class="eyebrow">API CONSOLE / ${catalog.length} ENDPOINTS</p><h1>API 控制台</h1><p class="sub">覆盖 NeteaseCloudMusicApi 文档的 ${catalog.length} 个接口。选择接口、填写参数、查看原始 JSON。</p></div>
          <span class="date-chip">${apiCategories().length - 1} 个分类</span>
        </div>
        <div class="api-layout">
          <aside class="api-sidebar">
            <input id="apiSearchInput" type="search" value="${esc(state.apiQuery || "")}" placeholder="搜索接口名称或路径" />
            <div class="api-categories">
              ${apiCategories()
                .map(
                  (category) =>
                    `<button class="${state.apiCategory === category ? "active" : ""}" data-api-category="${esc(category)}" type="button">${esc(category)}</button>`
                )
                .join("")}
            </div>
            <div class="api-endpoint-list" id="apiEndpointList">${renderApiEndpointList()}</div>
          </aside>
          <section class="api-main">
            ${
              selected
                ? `<div class="api-detail-head">
                    <em class="api-method ${selected.method.toLowerCase()}">${esc(selected.method)}</em>
                    <div><h2>${esc(selected.name)}</h2><p>${esc(selected.description || "暂无说明")}</p></div>
                  </div>
                  <div class="api-doc-path"><code>${esc(selected.method)} ${esc(selected.path)}</code><button class="text-button" data-copy-api-path type="button">复制</button></div>
                  <label class="field"><span>上游接口路径</span><input id="apiUpstreamInput" type="text" value="${esc(apiUpstreamPath(selected))}" spellcheck="false" /></label>
                  <label class="field"><span>参数 JSON</span><textarea id="apiParamsInput" rows="10" spellcheck="false">${esc(JSON.stringify(apiDefaultParams(selected), null, 2))}</textarea></label>
                  <div class="api-run-row">
                    <button class="primary-button" data-api-run type="button" ${state.apiRunning ? "disabled" : ""}>${icon("play")}${state.apiRunning ? "请求中…" : "执行接口"}</button>
                    <span>只允许 /api/ 开头的网易云接口，登录态自动附带。</span>
                  </div>
                  ${
                    result
                      ? `<div class="api-result">
                          <div class="api-result-head"><strong>响应</strong><span>${result.took || 0} ms · ${result.path || ""}</span></div>
                          <pre>${esc(JSON.stringify(result.data, null, 2))}</pre>
                        </div>`
                      : ""
                  }`
                : `<div class="api-empty">
                    <span class="api-empty-icon">${icon("wave")}</span>
                    <h2>选择一个接口开始调试</h2>
                    <p>左侧列出文档中的全部接口。选择后可编辑上游路径与参数，直接调用当前登录账号的网易云接口。</p>
                    <p class="muted-copy">提示：部分接口需要特定参数结构或加密方式，控制台会尽量透传并展示原始返回。</p>
                  </div>`
            }
          </section>
        </div>
      </div>`;
  }

  async function runApiConsole() {
    if (!state.apiSelected) return;
    const path = $("apiUpstreamInput")?.value.trim();
    const raw = $("apiParamsInput")?.value.trim() || "{}";
    if (!path) {
      showToast("请填写上游接口路径");
      return;
    }
    let params;
    try {
      params = JSON.parse(raw || "{}");
    } catch {
      showToast("参数不是合法的 JSON");
      return;
    }
    state.apiRunning = true;
    renderApiConsole();
    try {
      const data = await postJson("/api/ncm", { path, params });
      state.apiResult = data;
    } catch (error) {
      state.apiResult = {
        path,
        took: 0,
        data: { error: error?.message || "请求失败" }
      };
    } finally {
      state.apiRunning = false;
      renderApiConsole();
    }
  }

  /* ---------------- player ---------------- */

  function playIndex(index) {
    const song = state.pageSongs[index];
    if (!song) return;
    if (state.current?.id === song.id && audio.src) {
      togglePlay();
      return;
    }
    state.queue = state.pageSongs.slice();
    state.queueIndex = index;
    loadTrack(song);
  }

  function setQuality(level) {
    if (!QUALITY[level]) return;
    state.level = level;
    els.qualitySelect.value = level;
    els.npQualitySelect.value = level;
    writePref("yx-level", level);
    if (state.current) {
      loadTrack(state.current, {
        autoplay: !audio.paused,
        seek: audio.currentTime || 0
      });
    }
  }

  function playQueue(songs, index = 0) {
    if (!songs.length) return;
    state.queue = songs.slice();
    state.queueIndex = index;
    loadTrack(songs[index]);
  }

  async function loadTrack(song, options = {}) {
    if (!song) return;
    const seq = ++state.loadSeq;
    const autoplay = options.autoplay !== false;
    const seek = Number(options.seek || 0);
    const wasPlaying = !audio.paused;

    state.current = { ...song };
    state.audioInfo = null;
    state.pendingSeek = seek;
    renderPlayer();
    renderNowPlaying(false);

    try {
      const data = await api(
        `/api/song?id=${encodeURIComponent(song.id)}&level=${encodeURIComponent(
          state.level
        )}`
      );
      if (seq !== state.loadSeq) return;

      state.current = { ...song, ...(data.song || {}) };
      state.audioInfo = data.audio || null;
      renderPlayer();
      renderNowPlaying(false);
      applyCoverColor(state.current.cover);
      updateMvButton();

      if (!data.audio?.url) {
        showToast(
          data.audioError || "当前歌曲没有可用音频，可能受版权或账号限制"
        );
        updatePlayerIcon();
        return;
      }

      if (!audio.paused) audio.pause();
      audio.volume = state.fadeEnabled ? 0 : state.volume;
      audio.src = data.audio.url;
      audio.load();
      audio.playbackRate = state.playbackRate;
      resetABLoop();
      loadLyrics(state.current.id);
      updateMediaSession(state.current);
      recordRecent(state.current);
      syncRows();
      updateQueueUI();

      if (autoplay || wasPlaying) {
        try {
          await audio.play();
        } catch {
          showToast("浏览器阻止了自动播放，请点击播放按钮");
        }
      }
    } catch (error) {
      if (seq !== state.loadSeq) return;
      state.audioInfo = null;
      showToast(error?.message || "解析音频失败");
      updatePlayerIcon();
      syncRows();
    }
  }

  function renderPlayer() {
    const song = state.current;
    if (!song) {
      els.playerTitle.textContent = "未播放";
      els.playerArtists.textContent = "选择一首歌开始";
      els.playerAvatar.classList.remove("has-image");
      els.playerCoverImg.removeAttribute("src");
      els.songLink.href = "https://music.163.com";
      els.playerLike.classList.remove("liked");
      if (els.mvBtn) els.mvBtn.hidden = true;
      return;
    }

    els.playerTitle.textContent = song.name || "未知歌曲";
    els.playerArtists.textContent = song.artistText || "未知歌手";
    if (els.mvBtn) els.mvBtn.hidden = !song.mvid;
    if (els.playerMoreMv) els.playerMoreMv.hidden = !song.mvid;
    const externalLink = els.playerMoreMenu.querySelector(
      '[data-player-action="external"]'
    );
    if (externalLink) {
      externalLink.href = `https://music.163.com/#/song?id=${encodeURIComponent(song.id)}`;
    }
    els.songLink.href = `https://music.163.com/#/song?id=${encodeURIComponent(song.id)}`;
    els.playerLike.classList.toggle("liked", state.likedIds.has(song.id));

    const cover = imgUrl(song.cover, 96);
    els.playerAvatar.classList.toggle("has-image", Boolean(cover));
    if (cover) {
      els.playerCoverImg.onerror = () =>
        els.playerAvatar.classList.remove("has-image");
      els.playerCoverImg.src = cover;
    } else {
      els.playerCoverImg.removeAttribute("src");
    }

    document.title = `${song.name || "声屿"} · 声屿`;
  }

  function updateMvButton() {
    if (els.mvBtn) els.mvBtn.hidden = !state.current?.mvid;
    if (els.playerMoreMv) els.playerMoreMv.hidden = !state.current?.mvid;
  }

  function renderNowPlaying(open = false) {
    const song = state.current;
    if (!song) {
      els.npTitle.textContent = "未播放";
      els.npArtists.textContent = "选择一首歌开始";
      els.npAlbum.textContent = "";
      els.npQuality.textContent = "—";
      return;
    }

    els.npTitle.textContent = song.name || "未知歌曲";
    els.npArtists.textContent = song.artistText || "未知歌手";
    els.npAlbum.textContent = song.album || "";
    els.npQualitySelect.value = state.level;
    const cover = imgUrl(song.cover, 700);
    if (cover) {
      els.npCover.src = cover;
      els.npCover.parentElement.classList.remove("no-image");
      els.npBackdrop.style.backgroundImage = `url("${cover.replace(
        /["\\\n\r]/g,
        ""
      )}")`;
    } else {
      els.npCover.removeAttribute("src");
      els.npCover.parentElement.classList.add("no-image");
      els.npBackdrop.style.backgroundImage = "";
    }

    const info = state.audioInfo;
    if (info) {
      const label = info.actualLabel || QUALITY[info.actualLevel]?.label || "—";
      els.npQuality.textContent = info.trialSeconds
        ? `${label} · 试听 ${info.trialSeconds}s`
        : `${label} · ${formatBitrate(info.br)}${info.fallback ? " · 回落" : ""}`;
    } else {
      els.npQuality.textContent = "解析中…";
    }
    updateNpIcon();

    if (open) {
      els.nowPlaying.hidden = false;
      updateActiveLyric(audio.currentTime || 0, true);
    }
  }

  function openMobileDrawer() {
    if (!els.mobileDrawer) return;
    els.mobileDrawer.hidden = false;
    document.body.classList.add("mobile-drawer-open");
  }

  function closeMobileDrawer() {
    if (!els.mobileDrawer) return;
    els.mobileDrawer.hidden = true;
    document.body.classList.remove("mobile-drawer-open");
  }

  function openNowPlaying() {
    if (!state.current) {
      showToast("先播放一首歌");
      return;
    }
    els.nowPlaying.hidden = false;
    renderNowPlaying(false);
    updateActiveLyric(audio.currentTime || 0, true);
  }

  function closeNowPlaying() {
    els.nowPlaying.hidden = true;
  }

  function togglePlay() {
    if (!state.current) {
      if (state.pageSongs.length) playIndex(0);
      else showToast("先选择一首歌");
      return;
    }
    if (!audio.src) {
      loadTrack(state.current, { autoplay: true, seek: 0 });
      return;
    }
    if (audio.paused) audio.play().catch(() => showToast("播放失败"));
    else if (state.fadeEnabled) {
      fadeAudioTo(0, 260);
      window.setTimeout(() => {
        if (!audio.paused) audio.pause();
      }, 270);
    } else audio.pause();
  }

  function playAdjacent(direction) {
    if (!state.queue.length) {
      if (!state.pageSongs.length) return;
      state.queue = state.pageSongs.slice();
      state.queueIndex = Math.max(
        0,
        state.pageSongs.findIndex((song) => song.id === state.current?.id)
      );
    }

    if (direction > 0 && state.playMode === "shuffle" && state.queue.length > 1) {
      playRandomTrack();
      return;
    }

    let index = state.queueIndex;
    if (index < 0) {
      index = state.queue.findIndex((song) => song.id === state.current?.id);
    }
    if (index < 0) index = 0;
    const next =
      (index + direction + state.queue.length) % state.queue.length;
    state.queueIndex = next;
    loadTrack(state.queue[next]);
  }

  function playRandomTrack() {
    if (!state.queue.length) return;
    if (state.queue.length === 1) {
      state.queueIndex = 0;
      loadTrack(state.queue[0]);
      return;
    }
    let next = state.queueIndex;
    while (next === state.queueIndex) {
      next = Math.floor(Math.random() * state.queue.length);
    }
    state.queueIndex = next;
    loadTrack(state.queue[next]);
  }

  function replayCurrent() {
    if (!state.current) return;
    try {
      audio.currentTime = 0;
      audio.play().catch(() => showToast("播放失败"));
    } catch {
      showToast("播放失败");
    }
  }

  function handlePlaybackEnded() {
    if (state.playMode === "single") {
      replayCurrent();
      return;
    }
    if (state.playMode === "shuffle" && state.queue.length > 1) {
      playRandomTrack();
      return;
    }
    if (state.queue.length > 1) {
      playAdjacent(1);
      return;
    }
    replayCurrent();
  }

  function cyclePlayMode() {
    const order = ["loop", "single", "shuffle"];
    const current = order.indexOf(state.playMode);
    state.playMode = order[(current + 1) % order.length];
    writePref("sy-play-mode", state.playMode);
    updatePlayModeUI();
    showToast(
      state.playMode === "single"
        ? "单曲循环"
        : state.playMode === "shuffle"
          ? "随机播放"
          : "列表循环"
    );
  }

  function updatePlayModeUI() {
    const mode = state.playMode;
    const iconName =
      mode === "single" ? "repeat-one" : mode === "shuffle" ? "shuffle" : "repeat";
    const label =
      mode === "single" ? "单曲循环" : mode === "shuffle" ? "随机播放" : "列表循环";
    els.playModeIcon.innerHTML = `<use href="#i-${iconName}"></use>`;
    els.playModeBtn.setAttribute("aria-label", label);
    els.playModeBtn.title = label;
    els.playModeBtn.classList.toggle("is-active", mode !== "loop");
  }

  function clearSleepTimer() {
    if (state.sleepTimerId) {
      window.clearTimeout(state.sleepTimerId);
      state.sleepTimerId = 0;
    }
    state.sleepMinutes = 0;
    if (els.sleepTimerBtn) {
      els.sleepTimerBtn.classList.remove("is-active");
      els.sleepTimerBtn.title = "睡眠定时：关闭";
      els.sleepTimerBtn.setAttribute("aria-label", "睡眠定时：关闭");
    }
    const menuLabel = els.playerMoreMenu?.querySelector(
      '[data-player-action="sleep"] span'
    );
    if (menuLabel) menuLabel.textContent = "睡眠定时";
  }

  const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];

  function updatePlaybackRateUI() {
    const label = els.playerMoreMenu?.querySelector("[data-rate-label]");
    if (label) label.textContent = `播放速度 ${state.playbackRate.toFixed(2).replace(/0$/, "")}×`;
  }

  function cyclePlaybackRate() {
    const index = PLAYBACK_RATES.indexOf(state.playbackRate);
    const next = PLAYBACK_RATES[(index + 1) % PLAYBACK_RATES.length];
    state.playbackRate = next;
    audio.playbackRate = next;
    writePref("sy-playback-rate", String(next));
    updatePlaybackRateUI();
    showToast(`播放速度 ${next.toFixed(2).replace(/0$/, "")}×`);
  }

  function updateABLoopUI() {
    const label = els.playerMoreMenu?.querySelector("[data-ab-label]");
    if (!label) return;
    if (state.abLoopA === null) {
      label.textContent = "AB 循环";
    } else if (state.abLoopB === null) {
      label.textContent = `AB：A ${formatTime(state.abLoopA)}，再点设 B`;
    } else {
      label.textContent = `AB 循环 ${formatTime(state.abLoopA)}–${formatTime(state.abLoopB)}`;
    }
  }

  function resetABLoop() {
    state.abLoopA = null;
    state.abLoopB = null;
    updateABLoopUI();
  }

  function cycleABLoop() {
    if (!state.current) {
      showToast("先播放一首歌");
      return;
    }
    const now = audio.currentTime || 0;
    if (state.abLoopA === null) {
      state.abLoopA = now;
      state.abLoopB = null;
      showToast(`A 点已设为 ${formatTime(now)}`);
    } else if (state.abLoopB === null) {
      if (now <= state.abLoopA + 0.5) {
        showToast("B 点需要晚于 A 点");
        return;
      }
      state.abLoopB = now;
      showToast(`AB 循环：${formatTime(state.abLoopA)} – ${formatTime(now)}`);
    } else {
      resetABLoop();
      showToast("AB 循环已关闭");
    }
    updateABLoopUI();
  }

  function cycleSleepTimer() {
    const order = [0, 15, 30, 60];
    const current = order.indexOf(state.sleepMinutes);
    const next = order[(current + 1) % order.length];
    if (state.sleepTimerId) {
      window.clearTimeout(state.sleepTimerId);
      state.sleepTimerId = 0;
    }
    state.sleepMinutes = next;
    if (!next) {
      clearSleepTimer();
      showToast("睡眠定时已关闭");
      return;
    }
    state.sleepTimerId = window.setTimeout(() => {
      audio.pause();
      clearSleepTimer();
      showToast("睡眠定时结束，已暂停播放");
    }, next * 60 * 1000);
    els.sleepTimerBtn.classList.add("is-active");
    els.sleepTimerBtn.title = `睡眠定时：${next} 分钟后暂停`;
    els.sleepTimerBtn.setAttribute("aria-label", `睡眠定时：${next} 分钟后暂停`);
    const menuLabel = els.playerMoreMenu?.querySelector(
      '[data-player-action="sleep"] span'
    );
    if (menuLabel) menuLabel.textContent = `${next} 分钟后暂停`;
    showToast(`睡眠定时：${next} 分钟后暂停`);
  }

  function updatePlayerIcon() {
    const playing = Boolean(state.current && audio.src && !audio.paused);
    els.playIcon.innerHTML = `<use href="#i-${playing ? "pause" : "play"}"></use>`;
    els.playBtn.setAttribute("aria-label", playing ? "暂停" : "播放");
    updateNpIcon();
    els.player.classList.toggle("is-playing", playing);
  }

  function updateNpIcon() {
    const playing = Boolean(state.current && audio.src && !audio.paused);
    els.npPlayIcon.innerHTML = `<use href="#i-${playing ? "pause" : "play"}"></use>`;
    if (els.mobilePlayBtn) {
      els.mobilePlayBtn.innerHTML = `<svg><use href="#i-${playing ? "pause" : "play"}"></use></svg>`;
    }
  }

  function syncRows() {
    const currentId = state.current?.id;
    const playing = Boolean(currentId && audio.src && !audio.paused);

    for (const row of els.page.querySelectorAll(".song-row[data-index]")) {
      const active = row.dataset.id === currentId;
      row.classList.toggle("active", active);
      const index = row.querySelector(".song-index");
      if (index && !index.querySelector(".song-select")) {
        index.innerHTML = active && playing ? equalizerMarkup() : String(Number(row.dataset.index) + 1);
      }
      const like = row.querySelector(".row-like");
      if (like) {
        const liked = state.likedIds.has(row.dataset.id);
        like.classList.toggle("liked", liked);
        like.innerHTML = icon(liked ? "heart-fill" : "heart");
      }
    }
  }

  function seekFromRange(range) {
    return () => {
      if (!state.duration) return;
      audio.currentTime = (Number(range.value) / 1000) * state.duration;
    };
  }

  function updateProgressUI(current, duration) {
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    const safeCurrent = Number.isFinite(current) && current > 0 ? current : 0;
    const ratio = safeDuration ? Math.min(1, safeCurrent / safeDuration) : 0;

    els.currentTime.textContent = formatTime(safeCurrent);
    els.duration.textContent = formatTime(safeDuration);
    els.npCurrent.textContent = formatTime(safeCurrent);
    els.npDuration.textContent = formatTime(safeDuration);
    els.progress.value = String(Math.round(ratio * 1000));
    els.npProgress.value = String(Math.round(ratio * 1000));
    els.progress.style.setProperty("--progress", `${Math.round(ratio * 100)}%`);
    els.npProgress.style.setProperty("--progress", `${Math.round(ratio * 100)}%`);
    updateMediaPosition();
  }

  function fadeAudioTo(target, duration = 400) {
    if (state.fadeTimer) {
      window.clearInterval(state.fadeTimer);
      state.fadeTimer = 0;
    }
    const start = audio.volume;
    const end = Math.max(0, Math.min(Number(target) || 0, 1));
    const started = performance.now();
    state.fadeTimer = window.setInterval(() => {
      const progress = Math.min(1, (performance.now() - started) / duration);
      audio.volume = start + (end - start) * progress;
      if (progress >= 1) {
        window.clearInterval(state.fadeTimer);
        state.fadeTimer = 0;
        audio.volume = end;
      }
    }, 30);
  }

  function updateVolumeUI(volume) {
    const normalized = Math.max(0, Math.min(volume, 1));
    els.volume.style.setProperty("--progress", `${Math.round(normalized * 100)}%`);
    els.muteBtn.innerHTML = icon(normalized === 0 ? "muted" : "volume");
  }

  function updateMediaPosition() {
    if (!("mediaSession" in navigator) || !state.duration || audio.paused) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: state.duration,
        playbackRate: audio.playbackRate || 1,
        position: Math.min(audio.currentTime || 0, state.duration)
      });
    } catch {
      /* ignore */
    }
  }

  function updateMediaSession(song) {
    if (!("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.name || "未知歌曲",
        artist: song.artistText || "未知歌手",
        album: song.album || "",
        artwork: song.cover
          ? [{ src: imgUrl(song.cover, 500), sizes: "500x500", type: "image/jpeg" }]
          : []
      });
    } catch {
      /* ignore */
    }
  }

  /* ---------------- lyrics ---------------- */

  async function openDesktopLyrics() {
    if (state.desktopLyricsWindow && !state.desktopLyricsWindow.closed) {
      state.desktopLyricsWindow.focus();
      return;
    }
    try {
      let win;
      if ("documentPictureInPicture" in window) {
        win = await window.documentPictureInPicture.requestWindow({
          width: 820,
          height: 190
        });
        const style = win.document.createElement("style");
        style.textContent = `
          html,body{margin:0;height:100%;background:#0b1018;overflow:hidden}
          body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"PingFang SC","Microsoft YaHei",sans-serif;text-align:center;color:#fff}
          #line{font-size:30px;font-weight:700;text-shadow:0 2px 18px rgba(255,91,98,.5);line-height:1.5}
          #next{margin-top:12px;color:rgba(255,255,255,.45);font-size:17px}
          #brand{position:fixed;right:14px;bottom:10px;color:rgba(255,255,255,.3);font-size:10px;letter-spacing:.1em}
        `;
        win.document.head.appendChild(style);
      } else {
        win = window.open("", "shengyu-desktop-lyrics", "width=820,height=190");
        if (!win) throw new Error("弹窗被浏览器拦截");
        win.document.write(`<!doctype html><html><head><title>声屿桌面歌词</title><style>
          html,body{margin:0;height:100%;background:#0b1018;overflow:hidden}
          body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"PingFang SC","Microsoft YaHei",sans-serif;text-align:center;color:#fff}
          #line{font-size:30px;font-weight:700;text-shadow:0 2px 18px rgba(255,91,98,.5);line-height:1.5}
          #next{margin-top:12px;color:rgba(255,255,255,.45);font-size:17px}
          #brand{position:fixed;right:14px;bottom:10px;color:rgba(255,255,255,.3);font-size:10px;letter-spacing:.1em}
        </style></head><body><div id="line">声屿桌面歌词</div><div id="next">播放歌曲后显示同步歌词</div><div id="brand">SHENGYU · DESKTOP LYRICS</div></body></html>`);
      }
      state.desktopLyricsWindow = win;
      win.document.body.innerHTML =
        '<div id="line">声屿桌面歌词</div><div id="next">播放歌曲后显示同步歌词</div><div id="brand">SHENGYU · DESKTOP LYRICS</div>';
      updateDesktopLyrics();
      showToast("桌面歌词已打开");
    } catch (error) {
      showToast(error?.message || "浏览器不支持桌面歌词");
    }
  }

  function updateDesktopLyrics() {
    const win = state.desktopLyricsWindow;
    if (!win || win.closed) return;
    try {
      const line = win.document.getElementById("line");
      const next = win.document.getElementById("next");
      if (!line) return;
      if (!state.current) {
        line.textContent = "声屿桌面歌词";
        next.textContent = "播放歌曲后显示同步歌词";
        return;
      }
      const index = state.activeLyric;
      const active = state.lyrics[index];
      const nextLine = state.lyrics[index + 1];
      line.textContent = active?.text || state.current.name || "声屿";
      next.textContent = nextLine?.text || `${state.current.name} · ${state.current.artistText || ""}`;
    } catch {
      /* ignore */
    }
  }

  function loadLyrics(songId) {
    if (!songId || state.lyricSongId === songId) return;
    state.lyricSongId = songId;
    state.lyrics = [];
    state.lyricEls = [];
    state.activeLyric = -1;

    api(`/api/lyric?id=${encodeURIComponent(songId)}`)
      .then((data) => {
        if (state.current?.id !== songId) return;
        const lines = data.yrc ? parseYrc(data.yrc) : parseLrc(data.lrc || "");
        const translations = parseLrc(data.translated || "");
        const map = new Map(
          translations.map((line) => [line.time.toFixed(2), line.text])
        );
        renderLyrics(
          lines.map((line) => ({
            ...line,
            translation: map.get(line.time.toFixed(2)) || ""
          }))
        );
      })
      .catch(() => {
        if (state.current?.id === songId) renderLyrics([]);
      });
  }

  function parseYrc(text) {
    if (!text) return [];
    const lines = [];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.match(/^\[(\d+),(\d+)\](.*)$/);
      if (!line) continue;
      const start = Number(line[1]) / 1000;
      const duration = Number(line[2]) / 1000;
      const words = [];
      const wordPattern = /\((\d+),(\d+),\d+\)([^()]*)/g;
      for (const match of line[3].matchAll(wordPattern)) {
        const word = match[3];
        if (!word) continue;
        words.push({
          time: Number(match[1]) / 1000,
          duration: Number(match[2]) / 1000,
          text: word
        });
      }
      const content = words.map((word) => word.text).join("");
      if (!content) continue;
      lines.push({
        time: start,
        duration,
        text: content,
        words,
        translation: ""
      });
    }
    return lines.sort((a, b) => a.time - b.time);
  }

  function parseLrc(text) {
    if (!text) return [];
    const lines = [];
    const pattern = /\[(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?\]/g;
    for (const raw of text.split(/\r?\n/)) {
      const times = [...raw.matchAll(pattern)];
      if (!times.length) continue;
      const content = raw.replace(/\[[^\]]+\]/g, "").trim();
      if (!content) continue;
      for (const match of times) {
        const minutes = Number(match[1] || 0);
        const seconds = Number(match[2] || 0);
        const fraction = match[3]
          ? Number(`0.${match[3].padEnd(3, "0").slice(0, 3)}`)
          : 0;
        lines.push({
          time: minutes * 60 + seconds + fraction,
          text: content,
          translation: ""
        });
      }
    }
    return lines.sort((a, b) => a.time - b.time);
  }

  function renderLyrics(lines) {
    state.lyrics = lines;
    state.lyricEls = [];
    state.activeLyric = -1;
    els.npLyrics.replaceChildren();

    if (!lines.length) {
      const empty = document.createElement("p");
      empty.className = "lyric-empty";
      empty.textContent = "纯音乐 / 暂无歌词";
      els.npLyrics.appendChild(empty);
      return;
    }

    for (const line of lines) {
      const node = document.createElement("p");
      node.className = "lyric-line";
      node.dataset.time = String(line.time);
      if (line.words?.length) {
        for (const word of line.words) {
          const span = document.createElement("span");
          span.className = "lyric-word";
          span.dataset.time = String(word.time);
          span.dataset.duration = String(word.duration || 0);
          span.textContent = word.text;
          node.appendChild(span);
        }
      } else {
        node.appendChild(document.createTextNode(line.text));
      }
      if (line.translation) {
        const translation = document.createElement("span");
        translation.className = "lyric-translation";
        translation.textContent = line.translation;
        node.appendChild(translation);
      }
      els.npLyrics.appendChild(node);
      state.lyricEls.push(node);
    }

    updateActiveLyric(audio.currentTime || 0, true);
  }

  function updateActiveLyric(time, force = false) {
    if (!state.lyricEls.length) return;
    let low = 0;
    let high = state.lyricEls.length - 1;
    let index = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (state.lyrics[mid].time <= time + 0.12) {
        index = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    if (index === state.activeLyric && !force) {
      updateLyricWords(index, time);
      return;
    }
    state.lyricEls[state.activeLyric]?.classList.remove("active");
    const active = state.lyricEls[index];
    if (active) {
      active.classList.add("active");
      if (!els.nowPlaying.hidden) {
        const top =
          active.offsetTop -
          els.npLyrics.clientHeight / 2 +
          active.clientHeight / 2;
        els.npLyrics.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }
    }
    state.activeLyric = index;
    updateLyricWords(index, time);
    updateDesktopLyrics();
  }

  function updateLyricWords(index, time) {
    state.lyricEls.forEach((line, lineIndex) => {
      const words = line.querySelectorAll(".lyric-word");
      if (!words.length) return;
      for (const word of words) {
        const start = Number(word.dataset.time || 0);
        const duration = Number(word.dataset.duration || 0);
        const isActive = lineIndex === index && time >= start && time < start + Math.max(duration, 0.25);
        const isSung = lineIndex < index || (lineIndex === index && time >= start + Math.max(duration, 0.25));
        word.classList.toggle("active", isActive);
        word.classList.toggle("sung", isSung);
      }
    });
  }

  /* ---------------- queue ---------------- */

  function removeQueueItem(index) {
    if (!Number.isInteger(index) || index < 0 || index >= state.queue.length) {
      return;
    }
    state.queue.splice(index, 1);
    if (state.queueIndex > index) state.queueIndex -= 1;
    else if (state.queueIndex === index) {
      state.queueIndex = Math.min(state.queueIndex, state.queue.length - 1);
    }
    renderQueue();
    showToast("已从播放队列移除");
  }

  function renderQueue() {    els.queueCount.textContent = `${state.queue.length} 首`;
    if (!state.queue.length) {
      els.queueList.innerHTML =
        '<div class="empty-state" style="min-height:200px"><p>队列还是空的</p></div>';
      return;
    }
    els.queueList.innerHTML = state.queue
      .map(
        (song, index) => `
        <div class="queue-item ${state.current?.id === song.id ? "active" : ""}" data-queue-index="${index}" draggable="true">
          <span class="queue-drag" aria-hidden="true">⋮⋮</span>
          <img src="${esc(imgUrl(song.cover, 80))}" alt="" loading="lazy" />
          <span class="queue-copy"><strong>${esc(song.name)}</strong><span>${esc(song.artistText)}</span></span>
          <button class="queue-remove" data-queue-remove="${index}" type="button" aria-label="从队列移除">${icon("close")}</button>
        </div>`
      )
      .join("");
  }

  function updateQueueUI() {
    els.queueCount.textContent = `${state.queue.length} 首`;
    if (!els.queueDrawer.hidden) renderQueue();
  }

  /* ---------------- likes / recent ---------------- */

  async function toggleLike(song) {
    if (!state.user) {
      openLogin();
      return;
    }
    const liked = state.likedIds.has(song.id);
    try {
      await postJson("/api/like", { id: song.id, like: !liked });
      if (liked) state.likedIds.delete(song.id);
      else state.likedIds.add(song.id);
      renderPlayer();
      syncRows();
      showToast(liked ? "已取消喜欢" : "已添加到我喜欢的音乐");
    } catch (error) {
      if (error.status === 401) openLogin();
      else showToast(error.message || "操作失败");
    }
  }

  async function loadLikedIds() {
    if (!state.user) return;
    const epoch = state.authEpoch;
    try {
      const data = await api("/api/liked");
      if (epoch !== state.authEpoch || !state.user) return;
      state.likedIds = new Set((data.songs || []).map((song) => song.id));
      renderPlayer();
      syncRows();
    } catch {
      /* ignore */
    }
  }

  function recordRecent(song) {
    const recent = getRecent().filter((item) => item.id !== song.id);
    recent.unshift({ ...song });
    writeJsonPref("yx-recent", recent.slice(0, 100));
  }

  function getRecent() {
    try {
      const value = JSON.parse(readPref("yx-recent", "[]"));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function getCachedCloudSongs() {
    try {
      const value = JSON.parse(readPref("sy-cloud-cache", "[]"));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function getSearchHistory() {
    try {
      const value = JSON.parse(readPref("sy-search-history", "[]"));
      return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
    } catch {
      return [];
    }
  }

  function recordSearch(query) {
    const q = String(query || "").trim();
    if (!q) return;
    state.searchHistory = [q, ...state.searchHistory.filter((item) => item !== q)].slice(0, 8);
    writeJsonPref("sy-search-history", state.searchHistory);
  }

  /* ---------------- auth ---------------- */

  async function initAuth() {
    const authSeq = ++state.authSeq;
    try {
      const config = await api("/api/auth/config");
      if (authSeq !== state.authSeq) return;
      state.apiConfigured = Boolean(config.apiConfigured);
    } catch {
      if (authSeq !== state.authSeq) return;
      state.apiConfigured = false;
    }

    els.apiStatus.classList.toggle("is-off", !state.apiConfigured);
    els.apiStatusText.textContent = state.apiConfigured ? "API READY" : "NO API";

    if (!state.apiConfigured) {
      setGuest();
      return;
    }

    try {
      const session = await api("/api/auth/session");
      if (authSeq !== state.authSeq) return;
      if (session.loggedIn && session.profile) {
        setUser(session.profile);
      } else {
        setGuest();
      }
    } catch {
      if (authSeq !== state.authSeq) return;
      setGuest();
    }
  }

  function updateAccountMenuMeta() {
    if (!state.user) {
      els.accountMenuMeta.textContent = "";
      return;
    }
    const vip = Number(state.user.vipType || 0) > 0 ? "黑胶VIP · " : "";
    els.accountMenuMeta.textContent = `${vip}${
      state.rememberLogin ? "Cookie 已保存 30 天" : "本次会话有效"
    }`;
  }

  function syncAuthUI() {
    const profile = state.user;
    const loggedIn = Boolean(profile);
    els.loginBtn.hidden = loggedIn;
    els.topUser.hidden = !loggedIn;
    if (!profile) return;
    const nickname = profile.nickname || "网易云用户";
    els.topUserName.textContent = nickname;
    els.accountMenuName.textContent = nickname;
    updateAccountMenuMeta();
    const avatar = imgUrl(profile.avatarUrl, 96);
    applyAvatar(els.topAvatar, els.topAvatarImg, avatar, nickname);
    applyAvatar(els.accountMenuAvatar, els.accountMenuAvatarImg, avatar, nickname);
  }

  function setUser(profile) {
    const previousUserId = readPref("sy-user-id", "");
    state.authSeq += 1;
    state.authEpoch += 1;
    state.user = profile || null;
    if (profile) {
      const nextUserId = String(profile.userId || "");
      if (previousUserId && previousUserId !== nextUserId) {
        state.cloudSongs = [];
        try {
          localStorage.removeItem("sy-cloud-cache");
        } catch {
          /* ignore */
        }
      }
      if (nextUserId) writePref("sy-user-id", nextUserId);
    }
    if (!profile) {
      setGuest();
      return;
    }
    syncAuthUI();
    loadSidebarPlaylists();
    loadLikedIds();
  }

  function setGuest() {
    state.authSeq += 1;
    state.authEpoch += 1;
    state.user = null;
    state.likedIds.clear();
    state.cloudSongs = [];
    try {
      localStorage.removeItem("sy-cloud-cache");
      localStorage.removeItem("sy-user-id");
    } catch {
      /* ignore */
    }
    els.sidebarPlaylists.innerHTML =
      '<p class="sidebar-empty">登录后显示歌单</p>';
    els.playerLike.classList.remove("liked");
    syncAuthUI();
    closeAccountMenu();
  }

  function applyAvatar(wrap, image, src, nickname) {
    if (!wrap || !image) return;
    const avatarWrap = wrap.classList.contains("avatar")
      ? wrap
      : wrap.parentElement;
    const fallback = avatarWrap.querySelector("span");
    if (fallback) fallback.textContent = (nickname || "云").slice(0, 1);
    avatarWrap.classList.toggle("has-image", Boolean(src));
    if (src) {
      image.onload = () => avatarWrap.classList.add("has-image");
      image.onerror = () => avatarWrap.classList.remove("has-image");
      image.src = src;
    }
  }

  async function loadSidebarPlaylists() {
    if (!state.user) return;
    const epoch = state.authEpoch;
    try {
      const data = await api("/api/user/playlists");
      if (epoch !== state.authEpoch || !state.user) return;
      const items = (data.items || []).slice(0, 30);
      if (!items.length) {
        els.sidebarPlaylists.innerHTML =
          '<p class="sidebar-empty">还没有创建或收藏歌单</p>';
        return;
      }
      els.sidebarPlaylists.innerHTML = items
        .map(
          (playlist) => `
          <button class="sidebar-playlist" data-side-playlist="${esc(
            playlist.id
          )}" type="button" title="${esc(playlist.name)}">
            <img src="${esc(imgUrl(playlist.cover, 60))}" alt="" loading="lazy" />
            <span>${esc(playlist.name)}</span>
          </button>`
        )
        .join("");
      els.sidebarPlaylists
        .querySelectorAll("[data-side-playlist]")
        .forEach((button) => {
          button.addEventListener("click", () =>
            navigate(`playlist/${button.dataset.sidePlaylist}`)
          );
        });
    } catch {
      if (epoch !== state.authEpoch || !state.user) return;
      els.sidebarPlaylists.innerHTML =
        '<p class="sidebar-empty">歌单加载失败</p>';
    }
  }

  function toggleAccountMenu() {
    if (!state.user) return;
    els.accountMenu.hidden = !els.accountMenu.hidden;
  }

  function closeAccountMenu() {
    els.accountMenu.hidden = true;
  }

  function switchAccount() {
    closeAccountMenu();
    showToast("登录新账号后将替换当前登录态");
    openLogin();
  }

  function openLogin() {
    closeAccountMenu();
    closeNowPlaying();
    els.queueDrawer.hidden = true;
    els.loginModal.hidden = false;
    els.loginDialog.classList.toggle("is-unconfigured", !state.apiConfigured);
    els.loginConfigNote.hidden = state.apiConfigured;
    switchAuthTab(state.activeAuthTab || "qr");
  }

  function closeLogin() {
    els.loginModal.hidden = true;
    stopQr();
    state.qrKey = "";
    els.qrImage.hidden = true;
    els.qrImage.removeAttribute("src");
    els.qrLoading.hidden = false;
    els.qrUser.hidden = true;
    hideMessage(els.phoneMessage);
    hideMessage(els.passwordMessage);
    hideMessage(els.cookieMessage);
  }

  function switchAuthTab(tab) {
    state.activeAuthTab = tab;
    els.loginTabs.querySelectorAll("button[data-auth-tab]").forEach((button) => {
      button.classList.toggle("active", button.dataset.authTab === tab);
    });
    document.querySelectorAll("[data-auth-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.authPanel !== tab;
    });
    hideMessage(els.phoneMessage);
    hideMessage(els.passwordMessage);
    hideMessage(els.cookieMessage);

    if (tab === "qr") {
      if (state.apiConfigured) {
        if (!state.qrKey || els.qrImage.hidden) loadQr();
        else startQr();
      } else {
        els.qrLoading.hidden = false;
        els.qrLoading.textContent = "登录服务暂时不可用";
        els.qrTip.textContent = "请稍后刷新，或改用 Cookie 登录";
      }
    } else {
      stopQr();
      const target =
        tab === "phone"
          ? els.phoneInput
          : tab === "password"
            ? els.accountInput
            : els.cookieInput;
      setTimeout(() => target?.focus(), 80);
    }
  }

  async function loadQr() {
    if (!state.apiConfigured || state.qrStarting) return;
    state.qrStarting = true;
    stopQr();
    state.qrKey = "";
    els.qrImage.hidden = true;
    els.qrImage.removeAttribute("src");
    els.qrUser.hidden = true;
    els.qrLoading.hidden = false;
    els.qrLoading.innerHTML = '<span class="spinner"></span><span>正在获取二维码…</span>';
    els.qrTip.textContent = "正在向网易云申请登录二维码…";

    try {
      const data = await api("/api/auth/qr-start");
      if (els.loginModal.hidden || state.activeAuthTab !== "qr") return;
      let qrSrc = data.qrimg || "";
      if (!qrSrc && data.qrurl && typeof window.qrcode === "function") {
        const qr = window.qrcode(0, "M");
        qr.addData(data.qrurl);
        qr.make();
        qrSrc = qr.createDataURL(6, 4);
      }
      if (!qrSrc) throw new Error("二维码生成失败");
      state.qrKey = data.key;
      els.qrImage.onload = () => {
        els.qrLoading.hidden = true;
        els.qrImage.hidden = false;
      };
      els.qrImage.src = qrSrc;
      els.qrTip.textContent = "打开网易云音乐 App，扫描二维码登录";
      startQr();
    } catch (error) {
      els.qrLoading.innerHTML = `<span>二维码获取失败</span>`;
      els.qrTip.textContent = error?.message || "二维码获取失败";
    } finally {
      state.qrStarting = false;
    }
  }

  function startQr() {
    stopQr();
    if (!state.qrKey) return;
    state.qrTimer = window.setInterval(checkQr, 1600);
  }

  function stopQr() {
    if (state.qrTimer) {
      window.clearInterval(state.qrTimer);
      state.qrTimer = 0;
    }
  }

  async function checkQr() {
    if (!state.qrKey || state.qrBusy || els.loginModal.hidden) return;
    state.qrBusy = true;
    try {
      const data = await api(
        `/api/auth/qr-check?key=${encodeURIComponent(state.qrKey)}&remember=${
          state.rememberLogin ? "1" : "0"
        }`
      );

      if (data.status === 800) {
        stopQr();
        state.qrKey = "";
        els.qrImage.hidden = true;
        els.qrLoading.hidden = false;
        els.qrLoading.innerHTML =
          '<span class="spinner"></span><span>二维码已过期，正在刷新…</span>';
        els.qrTip.textContent = "二维码已过期，正在刷新…";
        setTimeout(() => {
          if (!els.loginModal.hidden && state.activeAuthTab === "qr") loadQr();
        }, 900);
        return;
      }

      if (data.status === 801) {
        els.qrUser.hidden = true;
        els.qrTip.textContent = "等待扫码…请打开网易云音乐 App";
        return;
      }

      if (data.status === 802) {
        els.qrUser.hidden = false;
        els.qrNickname.textContent = data.nickname || "已扫码";
        if (data.avatarUrl) els.qrAvatar.src = imgUrl(data.avatarUrl, 100);
        els.qrTip.textContent = "扫描成功，请在手机上确认登录";
        return;
      }

      if (data.status === 803) {
        stopQr();
        await completeLogin(
          data.profile,
          state.rememberLogin ? "扫码登录成功，Cookie 已保存 30 天" : "扫码登录成功，本次会话有效"
        );
      }
    } catch (error) {
      els.qrTip.textContent = error?.message || "二维码状态检查失败";
    } finally {
      state.qrBusy = false;
    }
  }

  async function completeLogin(profile, message) {
    if (profile) setUser(profile);
    else {
      try {
        const session = await api("/api/auth/session");
        if (session.loggedIn && session.profile) setUser(session.profile);
        else setGuest();
      } catch {
        setGuest();
      }
    }

    closeLogin();
    showToast(message || "登录成功");
    route();
    refreshAudio();
  }

  async function onSendCaptcha(event) {
    event.preventDefault();
    if (state.captchaLeft > 0) return;
    const phone = els.phoneInput.value.trim();
    if (!/^\d{5,15}$/.test(phone)) {
      showMessage(els.phoneMessage, "请输入正确的手机号");
      return;
    }

    els.sendCaptcha.disabled = true;
    els.sendCaptcha.textContent = "发送中…";
    hideMessage(els.phoneMessage);
    try {
      const data = await postJson("/api/auth/captcha", {
        phone,
        countrycode: els.phoneCountry.value
      });
      showMessage(els.phoneMessage, data.message || "验证码已发送", "success");
      startCaptchaCountdown();
    } catch (error) {
      showMessage(els.phoneMessage, error.message);
      els.sendCaptcha.disabled = false;
      els.sendCaptcha.textContent = "获取验证码";
    }
  }

  function startCaptchaCountdown() {
    if (state.captchaTimer) clearInterval(state.captchaTimer);
    state.captchaLeft = 60;
    els.sendCaptcha.disabled = true;
    els.sendCaptcha.textContent = "60s";
    state.captchaTimer = setInterval(() => {
      state.captchaLeft -= 1;
      if (state.captchaLeft <= 0) {
        clearInterval(state.captchaTimer);
        state.captchaTimer = 0;
        state.captchaLeft = 0;
        els.sendCaptcha.disabled = false;
        els.sendCaptcha.textContent = "重新获取";
        return;
      }
      els.sendCaptcha.textContent = `${state.captchaLeft}s`;
    }, 1000);
  }

  async function onPhoneLogin(event) {
    event.preventDefault();
    const phone = els.phoneInput.value.trim();
    const captcha = els.captchaInput.value.trim();
    if (!/^\d{5,15}$/.test(phone)) {
      showMessage(els.phoneMessage, "请输入正确的手机号");
      return;
    }
    if (!/^\d{4,8}$/.test(captcha)) {
      showMessage(els.phoneMessage, "请输入短信验证码");
      return;
    }

    const button = els.phoneLoginForm.querySelector(".login-submit");
    busy(button, true, "登录中…");
    hideMessage(els.phoneMessage);
    try {
      const data = await postJson("/api/auth/login-phone", {
        phone,
        captcha,
        countrycode: els.phoneCountry.value,
        remember: state.rememberLogin
      });
      await completeLogin(
        data.profile,
        state.rememberLogin ? "登录成功，Cookie 已保存 30 天" : "登录成功，本次会话有效"
      );
    } catch (error) {
      showMessage(els.phoneMessage, error.message);
    } finally {
      busy(button, false, "登录");
    }
  }

  async function onPasswordLogin(event) {
    event.preventDefault();
    const account = els.accountInput.value.trim();
    const password = els.passwordInput.value;
    if (!account) {
      showMessage(els.passwordMessage, "请输入手机号或邮箱");
      return;
    }
    if (!password) {
      showMessage(els.passwordMessage, "请输入密码");
      return;
    }

    const button = els.passwordLoginForm.querySelector(".login-submit");
    busy(button, true, "登录中…");
    hideMessage(els.passwordMessage);
    try {
      const data = await postJson("/api/auth/login-password", {
        account,
        password,
        countrycode: els.passwordCountry.value,
        remember: state.rememberLogin
      });
      await completeLogin(
        data.profile,
        state.rememberLogin ? "登录成功，Cookie 已保存 30 天" : "登录成功，本次会话有效"
      );
    } catch (error) {
      showMessage(els.passwordMessage, error.message);
    } finally {
      busy(button, false, "登录");
    }
  }

  async function onCookieLogin() {
    const cookie = els.cookieInput.value.trim();
    if (!cookie) {
      showMessage(els.cookieMessage, "请粘贴网易云 Cookie");
      return;
    }
    if (!cookie.includes("MUSIC_U")) {
      showMessage(els.cookieMessage, "Cookie 中必须包含 MUSIC_U");
      return;
    }

    busy(els.cookieLoginBtn, true, "登录中…");
    hideMessage(els.cookieMessage);
    try {
      const data = await postJson("/api/auth/cookie", {
        cookie,
        remember: state.rememberLogin
      });
      await completeLogin(
        data.profile,
        state.rememberLogin ? "Cookie 登录成功，已保存 30 天" : "Cookie 登录成功，本次会话有效"
      );
    } catch (error) {
      showMessage(els.cookieMessage, error.message);
    } finally {
      busy(els.cookieLoginBtn, false, "使用 Cookie 登录");
    }
  }

  async function onLogout() {
    try {
      await postJson("/api/auth/logout", {});
    } catch {
      /* ignore */
    }
    setGuest();
    showToast("已退出登录");
    route();
    refreshAudio();
  }

  function refreshAudio() {
    if (!state.current || !audio.src) return;
    loadTrack(state.current, {
      autoplay: !audio.paused,
      seek: audio.currentTime || 0
    });
  }

  function showMessage(node, message, tone = "error") {
    node.textContent = message;
    node.hidden = false;
    node.style.color = tone === "success" ? "var(--green)" : "#ff8e95";
  }

  function hideMessage(node) {
    node.hidden = true;
    node.textContent = "";
  }

  function busy(button, isBusy, text) {
    button.disabled = isBusy;
    button.textContent = text;
  }

  /* ---------------- api / utils ---------------- */

  class ApiError extends Error {
    constructor(message, status = 0) {
      super(message);
      this.status = status;
    }
  }

  async function requestJson(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    let response;
    let data = null;
    try {
      response = await fetch(path, {
        ...options,
        headers: { Accept: "application/json", ...options.headers },
        signal: controller.signal
      });
      try {
        data = await response.json();
      } catch {
        /* handled below */
      }
    } catch (error) {
      throw new ApiError(
        error?.name === "AbortError"
          ? "请求超时，请检查网络或稍后重试"
          : "网络请求失败，请检查连接",
        0
      );
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok || !data?.ok) {
      throw new ApiError(
        data?.error || `请求失败（HTTP ${response.status}）`,
        response.status
      );
    }
    return data;
  }

  async function api(path) {
    return requestJson(path);
  }

  async function postJson(path, body) {
    return requestJson(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
  }

  function icon(name) {
    return `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function equalizerMarkup() {
    return '<span class="equalizer" aria-hidden="true"><i></i><i></i><i></i></span>';
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => {
      const map = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      };
      return map[char];
    });
  }

  function imgUrl(value, size) {
    if (!value) return "";
    try {
      const url = new URL(value);
      if (url.protocol !== "http:" && url.protocol !== "https:") return "";
      url.protocol = "https:";
      url.searchParams.set("param", `${size}y${size}`);
      return url.href;
    } catch {
      return "";
    }
  }

  function formatTime(seconds) {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value <= 0) return "0:00";
    const total = Math.floor(value);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  function formatBitrate(value) {
    const bitrate = Number(value);
    if (!bitrate) return "—";
    if (bitrate >= 1000000) return `${(bitrate / 1000000).toFixed(2)} Mbps`;
    return `${Math.round(bitrate / 1000)} kbps`;
  }

  function formatCount(value) {
    const count = Number(value);
    if (!Number.isFinite(count) || count <= 0) return "0";
    if (count >= 100000000) return `${(count / 100000000).toFixed(1)}亿`;
    if (count >= 10000) return `${(count / 10000).toFixed(1)}万`;
    return String(Math.round(count));
  }

  function showToast(message) {
    clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add("show");
    state.toastTimer = setTimeout(() => {
      els.toast.classList.remove("show");
    }, 3200);
  }

  function readPref(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function writePref(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  }

  function writeJsonPref(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }

  function readJsonPref(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  /* ---------------- playback persistence ---------------- */

  const PLAYBACK_KEY = "sy-playback-v2";

  function savePlayback() {
    if (!state.current) return;
    try {
      writeJsonPref(PLAYBACK_KEY, {
        current: state.current,
        queue: state.queue.slice(0, 300),
        queueIndex: state.queueIndex,
        time: Number(audio.currentTime) || 0,
        duration: state.duration || 0,
        volume: state.volume,
        level: state.level,
        mode: state.playMode,
        at: Date.now()
      });
    } catch {
      /* ignore */
    }
  }

  function scheduleSavePlayback() {
    clearTimeout(state.playbackTimer);
    state.playbackTimer = setTimeout(savePlayback, 1200);
  }

  async function restorePlayback() {
    if (state.playbackRestored) return;
    state.playbackRestored = true;
    const saved = readJsonPref(PLAYBACK_KEY);
    if (!saved?.current?.id) return;
    // v2.5.0 起移除本地音乐，清理旧版本遗留的本地歌曲播放状态。
    if (saved.current.local || saved.current.blob) {
      try {
        localStorage.removeItem(PLAYBACK_KEY);
      } catch {
        /* ignore */
      }
      return;
    }
    state.queue = (Array.isArray(saved.queue) && saved.queue.length
      ? saved.queue
      : [saved.current]
    ).filter((item) => item && item.id && !item.local && !item.blob);
    if (!state.queue.length) return;
    state.queueIndex = Number.isInteger(saved.queueIndex)
      ? Math.max(0, Math.min(saved.queueIndex, state.queue.length - 1))
      : 0;
    if (QUALITY[saved.level]) state.level = saved.level;
    if (Number.isFinite(saved.volume)) {
      state.volume = Math.max(0, Math.min(1, saved.volume));
      audio.volume = state.volume;
      els.volume.value = String(state.volume);
      updateVolumeUI(state.volume);
    }
    if (["loop", "single", "shuffle"].includes(saved.mode)) {
      state.playMode = saved.mode;
      updatePlayModeUI();
    }
    els.qualitySelect.value = state.level;
    els.npQualitySelect.value = state.level;
    state.current = saved.current;
    renderPlayer();
    renderNowPlaying(false);
    updateQueueUI();
    syncRows();
    const seek = Number(saved.time) || 0;
    await loadTrack(saved.current, { autoplay: false, seek });
    state.pendingSeek = seek;
    showToast(`已恢复上次播放：${saved.current.name || "歌曲"}`);
  }
})();
