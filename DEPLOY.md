# 部署指南

声屿由一个 Cloudflare Worker 和一组 Workers Static Assets 组成，不需要数据库。默认使用 `https://musicapi.huabofeng.eu.org` 的 API Enhanced 实例，也可以通过 `NETEASE_API_BASE` 换成自己的 API Enhanced 地址，或者在页面设置里切换为网易云直连。

部署前准备：

- 一个 Cloudflare 账号；
- 一个 GitHub 仓库（使用网页导入方式时需要）；
- Node.js 20 及以上和 pnpm 9 及以上（仅本地开发或命令行部署时需要）。

## 一、通过 Cloudflare 网页部署（推荐）

### 1. 准备 GitHub 仓库

如果项目还没有推送到 GitHub，可以在项目目录执行：

```bash
cd shengyu-cloudflare
git init
git add .
git commit -m "feat: import shengyu-cloudflare"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

`.gitignore` 已经忽略了 `node_modules/`、`.wrangler/`、`.dev.vars`、`.deploy-secrets.json` 和日志文件。提交前请确认 `.dev.vars`、Cookie、Cloudflare Token 没有被加入版本库。

### 2. 创建 Worker 并连接仓库

1. 登录 <https://dash.cloudflare.com>，进入 Workers & Pages。
2. 点击 Create application（或 Create），选择 Workers → Connect to Git / Import a repository。
3. 首次使用需要授权 Cloudflare GitHub App。建议选择 Only select repositories，只授权当前项目仓库。
4. 选择仓库和分支，通常是 `main`。
5. 进入构建配置页面。

### 3. 填写构建配置

| 配置项 | 推荐值 | 说明 |
| --- | --- | --- |
| Project name | `shengyu-cloudflare` | 会出现在 workers.dev 地址中 |
| Root directory | `/` | 项目在仓库子目录时填写实际目录 |
| Build command | `pnpm install --frozen-lockfile` | 使用仓库里的 pnpm-lock.yaml |
| Deploy command | `npx wrangler deploy` | 按 wrangler.jsonc 部署 Worker 和静态资源 |
| Node version | `22` | 可选；项目 .node-version 指定的也是 22 |

不要使用 `npm install`。Cloudflare 会先用 pnpm 安装依赖，如果构建命令里再跑 npm，两套包管理器混用容易触发 `Cannot read properties of null (reading 'edgesOut')`。

项目本身没有前端构建产物，`public/` 会作为 Workers Static Assets 直接上传。如果希望在构建日志里看到实际命令，可以在 Build command 前加 `set -x`：

```bash
set -x
pnpm install --frozen-lockfile
```

### 4. 配置环境变量

在 Variables and Secrets 中添加需要的配置：

| 名称 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `NETEASE_API_BASE` | Variable | 否 | API Enhanced 地址；默认 `https://musicapi.huabofeng.eu.org` |
| `NCM_COOKIE` | Secret | 否 | 预置账号 Cookie，仅建议私有部署使用 |
| `ACCESS_PASSWORD` | Secret | 否 | 设置后整站启用 HTTP Basic 认证 |

补充说明：

- 不配置 `NCM_COOKIE` 时站点仍然可以正常打开，只是歌单、每日推荐、个人中心和云盘等需要登录的功能不可用。
- 预置 `NCM_COOKIE` 后，任何能访问站点的人都会使用这个账号。公开站点请不要预置，或至少配合 `ACCESS_PASSWORD` 使用。
- 设置了 `ACCESS_PASSWORD` 后，浏览器会弹出原生登录框，用户名可以任意填写，密码为该值。
- 数据源也可以在页面的「设置 → 数据源」中切换，该选择保存在当前浏览器的 Cookie 中。

### 5. 部署

点击 Deploy 后，Cloudflare 会拉取仓库、安装依赖、执行 `npx wrangler deploy` 并上传 Worker 与 `public/` 资源。首次部署一般需要 1–3 分钟；之后向 `main` 推送提交会自动重新部署。

### 6. 绑定自定义域名（可选）

在 Worker 的 Settings → Domains & Routes 中选择 Add → Custom domain，填入一个已经托管在 Cloudflare 的域名即可，Cloudflare 会自动处理 DNS 和证书。

如果使用 Workers Routes 手动绑定，需要先为域名添加已开启代理（橙云）的 DNS 记录，再在对应 Zone 的 Workers Routes 中添加 `音乐子域名/*` 到该 Worker 的路由。

## 二、使用 Wrangler 命令行部署

适合本地迭代或接入 CI。

### 1. 安装依赖并登录

```bash
cd shengyu-cloudflare
pnpm install --frozen-lockfile
npx wrangler login
```

### 2. 配置 Secret

交互式写入：

```bash
npx wrangler secret put NCM_COOKIE
npx wrangler secret put ACCESS_PASSWORD
```

也可以在 Cloudflare Dashboard 的 Worker → Settings → Variables and Secrets 中管理。使用 API Token 的 CI 环境可以这样执行：

```bash
export CLOUDFLARE_API_TOKEN="你的_token"
export CLOUDFLARE_ACCOUNT_ID="你的_account_id"
npx wrangler deploy
```

PowerShell 使用 `$env:CLOUDFLARE_API_TOKEN="..."` 和 `$env:CLOUDFLARE_ACCOUNT_ID="..."`。

### 3. 部署与本地预览

```bash
npx wrangler deploy
pnpm dev
```

`wrangler deploy` 成功后会输出 `https://shengyu-cloudflare.<subdomain>.workers.dev`；`pnpm dev` 默认监听 <http://localhost:8787>。

如果 Windows 上 `pnpm dev` 出现 workerd 或 VC++ 运行时错误，可以安装最新的 Microsoft Visual C++ Redistributable，或者直接部署到 Cloudflare 测试；也可以在 Node 中运行 `tools/backend-test.mjs`，它会直接调用 Worker 的处理函数。

## 三、部署后检查

### 健康检查

```bash
curl https://你的域名/api/health
```

正常情况下会返回类似：

```json
{
  "ok": true,
  "service": "shengyu-cloudflare",
  "mode": "direct",
  "apiConfigured": true,
  "hasDefaultCookie": false,
  "time": "2026-01-01T00:00:00.000Z"
}
```

### 会话与接口

```bash
curl https://你的域名/api/auth/session
curl "https://你的域名/api/search?q=晴天&type=1&limit=3"
```

未登录时 `/api/auth/session` 应返回游客状态；登录后返回 `loggedIn: true` 和网易云昵称。然后打开首页确认推荐内容、登录弹窗、歌曲播放和移动端布局正常。

## 四、更新、回滚与排查

更新代码后推送提交即可触发自动部署；命令行部署则重新执行 `npx wrangler deploy`。需要回滚时，在 Worker 的 Deployments 页面选择上一个版本并 Rollback。

### 常见错误

**Build command 报 edgesOut 错误**：检查 Cloudflare 构建配置里是否把 `npm install` 写进了 Build command。改为 `pnpm install --frozen-lockfile`，清理构建缓存后重新部署。

**页面可以打开但没有歌单和每日推荐**：站点默认是游客模式，正常现象。点击右上角登录即可；如果配置了 `NCM_COOKIE`，检查 Cookie 是否已经失效。

**二维码不显示**：先检查 `/api/auth/qr-start` 的返回，再确认浏览器是否可以执行 `public/assets/qrcode.js`。网易云风控严格时扫码接口可能失败，可以改用 Cookie 登录。

**歌曲提示没有可用音频**：通常是账号没有版权或 VIP 权限、地区限制，或者音频直链已经过期，重新播放即可。

**云盘上传失败**：确认文件是有效音频且不超过约 85MB，并查看 Worker 日志中的上游错误。

**批量下载只成功了一部分**：确认浏览器是否支持选择保存文件夹；支持时直接写入所选文件夹，不受多文件下载拦截影响。不支持文件夹写入时，需要在地址栏允许该站点进行多文件下载。

**使用 VPN / 代理时解析失败**：先直接访问 `https://你的域名/api/health` 和 `https://你的域名/api/parse/song?id=1901371647`。如果请求失败或超时，说明本地网络/代理没有正常访问站点，切换节点、关闭代理或给站点域名配置直连；如果 `/api/health` 正常但解析报错，查看 Worker 日志。Worker 侧 API Enhanced 异常会自动回退网易云直连，用户 VPN 不影响 Worker 出站请求。

**部署后样式还是旧的**：Service Worker 和浏览器缓存可能尚未更新。刷新一两次，或在开发者工具的 Application → Service Workers 中点击 Update。

**自定义域名返回 522**：检查 DNS 记录是否开启了代理、Workers Routes 是否匹配域名，以及 Worker 是否已经部署成功。

## 五、安全清单

- [ ] 公开站点没有设置 `NCM_COOKIE`，或者已经设置 `ACCESS_PASSWORD`
- [ ] `.dev.vars`、Cookie、Cloudflare Token 没有提交到仓库
- [ ] `NCM_COOKIE` 只保存在 Cloudflare Secret 中
- [ ] 不把带有账号登录态的站点地址分享到公开群组
- [ ] 定期轮换 Cookie 和 API Token
