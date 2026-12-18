import { timingSafeEqual } from 'node:crypto';

const FORWARD_HEADERS = [
  'content-type',
  'subscription-userinfo',
  'content-disposition',
  'profile-update-interval',
  'profile-web-page-url',
];

function safeEqual(a, b) {
  const ab = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function isBlockedHost(hostname) {
  const h = (hostname || '').toLowerCase();
  if (!h || h === 'localhost' || h === '::1') return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  return false;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).send('Method Not Allowed');
  }

  const expectedKey = (process.env.RELAY_KEY || '').trim();
  if (!expectedKey) {
    return res
      .status(500)
      .send('RELAY_KEY is not configured in Vercel Environment Variables.');
  }

  const incomingKey = String(req.headers['x-relay-key'] || '').trim();
  if (!safeEqual(incomingKey, expectedKey)) {
    return res.status(403).send('Forbidden: invalid relay key');
  }

  let targetUrl = '';
  let targetUa = String(req.headers['x-target-ua'] || 'clash-verge/v2.0.3');
  let inspectMode = false;

  if (req.method === 'POST') {
    const body =
      typeof req.body === 'string'
        ? (() => {
            try {
              return JSON.parse(req.body);
            } catch {
              return {};
            }
          })()
        : req.body || {};
    targetUrl = String(body.url || '').trim();
    if (body.userAgent) targetUa = String(body.userAgent).trim();
    inspectMode = Boolean(body.inspect);
  } else {
    targetUrl = String(req.query?.url || '').trim();
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrl);
    if (parsedTarget.protocol !== 'http:' && parsedTarget.protocol !== 'https:') {
      throw new Error('bad protocol');
    }
    if (isBlockedHost(parsedTarget.hostname)) {
      throw new Error('blocked host');
    }
  } catch {
    return res.status(400).send('Invalid or blocked target url');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);

  try {
    const upstream = await fetch(parsedTarget.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': targetUa,
        Accept: '*/*',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });

    const buf = Buffer.from(await upstream.arrayBuffer());

    // Optional JSON diagnostics mode used by the built-in tester UI on `/`
    if (inspectMode) {
      return res.status(200).json({
        ok: upstream.ok,
        status: upstream.status,
        statusText: upstream.statusText,
        size: buf.byteLength,
        contentType: upstream.headers.get('content-type') || '',
        userinfo: upstream.headers.get('subscription-userinfo') || '',
        preview: buf.toString('utf8').split(/\r?\n/).slice(0, 12).join('\n'),
      });
    }

    for (const h of FORWARD_HEADERS) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }

    return res.status(upstream.status).send(buf);
  } catch (err) {
    if (err?.name === 'AbortError') {
      return res.status(504).send('Upstream fetch timed out (22s)');
    }
    return res.status(502).send(`Upstream fetch failed: ${err?.message || String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}
