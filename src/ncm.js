/* © 2026 HuaBofeng · https://github.com/HuaBofeng/neteasemusic-cloudflare */
/**
 * 声屿 · NetEase transport
 *
 * 默认请求 NETEASE_API_BASE（NeteaseCloudMusicApi Enhanced），
 * 未配置时使用 https://musicapi.huabofeng.eu.org。
 * 未配置时回退到 music.163.com / interface.music.163.com 直连。
 * 登录态由 Worker 的 HttpOnly Session Cookie 或环境变量 NCM_COOKIE 提供。
 */

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export const LEVELS = {
  standard: { label: "标准", br: 128000, rank: 1, tag: "标准" },
  higher: { label: "较高", br: 192000, rank: 2, tag: "较高" },
  exhigh: { label: "极高", br: 320000, rank: 3, tag: "极高" },
  lossless: { label: "无损", br: 999000, rank: 4, tag: "SQ" },
  hires: { label: "Hi-Res", br: 1900000, rank: 5, tag: "Hi-Res" },
  jyeffect: { label: "高清环绕声", br: 3000000, rank: 6, tag: "环绕" },
  sky: { label: "沉浸环绕声", br: 4000000, rank: 7, tag: "沉浸" },
  jymaster: { label: "超清母带", br: 5000000, rank: 8, tag: "母带" }
};

export const PARSE_LEVELS = [
  { key: "jymaster", label: "超清母带", expected: "母带级 · FLAC", legacyBr: 0 },
  { key: "hires", label: "Hi-Res 无损", expected: "高解析度 · FLAC", legacyBr: 999000 },
  { key: "lossless", label: "无损音质", expected: "CD 级 · FLAC", legacyBr: 999000 },
  { key: "sky", label: "沉浸环绕声", expected: "空间声场", legacyBr: 0 },
  { key: "jyeffect", label: "高清环绕声", expected: "环绕声场", legacyBr: 0 },
  { key: "exhigh", label: "极高音质", expected: "320 kbps · MP3", legacyBr: 320000 },
  { key: "higher", label: "较高音质", expected: "192 kbps · MP3", legacyBr: 192000 },
  { key: "standard", label: "标准音质", expected: "128 kbps · MP3", legacyBr: 128000 }
];

export class NcmError extends Error {
  constructor(message, status = 502, code = "NCM_ERROR") {
    super(message);
    this.name = "NcmError";
    this.status = status;
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* cookie                                                              */
/* ------------------------------------------------------------------ */

function randomHex(bytes = 16) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

let SESSION_DEFAULT_CSRF = "";

function defaultCsrf() {
  if (!SESSION_DEFAULT_CSRF) SESSION_DEFAULT_CSRF = randomHex(16);
  return SESSION_DEFAULT_CSRF;
}

export function cleanNeteaseCookie(raw) {
  let text = String(raw ?? "").trim();
  if (!text) return "";
  text = text.replace(/^cookie:\s*/i, "").trim();
  if (!text.includes("=")) {
    if (/^[0-9A-Za-z_-]{60,}$/.test(text)) return `MUSIC_U=${text}`;
    return "";
  }
  if (!/MUSIC_U=/.test(text) && /%3D|%3B/i.test(text)) {
    try {
      text = decodeURIComponent(text);
    } catch {
      /* keep */
    }
  }

  const skipped = new Set([
    "path",
    "domain",
    "expires",
    "max-age",
    "samesite",
    "secure",
    "httponly",
    "priority",
    "version",
    "comment"
  ]);
  const pairs = [];
  const seen = new Set();
  for (const part of text.split(/;\s*/)) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key || skipped.has(key.toLowerCase())) continue;
    if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(key)) continue;
    if (/[\r\n]/.test(value)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push([key, value]);
  }
  if (!pairs.length) return "";
  const essential = new Set(["MUSIC_U", "MUSIC_A", "__csrf", "NMTID", "_ntes_nuid"]);
  const trimmed = pairs.filter(([key]) => essential.has(key)).length
    ? pairs.filter(([key]) => essential.has(key) || pairs.length < 12)
    : pairs;
  return trimmed.map(([key, value]) => `${key}=${value}`).join("; ");
}

export function parseCookiePairs(cookie) {
  const out = {};
  for (const part of String(cookie || "").split(/;\s*/)) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    if (key) out[key] = part.slice(index + 1).trim();
  }
  return out;
}

export function hasMusicU(cookie) {
  return /(?:^|;\s*)MUSIC_U=/.test(cookie || "");
}

/**
 * 网易云客户端接口会读取 os / appver / deviceId / __csrf 等字段。
 * 这里补全成"PC 客户端"的 Cookie，同时保留调用方传入的登录态。
 */
export function clientCookie(cookie) {
  const source = parseCookiePairs(cookie);
  if (!source.MUSIC_U && !source.MUSIC_A) return "";
  const nuid = source._ntes_nuid || randomHex(16);
  const defaults = {
    __csrf: source.__csrf || defaultCsrf(),
    _ntes_nuid: nuid,
    _ntes_nnid: source._ntes_nnid || `${nuid},${Date.now()}`,
    WNMCID: source.WNMCID || `${randomHex(3)}.${Date.now()}.01.0`,
    WEVNSM: "1.0.0",
    os: source.os || "pc",
    appver: source.appver || "3.0.18.203152",
    osver:
      source.osver || "Microsoft-Windows-10-Professional-build-22631-64bit",
    channel: source.channel || "netease",
    deviceId: source.deviceId || randomHex(16).toUpperCase(),
    __remember_me: "true",
    ntes_kaola_ad: "1",
    NMTID: source.NMTID || randomHex(16)
  };
  const merged = { ...source, ...defaults };
  return Object.entries(merged)
    .map(([key, value]) => `${key}=${value}`)
    .join("; ");
}

export function csrfToken(cookie) {
  return parseCookiePairs(cookie).__csrf || defaultCsrf();
}

/* ------------------------------------------------------------------ */
/* transport                                                           */
/* ------------------------------------------------------------------ */

const API_DOMAINS = ["https://music.163.com", "https://interface.music.163.com"];

/**
 * DATA_SOURCE=api 时走 NETEASE_API_BASE；
 * DATA_SOURCE=direct 时直连网易云。
 * 未配置 API 地址时自动使用 direct。
 */
let NCM_API_BASE = "";
let NCM_MODE = "api";

export function configureNcm(env = {}) {
  const configuredBase = String(
    env?.NETEASE_API_BASE ||
      env?.NCM_API_BASE ||
      "https://musicapi.huabofeng.eu.org"
  ).replace(/\/+$/, "");
  NCM_MODE = env?.DATA_SOURCE === "direct" || !configuredBase ? "direct" : "api";
  NCM_API_BASE = NCM_MODE === "api" ? configuredBase : "";
}

const EXTERNAL_PATH_MAP = {
  "/nuser/account/get": "/user/account",
  "/v3/song/detail": "/song/detail",
  "/v6/playlist/detail": "/playlist/detail",
  "/song/enhance/player/url/v1": "/song/url/v1",
  "/song/enhance/player/url": "/song/url",
  "/v2/banner/get": "/banner",
  "/personalized/playlist": "/personalized",
  "/discovery/newAlbum": "/album/new",
  "/artist/top": "/top/artists",
  "/song/lyric": "/lyric",
  "/song/lyric/v1": "/lyric/new",
  "/cloudsearch/pc": "/search",
  "/search/get": "/search",
  "/search/suggest/web": "/search/suggest",
  "/search/defaultkeyword/get": "/search/default",
  "/hotsearchlist/get": "/search/hot/detail",
  "/toplist": "/toplist",
  "/playlist/list": "/top/playlist",
  "/playlist/catalogue": "/playlist/catlist",
  "/playlist/create": "/playlist/create",
  "/playlist/cover/update": "/playlist/cover/update",
  "/playlist/desc/update": "/playlist/desc/update",
  "/playlist/tags/update": "/playlist/tags/update",
  "/playlist/update/name": "/playlist/name/update",
  "/playlist/order/update": "/playlist/order/update",
  "/playlist/manipulate/tracks": "/playlist/tracks",
  "/playlist/remove": "/playlist/delete",
  "/playlist/subscribers": "/playlist/subscribers",
  "/playlist/update/privacy": "/playlist/privacy",
  "/user/playlist": "/user/playlist",
  "/subcount": "/user/subcount",
  "/user/level": "/user/level",
  "/user/profile/update": "/user/update",
  "/song/like/get": "/likelist",
  "/album/new": "/album/new",
  "/album/sublist": "/album/sublist",
  "/artist/sublist": "/artist/sublist",
  "/artist/mvs": "/artist/mv",
  "/artist/introduction": "/artist/desc",
  "/mv/all": "/mv/all",
  "/v1/mv/detail": "/mv/detail",
  "/song/enhance/play/mv/url": "/mv/url",
  "/login/qrcode/unikey": "/login/qr/key",
  "/login/qrcode/client/login": "/login/qr/check",
  "/w/login": "/login",
  "/w/login/cellphone": "/login/cellphone",
  "/sms/captcha/sent": "/captcha/sent",
  "/v1/discovery/recommend/songs": "/recommend/songs",
  "/v1/discovery/recommend/resource": "/recommend/resource",
  "/v1/discovery/simiSong": "/simi/song",
  "/discovery/simiArtist": "/simi/artist",
  "/v1/play/record": "/user/record",
  "/v1/cloud/get": "/user/cloud",
  "/v1/cloud/get/byids": "/user/cloud/detail",
  "/cloud/user/song/match": "/cloud/match",
  "/cloud/del": "/cloud/del",
  "/cloud/upload/check": "/cloud",
  "/nos/token/alloc": "/nos/token/alloc",
  "/upload/cloud/info/v2": "/cloud/upload/info",
  "/cloud/pub/v2": "/cloud/pub",
  "/resource/comments/add": "/comment",
  "/v1/comment/like": "/comment/like",
  "/v1/comment/unlike": "/comment/like",
  "/cloudvideo/allvideo/sublist": "/cloudvideo/allvideo/sublist",
  "/v1/discovery/simiArtist": "/simi/artist"
};

function externalPath(path) {
  const withoutApi = String(path || "").replace(/^\/api(?=\/|$)/, "") || "/";
  const raw = withoutApi.startsWith("/") ? withoutApi : `/${withoutApi}`;
  const versionless = raw.replace(/^\/v\d+(?=\/)/, "");
  const mapped = EXTERNAL_PATH_MAP[versionless] || EXTERNAL_PATH_MAP[raw] || versionless;

  const artist = versionless.match(/^\/artist\/(\d{1,20})$/);
  if (artist) return { path: "/artists", extra: { id: artist[1] } };
  const artistAlbums = versionless.match(/^\/artist\/albums\/(\d{1,20})$/);
  if (artistAlbums) return { path: "/artist/album", extra: { id: artistAlbums[1] } };
  const album = versionless.match(/^\/album\/(\d{1,20})$/);
  if (album) return { path: "/album", extra: { id: album[1] } };
  const user = versionless.match(/^\/user\/detail\/(\d{1,20})$/);
  if (user) return { path: "/user/detail", extra: { uid: user[1] } };
  const follows = versionless.match(/^\/user\/(getfollows|getfolloweds)\/(\d{1,20})$/);
  if (follows) {
    return {
      path: follows[1] === "getfollows" ? "/user/follows" : "/user/followeds",
      extra: { uid: follows[2] }
    };
  }
  const mvSub = versionless.match(/^\/mv\/(sub|unsub)$/);
  if (mvSub) return { path: `/mv/${mvSub[1]}`, extra: {} };
  const artistSub = versionless.match(/^\/artist\/(sub|unsub)$/);
  if (artistSub) return { path: `/artist/${artistSub[1]}`, extra: {} };
  const albumSub = versionless.match(/^\/album\/(sub|unsub)$/);
  if (albumSub) return { path: `/album/${albumSub[1]}`, extra: {} };
  const userFollow = versionless.match(/^\/user\/(follow|delfollow)$/);
  if (userFollow) return { path: "/follow", extra: {} };
  const commentLike = versionless.match(/^\/v1\/comment\/(like|unlike)$/);
  if (commentLike) return { path: "/comment/like", extra: {} };
  const threadComments = versionless.match(/^\/resource\/comments\/([^/]+)$/);
  if (threadComments) {
    const thread = decodeURIComponent(threadComments[1]);
    const type =
      thread.startsWith("R_SO")
        ? "music"
        : thread.startsWith("R_MV")
          ? "mv"
          : thread.startsWith("A_PL")
            ? "playlist"
            : thread.startsWith("A_AL")
              ? "album"
              : thread.startsWith("R_VI")
                ? "video"
                : thread.startsWith("A_EV")
                  ? "event"
                  : "music";
    const idMatch = thread.match(/(\d+)$/);
    return { path: `/comment/${type}`, extra: { id: idMatch?.[1] || thread } };
  }

  return { path: mapped, extra: {} };
}

function prepareExternalParams(originalPath, mapped, params = {}, cookie = "") {
  const out = { ...(mapped.extra || {}) };
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null || key === "csrf_token") continue;
    out[key] = value;
  }

  if (originalPath.includes("/v3/song/detail") && out.c) {
    try {
      const list = JSON.parse(out.c);
      out.ids = list.map((item) => item.id).filter(Boolean).join(",");
    } catch {
      /* keep original */
    }
    delete out.c;
  }
  if (originalPath.includes("/song/enhance/player/url")) {
    const ids = String(out.ids || out.id || "").replace(/[\[\]]/g, "");
    if (ids) out.id = ids.split(",")[0];
    delete out.ids;
  }
  if (mapped.path === "/user/cloud/detail") {
    const raw = Array.isArray(out.songIds)
      ? out.songIds[0]
      : String(out.songIds || "").replace(/[\[\]]/g, "").split(",")[0];
    if (raw) out.id = String(raw).trim();
    delete out.songIds;
  }
  if (mapped.path === "/captcha/sent" && out.cellphone && !out.phone) {
    out.phone = out.cellphone;
    delete out.cellphone;
  }
  if (mapped.path === "/login" && out.username && !out.email) {
    out.email = out.username;
    delete out.username;
  }
  if (mapped.path === "/mv/detail" && out.id && !out.mvid) {
    out.mvid = out.id;
    delete out.id;
  }
  if (mapped.path === "/mv/sub" || mapped.path === "/mv/unsub") {
    if (out.id && !out.mvid) out.mvid = out.id;
    delete out.id;
  }
  if (mapped.path === "/artist/mv" && out.artistId && !out.id) {
    out.id = out.artistId;
    delete out.artistId;
  }
  if (mapped.path === "/login/cellphone" && out.phone && !out.cellphone) {
    out.cellphone = out.phone;
  }
  if (
    (mapped.path === "/search" ||
      mapped.path === "/cloudsearch" ||
      mapped.path === "/search/suggest") &&
    out.s &&
    !out.keywords
  ) {
    out.keywords = out.s;
    delete out.s;
  }
  if (cookie && !out.cookie) out.cookie = clientCookie(cookie);
  return out;
}


function encodeParams(params) {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null) continue;
    if (typeof value === "object") body.append(key, JSON.stringify(value));
    else body.append(key, String(value));
  }
  return body;
}

async function parseJsonResponse(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new NcmError(
      `网易云返回了非 JSON 数据（HTTP ${response.status}）`,
      502,
      "NCM_BAD_RESPONSE"
    );
  }
}

/**
 * 调用网易云 /api/* 接口。
 * @param {string} path 例如 "/api/v6/playlist/detail"
 * @param {object} params
 * @param {{cookie?:string,timeout?:number,domain?:string,noCsrf?:boolean,direct?:boolean}} opts
 */
export async function ncmRequest(path, params = {}, opts = {}) {
  const normalized = path.startsWith("/api/")
    ? path
    : `/api/${String(path).replace(/^\/+/, "")}`;
  const cookie = opts.cookie ? clientCookie(opts.cookie) : "";
  const body = encodeParams(params);
  if (!opts.noCsrf && !body.has("csrf_token")) {
    body.set("csrf_token", csrfToken(opts.cookie));
  }
  const headers = {
    Accept: "application/json, text/plain, */*",
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": USER_AGENT,
    Referer: "https://music.163.com",
    Origin: "https://music.163.com",
    ...(cookie ? { Cookie: cookie } : {})
  };
  const domains = opts.domain ? [opts.domain] : API_DOMAINS;
  let lastError = null;
  const isWrite =
    /\/(?:create|update|delete|del|add|remove|subscribe|unsubscribe|sub|unsub|like|unlike|import|match|pub|upload|manipulate|order|follow|forward|report|share|send|verify|register|login|logout|activate|comment)(?:\/|$)/i.test(
      normalized
    );

  if (NCM_API_BASE && !opts.direct) {
    const directOnly =
      /^\/api\/(?:nos\/|upload\/cloud|cloud\/upload|cloud\/pub|cloud\/del|song\/enhance\/(?:player\/url|play\/mv\/url)|w\/login|login|captcha|sms|register|activate|logout)/.test(
        String(path || "")
      );
    if (!directOnly) {
      const mapped = externalPath(path);
      const externalBody = encodeParams(
        prepareExternalParams(path, mapped, params, opts.cookie || "")
      );
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        Number(opts.timeout || 15000)
      );
      try {
        const useGet =
          mapped.path === "/search" ||
          mapped.path === "/cloudsearch" ||
          mapped.path === "/search/suggest";
        const query = externalBody.toString();
        const target = useGet
          ? `${NCM_API_BASE}${mapped.path}${query ? `?${query}` : ""}`
          : `${NCM_API_BASE}${mapped.path}`;
        const response = await fetch(target, {
          method: useGet ? "GET" : "POST",
          headers: {
            Accept: "application/json, text/plain, */*",
            ...(useGet
              ? {}
              : { "Content-Type": "application/x-www-form-urlencoded" }),
            "User-Agent": USER_AGENT,
            ...(cookie ? { Cookie: cookie } : {})
          },
          ...(useGet ? {} : { body: externalBody }),
          redirect: "follow",
          signal: controller.signal
        });
        const data = await parseJsonResponse(response);
        const code = typeof data?.code === "number" ? data.code : null;
        const qrPollCodes = [800, 801, 802, 803];
        if (code !== null && code !== 200 && !qrPollCodes.includes(code)) {
          lastError = new NcmError(
            data?.message || data?.msg || `API Enhanced 返回异常（${code}）`,
            502,
            "NCM_API_ERROR"
          );
        } else {
          return data;
        }
      } catch (error) {
        lastError =
          error?.name === "AbortError"
            ? new NcmError("API Enhanced 响应超时", 504, "NCM_TIMEOUT")
            : error instanceof NcmError
              ? error
              : new NcmError(
                  `无法连接 API Enhanced：${error?.message || "网络错误"}`,
                  502,
                  "NCM_NETWORK"
                );
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (lastError && isWrite) throw lastError;

  for (const domain of domains) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Number(opts.timeout || 15000)
    );
    try {
      const response = await fetch(domain + normalized, {
        method: "POST",
        headers,
        body,
        redirect: "follow",
        signal: controller.signal
      });
      const data = await parseJsonResponse(response);
      if (
        data &&
        typeof data.code === "number" &&
        data.code !== 200 &&
        [460, -460, 403].includes(data.code) &&
        domains.length > 1 &&
        !isWrite
      ) {
        lastError = new NcmError(
          data.message || data.msg || "网易云风控拦截",
          502,
          "NCM_RISK"
        );
        continue;
      }
      return data;
      } catch (error) {
        lastError =
        error?.name === "AbortError"
          ? new NcmError("网易云接口响应超时", 504, "NCM_TIMEOUT")
          : error instanceof NcmError
            ? error
            : new NcmError(
                `无法连接网易云：${error?.message || "网络错误"}`,
                502,
                "NCM_NETWORK"
              );
        if (isWrite) throw lastError;
      } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new NcmError("网易云接口请求失败", 502, "NCM_FAILED");
}

export async function ncmGet(path, params = {}, opts = {}) {
  return ncmRequest(path, params, opts);
}

/* ------------------------------------------------------------------ */
/* normalize                                                           */
/* ------------------------------------------------------------------ */

export function httpsUrl(value) {
  if (!value || typeof value !== "string") return "";
  const text = value.trim();
  if (text.startsWith("//")) return `https:${text}`;
  try {
    const url = new URL(text);
    if (url.protocol === "http:" || url.protocol === "https:") {
      url.protocol = "https:";
      return url.href;
    }
  } catch {
    /* ignore */
  }
  return "";
}

export function normalizeLevel(value, fallback = "exhigh") {
  return LEVELS[value] ? value : fallback;
}

export function levelFromBr(bitrate) {
  const br = Number(bitrate || 0);
  if (br >= 1900000) return "hires";
  if (br >= 999000) return "lossless";
  if (br >= 320000) return "exhigh";
  if (br >= 192000) return "higher";
  if (br > 0) return "standard";
  return "";
}

export function detectMaxLevel(song) {
  const privilege = song?.privilege || {};
  const direct =
    privilege.playMaxBrLevel || privilege.maxBrLevel || privilege.dlLevel;
  if (LEVELS[direct]) return direct;
  const fromBr = levelFromBr(
    privilege.playMaxbr || privilege.maxbr || song?.h?.br || 0
  );
  if (fromBr) return fromBr;
  if (song?.hr || song?.hrMusic) return "hires";
  if (song?.sq || song?.sqMusic) return "lossless";
  if (song?.h || song?.hMusic) return "exhigh";
  if (song?.m || song?.mMusic) return "higher";
  if (song?.l || song?.lMusic || song?.bMusic) return "standard";
  return "";
}

function levelLabel(key) {
  return LEVELS[key]?.label || "";
}

function deriveBadges(song, privilege) {
  const p = privilege || song?.privilege || {};
  const fee = Number(song?.fee ?? p.fee ?? 0);
  const st = Number(song?.st ?? p.st ?? 0);
  const maxLevel = detectMaxLevel({ ...song, privilege: p });
  const playLevel = LEVELS[p.playMaxBrLevel]
    ? p.playMaxBrLevel
    : levelFromBr(p.playMaxbr || p.pl || 0) || maxLevel;
  const downloadLevel = LEVELS[p.downloadMaxBrLevel]
    ? p.downloadMaxBrLevel
    : levelFromBr(p.downloadMaxbr || p.dl || 0) || maxLevel;
  const noCopyright = st < 0 || p.st === -200;
  const canPlay = !noCopyright && Number(p.pl ?? 1) !== 0;
  const canDownload = !noCopyright && Number(p.dl ?? 1) !== 0;
  const trial =
    Boolean(p.freeTrialPrivilege?.resConsumable) ||
    Boolean(p.freeTrialPrivilege?.userConsumable) ||
    Number(p.freeTrialInfo?.end || 0) > 0;

  const tags = [];
  if (noCopyright) tags.push("无版权");
  if (fee === 1) tags.push("VIP");
  if (fee === 4) tags.push("付费");
  if (fee === 8) tags.push("VIP");
  if (maxLevel === "jymaster") tags.push("母带");
  else if (maxLevel === "hires") tags.push("Hi-Res");
  else if (maxLevel === "lossless") tags.push("无损");
  if (trial) tags.push("试听");
  if (!canPlay) tags.push("不可播放");
  if (Number(p.cp || 0) === 1 && fee === 4) tags.push("已购");

  return {
    fee,
    vip: fee === 1 || fee === 8,
    paid: fee === 4,
    noCopyright,
    canPlay,
    canDownload,
    trial,
    maxLevel,
    maxLevelLabel: levelLabel(maxLevel),
    playLevel,
    playLevelLabel: levelLabel(playLevel),
    downloadLevel,
    downloadLevelLabel: levelLabel(downloadLevel),
    tags: [...new Set(tags)]
  };
}

export function normalizeSong(input, privilege = null) {
  const song = input?.song || input || {};
  const album = song.al || song.album || song.albumData || {};
  const artists = (song.ar || song.artists || album.artists || [])
    .map((artist) => artist?.name)
    .filter(Boolean);
  const p = privilege || song.privilege || input?.privilege || {};
  const badges = deriveBadges(song, p);
  return {
    id: String(song.id || ""),
    name: song.name || song.songName || "未知歌曲",
    artists,
    artistIds: (song.ar || song.artists || [])
      .map((artist) => String(artist?.id || ""))
      .filter(Boolean),
    artistText: artists.join(" / ") || "未知歌手",
    album: album.name || song.albumName || "",
    albumId: String(album.id || album.albumId || ""),
    cover: httpsUrl(
      album.picUrl ||
        album.blurPicUrl ||
        song.picUrl ||
        song.albumPic ||
        input?.picUrl ||
        ""
    ),
    duration: Number(song.dt || song.duration || 0),
    fee: badges.fee,
    mvid: Number(song.mvid || song.mv || 0),
    alia: Array.isArray(song.alia) ? song.alia : [],
    popularity: Number(song.popularity || 0),
    publishTime: Number(song.publishTime || album.publishTime || 0),
    maxLevel: badges.maxLevel,
    badges,
    privilege: {
      maxBrLevel: badges.maxLevel,
      playMaxBrLevel: badges.playLevel,
      downloadMaxBrLevel: badges.downloadLevel,
      maxbr: Number(p.maxbr || 0),
      playMaxbr: Number(p.playMaxbr || 0),
      downloadMaxbr: Number(p.downloadMaxbr || 0),
      fee: badges.fee,
      st: Number(p.st ?? song.st ?? 0),
      pl: Number(p.pl ?? 0),
      dl: Number(p.dl ?? 0),
      fl: Number(p.fl ?? 0),
      cp: Number(p.cp ?? 0),
      subp: Number(p.subp ?? 0),
      flag: Number(p.flag ?? 0),
      freeTrialInfo: p.freeTrialInfo || null
    },
    qualities: {
      standard: Boolean(song.l || song.lMusic || p.fl >= 128000),
      higher: Boolean(song.m || song.mMusic || p.fl >= 192000),
      exhigh: Boolean(song.h || song.hMusic || p.fl >= 320000),
      lossless: Boolean(song.sq || song.sqMusic || badges.maxLevel === "lossless" || badges.maxLevel === "hires" || badges.maxLevel === "jymaster"),
      hires: Boolean(song.hr || song.hrMusic || badges.maxLevel === "hires" || badges.maxLevel === "jymaster"),
      jymaster: badges.maxLevel === "jymaster"
    }
  };
}

export function normalizePrivilegeSong(raw) {
  return normalizeSong(raw, raw?.privilege || null);
}

export function normalizeCloudSong(input) {
  const item = input || {};
  const simple = item.simpleSong || item.song || {};
  const normalized = normalizeSong(simple);
  const artists = normalized.artists.length
    ? normalized.artists
    : String(item.artist || "")
        .split("/")
        .map((value) => value.trim())
        .filter(Boolean);
  const cloudId = String(item.privateCloud?.id || item.id || "");
  const songId = String(item.songId || item.privateCloud?.songId || "");
  const originalId = String(item.privateCloud?.originalAudioSongId || "");
  return {
    ...normalized,
    id: songId || cloudId,
    cloudId,
    songId,
    originalSongId: originalId,
    cloud: true,
    name: item.songName || item.fileName || normalized.name,
    artists,
    artistText: artists.join(" / ") || "未知歌手",
    album:
      typeof item.album === "string"
        ? item.album
        : item.album?.name || normalized.album || "云盘",
    cover: httpsUrl(
      item.album?.picUrl || item.cover || item.picUrl || normalized.cover
    ),
    duration: Number(item.duration || normalized.duration || 0),
    fileSize: Number(item.fileSize || item.size || 0),
    fileName: String(item.fileName || ""),
    md5: String(item.md5 || ""),
    addTime: Number(item.addTime || 0),
    bitrate: Number(item.bitrate || 0),
    matched: Boolean(originalId && originalId !== songId)
  };
}

export function normalizePlaylist(input) {
  const playlist = input || {};
  const creator = playlist.creator || {};
  return {
    id: String(playlist.id || ""),
    name: playlist.name || "未命名歌单",
    cover: httpsUrl(
      playlist.coverImgUrl || playlist.picUrl || playlist.coverUrl || ""
    ),
    creator: creator.nickname || creator.name || "网易云音乐",
    creatorId: String(creator.userId || creator.id || ""),
    creatorAvatar: httpsUrl(creator.avatarUrl || ""),
    playCount: Number(playlist.playCount || 0),
    trackCount: Number(playlist.trackCount || 0),
    description: String(playlist.description || ""),
    tags: Array.isArray(playlist.tags) ? playlist.tags : [],
    specialType: Number(playlist.specialType || 0),
    updateFrequency: String(playlist.updateFrequency || ""),
    subscribed: Boolean(playlist.subscribed),
    subscribedCount: Number(playlist.subscribedCount || 0),
    shareCount: Number(playlist.shareCount || 0),
    commentCount: Number(playlist.commentCount || 0),
    createTime: Number(playlist.createTime || 0),
    updateTime: Number(playlist.updateTime || 0),
    privacy: Number(playlist.privacy || 0),
    userId: String(playlist.userId || creator.userId || "")
  };
}

export function normalizeArtist(input) {
  const artist = input?.artist || input || {};
  return {
    id: String(artist.id || ""),
    name: artist.name || "未知歌手",
    cover: httpsUrl(
      artist.picUrl || artist.img1v1Url || artist.cover || artist.avatar || ""
    ),
    alias: Array.isArray(artist.alias || artist.alia)
      ? artist.alias || artist.alia
      : [],
    fansCount: Number(artist.fansCount || artist.followed || 0),
    musicSize: Number(artist.musicSize || artist.songSize || 0),
    albumSize: Number(artist.albumSize || 0),
    mvSize: Number(artist.mvSize || 0),
    briefDesc: String(artist.briefDesc || ""),
    followed: Boolean(artist.followed)
  };
}

export function normalizeAlbum(input) {
  const album = input || {};
  const artist = album.artist || (album.artists || [])[0] || {};
  return {
    id: String(album.id || ""),
    name: album.name || "未知专辑",
    cover: httpsUrl(
      album.picUrl || album.coverImgUrl || album.blurPicUrl || ""
    ),
    artist: artist.name || "未知歌手",
    artistId: String(artist.id || ""),
    size: Number(album.size || album.songCount || 0),
    publishTime: Number(album.publishTime || 0),
    company: String(album.company || ""),
    description: String(album.description || album.briefDesc || ""),
    type: String(album.type || ""),
    subscribed: Boolean(album.subscribed)
  };
}

export function normalizeProfile(profile) {
  if (!profile || typeof profile !== "object") return null;
  return {
    userId: String(profile.userId || profile.id || ""),
    nickname: String(profile.nickname || profile.userName || "网易云用户"),
    avatarUrl: httpsUrl(profile.avatarUrl || profile.avatarImgUrl || ""),
    backgroundUrl: httpsUrl(profile.backgroundUrl || ""),
    vipType: Number(profile.vipType || 0),
    signature: String(profile.signature || ""),
    gender: Number(profile.gender || 0),
    birthday: Number(profile.birthday || 0),
    province: Number(profile.province || 0),
    city: Number(profile.city || 0),
    follows: Number(profile.follows || 0),
    followeds: Number(profile.followeds || 0),
    eventCount: Number(profile.eventCount || 0),
    playlistCount: Number(profile.playlistCount || 0),
    level: Number(profile.level || 0),
    listenSongs: Number(profile.listenSongs || 0),
    createTime: Number(profile.createTime || 0),
    description: String(profile.description || ""),
    detailDescription: String(profile.detailDescription || ""),
    authenticated: Boolean(profile.authenticated)
  };
}

export function normalizeComment(item) {
  return {
    id: String(item?.commentId || item?.id || ""),
    content: String(item?.content || ""),
    time: Number(item?.time || 0),
    likedCount: Number(item?.likedCount || 0),
    liked: Boolean(item?.liked),
    user: {
      nickname: item?.user?.nickname || "网易云用户",
      avatarUrl: httpsUrl(item?.user?.avatarUrl || ""),
      userId: String(item?.user?.userId || "")
    },
    replied: item?.beReplied?.[0]?.content
      ? {
          nickname: item.beReplied[0].user?.nickname || "",
          content: String(item.beReplied[0].content || "")
        }
      : null
  };
}

export function normalizeMv(input) {
  const mv = input || {};
  return {
    id: String(mv.id || ""),
    name: mv.name || "MV",
    cover: httpsUrl(mv.cover || mv.picUrl || mv.imgurl || ""),
    artist: mv.artistName || mv.artist?.name || "",
    artistId: String(mv.artistId || mv.artist?.id || ""),
    playCount: Number(mv.playCount || 0),
    duration: Number(mv.duration || 0),
    publishTime: Number(mv.publishTime || 0),
    briefDesc: String(mv.briefDesc || mv.desc || ""),
    subed: Boolean(mv.subed)
  };
}

export function normalizeAudio(item) {
  const url = httpsUrl(item?.url);
  const trialSeconds =
    item?.freeTrialInfo && Number(item.freeTrialInfo.end) > 0
      ? Number(item.freeTrialInfo.end)
      : 0;
  return {
    url,
    br: Number(item?.br || 0),
    size: Number(item?.size || 0),
    type: item?.type || "",
    sr: Number(item?.sr || 0),
    actualLevel: LEVELS[item?.level] ? item.level : "",
    trialSeconds,
    expi: Number(item?.expi || 0),
    fee: Number(item?.fee || 0),
    md5: item?.md5 || "",
    code: Number(item?.code || 0)
  };
}

/* ------------------------------------------------------------------ */
/* detail / audio                                                      */
/* ------------------------------------------------------------------ */

export async function getSongDetail(id, opts = {}) {
  const data = await ncmRequest(
    "/api/v3/song/detail",
    { c: JSON.stringify([{ id: String(id) }]) },
    opts
  );
  const song = data?.songs?.[0];
  const privilege = data?.privileges?.[0] || null;
  if (!song) throw new NcmError("没有找到这首歌曲", 404, "SONG_NOT_FOUND");
  return { raw: song, song: normalizeSong(song, privilege), privilege };
}

export async function getSongDetails(ids, opts = {}) {
  const list = [...new Set(ids.map(String).filter(Boolean))];
  if (!list.length) return [];
  const out = [];
  for (let index = 0; index < list.length; index += 500) {
    const chunk = list.slice(index, index + 500);
    const data = await ncmRequest(
      "/api/v3/song/detail",
      { c: JSON.stringify(chunk.map((id) => ({ id }))) },
      opts
    );
    const privileges = data?.privileges || [];
    (data?.songs || []).forEach((song, position) => {
      out.push(normalizeSong(song, privileges[position] || null));
    });
  }
  return out;
}

export async function getPlaylistRaw(id, opts = {}) {
  const data = await ncmRequest(
    "/api/v6/playlist/detail",
    { id: String(id), n: 100000, s: 8 },
    opts
  );
  if (!data?.playlist) {
    throw new NcmError("没有找到这个歌单", 404, "PLAYLIST_NOT_FOUND");
  }
  return data.playlist;
}

/**
 * 分页读取歌单歌曲：先拿 trackIds，再按页取歌曲详情。
 */
export async function getPlaylistTracks(id, { offset = 0, limit = 100 } = {}, opts = {}) {
  const playlist = await getPlaylistRaw(id, opts);
  const trackIds = (playlist.trackIds || [])
    .map((item) => String(item.id || item))
    .filter(Boolean);
  const slice = trackIds.slice(offset, offset + limit);
  const songs = slice.length ? await getSongDetails(slice, opts) : [];
  return {
    playlist,
    trackIds,
    total: trackIds.length,
    offset,
    limit,
    songs,
    hasMore: offset + slice.length < trackIds.length,
    nextOffset: Math.min(offset + limit, trackIds.length)
  };
}

async function requestSongUrl(id, level, opts = {}, legacy = false) {
  if (legacy) {
    const br = LEVELS[level]?.br || 320000;
    const data = await ncmRequest(
      "/api/song/enhance/player/url",
      { ids: `[${id}]`, br: Math.min(br, 999000) },
      opts
    );
    return data?.data?.[0] || null;
  }
  const data = await ncmRequest(
    "/api/song/enhance/player/url/v1",
    {
      ids: `[${id}]`,
      level,
      encodeType: "flac",
      ...(level === "sky" ? { immerseType: "c51" } : {})
    },
    opts
  );
  return data?.data?.[0] || null;
}

export async function getSongUrl(id, requestedLevel = "exhigh", opts = {}) {
  const requested = normalizeLevel(requestedLevel, "exhigh");
  const candidates = [];
  const levels = [
    requested,
    ...PARSE_LEVELS.map((item) => item.key).filter(
      (key) => LEVELS[key]?.rank < LEVELS[requested]?.rank
    )
  ];
  let lastError = null;

  for (const level of [...new Set(levels)]) {
    try {
      const item = await requestSongUrl(id, level, opts);
      if (item?.url) {
        candidates.push({ ...normalizeAudio(item), requested: level });
        if (!item.freeTrialInfo) break;
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (!candidates.length) {
    for (const level of ["exhigh", "standard"]) {
      try {
        const item = await requestSongUrl(id, level, opts, true);
        if (item?.url) {
          candidates.push({ ...normalizeAudio(item), requested: level, legacy: true });
          break;
        }
      } catch (error) {
        lastError = error;
      }
    }
  }

  const playable = candidates.filter((item) => item.url);
  if (!playable.length) {
    return {
      audio: null,
      audioError:
        lastError?.message ||
        "当前歌曲没有可用音频，可能受版权、地区或账号权限限制"
    };
  }
  const full = playable.filter((item) => !item.trialSeconds);
  const pool = full.length ? full : playable;
  pool.sort((a, b) => b.br - a.br);
  const best = pool[0];
  const actualLevel = best.actualLevel || best.requested || requested;
  return {
    audio: {
      ...best,
      actualLevel,
      actualLabel: LEVELS[actualLevel]?.label || "",
      fallback: Boolean(best.actualLevel && best.actualLevel !== requested),
      requestedLevel: requested,
      trial: Boolean(best.trialSeconds)
    },
    audioError: ""
  };
}

export async function scanQuality(id, level, opts = {}) {
  let item = null;
  let error = "";
  try {
    item = await requestSongUrl(id, level.key, opts);
  } catch (cause) {
    error = cause?.message || "接口请求失败";
  }
  if ((!item || !item.url || item.freeTrialInfo) && level.legacyBr) {
    try {
      const legacy = await requestSongUrl(id, level.key, opts, true);
      if (legacy?.url) {
        item = legacy;
        error = "";
      }
    } catch (cause) {
      if (!error) error = cause?.message || "接口请求失败";
    }
  }
  const audio = normalizeAudio(item || {});
  if (!audio.url) {
    return {
      key: level.key,
      label: level.label,
      expected: level.expected,
      status: "unavailable",
      url: "",
      br: 0,
      size: 0,
      type: "",
      sr: 0,
      actualLevel: "",
      actualLabel: "",
      fallback: false,
      trialSeconds: 0,
      reason: error || "当前账号或版权未返回可用链接"
    };
  }
  const actualLevel = audio.actualLevel || level.key;
  const status = audio.trialSeconds
    ? "trial"
    : actualLevel !== level.key
      ? "fallback"
      : "available";
  return {
    key: level.key,
    label: level.label,
    expected: level.expected,
    status,
    url: audio.url,
    br: audio.br,
    size: audio.size,
    type: audio.type,
    sr: audio.sr,
    md5: audio.md5,
    actualLevel,
    actualLabel: LEVELS[actualLevel]?.label || "",
    fallback: actualLevel !== level.key,
    trialSeconds: audio.trialSeconds,
    expi: audio.expi,
    reason:
      status === "fallback"
        ? `实际返回${LEVELS[actualLevel]?.label || actualLevel}`
        : status === "trial"
          ? `仅可试听 ${audio.trialSeconds} 秒`
          : "完整音频"
  };
}

export async function parseSongQuality(id, opts = {}) {
  const detail = await getSongDetail(id, opts);
  const items = await mapLimit(PARSE_LEVELS, 3, (level) =>
    scanQuality(String(id), level, opts)
  );
  return { song: detail.song, items };
}

export async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run())
  );
  return results;
}

/* ------------------------------------------------------------------ */
/* md5 (cloud upload needs it, WebCrypto has no MD5)                   */
/* ------------------------------------------------------------------ */

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5,
  9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11,
  16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10,
  15, 21
];
const MD5_K = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32)
);

export function md5Hex(bytes) {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const bitLength = input.length * 8;
  const paddedLength = (((input.length + 8) >> 6) + 1) << 6;
  const buffer = new Uint8Array(paddedLength);
  buffer.set(input);
  buffer[input.length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(paddedLength - 8, bitLength >>> 0, true);
  view.setUint32(paddedLength - 4, Math.floor(bitLength / 2 ** 32), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < paddedLength; offset += 64) {
    const M = new Array(16);
    for (let i = 0; i < 16; i++) M[i] = view.getUint32(offset + i * 4, true);
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F;
      let g;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const tmp = D;
      D = C;
      C = B;
      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      B = (B + ((sum << MD5_S[i]) | (sum >>> (32 - MD5_S[i])))) >>> 0;
      A = tmp;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const digest = new Uint8Array(16);
  const out = new DataView(digest.buffer);
  out.setUint32(0, a0, true);
  out.setUint32(4, b0, true);
  out.setUint32(8, c0, true);
  out.setUint32(12, d0, true);
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/* ------------------------------------------------------------------ */
/* audio tag metadata (best effort)                                    */
/* ------------------------------------------------------------------ */

function decodeText(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes).replace(/\0+$/g, "").trim();
  } catch {
    return "";
  }
}

function parseId3(bytes) {
  if (bytes.length < 10) return null;
  if (!(bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)) return null;
  const version = bytes[3];
  const size =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);
  const end = Math.min(bytes.length, 10 + size);
  const tags = {};
  let offset = 10;
  const frameHeader = version === 4 ? 10 : 10;
  while (offset + frameHeader < end) {
    let id;
    if (version === 2) {
      id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2]);
    } else {
      id = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
    }
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
    let frameSize;
    if (version === 2) {
      frameSize = (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
    } else if (version === 4) {
      frameSize =
        ((bytes[offset + 4] & 0x7f) << 21) |
        ((bytes[offset + 5] & 0x7f) << 14) |
        ((bytes[offset + 6] & 0x7f) << 7) |
        (bytes[offset + 7] & 0x7f);
    } else {
      frameSize =
        (bytes[offset + 4] << 24) |
        (bytes[offset + 5] << 16) |
        (bytes[offset + 6] << 8) |
        bytes[offset + 7];
    }
    if (frameSize <= 0) break;
    const dataStart = offset + (version === 2 ? 6 : 10);
    const data = bytes.subarray(dataStart, Math.min(dataStart + frameSize, end));
    if (data.length > 1) {
      const encoding = data[0];
      let textBytes = data.subarray(1);
      if (encoding === 1 || encoding === 2) {
        if (textBytes.length % 2) textBytes = textBytes.subarray(0, textBytes.length - 1);
        try {
          tags[id] = new TextDecoder(encoding === 2 ? "utf-16be" : "utf-16le")
            .decode(textBytes)
            .replace(/\0+$/g, "")
            .replace(/^\uFEFF/, "")
            .trim();
        } catch {
          /* ignore */
        }
      } else {
        tags[id] = decodeText(textBytes);
      }
    }
    offset = dataStart + frameSize;
  }
  return tags;
}

function parseFlac(bytes) {
  if (bytes.length < 8) return null;
  if (!(bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43)) {
    return null;
  }
  let offset = 4;
  const tags = {};
  while (offset + 4 <= bytes.length) {
    const header = bytes[offset];
    const last = header & 0x80;
    const type = header & 0x7f;
    const size =
      (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    const start = offset + 4;
    const end = start + size;
    if (end > bytes.length) break;
    if (type === 4) {
      const block = bytes.subarray(start, end);
      const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
      if (block.length >= 4) {
        const vendorLength = view.getUint32(0, true);
        let cursor = 4 + vendorLength;
        if (cursor + 4 <= block.length) {
          const count = view.getUint32(cursor, true);
          cursor += 4;
          for (let i = 0; i < count && cursor + 4 <= block.length; i++) {
            const length = view.getUint32(cursor, true);
            cursor += 4;
            const entry = decodeText(block.subarray(cursor, cursor + length));
            cursor += length;
            const eq = entry.indexOf("=");
            if (eq > 0) {
              const key = entry.slice(0, eq).toUpperCase();
              const value = entry.slice(eq + 1);
              if (key === "TITLE") tags.TIT2 = value;
              if (key === "ARTIST") tags.TPE1 = value;
              if (key === "ALBUM") tags.TALB = value;
            }
          }
        }
      }
    }
    if (last) break;
    offset = end;
  }
  return tags;
}

export function readAudioTags(bytes, filename = "") {
  const fallbackName = String(filename || "")
    .replace(/\.[^.]+$/, "")
    .replace(/_/g, " ")
    .trim();
  let tags = null;
  try {
    tags = parseId3(bytes) || parseFlac(bytes);
  } catch {
    tags = null;
  }
  const title = tags?.TIT2 || tags?.TT2 || "";
  const artist = tags?.TPE1 || tags?.TP1 || "";
  const album = tags?.TALB || tags?.TAL || "";
  const parts = fallbackName.split(/\s*[-–—]\s*/);
  return {
    title: title || (parts.length > 1 ? parts.slice(1).join(" - ") : fallbackName) || "未命名歌曲",
    artist: artist || (parts.length > 1 ? parts[0] : "未知歌手"),
    album: album || "未知专辑"
  };
}
