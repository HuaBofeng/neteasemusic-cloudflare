# 声屿 · 网易云音乐网页客户端

> 一个部署在 **Cloudflare Workers** 的网易云音乐网页客户端。  
> 自包含 Worker 前端，支持 API Enhanced / 网易云直连双数据源、PC / 手机双端适配，支持歌单管理、音乐云盘、8 档音质解析、批量下载与 423 个网易云接口调试。

**在线体验：** <https://music.blueni.dpdns.org>  
**备用地址：** <https://music.blue-ni.eu.cc> · <https://shengyu-cloudflare.hua-lanni.workers.dev>  
**源码 / 版权：** <https://github.com/HuaBofeng/neteasemusic-cloudflare> · © 2026 HuaBofeng

**数据源：** [NeteaseCloudMusicApi Enhanced 文档](https://docs-neteasecloudmusicapi.focalors.ltd/#/) · 通过 `NETEASE_API_BASE` 配置后启用 API 模式

![首页](docs/home.png)

> 截图为登录后的功能演示。实际首次打开是游客模式，请点击右上角「登录」；本站不会预置任何人的 Cookie。

---

## 目录

- [项目介绍](#项目介绍)
- [功能特性](#功能特性)
- [技术架构](#技术架构)
- [部署指南](#部署指南)
- [配置说明](#配置说明)
- [登录与账号](#登录与账号)
- [本地开发与测试](#本地开发与测试)
- [项目结构](#项目结构)
- [API 参考](#api-参考)
- [已知限制](#已知限制)
- [版权与参考](#版权与参考)

---

## 项目介绍

声屿不是简单的播放器 Demo，而是一套尽量接近网易云音乐 App 的网页替代方案：

- **Worker + API Enhanced**：Worker 负责会话、静态资源和业务聚合；配置 `NETEASE_API_BASE` 后使用 API Enhanced，未配置时使用网易云直连。
- **完整的账号体系**：Cookie、扫码、手机验证码、密码登录；登录态保存在 `HttpOnly` Cookie 中。
- **歌单真的能改**：新建、改名、改简介、改标签、换封面、收藏 / 取消收藏、加歌、删歌、批量操作。
- **不是只能看**：播放、进度恢复、下一首播放、队列、歌词、MV、评论、云盘上传下载、云盘歌曲纠正。
- **音质解析可批量**：先选音质，再解析；单曲 8 档、歌单批量，一键批量下载。
- **API 全目录**：内置 NeteaseCloudMusicApi 文档的 423 个接口目录和调试台。
- **播放器增强**：播放速度、AB 循环、强调色、睡眠定时、渐入渐出、频谱。
- **在线更新检查**：读取 GitHub Releases，显示版本、发布说明和下载入口。

---

## 功能特性

### 发现与推荐

- 个性推荐首页、推荐歌单、新歌速递、排行榜、新碟上架、热门歌手、推荐 MV
- 每日推荐（登录后）
- 私人漫游：连续拉取私人 FM，自动去重
- 心动模式：以当前歌曲为种子，从你的歌单里生成推荐；接口失败时自动回退到相似歌曲

### 搜索

- 7 种搜索类型：单曲 / 歌单 / 歌手 / 专辑 / MV / 用户 / 电台
- 搜索历史（本机保存，可清空）
- 实时搜索建议下拉、热门搜索
- 所有类型均支持「加载更多」，直到结果全部加载

### 歌单

- 歌单详情、分页加载（100 首 / 页，可一直加载到最后一首）
- **编辑歌单**：名称、简介、标签、封面、公开 / 私密
- **删除歌单**（仅自己的普通歌单）
- **收藏 / 取消收藏**歌单
- **添加歌曲到歌单**：右键菜单 / 批量选择 / 新建歌单并自动加入
- **从歌单移除歌曲**：单首移除或批量移除
- 批量选择、批量下载、一键音质解析
- 歌单评论、歌单标签、创建者信息

### 歌曲与播放

- 歌曲行展示 **VIP / 付费 / 试听 / 无版权 / 母带 / Hi-Res / SQ / HQ** 等状态
- 歌曲详情弹窗：歌曲 ID、时长、最高音质、是否可播放、是否可下载、费用、8 档音质支持情况
- 右键菜单：下一首播放、喜欢、加入歌单、查看歌手 / 专辑 / 评论、播放 MV、下载、解析、转存云盘、复制链接 / ID / 歌名、从歌单移除
- 播放队列：切歌、移除、清空、**下一首播放**
- 播放模式：列表循环 / 单曲循环 / 随机
- **播放速度**：0.75× / 1× / 1.25× / 1.5× / 2×，切换歌曲后保留
- **AB 循环**：设置 A 点、B 点、关闭
- 睡眠定时、音量记忆、渐入渐出、频谱
- 快捷键：`Space` 播放 / 暂停、`Ctrl/Cmd + Space` 播放、`P` 全屏播放、`L` 队列、`M` 静音、`Alt + ←/→` 上一首 / 下一首、`/` 搜索、`Esc` 关闭弹窗
- 全屏播放页：大封面、逐行歌词、翻译歌词、逐字歌词
- 桌面歌词（Document PiP / 独立窗口）
- **播放进度持久化**：队列、当前歌曲、播放位置、音量、音质、播放模式都会保存，下次打开自动恢复
- Media Session 系统媒体控制

### 音质解析与下载

- **先选音质，再开始解析**
- 单曲解析：一次请求 8 个档位，显示真实码率、格式、采样率、文件大小、试听 / 回落 / 不可用状态
- 歌单解析：按所选音质批量解析当前页，逐首显示状态；支持继续加载下一页
- **一键批量下载**：选中歌曲或全选，单次最多 300 首，逐首解析网易云直链
- 每首歌可展开完整音质表，也可单独下载、复制直链、转存云盘
- 下载直接使用网易云 CDN 直链，不经过 Worker 音频转发

### 音乐云盘

- 上传本地音频到网易云云盘（自动读取 ID3 / FLAC 标签）
- 云盘歌曲搜索（歌名、歌手、专辑、文件名）
- 云盘歌曲播放、下载
- **按 ID 纠正云盘歌曲**：支持直接填歌曲 ID，或搜索后点选目标歌曲
- 删除云盘歌曲
- 从解析结果一键转存云盘
- 云盘列表分页加载

### 个人中心

- 头像、昵称、签名、等级、听歌数、关注 / 粉丝、歌单数
- **修改资料**：昵称、签名、性别、生日
- **更换头像**（上传到网易云）
- 我的歌单、收藏歌单、关注歌手、最近播放、播放队列
- 账号切换、退出登录

### 评论 / MV / 本地音乐

- 歌曲 / 歌单 / 专辑 / MV 评论，分页加载
- 发表评论
- MV 页面播放与 MV 弹窗
- 本地音频导入、IndexedDB 持久化、离线播放、本地歌单、本地信息编辑
- PWA 安装、Light / Dark / Auto 主题、封面主题色、Service Worker 离线壳
- 设置中切换「API Enhanced / 网易云直连」，支持自定义 API 地址
- 设置中检查更新、查看更新日志、启动时检查更新开关
- 强调色自定义与恢复默认
- 每个页面底部显示版权与 GitHub 入口

### API 控制台

- 覆盖 NeteaseCloudMusicApi 文档 **423 个接口 / 27 个分类**
- 搜索接口、按分类筛选
- 自动填充参数模板，可编辑上游路径与 JSON 参数
- 直接使用当前登录态调用，返回原始 JSON
- 涉及登录凭据的接口默认屏蔽

### 移动端

- 底部 Tabbar：推荐 / 发现 / 漫游 / 搜索 / 我的
- 顶部「全部功能」抽屉：16 个页面入口全部可达
- 迷你播放器：上一首、播放/暂停、下一首、队列、更多
- 歌曲行「更多」按钮：打开 15 项底部操作面板
- 全屏播放、歌词、音质选择、云盘、歌单编辑、解析、API 控制台等全部保留操作按钮

### 界面预览

| 页面 | 截图 |
| --- | --- |
| 首页 | ![首页](docs/home.png) |
| 搜索 | ![搜索](docs/search.png) |
| 歌单 | ![歌单](docs/playlist.png) |
| 歌曲详情 | ![歌曲详情](docs/song-detail.png) |
| 全屏播放 | ![全屏播放](docs/now-playing.png) |
| 音质解析 | ![音质解析](docs/parse-result.png) |
| 下载音质 | ![下载音质](docs/download.png) |
| 音乐云盘 | ![音乐云盘](docs/cloud.png) |
| API 控制台 | ![API 控制台](docs/api.png) |
| 私人漫游 | ![私人漫游](docs/fm.png) |
| 登录 | ![登录](docs/login.png) |
| 移动端 | ![移动端](docs/mobile.png) |
| 移动端菜单 | ![移动端全部功能抽屉](docs/mobile-menu.png) |
| 移动端操作 | ![移动端歌曲操作面板](docs/mobile-actions.png) |

---

## 技术架构

```text
浏览器
  │
  ├── Cloudflare Workers Static Assets
  │     index.html
  │     assets/app.bundle.min.css
  │     assets/app.bundle.min.js
  │
  └── Worker /api/*
        │
        ├── Session Cookie（HttpOnly）
        ├── src/ncm.js —— API 适配 + Cookie 补全 + 数据归一化
        └── NETEASE_API_BASE（NeteaseCloudMusicApi Enhanced）
              │
              └── 未配置时：网易云直连
```

关键设计：

- 配置了 `NETEASE_API_BASE` 时，网易云数据请求转发到该 API Enhanced 实例；未配置时默认使用网易云直连。
- 网易云 Cookie 只存在 Worker 的 `HttpOnly` Session Cookie 中，前端 JS 读不到；本项目默认**不预置**账号 Cookie，访问者需要自己登录。
- 所有歌曲、歌单、歌手、专辑、评论数据都会归一化成统一结构，前端只处理一种格式。
- 歌单分页通过 `trackIds + 歌曲详情分批` 实现，不再受 1000 首限制。
- 音频下载直接跳转网易云 CDN 直链，Worker 不转发音频流。
- 播放状态保存在 `localStorage`，刷新 / 重新打开后恢复。
- 浏览器端只加载合并压缩后的 CSS / JS 两个资源，减少请求数。

---

## 部署指南

### 部署前准备

- 一个 Cloudflare 账号
- 一个 GitHub 仓库（推荐）
- 项目依赖使用 **pnpm**，不要使用 npm

### 方式一：Cloudflare 网页导入 GitHub 仓库（推荐）

不需要本地安装 Wrangler。

1. 把本项目推送到 GitHub 仓库（例如 `your-name/shengyu-cloudflare`）。
2. 打开 Cloudflare Dashboard → **Workers & Pages** → **Create application** → **Workers** → **Connect to Git**（不同控制台版本可能显示为 **Import a repository**）。
3. 授权 Cloudflare 访问 GitHub，选择仓库和分支。
4. 构建设置填写：

   | 配置项 | 值 |
   | --- | --- |
   | Root directory | 仓库根目录（若项目在子目录，填写实际项目目录） |
   | Build command | `pnpm install --frozen-lockfile` |
   | Deploy command | `npx wrangler deploy` |

   如果还想在日志中额外打印实际命令，可以使用可选脚本：

   ```bash
   bash scripts/cloudflare-build.sh
   ```

   或者直接在命令前加 `set -x`：

   ```bash
   set -x
   pnpm install --frozen-lockfile
   ```

   `set -x` 会把执行的命令输出到 Cloudflare 构建日志。

   **不要使用 `npm install`**：Cloudflare 已自动用 pnpm 安装依赖，再执行 npm 会出现 `Cannot read properties of null (reading 'edgesOut')`。

5. 在 **Variables and Secrets** 添加可选配置（见 [配置说明](#配置说明)）。
6. 点击 **Deploy**。Cloudflare 会执行 `pnpm install --frozen-lockfile` 和 `npx wrangler deploy`，并在 `*.workers.dev` 分配地址。
7. 如需自定义域名：Workers → 你的 Worker → Settings → Domains & Routes → Add custom domain。

> GitHub 授权弹窗必须由仓库所有者本人在 Cloudflare 控制台完成，无法通过 API 代替。

详细图文步骤见 [DEPLOY.md](DEPLOY.md)。

### 方式二：Wrangler 命令行部署

```bash
cd shengyu-cloudflare
pnpm install --frozen-lockfile
npx wrangler login
npx wrangler secret put NCM_COOKIE   # 可选，粘贴 MUSIC_U=...
npx wrangler deploy
```

输出示例：

```text
https://shengyu-cloudflare.<your-subdomain>.workers.dev
```

### 方式三：GitHub Actions

仓库已包含 [`.github/workflows/main.yml`](.github/workflows/main.yml)。在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 添加：

| Secret | 必填 | 说明 |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | 是 | Cloudflare API Token，需要 Workers Scripts:Edit 权限 |
| `CLOUDFLARE_ACCOUNT_ID` | 是 | Cloudflare Account ID |

> `NCM_COOKIE`、`ACCESS_PASSWORD`、`NETEASE_API_BASE` 不是 GitHub Actions 必填项。需要时在 Cloudflare Dashboard → Worker → **Variables and Secrets** 中设置。

推送到 `main` / `master`，或手动运行 **Deploy to Cloudflare Workers** 即可。

### 部署后验证

```bash
curl https://你的地址/api/health
```

返回 `ok: true` 即 Worker 正常。然后检查：

- 首页数据是否加载
- 登录弹窗是否打开
- 音质解析页是否能查询
- 设置页版本号是否为 `v2.4.0`

---

## 配置说明

### 配置项总表

| 配置 | 设置位置 | 必填 | 用途 |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions Secrets | 是 | Actions 部署 Worker |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions Secrets | 是 | 指定 Cloudflare 账号 |
| `NETEASE_API_BASE` | Cloudflare Worker Variables | 否 | 启用 API Enhanced；不填走网易云直连 |
| `NCM_COOKIE` | Cloudflare Worker Secrets | 否 | 私有部署预置账号，公开站建议留空 |
| `ACCESS_PASSWORD` | Cloudflare Worker Secrets | 否 | 给整站加 HTTP Basic 访问密码 |

### Cloudflare 设置位置

```text
Cloudflare Dashboard
→ Workers & Pages
→ 选择你的 Worker
→ Settings
→ Variables and Secrets
```

需要填写的名称和用途见上方「配置项总表」：

- `NETEASE_API_BASE` 用于切换 API Enhanced；
- `NCM_COOKIE` 仅私有部署使用；
- `ACCESS_PASSWORD` 用于整站 Basic Auth。

### 本地 .dev.vars

```text
NETEASE_API_BASE=https://163.interface.focalors.ltd
NCM_COOKIE=MUSIC_U=your_value
ACCESS_PASSWORD=your_password
```

`.dev.vars` 已加入 `.gitignore`，不会提交。可从 `.dev.vars.example` 复制：

```powershell
Copy-Item .dev.vars.example .dev.vars
```

### 数据源切换

- 不设置 `NETEASE_API_BASE`：默认网易云直连。
- 设置 `NETEASE_API_BASE`：默认使用 API Enhanced。
- 登录后也可以在「设置 → 数据源」中切换，并填写自定义 API 地址。

---

## 登录与账号

### 打开网页后登录

本站**不会预置任何人的账号 Cookie**。首次打开以游客身份进入，点击右上角「登录」或移动端菜单里的「登录 / 切换账号」，选择：

1. **扫码登录**：用网易云音乐 App 扫描二维码。
2. **手机验证码**：手机号 + 短信验证码。
3. **密码登录**：手机号 / 邮箱 + 密码。
4. **Cookie 登录**：在 [music.163.com](https://music.163.com) 登录后复制 Cookie，至少包含 `MUSIC_U`。

也可以只粘贴 `MUSIC_U` 的值，Worker 会自动补全成合法 Cookie。

登录成功后，Worker 只会把网易云 Cookie 编码进当前浏览器自己的 `HttpOnly` Session Cookie，其他访客看不到、也用不了。退出登录会清除 Session。

### 私有部署才考虑预置 Cookie

如果你只在自己电脑 / 私人网络使用，可以通过 `NCM_COOKIE` 预置账号，省去每次登录：

```bash
npx wrangler secret put NCM_COOKIE
```

但请注意：预置后**任何拿到站点地址的人都能以该账号操作**。公开部署请勿设置 `NCM_COOKIE`，并建议设置 `ACCESS_PASSWORD`。

---

## 本地开发与测试

### 环境要求

- Node.js ≥ 20
- pnpm ≥ 9

### 启动

```bash
cd shengyu-cloudflare
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars    # Windows: Copy-Item .dev.vars.example .dev.vars
pnpm dev
```

打开 <http://localhost:8787>。

如果 `wrangler dev` 在你的 Windows 环境因 workerd 运行时崩溃，可以：

- 升级 Microsoft Visual C++ Redistributable；
- 或直接部署到 Cloudflare 测试；
- 或使用 `tools/` 下的 Node 测试脚本直接调用 Worker 处理函数（见 [DEVELOPMENT.md](DEVELOPMENT.md)）。

### 检查构建

```bash
pnpm check
```

### 测试

测试前需要提供登录 Cookie（`NCM_COOKIE` 环境变量，或仓库上一级的 `.ncm-cookie`）：

```bash
export NCM_COOKIE="MUSIC_U=..."
node tools/backend-test.mjs     # 后端 55 项接口 / 写入 / 清理测试
node tools/e2e-test.mjs         # 浏览器端歌单、播放、解析、API 控制台
node tools/sweep.mjs            # 全路由巡检
node tools/screenshots.mjs      # 重新生成 docs 截图
```

测试结果见 [TESTING.md](TESTING.md)。

---

## 项目结构

```text
shengyu-cloudflare/
├── .github/
│   └── workflows/
│       └── main.yml           # GitHub Actions 自动部署
├── src/
│   ├── worker.js              # 路由、Session、登录、歌单/云盘/解析/下载/API 控制台
│   └── ncm.js                 # 网易云直连、Cookie、归一化、MD5、音频标签解析
├── public/
│   ├── index.html             # 应用壳、图标、弹窗
│   ├── api-catalog.json       # 423 个接口目录
│   ├── api-map.json           # 文档路径 → 上游路径映射
│   ├── manifest.webmanifest
│   ├── sw.js
│   └── assets/
│       ├── app.js             # SPA、播放器、页面、交互（源码）
│       ├── styles.css         # 基础样式（源码）
│       ├── redesign.css       # 视觉重构与响应式（源码）
│       ├── qrcode.js          # 本地二维码生成（源码）
│       ├── app.bundle.min.js  # 浏览器实际加载的 JS
│       ├── app.bundle.min.css # 浏览器实际加载的 CSS
│       └── favicon.svg / icon-192.png / icon-512.png
├── docs/                      # 截图、接口目录
├── scripts/                   # Cloudflare 构建辅助脚本
├── tools/                     # 后端与 UI 自动化测试脚本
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

---

## API 参考

### 基础与发现

| 接口 | 说明 |
| --- | --- |
| `GET /api/health` | 健康检查 |
| `GET /api/home` | 首页：歌单、新歌、榜单、Banner、MV |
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
| `GET /api/song?id=&level=` | 歌曲详情 + 音频 |
| `GET /api/song/url?id=&level=` | 单独取音频 |
| `GET /api/songs?ids=` | 批量歌曲详情 |
| `GET /api/lyric?id=` | 歌词 / 翻译 / 逐字 |
| `GET /api/artist?id=` | 歌手详情 + 热门 + 专辑 + MV |
| `GET /api/album?id=` | 专辑详情 |
| `GET /api/mv?id=` | MV 详情 + 播放地址 |
| `GET /api/comments?type=&id=&offset=` | 评论分页 |
| `POST /api/comment` | 发表评论 |

### 歌单

| 接口 | 说明 |
| --- | --- |
| `GET /api/playlist?id=&offset=&limit=` | 歌单分页 |
| `POST /api/playlist/create` | 新建歌单 |
| `POST /api/playlist/update` | 改名称 / 简介 / 标签 / 隐私 |
| `POST /api/playlist/delete` | 删除歌单 |
| `POST /api/playlist/tracks` | 加歌 / 删歌 |
| `POST /api/playlist/subscribe` | 收藏 / 取消收藏 |
| `POST /api/playlist/cover` | 上传歌单封面 |
| `POST /api/playlist/order` | 歌单排序 |

### 用户与互动

| 接口 | 说明 |
| --- | --- |
| `GET /api/user` | 个人中心 |
| `POST /api/user/update` | 修改昵称 / 签名 / 性别 / 生日 |
| `POST /api/user/avatar` | 上传头像 |
| `GET /api/user/playlists` | 我的歌单 |
| `GET /api/liked` | 喜欢的音乐 |
| `POST /api/like` | 喜欢 / 取消喜欢 |

### 云盘

| 接口 | 说明 |
| --- | --- |
| `GET /api/cloud/songs?q=&offset=&limit=` | 云盘列表 / 搜索 |
| `POST /api/cloud/upload` | 上传云盘 |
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
| `POST /api/ncm` | API 控制台通用调用 |

完整路由见 [DEVELOPMENT.md](DEVELOPMENT.md)。

---

## 已知限制

- 未登录 / 非会员账号，部分 VIP / 付费 / 独家歌曲只能试听或不可用；解析结果会如实标注。
- 音频直链约 20 分钟失效；每次解析 / 点击下载时重新获取。
- 云盘上传单文件建议不超过 85MB（Cloudflare Worker 请求体与内存限制）。
- 批量下载单次最多 300 首，浏览器可能拦截多文件下载，需要允许。
- 下载直接使用网易云 CDN；部分浏览器会打开音频而不是强制保存，可右键另存。
- 网易云接口可能触发风控；登录失败时请稍后重试或改用 Cookie 登录。
- Cloudflare 免费套餐有每日请求数限制，大量批量解析 / 下载请留意额度。
- 本项目不绕过会员、付费或版权限制，仅作为网页客户端与接口学习项目。
- 与 SPlayer 桌面端相比，浏览器无法实现系统级桌面歌词、无感扫描本地目录、原生媒体控件扩展等能力。
- Web 端更新只提供 GitHub 下载入口，不自动安装。

---

## 版权与参考

### 参考项目

- 接口文档：[NeteaseCloudMusicApi](https://docs-neteasecloudmusicapi.focalors.ltd/#/)
- UI 参考：[SPlayer](https://github.com/SPlayer-Dev/SPlayer)
- 运行平台：[Cloudflare Workers](https://workers.cloudflare.com/)

音乐版权归原作者及权利方所有。本项目仅用于学习与技术研究，请勿用于商业用途。

### 版权声明

Copyright © 2026 HuaBofeng

- 项目仓库：<https://github.com/HuaBofeng/neteasemusic-cloudflare>
- 第三方项目与免责声明见 [NOTICE.md](NOTICE.md)
- 本项目是非官方客户端，与网易云音乐无隶属关系；音乐版权归原权利人所有。
