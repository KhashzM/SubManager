#!/usr/bin/env node
// SubHub VPS 轻量拉取代理（Node.js 18+ 零依赖，无需 npm install）
// 启动示例：
//   RELAY_KEY="你的随机密钥" PORT=8080 node relay.mjs

import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const RELAY_KEY = (process.env.RELAY_KEY || '').trim();

if (!RELAY_KEY) {
  console.error('[ERROR] 请设置环境变量 RELAY_KEY，避免成为公开代理！');
  console.error('示例: RELAY_KEY="MySecretKey123" PORT=8080 node relay.mjs');
  process.exit(1);
}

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

const FORWARD_HEADERS = [
  'content-type',
  'subscription-userinfo',
  'content-disposition',
  'profile-update-interval',
  'profile-web-page-url',
];

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (reqUrl.pathname !== '/fetch') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const key = String(req.headers['x-relay-key'] || '').trim();
  if (!safeEqual(key, RELAY_KEY)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden: invalid relay key');
    return;
  }

  let targetUrl = reqUrl.searchParams.get('url') || '';
  let targetUa = String(req.headers['x-target-ua'] || 'clash-verge/v2.0.3');

  if (req.method === 'POST') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (body.url) targetUrl = String(body.url);
      if (body.userAgent) targetUa = String(body.userAgent);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Invalid JSON body');
      return;
    }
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
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Invalid or blocked target url');
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const upstream = await fetch(parsedTarget.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': targetUa,
        Accept: '*/*',
      },
    });

    const bodyBuf = Buffer.from(await upstream.arrayBuffer());
    const outHeaders = { 'Cache-Control': 'no-store' };
    for (const h of FORWARD_HEADERS) {
      const v = upstream.headers.get(h);
      if (v) outHeaders[h] = v;
    }
    res.writeHead(upstream.status, outHeaders);
    res.end(bodyBuf);
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Upstream fetch failed: ${err?.message || String(err)}`);
  } finally {
    clearTimeout(timer);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`SubHub VPS Relay listening on http://${HOST}:${PORT}/fetch`);
});
