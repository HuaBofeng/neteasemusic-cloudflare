# 开发文档

这份文档写给需要修改声屿代码的人，主要说明项目结构、请求链路、数据格式和常见改动方式。代码不复杂，但前后端耦合点比较多，先看完这几节再动手会省不少时间。

## 技术栈

- 运行时：Cloudflare Workers（ES Module）
- 静态资源：Workers Static Assets，目录为 `public/`
- 后端：原生 `fetch`，通过 `src/ncm.js` 适配 API Enhanced 或网易云直连
- 前端：原生 JavaScript IIFE + CSS，没有框架和运行时构建步骤
- 存储：Worker Session Cookie、浏览器 `localStorage`
- 测试：Node.js 直接调用 Worker 处理器 + Puppeteer / Chrome

## 目录与模块

```text
src/worker.js          路由、Session、认证、业务处理器、直链跳转
src/ncm.js             请求适配、路径映射、Cookie 补全、数据归一化
public/index.html      应用壳、SVG 图标、弹窗与抽屉结构
public/assets/app.js   SPA：路由、渲染、播放器、交互、弹窗
public/assets/styles.css    基础样式
public/assets/redesign.css  视觉重构、响应式和新组件
public/assets/qrcode.js     本地二维码生成
public/assets/now-playing.js 全屏播放页扩展操作
public/assets/converter.js 本地音频转码工具（WAV / MP3 / FLAC / OGG）
public/assets/audio/    wasm-media-encoders 脚本与 mp3 / ogg wasm
public/assets/flac/     @audio/encode-flac 与 libflacjs 资源
public/sw.js           Service Worker，静态资源 network-first
public/api-catalog.json 接口目录
public/api-map.json    文档路径到上游路径的映射
tools/                 后端、云盘、E2E、巡检和截图脚本
```

浏览器实际加载的是 `public/assets/app.bundle.min.js` 和 `public/assets/app.bundle.min.css`。`app.js`、`styles.css`、`redesign.css` 是源码，修改后需要同步更新对应的 bundle 文件；当前项目没有自动压缩脚本，这一步需要手动完成（或用你习惯的压缩工具生成后覆盖）。`now-playing.js` 是独立加载的小脚本，不需要合并进主 bundle。改动静态资源后记得同时更新 `public/sw.js` 里的缓存版本，避免用户继续读到旧文件。

## 请求链路

静态页面和资源请求不进入 Worker 路由，而是直接交给 `ASSETS` 绑定：

```text
GET /            → env.ASSETS.fetch(request)
GET /assets/*    → env.ASSETS.fetch(request)
GET /api/*       → Worker route()
```

`fetch` 入口先读取数据源配置并调用 `configureNcm()`，然后处理可选的 `ACCESS_PASSWORD` Basic 认证，最后根据路径交给 `route()` 或静态资源。

### 网易云请求

所有网易云请求都经过 `src/ncm.js` 的 `ncmRequest(path, params, opts)`：

1. `clientCookie()` 补全 `os=pc`、`appver`、`deviceId`、`__csrf` 等字段；
2. 参数中的对象会先序列化；
3. 内部路径通过 `EXTERNAL_PATH_MAP` 映射到上游路径，例如 `/api/v3/song/detail` → `/song/detail`；
4. 根据 `NETEASE_API_BASE` 和 `DATA_SOURCE` 选择请求 API Enhanced 或直连网易云；
5. 解析 JSON 后返回原始结构，业务层再按需要归一化。

数据源的选择顺序大致是：请求 Cookie 中保存的用户选择 → 环境变量 `NETEASE_API_BASE` → 默认 `https://musicapi.huabofeng.eu.org`。云盘上传等少数 API Enhanced 未提供的接口会单独走直连，修改这部分时注意不要只看 `ncmRequest` 的默认分支。API Enhanced 异常时只对读取类请求回退直连，写请求不会重放，避免重复创建、评论或删除。

API 调用层：`ncmRequest()` 根据数据源选择 `requestApiEnhanced()` 或 `requestDirect()`；读取类请求失败可回退直连，写请求不自动重放。页面加载不经过内存缓存，启动时先渲染页面再异步恢复登录态和上次播放。

首页聚合每次直接请求，不做内存缓存；API Enhanced 返回空数据时会显式用直连重试一次，避免首页空白。

### Session

登录成功后，Worker 会把网易云 Cookie 编码后写入 `sy_cf_session`：

- HttpOnly；
- SameSite=Lax；
- HTTPS 下带 Secure；
- 记住登录时保留 30 天。

`resolveCookie(request, env)` 的优先级为：浏览器 Session Cookie → `NCM_COOKIE` 环境变量 → 游客。前端脚本读不到网易云 Cookie，也不应该把 Cookie 传回前端。

### 音频播放与下载

```text
GET /api/song?id=&level=
  → 查询歌曲详情与可用音质地址
  → 返回音频 URL 和实际音质信息

GET /api/download?id=&level=
  → 查询目标音质地址
  → 302 Location: 网易云 CDN 直链
```

Worker 不读取和转发音频流，也不设置 `Content-Disposition`。直链由网易云 CDN 签发，通常 20 分钟左右失效；前端在每次播放或下载前重新获取，不要把地址长期缓存。跨域音频链接的 `download` 属性可能被浏览器忽略，可以提示用户右键另存。

## 数据归一化

`src/ncm.js` 把网易云返回的多种结构统一成前端使用的格式。

歌曲对象主要字段：

```js
{
  id, name, artists, artistIds, artistText,
  album, albumId, cover, duration, fee, mvid,
  maxLevel, badges, privilege, qualities
}
```

`badges` 包含 `fee`、`vip`、`paid`、`noCopyright`、`canPlay`、`canDownload`、`trial`、最高音质、可播放 / 可下载档位以及 `tags`。`qualities` 描述 8 个音质档位的可用状态。

歌单对象主要字段：

```js
{
  id, name, cover, creator, creatorId, creatorAvatar,
  playCount, trackCount, description, tags,
  specialType, subscribed, subscribedCount,
  privacy, userId, canEdit, isMine, trackIds
}
```

歌单分页不依赖上游的 1000 首上限：先通过详情接口拿到完整 `trackIds`，按 `offset` / `limit` 切片，再通过歌曲详情接口每批 500 首取数据，返回 `songs`、`total`、`hasMore` 和 `nextOffset`。

## 页面路由

前端使用 hash 路由：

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
| `#/parse?tab=single|playlist&id=&auto=1` | 音质解析（自动解析，不自动下载） |
| `#/api` | API 控制台 |
| `#/convert` | 音频转码（本地转 WAV） |

API 路由统一在 `src/worker.js` 的 `route()` 中注册，按功能分为健康检查 / 首页、搜索、歌曲与歌词、下载与解析、歌单、歌手 / 专辑 / MV、用户、喜欢与评论、云盘、认证和数据源等几组。改接口时先看 `route()`，不要只改前端。

前端批量下载采用每 5 首一批的流水线：解析下一批前会等待当前批次的下载完成。优先请求 `showDirectoryPicker()` 获取保存目录，并通过 `FileSystemDirectoryHandle.createWritable()` 写入文件，避免浏览器对多文件下载的限制；浏览器不支持时回退到 Blob + `<a download>`。

## 前端结构

`public/assets/app.js` 是一个 IIFE，内部按区块组织：

```text
constants / state / els
init / bindEvents
routing
page events
renderers
player
lyrics
queue
likes / recent
auth
api / utils
playback persistence
```

`state` 集中保存当前路由、页面数据、播放队列、当前歌曲、播放模式、音质、音量、搜索 / 歌单 / 云盘 / 解析分页、登录用户和喜欢列表等。页面渲染函数生成 HTML 字符串写入 `#page`，交互通过 `data-*` 属性委托到 `#page`，这样不需要给每个列表项绑定事件。

播放器相关的主要函数：

- `loadTrack(song, { autoplay, seek })`：获取 `/api/song` 并设置 `audio.src`；
- `playQueue(songs, index)`：替换队列并播放；
- `insertPlayNext(song)`：把歌曲插到当前歌曲后面；
- `savePlayback()` / `restorePlayback()`：保存和恢复播放状态；
- `updatePlayerIcon()`、`syncRows()`、`renderNowPlaying()`：同步播放器与页面状态。

全屏播放页的操作栏由 `public/assets/now-playing.js` 在页面加载后挂载。它复用主脚本里现有的隐藏按钮和状态元素，因此修改主播放器按钮 ID 或行为时，要同步检查这个文件。

音频转码页由 `public/assets/converter.js` 负责，主脚本的 `renderConvertPage()` 只调用 `window.ShengyuConverter.render(els.page)` 并渲染页面模板。转换流程为：读取文件 → 用 `OfflineAudioContext.decodeAudioData()` 按目标采样率解码 → 按所选输出格式编码 → 生成 Blob 供下载。WAV 由页面内代码直接写入 PCM / Float，MP3 与 OGG 通过动态加载的 `wasm-media-encoders` 编码，FLAC 通过 `@audio/encode-flac`（libflacjs）编码；这些编码器资源都在 `public/assets/` 中随项目一起部署。整个流程不会创建普通 `AudioContext`，也不会碰播放器的 `audio` 元素，因此转换时不会有声音，文件也不会离开浏览器。批量任务会在同一个队列里逐首处理，每个文件保存转换时的格式与参数，转换期间页面仍可操作。

播放进度保存在 `localStorage` 的 `sy-playback-v2` 键中，包含当前歌曲、队列、`queueIndex`、播放位置、时长、音量、音质和播放模式。`timeupdate`、`seeking`、`volumechange` 会节流保存，页面隐藏和关闭前也会保存；启动时恢复到上次位置但不会自动播放。

视觉部分：`styles.css` 保留基础布局和历史样式，`redesign.css` 提供设计令牌、明暗主题、卡片、播放器、弹窗、API 控制台和移动端样式。主要断点为 1100px（收窄侧栏）、900px（图标侧栏）、760px（隐藏侧栏，显示底部 Tabbar 和迷你播放器）和 420px（进一步压缩）。

## 接入新的网易云接口

1. 在 `src/ncm.js` 中补充需要的归一化函数或直接使用原始数据；
2. 在 `src/worker.js` 编写 `handleXxx` 并在 `route()` 注册路径；
3. 在前端调用接口并补充渲染和交互；
4. 在 `tools/backend-test.mjs` 增加对应测试；
5. 更新 README 的 API 参考和本文档的路由说明。

`public/api-map.json` 由 `tools/gen-api-map.mjs` 生成，用于 API 控制台把文档路径映射到真实上游路径。重新生成需要本机存在 NeteaseCloudMusicApi 源码目录，可以在脚本中调整 `MODULE_DIR`。

文档参数和上游参数偶尔不一致，比如搜索接口文档用 `keywords`，上游用 `s`；歌曲 URL 接口文档用 `id`，上游用 `ids: "[id]"`。前端的 `apiDefaultParams()` 处理了常用接口，冷门接口可以在控制台里手动改 JSON。

## 安全设计

- 网易云 Cookie 只保存在 Worker Session 和 Secret 中，不写入前端；
- API 控制台屏蔽登录、验证码、Token、注册等涉及凭据的接口；
- 支持 `ACCESS_PASSWORD` 给整站加一层 HTTP Basic 认证；
- 不把 Cookie 写进日志，也不把 Cookie、Token 提交到仓库。

## 测试与截图

```bash
node tools/backend-test.mjs
node tools/cloud-test.mjs
node tools/e2e-test.mjs
node tools/sweep.mjs
node tools/screenshots.mjs
```

后端测试覆盖健康检查、登录态、首页、搜索、歌曲、歌词、歌单分页、歌手、专辑、MV、评论、解析、云盘、下载、歌单 CRUD、喜欢、收藏和 API 控制台。云盘测试需要本地准备一个有效的音频文件 `sample2.mp3`。浏览器脚本默认访问线上地址，可以通过 `BASE_URL` 指向本地；Chrome 可执行文件可以通过 `CHROME_PATH` 指定。

## Cloudflare 注意点

- Workers 全局作用域不能执行随机数生成和 IO，这些逻辑要放在请求处理函数内；
- 免费套餐请求体上限为 100MB，云盘上传建议控制在 85MB 以内；
- 单次请求的子请求数量有限，批量解析时要控制并发，当前使用 `mapLimit(..., 3)`；
- Worker 内存有限，大文件上传会整块读入，注意限制请求体；
- 音频直链时效短，不要长期缓存；
- 新增静态文件后需要重新部署，并同步检查 `public/sw.js` 的缓存列表和版本号。

## 代码约定

- 后端使用 ES Module，业务处理器命名为 `handleXxx`，归一化函数命名为 `normalizeXxx`；
- 前端交互使用 `data-*` 属性和事件委托，不为每一行单独绑定监听；
- 所有用户输入经过 `esc()` 转义后再拼接 HTML；
- 写操作要有 loading / disabled 状态和错误提示，删除操作使用 `confirm()`；
- 新弹窗要注册到 `openAppModal()` / `closeAppModal()`，并支持 Esc 关闭；
- 新页面要加入前端路由、页面标题、导航入口和 `tools/sweep.mjs`。

## 后续可以做的事

- 播客和电台详情页；
- 歌词海报分享；
- 一起听；
- Last.fm / ListenBrainz Scrobble；
- 多账号切换；
- 歌单导入导出。
