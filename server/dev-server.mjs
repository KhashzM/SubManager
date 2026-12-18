import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../worker/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const KV_FILE = path.join(DATA_DIR, 'kv-store.json');
const DEV_VARS_FILE = path.join(ROOT_DIR, '.dev.vars');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3800);

function readDevVars() {
  const vars = {};
  if (!fs.existsSync(DEV_VARS_FILE)) return vars;
  const lines = fs.readFileSync(DEV_VARS_FILE, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function getRuntimeSecrets() {
  const devVars = readDevVars();
  return {
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? devVars.ADMIN_PASSWORD ?? '',
    SUB_TOKEN: process.env.SUB_TOKEN ?? devVars.SUB_TOKEN ?? '',
    ADMIN_PATH: process.env.ADMIN_PATH ?? devVars.ADMIN_PATH ?? '',
    FETCH_PROXY_URL: process.env.FETCH_PROXY_URL ?? devVars.FETCH_PROXY_URL ?? '',
    FETCH_PROXY_KEY: process.env.FETCH_PROXY_KEY ?? devVars.FETCH_PROXY_KEY ?? '',
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readKvStore() {
  ensureDataDir();
  if (!fs.existsSync(KV_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(KV_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeKvStore(store) {
  ensureDataDir();
  fs.writeFileSync(KV_FILE, JSON.stringify(store, null, 2), 'utf8');
}

const localKV = {
  async get(key, type = 'text') {
    const store = readKvStore();
    if (!(key in store)) return null;
    const raw = store[key];
    if (type === 'json') {
      try {
        return typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch {
        return null;
      }
    }
    return typeof raw === 'string' ? raw : JSON.stringify(raw);
  },
  async put(key, value) {
    const store = readKvStore();
    store[key] = typeof value === 'string' ? value : JSON.stringify(value);
    writeKvStore(store);
  },
  async delete(key) {
    const store = readKvStore();
    delete store[key];
    writeKvStore(store);
  },
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

const localAssets = {
  async fetch(request) {
    const url = new URL(request.url);
    let filePath = path.join(DIST_DIR, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      return new Response('Frontend not built yet. Run npm run dev or npm run build.', { status: 404 });
    }
    const ext = path.extname(filePath);
    const content = fs.readFileSync(filePath);
    return new Response(content, {
      status: 200,
      headers: { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' },
    });
  },
};

const server = http.createServer(async (req, res) => {
  try {
    const origin = `http://${req.headers.host || `127.0.0.1:${PORT}`}`;
    const fullUrl = new URL(req.url || '/', origin);

    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const bodyBuffer = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) {
        v.forEach((item) => headers.append(k, item));
      } else {
        headers.set(k, v);
      }
    }

    const webRequest = new Request(fullUrl.toString(), {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : bodyBuffer,
    });

    const secrets = getRuntimeSecrets();
    const env = {
      SUB_KV: localKV,
      ASSETS: localAssets,
      ...secrets,
    };

    const webResponse = await worker.fetch(webRequest, env);
    res.statusCode = webResponse.status;
    webResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
    res.end(responseBuffer);
  } catch (err) {
    console.error('[dev-server] Error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err?.message || 'Internal Server Error' }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`SubHub local Worker runner listening at http://127.0.0.1:${PORT}`);
});

// Simulate Cloudflare Cron Trigger locally every 60s
setInterval(async () => {
  try {
    if (typeof worker.scheduled === 'function') {
      await worker.scheduled(
        { scheduledTime: Date.now(), cron: '*/15 * * * *' },
        {
          SUB_KV: localKV,
          ASSETS: localAssets,
          ...getRuntimeSecrets(),
        },
        null
      );
    }
  } catch (err) {
    console.error('[local-cron] Error:', err);
  }
}, 60 * 1000);
