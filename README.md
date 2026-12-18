<div align="center">

<br />

<img src="./public/favicon.svg" alt="SubHub Logo" width="72" height="72" />

<h1>SubHub</h1>

<p><strong>极简卡片风格的个人机场订阅缓存中转与多内核聚合面板</strong></p>

<p>基于 Cloudflare Workers + KV 零运维运行，内置 Vercel 拉取中转节点轻松解决 403 限制</p>

<br />

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20KV-F38020?style=flat-square&logo=cloudflare&logoColor=white)
![Vercel Relay](https://img.shields.io/badge/Vercel-Fetch%20Relay-000000?style=flat-square&logo=vercel&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

<br />

[核心特性](#-核心特性) &nbsp;·&nbsp;
[工作原理](#-工作原理) &nbsp;·&nbsp;
[部署指南](#-部署指南) &nbsp;·&nbsp;
[环境变量](#-cloudflare-secrets-环境变量) &nbsp;·&nbsp;
[本地开发](#-本地开发)

<br />

</div>

---

## ✨ 核心特性

<br />

### 📦 订阅管理与纯缓存中转

- **极简卡片视图**：集中管理多个机场的流量进度、到期时间、备注与订阅类型，支持「标准视图 / 极简卡片」一键切换。
- **严格只读缓存**：中转链接 `/sub/<别名>/<token>` 只从 Cloudflare KV 读取缓存，绝不透传请求上游；完整保留 `Subscription-Userinfo`、`Content-Disposition` 响应头，客户端导入依旧显示流量与名称。
- **独立定时刷新**：每条订阅可单独开关定时刷新并设定间隔（30 分钟 ~ 7 天），由 Cloudflare Cron Trigger 后台自动更新缓存。
- **多代理内核与独立 UA**：支持 `通用`、`Clash / Mihomo`、`V2Ray / Xray`、`Sing-box`、`Shadowrocket`、`Quantumult X`、`Surge`、`Loon`、`Stash`、`Surfboard`，订阅类型与拉取 UA 互相独立、自由搭配。
- **官网直达与本地二维码**：每条订阅支持一键直达官网、随时复制官方原始链接备用，以及浏览器本地生成双二维码（中转 / 官方 / 双码同屏，支持通用格式与小火箭 `sub://`）。

<br />

### 🔀 节点管理、多内核转换与聚合订阅

- **统一节点管理**：自动解析缓存中的 Clash YAML、V2Ray / Base64 URI、Sing-box JSON（支持 `SS` / `VMess` / `VLESS Reality` / `Trojan` / `Hysteria2` / `TUIC`），支持启用/禁用、在线重命名、一键屏蔽流量/公告类提示节点，以及添加自建手动节点。
- **多内核格式转换**：可将任意节点实时转换为 **Clash YAML**、**V2Ray Base64**、**Sing-box JSON**、**Surge**、**Quantumult X** 或 **纯 URI 列表**。
- **多机场聚合订阅**：自由勾选多个来源订阅合并为一条链接 `/agg/<别名>/<token>`，自动汇总流量并转换为目标内核格式，支持来源机场前缀防重名、关键词排除。
- **清爽可定制分组**（支持 Clash / Sing-box / Surge）：
  - 固定清晰顺序：`1. ♻️ 自动选择` → `2. 🖐 手动选择` → `3. 国家 / 来源 / 自定义分组`
  - **按地区分组**支持自由勾选 16 个常见国家/地区，无节点地区自动隐藏；另支持按来源机场分组（含故障转移）与可视化自定义规则分组。

<br />

### 🔒 零痕迹安全设计

- **密钥与系统完全隔离**：安全入口、登录密码、加密 Token 均仅通过 **Cloudflare Secrets** 托管，网页端无任何密钥修改接口，KV 中不存任何密钥。
- **三重防护**：
  - `ADMIN_PATH`：配置后访问 `/`、`/api/*`、`/assets/*` 均返回静默 `404`，必须通过 `/<安全入口>/` 进入。
  - `ADMIN_PASSWORD`：访问面板与管理接口均需密码登录（7 天 HMAC-SHA256 签名会话）。
  - `SUB_TOKEN`：为每条订阅与聚合订阅独立派生 24 位签名 Token，主密钥永不暴露在 URL 中。

<br />

---

## 🧭 工作原理

```mermaid
flowchart LR
  subgraph Upstreams["上游机场"]
    A1["正常机场订阅"]
    A2["限制 CF / 非标端口机场 (403)"]
  end

  subgraph Relay["可选拉取中转"]
    V["Vercel Relay<br/>/api/fetch (RELAY_KEY 鉴权)"]
  end

  subgraph CF["Cloudflare Workers + KV"]
    W["SubHub 主面板 & Cron 定时刷新"]
    KV[("Cloudflare KV<br/>缓存订阅 / 节点配置 / 聚合配置")]
    W <--> KV
  end

  subgraph Devices["你的多台设备"]
    D1["Clash / Mihomo / FlClash"]
    D2["Sing-box / Shadowrocket / V2Ray"]
  end

  W -- "定时/手动直连拉取" --> A1
  W -- "受限订阅走中转" --> V --> A2
  D1 -- "只读缓存 /sub/别名/token<br/>或 /agg/别名/token" --> W
  D2 -- "只读缓存，不触发上游" --> W
```

<br />

---

## 🚀 部署指南

> **推荐组合**：Cloudflare Workers 托管主面板与缓存 + 同仓库部署 Vercel 作为 403 机场的轻量拉取中转，全程免费、免服务器维护。

<br />

### 一、部署主面板到 Cloudflare Workers（单文件粘贴，最省事）

#### 1. 生成单文件 Worker

```bash
npm install
npm run build:single
```

执行后会在本地生成单文件：`dist/cloudflare-worker.js`（已内联全部前端界面与后端逻辑）。

#### 2. 创建 KV 命名空间

登录 [Cloudflare 控制台](https://dash.cloudflare.com/) → **Storage & Databases → Workers KV** → 点击 **Create**，创建一个名为 `SUB_KV` 的命名空间。

#### 3. 创建 Worker 并粘贴代码

1. 进入 **Workers & Pages → Create → Create Worker**，命名后点击 **Deploy**。
2. 点击 **Edit code**，将本地 `dist/cloudflare-worker.js` 的全部内容覆盖粘贴到编辑器中，点击右上角 **Deploy**。

#### 4. 完成 4 项基础设置

回到该 Worker 详情页 → **Settings**：

1. **Bindings（绑定）**：添加 `KV namespace`，Variable name 严格填 `SUB_KV`，选择第 2 步创建的命名空间。
2. **Variables and Secrets**：参考下方环境变量表，添加 `ADMIN_PATH`、`ADMIN_PASSWORD`、`SUB_TOKEN`（均设为 **Secret**）。
3. **Trigger Events → Cron Triggers**：添加 `*/15 * * * *` 开启后台定时自动刷新。
4. **Domains & Routes**：点击 **Add → Custom domain** 绑定你托管在 Cloudflare 的自定义子域名（推荐，国内直连默认 `*.workers.dev` 常受干扰）。

<br />

<details>
<summary><strong>备选：通过 GitHub / Wrangler CLI 自动部署到 Cloudflare</strong></summary>

<br />

1. 在 Cloudflare 创建 KV 命名空间 `SUB_KV`，将其 ID 填入 `wrangler.jsonc` 中的 `kv_namespaces[0].id`。
2. 在 Cloudflare 控制台选择 **Workers & Pages → Create → Import a repository** 导入本仓库：
   - **Build command**：`npm run build`
   - **Deploy command**：`npx wrangler deploy`
3. 在 Worker 的 **Settings → Variables and Secrets** 中配置对应 Secret 即可。

</details>

<br />

### 二、同仓库部署 Vercel 拉取中转（解决 403，可选）

当某个机场限制了 Cloudflare 机房 IP 或使用非标准端口（如 `:5000`）导致刷新报 `403` 时，直接把本仓库的 `vercel-relay` 目录部署到 Vercel 即可：

1. 登录 [Vercel](https://vercel.com/) → **Add New → Project** → 导入本仓库。
2. 在配置页找到 **Root Directory** → 点击 **Edit** → 选择 **`vercel-relay`**（Framework 保持 `Other`）。
3. 展开 **Environment Variables**，添加变量：
   - **Name**：`RELAY_KEY`
   - **Value**：自定义高强度随机密钥（例如 `RelaySecret2026Xk9mP2`）
4. 点击 **Deploy** 部署完成后，访问分配的 `https://<你的项目>.vercel.app/` 可直接在线测试 403 订阅，并复制代理地址 `https://<你的项目>.vercel.app/api/fetch`。
5. 回到 Cloudflare Worker → **Settings → Variables and Secrets**，新增两个 **Secret**：
   - `FETCH_PROXY_URL` = `https://<你的项目>.vercel.app/api/fetch`
   - `FETCH_PROXY_KEY` = 与 Vercel 相同的 `RELAY_KEY`
6. 在面板里编辑报 403 的订阅 → 打开 **「通过中转代理拉取（Vercel / VPS，解决 403）」** 开关即可。

<br />

<details>
<summary><strong>备选：在自己的 VPS 上运行拉取中转脚本（零依赖）</strong></summary>

<br />

`vps-relay/` 目录提供 Python 3（`relay.py`）与 Node.js（`relay.mjs`）两个零依赖转发脚本：

```bash
RELAY_KEY="你的随机密钥" PORT=8080 python3 vps-relay/relay.py
```

建议使用 Nginx / Caddy 反代为 HTTPS（在 Cloudflare DNS 中保持「仅 DNS / 灰色云朵」），并将 `https://relay.你的域名.com/fetch` 填入 Cloudflare 的 `FETCH_PROXY_URL`。

</details>

<br />

---

## 🔐 Cloudflare Secrets 环境变量

在 Cloudflare Worker → **Settings → Variables and Secrets** 中配置（强烈建议全部选 **Secret** 加密存储）：

| 变量名 | 是否必填 | 作用说明 |
| :--- | :---: | :--- |
| `ADMIN_PATH` | 推荐 | 网站安全入口路径（如 `my-gate-888`），设置后访问 `/` 返回 404，必须访问 `/my-gate-888/` 进入 |
| `ADMIN_PASSWORD` | 推荐 | 网站登录密码，设置后管理页面与 `/api/*` 均需密码登录 |
| `SUB_TOKEN` | 推荐 | 订阅链接加密主 Token（建议 24 位以上随机字符），开启后强制校验 `/sub/别名/派生Token` |
| `FETCH_PROXY_URL` | 可选 | 拉取中转代理地址（如 `https://<项目>.vercel.app/api/fetch`） |
| `FETCH_PROXY_KEY` | 可选 | 拉取中转代理密钥（需与 Vercel 里的 `RELAY_KEY` 一致） |

<br />

---

## 📂 项目结构

```text
SubManager/
├── src/                         # React 19 + Vite + Tailwind 前端管理面板
│   ├── components/              # 订阅卡片、节点管理、聚合订阅、二维码、安全状态弹窗
│   ├── api/                     # 前端接口封装（自动适配安全入口前缀）
│   └── utils/                   # 流量格式化、代理内核列表、URL 构造工具
├── worker/                      # Cloudflare Workers 后端（纯 Web Standards）
│   ├── index.js                 # 路由、KV 读写、鉴权、定时刷新、/sub 与 /agg 入口
│   ├── parser.js                # 通用代理节点解析器（YAML / URI / Base64 / JSON）
│   └── converter.js             # 多内核转换器与分组引擎
├── scripts/
│   └── build-single-worker.mjs  # 打包单文件 dist/cloudflare-worker.js
├── server/
│   └── dev-server.mjs           # 本地开发模拟器（模拟 KV、Cron 与 .dev.vars）
├── vercel-relay/                # 独立部署到 Vercel 的轻量拉取中转节点
├── vps-relay/                   # 备选：零依赖 VPS 拉取中转脚本
├── wrangler.jsonc               # Cloudflare Workers 配置（含 Cron Trigger）
└── .dev.vars.example            # 本地环境变量示例
```

<br />

---

## 🛠️ 本地开发

```bash
# 1. 安装依赖
npm install

# 2. （可选）本地测试安全入口、密码或加密 Token
# 复制 .dev.vars.example 为 .dev.vars 并填写对应值

# 3. 启动前后端热更新开发
npm run dev
```

- 前端热更新地址：`http://localhost:5173`
- 本地 Worker 模拟器：`http://127.0.0.1:3800`（本地 KV 数据存在 `data/kv-store.json`，已自动 gitignore）

构建单端口预览或 Cloudflare 单文件部署包：

```bash
# 构建并本地单端口预览
npm run build
npm run preview

# 生成 Cloudflare 单文件部署包（输出到 dist/cloudflare-worker.js）
npm run build:single
```
