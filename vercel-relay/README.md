# SubHub Vercel 轻量拉取中转节点

专为 Cloudflare Workers 主面板配套使用的零维护拉取中转节点（运行在 Vercel / AWS 网络上），解决上游机场屏蔽 Cloudflare 机房 IP（`AS13335`）返回 `403` 的问题。

## 部署到 Vercel（3 步免维护）

1. 将本目录 `vercel-relay` 单独推为一个 GitHub 私有仓库（或在推送主仓库后，在 Vercel 导入项目时把 **Root Directory** 设为 `vercel-relay`）。
2. 在 Vercel 项目的 **Settings → Environment Variables** 中添加变量：
   - **Key**: `RELAY_KEY`
   - **Value**: 填一串 24 位以上的随机字母数字（例如 `RelaySecret2026Xk9mP2`）
3. 点击 **Deploy** 部署完成，打开分配的 `https://<你的项目>.vercel.app/`，在页面上即可复制中转地址并在线测试 403 订阅能否成功拉取。

## 在 Cloudflare 主面板里关联

进入你的 Cloudflare Worker → **Settings → Variables and Secrets**，添加两个 **Secret**：
- `FETCH_PROXY_URL` = `https://<你的项目>.vercel.app/api/fetch`
- `FETCH_PROXY_KEY` = 与 Vercel 相同的 `RELAY_KEY`

然后在 SubHub 主面板中，只需要对报 403 的那几条订阅点击「编辑订阅」→ 开启 **「通过代理拉取（解决 403）」** 开关即可，手动刷新和定时自动刷新都会自动走 Vercel 拉取并缓存在 Cloudflare KV 中。
