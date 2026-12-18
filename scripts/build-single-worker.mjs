import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const ASSETS_DIR = path.join(DIST, 'assets');
const WORKER_SRC = path.join(ROOT, 'worker', 'index.js');
const OUT_FILE = path.join(DIST, 'cloudflare-worker.js');

if (!fs.existsSync(DIST) || !fs.existsSync(ASSETS_DIR)) {
  console.error('dist/ not found. Please run `npm run build` first.');
  process.exit(1);
}

const assetFiles = fs.readdirSync(ASSETS_DIR);
const jsFile = assetFiles.find((f) => f.endsWith('.js'));
const cssFile = assetFiles.find((f) => f.endsWith('.css'));

if (!jsFile || !cssFile) {
  console.error('Could not find built JS/CSS assets in dist/assets/.');
  process.exit(1);
}

const jsContent = fs.readFileSync(path.join(ASSETS_DIR, jsFile), 'utf8');
const cssContent = fs.readFileSync(path.join(ASSETS_DIR, cssFile), 'utf8');
const FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%2314171d'/%3E%3Cpath d='M32 16L15 24.5L32 33L49 24.5L32 16Z' fill='%23ffffff'/%3E%3Cpath d='M15 32.5L32 41L49 32.5' fill='none' stroke='%23ffffff' stroke-width='4.2' stroke-linecap='round' stroke-linejoin='round' opacity='0.92'/%3E%3Cpath d='M15 40.5L32 49L49 40.5' fill='none' stroke='%23ffffff' stroke-width='4.2' stroke-linecap='round' stroke-linejoin='round' opacity='0.65'/%3E%3C/svg%3E";

const htmlContent = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}" />
    <title>订阅管理面板 · SubHub</title>
    <link rel="stylesheet" href="/assets/${cssFile}" />
    <script type="module" crossorigin src="/assets/${jsFile}"></script>
  </head>
  <body class="bg-[#f4f5f7] text-[#111827] antialiased">
    <div id="root"></div>
  </body>
</html>
`;

// Bundle worker/index.js + parser.js + converter.js into a single ESM string via esbuild
const bundled = await esbuild.build({
  entryPoints: [WORKER_SRC],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
});

let workerCode = bundled.outputFiles[0].text;

// Replace servePanelAsset fallback in bundled worker with inline JS/CSS/HTML support
const fallbackRegex = /return\s+new\s+Response\(\s*["']SubHub Worker is running\.["']\s*,\s*\{\s*status:\s*200\s*\}\s*\)\s*;/;
if (!fallbackRegex.test(workerCode)) {
  console.error('Could not locate servePanelAsset fallback inside bundled worker.');
  process.exit(1);
}

const inlineAssetsHandler = `if (innerPath === '/assets/${jsFile}') {
    return new Response(__INLINE_JS__, {
      status: 200,
      headers: {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }
  if (innerPath === '/assets/${cssFile}') {
    return new Response(__INLINE_CSS__, {
      status: 200,
      headers: {
        'Content-Type': 'text/css; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }
  return new Response(injectBaseIntoHtml(__INLINE_HTML__, basePrefix), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });`;

workerCode = workerCode.replace(fallbackRegex, inlineAssetsHandler);

const header = `// ============================================================================
// SubHub 单文件版 Cloudflare Worker（可直接完整复制粘贴到 Cloudflare 网页编辑器）
// 生成时间: ${new Date().toISOString()}
// 需在 Cloudflare Worker 设置中配置：
//   1. Bindings -> KV Namespace: 变量名 SUB_KV
//   2. Variables and Secrets -> Secret: ADMIN_PATH（可选，网站安全入口路径，如 my-panel-888）
//   3. Variables and Secrets -> Secret: ADMIN_PASSWORD（网站访问密码）
//   4. Variables and Secrets -> Secret: SUB_TOKEN（链接加密主 Token）
//   5. Trigger Events -> Cron Triggers: */15 * * * *（可选，用于后台定时刷新）
// ============================================================================

const __INLINE_HTML__ = ${JSON.stringify(htmlContent)};
const __INLINE_CSS__ = ${JSON.stringify(cssContent)};
const __INLINE_JS__ = ${JSON.stringify(jsContent)};

`;

fs.writeFileSync(OUT_FILE, header + workerCode, 'utf8');
const stat = fs.statSync(OUT_FILE);
console.log(
  `Generated ${OUT_FILE} (${(stat.size / 1024).toFixed(1)} KB)`
);
