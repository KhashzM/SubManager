// Universal Proxy Node Parser (Cloudflare Workers compatible, pure Web Standards)
// Supports: Clash/Mihomo YAML (flow & block), V2Ray/Base64 URI lists, Sing-box JSON, Surge/Loon/QuanX

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export function base64DecodeUtf8(input) {
  const cleaned = (input || '').trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  if (!cleaned) return '';
  const padded = cleaned + '==='.slice((cleaned.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return textDecoder.decode(bytes);
}

export function base64EncodeUtf8(str) {
  const bytes = textEncoder.encode(str || '');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function safeDecodeURIComponent(str) {
  if (!str) return '';
  try {
    return decodeURIComponent(str.replace(/\+/g, '%20'));
  } catch {
    return str;
  }
}

function fnv1aHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function makeNodeUid(sourceSubId, node, dupIndex = 0) {
  const key = [
    sourceSubId || 'custom',
    node.protocol || '',
    node.server || '',
    node.port || '',
    node.uuid || node.password || '',
    node.name || '',
    dupIndex > 0 ? `#${dupIndex}` : '',
  ].join('|');
  return `${sourceSubId || 'custom'}::${fnv1aHash(key)}`;
}

function normalizeNode(partial, sourceSubId, sourceSubName, rawType) {
  const port = Number(partial.port);
  if (!partial.server || !Number.isFinite(port) || port <= 0 || port > 65535) {
    return null;
  }
  const protocol = String(partial.protocol || '').toLowerCase();
  if (!protocol) return null;

  return {
    sourceSubId: sourceSubId || 'custom',
    sourceSubName: sourceSubName || '手动节点',
    name: String(partial.name || `${protocol.toUpperCase()}-${partial.server}:${port}`).trim(),
    protocol,
    server: String(partial.server).trim(),
    port: Math.floor(port),
    cipher: partial.cipher || '',
    password: partial.password || '',
    uuid: partial.uuid || '',
    alterId: Number.isFinite(Number(partial.alterId)) ? Number(partial.alterId) : 0,
    flow: partial.flow || '',
    network: String(partial.network || 'tcp').toLowerCase(),
    tls: Boolean(partial.tls),
    sni: partial.sni || '',
    alpn: Array.isArray(partial.alpn)
      ? partial.alpn.filter(Boolean)
      : typeof partial.alpn === 'string' && partial.alpn.trim()
        ? partial.alpn.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
    skipCertVerify: Boolean(partial.skipCertVerify),
    fingerprint: partial.fingerprint || '',
    wsPath: partial.wsPath || '',
    wsHost: partial.wsHost || '',
    grpcServiceName: partial.grpcServiceName || '',
    realityPublicKey: partial.realityPublicKey || '',
    realityShortId: partial.realityShortId || '',
    obfs: partial.obfs || '',
    obfsPassword: partial.obfsPassword || '',
    congestionControl: partial.congestionControl || '',
    udpRelayMode: partial.udpRelayMode || '',
    udp: partial.udp !== false,
    rawType: rawType || 'uri',
  };
}

// ============================================================================
// 1. URI Parser (ss, vmess, vless, trojan, hysteria2/hy2, tuic)
// ============================================================================

export function parseSingleUri(rawLine, sourceSubId = 'custom', sourceSubName = '手动节点') {
  const line = (rawLine || '').trim();
  if (!line || line.startsWith('#')) return null;

  try {
    // VMess: vmess://<base64-json>
    if (/^vmess:\/\//i.test(line)) {
      const b64 = line.slice(8).split('#')[0].trim();
      const jsonStr = base64DecodeUtf8(b64);
      const cfg = JSON.parse(jsonStr);
      return normalizeNode(
        {
          protocol: 'vmess',
          name: cfg.ps || cfg.add,
          server: cfg.add,
          port: Number(cfg.port),
          uuid: cfg.id,
          alterId: Number(cfg.aid || 0),
          cipher: cfg.scy || cfg.security || 'auto',
          network: cfg.net || 'tcp',
          tls: cfg.tls === 'tls' || cfg.tls === true,
          sni: cfg.sni || cfg.host || '',
          alpn: cfg.alpn || '',
          fingerprint: cfg.fp || '',
          wsPath: cfg.path || '',
          wsHost: cfg.host || '',
          grpcServiceName: cfg.net === 'grpc' ? cfg.path || '' : '',
          skipCertVerify: Boolean(cfg.allowInsecure || cfg.skipCertVerify),
        },
        sourceSubId,
        sourceSubName,
        'uri'
      );
    }

    // Shadowsocks: ss://
    if (/^ss:\/\//i.test(line)) {
      const hashIdx = line.indexOf('#');
      const remark = hashIdx >= 0 ? safeDecodeURIComponent(line.slice(hashIdx + 1)) : '';
      const mainPart = (hashIdx >= 0 ? line.slice(5, hashIdx) : line.slice(5)).trim();
      const qIdx = mainPart.indexOf('?');
      const corePart = qIdx >= 0 ? mainPart.slice(0, qIdx) : mainPart;

      let cipher = '';
      let password = '';
      let server = '';
      let port = 0;

      if (corePart.includes('@')) {
        // SIP002: base64(method:password)@host:port or raw method:password@host:port
        const atIdx = corePart.lastIndexOf('@');
        const userInfoRaw = corePart.slice(0, atIdx);
        const hostPort = corePart.slice(atIdx + 1);
        let userInfo = safeDecodeURIComponent(userInfoRaw);
        if (!userInfo.includes(':')) {
          try {
            userInfo = base64DecodeUtf8(userInfoRaw);
          } catch {
            // keep as-is
          }
        }
        const colonIdx = userInfo.indexOf(':');
        if (colonIdx > 0) {
          cipher = userInfo.slice(0, colonIdx);
          password = userInfo.slice(colonIdx + 1);
        }
        const parsedHost = splitHostPort(hostPort);
        server = parsedHost.host;
        port = parsedHost.port;
      } else {
        // Legacy: base64(method:password@host:port)
        const decoded = base64DecodeUtf8(corePart);
        const atIdx = decoded.lastIndexOf('@');
        if (atIdx > 0) {
          const userInfo = decoded.slice(0, atIdx);
          const hostPort = decoded.slice(atIdx + 1);
          const colonIdx = userInfo.indexOf(':');
          if (colonIdx > 0) {
            cipher = userInfo.slice(0, colonIdx);
            password = userInfo.slice(colonIdx + 1);
          }
          const parsedHost = splitHostPort(hostPort);
          server = parsedHost.host;
          port = parsedHost.port;
        }
      }

      return normalizeNode(
        {
          protocol: 'ss',
          name: remark || `${server}:${port}`,
          server,
          port,
          cipher,
          password,
        },
        sourceSubId,
        sourceSubName,
        'uri'
      );
    }

    // VLESS: vless://uuid@host:port?params#name
    if (/^vless:\/\//i.test(line)) {
      const u = new URL(line);
      const q = u.searchParams;
      const security = (q.get('security') || '').toLowerCase();
      const net = (q.get('type') || 'tcp').toLowerCase();
      return normalizeNode(
        {
          protocol: 'vless',
          name: safeDecodeURIComponent(u.hash.slice(1)) || u.hostname,
          server: u.hostname.replace(/^\[|\]$/g, ''),
          port: Number(u.port || 443),
          uuid: safeDecodeURIComponent(u.username),
          flow: q.get('flow') || '',
          network: net,
          tls: security === 'tls' || security === 'reality' || security === 'xtls',
          sni: q.get('sni') || q.get('peer') || '',
          alpn: q.get('alpn') || '',
          fingerprint: q.get('fp') || '',
          skipCertVerify: q.get('allowInsecure') === '1' || q.get('insecure') === '1',
          wsPath: net === 'ws' || net === 'httpupgrade' ? q.get('path') || '' : '',
          wsHost: net === 'ws' || net === 'httpupgrade' ? q.get('host') || '' : '',
          grpcServiceName: net === 'grpc' ? q.get('serviceName') || q.get('path') || '' : '',
          realityPublicKey: q.get('pbk') || '',
          realityShortId: q.get('sid') || '',
        },
        sourceSubId,
        sourceSubName,
        'uri'
      );
    }

    // Trojan: trojan://password@host:port?params#name
    if (/^trojan:\/\//i.test(line)) {
      const u = new URL(line);
      const q = u.searchParams;
      const net = (q.get('type') || 'tcp').toLowerCase();
      return normalizeNode(
        {
          protocol: 'trojan',
          name: safeDecodeURIComponent(u.hash.slice(1)) || u.hostname,
          server: u.hostname.replace(/^\[|\]$/g, ''),
          port: Number(u.port || 443),
          password: safeDecodeURIComponent(u.username),
          network: net,
          tls: q.get('security') !== 'none',
          sni: q.get('sni') || q.get('peer') || '',
          alpn: q.get('alpn') || '',
          fingerprint: q.get('fp') || '',
          skipCertVerify: q.get('allowInsecure') === '1' || q.get('insecure') === '1',
          wsPath: net === 'ws' ? q.get('path') || '' : '',
          wsHost: net === 'ws' ? q.get('host') || '' : '',
          grpcServiceName: net === 'grpc' ? q.get('serviceName') || '' : '',
        },
        sourceSubId,
        sourceSubName,
        'uri'
      );
    }

    // Hysteria2: hysteria2:// or hy2://
    if (/^(hysteria2|hy2):\/\//i.test(line)) {
      const normalized = line.replace(/^hy2:\/\//i, 'hysteria2://');
      const u = new URL(normalized);
      const q = u.searchParams;
      const auth = u.password
        ? `${safeDecodeURIComponent(u.username)}:${safeDecodeURIComponent(u.password)}`
        : safeDecodeURIComponent(u.username);
      return normalizeNode(
        {
          protocol: 'hysteria2',
          name: safeDecodeURIComponent(u.hash.slice(1)) || u.hostname,
          server: u.hostname.replace(/^\[|\]$/g, ''),
          port: Number(u.port || 443),
          password: auth,
          tls: true,
          sni: q.get('sni') || q.get('peer') || '',
          alpn: q.get('alpn') || '',
          skipCertVerify: q.get('insecure') === '1' || q.get('allowInsecure') === '1',
          obfs: q.get('obfs') || '',
          obfsPassword: q.get('obfs-password') || '',
        },
        sourceSubId,
        sourceSubName,
        'uri'
      );
    }

    // TUIC: tuic://uuid:password@host:port?params#name
    if (/^tuic:\/\//i.test(line)) {
      const u = new URL(line);
      const q = u.searchParams;
      return normalizeNode(
        {
          protocol: 'tuic',
          name: safeDecodeURIComponent(u.hash.slice(1)) || u.hostname,
          server: u.hostname.replace(/^\[|\]$/g, ''),
          port: Number(u.port || 443),
          uuid: safeDecodeURIComponent(u.username),
          password: safeDecodeURIComponent(u.password),
          tls: true,
          sni: q.get('sni') || '',
          alpn: q.get('alpn') || '',
          skipCertVerify: q.get('allow_insecure') === '1' || q.get('insecure') === '1',
          congestionControl: q.get('congestion_control') || 'bbr',
          udpRelayMode: q.get('udp_relay_mode') || 'native',
        },
        sourceSubId,
        sourceSubName,
        'uri'
      );
    }
  } catch {
    return null;
  }

  return null;
}

function splitHostPort(hostPort) {
  const s = (hostPort || '').trim();
  if (s.startsWith('[')) {
    const endBracket = s.indexOf(']');
    if (endBracket > 0) {
      const host = s.slice(1, endBracket);
      const port = Number(s.slice(endBracket + 2));
      return { host, port };
    }
  }
  const lastColon = s.lastIndexOf(':');
  if (lastColon > 0) {
    return {
      host: s.slice(0, lastColon),
      port: Number(s.slice(lastColon + 1)),
    };
  }
  return { host: s, port: 0 };
}

// ============================================================================
// 2. Clash / Mihomo YAML Parser (flow `{...}` & block indented items)
// ============================================================================

function unquoteYaml(val) {
  const s = (val || '').trim();
  if (!s) return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    const inner = s.slice(1, -1);
    return s.startsWith('"') ? inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\') : inner.replace(/''/g, "'");
  }
  return s;
}

function parseYamlScalar(raw) {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s === 'true' || s === 'True') return true;
  if (s === 'false' || s === 'False') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return unquoteYaml(s);
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    return splitTopLevel(s.slice(1, -1), ',').map((x) => parseYamlScalar(x));
  }
  if (s.startsWith('{') && s.endsWith('}')) {
    return parseFlowObject(s);
  }
  return s;
}

function splitTopLevel(str, delimiter = ',') {
  const parts = [];
  let current = '';
  let depth = 0;
  let quote = null;
  let escaped = false;

  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote === '"') {
      current += ch;
      escaped = true;
      continue;
    }
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '{' || ch === '[') depth += 1;
    if (ch === '}' || ch === ']') depth = Math.max(0, depth - 1);

    if (ch === delimiter && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseFlowObject(str) {
  const trimmed = (str || '').trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  const inner = trimmed.slice(1, -1).trim();
  const obj = {};
  for (const entry of splitTopLevel(inner, ',')) {
    const colonIdx = findKeyValueColon(entry);
    if (colonIdx <= 0) continue;
    const key = unquoteYaml(entry.slice(0, colonIdx));
    const valRaw = entry.slice(colonIdx + 1).trim();
    obj[key] = parseYamlScalar(valRaw);
  }
  return obj;
}

function findKeyValueColon(str) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote === '"') {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ':') {
      const next = str[i + 1];
      if (next === undefined || next === ' ' || next === '\t') {
        return i;
      }
    }
  }
  return -1;
}

function stripYamlInlineComment(line) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote === '"') {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

function convertClashObjToNode(obj, sourceSubId, sourceSubName) {
  if (!obj || typeof obj !== 'object') return null;
  const type = String(obj.type || '').toLowerCase();
  const protocolMap = {
    ss: 'ss',
    shadowsocks: 'ss',
    vmess: 'vmess',
    vless: 'vless',
    trojan: 'trojan',
    hysteria2: 'hysteria2',
    hy2: 'hysteria2',
    tuic: 'tuic',
    socks5: 'socks5',
    http: 'http',
  };
  const protocol = protocolMap[type];
  if (!protocol) return null;

  const wsOpts = obj['ws-opts'] || {};
  const wsHeaders = wsOpts.headers || {};
  const grpcOpts = obj['grpc-opts'] || {};
  const realityOpts = obj['reality-opts'] || {};

  return normalizeNode(
    {
      protocol,
      name: obj.name,
      server: obj.server,
      port: obj.port,
      cipher: obj.cipher || '',
      password: obj.password || '',
      uuid: obj.uuid || '',
      alterId: obj.alterId ?? 0,
      flow: obj.flow || '',
      network: obj.network || 'tcp',
      tls:
        obj.tls === true ||
        protocol === 'trojan' ||
        protocol === 'hysteria2' ||
        protocol === 'tuic' ||
        Boolean(realityOpts['public-key']),
      sni: obj.servername || obj.sni || '',
      alpn: obj.alpn || [],
      skipCertVerify: Boolean(obj['skip-cert-verify']),
      fingerprint: obj['client-fingerprint'] || obj.fingerprint || '',
      wsPath: wsOpts.path || '',
      wsHost: wsHeaders.Host || wsHeaders.host || '',
      grpcServiceName: grpcOpts['grpc-service-name'] || '',
      realityPublicKey: realityOpts['public-key'] || '',
      realityShortId: realityOpts['short-id'] || '',
      obfs: obj.obfs || '',
      obfsPassword: obj['obfs-password'] || '',
      congestionControl: obj['congestion-controller'] || '',
      udpRelayMode: obj['udp-relay-mode'] || '',
      udp: obj.udp !== false,
    },
    sourceSubId,
    sourceSubName,
    'clash'
  );
}

function parseClashYaml(content, sourceSubId, sourceSubName) {
  const lines = content.split(/\r?\n/);
  const proxiesStart = lines.findIndex((l) => /^proxies\s*:\s*(#.*)?$/.test(l));
  if (proxiesStart === -1) return [];

  const objects = [];
  let current = null;
  let itemIndent = -1;
  let nestedKey = null;
  let nestedIndent = -1;
  let subNestedKey = null;
  let subNestedIndent = -1;

  for (let i = proxiesStart + 1; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const cleanLine = stripYamlInlineComment(rawLine);
    if (!cleanLine.trim()) continue;

    const indent = cleanLine.search(/\S/);
    // Reached next top-level YAML key (e.g. proxy-groups:)
    if (indent === 0 && !cleanLine.trim().startsWith('-')) {
      break;
    }

    const trimmed = cleanLine.trim();

    // New list item
    if (trimmed.startsWith('- ') || trimmed === '-') {
      if (itemIndent === -1 || indent <= itemIndent) {
        if (current) objects.push(current);
        itemIndent = indent;
        nestedKey = null;
        nestedIndent = -1;
        subNestedKey = null;
        subNestedIndent = -1;

        const rest = trimmed.slice(1).trim();
        if (rest.startsWith('{') && rest.endsWith('}')) {
          current = parseFlowObject(rest);
        } else {
          current = {};
          const colonIdx = findKeyValueColon(rest);
          if (colonIdx > 0) {
            const k = unquoteYaml(rest.slice(0, colonIdx));
            const v = rest.slice(colonIdx + 1).trim();
            if (v) current[k] = parseYamlScalar(v);
            else {
              current[k] = {};
              nestedKey = k;
              nestedIndent = indent + 2;
            }
          }
        }
        continue;
      }

      // Nested list item (e.g. alpn:\n  - h2)
      if (current && nestedKey && Array.isArray(current[nestedKey])) {
        current[nestedKey].push(parseYamlScalar(trimmed.slice(1).trim()));
      } else if (current && nestedKey && typeof current[nestedKey] === 'object' && Object.keys(current[nestedKey]).length === 0) {
        current[nestedKey] = [parseYamlScalar(trimmed.slice(1).trim())];
      }
      continue;
    }

    if (!current) continue;

    const colonIdx = findKeyValueColon(trimmed);
    if (colonIdx <= 0) continue;
    const k = unquoteYaml(trimmed.slice(0, colonIdx));
    const vRaw = trimmed.slice(colonIdx + 1).trim();

    if (subNestedKey && indent > subNestedIndent && current[nestedKey]?.[subNestedKey]) {
      current[nestedKey][subNestedKey][k] = parseYamlScalar(vRaw);
    } else if (nestedKey && indent > nestedIndent && typeof current[nestedKey] === 'object' && !Array.isArray(current[nestedKey])) {
      if (!vRaw) {
        current[nestedKey][k] = {};
        subNestedKey = k;
        subNestedIndent = indent;
      } else {
        current[nestedKey][k] = parseYamlScalar(vRaw);
        subNestedKey = null;
      }
    } else {
      subNestedKey = null;
      if (!vRaw) {
        current[k] = {};
        nestedKey = k;
        nestedIndent = indent;
      } else {
        current[k] = parseYamlScalar(vRaw);
        nestedKey = null;
      }
    }
  }

  if (current) objects.push(current);

  const nodes = [];
  for (const obj of objects) {
    const node = convertClashObjToNode(obj, sourceSubId, sourceSubName);
    if (node) nodes.push(node);
  }
  return nodes;
}

// ============================================================================
// 3. Sing-box JSON Parser
// ============================================================================

function parseSingboxJson(content, sourceSubId, sourceSubName) {
  try {
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed?.outbounds)) return [];
    const nodes = [];
    for (const o of parsed.outbounds) {
      if (!o || typeof o !== 'object') continue;
      const typeMap = {
        shadowsocks: 'ss',
        vmess: 'vmess',
        vless: 'vless',
        trojan: 'trojan',
        hysteria2: 'hysteria2',
        tuic: 'tuic',
        socks: 'socks5',
        http: 'http',
      };
      const protocol = typeMap[String(o.type || '').toLowerCase()];
      if (!protocol) continue;

      const tlsObj = o.tls || {};
      const transport = o.transport || {};
      const reality = tlsObj.reality || {};
      const utls = tlsObj.utls || {};

      const node = normalizeNode(
        {
          protocol,
          name: o.tag || `${o.server}:${o.server_port}`,
          server: o.server,
          port: o.server_port,
          cipher: o.method || o.security || '',
          password: o.password || '',
          uuid: o.uuid || '',
          alterId: o.alter_id ?? 0,
          flow: o.flow || '',
          network: transport.type || 'tcp',
          tls: Boolean(tlsObj.enabled),
          sni: tlsObj.server_name || '',
          alpn: tlsObj.alpn || [],
          skipCertVerify: Boolean(tlsObj.insecure),
          fingerprint: utls.fingerprint || '',
          wsPath: transport.type === 'ws' || transport.type === 'httpupgrade' ? transport.path || '' : '',
          wsHost: transport.headers?.Host || transport.headers?.host || '',
          grpcServiceName: transport.type === 'grpc' ? transport.service_name || '' : '',
          realityPublicKey: reality.public_key || '',
          realityShortId: reality.short_id || '',
          obfs: o.obfs?.type || '',
          obfsPassword: o.obfs?.password || '',
          congestionControl: o.congestion_control || '',
          udpRelayMode: o.udp_relay_mode || '',
        },
        sourceSubId,
        sourceSubName,
        'singbox'
      );
      if (node) nodes.push(node);
    }
    return nodes;
  } catch {
    return [];
  }
}

// ============================================================================
// 4. Main Entry: Auto-detect format and parse to canonical IR with stable UIDs
// ============================================================================

export function parseSubscriptionNodes(content, sourceSubId = 'custom', sourceSubName = '手动节点') {
  if (!content || typeof content !== 'string') return [];
  const trimmed = content.trim();
  if (!trimmed) return [];

  let parsed = [];

  // A. Sing-box JSON
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    parsed = parseSingboxJson(trimmed, sourceSubId, sourceSubName);
  }

  // B. Clash YAML
  if (parsed.length === 0 && /^proxies\s*:/m.test(trimmed)) {
    parsed = parseClashYaml(trimmed, sourceSubId, sourceSubName);
  }

  // C. Plain URI list
  if (parsed.length === 0) {
    const uriCandidates = trimmed
      .split(/\r?\n/)
      .map((l) => parseSingleUri(l, sourceSubId, sourceSubName))
      .filter(Boolean);
    if (uriCandidates.length > 0) {
      parsed = uriCandidates;
    }
  }

  // D. Base64-encoded URI list
  if (parsed.length === 0 && /^[A-Za-z0-9+/=_\-\s]{24,}$/.test(trimmed)) {
    try {
      const decoded = base64DecodeUtf8(trimmed);
      const uriCandidates = decoded
        .split(/\r?\n/)
        .map((l) => parseSingleUri(l, sourceSubId, sourceSubName))
        .filter(Boolean);
      if (uriCandidates.length > 0) {
        parsed = uriCandidates;
      }
    } catch {
      // ignore
    }
  }

  // Assign deterministic unique UIDs
  const seen = new Map();
  return parsed.map((node) => {
    const baseUid = makeNodeUid(sourceSubId, node, 0);
    const count = seen.get(baseUid) || 0;
    seen.set(baseUid, count + 1);
    const uid = count === 0 ? baseUid : makeNodeUid(sourceSubId, node, count);
    return { ...node, uid };
  });
}
