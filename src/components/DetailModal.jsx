import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  RotateCw,
  ExternalLink,
  Pencil,
  FileText,
  AlertCircle,
  Link2,
  Shield,
  QrCode,
  Globe,
  Upload,
  Loader2,
} from 'lucide-react';
import {
  buildIndirectSubUrl,
  formatBytes,
  formatExpire,
  formatInterval,
  formatRelativeTime,
  getUsagePercent,
  getSubTypeMeta,
} from '../utils/format';
import { api } from '../api/client';

export default function DetailModal({
  sub,
  isRefreshing,
  copiedKey,
  onClose,
  onRefresh,
  onCopyIndirect,
  onCopyOfficial,
  onCopyWebsite,
  onOpenQr,
  onImportCache,
  onEdit,
}) {
  const [previewState, setPreviewState] = useState({ loading: false, data: null, error: '' });
  const [showPreview, setShowPreview] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importContent, setImportContent] = useState('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setShowPreview(false);
    setShowImport(false);
    setImportContent('');
    setPreviewState({ loading: false, data: null, error: '' });
  }, [sub?.id]);

  if (!sub) return null;

  const indirectUrl = buildIndirectSubUrl(sub);
  const used = (sub.usage?.upload || 0) + (sub.usage?.download || 0);
  const total = sub.usage?.total || 0;
  const remaining = Math.max(0, total - used);
  const percent = getUsagePercent(sub.usage);
  const expire = formatExpire(sub.usage?.expire);
  const typeMeta = getSubTypeMeta(sub.subType);

  const togglePreview = async () => {
    if (showPreview) {
      setShowPreview(false);
      return;
    }
    setShowPreview(true);
    setPreviewState({ loading: true, data: null, error: '' });
    try {
      const res = await api.previewSubscription(sub.id);
      setPreviewState({ loading: false, data: res, error: '' });
    } catch (err) {
      setPreviewState({ loading: false, data: null, error: err?.message || '读取缓存失败' });
    }
  };

  const handleImportSubmit = async () => {
    if (!importContent.trim() || importing) return;
    setImporting(true);
    try {
      await onImportCache(sub, importContent.trim());
      setShowImport(false);
      setImportContent('');
    } finally {
      setImporting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportContent(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const copiedIndirect = copiedKey === `indirect:${sub.id}`;
  const copiedOfficial = copiedKey === `official:${sub.id}`;
  const copiedWebsite = copiedKey === `website:${sub.id}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[19px] font-bold text-[#111827]">{sub.name}</h2>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}>
                {typeMeta.label}
              </span>
              {sub.isDemo && (
                <span className="rounded-md bg-[#f3f4f6] px-2 py-0.5 text-[11px] font-medium text-[#6b7280]">
                  示例数据
                </span>
              )}
            </div>
            {sub.note && <p className="mt-1 text-[13px] text-[#6b7280]">{sub.note}</p>}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onRefresh(sub)}
              disabled={isRefreshing}
              title="立即刷新缓存"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#374151] hover:bg-[#f3f4f6]"
            >
              <RotateCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(sub);
              }}
              title="编辑订阅"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#374151] hover:bg-[#f3f4f6]"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Error Alert if last sync failed */}
        {sub.lastSync?.status === 'error' && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">最近一次刷新缓存存在异常</div>
              <div className="mt-0.5 break-all opacity-90">{sub.lastSync.error}</div>
            </div>
          </div>
        )}

        {/* Official Website Quick Entry */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-[#4b5563]" />
            <span className="shrink-0 text-[12.5px] font-medium text-[#374151]">机场官网</span>
            {sub.website ? (
              <a
                href={sub.website}
                target="_blank"
                rel="noreferrer"
                className="truncate font-mono text-[12px] text-[#2563eb] hover:underline"
                title={sub.website}
              >
                {sub.website}
              </a>
            ) : (
              <span className="text-[12px] text-[#9ca3af]">暂未设置官网链接</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {sub.website ? (
              <>
                <button
                  type="button"
                  onClick={() => onCopyWebsite(sub)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white px-2 py-1 text-[11.5px] font-medium text-[#4b5563] hover:bg-[#f3f4f6]"
                >
                  {copiedWebsite ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedWebsite ? '已复制' : '复制'}</span>
                </button>
                <a
                  href={sub.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#14171d] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#272b34]"
                >
                  <span>打开官网</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(sub);
                }}
                className="rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#374151] hover:bg-[#f3f4f6]"
              >
                去填写
              </button>
            )}
          </div>
        </div>

        {/* Indirect Subscription URL (Strict Cache-Only) */}
        <div className="mt-3 rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827]">
              <Shield className="h-4 w-4 text-emerald-600" />
              <span>中转缓存订阅（推荐 · 仅读缓存）</span>
              {sub.encrypted && (
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                  Token 加密
                </span>
              )}
            </div>
            <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-[#4b5563] ring-1 ring-[#e5e7eb]">
              UA: {sub.userAgent || 'clash-verge/v2.0.3'}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#6b7280]">
            此链接仅读取 KV 缓存，绝不向官方透传请求。需要更新节点时点击手动刷新或在编辑中开启定时刷新。
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="min-w-0 flex-1 truncate rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 font-mono text-[12.5px] text-[#111827]">
              {indirectUrl}
            </div>
            <button
              type="button"
              onClick={() => onOpenQr(sub, 'indirect')}
              title="显示中转订阅二维码"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-2 text-[12.5px] font-medium text-[#374151] transition hover:bg-[#f9fafb]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>二维码</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyIndirect(sub)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium text-white transition ${
                copiedIndirect ? 'bg-emerald-600' : 'bg-[#14171d] hover:bg-[#272b34]'
              }`}
            >
              {copiedIndirect ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedIndirect ? '已复制' : '复制'}</span>
            </button>
          </div>
        </div>

        {/* Official Subscription URL (Fallback) */}
        <div className="mt-3 rounded-xl border border-[#e5e7eb] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827]">
              <Link2 className="h-4 w-4 text-[#6b7280]" />
              官方原始订阅（备用）
            </div>
            <button
              type="button"
              onClick={() => onOpenQr(sub, 'both')}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4b5563] hover:text-[#111827]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>双码同屏</span>
            </button>
          </div>
          <p className="mt-1 text-[12px] text-[#6b7280]">
            当缓存订阅出现问题时，可直接复制或扫码官方链接应急使用，无需重新登录机场官网查找。
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="min-w-0 flex-1 truncate rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-3 py-2 font-mono text-[12px] text-[#4b5563]">
              {sub.url}
            </div>
            <button
              type="button"
              onClick={() => onOpenQr(sub, 'official')}
              title="显示官方订阅二维码"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-2 text-[12.5px] font-medium text-[#374151] transition hover:bg-[#f9fafb]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>二维码</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyOfficial(sub)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition ${
                copiedOfficial
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f9fafb]'
              }`}
            >
              {copiedOfficial ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedOfficial ? '已复制' : '复制'}</span>
            </button>
          </div>
        </div>

        {/* Traffic & Cache Metadata Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#f8f9fb] px-3 py-2.5">
            <div className="text-[11.5px] text-[#6b7280]">已用流量</div>
            <div className="mt-0.5 text-[14px] font-semibold tabular-nums text-[#111827]">
              {total > 0 ? formatBytes(used) : '-'}
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f9fb] px-3 py-2.5">
            <div className="text-[11.5px] text-[#6b7280]">剩余流量</div>
            <div className="mt-0.5 text-[14px] font-semibold tabular-nums text-[#111827]">
              {total > 0 ? formatBytes(remaining) : '-'}
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f9fb] px-3 py-2.5">
            <div className="text-[11.5px] text-[#6b7280]">到期时间</div>
            <div className="mt-0.5 text-[14px] font-semibold tabular-nums text-[#111827]">
              {expire.text}
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f9fb] px-3 py-2.5">
            <div className="text-[11.5px] text-[#6b7280]">缓存更新时间</div>
            <div className="mt-0.5 text-[14px] font-semibold text-[#111827]">
              {formatRelativeTime(sub.cacheInfo?.updatedAt)}
            </div>
          </div>
        </div>

        {/* Extra Stats + Cache Preview Toggle */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6b7280]">
          <div className="flex flex-wrap items-center gap-3">
            <span>已用比例：{total > 0 ? `${percent.toFixed(1)}%` : '-'}</span>
            {sub.cacheInfo?.nodeCount !== null && sub.cacheInfo?.nodeCount !== undefined && (
              <span>识别节点：约 {sub.cacheInfo.nodeCount} 个</span>
            )}
            <span>
              定时刷新：
              {sub.autoRefreshEnabled
                ? `每 ${formatInterval(sub.refreshIntervalMinutes)}`
                : '已关闭'}
            </span>
            {sub.useFetchProxy && (
              <span className="rounded bg-[#f3f4f6] px-1.5 py-0.5 text-[11px] font-medium text-[#374151]">
                代理拉取
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setShowImport((p) => !p);
                setShowPreview(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[#374151] hover:bg-[#f3f4f6]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{showImport ? '收起手动导入' : '手动导入缓存'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowImport(false);
                togglePreview();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[#374151] hover:bg-[#f3f4f6]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{showPreview ? '收起缓存内容' : '查看缓存内容预览'}</span>
            </button>
          </div>
        </div>

        {showImport && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-[#111827]">
                手动粘贴或上传本地下载好的订阅文件（跳过上游拉取，直接写入 KV 缓存）
              </span>
              <label className="cursor-pointer rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#374151] hover:bg-[#f3f4f6]">
                选择文件
                <input
                  type="file"
                  accept=".yaml,.yml,.txt,.json,.conf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              rows={5}
              value={importContent}
              onChange={(e) => setImportContent(e.target.value)}
              placeholder="在此粘贴 Clash YAML / V2Ray Base64 / Sing-box JSON 内容..."
              className="w-full rounded-xl border border-[#e5e7eb] bg-white p-2.5 font-mono text-[11.5px] outline-none focus:border-[#14171d]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4b5563]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={importing || !importContent.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#14171d] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#272b34] disabled:opacity-50"
              >
                {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>写入缓存</span>
              </button>
            </div>
          </div>
        )}

        {showPreview && (
          <div className="mt-3 rounded-xl border border-[#e5e7eb] bg-[#14171d] p-3.5 text-[12px] text-[#e5e7eb]">
            {previewState.loading ? (
              <div className="py-4 text-center text-[#9ca3af]">正在读取缓存内容...</div>
            ) : previewState.error ? (
              <div className="text-red-400">{previewState.error}</div>
            ) : !previewState.data?.hasCache ? (
              <div className="py-3 text-center text-[#9ca3af]">
                暂无缓存内容，请先点击右上角刷新按钮从官方拉取。
              </div>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between text-[11px] text-[#9ca3af]">
                  <span>{previewState.data.contentType || 'text/plain'}</span>
                  <span>共 {previewState.data.totalLines} 行</span>
                </div>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-relaxed text-[#e5e7eb]">
                  {previewState.data.preview}
                </pre>
                {previewState.data.truncated && (
                  <div className="mt-2 text-center text-[11px] text-[#9ca3af]">
                    仅展示前 80 行预览
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
