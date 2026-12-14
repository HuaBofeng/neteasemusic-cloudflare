# 开发文档

本文面向二次开发，说明声屿的架构、模块、数据流、页面体系、测试方式与扩展方法。

## 1. 技术栈

- **运行时**：Cloudflare Workers（ES Module）
- **静态资源**：Workers Static Assets（`public/`）
- **后端**：原生 `fetch` + 网易云官方 `/api/*` 接口
- **前端**：原生 JavaScript（IIFE SPA）+ CSS，无框架、无构建步骤
- **存储**：Worker Session Cookie、`localStorage`
- **测试**：Node.js 直接调用 Worker + Puppeteer

## 2. 目录与模块

```text
src/worker.js    路由、Session、认证、业务处理器、直链跳转
src/ncm.js       API Enhanced 适配、路径映射、Cookie 补全、数据归一化
public/app.js    SPA：路由、渲染、播放器、交互、弹窗
public/index.html 应用壳、SVG 图标、弹窗结构
public/styles.css 基础样式（历史）
public/redesign.css 2026 视觉重构、响应式、新组件
public/qrcode.js 本地二维码生成
public/sw.js     Service Worker（network-first）
public/api-catalog.json 423 个接口目录
public/api-map.json 文档路径到上游路径的映射
tools/           自动化测试与截图脚本
```

## 3. 请求链路

### 3.1 页面请求

```text
GET /            → env.ASSETS.fetch(request)
GET /assets/*    → env.ASSETS.fetch(request)
GET /api/*       → Worker route()
```

### 3.2 网易云请求

`src/ncm.js` 的 `ncmRequest(path, params, opts)`：

1. 补全 Cookie：`clientCookie(cookie)` 添加 `os=pc`、`appver`、`deviceId`、`__csrf` 等字段。
2. 参数序列化：对象自动 `JSON.stringify`。
3. 路径映射：把 Worker 内部的 `/api/...` 路径映射到 API Enhanced 路由（如 `/api/v3/song/detail` → `/song/detail`）。
4. 请求 `NETEASE_API_BASE`（默认 `https://163.interface.focalors.ltd`），Cookie 同时放在请求体和 Cookie 头。
5. 搜索接口使用 GET，其他接口使用 POST；失败时回退官方直连。
6. 解析 JSON，返回原始网易云结构。

> 云盘上传相关路由 API Enhanced 未提供，继续走官方直连；其余业务数据优先走 API Enhanced。

### 3.3 Session

- 登录成功后，Worker 把网易云 Cookie 做 Base64URL 编码，写入 `sy_cf_session`：
  - `HttpOnly`
  - `SameSite=Lax`
  - HTTPS 下 `Secure`
  - 30 天有效
- `resolveCookie(request, env)` 的优先级：
  1. 浏览器 Session Cookie
  2. 环境变量 `NCM_COOKIE`
  3. 游客
- 前端 JS 永远读不到网易云 Cookie。

### 3.4 音频下载

```text
GET /api/download?id=&level=
  → 取歌曲详情 + 目标音质 URL
  → 302 Location: 网易云 CDN 直链
```

Worker 不再读取音频流、不转发音频数据，也不设置 `Content-Disposition`。前端解析页直接使用 `/api/parse/song` 返回的 `items[].url`。

> 直链由网易云 CDN 签发，约 20 分钟失效；跨域直链的 `download` 属性可能被浏览器忽略，必要时右键另存。

## 4. 数据归一化

`src/ncm.js` 把网易云多种结构统一成前端格式。

### 4.1 歌曲

```js
{
  id, name, artists, artistIds, artistText,
  album, albumId, cover, duration, fee, mvid,
  maxLevel, badges, privilege, qualities
}
```

`badges`：

```js
{
  fee, vip, paid, noCopyright, canPlay, canDownload, trial,
  maxLevel, maxLevelLabel,
  playLevel, playLevelLabel,
  downloadLevel, downloadLevelLabel,
  tags: ["VIP", "母带", "试听", ...]
}
```

`qualities`：8 档音质可用性。

### 4.2 歌单

```js
{
  id, name, cover, creator, creatorId, creatorAvatar,
  playCount, trackCount, description, tags,
  specialType, subscribed, subscribedCount,
  privacy, userId, canEdit, isMine, trackIds
}
```

### 4.3 分页

歌单分页不依赖接口的 1000 首上限：

1. `/api/v6/playlist/detail` 获取全部 `trackIds`；
2. 按 offset / limit 切片；
3. `/api/v3/song/detail` 分批（每批 500）取歌曲详情；
4. 返回 `songs + total + hasMore + nextOffset`。

## 5. 路由表

### 5.1 页面路由（hash）

| 路由 | 页面 |
| --- | --- |
| `#/home` | 个性推荐 |
| `#/discover` | 发现音乐 |
| `#/daily` | 每日推荐 |
| `#/toplist` | 排行榜 |
| `#/search?q=&type=` | 搜索（type 1/10/100/1000/1002/1004/1009） |
| `#/playlist/:id` | 歌单详情 |
| `#/artist/:id` | 歌手 |
| `#/album/:id` | 专辑 |
| `#/mv/:id` | MV |
| `#/liked` | 喜欢的音乐 |
| `#/recent` | 最近播放 |
| `#/favorites` | 我的收藏 |
| `#/cloud` | 音乐云盘 |
| `#/queue` | 播放队列 |
| `#/profile` | 个人中心 |
| `#/user/:id` | 他人主页 |
| `#/settings` | 设置 |
| `#/fm` | 私人漫游 |
| `#/heart` | 心动模式 |
| `#/parse?tab=single|playlist&id=&auto=1` | 音质解析 |
| `#/api` | API 控制台 |

### 5.2 API 路由

完整列表见 `src/worker.js` 的 `route()`。分组：

- 健康检查 / 首页 / 发现
- 搜索 + 建议 + 热搜
- 歌曲 / 歌词 / 下载 / 解析
- 歌单 CRUD / 收藏 / 封面 / 排序 / 分页
- 歌手 / 专辑 / MV
- 用户 / 关注 / 等级 / 听歌记录
- 喜欢 / 评论
- 云盘
- 登录 / 会话 / 扫码 / 验证码
- 通用 API 控制台

## 6. 前端结构

`public/app.js` 是一个 IIFE，内部按区块组织：

```text
constants / state / els
init / bindEvents
routing
page events (click / input / change / contextmenu)
renderers
player
lyrics
queue
likes / recent
auth
api / utils
playback persistence
```

### 6.1 状态

`state` 集中保存：

- 当前路由、页面歌曲、播放队列、当前歌曲
- 播放模式、音质、音量
- 搜索历史、搜索结果分页
- 歌单分页、云盘分页、解析分页
- 登录用户、喜欢列表
- 各类弹窗当前目标

### 6.2 渲染

- 每个页面一个 `renderXxx()` 函数，生成字符串写入 `#page`；
- 事件统一委托到 `#page`，通过 `data-*` 属性识别动作；
- 弹窗使用 `openAppModal(name)` / `closeAppModal(name)`；
- 路由切换时 `closeAllModals()`，避免弹窗残留。

### 6.3 播放器

- `loadTrack(song, { autoplay, seek })`：取 `/api/song`，设置 `audio.src`；
- `playQueue(songs, index)`：替换队列并播放；
- `insertPlayNext(song)`：插入到当前歌曲之后；
- `savePlayback()` / `restorePlayback()`：队列与进度持久化；
- `updatePlayerIcon()` / `syncRows()` / `renderNowPlaying()`：UI 同步。

### 6.4 播放进度持久化

`localStorage` 键：`sy-playback-v2`

```json
{
  "current": { "...song" },
  "queue": [],
  "queueIndex": 0,
  "time": 42.5,
  "duration": 240,
  "volume": 0.8,
  "level": "lossless",
  "mode": "loop",
  "at": 1790000000000
}
```

- `timeupdate` / `seeking` / `volumechange` 节流保存；
- `beforeunload` / 页面隐藏时保存；
- 启动时 `restorePlayback()` 恢复并 seek，不自动播放（遵守浏览器自动播放策略）。

### 6.5 视觉系统

- `styles.css`：基础布局与历史样式；
- `redesign.css`：设计令牌、暗色 / 亮色、卡片、播放器、弹窗、API 控制台、移动端；
- 断点：
  - `1100px`：收窄侧栏
  - `900px`：图标侧栏
  - `760px`：隐藏侧栏，显示底部 Tabbar + 迷你播放器
  - `420px`：进一步压缩

## 7. 网易云接口接入

### 7.1 新增一个接口

1. 在 `src/ncm.js` 写归一化函数（如需）。
2. 在 `src/worker.js` 写 handler。
3. 在 `route()` 注册路径。
4. 在 `public/app.js` 写调用与渲染。
5. 在 `tools/backend-test.mjs` 加入测试。
6. 在 README / DEVELOPMENT 的路由表补充。

### 7.2 上游路径映射

`public/api-map.json` 由 `tools/gen-api-map.mjs` 生成，把 NeteaseCloudMusicApi 文档路径映射到真实上游路径。API 控制台用它自动填充「上游接口路径」。

重新生成：

```bash
node tools/gen-api-map.mjs
```

> 需要本机存在 NeteaseCloudMusicApi 源码目录；脚本中的 `MODULE_DIR` 可修改。

### 7.3 参数差异

文档参数名与上游参数名可能不同，例如：

- `/search` 文档用 `keywords`，上游 `/api/cloudsearch/pc` 用 `s`；
- `/song/url/v1` 文档用 `id`，上游用 `ids: "[id]"`。

`public/app.js` 的 `apiDefaultParams()` 对常用接口做了转换；冷门接口可在控制台手动改 JSON。

## 8. 安全设计

- 网易云 Cookie 只存在 Worker Session / Secret；
- 前端不能读取 Cookie；
- API 控制台屏蔽登录、验证码、Token、注册等敏感接口；
- 可选 `ACCESS_PASSWORD` HTTP Basic 整站保护；
- 不记录 Cookie 到日志；
- 不把 Cookie、Token 写入仓库。

## 9. 测试

### 9.1 后端

```bash
node tools/backend-test.mjs
```

覆盖 55 项：健康检查、登录态、首页、7 类搜索、歌曲、歌词、歌单分页、歌手、专辑、MV、评论、解析、云盘、下载、歌单 CRUD、喜欢、收藏、API 控制台。

### 9.2 浏览器 E2E

```bash
node tools/e2e-test.mjs
```

覆盖：播放、刷新恢复、下一首播放、搜索切换、创建 / 改名 / 加歌 / 删歌 / 删除歌单、解析、API 控制台。

### 9.3 全路由巡检

```bash
node tools/sweep.mjs
```

### 9.4 截图

```bash
node tools/screenshots.mjs
```

生成 `docs/*.png`。

## 10. Cloudflare 限制与注意事项

- 全局作用域禁止随机数 / IO；所有随机与请求逻辑必须放在 handler 内。
- 免费套餐请求体上限 100MB；云盘上传建议 ≤ 85MB。
- 单次请求子请求数有限；批量解析使用 `mapLimit(…, 3)` 控制并发。
- Worker 内存 128MB；大文件上传会整块读入，注意限制。
- 音频直链约 20 分钟失效；不要长期缓存 URL。
- 静态资源使用 Workers Assets，新增文件后重新 `wrangler deploy`。

## 11. 代码约定

- 后端使用 ES Module，函数命名 `handleXxx`，工具函数 `normalizeXxx`。
- 前端事件使用 `data-*` 委托，避免为每行绑定监听。
- 所有用户输入经过 `esc()` 转义再拼 HTML。
- 任何写操作都要有 loading / disabled / 错误提示。
- 任何删除操作都要 `confirm()`。
- 新增弹窗必须注册到 `openAppModal` / `closeAppModal`，并支持 Esc 关闭。
- 新增页面必须加入 `route()`、`pageTitle`、导航和 `sweep.mjs`。

## 12. 后续可扩展方向

- 播客 / 电台详情页
- 歌词海报分享
- 一起听
- 均衡器 / 音效
- Last.fm / ListenBrainz Scrobble
- 多账号切换
- 歌单导入导出
