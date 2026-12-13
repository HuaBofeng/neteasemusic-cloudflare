# 部署教程

本项目是**单 Worker + 静态资源**结构，不需要数据库、不需要外部 NeteaseCloudMusicApi 服务。部署只需要 Cloudflare 账号。

当前线上地址：

- <https://music.blueni.dpdns.org>
- <https://shengyu-cloudflare.hua-lanni.workers.dev>

---

## 一、通过 Cloudflare 网页导入 GitHub 仓库（推荐）

这是最符合「在 Cloudflare Workers 网页上手动选择 GitHub 仓库、选择构建方式」的部署流程。

### 1. 准备 GitHub 仓库

把整个 `netease-cloudflare` 目录推送到 GitHub：

```bash
cd netease-cloudflare
git init
git add .
git commit -m "feat: 声屿 2.0"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

`.gitignore` 已忽略：

```text
node_modules/
.wrangler/
.dev.vars
.deploy-secrets.json
*.log
```

**不要提交 `.dev.vars`、Cookie、Cloudflare Token。**

### 2. 在 Cloudflare 创建 Worker

1. 登录 <https://dash.cloudflare.com>。
2. 左侧进入 **Workers & Pages**。
3. 点击 **Create application**（或 **Create**）。
4. 选择 **Workers** → **Connect to Git**（部分控制台显示为 **Import a repository**）。
5. 首次使用需要授权 Cloudflare GitHub App：
   - 选择 **Authorize Cloudflare**；
   - 选择 **Only select repositories**，勾选刚才的仓库；
   - 保存。
6. 选择仓库和分支（通常是 `main`）。
7. 点击 **Begin setup**。

### 3. 填写构建配置

| 配置项 | 推荐值 | 说明 |
| --- | --- | --- |
| Project name | `shengyu-cloudflare` | 最终地址会带这个名字 |
| Root directory | `/` | 如果仓库根目录就是本项目；如果项目在子目录，填实际目录 |
| Build command | `pnpm install --frozen-lockfile` | 使用仓库自带的 pnpm-lock.yaml |
| Deploy command | `npx wrangler deploy` | 读取 `wrangler.jsonc` 并部署 |
| Node version | `22` | 在高级设置里可选 |

> **不要使用 `npm install`**。仓库使用 pnpm-lock.yaml，Cloudflare 也会自动用 pnpm 安装依赖；再执行 npm install 会出现 `Cannot read properties of null (reading 'edgesOut')`。

如果还想在日志中额外打印实际命令，可以使用可选脚本：

```bash
bash scripts/cloudflare-build.sh
```

或者直接在命令前加 `set -x`：

```bash
set -x
pnpm install --frozen-lockfile
```

> 项目没有构建产物，`public/` 会作为 Workers Static Assets 直接上传。

### 4. 配置环境变量 / Secret

在 **Variables and Secrets** 中添加：

| 名称 | 类型 | 必填 | 值 |
| --- | --- | --- | --- |
| `NETEASE_API_BASE` | Variable | 否 | API Enhanced 地址；不填默认网易云直连 |
| `NCM_COOKIE` | Secret | 否 | 仅私有部署可选，公开部署建议留空 |
| `ACCESS_PASSWORD` | Secret | 否 | 自定义访问密码 |

说明：

- 不配置 `NETEASE_API_BASE` 时，打开网页默认使用网易云直连。
- 配置 `NETEASE_API_BASE`（例如 `https://163.interface.focalors.ltd`）后，默认使用 API Enhanced。
- 也可以在网页「设置 → 数据源」里切换 API / 直连，并填写自定义 API 地址。
- `NCM_COOKIE` 留空也能打开网页，只是没有账号数据（歌单、每日推荐、云盘不可用）。
- `ACCESS_PASSWORD` 设置后，打开网页会弹出浏览器原生登录框，用户名任意，密码为该值。公开部署强烈建议设置。

### 5. 部署

点击 **Deploy**。Cloudflare 会自动：

1. 拉取 GitHub 仓库；
2. 自动检测并执行 pnpm install；
3. 执行 Build command（`pnpm install --frozen-lockfile`）；
4. 执行 `npx wrangler deploy`；
5. 上传 Worker 与 `public/` 静态资源；
6. 分配 `https://<project>.<subdomain>.workers.dev`。

首次部署通常 1–3 分钟。之后每次推送 `main` 都会自动重新部署。

### 6. 绑定自定义域名（可选）

1. 进入 Worker → **Settings** → **Domains & Routes**。
2. **Add** → **Custom domain**。
3. 输入一个已托管在 Cloudflare 的域名，例如 `music.example.com`。
4. Cloudflare 会自动创建 DNS 记录并签发证书。

如果使用「Workers Routes」手动绑定：

1. 在对应 Zone 的 DNS 添加一条 **A 记录**，名称 `music`，内容 `192.0.2.1`，开启代理（橙云）。
2. Zone → **Workers Routes** → **Add route**：
   - Route：`music.example.com/*`
   - Worker：`shengyu-cloudflare`

---

## 二、命令行部署（Wrangler）

适合本地快速迭代。

### 1. 安装依赖

```bash
cd shengyu-cloudflare
pnpm install --frozen-lockfile
```

### 2. 登录 Cloudflare

```bash
npx wrangler login
```

浏览器会打开授权页。

### 3. 配置环境变量

**方式 A：交互式 secret**

```bash
npx wrangler secret put NCM_COOKIE
# 粘贴 MUSIC_U=...
```

**方式 B：Dashboard**

Worker → Settings → Variables and Secrets → Add。

**方式 C：使用 API Token（适合 CI / 无浏览器环境）**

```bash
export CLOUDFLARE_API_TOKEN=你的_token
export CLOUDFLARE_ACCOUNT_ID=你的_account_id
npx wrangler deploy
```

PowerShell：

```powershell
$env:CLOUDFLARE_API_TOKEN="..."
$env:CLOUDFLARE_ACCOUNT_ID="..."
npx wrangler deploy
```

### 4. 部署

```bash
npx wrangler deploy
```

看到以下输出即成功：

```text
Uploaded shengyu-cloudflare
Deployed shengyu-cloudflare triggers
https://shengyu-cloudflare.<subdomain>.workers.dev
```

### 5. 本地预览

```bash
pnpm dev
```

默认 <http://localhost:8787>。

如果 Windows 上 `wrangler dev` 报 workerd / VC++ 运行时错误：

- 安装最新 [Microsoft Visual C++ Redistributable](https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist)；
- 或直接 `npx wrangler deploy` 到线上测试；
- 或使用 `tools/backend-test.mjs` 在 Node 中直接调用 Worker 处理函数。

---

## 三、GitHub Actions 自动部署

仓库自带 `.github/workflows/main.yml`。

### 1. 创建 Cloudflare API Token

Dashboard → **My Profile** → **API Tokens** → **Create Token** → 自定义 Token：

权限至少包含：

- Account → Workers Scripts → Edit
- Account → Workers KV Storage → Edit（如果后续使用 KV）
- Zone → Workers Routes → Edit（如果绑定自定义域名）
- Account → Account Settings → Read

### 2. 添加 GitHub Secrets

GitHub 仓库 → **Settings** → **Secrets and variables** → **Actions**：

| Secret | 说明 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 上一步创建的 Token，必填 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID，必填 |

> `NCM_COOKIE`、`ACCESS_PASSWORD`、`NETEASE_API_BASE` 不属于 Action 必填项。需要时在 Cloudflare Dashboard → Worker → Variables and Secrets 中配置。

### 3. 触发

- 推送到 `main` / `master`；
- 或 Actions → **Deploy to Cloudflare Workers** → **Run workflow**。

Workflow 使用 `cloudflare/wrangler-action@v3`，自动执行：

```text
pnpm install --frozen-lockfile
wrangler deploy
```

---

## 四、部署后验证

### 1. 健康检查

```bash
curl https://你的地址/api/health
```

应返回：

```json
{
  "ok": true,
  "service": "shengyu-cloudflare",
  "mode": "direct",
  "apiConfigured": true,
  "hasDefaultCookie": false
}
```

### 2. 登录状态

```bash
curl https://你的地址/api/auth/session
```

应返回 `loggedIn: true` 和你的网易云昵称。

### 3. 首页数据

```bash
curl https://你的地址/api/search?q=晴天&type=1&limit=3
```

### 4. 浏览器检查

打开首页，确认：

- 左侧歌单已加载；
- 首页推荐歌单 / 新歌有数据；
- 点击歌曲能播放；
- 右上角显示账号头像；
- 手机宽度下底部导航和迷你播放器出现。

---

## 五、更新与回滚

### 更新

```bash
git add .
git commit -m "update"
git push
```

GitHub 导入模式会自动重新构建；CLI 模式执行 `npx wrangler deploy`。

### 回滚

Cloudflare Dashboard → Worker → **Deployments** → 选择上一个版本 → **Rollback**。

### 修改 Secret

Dashboard → Worker → Settings → Variables and Secrets → 编辑 / 删除。

---

## 六、常见问题

### 0. 构建报错 `Cannot read properties of null (reading 'edgesOut')`

原因：Cloudflare 已自动执行 pnpm install，随后又执行了 `npm install`，两套包管理器混用破坏 node_modules。

修复：

1. 打开 Cloudflare Workers Builds 配置；
2. 把 **Build command** 从 `npm install` 改为：
   ```bash
   pnpm install --frozen-lockfile
   ```
3. **Deploy command** 保持：
   ```bash
   npx wrangler deploy
   ```
4. 保存后重新部署；
5. 如果仍失败，在 Cloudflare 构建设置中清理 build cache 后重试。

不要同时提交 `package-lock.json` 和 `pnpm-lock.yaml`，也不要让构建脚本执行 `npm install`。

### 1. 页面能打开，但没有歌单 / 每日推荐

默认就是游客模式。请点击右上角「登录」，用扫码 / 验证码 / 密码 / Cookie 登录。  
如果你配置了 `NCM_COOKIE`，检查 Cookie 是否失效；公开部署建议不要配置预置 Cookie。

### 2. 登录二维码一直不出现

- 检查 `/api/auth/qr-start` 是否返回 `qrurl`；
- 网易云风控较严时，扫码接口可能失败，改用 Cookie 登录；
- 二维码由 `public/assets/qrcode.js` 在浏览器本地生成，不需要外部服务。

### 3. 歌曲提示「没有可用音频」

- 账号没有该歌曲版权 / VIP 权限；
- 地区限制；
- 音频直链过期，刷新或重新播放即可。

### 4. 云盘上传失败

- 文件是否大于 85MB；
- 是否为有效音频（损坏文件会被网易云拒绝）；
- Cloudflare 免费套餐请求体限制；
- 查看 Worker 日志：Dashboard → Worker → Logs。

### 5. 批量下载只下载了一部分

浏览器会拦截连续多文件下载。请在地址栏允许「多文件下载」，或分批选择不超过 10 首。

### 6. 部署后样式是旧版

Service Worker / 浏览器缓存。项目已使用 network-first 策略，刷新 1–2 次即可；也可以在 DevTools → Application → Service Workers 点击 **Update**。

### 7. `wrangler deploy` 报 10021 错误

通常是模块顶层执行了随机数 / IO。本项目已把随机数生成放进请求处理函数；如果你自行修改，请遵守 Workers 全局作用域限制。

### 8. 自定义域名 522

- DNS 记录必须是「代理」状态（橙云）；
- Workers Routes 的 pattern 要匹配域名；
- 等待 1–2 分钟让路由生效；
- 检查 Worker 是否已部署成功。

---

## 七、安全清单

- [ ] 设置了 `ACCESS_PASSWORD`
- [ ] `NCM_COOKIE` 只放在 Cloudflare Secret，不写进代码
- [ ] `.dev.vars` 没被提交
- [ ] GitHub Token / Cloudflare Token 没被提交
- [ ] 不在公开群组分享带账号的地址
- [ ] 定期轮换 Cookie 和 API Token
