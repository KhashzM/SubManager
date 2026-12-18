import { parseSubscriptionNodes } from './parser.js';
import { convertNodesToFormat, TARGET_FORMATS, normalizeGroupingConfig } from './converter.js';

const INDEX_KEY = 'subs:index';
const INIT_KEY = 'subs:initialized';
const PAYLOAD_PREFIX = 'subs:payload:';
const NODES_OVERRIDES_KEY = 'nodes:overrides';
const CUSTOM_NODES_KEY = 'nodes:custom';
const AGGS_KEY = 'aggs:index';

const DEFAULT_UA = 'clash-verge/v2.0.3';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const VALID_SUB_TYPES = new Set([
  'universal',
  'clash',
  'v2ray',
  'singbox',
  'shadowrocket',
  'quanx',
  'surge',
  'loon',
  'stash',
  'surfboard',
]);

const GB = 1024 ** 3;
const TB = 1024 ** 4;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (aBytes[i] || 0) ^ (bBytes[i] || 0);
  }
  return diff === 0;
}

async function sha256Bytes(text) {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(text));
  return new Uint8Array(digest);
}

async function hmacSign(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    await sha256Bytes(`subhub-hmac:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return bytesToBase64Url(new Uint8Array(sig));
}

function normalizeAdminPath(raw) {
  return String(raw || '')
    .trim()
    .replace(/^\/+|\/+$/g, '');
}

function getSecurityConfig(env) {
  const adminPassword = (env.ADMIN_PASSWORD || '').trim();
  const subToken = (env.SUB_TOKEN || '').trim();
  const adminPath = normalizeAdminPath(env.ADMIN_PATH || '');
  const fetchProxyUrl = (env.FETCH_PROXY_URL || '').trim();
  const fetchProxyKey = (env.FETCH_PROXY_KEY || '').trim();

  return {
    passwordEnabled: Boolean(adminPassword),
    adminPassword,
    subTokenEnabled: Boolean(subToken),
    subToken,
    adminPathEnabled: Boolean(adminPath),
    adminPath,
    fetchProxyEnabled: Boolean(fetchProxyUrl),
    fetchProxyUrl,
    fetchProxyKey,
  };
}

function verifyPasswordInput(sec, inputPassword) {
  if (!sec.passwordEnabled) return true;
  if (typeof inputPassword !== 'string' || !inputPassword) return false;
  return timingSafeEqualStr(inputPassword, sec.adminPassword);
}

async function createSessionToken(sec) {
  const exp = (Date.now() + SESSION_TTL_MS).toString(36);
  const sig = await hmacSign(sec.adminPassword, `v1.${exp}`);
  return `v1.${exp}.${sig}`;
}

async function verifyRequestAuth(request, sec) {
  if (!sec.passwordEnabled) return true;

  const authHeader = request.headers.get('Authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = (request.headers.get('X-Admin-Token') || '').trim();
  const candidate = bearer || headerToken;
  if (!candidate) return false;

  const parts = candidate.split('.');
  if (parts.length === 3 && parts[0] === 'v1') {
    const expMs = parseInt(parts[1], 36);
    if (Number.isFinite(expMs) && expMs > Date.now()) {
      const expectedSig = await hmacSign(sec.adminPassword, `v1.${parts[1]}`);
      if (timingSafeEqualStr(parts[2], expectedSig)) {
        return true;
      }
    }
  }

  return verifyPasswordInput(sec, candidate);
}

async function generateLinkToken(subId, slug, subToken) {
  const sig = await hmacSign(subToken, `sub-link:${subId}:${slug}`);
  return sig.slice(0, 24);
}

async function attachEncryptedPaths(subs, sec) {
  if (!sec.subTokenEnabled || !sec.subToken) {
    return subs.map((s) => ({
      ...s,
      encrypted: false,
      subPath: `/sub/${encodeURIComponent(s.slug)}`,
    }));
  }
  return Promise.all(
    subs.map(async (s) => {
      const linkToken = await generateLinkToken(s.id, s.slug, sec.subToken);
      return {
        ...s,
        encrypted: true,
        subPath: `/sub/${encodeURIComponent(s.slug)}/${linkToken}`,
      };
    })
  );
}

function clampIntervalMinutes(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 360;
  return Math.min(10080, Math.max(15, Math.floor(num)));
}

function createSeedSubscriptions() {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-69cloud',
      slug: '69cloud-iplc',
      name: '【69云】 - IPLC专线高速节点',
      url: 'https://example.com/api/v1/client/subscribe?token=demo-69cloud',
      website: 'https://example.com',
      subType: 'universal',
      userAgent: 'clash-verge/v2.0.3',
      autoRefreshEnabled: true,
      refreshIntervalMinutes: 360,
      note: '示例卡片 · 通用订阅',
      isDemo: true,
      usage: {
        upload: Math.round(32.4 * GB),
        download: Math.round(96.5 * GB),
        total: Math.round(1.66 * TB),
        expire: Math.floor(new Date('2052-08-06T00:00:00Z').getTime() / 1000),
      },
      cacheInfo: {
        hasCache: true,
        updatedAt: now,
        size: 48620,
        contentType: 'text/yaml; charset=utf-8',
        nodeCount: 38,
        profileUpdateInterval: '24',
      },
      lastSync: {
        status: 'ok',
        at: now,
        error: null,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-liangxin',
      slug: 'liangxinyun',
      name: '良心云',
      url: 'https://example.com/api/v1/client/subscribe?token=demo-liangxin',
      website: 'https://example.com',
      subType: 'clash',
      userAgent: 'mihomo/1.19.0',
      autoRefreshEnabled: true,
      refreshIntervalMinutes: 720,
      note: '示例卡片 · Clash / Mihomo 订阅',
      isDemo: true,
      usage: {
        upload: Math.round(2.19 * GB),
        download: Math.round(7.0 * GB),
        total: Math.round(1.0 * TB),
        expire: 0,
      },
      cacheInfo: {
        hasCache: true,
        updatedAt: now,
        size: 31240,
        contentType: 'text/yaml; charset=utf-8',
        nodeCount: 24,
        profileUpdateInterval: '24',
      },
      lastSync: {
        status: 'ok',
        at: now,
        error: null,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-mojie',
      slug: 'mojie-net',
      name: '魔戒.net',
      url: 'https://example.com/api/v1/client/subscribe?token=demo-mojie',
      website: 'https://mojie.net',
      subType: 'singbox',
      userAgent: 'sing-box/1.11.0',
      autoRefreshEnabled: true,
      refreshIntervalMinutes: 1440,
      note: '示例卡片 · 按量流量包',
      isDemo: true,
      usage: {
        upload: Math.round(8.95 * GB),
        download: Math.round(27.0 * GB),
        total: Math.round(130.0 * GB),
        expire: 0,
      },
      cacheInfo: {
        hasCache: true,
        updatedAt: now,
        size: 26810,
        contentType: 'application/json; charset=utf-8',
        nodeCount: 19,
        profileUpdateInterval: '24',
      },
      lastSync: {
        status: 'ok',
        at: now,
        error: null,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-jisu',
      slug: 'jisu-airport',
      name: '极速机场',
      url: 'https://example.com/api/v1/client/subscribe?token=demo-jisu',
      website: 'https://example.com',
      subType: 'v2ray',
      userAgent: 'v2rayN/6.60',
      autoRefreshEnabled: false,
      refreshIntervalMinutes: 360,
      note: '示例卡片 · V2Ray / Xray 订阅',
      isDemo: true,
      usage: {
        upload: Math.round(1.98 * GB),
        download: Math.round(7.2 * GB),
        total: Math.round(200.0 * GB),
        expire: 0,
      },
      cacheInfo: {
        hasCache: true,
        updatedAt: now,
        size: 19400,
        contentType: 'text/plain; charset=utf-8',
        nodeCount: 16,
        profileUpdateInterval: '24',
      },
      lastSync: {
        status: 'ok',
        at: now,
        error: null,
      },
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function normalizeSubscriptionRecord(item) {
  const subType = VALID_SUB_TYPES.has(item.subType) ? item.subType : 'universal';
  const userAgent = (item.userAgent || item.clashUserAgent || DEFAULT_UA).trim();
  const autoRefreshEnabled = item.autoRefreshEnabled !== false;
  const refreshIntervalMinutes = clampIntervalMinutes(item.refreshIntervalMinutes);
  const cacheInfo = {
    hasCache: Boolean(item.cacheInfo?.hasCache),
    updatedAt: item.cacheInfo?.updatedAt || null,
    size: item.cacheInfo?.size || 0,
    contentType: item.cacheInfo?.contentType || null,
    nodeCount: item.cacheInfo?.nodeCount ?? null,
    profileUpdateInterval: item.cacheInfo?.profileUpdateInterval || '24',
  };

  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    url: item.url,
    website: item.website || '',
    subType,
    userAgent,
    useFetchProxy: Boolean(item.useFetchProxy),
    customProxyUrl: (item.customProxyUrl || '').trim(),
    autoRefreshEnabled,
    refreshIntervalMinutes,
    note: item.note || '',
    isDemo: Boolean(item.isDemo),
    usage: item.usage || null,
    cacheInfo,
    lastSync: item.lastSync || { status: 'idle', at: null, error: null },
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString(),
  };
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function generateSlug(name) {
  const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const asciiPrefix = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);
  return asciiPrefix ? `${asciiPrefix}-${randomPart.slice(0, 6)}` : `sub-${randomPart}`;
}

function sanitizeSlug(raw) {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeWebsite(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isValidHttpUrl(candidate) ? candidate : '';
}

function payloadKey(subId) {
  return `${PAYLOAD_PREFIX}${subId}`;
}

export function parseUserinfoHeader(headerValue) {
  if (!headerValue) return null;
  const result = { upload: 0, download: 0, total: 0, expire: 0 };
  let matched = false;
  for (const part of headerValue.split(';')) {
    const [rawKey, rawVal] = part.split('=');
    if (!rawKey || rawVal === undefined) continue;
    const key = rawKey.trim().toLowerCase();
    const num = Number(rawVal.trim());
    if (!Number.isFinite(num)) continue;
    if (key in result) {
      result[key] = Math.max(0, Math.floor(num));
      matched = true;
    }
  }
  return matched ? result : null;
}

function formatUserinfoHeader(usage) {
  if (!usage || !usage.total) return null;
  const parts = [
    `upload=${Math.floor(usage.upload || 0)}`,
    `download=${Math.floor(usage.download || 0)}`,
    `total=${Math.floor(usage.total || 0)}`,
  ];
  if (usage.expire && usage.expire > 0) {
    parts.push(`expire=${Math.floor(usage.expire)}`);
  }
  return parts.join('; ');
}

function estimateNodeCount(body) {
  if (!body || typeof body !== 'string') return null;
  const trimmed = body.trim();
  if (!trimmed) return 0;

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed.outbounds)) {
        const proxyTypes = new Set([
          'shadowsocks',
          'vmess',
          'vless',
          'trojan',
          'hysteria',
          'hysteria2',
          'tuic',
          'wireguard',
          'socks',
          'http',
          'anytls',
        ]);
        const count = parsed.outbounds.filter((o) => proxyTypes.has(o?.type)).length;
        if (count > 0) return count;
      }
    } catch {
      // Not valid JSON
    }
  }

  if (/^proxies\s*:/m.test(trimmed)) {
    const proxiesSection = trimmed.split(/^proxies\s*:/m)[1] || '';
    const nextTopKey = proxiesSection.search(/^\S+.*:/m);
    const block = nextTopKey > 0 ? proxiesSection.slice(0, nextTopKey) : proxiesSection;
    const matches = block.match(/^\s*-\s+\{?.*name\s*:/gm);
    if (matches) return matches.length;
  }

  const sectionMatch = trimmed.match(/^\[(Proxy|server_local)\]\s*$([\s\S]*?)(?=^\[|\Z)/im);
  if (sectionMatch) {
    const lines = sectionMatch[2]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith(';') && /=/.test(l));
    if (lines.length > 0) return lines.length;
  }

  const uriLines = trimmed
    .split(/\r?\n/)
    .filter((line) => /^(vmess|vless|trojan|ss|ssr|hysteria2?|tuic|anytls):\/\//i.test(line.trim()));
  if (uriLines.length > 0) return uriLines.length;

  if (/^[A-Za-z0-9+/=_-]{32,}$/.test(trimmed.replace(/\s+/g, ''))) {
    try {
      const decoded = atob(trimmed.replace(/-/g, '+').replace(/_/g, '/'));
      const decodedLines = decoded
        .split(/\r?\n/)
        .filter((line) => /^(vmess|vless|trojan|ss|ssr|hysteria2?|tuic|anytls):\/\//i.test(line.trim()));
      if (decodedLines.length > 0) return decodedLines.length;
    } catch {
      // Not valid base64
    }
  }

  return null;
}

function createDemoPayload(sub) {
  const now = new Date().toISOString();
  const userinfoHeader = formatUserinfoHeader(sub.usage);
  const ua = (sub.userAgent || '').toLowerCase();

  if (sub.subType === 'singbox' || ua.includes('sing-box')) {
    const body = JSON.stringify(
      {
        outbounds: [
          { type: 'shadowsocks', tag: `${sub.name} - 示例香港 01`, server: '127.0.0.1', server_port: 443 },
          { type: 'shadowsocks', tag: `${sub.name} - 示例日本 02`, server: '127.0.0.1', server_port: 443 },
        ],
      },
      null,
      2
    );
    return {
      body,
      contentType: 'application/json; charset=utf-8',
      userinfoHeader,
      contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(sub.name)}.json`,
      profileUpdateInterval: '24',
      profileWebPageUrl: sub.website || '',
      usage: sub.usage,
      nodeCount: sub.cacheInfo?.nodeCount || 2,
      fetchedAt: now,
    };
  }

  if (sub.subType === 'v2ray' || ua.includes('v2ray')) {
    const rawUris = [
      `ss://YWVzLTEyOC1nY206ZGVtbw==@127.0.0.1:443#${encodeURIComponent(`${sub.name} - 示例香港 01`)}`,
      `ss://YWVzLTEyOC1nY206ZGVtbw==@127.0.0.1:443#${encodeURIComponent(`${sub.name} - 示例日本 02`)}`,
    ].join('\n');
    return {
      body: btoa(rawUris),
      contentType: 'text/plain; charset=utf-8',
      userinfoHeader,
      contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(sub.name)}.txt`,
      profileUpdateInterval: '24',
      profileWebPageUrl: sub.website || '',
      usage: sub.usage,
      nodeCount: sub.cacheInfo?.nodeCount || 2,
      fetchedAt: now,
    };
  }

  const demoYaml = `# SubHub 示例订阅缓存: ${sub.name}\n# 拉取 UA: ${sub.userAgent || DEFAULT_UA}\nproxies:\n  - { name: "${sub.name} - 示例香港 01", type: ss, server: 127.0.0.1, port: 443, cipher: aes-128-gcm, password: demo }\n  - { name: "${sub.name} - 示例日本 02", type: ss, server: 127.0.0.1, port: 443, cipher: aes-128-gcm, password: demo }\n`;
  return {
    body: demoYaml,
    contentType: 'text/yaml; charset=utf-8',
    userinfoHeader,
    contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(sub.name)}.yaml`,
    profileUpdateInterval: '24',
    profileWebPageUrl: sub.website || '',
    usage: sub.usage,
    nodeCount: sub.cacheInfo?.nodeCount || 2,
    fetchedAt: now,
  };
}

async function getSubscriptions(kv) {
  const raw = await kv.get(INDEX_KEY, 'json');
  if (Array.isArray(raw)) {
    return raw.map(normalizeSubscriptionRecord);
  }
  const initialized = await kv.get(INIT_KEY);
  if (!initialized) {
    const seeds = createSeedSubscriptions();
    await kv.put(INDEX_KEY, JSON.stringify(seeds));
    await kv.put(INIT_KEY, '1');
    for (const seed of seeds) {
      const p = createDemoPayload(seed);
      await kv.put(payloadKey(seed.id), JSON.stringify(p));
    }
    return seeds;
  }
  return [];
}

async function saveSubscriptions(kv, subs) {
  await kv.put(INDEX_KEY, JSON.stringify(subs));
  await kv.put(INIT_KEY, '1');
}

async function fetchUpstreamWithUA(url, userAgent, proxyConfig = null) {
  if (!isValidHttpUrl(url)) {
    throw new Error('订阅链接格式无效，仅支持 http:// 或 https://');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    let res;
    const ua = userAgent || DEFAULT_UA;

    if (proxyConfig && proxyConfig.proxyUrl) {
      if (!isValidHttpUrl(proxyConfig.proxyUrl)) {
        throw new Error('VPS 拉取代理地址格式无效，必须以 http:// 或 https:// 开头');
      }
      res = await fetch(proxyConfig.proxyUrl, {
        method: 'POST',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Target-UA': ua,
          ...(proxyConfig.proxyKey ? { 'X-Relay-Key': proxyConfig.proxyKey } : {}),
        },
        body: JSON.stringify({ url, userAgent: ua }),
      });
    } else {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': ua,
          Accept: '*/*',
        },
      });
    }

    if (!res.ok) {
      const hint =
        res.status === 403 && !proxyConfig?.proxyUrl
          ? '（上游可能拦截了 Cloudflare 机房 IP，可开启「通过中转代理拉取」或手动导入缓存）'
          : '';
      throw new Error(`上游返回 HTTP ${res.status} ${res.statusText || ''}${hint}`.trim());
    }

    const body = await res.text();
    if (!body || body.trim().length === 0) {
      throw new Error('上游返回的订阅内容为空');
    }

    const userinfoHeader = res.headers.get('subscription-userinfo');
    const parsedUsage = parseUserinfoHeader(userinfoHeader);
    const contentType = res.headers.get('content-type') || 'text/plain; charset=utf-8';
    const contentDisposition = res.headers.get('content-disposition') || '';
    const profileUpdateInterval = res.headers.get('profile-update-interval') || '';
    const profileWebPageUrl = res.headers.get('profile-web-page-url') || '';
    const nodeCount = estimateNodeCount(body);

    return {
      body,
      contentType,
      userinfoHeader,
      contentDisposition,
      profileUpdateInterval,
      profileWebPageUrl,
      usage: parsedUsage,
      nodeCount,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('拉取官方订阅超时（超过 20 秒）');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function syncSingleSubscription(kv, subs, id, env = {}) {
  const idx = subs.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const sub = normalizeSubscriptionRecord(subs[idx]);
  const now = new Date().toISOString();
  const sec = getSecurityConfig(env);

  let proxyConfig = null;
  if (sub.useFetchProxy) {
    const proxyUrl = sub.customProxyUrl || sec.fetchProxyUrl;
    if (!proxyUrl) {
      const errMsg = '已开启中转代理拉取，但未配置代理地址（请在 Cloudflare Secrets 设置 FETCH_PROXY_URL 或在编辑订阅时填写自定义代理地址）';
      subs[idx] = {
        ...sub,
        lastSync: { status: 'error', at: now, error: errMsg },
        updatedAt: now,
      };
      return { ok: false, subscription: subs[idx], error: errMsg };
    }
    proxyConfig = {
      proxyUrl,
      proxyKey: sec.fetchProxyKey,
    };
  }

  try {
    const result = sub.isDemo
      ? createDemoPayload(sub)
      : await fetchUpstreamWithUA(sub.url, sub.userAgent || DEFAULT_UA, proxyConfig);

    const payloadRecord = {
      body: result.body,
      contentType: result.contentType,
      userinfoHeader: result.userinfoHeader,
      contentDisposition: result.contentDisposition,
      profileUpdateInterval: result.profileUpdateInterval,
      profileWebPageUrl: result.profileWebPageUrl,
      fetchedAt: result.fetchedAt,
      usedUserAgent: sub.userAgent || DEFAULT_UA,
    };

    await kv.put(payloadKey(sub.id), JSON.stringify(payloadRecord));

    const updated = {
      ...sub,
      website: sub.website || normalizeWebsite(result.profileWebPageUrl),
      usage: result.usage || sub.usage || null,
      cacheInfo: {
        hasCache: true,
        updatedAt: result.fetchedAt,
        size: textEncoder.encode(result.body).byteLength,
        contentType: result.contentType || 'text/plain; charset=utf-8',
        nodeCount: result.nodeCount,
        profileUpdateInterval: result.profileUpdateInterval || '24',
      },
      lastSync: {
        status: 'ok',
        at: now,
        error: null,
      },
      updatedAt: now,
    };

    subs[idx] = updated;
    return { ok: true, subscription: updated, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const updated = {
      ...sub,
      lastSync: {
        status: 'error',
        at: now,
        error: message,
      },
      updatedAt: now,
    };
    subs[idx] = updated;
    return { ok: false, subscription: updated, error: message };
  }
}

async function readCachedPayload(kv, sub) {
  let payload = await kv.get(payloadKey(sub.id), 'json');

  if (!payload) {
    payload =
      (await kv.get(`${PAYLOAD_PREFIX}${sub.id}:clash`, 'json')) ||
      (await kv.get(`${PAYLOAD_PREFIX}${sub.id}:v2ray`, 'json'));
  }

  if (!payload && sub.isDemo) {
    payload = createDemoPayload(sub);
    await kv.put(payloadKey(sub.id), JSON.stringify(payload));
  }

  return payload;
}

async function getNodeOverrides(kv) {
  const raw = await kv.get(NODES_OVERRIDES_KEY, 'json');
  return raw && typeof raw === 'object' ? raw : {};
}

async function saveNodeOverrides(kv, overrides) {
  await kv.put(NODES_OVERRIDES_KEY, JSON.stringify(overrides));
}

async function getCustomNodes(kv) {
  const raw = await kv.get(CUSTOM_NODES_KEY, 'json');
  return Array.isArray(raw) ? raw : [];
}

async function saveCustomNodes(kv, nodes) {
  await kv.put(CUSTOM_NODES_KEY, JSON.stringify(nodes));
}

async function getAggregations(kv) {
  const raw = await kv.get(AGGS_KEY, 'json');
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => ({
    id: item.id,
    slug: item.slug,
    name: item.name,
    targetFormat: TARGET_FORMATS.has(item.targetFormat) ? item.targetFormat : 'clash',
    sourceSubIds: Array.isArray(item.sourceSubIds) ? item.sourceSubIds : [],
    includeCustomNodes: Boolean(item.includeCustomNodes),
    prefixSourceName: item.prefixSourceName !== false,
    excludeKeywords: typeof item.excludeKeywords === 'string' ? item.excludeKeywords : '',
    grouping: normalizeGroupingConfig(item.grouping),
    note: item.note || '',
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString(),
  }));
}

async function saveAggregations(kv, aggs) {
  await kv.put(AGGS_KEY, JSON.stringify(aggs));
}

async function generateAggLinkToken(aggId, slug, subToken) {
  const sig = await hmacSign(subToken, `agg-link:${aggId}:${slug}`);
  return sig.slice(0, 24);
}

async function collectAllNodes(kv, subs) {
  const [overrides, customNodes] = await Promise.all([
    getNodeOverrides(kv),
    getCustomNodes(kv),
  ]);

  const all = [];
  for (const sub of subs) {
    const payload = await readCachedPayload(kv, sub);
    if (!payload || !payload.body) continue;
    const parsed = parseSubscriptionNodes(payload.body, sub.id, sub.name);
    for (const node of parsed) {
      const ov = overrides[node.uid] || {};
      const customName = typeof ov.customName === 'string' ? ov.customName.trim() : '';
      all.push({
        ...node,
        originalName: node.name,
        customName,
        name: customName || node.name,
        enabled: ov.enabled !== false,
        isCustom: false,
      });
    }
  }

  for (const cNode of customNodes) {
    const ov = overrides[cNode.uid] || {};
    const customName = typeof ov.customName === 'string' ? ov.customName.trim() : '';
    all.push({
      ...cNode,
      sourceSubId: 'custom',
      sourceSubName: '手动节点',
      originalName: cNode.name,
      customName,
      name: customName || cNode.name,
      enabled: ov.enabled !== false,
      isCustom: true,
    });
  }

  return all;
}

function filterNodesForAggregation(allNodes, agg) {
  const allowedSubIds = new Set(agg.sourceSubIds || []);
  let excludeRegex = null;
  if (agg.excludeKeywords && agg.excludeKeywords.trim()) {
    try {
      excludeRegex = new RegExp(agg.excludeKeywords.trim(), 'i');
    } catch {
      const escaped = agg.excludeKeywords
        .split(/[|,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      if (escaped.length > 0) {
        excludeRegex = new RegExp(escaped.join('|'), 'i');
      }
    }
  }

  const matched = [];
  for (const node of allNodes) {
    if (!node.enabled) continue;
    if (node.isCustom) {
      if (!agg.includeCustomNodes) continue;
    } else if (!allowedSubIds.has(node.sourceSubId)) {
      continue;
    }
    if (excludeRegex && excludeRegex.test(node.name)) {
      continue;
    }
    const finalName =
      agg.prefixSourceName && !node.isCustom
        ? `[${node.sourceSubName}] ${node.name}`
        : node.name;
    matched.push({ ...node, name: finalName });
  }
  return matched;
}

function computeCombinedUsage(subs, sourceSubIds) {
  const idSet = new Set(sourceSubIds || []);
  let upload = 0;
  let download = 0;
  let total = 0;
  let minExpire = 0;

  for (const sub of subs) {
    if (!idSet.has(sub.id) || !sub.usage) continue;
    upload += sub.usage.upload || 0;
    download += sub.usage.download || 0;
    total += sub.usage.total || 0;
    if (sub.usage.expire && sub.usage.expire > 0) {
      minExpire = minExpire === 0 ? sub.usage.expire : Math.min(minExpire, sub.usage.expire);
    }
  }

  return total > 0 ? { upload, download, total, expire: minExpire } : null;
}

async function enrichAggregations(aggs, subs, allNodes, sec) {
  const subMap = new Map(subs.map((s) => [s.id, s]));
  return Promise.all(
    aggs.map(async (agg) => {
      const matched = filterNodesForAggregation(allNodes, agg);
      const sourceNames = (agg.sourceSubIds || [])
        .map((id) => subMap.get(id)?.name)
        .filter(Boolean);
      const combinedUsage = computeCombinedUsage(subs, agg.sourceSubIds);

      let aggPath = `/agg/${encodeURIComponent(agg.slug)}`;
      let encrypted = false;
      if (sec.subTokenEnabled && sec.subToken) {
        const tok = await generateAggLinkToken(agg.id, agg.slug, sec.subToken);
        aggPath = `/agg/${encodeURIComponent(agg.slug)}/${tok}`;
        encrypted = true;
      }

      return {
        ...agg,
        encrypted,
        aggPath,
        activeNodeCount: matched.length,
        sourceNames,
        combinedUsage,
      };
    })
  );
}

async function handleAggregatedSubRequest(request, env, aggPathTail) {
  const kv = env.SUB_KV;
  if (!kv) {
    return new Response('KV namespace SUB_KV is not bound.', { status: 500 });
  }

  const sec = getSecurityConfig(env);
  const aggs = await getAggregations(kv);

  const segments = aggPathTail.split('/').filter(Boolean);
  const slugOrId = segments[0] ? decodeURIComponent(segments[0]) : '';
  const pathToken = segments[1] ? decodeURIComponent(segments[1]).trim() : '';

  if (!slugOrId || segments.length > 2) {
    return new Response('Invalid aggregation path', { status: 400 });
  }

  const agg = aggs.find((a) => a.slug === slugOrId || a.id === slugOrId) || null;
  if (!agg) {
    return new Response(
      sec.subTokenEnabled ? 'Access denied: invalid aggregation link.' : 'Aggregation not found',
      { status: sec.subTokenEnabled ? 403 : 404 }
    );
  }

  if (sec.subTokenEnabled && sec.subToken) {
    const expectedToken = await generateAggLinkToken(agg.id, agg.slug, sec.subToken);
    if (!pathToken || !timingSafeEqualStr(pathToken, expectedToken)) {
      return new Response('Access denied: invalid or missing aggregation token.', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }

  const subs = await getSubscriptions(kv);
  const allNodes = await collectAllNodes(kv, subs);
  const matchedNodes = filterNodesForAggregation(allNodes, agg);
  const converted = convertNodesToFormat(matchedNodes, agg.targetFormat, {
    grouping: agg.grouping,
    profileName: agg.name,
  });

  const combinedUsage = computeCombinedUsage(subs, agg.sourceSubIds);
  const userinfo = formatUserinfoHeader(combinedUsage);

  const headers = new Headers();
  headers.set('Content-Type', converted.contentType);
  headers.set('Cache-Control', 'no-store');
  headers.set('X-SubHub-Source', 'aggregated-cache');
  headers.set('X-SubHub-TargetFormat', agg.targetFormat);
  headers.set('X-SubHub-NodeCount', String(converted.convertedCount));
  headers.set('X-SubHub-Encrypted', sec.subTokenEnabled ? '1' : '0');
  headers.set(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(agg.name || agg.slug)}.${converted.extension}`
  );
  if (userinfo) {
    headers.set('Subscription-Userinfo', userinfo);
  }

  return new Response(converted.body, { status: 200, headers });
}

async function handleIndirectSubRequest(request, env, subPathTail) {
  const kv = env.SUB_KV;
  if (!kv) {
    return new Response('KV namespace SUB_KV is not bound.', { status: 500 });
  }

  const sec = getSecurityConfig(env);
  const subs = await getSubscriptions(kv);

  // Supported path formats:
  // - /sub/<slug>/<derived-token> (required when SUB_TOKEN is set in Cloudflare Secrets)
  // - /sub/<slug> (only allowed when SUB_TOKEN is not set)
  const segments = subPathTail.split('/').filter(Boolean);
  const slugOrId = segments[0] ? decodeURIComponent(segments[0]) : '';
  const pathToken = segments[1] ? decodeURIComponent(segments[1]).trim() : '';

  if (!slugOrId || segments.length > 2) {
    return new Response('Invalid subscription path', { status: 400 });
  }

  const sub = subs.find((s) => s.slug === slugOrId || s.id === slugOrId) || null;
  if (!sub) {
    return new Response(
      sec.subTokenEnabled ? 'Access denied: invalid subscription link.' : 'Subscription not found',
      { status: sec.subTokenEnabled ? 403 : 404 }
    );
  }

  if (sec.subTokenEnabled && sec.subToken) {
    const expectedLinkToken = await generateLinkToken(sub.id, sub.slug, sec.subToken);
    if (!pathToken || !timingSafeEqualStr(pathToken, expectedLinkToken)) {
      return new Response(
        'Access denied: invalid or missing subscription token.',
        { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
      );
    }
  }

  // STRICT CACHE-ONLY: Never live-proxy/pass-through upstream on client pull
  const payload = await readCachedPayload(kv, sub);
  if (!payload || !payload.body) {
    return new Response(
      '暂无可用缓存，请先在订阅管理面板点击刷新按钮拉取官方订阅后再试。',
      {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      }
    );
  }

  const headers = new Headers();
  headers.set('Content-Type', payload.contentType || 'text/plain; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-SubHub-Source', 'cache-only');
  headers.set('X-SubHub-SubType', sub.subType);
  headers.set('X-SubHub-Encrypted', sec.subTokenEnabled ? '1' : '0');
  if (payload.fetchedAt) {
    headers.set('X-SubHub-Cached-At', payload.fetchedAt);
  }

  const userinfo = payload.userinfoHeader || formatUserinfoHeader(sub.usage);
  if (userinfo) {
    headers.set('Subscription-Userinfo', userinfo);
  }

  if (payload.contentDisposition) {
    headers.set('Content-Disposition', payload.contentDisposition);
  } else {
    headers.set(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(sub.name || sub.slug)}`
    );
  }

  if (payload.profileUpdateInterval) {
    headers.set('Profile-Update-Interval', payload.profileUpdateInterval);
  }
  if (payload.profileWebPageUrl || sub.website) {
    headers.set('Profile-Web-Page-Url', payload.profileWebPageUrl || sub.website);
  }

  return new Response(payload.body, { status: 200, headers });
}

async function runScheduledAutoRefresh(env) {
  const kv = env.SUB_KV;
  if (!kv) return { ran: false, reason: 'no-kv' };

  const nowMs = Date.now();
  const subs = await getSubscriptions(kv);

  let refreshedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;

  for (const sub of subs) {
    if (!sub.autoRefreshEnabled || sub.isDemo) {
      skippedCount += 1;
      continue;
    }
    const intervalMs = clampIntervalMinutes(sub.refreshIntervalMinutes) * 60 * 1000;
    const lastTs = sub.lastSync?.at ? new Date(sub.lastSync.at).getTime() : 0;
    if (lastTs && nowMs - lastTs < intervalMs) {
      skippedCount += 1;
      continue;
    }
    const res = await syncSingleSubscription(kv, subs, sub.id, env);
    if (res?.ok) {
      refreshedCount += 1;
    } else {
      failedCount += 1;
    }
  }

  if (refreshedCount > 0 || failedCount > 0) {
    await saveSubscriptions(kv, subs);
  }

  return { ran: true, refreshedCount, failedCount, skippedCount };
}

function buildPublicSecurityStatus(sec) {
  return {
    passwordEnabled: sec.passwordEnabled,
    subTokenEnabled: sec.subTokenEnabled,
    adminPathEnabled: sec.adminPathEnabled,
    fetchProxyEnabled: sec.fetchProxyEnabled,
  };
}

async function handleApiRequest(request, env, pathname) {
  const kv = env.SUB_KV;
  if (!kv) {
    return jsonResponse(
      { error: '未绑定 Cloudflare KV 命名空间 (SUB_KV)，请在 wrangler.jsonc 或控制台绑定。' },
      500
    );
  }

  const sec = getSecurityConfig(env);

  if (pathname === '/api/health' && request.method === 'GET') {
    return jsonResponse({
      ok: true,
      runtime: typeof caches !== 'undefined' ? 'cloudflare-workers' : 'local-dev',
      authRequired: sec.passwordEnabled,
      linkEncryptionEnabled: sec.subTokenEnabled,
      adminPathEnabled: sec.adminPathEnabled,
    });
  }

  // POST /api/auth/login
  if (pathname === '/api/auth/login' && request.method === 'POST') {
    if (!sec.passwordEnabled) {
      return jsonResponse({ ok: true, token: '' });
    }
    const body = await request.json().catch(() => null);
    const password = typeof body?.password === 'string' ? body.password : '';
    const valid = verifyPasswordInput(sec, password);
    if (!valid) {
      return jsonResponse({ error: '访问密码不正确，请重试', code: 'INVALID_PASSWORD' }, 401);
    }
    const sessionToken = await createSessionToken(sec);
    return jsonResponse({ ok: true, token: sessionToken });
  }

  // All remaining /api/* endpoints require auth when ADMIN_PASSWORD is set in Cloudflare Secrets
  const authorized = await verifyRequestAuth(request, sec);
  if (!authorized) {
    return jsonResponse({ error: '需要输入网站访问密码', code: 'UNAUTHORIZED' }, 401);
  }

  if (pathname === '/api/subscriptions' && request.method === 'GET') {
    const subs = await attachEncryptedPaths(await getSubscriptions(kv), sec);
    return jsonResponse({
      subscriptions: subs,
      security: buildPublicSecurityStatus(sec),
    });
  }

  if (pathname === '/api/subscriptions' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    if (!body || !body.name?.trim() || !body.url?.trim()) {
      return jsonResponse({ error: '请填写订阅名称和官方订阅链接' }, 400);
    }
    if (!isValidHttpUrl(body.url.trim())) {
      return jsonResponse({ error: '官方订阅链接必须以 http:// 或 https:// 开头' }, 400);
    }

    const subs = await getSubscriptions(kv);
    let slug = sanitizeSlug(body.slug) || generateSlug(body.name);
    if (subs.some((s) => s.slug === slug)) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const subType = VALID_SUB_TYPES.has(body.subType) ? body.subType : 'universal';
    const userAgent = (body.userAgent || DEFAULT_UA).trim() || DEFAULT_UA;
    const refreshIntervalMinutes = clampIntervalMinutes(body.refreshIntervalMinutes);
    const now = new Date().toISOString();
    const newSub = {
      id: crypto.randomUUID(),
      slug,
      name: body.name.trim(),
      url: body.url.trim(),
      website: normalizeWebsite(body.website),
      subType,
      userAgent,
      useFetchProxy: Boolean(body.useFetchProxy),
      customProxyUrl: (body.customProxyUrl || '').trim(),
      autoRefreshEnabled: body.autoRefreshEnabled !== false,
      refreshIntervalMinutes,
      note: (body.note || '').trim(),
      isDemo: false,
      usage: null,
      cacheInfo: {
        hasCache: false,
        updatedAt: null,
        size: 0,
        contentType: null,
        nodeCount: null,
        profileUpdateInterval: '24',
      },
      lastSync: {
        status: 'idle',
        at: null,
        error: null,
      },
      createdAt: now,
      updatedAt: now,
    };

    subs.unshift(newSub);

    let syncResult = null;
    if (body.autoSync !== false) {
      syncResult = await syncSingleSubscription(kv, subs, newSub.id, env);
    }
    await saveSubscriptions(kv, subs);

    const [enriched] = await attachEncryptedPaths([syncResult?.subscription || newSub], sec);
    return jsonResponse(
      {
        subscription: enriched,
        syncError: syncResult && !syncResult.ok ? syncResult.error : null,
      },
      201
    );
  }

  if (pathname === '/api/subscriptions/refresh-all' && request.method === 'POST') {
    const subs = await getSubscriptions(kv);
    const results = [];
    for (const sub of subs) {
      const res = await syncSingleSubscription(kv, subs, sub.id, env);
      results.push({ id: sub.id, ok: Boolean(res?.ok), error: res?.error || null });
    }
    await saveSubscriptions(kv, subs);
    const enrichedSubs = await attachEncryptedPaths(subs, sec);
    return jsonResponse({ subscriptions: enrichedSubs, results });
  }

  const itemMatch = pathname.match(/^\/api\/subscriptions\/([^/]+)(?:\/(refresh|preview|cache))?$/);
  if (itemMatch) {
    const id = decodeURIComponent(itemMatch[1]);
    const action = itemMatch[2];
    const subs = await getSubscriptions(kv);
    const idx = subs.findIndex((s) => s.id === id);

    if (idx === -1) {
      return jsonResponse({ error: '未找到该订阅' }, 404);
    }

    if (action === 'refresh' && request.method === 'POST') {
      const res = await syncSingleSubscription(kv, subs, id, env);
      await saveSubscriptions(kv, subs);
      const [enriched] = await attachEncryptedPaths([res.subscription], sec);
      return jsonResponse({
        ok: res.ok,
        subscription: enriched,
        error: res.error || null,
      });
    }

    // PUT /api/subscriptions/:id/cache — Manual cache import fallback
    if (action === 'cache' && request.method === 'PUT') {
      const body = await request.json().catch(() => null);
      const content = typeof body?.content === 'string' ? body.content.trim() : '';
      if (!content) {
        return jsonResponse({ error: '请粘贴或上传有效的订阅内容' }, 400);
      }
      const now = new Date().toISOString();
      const current = subs[idx];
      const nodeCount = estimateNodeCount(content);
      const contentType = content.startsWith('{')
        ? 'application/json; charset=utf-8'
        : /^proxies\s*:/m.test(content)
          ? 'text/yaml; charset=utf-8'
          : 'text/plain; charset=utf-8';

      const payloadRecord = {
        body: content,
        contentType,
        userinfoHeader: formatUserinfoHeader(current.usage),
        contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(current.name || current.slug)}`,
        profileUpdateInterval: '24',
        profileWebPageUrl: current.website || '',
        fetchedAt: now,
        usedUserAgent: 'manual-import',
      };

      await kv.put(payloadKey(current.id), JSON.stringify(payloadRecord));

      const updated = {
        ...current,
        isDemo: false,
        cacheInfo: {
          hasCache: true,
          updatedAt: now,
          size: textEncoder.encode(content).byteLength,
          contentType,
          nodeCount,
          profileUpdateInterval: '24',
        },
        lastSync: {
          status: 'ok',
          at: now,
          error: null,
        },
        updatedAt: now,
      };

      subs[idx] = updated;
      await saveSubscriptions(kv, subs);
      const [enriched] = await attachEncryptedPaths([updated], sec);
      return jsonResponse({ ok: true, subscription: enriched });
    }

    if (action === 'preview' && request.method === 'GET') {
      const sub = subs[idx];
      const payload = await readCachedPayload(kv, sub);
      if (!payload) {
        return jsonResponse({
          hasCache: false,
          preview: '',
          fetchedAt: null,
        });
      }
      const lines = (payload.body || '').split(/\r?\n/);
      const previewText = lines.slice(0, 80).join('\n');
      return jsonResponse({
        hasCache: true,
        preview: previewText,
        totalLines: lines.length,
        truncated: lines.length > 80,
        fetchedAt: payload.fetchedAt,
        contentType: payload.contentType,
        usedUserAgent: payload.usedUserAgent || sub.userAgent,
        userinfoHeader: payload.userinfoHeader,
      });
    }

    if (!action && request.method === 'PUT') {
      const body = await request.json().catch(() => null);
      if (!body) return jsonResponse({ error: '无效的请求体' }, 400);

      const current = subs[idx];
      const nextUrl = body.url !== undefined ? body.url.trim() : current.url;
      if (!isValidHttpUrl(nextUrl)) {
        return jsonResponse({ error: '官方订阅链接必须以 http:// 或 https:// 开头' }, 400);
      }

      let nextSlug = current.slug;
      if (body.slug !== undefined && body.slug.trim()) {
        const cleaned = sanitizeSlug(body.slug);
        if (!cleaned) {
          return jsonResponse({ error: '中转路径别名仅支持字母、数字、连字符和下划线' }, 400);
        }
        if (subs.some((s) => s.id !== id && s.slug === cleaned)) {
          return jsonResponse({ error: '该中转路径别名已被其他订阅占用' }, 409);
        }
        nextSlug = cleaned;
      }

      const nextSubType =
        body.subType !== undefined && VALID_SUB_TYPES.has(body.subType)
          ? body.subType
          : current.subType;
      const nextUserAgent =
        body.userAgent !== undefined
          ? body.userAgent.trim() || DEFAULT_UA
          : current.userAgent;
      const nextInterval =
        body.refreshIntervalMinutes !== undefined
          ? clampIntervalMinutes(body.refreshIntervalMinutes)
          : current.refreshIntervalMinutes;
      const urlChanged = nextUrl !== current.url;

      const updated = {
        ...current,
        name: body.name !== undefined ? body.name.trim() || current.name : current.name,
        url: nextUrl,
        website: body.website !== undefined ? normalizeWebsite(body.website) : current.website,
        slug: nextSlug,
        subType: nextSubType,
        userAgent: nextUserAgent,
        useFetchProxy:
          body.useFetchProxy !== undefined ? Boolean(body.useFetchProxy) : current.useFetchProxy,
        customProxyUrl:
          body.customProxyUrl !== undefined
            ? String(body.customProxyUrl || '').trim()
            : current.customProxyUrl,
        autoRefreshEnabled:
          body.autoRefreshEnabled !== undefined
            ? Boolean(body.autoRefreshEnabled)
            : current.autoRefreshEnabled,
        refreshIntervalMinutes: nextInterval,
        note: body.note !== undefined ? body.note.trim() : current.note,
        isDemo: urlChanged ? false : current.isDemo,
        updatedAt: new Date().toISOString(),
      };

      subs[idx] = updated;
      await saveSubscriptions(kv, subs);
      const [enriched] = await attachEncryptedPaths([updated], sec);
      return jsonResponse({ subscription: enriched });
    }

    if (!action && request.method === 'DELETE') {
      subs.splice(idx, 1);
      await kv.delete(payloadKey(id));
      await kv.delete(`${PAYLOAD_PREFIX}${id}:clash`);
      await kv.delete(`${PAYLOAD_PREFIX}${id}:v2ray`);
      await saveSubscriptions(kv, subs);
      return jsonResponse({ ok: true });
    }
  }

  // ==========================================================================
  // Node Management & Conversion APIs (/api/nodes/*)
  // ==========================================================================

  if (pathname === '/api/nodes' && request.method === 'GET') {
    const subs = await getSubscriptions(kv);
    const nodes = await collectAllNodes(kv, subs);
    const protocolCounts = {};
    let enabledCount = 0;
    for (const n of nodes) {
      if (n.enabled) enabledCount += 1;
      protocolCounts[n.protocol] = (protocolCounts[n.protocol] || 0) + 1;
    }
    return jsonResponse({
      nodes,
      summary: {
        total: nodes.length,
        enabled: enabledCount,
        disabled: nodes.length - enabledCount,
        protocols: protocolCounts,
      },
    });
  }

  if (pathname === '/api/nodes/overrides' && request.method === 'PUT') {
    const body = await request.json().catch(() => null);
    const updates = Array.isArray(body?.updates) ? body.updates : [];
    if (updates.length === 0) {
      return jsonResponse({ error: '缺少节点更新内容' }, 400);
    }
    const overrides = await getNodeOverrides(kv);
    for (const u of updates) {
      if (!u?.uid) continue;
      const cur = overrides[u.uid] || {};
      const next = { ...cur };
      if (u.enabled !== undefined) next.enabled = Boolean(u.enabled);
      if (u.customName !== undefined) {
        const trimmed = String(u.customName || '').trim();
        if (trimmed) next.customName = trimmed;
        else delete next.customName;
      }
      if (next.enabled === true && !next.customName) {
        delete overrides[u.uid];
      } else {
        overrides[u.uid] = next;
      }
    }
    await saveNodeOverrides(kv, overrides);
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/nodes/custom' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const rawText = typeof body?.uris === 'string' ? body.uris.trim() : '';
    if (!rawText) {
      return jsonResponse({ error: '请粘贴至少一条有效节点链接（支持 ss/vmess/vless/trojan/hy2/tuic 或 YAML/JSON）' }, 400);
    }
    const parsed = parseSubscriptionNodes(rawText, 'custom', '手动节点');
    if (parsed.length === 0) {
      return jsonResponse({ error: '未能解析出有效节点，请检查节点格式' }, 400);
    }
    const existing = await getCustomNodes(kv);
    const existingUids = new Set(existing.map((n) => n.uid));
    const added = [];
    for (const node of parsed) {
      let uid = node.uid;
      while (existingUids.has(uid)) {
        uid = `custom::${crypto.randomUUID().slice(0, 8)}`;
      }
      existingUids.add(uid);
      const item = { ...node, uid, isCustom: true };
      existing.unshift(item);
      added.push(item);
    }
    await saveCustomNodes(kv, existing);
    return jsonResponse({ ok: true, addedCount: added.length, nodes: added }, 201);
  }

  const customDelMatch = pathname.match(/^\/api\/nodes\/custom\/([^/]+)$/);
  if (customDelMatch && request.method === 'DELETE') {
    const uid = decodeURIComponent(customDelMatch[1]);
    const existing = await getCustomNodes(kv);
    const next = existing.filter((n) => n.uid !== uid);
    await saveCustomNodes(kv, next);
    const overrides = await getNodeOverrides(kv);
    if (overrides[uid]) {
      delete overrides[uid];
      await saveNodeOverrides(kv, overrides);
    }
    return jsonResponse({ ok: true });
  }

  if (pathname === '/api/nodes/convert' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const targetFormat = TARGET_FORMATS.has(body?.targetFormat) ? body.targetFormat : 'clash';
    let targetNodes = [];

    if (typeof body?.rawText === 'string' && body.rawText.trim()) {
      targetNodes = parseSubscriptionNodes(body.rawText.trim(), 'convert', '临时输入');
    } else {
      const subs = await getSubscriptions(kv);
      const allNodes = await collectAllNodes(kv, subs);
      const uidSet = Array.isArray(body?.uids) && body.uids.length > 0 ? new Set(body.uids) : null;
      targetNodes = allNodes.filter((n) => (uidSet ? uidSet.has(n.uid) : n.enabled));
      if (body?.prefixSourceName) {
        targetNodes = targetNodes.map((n) => ({
          ...n,
          name: n.isCustom ? n.name : `[${n.sourceSubName}] ${n.name}`,
        }));
      }
    }

    if (targetNodes.length === 0) {
      return jsonResponse({ error: '没有可转换的节点' }, 400);
    }

    const result = convertNodesToFormat(targetNodes, targetFormat, {
      profileName: body?.profileName || 'SubHub-Converted',
    });
    return jsonResponse(result);
  }

  // ==========================================================================
  // Aggregated Subscriptions APIs (/api/aggregations/*)
  // ==========================================================================

  if (pathname === '/api/aggregations' && request.method === 'GET') {
    const [subs, aggs] = await Promise.all([getSubscriptions(kv), getAggregations(kv)]);
    const allNodes = await collectAllNodes(kv, subs);
    const enriched = await enrichAggregations(aggs, subs, allNodes, sec);
    return jsonResponse({ aggregations: enriched });
  }

  if (pathname === '/api/aggregations' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    if (!body || !body.name?.trim()) {
      return jsonResponse({ error: '请填写聚合订阅名称' }, 400);
    }
    const sourceSubIds = Array.isArray(body.sourceSubIds) ? body.sourceSubIds.filter(Boolean) : [];
    const includeCustomNodes = Boolean(body.includeCustomNodes);
    if (sourceSubIds.length === 0 && !includeCustomNodes) {
      return jsonResponse({ error: '请至少选择一个来源订阅或开启包含手动节点' }, 400);
    }

    const aggs = await getAggregations(kv);
    let slug = sanitizeSlug(body.slug) || generateSlug(body.name);
    if (aggs.some((a) => a.slug === slug)) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const now = new Date().toISOString();
    const newAgg = {
      id: crypto.randomUUID(),
      slug,
      name: body.name.trim(),
      targetFormat: TARGET_FORMATS.has(body.targetFormat) ? body.targetFormat : 'clash',
      sourceSubIds,
      includeCustomNodes,
      prefixSourceName: body.prefixSourceName !== false,
      excludeKeywords: typeof body.excludeKeywords === 'string' ? body.excludeKeywords.trim() : '',
      grouping: normalizeGroupingConfig(body.grouping),
      note: (body.note || '').trim(),
      createdAt: now,
      updatedAt: now,
    };

    aggs.unshift(newAgg);
    await saveAggregations(kv, aggs);

    const subs = await getSubscriptions(kv);
    const allNodes = await collectAllNodes(kv, subs);
    const [enriched] = await enrichAggregations([newAgg], subs, allNodes, sec);
    return jsonResponse({ aggregation: enriched }, 201);
  }

  const aggMatch = pathname.match(/^\/api\/aggregations\/([^/]+)(?:\/(preview))?$/);
  if (aggMatch) {
    const id = decodeURIComponent(aggMatch[1]);
    const action = aggMatch[2];
    const aggs = await getAggregations(kv);
    const idx = aggs.findIndex((a) => a.id === id);
    if (idx === -1) {
      return jsonResponse({ error: '未找到该聚合订阅' }, 404);
    }

    if (action === 'preview' && request.method === 'GET') {
      const subs = await getSubscriptions(kv);
      const allNodes = await collectAllNodes(kv, subs);
      const matched = filterNodesForAggregation(allNodes, aggs[idx]);
      const converted = convertNodesToFormat(matched, aggs[idx].targetFormat, {
        grouping: aggs[idx].grouping,
        profileName: aggs[idx].name,
      });
      const lines = converted.body.split(/\r?\n/);
      return jsonResponse({
        preview: lines.slice(0, 120).join('\n'),
        totalLines: lines.length,
        truncated: lines.length > 120,
        convertedCount: converted.convertedCount,
        groupCount: converted.groupCount || 0,
        contentType: converted.contentType,
        targetFormat: aggs[idx].targetFormat,
      });
    }

    if (!action && request.method === 'PUT') {
      const body = await request.json().catch(() => null);
      if (!body) return jsonResponse({ error: '无效的请求体' }, 400);
      const current = aggs[idx];

      let nextSlug = current.slug;
      if (body.slug !== undefined && body.slug.trim()) {
        const cleaned = sanitizeSlug(body.slug);
        if (!cleaned) {
          return jsonResponse({ error: '聚合路径别名仅支持字母、数字、连字符和下划线' }, 400);
        }
        if (aggs.some((a) => a.id !== id && a.slug === cleaned)) {
          return jsonResponse({ error: '该聚合路径别名已被占用' }, 409);
        }
        nextSlug = cleaned;
      }

      const nextSources = Array.isArray(body.sourceSubIds)
        ? body.sourceSubIds.filter(Boolean)
        : current.sourceSubIds;
      const nextIncludeCustom =
        body.includeCustomNodes !== undefined
          ? Boolean(body.includeCustomNodes)
          : current.includeCustomNodes;

      if (nextSources.length === 0 && !nextIncludeCustom) {
        return jsonResponse({ error: '请至少选择一个来源订阅或开启包含手动节点' }, 400);
      }

      const updated = {
        ...current,
        name: body.name !== undefined ? body.name.trim() || current.name : current.name,
        slug: nextSlug,
        targetFormat:
          body.targetFormat !== undefined && TARGET_FORMATS.has(body.targetFormat)
            ? body.targetFormat
            : current.targetFormat,
        sourceSubIds: nextSources,
        includeCustomNodes: nextIncludeCustom,
        prefixSourceName:
          body.prefixSourceName !== undefined
            ? Boolean(body.prefixSourceName)
            : current.prefixSourceName,
        excludeKeywords:
          body.excludeKeywords !== undefined
            ? String(body.excludeKeywords || '').trim()
            : current.excludeKeywords,
        grouping:
          body.grouping !== undefined
            ? normalizeGroupingConfig(body.grouping)
            : current.grouping,
        note: body.note !== undefined ? body.note.trim() : current.note,
        updatedAt: new Date().toISOString(),
      };

      aggs[idx] = updated;
      await saveAggregations(kv, aggs);

      const subs = await getSubscriptions(kv);
      const allNodes = await collectAllNodes(kv, subs);
      const [enriched] = await enrichAggregations([updated], subs, allNodes, sec);
      return jsonResponse({ aggregation: enriched });
    }

    if (!action && request.method === 'DELETE') {
      aggs.splice(idx, 1);
      await saveAggregations(kv, aggs);
      return jsonResponse({ ok: true });
    }
  }

  return jsonResponse({ error: 'Not Found' }, 404);
}

function injectBaseIntoHtml(html, basePrefix) {
  if (!basePrefix) return html;
  const escapedBase = JSON.stringify(basePrefix);
  const rewritten = html
    .replace(/href="\/assets\//g, `href="${basePrefix}/assets/`)
    .replace(/src="\/assets\//g, `src="${basePrefix}/assets/`);
  const scriptTag = `<script>window.__SUBHUB_BASE__=${escapedBase};</script>`;
  if (rewritten.includes('</head>')) {
    return rewritten.replace('</head>', `  ${scriptTag}\n  </head>`);
  }
  return `${scriptTag}\n${rewritten}`;
}

function matchAdminPathPrefix(pathname, adminPath) {
  const encodedPrefix = '/' + adminPath.split('/').map(encodeURIComponent).join('/');
  let decodedPath = pathname;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    // keep raw pathname
  }
  const rawPrefix = '/' + adminPath;

  if (decodedPath === rawPrefix || decodedPath === `${rawPrefix}/`) {
    return { matched: true, basePrefix: encodedPrefix, innerPath: '/' };
  }
  if (decodedPath.startsWith(`${rawPrefix}/`)) {
    const rest = decodedPath.slice(rawPrefix.length);
    return { matched: true, basePrefix: encodedPrefix, innerPath: rest };
  }
  return { matched: false, basePrefix: '', innerPath: pathname };
}

async function servePanelAsset(request, env, innerPath, basePrefix) {
  if (env.ASSETS) {
    const assetUrl = new URL(request.url);
    assetUrl.pathname = innerPath;
    const assetReq = new Request(assetUrl.toString(), {
      method: request.method,
      headers: request.headers,
    });
    const res = await env.ASSETS.fetch(assetReq);
    const contentType = res.headers.get('content-type') || '';
    if (basePrefix && contentType.includes('text/html')) {
      const html = injectBaseIntoHtml(await res.text(), basePrefix);
      const headers = new Headers(res.headers);
      headers.delete('content-length');
      headers.set('Cache-Control', 'no-cache');
      return new Response(html, { status: res.status, headers });
    }
    return res;
  }

  return new Response('SubHub Worker is running.', { status: 200 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // Public subscription endpoints always stay at root /sub/* and /agg/*
    if (pathname.startsWith('/sub/')) {
      const tail = pathname.slice('/sub/'.length).replace(/\/+$/, '');
      if (!tail) {
        return new Response('Missing subscription path', { status: 400 });
      }
      return handleIndirectSubRequest(request, env, tail);
    }

    if (pathname.startsWith('/agg/')) {
      const tail = pathname.slice('/agg/'.length).replace(/\/+$/, '');
      if (!tail) {
        return new Response('Missing aggregation path', { status: 400 });
      }
      return handleAggregatedSubRequest(request, env, tail);
    }

    const sec = getSecurityConfig(env);

    // When ADMIN_PATH is set in Cloudflare Secrets, require /<ADMIN_PATH>/ prefix for UI, assets, and /api/*
    let innerPath = pathname;
    let basePrefix = '';
    if (sec.adminPathEnabled) {
      const match = matchAdminPathPrefix(pathname, sec.adminPath);
      if (!match.matched) {
        return new Response('404 Not Found', {
          status: 404,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
      innerPath = match.innerPath;
      basePrefix = match.basePrefix;
    }

    if (innerPath.startsWith('/api/')) {
      return handleApiRequest(request, env, innerPath);
    }

    return servePanelAsset(request, env, innerPath, basePrefix);
  },

  async scheduled(_event, env, ctx) {
    const task = runScheduledAutoRefresh(env);
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  },
};
