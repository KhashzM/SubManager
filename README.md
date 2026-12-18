# SubHub · 机场订阅缓存中转与多内核聚合面板

一个极简卡片风格的个人机场订阅集中管理、纯缓存中转与多机场聚合平台。  
基于 **Cloudflare Workers + Cloudflare KV + Cron Triggers** 构建，零服务器运维；并内置轻量 **Vercel 拉取中转节点（`vercel-relay/`）**，用于解决上游机场限制 Cloudflare 机房 IP 或非标准端口返回 `403` 的问题。

---

## 核心特性

### 1. 订阅集中管理与纯缓存中转 (`/sub/<别名>/<token>`)
- **卡片式极简界面**：集中展示各机场名称、订阅类型、备注、已用/总流量进度条与到期时间，支持「标准视图 / 极简卡片视图」一键切换。
- **严格只读缓存**：中转链接仅从 Cloudflare KV 读取缓存，绝不向官方透传客户端请求；完整透传 `Subscription-Userinfo`、`Content-Disposition` 等响应头，多设备导入仍能显示流量与名称。
- **多代理内核类型 & 独立拉取 UA**：支持 `通用`、`Clash / Mihomo`、`V2Ray / Xray`、`Sing-box`、`Shadowrocket`、`Quantumult X`、`Surge`、`Loon`、`Stash`、`Surfboard`，订阅类型与拉取 UA 为两个独立下拉框，互不绑定。
- **每条订阅独立定时刷新**：支持手动单条/全部刷新，每条订阅可单独开关定时刷新并设定间隔（30 分钟 ~ 7 天），由 Cloudflare Cron Trigger（每 15 分钟检查）后台自动执行。
- **官方备用、官网直达与本地二维码**：每张卡片均支持一键打开机场官网、复制官方原始订阅备用、以及浏览器本地实时生成二维码（中转 / 官方 / 双码同屏，支持通用格式与 Shadowrocket `sub://` 格式，绝不经过第三方服务）。
- **403 兼容方案**：支持为受限机场单独开启「通过中转代理拉取（Vercel / VPS）」，也支持在详情页手动粘贴/上传订阅文件直接写入 KV 缓存。

### 2. 节点管理与多内核格式转换
- 自动解析各订阅缓存中的 **Clash/Mihomo YAML（行内与块格式）**、**V2Ray / Base64 节点链接**、**Sing-box JSON**，支持 `SS`、`VMess`、`VLESS (含 Reality)`、`Trojan`、`Hysteria2`、`TUIC` 协议。
- 支持按来源/协议/状态筛选、单条或批量启用/禁用、在线重命名、一键屏蔽「剩余流量/到期/官网」提示类假节点、以及添加手动自建节点。
- 内置实时格式转换器，可将任意节点集合转换为 **Clash YAML / V2Ray Base64 / Sing-box JSON / Surge / Quantumult X / 纯 URI 列表**。

### 3. 多机场聚合订阅 (`/agg/<别名>/<token>`)
- 自由勾选多个来源订阅（及手动节点）合并为一条订阅链接，自动转换为目标内核格式，并自动汇总所选机场的流量写入 `Subscription-Userinfo`。
- 支持自动添加来源机场前缀（防重名）、关键词排除过滤与 4 种节点分组模式（适配 Clash / Sing-box / Surge）：
  - **默认精简**：`♻️ 自动选择` → `🖐 手动选择`
  - **按地区自动分组**：自由勾选需要生成的国家/地区分组（支持 16 个常见国家/地区 + 可选「其他地区」兜底）
  - **按来源机场分组**：每个机场独立成组，自动生成多机场 `🔄 故障转移`
  - **自定义分组规则**：可视化按关键词/正则、来源订阅、协议类型自定义分组与策略（`url-test` / `select` / `fallback`）

### 4. 零痕迹安全架构（仅通过 Cloudflare Secrets 托管）
- 系统内部不提供任何密钥修改接口，KV 中不存储任何密码、入口路径或 Token。
- **安全入口 (`ADMIN_PATH`)**：配置后直接访问 `/`、`/api/*`、`/assets/*` 均返回空白 `404`，必须访问 `/<安全入口>/` 才能进入面板（`/sub/` 与 `/agg/` 保持在根路径，不泄露入口）。
- **网站访问密码 (`ADMIN_PASSWORD`)**：PBKDF2 / 常量时间校验 + 7 天 HMAC-SHA256 签名会话，锁住全部管理接口。
- **链接加密主 Token (`SUB_TOKEN`)**：为每条订阅与聚合订阅独立派生 24 位 HMAC-SHA256 签名链接 `/sub/<别名>/<派生Token>` 与 `/agg/<别名>/<派生Token>`，主密钥永不暴露在链接中。

---

## 目录结构

```text
.
├── src/                        # React + Vite + Tailwind 前端管理面板
├── worker/                     # Cloudflare Workers 后端（纯 Web Standards）
│   ├── index.js                # 路由、KV 存储、鉴权、定时任务、中转与聚合入口
│   ├── parser.js               # 通用代理节点解析器
│   └── converter.js            # 多内核格式转换器与分组引擎
├── scripts/
│   └── build-single-worker.mjs # 将前端 + Worker 打包为单文件 dist/cloudflare-worker.js
├── server/
│   └── dev-server.mjs          # 本地开发模拟器（模拟 KV、Cron 与 .dev.vars）
├── vercel-relay/               # 可独立部署到 Vercel 的轻量拉取中转节点（解决 403）
├── vps-relay/                  # 备选：零依赖 VPS 拉取中转脚本（Python 3 / Node.js）
├── wrangler.jsonc              # Cloudflare Workers 部署配置
└── .dev.vars.example           # 本地开发环境变量模板
```

---

## Cloudflare Secrets 环境变量一览

在 Cloudflare Worker → **Settings → Variables and Secrets** 中统一配置（均建议选择 **Secret** 加密类型）：

| 变量名 | 必填 | 说明 |
| :--- | :--- | :--- |
| `ADMIN_PATH` | 推荐 | 网站安全入口路径（如 `my-gate-888`），配置后需访问 `/my-gate-888/` 进入面板，访问 `/` 返回 404 |
| `ADMIN_PASSWORD` | 推荐 | 网站登录密码，配置后未登录无法访问管理界面与 `/api/*` |
| `SUB_TOKEN` | 推荐 | 订阅链接加密主 Token（建议 24 位以上随机字符），开启后强制校验派生 Token |
| `FETCH_PROXY_URL` | 可选 | 中转拉取代理地址（如 `https://your-relay.vercel.app/api/fetch`），解决部分机场返回 403 |
| `FETCH_PROXY_KEY` | 可选 | 中转拉取代理校验密钥（需与 Vercel 里的 `RELAY_KEY` 一致） |

---

## 部署指南

### 一、部署主面板到 Cloudflare Workers

#### 方式 A：单文件免维护粘贴部署（无需 Wrangler CLI）
1. 本地执行打包命令生成单文件 Worker：
   ```bash
   npm install
   npm run build:single
   ```
   产物位于 `dist/cloudflare-worker.js`。
2. 在 Cloudflare 控制台 → **Storage & Databases → Workers KV** 创建命名空间 `SUB_KV`。
3. 进入 **Workers & Pages → Create Worker** 创建 Worker → 点 **Edit code** → 将 `dist/cloudflare-worker.js` 全部内容覆盖粘贴并 **Deploy**。
4. 进入该 Worker 的 **Settings**：
   - **Bindings**：添加 KV Namespace，变量名填 `SUB_KV`，绑定刚创建的命名空间。
   - **Variables and Secrets**：按上表添加 `ADMIN_PATH`、`ADMIN_PASSWORD`、`SUB_TOKEN`（及可选 `FETCH_PROXY_URL`、`FETCH_PROXY_KEY`）。
   - **Trigger Events → Cron Triggers**：添加 `*/15 * * * *` 开启后台定时刷新。
   - **Domains & Routes**：强烈建议绑定一个托管在 Cloudflare 的自定义子域名（国内直连 `*.workers.dev` 常受阻）。

#### 方式 B：通过 GitHub 自动部署（Wrangler）
1. 在 Cloudflare 创建 KV Namespace `SUB_KV`，将其 ID 填入 `wrangler.jsonc`。
2. 在 **Workers & Pages → Create → Import a repository** 导入本仓库：
   - Build command：`npm run build`
   - Deploy command：`npx wrangler deploy`
3. 在 Settings 中配置上述 Secrets 与自定义域名即可。

---

### 二、同仓库部署 Vercel 拉取中转节点（解决 403，可选）

本仓库已内置 `vercel-relay/`，无需单独拆仓库，直接在 Vercel 导入**同一个 GitHub 仓库**即可：

1. 登录 [Vercel](https://vercel.com/) → **Add New → Project** → 选择本仓库。
2. 在项目配置页点击 **Root Directory** 旁的 `Edit`，选择 **`vercel-relay`**（Framework Preset 保持 `Other`）。
3. 展开 **Environment Variables**，添加：
   - Name：`RELAY_KEY`
   - Value：自定义高强度随机密钥
4. 点击 **Deploy**。部署后打开 `https://<你的项目>.vercel.app/` 即可在线测试拉取，并复制 `https://<你的项目>.vercel.app/api/fetch`。
5. 回到 Cloudflare Worker 的 **Variables and Secrets**，填入 `FETCH_PROXY_URL` 与 `FETCH_PROXY_KEY`，再在面板中对报 403 的订阅打开「通过中转代理拉取」开关即可。

---

## 本地开发与预览

```bash
npm install

# （可选）复制 .dev.vars.example 为 .dev.vars，填入本地测试用密码/入口/Token
npm run dev
```

- 前端热更新：`http://localhost:5173`
- 本地模拟 Worker + KV + Cron：`http://127.0.0.1:3800`（数据保存在本地 `data/kv-store.json`，已被 `.gitignore` 忽略）

构建并单端口预览：
```bash
npm run build
npm run preview
```
