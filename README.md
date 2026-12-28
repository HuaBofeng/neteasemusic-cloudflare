# 声屿 · 网易云音乐网页客户端

声屿是一个可以部署在 Cloudflare Workers 上的网易云音乐网页客户端。Worker 同时提供接口适配和静态页面，前端不依赖框架，也没有单独的构建服务；默认使用 `https://musicapi.huabofeng.eu.org` 的 API Enhanced，也可以在设置里切换为网易云官方直连。

- 在线体验：<https://music.blueni.dpdns.org>
- 备用地址：<https://music.blue-ni.eu.cc> · <https://shengyu-cloudflare.hua-lanni.workers.dev>
- 项目仓库：<https://github.com/HuaBofeng/neteasemusic-cloudflare>
- 作者：© 2026 HuaBofeng

页面首次打开默认是游客状态，登录需要点击右上角的「登录」。源码和默认配置里不包含任何人的网易云 Cookie。

![首页](docs/home.png)

## 目录

- [功能概览](#功能概览)
- [界面截图](#界面截图)
- [技术架构](#技术架构)
- [部署](#部署)
- [配置](#配置)
- [登录与账号](#登录与账号)
- [本地开发与测试](#本地开发与测试)
- [项目结构](#项目结构)
- [API 参考](#api-参考)
- [已知限制](#已知限制)
- [版权与致谢](#版权与致谢)

## 功能概览

### 发现与搜索

- 首页个性推荐、推荐歌单、新歌速递、排行榜、新碟上架、热门歌手和推荐 MV。
- 每日推荐、私人漫游和心动模式。私人漫游会自动去重；心动模式以当前歌曲为种子生成歌单，接口不可用时回退到相似歌曲。
- 支持单曲、歌单、歌手、专辑、MV、用户和电台 7 类搜索，所有分类都可以继续加载后续结果。
- 搜索建议和热门搜索；搜索历史保存在浏览器本地。

### 歌单与音乐库

- 歌单详情支持分页加载，突破网易云接口单次 1000 首的限制。
- 可以新建、修改名称 / 简介 / 标签 / 封面、设置公开或私密、删除自己的歌单，以及收藏和取消收藏歌单。
- 支持从右键菜单、批量选择和「新建歌单并加入」几个入口添加歌曲，也支持单首或批量移除。
- 喜欢的音乐、最近播放、我的收藏、播放队列都有自己的页面入口。
- 音乐云盘支持上传、搜索、播放、下载、删除、按歌曲 ID 纠正，以及把解析结果转存到云盘。

### 播放器

- 播放队列、切歌、移除、清空、下一首播放，以及列表循环 / 单曲循环 / 随机播放。
- 播放速度、AB 循环、睡眠定时、音量记忆和渐入渐出。
- 歌词支持逐行、翻译和逐字显示；全屏播放页提供大封面、歌词、音质切换，以及喜欢、播放顺序、播放列表、评论、MV 等操作。
- 桌面歌词支持浏览器 Document Picture-in-Picture 和独立窗口两种形式。
- 通过 Media Session 接入系统媒体控制，支持键盘快捷键。
- 队列、当前歌曲、播放位置、音量、音质和播放模式会保存在本地，下次打开自动恢复。

快捷键：`Space` 播放 / 暂停，`Ctrl/Cmd + Space` 播放，`P` 全屏播放，`L` 队列，`M` 静音，`Alt + ←/→` 上一首 / 下一首，`/` 搜索，`Esc` 关闭弹窗。

### 音质解析与下载

- 解析前先选择目标音质，支持 8 个档位：标准、较高、极高、无损、Hi-Res、超清母带、沉浸环绕和高清环绕。
- 单曲解析会同时查询全部档位，并显示实际码率、格式、采样率、文件大小以及试听 / 回落 / 不可用状态。
- 单曲解析结果提供「下载全部链接」按钮，会按唯一 URL 并发下载全部可用音质；歌曲行或播放器菜单的「一键解析」只负责解析，不会自动下载。
- 歌单解析按当前音质批量处理当前页，可继续加载下一页；也可以勾选歌曲批量下载，单次最多 300 首。批量下载会每 5 首解析并下载，完成后自动继续下一批。
- 音频下载通过 302 跳转到网易云 CDN 直链，Worker 不转发音频流。

### 音频转码

- 内置本地音频转码工具，支持单曲和批量转换；输入支持浏览器可解码的 MP3、FLAC、WAV、M4A、AAC、OGG、OPUS 等格式。
- 输出可选 **WAV、MP3、FLAC、OGG（Vorbis）**，并按格式提供采样率、位深、MP3 码率或 OGG 质量选项。
- 使用 OfflineAudioContext 离线解码和随项目部署的本地 WASM 编码器，不上传文件、不会播放声音，也不访问外部 CDN。
- 转换完成后可以按文件单独下载或批量下载；批量队列允许不同文件使用不同输出格式。

### 社交与账号

- 歌曲、歌单、专辑和 MV 评论，支持分页和发表评论。
- 支持扫码、手机验证码、密码和 Cookie 四种登录方式。
- 个人中心展示头像、昵称、签名、等级、听歌数、关注 / 粉丝和歌单数，可以修改资料和更换头像。
- 登录态只保存在 Worker 的 HttpOnly Session Cookie 中，前端脚本无法读取。

### 设置与工具

- Light / Dark / Auto 主题、封面主题色自适应、自定义强调色。
- 在设置页切换「网易云直连」或「API Enhanced」，并支持自定义 API 地址。
- PWA 安装、离线壳缓存和启动时检查更新。
- 内置 NeteaseCloudMusicApi 文档的 423 个接口目录和调试台，可搜索接口、选择分类、编辑参数并直接调用。
- 移动端提供底部导航、迷你播放器、完整的全屏播放页和歌曲操作面板。

## 界面截图

| 页面 | 截图 |
| --- | --- |
| 首页 | ![首页](docs/home.png) |
| 搜索 | ![搜索](docs/search.png) |
| 歌单 | ![歌单](docs/playlist.png) |
| 歌曲详情 | ![歌曲详情](docs/song-detail.png) |
| 全屏播放 | ![全屏播放](docs/now-playing.png) |
| 音质解析 | ![音质解析](docs/parse-result.png) |
| 下载音质 | ![下载音质](docs/download.png) |
| 音频转码 | ![音频转码](docs/converter.png) |
| 音乐云盘 | ![音乐云盘](docs/cloud.png) |
| API 控制台 | ![API 控制台](docs/api.png) |
| 私人漫游 | ![私人漫游](docs/fm.png) |
| 登录 | ![登录](docs/login.png) |
| 移动端 | ![移动端](docs/mobile.png) |
| 移动端菜单 | ![移动端全部功能抽屉](docs/mobile-menu.png) |
| 移动端操作 | ![移动端歌曲操作面板](docs/mobile-actions.png) |

## 技术架构

```text
浏览器
  │
  ├── Cloudflare Workers Static Assets
  │     index.html
│     assets/app.bundle.min.css
│     assets/app.bundle.min.js
│     assets/now-playing.js
│     assets/converter.js
│     assets/audio/*.js / *.wasm
│     assets/flac/*
│
  └── Worker /api/*
        │
        ├── Session Cookie（HttpOnly）
        ├── src/ncm.js —— 请求适配、Cookie 补全、数据归一化
        └── NETEASE_API_BASE（NeteaseCloudMusicApi Enhanced）
              │
└── 默认：https://musicapi.huabofeng.eu.org
```

几点实现上的取舍：

- Worker 负责会话、静态资源和业务接口，不需要数据库。默认使用 `https://musicapi.huabofeng.eu.org` 的 API Enhanced，`NETEASE_API_BASE` 可以覆盖默认地址；用户也可以在设置页切换为网易云直连或自定义 API 地址。
- 网易云 Cookie 会编码后写入 `sy_cf_session`，属性为 HttpOnly、SameSite=Lax，HTTPS 下带 Secure。默认部署不会预置账号 Cookie。
- 歌单分页通过 `trackIds` 和分批歌曲详情实现，不依赖 `/playlist/track/all` 的 1000 首上限。
- 解析结果里的音频地址只在有限时间内有效，每次播放或下载都重新获取；下载接口只做 302 跳转。
- 播放状态保存在 `localStorage`，刷新或重新打开页面后恢复，但不会自动播放，避免绕过浏览器自动播放策略。
- 浏览器实际加载的是合并压缩后的 `app.bundle.min.js` 和 `app.bundle.min.css`。全屏播放页的扩展操作放在独立的 `now-playing.js` 中，体积很小，方便单独维护。
- 音频转码页由独立的 `converter.js` 提供页面模板、离线解码和编码调度：WAV 直接写 PCM，MP3 / OGG 使用 `wasm-media-encoders`，FLAC 使用 `@audio/encode-flac`（libflacjs）。所有转换都在浏览器本地完成，不占用 Worker 请求。

## 部署

部署只需要一个 Cloudflare 账号。完整图文步骤、故障排查和安全清单见 [DEPLOY.md](DEPLOY.md)。

### 通过 Cloudflare 导入 GitHub 仓库（推荐）

1. 将本项目推送到 GitHub。
2. 在 Cloudflare Dashboard 进入 Workers & Pages，创建 Worker 并选择 Connect to Git / Import a repository，授权后选择仓库和分支。
3. 构建配置如下：

| 配置项 | 值 |
| --- | --- |
| Root directory | 仓库根目录（项目在子目录时填实际目录） |
| Build command | `pnpm install --frozen-lockfile` |
| Deploy command | `npx wrangler deploy` |

不要使用 `npm install`。Cloudflare 会自动用 pnpm 安装依赖，再执行 npm 会因为两套包管理器混用触发 `Cannot read properties of null (reading 'edgesOut')`。

4. 需要在日志中看到具体命令时，可以在 Build command 前加 `set -x`。
5. 在 Variables and Secrets 中按需添加配置，然后点击 Deploy。
6. 需要自定义域名时，在 Worker 的 Settings → Domains & Routes 中添加 Custom domain。

### 使用 Wrangler

```bash
cd shengyu-cloudflare
pnpm install --frozen-lockfile
npx wrangler login
npx wrangler secret put NCM_COOKIE   # 可选
npx wrangler deploy
```

本地预览运行 `pnpm dev`，默认地址是 <http://localhost:8787>。

### 部署后检查

```bash
curl https://你的域名/api/health
```

返回 `ok: true` 表示 Worker 正常。随后检查首页数据、登录弹窗、音质解析和设置页版本号即可。

## 配置

| 配置 | 位置 | 必填 | 用途 |
| --- | --- | --- | --- |
| `NETEASE_API_BASE` | Worker Variables | 否 | API Enhanced 地址；默认 `https://musicapi.huabofeng.eu.org` |
| `NCM_COOKIE` | Worker Secrets | 否 | 私有部署时预置账号 Cookie；公开站点建议留空 |
| `ACCESS_PASSWORD` | Worker Secrets | 否 | 整站 HTTP Basic 访问密码 |

Cloudflare Dashboard 中的位置：Workers & Pages → 选择 Worker → Settings → Variables and Secrets。

本地开发时可以从模板复制 `.dev.vars`：

```bash
cp .dev.vars.example .dev.vars
```

Windows 下可用 `Copy-Item .dev.vars.example .dev.vars`。`.dev.vars` 已加入 `.gitignore`，不要提交到仓库。

数据源的行为如下：

- 未设置 `NETEASE_API_BASE`：默认使用 `https://musicapi.huabofeng.eu.org` 的 API Enhanced。
- 设置了 `NETEASE_API_BASE`：使用配置的 API Enhanced 地址。
- 登录后可以在「设置 → 数据源」中切换，也可以填写自己的 API 地址；这个选择保存在当前浏览器的 Cookie 中。

## 登录与账号

页面打开后默认是游客模式。点击右上角「登录」可以选择扫码、手机验证码、密码或 Cookie 登录；Cookie 方式只需要包含 `MUSIC_U`，Worker 会自动补全其他字段。

登录成功后，Worker 将网易云 Cookie 编码到当前浏览器自己的 HttpOnly Session Cookie 中，不会出现在前端代码里。退出登录会清理浏览器会话。

如果通过 `NCM_COOKIE` 预置了账号，所有访问者都会以这个账号身份使用站点。公开部署请不要设置该项；如果确实需要开放访问，建议同时设置 `ACCESS_PASSWORD`。预置账号模式下，退出登录只会清除当前浏览器的会话 Cookie，重新打开页面仍会回到预置账号。

## 本地开发与测试

环境要求：Node.js 20 及以上、pnpm 9 及以上。

```bash
cd shengyu-cloudflare
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars
pnpm dev
```

也可以运行 `pnpm check` 做一次部署前检查。

浏览器加载的是压缩后的 bundle。修改 `public/assets/app.js`、`styles.css`、`redesign.css` 或 `index.html` 后，需要同步更新 `app.bundle.min.js` 和 `app.bundle.min.css`，并在 `public/sw.js` 中更新缓存版本。`tools/screenshots.mjs` 等测试脚本可以直接针对 `BASE_URL` 指向线上或本地地址运行。

测试脚本需要一个可用的网易云 Cookie，可以通过 `NCM_COOKIE` 环境变量或仓库上一级的 `.ncm-cookie` 文件提供：

```bash
export NCM_COOKIE="MUSIC_U=..."
node tools/backend-test.mjs     # 后端接口、写入与清理
node tools/e2e-test.mjs         # 浏览器 E2E
node tools/sweep.mjs            # 全路由巡检
node tools/screenshots.mjs      # 重新生成 docs 截图
```

测试的覆盖范围和最近一次回归结果见 [TESTING.md](TESTING.md)。

## 项目结构

```text
shengyu-cloudflare/
├── src/
│   ├── worker.js              # 路由、会话、认证、业务处理器
│   └── ncm.js                 # 请求适配、Cookie、归一化、MD5、音频标签解析
├── public/
│   ├── index.html             # 应用壳、图标、弹窗
│   ├── api-catalog.json       # 423 个接口目录
│   ├── api-map.json           # 文档路径到上游路径的映射
│   ├── manifest.webmanifest
│   ├── sw.js
│   └── assets/
│       ├── app.js             # SPA、播放器、页面和交互源码
│       ├── styles.css         # 基础样式源码
│       ├── redesign.css       # 视觉重构与响应式源码
│       ├── qrcode.js          # 本地二维码生成
│       ├── now-playing.js     # 全屏播放页扩展操作
│       ├── converter.js       # 本地音频转 WAV 工具
│       ├── audio/             # wasm-media-encoders（MP3 / OGG）及 wasm
│       ├── flac/              # @audio/encode-flac 与 libflacjs 资源
│       ├── app.bundle.min.js  # 浏览器实际加载的 JS
│       ├── app.bundle.min.css # 浏览器实际加载的 CSS
│       └── favicon.svg / icon-192.png / icon-512.png
├── docs/                      # 截图与接口目录
├── tools/                     # 后端、云盘、E2E、巡检和截图脚本
├── wrangler.jsonc
├── package.json
├── pnpm-lock.yaml
├── README.md
├── DEPLOY.md
├── DEVELOPMENT.md
├── TESTING.md
├── NOTICE.md
└── CHANGELOG.md
```

## API 参考

### 基础与发现

| 接口 | 说明 |
| --- | --- |
| `GET /api/health` | 健康检查 |
| `GET /api/home` | 首页聚合：歌单、新歌、榜单、Banner、MV |
| `GET /api/discover` | 发现页聚合 |
| `GET /api/daily` | 每日推荐 |
| `GET /api/personal-fm` | 私人漫游 |
| `GET /api/heart?start=&count=` | 心动模式 |

### 搜索与歌曲

| 接口 | 说明 |
| --- | --- |
| `GET /api/search?q=&type=&offset=&limit=` | 7 类搜索，支持分页 |
| `GET /api/search/suggest?q=` | 搜索建议 |
| `GET /api/search/hot` | 热搜 |
| `GET /api/song?id=&level=` | 歌曲详情与音频 |
| `GET /api/song/url?id=&level=` | 单独获取音频地址 |
| `GET /api/songs?ids=` | 批量歌曲详情 |
| `GET /api/lyric?id=` | 歌词、翻译、逐字歌词 |
| `GET /api/artist?id=` | 歌手详情、热门歌曲、专辑、MV |
| `GET /api/album?id=` | 专辑详情 |
| `GET /api/mv?id=` | MV 详情与播放地址 |
| `GET /api/comments?type=&id=&offset=` | 评论分页 |
| `POST /api/comment` | 发表评论 |

### 歌单

| 接口 | 说明 |
| --- | --- |
| `GET /api/playlist?id=&offset=&limit=` | 歌单分页 |
| `POST /api/playlist/create` | 新建歌单 |
| `POST /api/playlist/update` | 修改名称、简介、标签或隐私 |
| `POST /api/playlist/delete` | 删除歌单 |
| `POST /api/playlist/tracks` | 添加或移除歌曲 |
| `POST /api/playlist/subscribe` | 收藏或取消收藏 |
| `POST /api/playlist/cover` | 上传歌单封面 |
| `POST /api/playlist/order` | 调整歌单歌曲顺序 |

### 用户与互动

| 接口 | 说明 |
| --- | --- |
| `GET /api/user` | 个人中心 |
| `POST /api/user/update` | 修改昵称、签名、性别、生日 |
| `POST /api/user/avatar` | 上传头像 |
| `GET /api/user/playlists` | 我的歌单 |
| `GET /api/liked` | 喜欢的音乐 |
| `POST /api/like` | 喜欢或取消喜欢 |

### 云盘

| 接口 | 说明 |
| --- | --- |
| `GET /api/cloud/songs?q=&offset=&limit=` | 云盘列表与搜索 |
| `POST /api/cloud/upload` | 上传云盘歌曲 |
| `GET /api/cloud/download?id=` | 下载云盘歌曲 |
| `POST /api/cloud/match` | 纠正云盘歌曲 |
| `POST /api/cloud/delete` | 删除云盘歌曲 |
| `POST /api/cloud/import` | 解析结果转存云盘 |

### 解析与下载

| 接口 | 说明 |
| --- | --- |
| `GET /api/parse/song?id=` | 单曲 8 档解析 |
| `GET /api/parse/playlist?id=&level=&offset=` | 歌单批量解析 |
| `POST /api/parse/batch` | 批量解析指定歌曲 |
| `GET /api/download?id=&level=` | 302 跳转到网易云直链 |

### 认证与调试

| 接口 | 说明 |
| --- | --- |
| `GET/POST /api/auth/*` | 登录、扫码、验证码、会话 |
| `GET/POST /api/data-source` | 读取或切换数据源 |
| `POST /api/ncm` | API 控制台通用调用 |

完整的接口路由和实现细节见 [DEVELOPMENT.md](DEVELOPMENT.md) 和 `src/worker.js` 中的 `route()`。

## 已知限制

- 未登录或非会员账号对部分 VIP、付费和独家歌曲只能试听或不可用，解析结果会标出实际状态。
- 音频直链通常约 20 分钟失效，播放和下载时会重新获取。
- 云盘上传单个文件建议不超过 85MB，受 Worker 请求体和内存限制。
- 批量下载一次最多 300 首，每批 5 首。支持选择保存文件夹直接写入文件，避免浏览器连续下载拦截；不支持文件夹写入的浏览器仍会使用浏览器下载，可能需要在地址栏允许。
- 下载使用网易云 CDN 直链，部分浏览器会直接播放音频而不是保存，可右键另存。
- 网易云接口偶尔会触发风控，登录失败时稍后重试或改用 Cookie 登录。
- Cloudflare 免费套餐有每日请求数限制，大量批量解析或下载时请留意额度。
- 使用 VPN / 代理时如果整页或接口请求失败，先确认当前网络能直接打开站点和 `/api/health`。Worker 端读取类请求遇到 API Enhanced 异常会自动回退网易云直连；写操作不会自动重放，避免重复创建或删除。浏览器访问站点失败属于本地网络/代理问题，可切换节点或给站点域名配置直连。
- 登录凭据接口固定直连网易云；配置 API Enhanced 后，带登录态的歌曲和歌单请求会转发给该 API 实例，请只使用可信的 API 地址。
- 本项目是网页客户端，不绕过会员、付费或版权限制；也不具备桌面客户端那样的本地音乐扫描能力。
- 网页端检查更新只提供 GitHub 下载入口，不会自动安装新版本。

## 版权与致谢

- 接口文档：[NeteaseCloudMusicApi](https://docs-neteasecloudmusicapi.focalors.ltd/#/)
- UI 参考：[SPlayer](https://github.com/imsyy/SPlayer)
- 运行平台：[Cloudflare Workers](https://workers.cloudflare.com/)

音乐版权归原作者及权利方所有，本项目仅用于学习和技术研究。第三方项目与免责声明见 [NOTICE.md](NOTICE.md)。

Copyright © 2026 HuaBofeng
