// Multi-Core Proxy Node Converter & Aggregated Subscription Builder
// Supports: Clash/Mihomo YAML, V2Ray/Xray Base64, Plain URI, Sing-box JSON, Surge, Quantumult X
// Includes reserved `buildProxyGroups()` hook for future custom grouping rules!

import { base64EncodeUtf8 } from './parser.js';

export const TARGET_FORMATS = new Set([
  'clash',
  'v2ray',
  'uri',
  'singbox',
  'surge',
  'quanx',
]);

function yamlQuote(val) {
  return JSON.stringify(String(val ?? ''));
}

function deduplicateNodeNames(nodes) {
  const counts = new Map();
  return nodes.map((node) => {
    const base = (node.name || 'Node').trim();
    const seen = counts.get(base) || 0;
    counts.set(base, seen + 1);
    if (seen === 0) return node;
    return { ...node, name: `${base} (${seen + 1})` };
  });
}

export const GROUPING_MODES = new Set(['none', 'by_region', 'by_source', 'custom_rules']);
export const GROUP_TYPES = new Set(['select', 'url-test', 'fallback']);

export const DEFAULT_SELECTED_REGIONS = ['reg-hk', 'reg-tw', 'reg-jp', 'reg-sg', 'reg-us'];

export const DEFAULT_REGION_RULES = [
  { id: 'reg-hk', name: '🇭🇰 香港节点', shortName: '香港', matchRegex: '香港|港|HK|Hong\\s?Kong|🇭🇰' },
  { id: 'reg-tw', name: '🇹🇼 台湾节点', shortName: '台湾', matchRegex: '台湾|台灣|台|TW|Taiwan|台北|新北|彰化|🇹🇼' },
  { id: 'reg-jp', name: '🇯🇵 日本节点', shortName: '日本', matchRegex: '日本|日|JP|Japan|东京|東京|大阪|埼玉|🇯🇵' },
  { id: 'reg-sg', name: '🇸🇬 新加坡节点', shortName: '新加坡', matchRegex: '新加坡|狮城|獅城|坡|SG|Singapore|🇸🇬' },
  { id: 'reg-us', name: '🇺🇸 美国节点', shortName: '美国', matchRegex: '美国|美國|美|US|USA|United\\s?States|洛杉矶|硅谷|圣何塞|西雅图|纽约|芝加哥|达拉斯|🇺🇸' },
  { id: 'reg-kr', name: '🇰🇷 韩国节点', shortName: '韩国', matchRegex: '韩国|韓國|韩|KR|Korea|首尔|春川|🇰🇷' },
  { id: 'reg-uk', name: '🇬🇧 英国节点', shortName: '英国', matchRegex: '英国|英國|UK|Britain|London|伦敦|🇬🇧' },
  { id: 'reg-de', name: '🇩🇪 德国节点', shortName: '德国', matchRegex: '德国|德國|DE|Germany|法兰克福|Frankfurt|🇩🇪' },
  { id: 'reg-fr', name: '🇫🇷 法国节点', shortName: '法国', matchRegex: '法国|法國|FR|France|巴黎|Paris|🇫🇷' },
  { id: 'reg-nl', name: '🇳🇱 荷兰节点', shortName: '荷兰', matchRegex: '荷兰|荷蘭|NL|Netherlands|阿姆斯特丹|🇳🇱' },
  { id: 'reg-ca', name: '🇨🇦 加拿大节点', shortName: '加拿大', matchRegex: '加拿大|CA|Canada|多伦多|温哥华|🇨🇦' },
  { id: 'reg-au', name: '🇦🇺 澳大利亚节点', shortName: '澳大利亚', matchRegex: '澳大利亚|澳洲|AU|Australia|悉尼|墨尔本|🇦🇺' },
  { id: 'reg-in', name: '🇮🇳 印度节点', shortName: '印度', matchRegex: '印度|IN|India|孟买|🇮🇳' },
  { id: 'reg-tr', name: '🇹🇷 土耳其节点', shortName: '土耳其', matchRegex: '土耳其|TR|Turkey|伊斯坦布尔|🇹🇷' },
  { id: 'reg-ar', name: '🇦🇷 阿根廷节点', shortName: '阿根廷', matchRegex: '阿根廷|AR|Argentina|🇦🇷' },
  { id: 'reg-eu', name: '🇪🇺 欧洲节点', shortName: '欧洲', matchRegex: '欧洲|歐洲|瑞士|瑞典|爱尔兰|芬兰|意大利|西班牙|波兰|挪威|奥地利|比利时|捷克|俄罗斯|🇪🇺' },
];

const VALID_REGION_IDS = new Set(DEFAULT_REGION_RULES.map((r) => r.id));

function safeBuildRegex(pattern) {
  const trimmed = String(pattern || '').trim();
  if (!trimmed) return null;
  try {
    return new RegExp(trimmed, 'i');
  } catch {
    const escaped = trimmed
      .split(/[|,\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return escaped.length > 0 ? new RegExp(escaped.join('|'), 'i') : null;
  }
}

export function normalizeGroupingConfig(raw) {
  const mode = GROUPING_MODES.has(raw?.mode) ? raw.mode : 'none';
  const groupType = GROUP_TYPES.has(raw?.groupType) ? raw.groupType : 'url-test';
  const includeOthers = raw?.includeOthers !== false;
  const selectedRegions = Array.isArray(raw?.selectedRegions)
    ? raw.selectedRegions.filter((id) => VALID_REGION_IDS.has(id))
    : [...DEFAULT_SELECTED_REGIONS];
  const rules = Array.isArray(raw?.rules)
    ? raw.rules
        .filter((r) => r && typeof r === 'object' && String(r.name || '').trim())
        .map((r, idx) => ({
          id: String(r.id || `rule-${idx + 1}`),
          name: String(r.name).trim(),
          type: GROUP_TYPES.has(r.type) ? r.type : 'url-test',
          matchRegex: String(r.matchRegex || '').trim(),
          matchSourceIds: Array.isArray(r.matchSourceIds) ? r.matchSourceIds.filter(Boolean) : [],
          matchProtocols: Array.isArray(r.matchProtocols) ? r.matchProtocols.filter(Boolean) : [],
        }))
    : [];
  return { mode, groupType, includeOthers, selectedRegions, rules };
}

function makeGroupObject(name, type, proxies) {
  const g = { name, type, proxies };
  if (type === 'url-test' || type === 'fallback') {
    g.url = 'https://www.gstatic.com/generate_204';
    g.interval = 300;
    if (type === 'url-test') g.tolerance = 50;
  }
  return g;
}

function uniqueNames(arr) {
  return Array.from(new Set(arr.filter(Boolean)));
}

export function buildProxyGroups(nodes, rawGrouping = { mode: 'none', rules: [] }) {
  const grouping = normalizeGroupingConfig(rawGrouping);
  const allNames = nodes.map((n) => n.name);
  if (allNames.length === 0) {
    return [makeGroupObject('🖐 手动选择', 'select', ['DIRECT'])];
  }

  const subGroups = [];
  let fallbackGroup = null;

  if (grouping.mode === 'by_region') {
    const selectedSet = new Set(grouping.selectedRegions);
    const matchedNodeNames = new Set();
    for (const region of DEFAULT_REGION_RULES) {
      if (!selectedSet.has(region.id)) continue;
      const re = safeBuildRegex(region.matchRegex);
      const matched = nodes.filter((n) => re && re.test(n.name)).map((n) => n.name);
      if (matched.length > 0) {
        matched.forEach((name) => matchedNodeNames.add(name));
        subGroups.push(makeGroupObject(region.name, grouping.groupType, matched));
      }
    }
    if (grouping.includeOthers) {
      const others = allNames.filter((name) => !matchedNodeNames.has(name));
      if (others.length > 0) {
        subGroups.push(makeGroupObject('🌐 其他地区', grouping.groupType, others));
      }
    }
  } else if (grouping.mode === 'by_source') {
    const bySource = new Map();
    for (const node of nodes) {
      const src = node.sourceSubName || '手动节点';
      if (!bySource.has(src)) bySource.set(src, []);
      bySource.get(src).push(node.name);
    }
    for (const [srcName, list] of bySource.entries()) {
      if (list.length > 0) {
        subGroups.push(makeGroupObject(`📡 ${srcName}`, grouping.groupType, list));
      }
    }
    if (subGroups.length > 1) {
      fallbackGroup = makeGroupObject(
        '🔄 故障转移',
        'fallback',
        subGroups.map((g) => g.name)
      );
    }
  } else if (grouping.mode === 'custom_rules') {
    const matchedNodeNames = new Set();
    const usedGroupNames = new Set(['♻️ 自动选择', '🖐 手动选择', 'GLOBAL']);

    for (const rule of grouping.rules) {
      const re = safeBuildRegex(rule.matchRegex);
      const srcSet = rule.matchSourceIds.length > 0 ? new Set(rule.matchSourceIds) : null;
      const protoSet = rule.matchProtocols.length > 0 ? new Set(rule.matchProtocols) : null;

      const matched = nodes
        .filter((n) => {
          if (srcSet && !srcSet.has(n.sourceSubId || 'custom')) return false;
          if (protoSet && !protoSet.has(n.protocol)) return false;
          if (re && !re.test(n.name)) return false;
          return true;
        })
        .map((n) => n.name);

      if (matched.length > 0) {
        let gName = rule.name;
        if (usedGroupNames.has(gName)) gName = `${gName} (自定义)`;
        usedGroupNames.add(gName);
        matched.forEach((name) => matchedNodeNames.add(name));
        subGroups.push(makeGroupObject(gName, rule.type, matched));
      }
    }

    if (grouping.includeOthers) {
      const others = allNames.filter((name) => !matchedNodeNames.has(name));
      if (others.length > 0) {
        subGroups.push(makeGroupObject('🌐 其他节点', grouping.groupType, others));
      }
    }
  }

  // Exact group order:
  // 1. ♻️ 自动选择 (url-test)
  // 2. 🖐 手动选择 (select — defaults to ♻️ 自动选择, includes sub-groups + all individual nodes + DIRECT)
  // 3+. Selected country / source / custom groups
  const autoGroup = makeGroupObject('♻️ 自动选择', 'url-test', allNames);
  const subGroupNames = subGroups.map((g) => g.name);
  const manualProxies = uniqueNames([
    '♻️ 自动选择',
    ...(fallbackGroup ? [fallbackGroup.name] : []),
    ...subGroupNames,
    ...allNames,
    'DIRECT',
  ]);
  const manualGroup = makeGroupObject('🖐 手动选择', 'select', manualProxies);

  return [
    autoGroup,
    manualGroup,
    ...(fallbackGroup ? [fallbackGroup] : []),
    ...subGroups,
  ];
}

// ============================================================================
// 1. Convert single IR node -> URI string
// ============================================================================

export function nodeToUri(node) {
  const nameEnc = encodeURIComponent(node.name || 'Node');
  const host = node.server.includes(':') ? `[${node.server}]` : node.server;

  switch (node.protocol) {
    case 'ss': {
      const userInfo = base64EncodeUtf8(`${node.cipher || 'aes-128-gcm'}:${node.password || ''}`);
      return `ss://${userInfo}@${host}:${node.port}#${nameEnc}`;
    }

    case 'vmess': {
      const payload = {
        v: '2',
        ps: node.name || 'VMess',
        add: node.server,
        port: String(node.port),
        id: node.uuid || '',
        aid: String(node.alterId ?? 0),
        scy: node.cipher || 'auto',
        net: node.network || 'tcp',
        type: 'none',
        host: node.wsHost || node.sni || '',
        path: node.network === 'grpc' ? node.grpcServiceName || '' : node.wsPath || '',
        tls: node.tls ? 'tls' : '',
        sni: node.sni || '',
        alpn: Array.isArray(node.alpn) ? node.alpn.join(',') : '',
        fp: node.fingerprint || '',
      };
      return `vmess://${base64EncodeUtf8(JSON.stringify(payload))}`;
    }

    case 'vless': {
      const params = new URLSearchParams();
      params.set('encryption', 'none');
      params.set('type', node.network || 'tcp');
      if (node.realityPublicKey) {
        params.set('security', 'reality');
        params.set('pbk', node.realityPublicKey);
        if (node.realityShortId) params.set('sid', node.realityShortId);
      } else if (node.tls) {
        params.set('security', 'tls');
      } else {
        params.set('security', 'none');
      }
      if (node.flow) params.set('flow', node.flow);
      if (node.sni) params.set('sni', node.sni);
      if (node.fingerprint) params.set('fp', node.fingerprint);
      if (node.alpn?.length) params.set('alpn', node.alpn.join(','));
      if (node.skipCertVerify) params.set('allowInsecure', '1');
      if (node.network === 'ws' || node.network === 'httpupgrade') {
        if (node.wsPath) params.set('path', node.wsPath);
        if (node.wsHost) params.set('host', node.wsHost);
      } else if (node.network === 'grpc' && node.grpcServiceName) {
        params.set('serviceName', node.grpcServiceName);
      }
      return `vless://${encodeURIComponent(node.uuid || '')}@${host}:${node.port}?${params.toString()}#${nameEnc}`;
    }

    case 'trojan': {
      const params = new URLSearchParams();
      params.set('security', node.tls === false ? 'none' : 'tls');
      if (node.network && node.network !== 'tcp') params.set('type', node.network);
      if (node.sni) params.set('sni', node.sni);
      if (node.fingerprint) params.set('fp', node.fingerprint);
      if (node.alpn?.length) params.set('alpn', node.alpn.join(','));
      if (node.skipCertVerify) params.set('allowInsecure', '1');
      if (node.network === 'ws') {
        if (node.wsPath) params.set('path', node.wsPath);
        if (node.wsHost) params.set('host', node.wsHost);
      } else if (node.network === 'grpc' && node.grpcServiceName) {
        params.set('serviceName', node.grpcServiceName);
      }
      return `trojan://${encodeURIComponent(node.password || '')}@${host}:${node.port}?${params.toString()}#${nameEnc}`;
    }

    case 'hysteria2': {
      const params = new URLSearchParams();
      if (node.sni) params.set('sni', node.sni);
      if (node.skipCertVerify) params.set('insecure', '1');
      if (node.obfs) {
        params.set('obfs', node.obfs);
        if (node.obfsPassword) params.set('obfs-password', node.obfsPassword);
      }
      const qs = params.toString();
      return `hysteria2://${encodeURIComponent(node.password || '')}@${host}:${node.port}${qs ? `?${qs}` : ''}#${nameEnc}`;
    }

    case 'tuic': {
      const params = new URLSearchParams();
      params.set('congestion_control', node.congestionControl || 'bbr');
      params.set('udp_relay_mode', node.udpRelayMode || 'native');
      if (node.sni) params.set('sni', node.sni);
      if (node.alpn?.length) params.set('alpn', node.alpn.join(','));
      if (node.skipCertVerify) params.set('allow_insecure', '1');
      return `tuic://${encodeURIComponent(node.uuid || '')}:${encodeURIComponent(node.password || '')}@${host}:${node.port}?${params.toString()}#${nameEnc}`;
    }

    default:
      return null;
  }
}

// ============================================================================
// 2. Convert single IR node -> Clash / Mihomo proxy YAML entry
// ============================================================================

function nodeToClashYamlLine(node) {
  const fields = {
    name: node.name,
    type: node.protocol,
    server: node.server,
    port: node.port,
  };

  switch (node.protocol) {
    case 'ss':
      fields.cipher = node.cipher || 'aes-128-gcm';
      fields.password = node.password || '';
      fields.udp = node.udp !== false;
      break;
    case 'vmess':
      fields.uuid = node.uuid || '';
      fields.alterId = node.alterId ?? 0;
      fields.cipher = node.cipher || 'auto';
      fields.udp = node.udp !== false;
      if (node.tls) fields.tls = true;
      if (node.sni) fields.servername = node.sni;
      if (node.skipCertVerify) fields['skip-cert-verify'] = true;
      if (node.fingerprint) fields['client-fingerprint'] = node.fingerprint;
      if (node.network && node.network !== 'tcp') fields.network = node.network;
      if (node.network === 'ws') {
        fields['ws-opts'] = {
          path: node.wsPath || '/',
          ...(node.wsHost ? { headers: { Host: node.wsHost } } : {}),
        };
      } else if (node.network === 'grpc' && node.grpcServiceName) {
        fields['grpc-opts'] = { 'grpc-service-name': node.grpcServiceName };
      }
      break;
    case 'vless':
      fields.uuid = node.uuid || '';
      fields.udp = node.udp !== false;
      if (node.tls || node.realityPublicKey) fields.tls = true;
      if (node.flow) fields.flow = node.flow;
      if (node.sni) fields.servername = node.sni;
      if (node.skipCertVerify) fields['skip-cert-verify'] = true;
      if (node.fingerprint) fields['client-fingerprint'] = node.fingerprint;
      if (node.network && node.network !== 'tcp') fields.network = node.network;
      if (node.realityPublicKey) {
        fields['reality-opts'] = {
          'public-key': node.realityPublicKey,
          ...(node.realityShortId ? { 'short-id': node.realityShortId } : {}),
        };
      }
      if (node.network === 'ws') {
        fields['ws-opts'] = {
          path: node.wsPath || '/',
          ...(node.wsHost ? { headers: { Host: node.wsHost } } : {}),
        };
      } else if (node.network === 'grpc' && node.grpcServiceName) {
        fields['grpc-opts'] = { 'grpc-service-name': node.grpcServiceName };
      }
      break;
    case 'trojan':
      fields.password = node.password || '';
      fields.udp = node.udp !== false;
      if (node.sni) fields.sni = node.sni;
      if (node.skipCertVerify) fields['skip-cert-verify'] = true;
      if (node.alpn?.length) fields.alpn = node.alpn;
      if (node.fingerprint) fields['client-fingerprint'] = node.fingerprint;
      if (node.network && node.network !== 'tcp') fields.network = node.network;
      if (node.network === 'ws') {
        fields['ws-opts'] = {
          path: node.wsPath || '/',
          ...(node.wsHost ? { headers: { Host: node.wsHost } } : {}),
        };
      } else if (node.network === 'grpc' && node.grpcServiceName) {
        fields['grpc-opts'] = { 'grpc-service-name': node.grpcServiceName };
      }
      break;
    case 'hysteria2':
      fields.password = node.password || '';
      if (node.sni) fields.sni = node.sni;
      if (node.skipCertVerify) fields['skip-cert-verify'] = true;
      if (node.obfs) {
        fields.obfs = node.obfs;
        if (node.obfsPassword) fields['obfs-password'] = node.obfsPassword;
      }
      break;
    case 'tuic':
      fields.uuid = node.uuid || '';
      fields.password = node.password || '';
      if (node.sni) fields.sni = node.sni;
      if (node.alpn?.length) fields.alpn = node.alpn;
      if (node.skipCertVerify) fields['skip-cert-verify'] = true;
      if (node.congestionControl) fields['congestion-controller'] = node.congestionControl;
      if (node.udpRelayMode) fields['udp-relay-mode'] = node.udpRelayMode;
      break;
    default:
      return null;
  }

  return `  - ${JSON.stringify(fields)}`;
}

// ============================================================================
// 3. Convert single IR node -> Sing-box Outbound JSON object
// ============================================================================

function nodeToSingboxOutbound(node) {
  const buildTls = () => {
    if (!node.tls && !node.realityPublicKey) return undefined;
    const tls = {
      enabled: true,
      ...(node.sni ? { server_name: node.sni } : {}),
      ...(node.skipCertVerify ? { insecure: true } : {}),
      ...(node.alpn?.length ? { alpn: node.alpn } : {}),
    };
    if (node.fingerprint) {
      tls.utls = { enabled: true, fingerprint: node.fingerprint };
    }
    if (node.realityPublicKey) {
      tls.reality = {
        enabled: true,
        public_key: node.realityPublicKey,
        ...(node.realityShortId ? { short_id: node.realityShortId } : {}),
      };
    }
    return tls;
  };

  const buildTransport = () => {
    if (node.network === 'ws') {
      return {
        type: 'ws',
        path: node.wsPath || '/',
        ...(node.wsHost ? { headers: { Host: node.wsHost } } : {}),
      };
    }
    if (node.network === 'grpc' && node.grpcServiceName) {
      return {
        type: 'grpc',
        service_name: node.grpcServiceName,
      };
    }
    return undefined;
  };

  switch (node.protocol) {
    case 'ss':
      return {
        type: 'shadowsocks',
        tag: node.name,
        server: node.server,
        server_port: node.port,
        method: node.cipher || 'aes-128-gcm',
        password: node.password || '',
      };
    case 'vmess': {
      const out = {
        type: 'vmess',
        tag: node.name,
        server: node.server,
        server_port: node.port,
        uuid: node.uuid || '',
        security: node.cipher || 'auto',
        alter_id: node.alterId ?? 0,
      };
      const tls = buildTls();
      const transport = buildTransport();
      if (tls) out.tls = tls;
      if (transport) out.transport = transport;
      return out;
    }
    case 'vless': {
      const out = {
        type: 'vless',
        tag: node.name,
        server: node.server,
        server_port: node.port,
        uuid: node.uuid || '',
        ...(node.flow ? { flow: node.flow } : {}),
      };
      const tls = buildTls();
      const transport = buildTransport();
      if (tls) out.tls = tls;
      if (transport) out.transport = transport;
      return out;
    }
    case 'trojan': {
      const out = {
        type: 'trojan',
        tag: node.name,
        server: node.server,
        server_port: node.port,
        password: node.password || '',
        tls: buildTls() || { enabled: true },
      };
      const transport = buildTransport();
      if (transport) out.transport = transport;
      return out;
    }
    case 'hysteria2':
      return {
        type: 'hysteria2',
        tag: node.name,
        server: node.server,
        server_port: node.port,
        password: node.password || '',
        tls: buildTls() || { enabled: true },
        ...(node.obfs ? { obfs: { type: node.obfs, password: node.obfsPassword || '' } } : {}),
      };
    case 'tuic':
      return {
        type: 'tuic',
        tag: node.name,
        server: node.server,
        server_port: node.port,
        uuid: node.uuid || '',
        password: node.password || '',
        congestion_control: node.congestionControl || 'bbr',
        udp_relay_mode: node.udpRelayMode || 'native',
        tls: buildTls() || { enabled: true },
      };
    default:
      return null;
  }
}

// ============================================================================
// 4. Surge & Quantumult X formatters
// ============================================================================

function nodeToSurgeLine(node) {
  const safeName = (node.name || 'Node').replace(/[=,]/g, ' ');
  switch (node.protocol) {
    case 'ss':
      return `${safeName} = ss, ${node.server}, ${node.port}, encrypt-method=${node.cipher || 'aes-128-gcm'}, password=${node.password || ''}, udp-relay=true`;
    case 'trojan': {
      const parts = [
        `${safeName} = trojan`,
        node.server,
        node.port,
        `password=${node.password || ''}`,
      ];
      if (node.sni) parts.push(`sni=${node.sni}`);
      if (node.skipCertVerify) parts.push('skip-cert-verify=true');
      return parts.join(', ');
    }
    case 'vmess': {
      const parts = [
        `${safeName} = vmess`,
        node.server,
        node.port,
        `username=${node.uuid || ''}`,
        `tls=${node.tls ? 'true' : 'false'}`,
      ];
      if (node.sni) parts.push(`sni=${node.sni}`);
      if (node.network === 'ws') {
        parts.push('ws=true');
        if (node.wsPath) parts.push(`ws-path=${node.wsPath}`);
        if (node.wsHost) parts.push(`ws-headers=Host:${node.wsHost}`);
      }
      if (node.skipCertVerify) parts.push('skip-cert-verify=true');
      return parts.join(', ');
    }
    case 'hysteria2': {
      const parts = [
        `${safeName} = hysteria2`,
        node.server,
        node.port,
        `password=${node.password || ''}`,
      ];
      if (node.sni) parts.push(`sni=${node.sni}`);
      if (node.skipCertVerify) parts.push('skip-cert-verify=true');
      return parts.join(', ');
    }
    default:
      return null;
  }
}

function nodeToQuanxLine(node) {
  const safeName = (node.name || 'Node').replace(/[=,]/g, ' ');
  switch (node.protocol) {
    case 'ss':
      return `shadowsocks=${node.server}:${node.port}, method=${node.cipher || 'aes-128-gcm'}, password=${node.password || ''}, fast-open=false, udp-relay=true, tag=${safeName}`;
    case 'trojan': {
      const parts = [
        `trojan=${node.server}:${node.port}`,
        `password=${node.password || ''}`,
        'over-tls=true',
        `tls-verification=${node.skipCertVerify ? 'false' : 'true'}`,
      ];
      if (node.sni) parts.push(`tls-host=${node.sni}`);
      parts.push(`tag=${safeName}`);
      return parts.join(', ');
    }
    case 'vmess': {
      const parts = [
        `vmess=${node.server}:${node.port}`,
        `method=${node.cipher === 'auto' ? 'chacha20-poly1305' : node.cipher || 'chacha20-poly1305'}`,
        `password=${node.uuid || ''}`,
      ];
      if (node.network === 'ws') {
        parts.push(node.tls ? 'obfs=wss' : 'obfs=ws');
        if (node.wsPath) parts.push(`obfs-uri=${node.wsPath}`);
        if (node.wsHost || node.sni) parts.push(`obfs-host=${node.wsHost || node.sni}`);
      } else if (node.tls) {
        parts.push('obfs=over-tls');
        if (node.sni) parts.push(`obfs-host=${node.sni}`);
      }
      parts.push(`tag=${safeName}`);
      return parts.join(', ');
    }
    default:
      return null;
  }
}

// ============================================================================
// 5. Main Export: Convert IR nodes -> target format payload
// ============================================================================

export function convertNodesToFormat(rawNodes, targetFormat = 'clash', options = {}) {
  const fmt = TARGET_FORMATS.has(targetFormat) ? targetFormat : 'clash';
  const nodes = deduplicateNodeNames(rawNodes || []);
  const grouping = normalizeGroupingConfig(options.grouping);
  const profileName = options.profileName || 'SubHub-Aggregated';

  if (fmt === 'clash') {
    const proxyEntries = [];
    const validNodes = [];
    for (const node of nodes) {
      const line = nodeToClashYamlLine(node);
      if (line) {
        proxyEntries.push(line);
        validNodes.push(node);
      }
    }
    const groups = buildProxyGroups(validNodes, grouping);

    const groupLines = groups.map((g) => {
      const lines = [
        `  - name: ${yamlQuote(g.name)}`,
        `    type: ${g.type}`,
      ];
      if (g.url) lines.push(`    url: ${yamlQuote(g.url)}`);
      if (g.interval) lines.push(`    interval: ${g.interval}`);
      if (g.tolerance) lines.push(`    tolerance: ${g.tolerance}`);
      lines.push('    proxies:');
      for (const p of g.proxies) {
        lines.push(`      - ${yamlQuote(p)}`);
      }
      return lines.join('\n');
    });

    const body = [
      `# Generated by SubHub (${profileName})`,
      'mixed-port: 7890',
      'allow-lan: false',
      'mode: rule',
      'log-level: info',
      '',
      'proxies:',
      proxyEntries.length > 0 ? proxyEntries.join('\n') : '  []',
      '',
      'proxy-groups:',
      groupLines.join('\n'),
      '',
      'rules:',
      '  - MATCH,🖐 手动选择',
      '',
    ].join('\n');

    return {
      body,
      contentType: 'text/yaml; charset=utf-8',
      extension: 'yaml',
      convertedCount: proxyEntries.length,
      groupCount: groups.length,
    };
  }

  if (fmt === 'uri' || fmt === 'v2ray') {
    const uriLines = nodes.map(nodeToUri).filter(Boolean);
    const joined = uriLines.join('\n');
    return {
      body: fmt === 'v2ray' ? base64EncodeUtf8(joined) : joined,
      contentType: 'text/plain; charset=utf-8',
      extension: 'txt',
      convertedCount: uriLines.length,
      groupCount: 0,
    };
  }

  if (fmt === 'singbox') {
    const outbounds = [];
    const validNodes = [];
    for (const node of nodes) {
      const ob = nodeToSingboxOutbound(node);
      if (ob) {
        outbounds.push(ob);
        validNodes.push(node);
      }
    }
    const groups = buildProxyGroups(validNodes, grouping);

    const groupOutbounds = groups.map((g) => {
      const mapped = g.proxies.map((p) => (p === 'DIRECT' ? 'direct' : p));
      if (g.type === 'url-test') {
        return {
          type: 'urltest',
          tag: g.name,
          outbounds: mapped,
          url: g.url || 'https://www.gstatic.com/generate_204',
          interval: '5m',
          tolerance: g.tolerance || 50,
        };
      }
      return {
        type: 'selector',
        tag: g.name,
        outbounds: mapped,
        default: mapped[0] || 'direct',
      };
    });

    const config = {
      log: { level: 'info' },
      outbounds: [
        ...groupOutbounds,
        ...outbounds,
        { type: 'direct', tag: 'direct' },
        { type: 'block', tag: 'block' },
      ],
      route: {
        final: '🖐 手动选择',
      },
    };

    return {
      body: JSON.stringify(config, null, 2),
      contentType: 'application/json; charset=utf-8',
      extension: 'json',
      convertedCount: outbounds.length,
      groupCount: groups.length,
    };
  }

  if (fmt === 'surge') {
    const proxyLines = [];
    const validNodes = [];
    for (const node of nodes) {
      const line = nodeToSurgeLine(node);
      if (line) {
        proxyLines.push(line);
        validNodes.push({ ...node, name: (node.name || 'Node').replace(/[=,]/g, ' ') });
      }
    }
    const groups = buildProxyGroups(validNodes, grouping);
    const surgeGroupLines = groups.map((g) => {
      const list = g.proxies.join(', ');
      if (g.type === 'url-test' || g.type === 'fallback') {
        const t = g.type === 'fallback' ? 'fallback' : 'url-test';
        return `${g.name} = ${t}, ${list}, url=${g.url || 'https://www.gstatic.com/generate_204'}, interval=${g.interval || 300}`;
      }
      return `${g.name} = select, ${list}`;
    });
    const body = [
      `#!MANAGED-CONFIG`,
      `# Generated by SubHub (${profileName})`,
      '',
      '[Proxy]',
      proxyLines.join('\n'),
      '',
      '[Proxy Group]',
      surgeGroupLines.join('\n'),
      '',
      '[Rule]',
      'FINAL,🖐 手动选择',
      '',
    ].join('\n');
    return {
      body,
      contentType: 'text/plain; charset=utf-8',
      extension: 'conf',
      convertedCount: proxyLines.length,
      groupCount: groups.length,
    };
  }

  // Quantumult X
  const qxLines = nodes.map(nodeToQuanxLine).filter(Boolean);
  return {
    body: qxLines.join('\n'),
    contentType: 'text/plain; charset=utf-8',
    extension: 'txt',
    convertedCount: qxLines.length,
    groupCount: 0,
  };
}
