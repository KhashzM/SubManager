export const SUB_TYPE_OPTIONS = [
  {
    value: 'universal',
    label: '通用订阅（按 UA）',
    shortLabel: '通用',
    badgeClass: 'bg-[#f3f4f6] text-[#374151]',
  },
  {
    value: 'clash',
    label: 'Clash / Mihomo',
    shortLabel: 'Clash',
    badgeClass: 'bg-sky-50 text-sky-700',
  },
  {
    value: 'v2ray',
    label: 'V2Ray / Xray',
    shortLabel: 'V2Ray',
    badgeClass: 'bg-violet-50 text-violet-700',
  },
  {
    value: 'singbox',
    label: 'Sing-box',
    shortLabel: 'Sing-box',
    badgeClass: 'bg-emerald-50 text-emerald-700',
  },
  {
    value: 'shadowrocket',
    label: 'Shadowrocket（小火箭）',
    shortLabel: '小火箭',
    badgeClass: 'bg-blue-50 text-blue-700',
  },
  {
    value: 'quanx',
    label: 'Quantumult X（圈X）',
    shortLabel: '圈X',
    badgeClass: 'bg-indigo-50 text-indigo-700',
  },
  {
    value: 'surge',
    label: 'Surge',
    shortLabel: 'Surge',
    badgeClass: 'bg-amber-50 text-amber-700',
  },
  {
    value: 'loon',
    label: 'Loon',
    shortLabel: 'Loon',
    badgeClass: 'bg-teal-50 text-teal-700',
  },
  {
    value: 'stash',
    label: 'Stash',
    shortLabel: 'Stash',
    badgeClass: 'bg-cyan-50 text-cyan-700',
  },
  {
    value: 'surfboard',
    label: 'Surfboard',
    shortLabel: 'Surfboard',
    badgeClass: 'bg-orange-50 text-orange-700',
  },
];

export const SUB_TYPE_META = Object.fromEntries(
  SUB_TYPE_OPTIONS.map((opt) => [opt.value, opt])
);

export const UA_OPTIONS = [
  { label: 'Clash Verge (clash-verge/v2.0.3)', value: 'clash-verge/v2.0.3' },
  { label: 'Mihomo / Clash Meta (mihomo/1.19.0)', value: 'mihomo/1.19.0' },
  { label: 'FlClash (FlClash/v0.8.70)', value: 'FlClash/v0.8.70' },
  { label: 'v2rayN (v2rayN/6.60)', value: 'v2rayN/6.60' },
  { label: 'v2rayNG (v2rayNG/1.9.0)', value: 'v2rayNG/1.9.0' },
  { label: 'Sing-box (sing-box/1.11.0)', value: 'sing-box/1.11.0' },
  { label: 'Hiddify (HiddifyNext/2.5.7)', value: 'HiddifyNext/2.5.7' },
  { label: 'Shadowrocket (Shadowrocket/2100)', value: 'Shadowrocket/2100' },
  { label: 'Quantumult X (Quantumult%20X/1.4.4)', value: 'Quantumult%20X/1.4.4' },
  { label: 'Surge (Surge/5.0.0)', value: 'Surge/5.0.0' },
  { label: 'Loon (Loon/3.2.0)', value: 'Loon/3.2.0' },
  { label: 'Stash (Stash/2.6.0)', value: 'Stash/2.6.0' },
  { label: 'Surfboard (Surfboard/2.26.0)', value: 'Surfboard/2.26.0' },
];

export function getSubTypeMeta(subType) {
  return SUB_TYPE_META[subType] || SUB_TYPE_META.universal;
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes === 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const k = 1024;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / k ** i;

  if (val >= 100) return `${val.toFixed(1)} ${units[i]}`;
  if (val >= 10) return `${val.toFixed(2).replace(/\.00$/, '.0')} ${units[i]}`;
  return `${val.toFixed(2)} ${units[i]}`;
}

export function formatUsageSummary(usage) {
  if (!usage || !usage.total || usage.total <= 0) {
    return '未获取流量信息';
  }
  const used = Math.max(0, (usage.upload || 0) + (usage.download || 0));
  return `${formatBytes(used)}/${formatBytes(usage.total)}`;
}

export function getUsagePercent(usage) {
  if (!usage || !usage.total || usage.total <= 0) return 0;
  const used = Math.max(0, (usage.upload || 0) + (usage.download || 0));
  return Math.min(100, Math.max(0, (used / usage.total) * 100));
}

export function formatExpire(expireTimestamp) {
  if (!expireTimestamp || expireTimestamp <= 0) {
    return { text: '长期有效', status: 'forever' };
  }
  const ms = expireTimestamp > 1e12 ? expireTimestamp : expireTimestamp * 1000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return { text: '长期有效', status: 'forever' };
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const text = `${yyyy}-${mm}-${dd}`;

  const diffDays = (ms - Date.now()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return { text: `${text} (已过期)`, status: 'expired' };
  if (diffDays <= 7) return { text, status: 'soon' };
  return { text, status: 'normal' };
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '未同步';
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return '未同步';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 10) return '刚刚';
  if (diffSec < 60) return `${diffSec} 秒前`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小时前`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} 天前`;
}

export function formatInterval(minutes) {
  const m = Math.max(15, Number(minutes) || 360);
  if (m % 1440 === 0) return `${m / 1440} 天`;
  if (m % 60 === 0) return `${m / 60} 小时`;
  if (m > 60) {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return `${h} 小时 ${rem} 分钟`;
  }
  return `${m} 分钟`;
}

export const TARGET_FORMAT_OPTIONS = [
  { value: 'clash', label: 'Clash / Mihomo (YAML)', shortLabel: 'Clash', badgeClass: 'bg-sky-50 text-sky-700' },
  { value: 'v2ray', label: 'V2Ray / Xray (Base64)', shortLabel: 'V2Ray', badgeClass: 'bg-violet-50 text-violet-700' },
  { value: 'singbox', label: 'Sing-box (JSON)', shortLabel: 'Sing-box', badgeClass: 'bg-emerald-50 text-emerald-700' },
  { value: 'surge', label: 'Surge / Surfboard', shortLabel: 'Surge', badgeClass: 'bg-amber-50 text-amber-700' },
  { value: 'quanx', label: 'Quantumult X (圈X)', shortLabel: '圈X', badgeClass: 'bg-indigo-50 text-indigo-700' },
  { value: 'uri', label: '纯 URI 节点列表', shortLabel: 'URI', badgeClass: 'bg-[#f3f4f6] text-[#374151]' },
];

export function getTargetFormatMeta(fmt) {
  return TARGET_FORMAT_OPTIONS.find((o) => o.value === fmt) || TARGET_FORMAT_OPTIONS[0];
}

export function buildAggSubUrl(aggOrSlug) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  if (aggOrSlug && typeof aggOrSlug === 'object') {
    if (aggOrSlug.aggPath) {
      return `${origin}${aggOrSlug.aggPath}`;
    }
    return `${origin}/agg/${encodeURIComponent(aggOrSlug.slug || aggOrSlug.id || '')}`;
  }
  return `${origin}/agg/${encodeURIComponent(aggOrSlug || '')}`;
}

export function buildIndirectSubUrl(subOrSlug) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  if (subOrSlug && typeof subOrSlug === 'object') {
    if (subOrSlug.subPath) {
      return `${origin}${subOrSlug.subPath}`;
    }
    return `${origin}/sub/${encodeURIComponent(subOrSlug.slug || subOrSlug.id || '')}`;
  }
  return `${origin}/sub/${encodeURIComponent(subOrSlug || '')}`;
}

export function normalizeWebsiteUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function toShadowrocketUri(subUrl, name) {
  const bytes = new TextEncoder().encode(subUrl);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64 = btoa(binary);
  const remark = name ? `#${encodeURIComponent(name)}` : '';
  return `sub://${base64}${remark}`;
}

export async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}
