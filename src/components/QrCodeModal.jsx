import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, Download, Shield, Link2, Columns2 } from 'lucide-react';
import { buildIndirectSubUrl, toShadowrocketUri, getSubTypeMeta } from '../utils/format';

function QrBlock({
  title,
  badge,
  icon: Icon,
  iconColor,
  rawUrl,
  encodedValue,
  fileName,
  copied,
  onCopy,
}) {
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    QRCode.toDataURL(encodedValue, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#14171d',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setError('二维码生成失败，请检查链接长度或格式');
      });
    return () => {
      cancelled = true;
    };
  }, [encodedValue]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${fileName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#111827]">
          <Icon className={`h-4 w-4 ${iconColor}`} />
          <span>{title}</span>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#6b7280] ring-1 ring-[#e5e7eb]">
          {badge}
        </span>
      </div>

      <div className="mt-3.5 flex h-[216px] w-[216px] items-center justify-center rounded-2xl border border-[#ebedf0] bg-white p-3 shadow-xs">
        {error ? (
          <p className="px-3 text-center text-[12px] text-red-500">{error}</p>
        ) : dataUrl ? (
          <img
            src={dataUrl}
            alt={title}
            className="h-full w-full rounded-lg object-contain"
          />
        ) : (
          <div className="h-full w-full animate-pulse rounded-lg bg-[#f3f4f6]" />
        )}
      </div>

      <div
        className="mt-3 w-full truncate rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-1.5 text-center font-mono text-[11.5px] text-[#4b5563]"
        title={rawUrl}
      >
        {rawUrl}
      </div>

      <div className="mt-3 flex w-full items-center gap-2">
        <button
          type="button"
          onClick={onCopy}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-medium transition ${
            copied
              ? 'bg-emerald-600 text-white'
              : 'bg-[#14171d] text-white hover:bg-[#272b34]'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? '已复制链接' : '复制链接'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!dataUrl}
          title="保存二维码图片"
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-[12.5px] font-medium text-[#374151] transition hover:bg-[#f9fafb] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          <span>保存</span>
        </button>
      </div>
    </div>
  );
}

export default function QrCodeModal({
  sub,
  initialTab = 'indirect',
  copiedKey,
  onClose,
  onCopyIndirect,
  onCopyOfficial,
}) {
  const [tab, setTab] = useState(initialTab);
  const [qrFormat, setQrFormat] = useState('raw'); // 'raw' | 'shadowrocket'

  useEffect(() => {
    if (sub) {
      setTab(initialTab || 'indirect');
    }
  }, [sub, initialTab]);

  if (!sub) return null;

  const typeMeta = getSubTypeMeta(sub.subType);
  const indirectUrl = buildIndirectSubUrl(sub);
  const officialUrl = sub.url;

  const indirectEncoded =
    qrFormat === 'shadowrocket'
      ? toShadowrocketUri(indirectUrl, `${sub.name} (中转)`)
      : indirectUrl;
  const officialEncoded =
    qrFormat === 'shadowrocket'
      ? toShadowrocketUri(officialUrl, `${sub.name} (官方)`)
      : officialUrl;

  const isBoth = tab === 'both';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`max-h-[92vh] w-full overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl transition-all ${
          isBoth ? 'max-w-2xl' : 'max-w-md'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[18px] font-bold text-[#111827]">
                {sub.name} · 订阅二维码
              </h2>
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}>
                {typeMeta.shortLabel}
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-[#6b7280]">
              手机客户端扫码即可导入，支持中转缓存订阅与官方订阅切换
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs: Indirect / Official / Side-by-side */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[#f3f4f6] p-1">
            <button
              type="button"
              onClick={() => setTab('indirect')}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${
                tab === 'indirect'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              中转订阅
            </button>
            <button
              type="button"
              onClick={() => setTab('official')}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${
                tab === 'official'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              官方订阅
            </button>
            <button
              type="button"
              onClick={() => setTab('both')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${
                tab === 'both'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>双码同屏</span>
            </button>
          </div>

          {/* Client QR Format Toggle */}
          <div className="inline-flex rounded-xl bg-[#f3f4f6] p-1 text-[11.5px]">
            <button
              type="button"
              onClick={() => setQrFormat('raw')}
              title="通用链接格式 (Clash / FlClash / v2rayNG / Stash)"
              className={`rounded-lg px-2 py-1 font-medium transition ${
                qrFormat === 'raw'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              通用
            </button>
            <button
              type="button"
              onClick={() => setQrFormat('shadowrocket')}
              title="Shadowrocket 专用 sub:// 扫码格式"
              className={`rounded-lg px-2 py-1 font-medium transition ${
                qrFormat === 'shadowrocket'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              小火箭
            </button>
          </div>
        </div>

        {/* QR Code Area */}
        <div
          className={`mt-4 grid gap-4 ${
            isBoth ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(tab === 'indirect' || isBoth) && (
            <QrBlock
              title="中转缓存订阅"
              badge={sub.encrypted ? 'Token 加密 · 缓存' : 'KV 缓存'}
              icon={Shield}
              iconColor="text-emerald-600"
              rawUrl={indirectUrl}
              encodedValue={indirectEncoded}
              fileName={`${sub.slug}-indirect-qr`}
              copied={copiedKey === `indirect:${sub.id}`}
              onCopy={() => onCopyIndirect(sub)}
            />
          )}

          {(tab === 'official' || isBoth) && (
            <QrBlock
              title="官方原始订阅（备用）"
              badge={typeMeta.shortLabel}
              icon={Link2}
              iconColor="text-[#6b7280]"
              rawUrl={officialUrl}
              encodedValue={officialEncoded}
              fileName={`${sub.slug}-official-qr`}
              copied={copiedKey === `official:${sub.id}`}
              onCopy={() => onCopyOfficial(sub)}
            />
          )}
        </div>

        <p className="mt-4 text-center text-[11.5px] text-[#9ca3af]">
          二维码由浏览器本地实时生成，订阅链接不会上传至任何第三方服务
        </p>
      </div>
    </div>
  );
}
