import fs from "node:fs";
import worker from "../src/worker.js";

const cookieFile = process.env.NCM_COOKIE_FILE || "../.ncm-cookie";
const rawCookie =
  process.env.NCM_COOKIE ||
  (fs.existsSync(cookieFile) ? fs.readFileSync(cookieFile, "utf8").trim() : "");
const cookie = rawCookie
  ? rawCookie.startsWith("MUSIC_U=")
    ? rawCookie
    : `MUSIC_U=${rawCookie}`
  : "";
const env = cookie ? { NCM_COOKIE: cookie } : {};
if (!cookie) {
  console.log("WARN: 未提供 NCM_COOKIE，部分需要登录的用例会失败");
}

async function call(path, { method = "GET", body, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  const request = new Request(`http://localhost${path}`, init);
  const started = Date.now();
  const response = await worker.fetch(request, env);
  const type = response.headers.get("content-type") || "";
  let data;
  if (type.includes("application/json")) {
    data = await response.json();
  } else {
    data = { bytes: (await response.arrayBuffer()).byteLength, contentDisposition: response.headers.get("content-disposition") };
  }
  return { status: response.status, data, ms: Date.now() - started };
}

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`);
}

const simpleGet = [
  ["health", "/api/health"],
  ["auth-session", "/api/auth/session"],
  ["auth-config", "/api/auth/config"],
  ["home", "/api/home"],
  ["discover", "/api/discover"],
  ["toplist", "/api/toplist"],
  ["search-song", "/api/search?q=%E6%99%B4%E5%A4%A9&type=1&limit=5"],
  ["search-playlist", "/api/search?q=%E6%99%B4%E5%A4%A9&type=1000&limit=5"],
  ["search-artist", "/api/search?q=%E5%91%A8%E6%9D%B0%E4%BC%A6&type=100&limit=3"],
  ["search-album", "/api/search?q=%E6%99%B4%E5%A4%A9&type=10&limit=3"],
  ["search-mv", "/api/search?q=%E6%99%B4%E5%A4%A9&type=1004&limit=3"],
  ["search-user", "/api/search?q=%E7%83%82%E6%B3%A5&type=1002&limit=3"],
  ["search-suggest", "/api/search/suggest?q=%E5%91%A8%E6%9D%B0"],
  ["search-hot", "/api/search/hot"],
  ["daily", "/api/daily"],
  ["personal-fm", "/api/personal-fm"],
  ["liked", "/api/liked?limit=30"],
  ["like-list", "/api/like/list"],
  ["user", "/api/user"],
  ["user-playlists", "/api/user/playlists"],
  ["cloud", "/api/cloud/songs?limit=5"],
  ["cloud-search", "/api/cloud/songs?limit=5&q=%E6%88%91%E4%BB%AC"],
  ["song", "/api/song?id=1901371647&level=hires"],
  ["songs", "/api/songs?ids=1901371647,347230"],
  ["song-url", "/api/song/url?id=1901371647&level=hires"],
  ["lyric", "/api/lyric?id=1901371647"],
  ["playlist", "/api/playlist?id=24381616&limit=20"],
  ["artist", "/api/artist?id=6452"],
  ["artist-songs", "/api/artist/songs?id=6452&limit=5"],
  ["artist-albums", "/api/artist/albums?id=6452&limit=5"],
  ["artist-mvs", "/api/artist/mvs?id=6452&limit=5"],
  ["artist-simi", "/api/artist/simi?id=6452"],
  ["album", "/api/album?id=32311"],
  ["album-new", "/api/album/new?limit=5"],
  ["mv-all", "/api/mv/all?limit=5"],
  ["comments", "/api/comments?type=music&id=1901371647&limit=3"],
  ["parse-song", "/api/parse/song?id=1901371647"],
  ["parse-playlist", "/api/parse/playlist?id=24381616&limit=5&level=lossless"],
  ["playlist-categories", "/api/playlist/categories"],
  ["playlist-top", "/api/playlist/top?limit=5"],
  ["heart", "/api/heart?start=1901371647&playlistId=24381616&count=3"],
  ["recommend-resource", "/api/recommend/resource"]
];

for (const [name, path] of simpleGet) {
  try {
    const r = await call(path);
    const ok = r.status === 200 && r.data?.ok !== false;
    check(name, ok, `${r.status} ${r.ms}ms ${JSON.stringify(r.data).slice(0, 150)}`);
  } catch (e) {
    check(name, false, `THROW ${e.message}`);
  }
}

// download
try {
  const r = await call("/api/download?id=1901371647&level=hires");
  check("download", r.status === 200 && r.data.bytes > 1000, `${r.status} ${r.data.bytes} bytes`);
} catch (e) {
  check("download", false, `THROW ${e.message}`);
}

// write flow
let pid = null;
try {
  const created = await call("/api/playlist/create", { method: "POST", body: { name: "声屿自动化测试歌单" } });
  pid = created.data?.playlist?.id;
  check("playlist-create", created.status === 200 && Boolean(pid), JSON.stringify(created.data).slice(0, 200));

  const update = await call("/api/playlist/update", {
    method: "POST",
    body: { id: pid, name: "声屿自动化测试歌单-改名", desc: "测试简介", tags: ["测试", "自动化"] }
  });
  check("playlist-update", update.status === 200, JSON.stringify(update.data).slice(0, 150));

  const add = await call("/api/playlist/tracks", { method: "POST", body: { pid, op: "add", ids: ["1901371647"] } });
  check("playlist-add-track", add.status === 200, JSON.stringify(add.data));

  const detail = await call(`/api/playlist?id=${pid}&limit=10`);
  check(
    "playlist-detail",
    detail.status === 200 && detail.data?.songs?.length === 1,
    `${detail.data?.songs?.length} songs`
  );

  const del = await call("/api/playlist/tracks", { method: "POST", body: { pid, op: "del", ids: ["1901371647"] } });
  check("playlist-del-track", del.status === 200, JSON.stringify(del.data));

  const order = await call("/api/playlist/order", { method: "POST", body: { ids: [] } });
  check("playlist-order-empty", order.status >= 400, `expected validation error, got ${order.status}`);

  const sub = await call("/api/playlist/subscribe", { method: "POST", body: { id: pid, like: true } });
  check("playlist-subscribe-self", sub.status >= 400 || sub.data?.ok, `${sub.status} ${JSON.stringify(sub.data)}`);
} catch (e) {
  check("playlist-write", false, `THROW ${e.message}`);
} finally {
  if (pid) {
    try {
      const removed = await call("/api/playlist/delete", { method: "POST", body: { id: pid } });
      check("playlist-delete", removed.status === 200, JSON.stringify(removed.data));
    } catch (e) {
      check("playlist-delete", false, `THROW ${e.message}`);
    }
  }
}

// like toggle
try {
  const before = await call("/api/like/list");
  const ids = new Set(before.data?.ids || []);
  const target = "1901371647";
  const wasLiked = ids.has(target);
  const on = await call("/api/like", { method: "POST", body: { id: target, like: !wasLiked } });
  check("like-toggle", on.status === 200, JSON.stringify(on.data));
  const off = await call("/api/like", { method: "POST", body: { id: target, like: wasLiked } });
  check("like-restore", off.status === 200, JSON.stringify(off.data));
} catch (e) {
  check("like-toggle", false, `THROW ${e.message}`);
}

// parse batch
try {
  const batch = await call("/api/parse/batch", {
    method: "POST",
    body: { ids: ["1901371647", "347230"], level: "exhigh" }
  });
  check("parse-batch", batch.status === 200 && batch.data?.items?.length === 2, JSON.stringify(batch.data).slice(0, 200));
} catch (e) {
  check("parse-batch", false, `THROW ${e.message}`);
}

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log("FAILED:", failed.map((item) => item.name).join(", "));
  process.exitCode = 1;
}
