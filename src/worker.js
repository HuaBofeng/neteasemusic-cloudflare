/* © 2026 HuaBofeng · https://github.com/HuaBofeng/neteasemusic-cloudflare */
/**
 * 声屿 · Cloudflare Worker
 *
 * 静态资源由 Workers Static Assets 提供，/api/* 由本 Worker 处理。
 * 网易云能力统一通过 src/ncm.js 请求 NETEASE_API_BASE（API Enhanced）。
 */

import {
  NcmError,
  PARSE_LEVELS,
  LEVELS,
  cleanNeteaseCookie,
  clientCookie,
  hasMusicU,
  normalizeLevel,
  ncmRequest,
  configureNcm,
  getSongDetail,
  getSongDetails,
  getSongUrl,
  getPlaylistRaw,
  getPlaylistTracks,
  parseSongQuality,
  scanQuality,
  normalizeSong,
  normalizeCloudSong,
  normalizePlaylist,
  normalizeArtist,
  normalizeAlbum,
  normalizeProfile,
  normalizeComment,
  normalizeMv,
  normalizeAudio,
  mapLimit,
  USER_AGENT,
  readAudioTags,
  md5Hex,
  httpsUrl
} from "./ncm.js";

const SESSION_COOKIE = "sy_cf_session";
const SOURCE_COOKIE = "sy_cf_source";
const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
const SOURCE_MAX_AGE = 365 * 24 * 60 * 60;
const APP_NAME = "shengyu-cloudflare";
const DEFAULT_API_BASE = "https://musicapi.huabofeng.eu.org";

function getDefaultApiBase(env) {
  return String(env?.NETEASE_API_BASE || DEFAULT_API_BASE).trim();
}

class HttpError extends Error {
  constructor(message, status = 500, code = "ERROR") {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function jsonError(error) {
  const status =
    Number.isInteger(error?.status) && error.status >= 400 ? error.status : 502;
  return json(
    {
      ok: false,
      error: error?.message || "服务暂时不可用",
      code: error?.code || "INTERNAL"
    },
    status
  );
}

function ensureMethod(request, method) {
  if (request.method !== method) {
    throw new HttpError(`只支持 ${method} 请求`, 405, "METHOD_NOT_ALLOWED");
  }
}

function requireSameOrigin(request) {
  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get("Origin");
  if (origin) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin).origin;
    } catch {
      throw new HttpError("请求来源无效", 403, "BAD_ORIGIN");
    }
    if (parsedOrigin !== requestOrigin) {
      throw new HttpError("跨站请求被拒绝", 403, "BAD_ORIGIN");
    }
  }
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new HttpError("跨站请求被拒绝", 403, "BAD_ORIGIN");
  }
}

async function readBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

async function handleDataSource(env, request) {
  if (request.method === "GET") {
    const source = readDataSource(request, env);
    return json({
      ok: true,
      mode: source.mode,
      apiBase: source.apiBase,
      defaultApiBase: getDefaultApiBase(env)
    });
  }
  ensureMethod(request, "POST");
  requireSameOrigin(request);
  const contentType = String(request.headers.get("Content-Type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    throw new HttpError("请求格式不正确", 415, "BAD_CONTENT_TYPE");
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    throw new HttpError("请求格式不正确", 400, "BAD_JSON");
  }
  const source = normalizeDataSource(payload, getDefaultApiBase(env));
  if (source.apiBase && new URL(source.apiBase).origin === new URL(request.url).origin) {
    throw new HttpError("API 地址不能指向本站", 400, "BAD_API_BASE");
  }
  return json(
    { ok: true, mode: source.mode, apiBase: source.apiBase },
    200,
    { "Set-Cookie": sourceCookie(request, source) }
  );
}

/* ------------------------------------------------------------------ */
/* session                                                             */
/* ------------------------------------------------------------------ */

function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

function bytesToBinary(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return binary;
}

function encodeBase64Url(value) {
  const bytes = new TextEncoder().encode(value);
  return btoa(bytesToBinary(bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64Url(value) {
  const padded =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function readSession(request) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const encoded = cookies[SESSION_COOKIE];
  if (!encoded) return { cookie: "", profile: null };
  try {
    const decoded = decodeBase64Url(encoded);
    if (decoded.startsWith("{")) {
      const parsed = JSON.parse(decoded);
      return {
        cookie: cleanNeteaseCookie(parsed?.cookie || ""),
        profile: parsed?.profile || null
      };
    }
    return { cookie: cleanNeteaseCookie(decoded), profile: null };
  } catch {
    return { cookie: "", profile: null };
  }
}

function sessionCookie(request, neteaseCookie, remember = true, profile = null) {
  const essential = cleanNeteaseCookie(neteaseCookie);
  const encoded = encodeBase64Url(
    profile ? JSON.stringify({ cookie: essential, profile }) : essential
  );
  const secure = new URL(request.url).protocol === "https:";
  return [
    `${SESSION_COOKIE}=${encoded}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    ...(remember ? [`Max-Age=${SESSION_MAX_AGE}`] : []),
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === "https:";
  return [
    `${SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

function normalizeDataSource(value = {}, fallbackBase = "") {
  const mode = value?.mode === "direct" ? "direct" : "api";
  if (mode === "direct") return { mode, apiBase: "" };
  const candidate =
    String(value?.apiBase || "").trim() ||
    String(fallbackBase || "").trim();
  if (!candidate) {
    if (value?.mode === "api") {
      throw new HttpError("请填写 API 地址", 400, "BAD_API_BASE");
    }
    return { mode: "direct", apiBase: "" };
  }
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new HttpError("API 地址格式不正确", 400, "BAD_API_BASE");
  }
  if (url.protocol !== "https:") {
    throw new HttpError("API 地址必须使用 HTTPS", 400, "BAD_API_BASE");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  const octets = host.split(".").map(Number);
  const privateIpv4 =
    octets.length === 4 &&
    octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) &&
    (octets[0] === 0 ||
      octets[0] === 10 ||
      octets[0] === 127 ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) ||
      octets[0] >= 224);
  const privateIpv6 =
    host.includes(":") &&
    (host === "::" ||
      host === "::1" ||
      /^f[cd]/i.test(host) ||
      /^fe[89ab]/i.test(host) ||
      host.startsWith("::ffff:") ||
      host.startsWith("0:0:0:0:0:ffff:"));
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    privateIpv4 ||
    privateIpv6
  ) {
    throw new HttpError("API 地址不能指向内网", 400, "BAD_API_BASE");
  }
  if (url.username || url.password) {
    throw new HttpError("API 地址不能包含账号密码", 400, "BAD_API_BASE");
  }
  const base = `${url.origin}${url.pathname}`.replace(/\/+$/, "");
  return { mode, apiBase: base };
}

function readDataSource(request, env) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const encoded = cookies[SOURCE_COOKIE];
  const fallbackBase = getDefaultApiBase(env);
  if (encoded) {
    try {
      const parsed = JSON.parse(decodeBase64Url(encoded));
      return normalizeDataSource(parsed, fallbackBase);
    } catch {
      /* fall through to env default */
    }
  }
  if (!fallbackBase) return { mode: "direct", apiBase: "" };
  return normalizeDataSource(
    { mode: "api", apiBase: fallbackBase },
    fallbackBase
  );
}

function sourceCookie(request, source) {
  const secure = new URL(request.url).protocol === "https:";
  return [
    `${SOURCE_COOKIE}=${encodeBase64Url(JSON.stringify(source))}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SOURCE_MAX_AGE}`,
    ...(secure ? ["Secure"] : [])
  ].join("; ");
}

/**
 * 请求使用的网易云 Cookie：
 *  1. 浏览器 Session Cookie（用户自己登录）
 *  2. 环境变量 NCM_COOKIE（部署者预置，开箱即用）
 */
function resolveCookie(request, env) {
  const session = readSession(request);
  if (hasMusicU(session.cookie)) return { cookie: session.cookie, source: "session", profile: session.profile };
  const preset = cleanNeteaseCookie(env?.NCM_COOKIE);
  if (hasMusicU(preset)) return { cookie: preset, source: "env", profile: null };
  return { cookie: "", source: "guest", profile: null };
}

async function accountInfo(env, cookie) {
  if (!cookie) return { loggedIn: false, profile: null, account: null };
  const data = await ncmRequest("/api/nuser/account/get", {}, { cookie });
  const profile = normalizeProfile(data?.profile || data?.account || null);
  return {
    loggedIn: Boolean(profile?.userId),
    profile,
    account: data?.account || null
  };
}

async function currentIdentity(env, request) {
  const { cookie, profile, source } = resolveCookie(request, env);
  if (profile?.userId || !cookie) return { cookie, profile, source };
  const info = await accountInfo(env, cookie);
  return { cookie, profile: info.profile, source, account: info.account };
}

async function requireAuth(env, request) {
  const { cookie, source, profile } = resolveCookie(request, env);
  if (!cookie) {
    throw new HttpError("请先登录网易云账号", 401, "LOGIN_REQUIRED");
  }
  if (profile?.userId) return { cookie, profile: normalizeProfile(profile), source };
  try {
    const info = await accountInfo(env, cookie);
    if (!info.loggedIn) {
      throw new HttpError("登录已失效，请重新登录", 401, "LOGIN_EXPIRED");
    }
    return { cookie, profile: info.profile, source };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError("无法验证登录状态，请稍后重试", 401, "LOGIN_CHECK_FAILED");
  }
}

function cookieKey(cookie) {
  const musicU = (String(cookie || "").match(/MUSIC_U=([^;]+)/) || [])[1] || "";
  return musicU.slice(-20) || "guest";
}

/* ------------------------------------------------------------------ */
/* tiny cache                                                          */
/* ------------------------------------------------------------------ */

const memoryCache = new Map();

async function cached(key, ttl, loader) {
  const hit = memoryCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await loader();
  memoryCache.set(key, { value, expires: Date.now() + ttl });
  if (memoryCache.size > 240) {
    const now = Date.now();
    for (const [entryKey, entry] of memoryCache) {
      if (entry.expires <= now) memoryCache.delete(entryKey);
    }
    while (memoryCache.size > 180) {
      memoryCache.delete(memoryCache.keys().next().value);
    }
  }
  return value;
}

/* ------------------------------------------------------------------ */
/* auth routes                                                         */
/* ------------------------------------------------------------------ */

async function handleAuthConfig(env) {
  return json({
    ok: true,
    mode: "direct",
    apiConfigured: true,
    hasDefaultCookie: hasMusicU(cleanNeteaseCookie(env?.NCM_COOKIE)),
    loginEnabled: true,
    features: {
      cookie: true,
      qr: true,
      phone: true,
      password: true,
      cloud: true,
      parse: true
    }
  });
}

async function handleAuthSession(env, request) {
  ensureMethod(request, "GET");
  const { cookie, source, profile } = resolveCookie(request, env);
  if (!cookie) {
    return json({
      ok: true,
      loggedIn: false,
      profile: null,
      source,
      apiConfigured: true
    });
  }
  if (profile?.userId) {
    return json({
      ok: true,
      loggedIn: true,
      profile: normalizeProfile(profile),
      source,
      apiConfigured: true
    });
  }
  try {
    const info = await accountInfo(env, cookie);
    if (!info.loggedIn) {
      return json(
        {
          ok: true,
          loggedIn: false,
          profile: null,
          source,
          apiConfigured: true
        },
        200,
        source === "session" ? { "Set-Cookie": clearSessionCookie(request) } : {}
      );
    }
    return json({
      ok: true,
      loggedIn: true,
      profile: info.profile,
      source,
      apiConfigured: true
    });
  } catch (error) {
    return json({
      ok: true,
      loggedIn: false,
      profile: null,
      source,
      error: error?.message || "登录状态读取失败",
      apiConfigured: true
    });
  }
}

async function handleAuthCookie(env, request) {
  ensureMethod(request, "POST");
  const body = await readBody(request);
  const cookie = cleanNeteaseCookie(body.cookie);
  const remember = body.remember !== false;
  if (!hasMusicU(cookie)) {
    throw new HttpError(
      "Cookie 中缺少 MUSIC_U。可以直接粘贴 MUSIC_U 的值，或完整的 Cookie 字符串。",
      400,
      "BAD_COOKIE"
    );
  }
  const info = await accountInfo(env, cookie);
  if (!info.loggedIn) {
    throw new HttpError("Cookie 已失效或不包含有效登录态", 401, "COOKIE_INVALID");
  }
  return json(
    {
      ok: true,
      loggedIn: true,
      profile: info.profile,
      source: "session",
      apiConfigured: true
    },
    200,
    { "Set-Cookie": sessionCookie(request, cookie, remember, info.profile) }
  );
}

async function handleAuthLogout(env, request) {
  ensureMethod(request, "POST");
  return json(
    { ok: true, loggedIn: false },
    200,
    { "Set-Cookie": clearSessionCookie(request) }
  );
}

async function handleAuthAccount(env, request) {
  const { cookie, source } = resolveCookie(request, env);
  if (!cookie) return json({ ok: true, loggedIn: false, profile: null });
  const info = await accountInfo(env, cookie);
  return json({
    ok: true,
    loggedIn: info.loggedIn,
    profile: info.profile,
    account: info.account,
    source
  });
}

async function handleAuthQrStart(env, request) {
  ensureMethod(request, "GET");
  const data = await ncmRequest(
    "/api/login/qrcode/unikey",
    { type: 3 },
    { timeout: 8000, noCsrf: true }
  );
  const key = data?.unikey || data?.data?.unikey;
  if (!key) throw new HttpError("二维码 key 获取失败", 502, "QR_KEY");
  return json({
    ok: true,
    key,
    qrurl: `https://music.163.com/login?codekey=${key}`,
    expiresIn: 180
  });
}

async function handleAuthQrCheck(env, request, url) {
  ensureMethod(request, "GET");
  const key = String(url.searchParams.get("key") || "").trim();
  if (!key) throw new HttpError("缺少二维码 key", 400, "BAD_KEY");
  const remember = url.searchParams.get("remember") !== "0";
  const data = await ncmRequest(
    "/api/login/qrcode/client/login",
    { key, type: 3 },
    { timeout: 8000, noCsrf: true }
  );
  const code = Number(data?.code || 0);
  if (code !== 803) {
    return json({
      ok: true,
      status: code,
      message: data?.message || "",
      nickname: String(data?.nickname || ""),
      avatarUrl: httpsUrl(data?.avatarUrl || ""),
      loggedIn: false
    });
  }
  const cookie = cleanNeteaseCookie(data?.cookie);
  if (!hasMusicU(cookie)) {
    throw new HttpError("扫码成功，但接口没有返回登录 Cookie", 502, "NO_COOKIE");
  }
  const info = await accountInfo(env, cookie);
  return json(
    {
      ok: true,
      status: 803,
      message: "登录成功",
      loggedIn: true,
      profile: info.profile
    },
    200,
    { "Set-Cookie": sessionCookie(request, cookie, remember, info.profile) }
  );
}

async function handleAuthCaptcha(env, request) {
  ensureMethod(request, "POST");
  const body = await readBody(request);
  const phone = String(body.phone || "").trim();
  const ctcode = String(body.countrycode || "86").trim();
  if (!/^\d{5,15}$/.test(phone)) {
    throw new HttpError("请输入正确的手机号", 400, "BAD_PHONE");
  }
  const data = await ncmRequest(
    "/api/sms/captcha/sent",
    { cellphone: phone, ctcode },
    { timeout: 10000, noCsrf: true }
  );
  return json({
    ok: Number(data?.code || 0) === 200,
    code: Number(data?.code || 0),
    message: data?.message || data?.msg || "验证码已发送"
  });
}

async function handleAuthPhone(env, request) {
  ensureMethod(request, "POST");
  const body = await readBody(request);
  const phone = String(body.phone || "").trim();
  const captcha = String(body.captcha || "").trim();
  const countrycode = String(body.countrycode || "86").trim();
  const remember = body.remember !== false;
  if (!/^\d{5,15}$/.test(phone)) {
    throw new HttpError("请输入正确的手机号", 400, "BAD_PHONE");
  }
  if (!/^\d{4,8}$/.test(captcha)) {
    throw new HttpError("请输入短信验证码", 400, "BAD_CAPTCHA");
  }
  const data = await ncmRequest(
    "/api/w/login/cellphone",
    {
      type: "1",
      https: "true",
      phone,
      countrycode,
      captcha,
      rememberLogin: "true"
    },
    { timeout: 12000, noCsrf: true }
  );
  const cookie = cleanNeteaseCookie(data?.cookie);
  if (!hasMusicU(cookie)) {
    throw new HttpError(
      data?.message || data?.msg || "登录失败，请检查验证码",
      401,
      "LOGIN_FAILED"
    );
  }
  const info = await accountInfo(env, cookie);
  return json(
    {
      ok: true,
      loggedIn: true,
      profile: info.profile
    },
    200,
    { "Set-Cookie": sessionCookie(request, cookie, remember, info.profile) }
  );
}

async function handleAuthPassword(env, request) {
  ensureMethod(request, "POST");
  const body = await readBody(request);
  const account = String(body.account || "").trim();
  const password = String(body.password || "");
  const countrycode = String(body.countrycode || "86").trim();
  const remember = body.remember !== false;
  if (!account) throw new HttpError("请输入手机号或邮箱", 400, "BAD_ACCOUNT");
  if (!password) throw new HttpError("请输入密码", 400, "BAD_PASSWORD");

  const isEmail = account.includes("@");
  const data = isEmail
    ? await ncmRequest(
        "/api/w/login",
        { username: account, password, rememberLogin: "true" },
        { timeout: 12000, noCsrf: true }
      )
    : await ncmRequest(
        "/api/w/login/cellphone",
        {
          type: "1",
          https: "true",
          phone: account,
          countrycode,
          password,
          rememberLogin: "true"
        },
        { timeout: 12000, noCsrf: true }
      );

  const cookie = cleanNeteaseCookie(data?.cookie);
  if (!hasMusicU(cookie)) {
    throw new HttpError(
      data?.message || data?.msg || "登录失败，请检查账号密码",
      401,
      "LOGIN_FAILED"
    );
  }
  const info = await accountInfo(env, cookie);
  return json(
    {
      ok: true,
      loggedIn: true,
      profile: info.profile
    },
    200,
    { "Set-Cookie": sessionCookie(request, cookie, remember, info.profile) }
  );
}

/* ------------------------------------------------------------------ */
/* home / discover / search                                            */
/* ------------------------------------------------------------------ */

function homeHasContent(home) {
  return Boolean(
    home.playlists.length ||
      home.newSongs.length ||
      home.charts.length ||
      home.banners.length ||
      home.privatecontent.length ||
      home.mvs.length
  );
}

async function fetchHome(cookie, direct = false) {
  const request = (path, params = {}) => ncmRequest(path, params, { cookie, direct });
  const [playlists, newSongs, charts, banners, privatecontent, mvs] =
    await Promise.allSettled([
      request("/api/personalized/playlist", { limit: 12 }),
      request("/api/personalized/newsong", { limit: 12 }),
      request("/api/toplist", {}),
      request("/api/v2/banner/get", { clientType: "pc" }),
      request("/api/personalized/privatecontent", {}),
      request("/api/personalized/mv", {})
    ]);
  const pick = (result, fallback) =>
    result.status === "fulfilled" ? result.value : fallback;
  return {
    playlists: (pick(playlists, {})?.result || [])
      .map(normalizePlaylist)
      .filter((item) => item.id),
    newSongs: (pick(newSongs, {})?.result || [])
      .map((item) => normalizeSong(item.song || item))
      .filter((item) => item.id),
    charts: (pick(charts, {})?.list || [])
      .slice(0, 6)
      .map(normalizePlaylist)
      .filter((item) => item.id),
    banners: (pick(banners, {})?.banners || []).map((item) => ({
      id: String(item.bannerId || item.id || ""),
      image: httpsUrl(item.pic || item.imageUrl || item.picUrl || ""),
      url: String(item.url || ""),
      title: String(item.title || item.typeTitle || ""),
      typeTitle: String(item.typeTitle || "")
    })),
    privatecontent: (pick(privatecontent, {})?.result || []).map((item) => ({
      id: String(item.id || ""),
      name: String(item.name || ""),
      picUrl: httpsUrl(item.picUrl || item.sPicUrl || ""),
      copywriter: String(item.copywriter || "")
    })),
    mvs: (pick(mvs, {})?.result || []).slice(0, 6).map(normalizeMv)
  };
}

async function loadHome(env, cookie) {
  const key = `home:${cookieKey(cookie)}:${new Date().toISOString().slice(0, 13)}`;
  return cached(key, 10 * 60 * 1000, async () => {
    let home = await fetchHome(cookie);
    if (!homeHasContent(home)) {
      const fallback = await fetchHome(cookie, true);
      if (homeHasContent(fallback)) home = fallback;
    }
    if (!homeHasContent(home)) {
      throw new HttpError("首页数据暂时不可用", 502, "HOME_UNAVAILABLE");
    }
    return home;
  });
}

async function handleHome(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const home = await loadHome(env, cookie);
  return json({ ok: true, ...home });
}

async function handleDiscover(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const home = await loadHome(env, cookie);
  const [albums, artists] = await Promise.allSettled([
    ncmRequest("/api/discovery/newAlbum", { limit: 12 }, { cookie }),
    ncmRequest("/api/artist/top", { limit: 12, offset: 0 }, { cookie })
  ]);
  return json({
    ok: true,
    ...home,
    albums: (albums.status === "fulfilled" ? albums.value?.albums || [] : [])
      .map(normalizeAlbum)
      .filter((item) => item.id),
    artists: (artists.status === "fulfilled" ? artists.value?.artists || [] : [])
      .map(normalizeArtist)
      .filter((item) => item.id)
  });
}

async function handleToplist(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/toplist", {}, { cookie });
  const items = (data?.list || []).map(normalizePlaylist).filter((item) => item.id);
  return json({ ok: true, items });
}

async function handleToplistDetail(env, request, url) {
  ensureMethod(request, "GET");
  const id = String(url.searchParams.get("id") || "").trim();
  if (!/^\d{1,20}$/.test(id)) throw new HttpError("榜单 ID 无效", 400, "BAD_ID");
  const { cookie } = resolveCookie(request, env);
  const playlist = await getPlaylistRaw(id, { cookie });
  const songs = (playlist.tracks || []).map((item) => normalizeSong(item));
  return json({
    ok: true,
    playlist: normalizePlaylist(playlist),
    songs,
    trackCount: Number(playlist.trackCount || songs.length),
    updateTime: Number(playlist.updateTime || 0)
  });
}

async function handleDaily(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const data = await ncmRequest(
    "/api/v1/discovery/recommend/songs",
    { limit: 100 },
    { cookie }
  );
  const songs = (
    data?.data?.dailySongs ||
    data?.recommend ||
    data?.data?.recommend ||
    []
  )
    .map((item) => normalizeSong(item))
    .filter((item) => item.id);
  const privileges = data?.data?.privileges || data?.privileges || [];
  privileges.forEach((privilege, index) => {
    if (songs[index] && privilege?.id === Number(songs[index].id)) {
      songs[index] = normalizeSong(
        { ...songs[index], privilege },
        privilege
      );
    }
  });
  return json({ ok: true, songs, date: new Date().toISOString().slice(0, 10) });
}

async function handlePersonalFm(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const mode = String(url.searchParams.get("mode") || "DEFAULT");
  const data = await ncmRequest(
    mode === "SCENE_RCMD"
      ? "/api/v1/radio/get"
      : "/api/v1/radio/get",
    mode === "SCENE_RCMD" ? { mode } : {},
    { cookie }
  );
  const songs = (data?.data || [])
    .map((item) => normalizeSong(item, item.privilege || null))
    .filter((item) => item.id);
  return json({ ok: true, songs });
}

async function handleHeartMode(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await requireAuth(env, request);
  const songId = String(url.searchParams.get("start") || "").trim();
  let playlistId = String(url.searchParams.get("playlistId") || "").trim();
  const count = queryInt(url, "count", 5, 1, 20);
  if (!songId) throw new HttpError("缺少起始歌曲", 400, "BAD_ID");
  if (!playlistId) {
    const liked = await likedPlaylistId(env, cookie, profile.userId);
    playlistId = liked?.id || "";
  }
  let songs = [];
  if (playlistId) {
    try {
      const data = await ncmRequest(
        "/api/playmode/intelligence/list",
        {
          songId,
          type: "fromPlayOne",
          playlistId,
          startMusicId: songId,
          count
        },
        { cookie }
      );
      songs = (data?.data || [])
        .map((item) =>
          normalizeSong(item.songInfo || item, item.songInfo?.privilege || null)
        )
        .filter((item) => item.id);
    } catch {
      songs = [];
    }
  }
  if (!songs.length) {
    const data = await ncmRequest(
      "/api/v1/discovery/simiSong",
      { songid: songId, limit: count },
      { cookie }
    );
    songs = (data?.songs || [])
      .map((song) => normalizeSong(song))
      .filter((item) => item.id);
  }
  return json({ ok: true, songs, playlistId });
}

async function handleSearch(env, request, url) {
  ensureMethod(request, "GET");
  const q = String(url.searchParams.get("q") || url.searchParams.get("keywords") || "").trim();
  const type = queryInt(url, "type", 1, 0, 10000);
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  if (!q) throw new HttpError("请输入搜索关键词", 400, "BAD_QUERY");
  const { cookie } = resolveCookie(request, env);

  let data = null;
  try {
    data = await ncmRequest(
      "/api/cloudsearch/pc",
      { s: q, type, limit, offset, total: "true" },
      { cookie }
    );
  } catch {
    data = await ncmRequest(
      "/api/search/get",
      { s: q, type, limit, offset },
      { cookie }
    );
  }
  const result = data?.result || {};
  const totalCount = Number(
    result.songCount ||
      result.albumCount ||
      result.artistCount ||
      result.playlistCount ||
      result.userprofileCount ||
      result.mvCount ||
      result.videoCount ||
      result.djRadiosCount ||
      result.lyricCount ||
      0
  );

  let items = [];
  if (type === 1) {
    const privileges = result.privileges || [];
    items = (result.songs || []).map((song, index) => {
      const privilege =
        privileges[index] || (privileges.find((p) => p.id === song.id) || null);
      return normalizeSong(song, privilege);
    });
  } else if (type === 10) {
    items = (result.albums || []).map(normalizeAlbum);
  } else if (type === 100) {
    items = (result.artists || []).map(normalizeArtist);
  } else if (type === 1000) {
    items = (result.playlists || []).map(normalizePlaylist);
  } else if (type === 1002) {
    items = (result.userprofiles || []).map((user) => ({
      id: String(user.userId || user.id || ""),
      nickname: String(user.nickname || ""),
      avatarUrl: httpsUrl(user.avatarUrl || ""),
      signature: String(user.signature || ""),
      vipType: Number(user.vipType || 0),
      followed: Boolean(user.followed),
      follows: Number(user.follows || 0),
      followeds: Number(user.followeds || 0)
    }));
  } else if (type === 1004) {
    items = (result.mvs || []).map(normalizeMv);
  } else if (type === 1009) {
    items = (result.djRadios || []).map((radio) => ({
      id: String(radio.id || radio.rid || ""),
      name: String(radio.name || ""),
      cover: httpsUrl(radio.picUrl || radio.picURL || ""),
      creator: String(radio.dj?.nickname || ""),
      programCount: Number(radio.programCount || 0),
      subCount: Number(radio.subCount || 0)
    }));
  } else if (type === 1014 || type === 1018) {
    items = (result.videos || []).map((video) => ({
      id: String(video.vid || video.id || ""),
      name: String(video.title || video.name || ""),
      cover: httpsUrl(video.coverUrl || video.picUrl || ""),
      creator: String(video.creator?.nickname || ""),
      duration: Number(video.duration || 0),
      playCount: Number(video.playTime || 0)
    }));
  } else if (type === 2000) {
    items = (result.sounds || []).map((sound) => ({
      id: String(sound.id || ""),
      name: String(sound.name || ""),
      cover: httpsUrl(sound.picUrl || ""),
      creator: String(sound.dj?.nickname || ""),
      duration: Number(sound.duration || 0)
    }));
  } else if (type === 1006) {
    items = (result.songs || []).map((song) => normalizeSong(song));
  } else {
    items = (result.songs || result.playlists || []).map((item) =>
      item.songs ? normalizePlaylist(item) : normalizeSong(item)
    );
  }

  items = items.filter((item) => item.id);
  return json({
    ok: true,
    type,
    total: totalCount || items.length,
    items,
    hasMore: offset + items.length < (totalCount || items.length),
    offset,
    limit
  });
}

async function handleSearchSuggest(env, request, url) {
  ensureMethod(request, "GET");
  const q = String(url.searchParams.get("q") || "").trim();
  if (!q) return json({ ok: true, items: [] });
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    "/api/search/suggest/web",
    { s: q, limit: 10 },
    { cookie }
  );
  const result = data?.result || {};
  const items = [];
  for (const song of (result.songs || []).slice(0, 4)) {
    items.push({ type: 1, keyword: song.name, label: song.name, sub: (song.artists || []).map((a) => a.name).join(" / "), id: String(song.id || ""), cover: httpsUrl(song.album?.picUrl || "") });
  }
  for (const artist of (result.artists || []).slice(0, 2)) {
    items.push({ type: 100, keyword: artist.name, label: artist.name, sub: "歌手", id: String(artist.id || ""), cover: httpsUrl(artist.picUrl || "") });
  }
  for (const album of (result.albums || []).slice(0, 2)) {
    items.push({ type: 10, keyword: album.name, label: album.name, sub: "专辑", id: String(album.id || ""), cover: httpsUrl(album.picUrl || "") });
  }
  for (const playlist of (result.playlists || []).slice(0, 2)) {
    items.push({ type: 1000, keyword: playlist.name, label: playlist.name, sub: "歌单", id: String(playlist.id || ""), cover: httpsUrl(playlist.coverImgUrl || "") });
  }
  return json({ ok: true, items, orders: result.order || [] });
}

async function handleSearchHot(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/hotsearchlist/get", {}, { cookie });
  const items = (data?.data || []).map((item, index) => ({
    rank: index + 1,
    keyword: String(item.searchWord || ""),
    score: Number(item.score || 0),
    iconType: Number(item.iconType || 0),
    content: String(item.content || "")
  }));
  return json({ ok: true, items });
}

async function handleSearchDefault(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/search/defaultkeyword/get", {}, { cookie });
  return json({
    ok: true,
    keyword: String(data?.data?.showKeyword || data?.data?.realkeyword || "")
  });
}

/* ------------------------------------------------------------------ */
/* songs                                                               */
/* ------------------------------------------------------------------ */

function validateId(id, label = "ID") {
  if (!/^\d{1,20}$/.test(String(id || ""))) {
    throw new HttpError(`${label} 无效`, 400, "BAD_ID");
  }
  return String(id);
}

function queryInt(url, name, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const raw = url.searchParams.get(name);
  const value = raw === null || raw === "" ? fallback : Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(Math.trunc(value), max));
}

async function handleSong(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const level = normalizeLevel(String(url.searchParams.get("level") || "exhigh"));
  const { cookie } = resolveCookie(request, env);
  const [detail, audioResult] = await Promise.all([
    getSongDetail(id, { cookie }),
    getSongUrl(id, level, { cookie })
  ]);
  return json({
    ok: true,
    song: detail.song,
    privilege: detail.song.privilege,
    badges: detail.song.badges,
    ...audioResult
  });
}

async function handleSongs(env, request, url) {
  ensureMethod(request, "GET");
  const raw = String(url.searchParams.get("ids") || "").trim();
  const ids = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => /^\d{1,20}$/.test(item));
  if (!ids.length) throw new HttpError("缺少歌曲 ID", 400, "BAD_IDS");
  if (ids.length > 500) throw new HttpError("一次最多查询 500 首", 400, "TOO_MANY");
  const { cookie } = resolveCookie(request, env);
  const songs = await getSongDetails(ids, { cookie });
  return json({ ok: true, songs });
}

async function handleSongUrl(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const level = normalizeLevel(String(url.searchParams.get("level") || "exhigh"));
  const { cookie } = resolveCookie(request, env);
  const result = await getSongUrl(id, level, { cookie });
  return json({ ok: true, id, ...result });
}

async function handleLyric(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const { cookie } = resolveCookie(request, env);
  const [payload, translated] = await Promise.allSettled([
    ncmRequest("/api/song/lyric", { id, lv: -1, kv: -1, tv: -1 }, { cookie }),
    ncmRequest("/api/song/lyric/v1", { id, cp: false, tv: 0, lv: 0, rv: 0, kv: 0 }, { cookie })
  ]);
  const data = payload.status === "fulfilled" ? payload.value : {};
  const v1 = translated.status === "fulfilled" ? translated.value : {};
  return json({
    ok: true,
    lrc: String(data?.lrc?.lyric || ""),
    translated: String(data?.tlyric?.lyric || v1?.tlyric?.lyric || ""),
    yrc: String(data?.yrc?.lyric || v1?.yrc?.lyric || ""),
    klyric: String(data?.klyric?.lyric || ""),
    roman: String(data?.romalrc?.lyric || ""),
    noLyric: Boolean(data?.nolyric)
  });
}

function sanitizeFilename(name) {
  return String(name || "audio")
    .replace(/[\\/:*?"<>|\r\n]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function redirectToAudio(audioUrl) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: audioUrl,
      "Cache-Control": "no-store"
    }
  });
}

async function handleDownload(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const levelKey = String(url.searchParams.get("level") || "exhigh");
  const level = PARSE_LEVELS.find((item) => item.key === levelKey) || PARSE_LEVELS[5];
  const { cookie } = resolveCookie(request, env);
  const quality = await scanQuality(id, level, { cookie });
  if (!quality.url) {
    return json({ ok: false, error: quality.reason || "没有可用音频" }, 502);
  }
  return redirectToAudio(quality.url);
}

async function handleStream(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const level = normalizeLevel(String(url.searchParams.get("level") || "exhigh"));
  const { cookie } = resolveCookie(request, env);
  const result = await getSongUrl(id, level, { cookie });
  if (!result.audio?.url) {
    return json({ ok: false, error: result.audioError || "没有可用音频" }, 502);
  }
  return redirectToAudio(result.audio.url);
}

async function handleSongCheck(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const { cookie } = resolveCookie(request, env);
  const detail = await getSongDetail(id, { cookie });
  return json({
    ok: true,
    id,
    name: detail.song.name,
    badges: detail.song.badges,
    privilege: detail.song.privilege,
    available: detail.song.badges.canPlay
  });
}

/* ------------------------------------------------------------------ */
/* playlist                                                            */
/* ------------------------------------------------------------------ */

async function handlePlaylist(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌单 ID");
  const limit = queryInt(url, "limit", 500, 1, 1000);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie, profile } = await currentIdentity(env, request);
  const data = await getPlaylistTracks(id, { offset, limit }, { cookie });
  const playlist = normalizePlaylist(data.playlist);
  const isMine = profile?.userId
    ? String(profile.userId) === String(playlist.userId)
    : false;
  return json({
    ok: true,
    playlist: {
      ...playlist,
      trackIds: data.trackIds,
      isMine,
      canEdit: isMine && playlist.specialType !== 5
    },
    songs: data.songs,
    total: data.total,
    trackCount: Number(data.playlist.trackCount || data.total),
    offset,
    limit,
    hasMore: data.hasMore,
    nextOffset: Number(data.nextOffset ?? offset + data.songs.length)
  });
}

async function handlePlaylistCreate(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const name = String(body.name || "").trim();
  if (!name) throw new HttpError("请输入歌单名称", 400, "BAD_NAME");
  const privacy = Number(body.privacy ?? (body.private ? 10 : 0)) === 10 ? 10 : 0;
  const data = await ncmRequest(
    "/api/playlist/create",
    { name, privacy, type: String(body.type || "NORMAL") },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "创建歌单失败", 502, "CREATE_FAILED");
  }
  return json({
    ok: true,
    playlist: normalizePlaylist(data?.playlist || { id: data?.id, name, privacy })
  });
}

async function handlePlaylistUpdate(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "歌单 ID");
  const tasks = [];
  if (body.name !== undefined) {
    const name = String(body.name || "").trim();
    if (!name) throw new HttpError("歌单名称不能为空", 400, "BAD_NAME");
    tasks.push(ncmRequest("/api/playlist/update/name", { id, name }, { cookie }));
  }
  if (body.desc !== undefined) {
    tasks.push(
      ncmRequest("/api/playlist/desc/update", { id, desc: String(body.desc || "") }, { cookie })
    );
  }
  if (body.tags !== undefined) {
    const tags = Array.isArray(body.tags) ? body.tags.join(",") : String(body.tags || "");
    tasks.push(ncmRequest("/api/playlist/tags/update", { id, tags }, { cookie }));
  }
  if (body.privacy !== undefined) {
    tasks.push(
      ncmRequest(
        "/api/playlist/update/privacy",
        { id, privacy: Number(body.privacy) === 10 ? 10 : 0 },
        { cookie }
      )
    );
  }
  if (!tasks.length) throw new HttpError("没有需要更新的字段", 400, "NO_CHANGES");
  const results = await Promise.all(tasks);
  const failed = results.find((item) => Number(item?.code || 200) !== 200);
  if (failed) {
    throw new HttpError(failed.message || failed.msg || "更新歌单失败", 502, "UPDATE_FAILED");
  }
  return json({ ok: true, id });
}

async function handlePlaylistDelete(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "歌单 ID");
  const data = await ncmRequest("/api/playlist/remove", { ids: `[${id}]` }, { cookie });
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "删除歌单失败", 502, "DELETE_FAILED");
  }
  return json({ ok: true, id });
}

async function manipulateTracks(env, cookie, pid, op, ids) {
  const payload = {
    op,
    pid,
    trackIds: JSON.stringify(ids),
    imme: "true"
  };
  let data = await ncmRequest("/api/playlist/manipulate/tracks", payload, { cookie });
  if (Number(data?.code) === 512 && op === "add") {
    data = await ncmRequest(
      "/api/playlist/manipulate/tracks",
      { ...payload, trackIds: JSON.stringify([...ids, ...ids]) },
      { cookie }
    );
  }
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(
      data?.message || data?.msg || "歌单歌曲操作失败",
      502,
      "TRACK_OP_FAILED"
    );
  }
  return data;
}

async function handlePlaylistTracks(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const pid = validateId(body.pid || body.id, "歌单 ID");
  const op = body.op === "del" ? "del" : "add";
  const ids = (Array.isArray(body.ids) ? body.ids : [body.id])
    .map((id) => String(id || "").trim())
    .filter((id) => /^\d{1,20}$/.test(id));
  if (!ids.length) throw new HttpError("缺少歌曲 ID", 400, "BAD_IDS");
  const data = await manipulateTracks(env, cookie, pid, op, ids);
  return json({ ok: true, count: Number(data?.count || ids.length), op, ids });
}

async function handlePlaylistSubscribe(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "歌单 ID");
  const like = Boolean(body.like);
  const data = await ncmRequest(
    like ? "/api/playlist/subscribe" : "/api/playlist/unsubscribe",
    { id },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "收藏歌单失败", 502, "SUBSCRIBE_FAILED");
  }
  return json({ ok: true, liked: like, id });
}

async function handlePlaylistOrder(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const ids = (body.ids || []).map(String).filter((id) => /^\d{1,20}$/.test(id));
  if (!ids.length) throw new HttpError("缺少歌曲顺序", 400, "BAD_IDS");
  const data = await ncmRequest(
    "/api/playlist/order/update",
    { ids: JSON.stringify(ids) },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "排序失败", 502, "ORDER_FAILED");
  }
  return json({ ok: true });
}

async function uploadImageToNos(env, cookie, file, { bucket = "yyimgs" } = {}) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = String(file.name || "image.jpg");
  const ext = (name.split(".").pop() || "jpg").toLowerCase();
  const filename = name.replace(/\.[^.]+$/, "").replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 60) || "image";
  const tokenData = await ncmRequest(
    "/api/nos/token/alloc",
    {
      bucket,
      ext,
      filename,
      local: false,
      nos_product: 0,
      return_body: `{"code":200,"size":"$(ObjectSize)"}`,
      type: "other"
    },
    { cookie }
  );
  const result = tokenData?.result || {};
  if (!result.objectKey || !result.token) {
    throw new HttpError(tokenData?.message || "图片上传凭证获取失败", 502, "IMG_TOKEN");
  }
  const objectKey = String(result.objectKey).replace("/", "%2F");
  const response = await fetch(
    `https://nosup-hz1.127.net/${bucket}/${objectKey}?offset=0&complete=true&version=1.0`,
    {
      method: "POST",
      headers: {
        "x-nos-token": String(result.token),
        "Content-Type": file.type || "image/jpeg"
      },
      body: bytes
    }
  );
  if (!response.ok) {
    throw new HttpError(`图片上传失败（HTTP ${response.status}）`, 502, "IMG_UPLOAD");
  }
  return {
    imgId: String(result.docId || ""),
    objectKey: String(result.objectKey || ""),
    url: `https://p1.music.126.net/${result.objectKey}`
  };
}

async function handlePlaylistCover(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError("上传表单无效", 400, "BAD_FORM");
  }
  const file = form.get("imgFile") || form.get("file");
  const id = validateId(form.get("id"), "歌单 ID");
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new HttpError("请选择图片文件", 400, "NO_FILE");
  }
  const image = await uploadImageToNos(env, cookie, file, { bucket: "yyimgs" });
  const data = await ncmRequest(
    "/api/playlist/cover/update",
    { id, coverImgId: image.imgId },
    { cookie }
  );
  if (Number(data?.code || 200) !== 200) {
    throw new HttpError(data?.message || data?.msg || "封面更新失败", 502, "COVER_FAILED");
  }
  return json({ ok: true, cover: image.url, imgId: image.imgId });
}

async function handlePlaylistSubscribers(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌单 ID");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    "/api/playlist/subscribers",
    { id, limit, offset },
    { cookie }
  );
  return json({
    ok: true,
    total: Number(data?.total || 0),
    users: (data?.subscribers || []).map((user) => ({
      id: String(user.userId || ""),
      nickname: String(user.nickname || ""),
      avatarUrl: httpsUrl(user.avatarUrl || ""),
      signature: String(user.signature || "")
    })),
    hasMore: Boolean(data?.more)
  });
}

async function handlePlaylistCategories(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const data = ncmRequest("/api/playlist/catalogue", {}, { cookie });
  const result = await data;
  return json({
    ok: true,
    all: result?.all || null,
    categories: (result?.sub || []).map((item) => ({
      name: String(item.name || ""),
      count: Number(item.resourceCount || 0),
      hot: Boolean(item.hot),
      category: Number(item.category || 0)
    }))
  });
}

async function handlePlaylistTop(env, request, url) {
  ensureMethod(request, "GET");
  const cat = String(url.searchParams.get("cat") || "全部");
  const order = String(url.searchParams.get("order") || "hot");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    "/api/playlist/list",
    { cat, order, limit, offset, total: "true" },
    { cookie }
  );
  const items = (data?.playlists || []).map(normalizePlaylist).filter((item) => item.id);
  return json({
    ok: true,
    items,
    total: Number(data?.total || items.length),
    hasMore: Boolean(data?.more),
    cat,
    order
  });
}

/* ------------------------------------------------------------------ */
/* artist / album / mv                                                 */
/* ------------------------------------------------------------------ */

async function handleArtist(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌手 ID");
  const { cookie } = resolveCookie(request, env);
  const [detail, songs, albums, mvs, desc] = await Promise.allSettled([
    ncmRequest(`/api/v1/artist/${id}`, {}, { cookie }),
    ncmRequest("/api/v1/artist/songs", { id, limit: 50, offset: 0, order: "hot" }, { cookie }),
    ncmRequest(`/api/artist/albums/${id}`, { limit: 12, offset: 0 }, { cookie }),
    ncmRequest("/api/artist/mvs", { artistId: id, limit: 8, offset: 0 }, { cookie }),
    ncmRequest("/api/artist/introduction", { id }, { cookie })
  ]);
  const pick = (result, fallback) =>
    result.status === "fulfilled" ? result.value : fallback;
  const detailData = pick(detail, {});
  return json({
    ok: true,
    artist: normalizeArtist(detailData?.artist || detailData),
    songs: (pick(songs, {})?.songs || []).map((song) => normalizeSong(song)),
    albums: (pick(albums, {})?.hotAlbums || []).map(normalizeAlbum),
    mvs: (pick(mvs, {})?.mvs || []).map(normalizeMv),
    desc: pick(desc, {})?.introduction || []
  });
}

async function handleArtistSongs(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌手 ID");
  const limit = queryInt(url, "limit", 50, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const order = String(url.searchParams.get("order") || "hot");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    "/api/v1/artist/songs",
    { id, limit, offset, order },
    { cookie }
  );
  const songs = (data?.songs || []).map((song) => normalizeSong(song));
  return json({
    ok: true,
    songs,
    total: Number(data?.total || songs.length),
    hasMore: Boolean(data?.more),
    offset,
    limit
  });
}

async function handleArtistAlbums(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌手 ID");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    `/api/artist/albums/${id}`,
    { limit, offset },
    { cookie }
  );
  return json({
    ok: true,
    albums: (data?.hotAlbums || []).map(normalizeAlbum),
    hasMore: Boolean(data?.more),
    offset,
    limit
  });
}

async function handleArtistMvs(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌手 ID");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    "/api/artist/mvs",
    { artistId: id, limit, offset },
    { cookie }
  );
  return json({
    ok: true,
    mvs: (data?.mvs || []).map(normalizeMv),
    hasMore: Boolean(data?.hasMore),
    offset,
    limit
  });
}

async function handleArtistSimi(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌手 ID");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/discovery/simiArtist", { artistid: id }, { cookie });
  return json({ ok: true, artists: (data?.artists || []).map(normalizeArtist) });
}

async function handleArtistSubscribe(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "歌手 ID");
  const like = Boolean(body.like);
  const data = await ncmRequest(
    `/api/artist/${like ? "sub" : "unsub"}`,
    { id },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "关注歌手失败", 502, "SUBSCRIBE_FAILED");
  }
  return json({ ok: true, liked: like, id });
}

async function handleArtistSublist(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const data = await ncmRequest("/api/artist/sublist", { limit: 200 }, { cookie });
  return json({ ok: true, items: (data?.data || []).map(normalizeArtist) });
}

async function handleAlbum(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "专辑 ID");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(`/api/v1/album/${id}`, {}, { cookie });
  if (!data?.album) throw new HttpError("没有找到这个专辑", 404, "ALBUM_NOT_FOUND");
  return json({
    ok: true,
    album: normalizeAlbum(data.album),
    songs: (data.songs || []).map((song) => normalizeSong(song))
  });
}

async function handleAlbumSubscribe(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "专辑 ID");
  const like = Boolean(body.like);
  const data = await ncmRequest(
    `/api/album/${like ? "sub" : "unsub"}`,
    { id },
    { cookie }
  );
  return json({ ok: true, liked: like, code: Number(data?.code || 0) });
}

async function handleAlbumSublist(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const data = await ncmRequest("/api/album/sublist", { limit, offset }, { cookie });
  return json({
    ok: true,
    albums: (data?.data || []).map(normalizeAlbum),
    hasMore: Boolean(data?.hasMore),
    count: Number(data?.count || 0)
  });
}

async function handleAlbumNew(env, request, url) {
  ensureMethod(request, "GET");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const area = String(url.searchParams.get("area") || "ALL");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/album/new", { limit, offset, area }, { cookie });
  return json({
    ok: true,
    albums: (data?.albums || []).map(normalizeAlbum),
    total: Number(data?.total || 0),
    hasMore: Boolean(data?.more)
  });
}

async function handleMv(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "MV ID");
  const r = Number(url.searchParams.get("r") || 1080);
  const { cookie } = resolveCookie(request, env);
  const [detail, source] = await Promise.allSettled([
    ncmRequest("/api/v1/mv/detail", { id }, { cookie }),
    ncmRequest("/api/song/enhance/play/mv/url", { id, r }, { cookie })
  ]);
  const detailData = detail.status === "fulfilled" ? detail.value?.data || {} : {};
  const urlData = source.status === "fulfilled" ? source.value?.data || {} : {};
  return json({
    ok: true,
    mv: normalizeMv({ ...detailData, id }),
    url: httpsUrl(urlData.url || ""),
    brs: detailData.brs || {}
  });
}

async function handleMvUrl(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "MV ID");
  const r = Number(url.searchParams.get("r") || 1080);
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest(
    "/api/song/enhance/play/mv/url",
    { id, r },
    { cookie }
  );
  return json({ ok: true, url: httpsUrl(data?.data?.url || ""), data: data?.data || null });
}

async function handleMvAll(env, request, url) {
  ensureMethod(request, "GET");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/mv/all", { limit, offset }, { cookie });
  return json({
    ok: true,
    mvs: (data?.data || []).map(normalizeMv),
    total: Number(data?.count || 0),
    hasMore: Boolean(data?.hasMore)
  });
}

async function handleMvSubscribe(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "MV ID");
  const like = Boolean(body.like);
  const data = await ncmRequest(`/api/mv/${like ? "sub" : "unsub"}`, { id }, { cookie });
  return json({ ok: true, liked: like, code: Number(data?.code || 0) });
}

async function handleMvSublist(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const data = await ncmRequest("/api/cloudvideo/allvideo/sublist", {}, { cookie });
  return json({ ok: true, mvs: (data?.data || []).map(normalizeMv) });
}

/* ------------------------------------------------------------------ */
/* user / liked / comments                                             */
/* ------------------------------------------------------------------ */

async function handleUser(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await currentIdentity(env, request);
  const uid = validateId(
    url.searchParams.get("id") || url.searchParams.get("uid") || profile?.userId,
    "用户 ID"
  );
  const isSelf = String(uid) === String(profile?.userId || "");
  const [detail, subcount, level, playlists] = await Promise.allSettled([
    ncmRequest(`/api/v1/user/detail/${uid}`, {}, { cookie }),
    isSelf
      ? ncmRequest("/api/subcount", {}, { cookie })
      : Promise.resolve({}),
    isSelf
      ? ncmRequest("/api/user/level", {}, { cookie })
      : Promise.resolve({ data: { level: 0 } }),
    ncmRequest("/api/user/playlist", { uid, limit: 1000, offset: 0 }, { cookie })
  ]);
  const detailData = detail.status === "fulfilled" ? detail.value : {};
  const levelData =
    level.status === "fulfilled" ? level.value?.data || null : null;
  return json({
    ok: true,
    profile: normalizeProfile(detailData?.profile || {}),
    detail: {
      level: Number(detailData?.level || levelData?.level || 0),
      listenSongs: Number(detailData?.listenSongs || 0),
      createTime: Number(detailData?.createTime || 0),
      createDays: Number(detailData?.createDays || 0),
      mobileSign: Boolean(detailData?.mobileSign),
      pcSign: Boolean(detailData?.pcSign),
      peopleCanSeeMyPlayRecord: Boolean(detailData?.peopleCanSeeMyPlayRecord)
    },
    subcount: subcount.status === "fulfilled" ? subcount.value : {},
    level: levelData,
    playlists: (playlists.status === "fulfilled" ? playlists.value?.playlist || [] : [])
      .map(normalizePlaylist)
      .filter((item) => item.id)
  });
}

async function handleUserPlaylists(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await requireAuth(env, request);
  const uid = validateId(url.searchParams.get("uid") || profile.userId, "用户 ID");
  const data = await ncmRequest(
    "/api/user/playlist",
    { uid, limit: 1000, offset: 0 },
    { cookie }
  );
  return json({
    ok: true,
    items: (data?.playlist || []).map(normalizePlaylist).filter((item) => item.id)
  });
}

async function handleUserFollows(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await currentIdentity(env, request);
  const uid = validateId(url.searchParams.get("uid") || profile?.userId, "用户 ID");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const data = await ncmRequest(
    `/api/user/getfollows/${uid}`,
    { limit, offset, order: "true" },
    { cookie }
  );
  const users = (data?.follow || []).map((user) => ({
    id: String(user.userId || user.id || ""),
    nickname: String(user.nickname || ""),
    avatarUrl: httpsUrl(user.avatarUrl || ""),
    signature: String(user.signature || ""),
    follows: Number(user.follows || 0),
    followeds: Number(user.followeds || 0)
  }));
  return json({ ok: true, users, hasMore: Boolean(data?.more), total: Number(data?.size || 0) });
}

async function handleUserFolloweds(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await currentIdentity(env, request);
  const uid = validateId(url.searchParams.get("uid") || profile?.userId, "用户 ID");
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const data = await ncmRequest(
    `/api/user/getfolloweds/${uid}`,
    { limit, offset },
    { cookie }
  );
  const users = (data?.followeds || []).map((user) => ({
    id: String(user.userId || user.id || ""),
    nickname: String(user.nickname || ""),
    avatarUrl: httpsUrl(user.avatarUrl || ""),
    signature: String(user.signature || "")
  }));
  return json({ ok: true, users, hasMore: Boolean(data?.more), total: Number(data?.size || 0) });
}

async function handleUserLevel(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const data = await ncmRequest("/api/user/level", {}, { cookie });
  return json({ ok: true, data: data?.data || null, full: Boolean(data?.full) });
}

async function handleUserRecord(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await requireAuth(env, request);
  const uid = validateId(url.searchParams.get("uid") || profile.userId, "用户 ID");
  const type = String(url.searchParams.get("type") || "1");
  const data = await ncmRequest(
    "/api/v1/play/record",
    { uid, type: Number(type) },
    { cookie }
  );
  const songs = (data?.allData || data?.weekData || [])
    .map((item) => ({
      ...normalizeSong(item.song || item),
      playCount: Number(item.playCount || 0),
      score: Number(item.score || 0)
    }))
    .filter((item) => item.id);
  return json({ ok: true, songs });
}

async function handleUserUpdate(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const payload = {};
  for (const key of ["nickname", "signature", "gender", "birthday", "province", "city"]) {
    if (body[key] !== undefined) payload[key] = body[key];
  }
  if (!Object.keys(payload).length) throw new HttpError("没有需要更新的字段", 400, "NO_CHANGES");
  if (payload.nickname !== undefined && !String(payload.nickname).trim()) {
    throw new HttpError("昵称不能为空", 400, "BAD_NICKNAME");
  }
  const data = await ncmRequest("/api/user/profile/update", payload, { cookie });
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "资料更新失败", 502, "UPDATE_FAILED");
  }
  return json({ ok: true, code: 200 });
}

async function handleUserAvatar(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError("上传表单无效", 400, "BAD_FORM");
  }
  const file = form.get("imgFile") || form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new HttpError("请选择头像图片", 400, "NO_FILE");
  }
  const image = await uploadImageToNos(env, cookie, file, { bucket: "yyimgs" });
  const data = await ncmRequest(
    "/api/user/avatar/upload/v1",
    { imgid: image.imgId },
    { cookie }
  );
  if (Number(data?.code || 200) !== 200) {
    throw new HttpError(data?.message || data?.msg || "头像更新失败", 502, "AVATAR_FAILED");
  }
  return json({ ok: true, avatarUrl: image.url, imgId: image.imgId });
}

async function handleUserFollow(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "用户 ID");
  const follow = Boolean(body.follow);
  const data = await ncmRequest(
    `/api/user/${follow ? "follow" : "delfollow"}/${id}`,
    {},
    { cookie }
  );
  return json({ ok: true, follow, code: Number(data?.code || 0) });
}

async function likedPlaylistId(env, cookie, uid) {
  const data = await ncmRequest(
    "/api/user/playlist",
    { uid, limit: 1000, offset: 0 },
    { cookie }
  );
  const playlists = (data?.playlist || []).map(normalizePlaylist);
  const liked =
    playlists.find(
      (item) =>
        item.specialType === 5 ||
        item.name.includes("喜欢的音乐") ||
        item.name.toLowerCase().includes("liked")
    ) || null;
  return liked;
}

async function handleLiked(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await requireAuth(env, request);
  const liked = await likedPlaylistId(env, cookie, profile.userId);
  if (!liked) return json({ ok: true, playlist: null, songs: [], total: 0, hasMore: false });
  const limit = queryInt(url, "limit", 500, 1, 1000);
  const offset = queryInt(url, "offset", 0, 0);
  const data = await getPlaylistTracks(liked.id, { offset, limit }, { cookie });
  return json({
    ok: true,
    playlist: liked,
    songs: data.songs,
    total: data.total,
    offset,
    limit,
    hasMore: data.hasMore
  });
}

async function handleLikeList(env, request) {
  ensureMethod(request, "GET");
  const { cookie, profile } = await requireAuth(env, request);
  const data = await ncmRequest("/api/song/like/get", { uid: profile.userId }, { cookie });
  return json({ ok: true, ids: (data?.ids || []).map(String) });
}

async function handleLike(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "歌曲 ID");
  const like = Boolean(body.like);
  const data = await ncmRequest(
    "/api/radio/like",
    { alg: "itembased", trackId: id, like, time: "3" },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "操作失败", 502, "LIKE_FAILED");
  }
  return json({ ok: true, id, liked: like });
}

const COMMENT_THREADS = {
  music: (id) => `R_SO_4_${id}`,
  song: (id) => `R_SO_4_${id}`,
  playlist: (id) => `A_PL_0_${id}`,
  mv: (id) => `R_MV_5_${id}`,
  album: (id) => `R_AL_3_${id}`,
  dj: (id) => `A_DJ_1_${id}`,
  video: (id) => `R_VI_62_${id}`,
  event: (id) => `A_EV_2_${id}`
};

const COMMENT_TYPES = {
  music: 0,
  song: 0,
  mv: 1,
  playlist: 2,
  album: 3,
  dj: 4,
  video: 5,
  event: 6
};

const NUMERIC_COMMENT_TYPES = {
  0: "music",
  1: "mv",
  2: "playlist",
  3: "album",
  4: "dj",
  5: "video",
  6: "event"
};

async function handleComments(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "评论目标 ID");
  const type = COMMENT_THREADS[String(url.searchParams.get("type") || "music")]
    ? String(url.searchParams.get("type") || "music")
    : "music";
  const limit = queryInt(url, "limit", 30, 1, 100);
  const offset = queryInt(url, "offset", 0, 0);
  const { cookie } = resolveCookie(request, env);
  const threadId = COMMENT_THREADS[type](id);
  const data = await ncmRequest(
    `/api/v1/resource/comments/${threadId}`,
    { limit, offset, showInner: true },
    { cookie }
  );
  return json({
    ok: true,
    total: Number(data?.total || 0),
    hasMore: Boolean(data?.more),
    hot: (data?.hotComments || []).map(normalizeComment),
    items: (data?.comments || []).map(normalizeComment),
    threadId
  });
}

async function handleComment(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "评论目标 ID");
  const content = String(body.content || "").trim();
  const rawType = body.type ?? "music";
  const typeKey = COMMENT_THREADS[String(rawType)]
    ? String(rawType)
    : NUMERIC_COMMENT_TYPES[Number(rawType)] || "music";
  if (!content) throw new HttpError("评论内容不能为空", 400, "EMPTY_COMMENT");
  if (content.length > 500) throw new HttpError("评论不能超过 500 字", 400, "COMMENT_TOO_LONG");
  const data = await ncmRequest(
    "/api/resource/comments/add",
    {
      t: 1,
      type: COMMENT_TYPES[typeKey],
      id,
      content,
      version: 1
    },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "发表评论失败", 502, "COMMENT_FAILED");
  }
  return json({ ok: true, comment: data?.comment ? normalizeComment(data.comment) : null });
}

async function handleCommentLike(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const threadId = String(body.threadId || "").trim();
  const commentId = validateId(body.commentId, "评论 ID");
  const like = Boolean(body.like);
  if (!/^[A-Z0-9_]+$/.test(threadId)) {
    throw new HttpError("评论线程无效", 400, "BAD_THREAD");
  }
  const data = await ncmRequest(
    `/api/v1/comment/${like ? "like" : "unlike"}`,
    { threadId, commentId },
    { cookie }
  );
  return json({ ok: true, liked: like, code: Number(data?.code || 0) });
}

/* ------------------------------------------------------------------ */
/* cloud                                                               */
/* ------------------------------------------------------------------ */

function cloudDataItems(data) {
  const raw = data?.data;
  if (Array.isArray(raw)) return raw;
  return raw && typeof raw === "object" ? [raw] : [];
}

async function fetchCloudPage(env, cookie, offset, limit = 500) {
  const data = await ncmRequest(
    "/api/v1/cloud/get",
    { limit, offset },
    { cookie, timeout: 20000 }
  );
  const items = cloudDataItems(data).map(normalizeCloudSong).filter((item) => item.id);
  return {
    items,
    total: Number(data?.count || data?.size || 0),
    rawSize: Number(data?.size || 0),
    hasMore: Boolean(data?.hasMore ?? data?.more ?? items.length >= limit)
  };
}

async function handleCloudSongs(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const limit = queryInt(url, "limit", 500, 1, 1000);
  const offset = queryInt(url, "offset", 0, 0);
  const q = String(url.searchParams.get("q") || "").trim().toLowerCase();

  if (!q) {
    const page = await fetchCloudPage(env, cookie, offset, limit);
    return json({
      ok: true,
      count: page.items.length,
      total: page.total,
      rawSize: page.rawSize,
      items: page.items,
      offset,
      limit,
      hasMore: page.hasMore
    });
  }

  const cacheKey = `cloud-search:${cookieKey(cookie)}:${q}`;
  const items = await cached(cacheKey, 60 * 1000, async () => {
    const pages = await Promise.all(
      [0, 1, 2, 3, 4, 5].map((page) =>
        fetchCloudPage(env, cookie, page * 500, 500).catch(() => ({
          items: [],
          total: 0,
          hasMore: false
        }))
      )
    );
    const seen = new Set();
    const all = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        all.push(item);
      }
    }
    return all.filter((item) =>
      [item.name, item.artistText, item.album, item.fileName]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  });
  return json({
    ok: true,
    count: items.length,
    total: items.length,
    items: items.slice(offset, offset + limit),
    offset,
    limit,
    hasMore: offset + limit < items.length,
    query: q
  });
}

async function handleCloudDetail(env, request, url) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const ids = String(url.searchParams.get("ids") || url.searchParams.get("id") || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^\d{1,20}$/.test(id));
  if (!ids.length) throw new HttpError("缺少云盘歌曲 ID", 400, "BAD_IDS");
  const items = [];
  for (const id of ids) {
    const data = await ncmRequest(
      "/api/v1/cloud/get/byids",
      { songIds: [id] },
      { cookie }
    );
    items.push(...cloudDataItems(data));
  }
  return json({
    ok: true,
    items: items.map(normalizeCloudSong).filter((item) => item.id)
  });
}

function md5Base64(hex) {
  const bytes = Uint8Array.from(String(hex).match(/.{2}/g) || [], (part) =>
    parseInt(part, 16)
  );
  return btoa(String.fromCharCode(...bytes));
}

async function uploadCloudAudio(env, cookie, { bytes, filename, mime, title, artist, album }) {
  if (!bytes?.length) throw new HttpError("音频文件为空", 400, "EMPTY_AUDIO");
  if (bytes.length > 85 * 1024 * 1024) {
    throw new HttpError(
      "文件超过 85MB，Cloudflare Worker 无法一次转发。请压缩后重试。",
      413,
      "FILE_TOO_LARGE"
    );
  }
  const safeName = sanitizeFilename(filename || `${title || "audio"}.mp3`);
  const ext = (safeName.split(".").pop() || "mp3").toLowerCase();
  const baseName = safeName.replace(/\.[^.]+$/, "").replace(/[^\w\u4e00-\u9fa5-]/g, "_") || "audio";
  const md5 = md5Hex(bytes);
  const bitrate = "999000";

  const check = await ncmRequest(
    "/api/cloud/upload/check",
    {
      bitrate,
      ext,
      length: bytes.length,
      md5,
      songId: "0",
      version: 1
    },
    { cookie, timeout: 30000 }
  );
  if (Number(check?.code || 0) !== 200) {
    throw new HttpError(check?.message || check?.msg || "云盘上传检查失败", 502, "CLOUD_CHECK");
  }
  const songId = check.songId;

  const tokenData = await ncmRequest(
    "/api/nos/token/alloc",
    {
      bucket: "jd-musicrep-privatecloud-audio-public",
      ext,
      filename: baseName,
      local: false,
      nos_product: 3,
      type: "audio",
      md5
    },
    { cookie, timeout: 30000 }
  );
  const tokenResult = tokenData?.result || {};
  if (!tokenResult.objectKey || !tokenResult.token) {
    throw new HttpError(tokenData?.message || "云盘上传凭证获取失败", 502, "CLOUD_TOKEN");
  }

  const needUpload = check.needUpload !== false && check.needUpload !== "false";
  if (needUpload) {
    const lbsResponse = await fetch(
      "https://wanproxy.127.net/lbs?version=1.0&bucketname=jd-musicrep-privatecloud-audio-public",
      { headers: { "User-Agent": USER_AGENT } }
    );
    const lbs = await lbsResponse.json();
    const host = String(lbs?.upload?.[0] || lbs?.nos_upload?.[0] || "").replace(/\/$/, "");
    if (!host) throw new HttpError("云盘上传节点获取失败", 502, "CLOUD_LBS");
    const objectKey = encodeURIComponent(String(tokenResult.objectKey));
    const uploadResponse = await fetch(
      `${host}/jd-musicrep-privatecloud-audio-public/${objectKey}?offset=0&complete=true&version=1.0`,
      {
        method: "POST",
        headers: {
          "x-nos-token": String(tokenResult.token),
          "Content-MD5": md5Base64(md5),
          "Content-Type": mime || "audio/mpeg"
        },
        body: bytes
      }
    );
    if (!uploadResponse.ok) {
      throw new HttpError(
        `音频上传失败（HTTP ${uploadResponse.status}）`,
        502,
        "CLOUD_UPLOAD"
      );
    }
  }

  const info = await ncmRequest(
    "/api/upload/cloud/info/v2",
    {
      md5,
      songid: songId,
      filename: safeName,
      song: title || baseName,
      album: album || "未知专辑",
      artist: artist || "未知歌手",
      bitrate,
      resourceId: tokenResult.resourceId
    },
    { cookie, timeout: 30000 }
  );
  if (Number(info?.code || 0) !== 200) {
    throw new HttpError(info?.message || info?.msg || "云盘歌曲信息写入失败", 502, "CLOUD_INFO");
  }
  const publish = await ncmRequest(
    "/api/cloud/pub/v2",
    { songid: info.songId || songId },
    { cookie, timeout: 30000 }
  );
  if (Number(publish?.code || 200) !== 200) {
    throw new HttpError(publish?.message || publish?.msg || "云盘歌曲发布失败", 502, "CLOUD_PUBLISH");
  }
  return {
    ok: true,
    songId: String(info.songId || songId || ""),
    md5,
    fileName: safeName,
    uploaded: check.needUpload !== false,
    message: publish?.message || publish?.msg || "上传成功"
  };
}

async function handleCloudUpload(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError("上传表单无效", 400, "BAD_FORM");
  }
  const file = form.get("songFile") || form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new HttpError("请选择音频文件", 400, "NO_FILE");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const tags = readAudioTags(bytes, file.name || "");
  const result = await uploadCloudAudio(env, cookie, {
    bytes,
    filename: file.name || `${tags.title}.mp3`,
    mime: file.type || "audio/mpeg",
    title: String(form.get("title") || tags.title),
    artist: String(form.get("artist") || tags.artist),
    album: String(form.get("album") || tags.album)
  });
  return json({ ok: true, result });
}

async function handleCloudImport(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const id = validateId(body.id, "歌曲 ID");
  const level = normalizeLevel(String(body.level || "exhigh"));
  const [detail, audioResult] = await Promise.all([
    getSongDetail(id, { cookie }),
    getSongUrl(id, level, { cookie })
  ]);
  const audio = audioResult.audio;
  if (!audio?.url) {
    throw new HttpError(audioResult.audioError || "没有可用音频", 502, "NO_AUDIO");
  }
  if (audio.trialSeconds) {
    throw new HttpError("当前账号只能获取试听片段，无法转存完整歌曲", 403, "TRIAL_AUDIO");
  }
  const audioResponse = await fetch(audio.url, {
    headers: {
      "User-Agent": USER_AGENT,
      Referer: "https://music.163.com/"
    }
  });
  if (!audioResponse.ok) {
    throw new HttpError(
      `音频下载失败（HTTP ${audioResponse.status}）`,
      502,
      "AUDIO_FETCH_FAILED"
    );
  }
  const bytes = new Uint8Array(await audioResponse.arrayBuffer());
  const ext = String(audio.type || "mp3")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "") || "mp3";
  const md5 = md5Hex(bytes);
  const filename = `${detail.song.name} - ${detail.song.artistText}.${ext}`;

  // 网易云已有同源文件时，/cloud/import 可免上传直接入库。
  try {
    const imported = await ncmRequest(
      "/api/cloud/import",
      {
        song: String(id),
        fileType: ext,
        fileSize: String(bytes.length),
        bitrate: String(audio.br || 999000),
        md5
      },
      { cookie, timeout: 60000 }
    );
    if (Number(imported?.code || 0) === 200) {
      return json({
        ok: true,
        result: {
          songId: String(imported.songId || imported.songid || ""),
          method: "import",
          level: audio.actualLevel,
          size: bytes.length,
          md5
        }
      });
    }
  } catch {
    // 文件不在网易云音源库时继续走上传。
  }

  const result = await uploadCloudAudio(env, cookie, {
    bytes,
    filename,
    mime: ext === "mp3" ? "audio/mpeg" : `audio/${ext}`,
    title: detail.song.name,
    artist: detail.song.artistText,
    album: detail.song.album
  });
  return json({
    ok: true,
    result: {
      ...result,
      method: "upload",
      originalId: id,
      level: audio.actualLevel,
      size: bytes.length
    }
  });
}

async function handleCloudMatch(env, request) {
  ensureMethod(request, "POST");
  const { cookie, profile } = await requireAuth(env, request);
  const body = await readBody(request);
  const uid = validateId(body.uid || profile.userId, "用户 ID");
  const sid = validateId(body.sid || body.songId, "云盘歌曲 ID");
  const asid = validateId(body.asid || body.adjustSongId, "目标歌曲 ID");
  const data = await ncmRequest(
    "/api/cloud/user/song/match",
    { userId: uid, songId: sid, adjustSongId: asid },
    { cookie }
  );
  if (Number(data?.code || 0) !== 200) {
    throw new HttpError(data?.message || data?.msg || "云盘歌曲纠正失败", 502, "MATCH_FAILED");
  }
  return json({ ok: true, result: data });
}

async function handleCloudDelete(env, request) {
  ensureMethod(request, "POST");
  const { cookie, profile } = await requireAuth(env, request);
  const body = await readBody(request);
  const ids = (Array.isArray(body.ids) ? body.ids : [body.id])
    .map(String)
    .filter((id) => /^\d{1,20}$/.test(id));
  if (!ids.length) throw new HttpError("云盘歌曲 ID 无效", 400, "BAD_ID");

  for (const id of ids) {
    let deleteId = id;
    try {
      const detail = await ncmRequest(
        "/api/v1/cloud/get/byids",
        { songIds: [id] },
        { cookie }
      );
      const item = cloudDataItems(detail)[0];
      const original = String(item?.privateCloud?.originalAudioSongId || "");
      if (original && original !== id) {
        // 已匹配的云盘歌曲需要先取消匹配，再按原始云盘歌曲 ID 删除。
        await ncmRequest(
          "/api/cloud/user/song/match",
          { userId: profile.userId, songId: id, adjustSongId: 0 },
          { cookie }
        ).catch(() => {});
        deleteId = original;
      }
    } catch {
      /* 按原 ID 删除 */
    }
    const data = await ncmRequest("/api/cloud/del", { songIds: [deleteId] }, { cookie });
    if (Number(data?.code || 0) !== 200) {
      throw new HttpError(
        data?.message || data?.msg || "云盘歌曲删除失败",
        502,
        "DELETE_FAILED"
      );
    }
  }
  return json({ ok: true, ids });
}

async function resolveCloudAudio(env, request, id) {
  const { cookie } = await requireAuth(env, request);
  let name = "cloud-audio";
  let audioUrl = "";
  try {
    const data = await ncmRequest("/api/v1/cloud/get/byids", { songIds: [id] }, { cookie });
    const item = cloudDataItems(data)[0];
    if (item) {
      const song = normalizeCloudSong(item);
      name = `${song.name} - ${song.artistText}`;
      const songId = String(item.simpleSong?.id || item.songId || id);
      const resolved = await getSongUrl(songId, "exhigh", { cookie });
      audioUrl = resolved.audio?.url || "";
    }
  } catch {
    /* fall through */
  }
  if (!audioUrl) {
    const resolved = await getSongUrl(id, "exhigh", { cookie });
    audioUrl = resolved.audio?.url || "";
  }
  if (!audioUrl) throw new HttpError("云盘歌曲暂时没有可用音频", 502, "NO_AUDIO");
  return { url: audioUrl, name };
}

async function handleCloudUrl(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "云盘歌曲 ID");
  const result = await resolveCloudAudio(env, request, id);
  return json({ ok: true, url: result.url });
}

async function handleCloudDownload(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "云盘歌曲 ID");
  const result = await resolveCloudAudio(env, request, id);
  return redirectToAudio(result.url);
}

/* ------------------------------------------------------------------ */
/* parse                                                               */
/* ------------------------------------------------------------------ */

async function handleParseSong(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌曲 ID");
  const { cookie } = resolveCookie(request, env);
  const result = await parseSongQuality(id, { cookie });
  return json({ ok: true, ...result });
}

async function handleParsePlaylist(env, request, url) {
  ensureMethod(request, "GET");
  const id = validateId(url.searchParams.get("id"), "歌单 ID");
  const limit = queryInt(url, "limit", 100, 1, 300);
  const offset = queryInt(url, "offset", 0, 0);
  const levelKey = String(url.searchParams.get("level") || "").trim();
  const shouldParse = Boolean(levelKey) && levelKey !== "none";
  const level = PARSE_LEVELS.find((item) => item.key === levelKey);
  const { cookie } = resolveCookie(request, env);
  const data = await getPlaylistTracks(id, { offset, limit }, { cookie });

  let parsed = [];
  if (shouldParse && level) {
    parsed = await mapLimit(data.songs, 3, async (song) => {
      const quality = await scanQuality(song.id, level, { cookie });
      return { id: song.id, quality };
    });
  }
  const qualityMap = new Map(parsed.map((item) => [item.id, item.quality]));
  const songs = data.songs.map((song) => ({
    ...song,
    parsedQuality: qualityMap.get(song.id) || null
  }));

  return json({
    ok: true,
    playlist: normalizePlaylist(data.playlist),
    songs,
    total: data.total,
    trackCount: Number(data.playlist.trackCount || data.total),
    offset,
    limit,
    hasMore: data.hasMore,
    nextOffset: Number(data.nextOffset ?? offset + songs.length),
    level: level?.key || "",
    partial: data.songs.length < data.total
  });
}

async function handleParseBatch(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = resolveCookie(request, env);
  const body = await readBody(request);
  const batchUrl = new URL(request.url);
  const queryIds = (batchUrl.searchParams.get("ids") || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const ids = (Array.isArray(body.ids) && body.ids.length ? body.ids : queryIds)
    .map(String)
    .filter((id) => /^\d{1,20}$/.test(id))
    .slice(0, 30);
  const levelKey = body.level || batchUrl.searchParams.get("level") || "exhigh";
  const level = PARSE_LEVELS.find((item) => item.key === levelKey) || PARSE_LEVELS[5];
  if (!ids.length) throw new HttpError("缺少歌曲 ID", 400, "BAD_IDS");
  const items = await mapLimit(ids, 3, async (id) => {
    const quality = await scanQuality(id, level, { cookie });
    return { id, ...quality };
  });
  return json({ ok: true, level: level.key, items });
}

/* ------------------------------------------------------------------ */
/* generic API console                                                 */
/* ------------------------------------------------------------------ */

const CONSOLE_BLOCK = [
  "register",
  "captcha",
  "sms",
  "token/alloc",
  "login",
  "logout"
];

async function handleNcmConsole(env, request) {
  ensureMethod(request, "POST");
  const { cookie } = await requireAuth(env, request);
  const body = await readBody(request);
  const path = String(body.path || "").trim();
  if (!path.startsWith("/api/")) {
    throw new HttpError("只允许调用 /api/ 开头的网易云接口", 400, "BAD_PATH");
  }
  if (CONSOLE_BLOCK.some((part) => path.includes(part))) {
    throw new HttpError("该接口涉及登录凭据，已从调试台屏蔽", 403, "BLOCKED");
  }
  const params =
    body.params && typeof body.params === "object" ? body.params : {};
  const started = Date.now();
  const data = await ncmRequest(path, params, { cookie, timeout: 20000 });
  return json({
    ok: true,
    path,
    params,
    took: Date.now() - started,
    data
  });
}

async function handleRecommendResource(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = await requireAuth(env, request);
  const data = await ncmRequest("/api/v1/discovery/recommend/resource", {}, { cookie });
  return json({
    ok: true,
    items: (data?.recommend || []).map(normalizePlaylist).filter((item) => item.id)
  });
}

async function handleBanner(env, request) {
  ensureMethod(request, "GET");
  const { cookie } = resolveCookie(request, env);
  const data = await ncmRequest("/api/v2/banner/get", { clientType: "pc" }, { cookie });
  return json({
    ok: true,
    banners: (data?.banners || []).map((item) => ({
      id: String(item.bannerId || item.id || ""),
      image: httpsUrl(item.pic || item.imageUrl || item.picUrl || ""),
      url: String(item.url || ""),
      title: String(item.title || item.typeTitle || ""),
      typeTitle: String(item.typeTitle || "")
    }))
  });
}

/* ------------------------------------------------------------------ */
/* router                                                              */
/* ------------------------------------------------------------------ */

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/api/health") {
    const source = readDataSource(request, env);
    return json({
      ok: true,
      service: APP_NAME,
      mode: source.mode,
      apiConfigured: true,
      hasDefaultCookie: hasMusicU(cleanNeteaseCookie(env?.NCM_COOKIE)),
      time: new Date().toISOString()
    });
  }

  if (path === "/api/home") return handleHome(env, request);
  if (path === "/api/discover") return handleDiscover(env, request);
  if (path === "/api/banner") return handleBanner(env, request);
  if (path === "/api/toplist") return handleToplist(env, request);
  if (path === "/api/toplist/detail") return handleToplistDetail(env, request, url);
  if (path === "/api/daily") return handleDaily(env, request);
  if (path === "/api/personal-fm") return handlePersonalFm(env, request, url);
  if (path === "/api/heart") return handleHeartMode(env, request, url);
  if (path === "/api/recommend/resource") return handleRecommendResource(env, request);

  if (path === "/api/search") return handleSearch(env, request, url);
  if (path === "/api/search/suggest") return handleSearchSuggest(env, request, url);
  if (path === "/api/search/hot") return handleSearchHot(env, request);
  if (path === "/api/search/default") return handleSearchDefault(env, request);

  if (path === "/api/song") return handleSong(env, request, url);
  if (path === "/api/songs") return handleSongs(env, request, url);
  if (path === "/api/song/url") return handleSongUrl(env, request, url);
  if (path === "/api/song/check") return handleSongCheck(env, request, url);
  if (path === "/api/lyric") return handleLyric(env, request, url);
  if (path === "/api/stream") return handleStream(env, request, url);
  if (path === "/api/download") return handleDownload(env, request, url);

  if (path === "/api/playlist") return handlePlaylist(env, request, url);
  if (path === "/api/playlist/create") return handlePlaylistCreate(env, request);
  if (path === "/api/playlist/update") return handlePlaylistUpdate(env, request);
  if (path === "/api/playlist/delete") return handlePlaylistDelete(env, request);
  if (path === "/api/playlist/tracks") return handlePlaylistTracks(env, request);
  if (path === "/api/playlist/subscribe") return handlePlaylistSubscribe(env, request);
  if (path === "/api/playlist/order") return handlePlaylistOrder(env, request);
  if (path === "/api/playlist/cover") return handlePlaylistCover(env, request);
  if (path === "/api/playlist/subscribers")
    return handlePlaylistSubscribers(env, request, url);
  if (path === "/api/playlist/categories") return handlePlaylistCategories(env, request);
  if (path === "/api/playlist/top") return handlePlaylistTop(env, request, url);

  if (path === "/api/artist") return handleArtist(env, request, url);
  if (path === "/api/artist/songs") return handleArtistSongs(env, request, url);
  if (path === "/api/artist/albums") return handleArtistAlbums(env, request, url);
  if (path === "/api/artist/mvs") return handleArtistMvs(env, request, url);
  if (path === "/api/artist/simi") return handleArtistSimi(env, request, url);
  if (path === "/api/artist/subscribe") return handleArtistSubscribe(env, request);
  if (path === "/api/artist/sublist") return handleArtistSublist(env, request);

  if (path === "/api/album") return handleAlbum(env, request, url);
  if (path === "/api/album/subscribe") return handleAlbumSubscribe(env, request);
  if (path === "/api/album/sublist") return handleAlbumSublist(env, request, url);
  if (path === "/api/album/new") return handleAlbumNew(env, request, url);

  if (path === "/api/mv") return handleMv(env, request, url);
  if (path === "/api/mv/url") return handleMvUrl(env, request, url);
  if (path === "/api/mv/all") return handleMvAll(env, request, url);
  if (path === "/api/mv/subscribe") return handleMvSubscribe(env, request);
  if (path === "/api/mv/sublist") return handleMvSublist(env, request);

  if (path === "/api/user") return handleUser(env, request, url);
  if (path === "/api/user/profile") return handleUser(env, request, url);
  if (path === "/api/user/playlists") return handleUserPlaylists(env, request, url);
  if (path === "/api/user/follows") return handleUserFollows(env, request, url);
  if (path === "/api/user/followeds") return handleUserFolloweds(env, request, url);
  if (path === "/api/user/level") return handleUserLevel(env, request);
  if (path === "/api/user/record") return handleUserRecord(env, request, url);
  if (path === "/api/user/update") return handleUserUpdate(env, request);
  if (path === "/api/user/avatar") return handleUserAvatar(env, request);
  if (path === "/api/user/follow") return handleUserFollow(env, request);

  if (path === "/api/liked") return handleLiked(env, request, url);
  if (path === "/api/like/list") return handleLikeList(env, request);
  if (path === "/api/like") return handleLike(env, request);

  if (path === "/api/comments") return handleComments(env, request, url);
  if (path === "/api/comment") return handleComment(env, request);
  if (path === "/api/comment/like") return handleCommentLike(env, request);

  if (path === "/api/cloud/songs") return handleCloudSongs(env, request, url);
  if (path === "/api/cloud/detail") return handleCloudDetail(env, request, url);
  if (path === "/api/cloud/upload") return handleCloudUpload(env, request);
  if (path === "/api/cloud/import") return handleCloudImport(env, request);
  if (path === "/api/cloud/match") return handleCloudMatch(env, request);
  if (path === "/api/cloud/delete") return handleCloudDelete(env, request);
  if (path === "/api/cloud/download") return handleCloudDownload(env, request, url);
  if (path === "/api/cloud/url") return handleCloudUrl(env, request, url);

  if (path === "/api/parse/song") return handleParseSong(env, request, url);
  if (path === "/api/parse/playlist") return handleParsePlaylist(env, request, url);
  if (path === "/api/parse/batch") return handleParseBatch(env, request);

  if (path === "/api/ncm") return handleNcmConsole(env, request);

  if (path === "/api/data-source") return handleDataSource(env, request);
  if (path === "/api/auth/config") return handleAuthConfig(env);
  if (path === "/api/auth/session") return handleAuthSession(env, request);
  if (path === "/api/auth/cookie") return handleAuthCookie(env, request);
  if (path === "/api/auth/logout") return handleAuthLogout(env, request);
  if (path === "/api/auth/account") return handleAuthAccount(env, request);
  if (path === "/api/auth/qr-start") return handleAuthQrStart(env, request);
  if (path === "/api/auth/qr-check") return handleAuthQrCheck(env, request, url);
  if (path === "/api/auth/captcha") return handleAuthCaptcha(env, request);
  if (path === "/api/auth/login-phone") return handleAuthPhone(env, request);
  if (path === "/api/auth/login-password") return handleAuthPassword(env, request);

  throw new HttpError("接口不存在", 404, "NOT_FOUND");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const source = readDataSource(request, env);
    configureNcm({
      ...env,
      DATA_SOURCE: source.mode,
      NETEASE_API_BASE: source.apiBase
    });

    if (env?.ACCESS_PASSWORD) {
      const header = request.headers.get("Authorization") || "";
      let supplied = "";
      if (header.startsWith("Basic ")) {
        try {
          supplied = atob(header.slice(6)).split(":").slice(1).join(":");
        } catch {
          supplied = "";
        }
      }
      if (supplied !== String(env.ACCESS_PASSWORD)) {
        return new Response("需要访问密码", {
          status: 401,
          headers: {
            "WWW-Authenticate": 'Basic realm="Shengyu", charset="UTF-8"',
            "Content-Type": "text/plain; charset=utf-8"
          }
        });
      }
    }

    if (!url.pathname.startsWith("/api/")) {
      if (!env?.ASSETS) return new Response("Not Found", { status: 404 });
      return env.ASSETS.fetch(request);
    }
    try {
      return await route(request, env);
    } catch (error) {
      return jsonError(error);
    }
  }
};
