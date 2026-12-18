import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCw,
  MoreVertical,
  Copy,
  ExternalLink,
  Pencil,
  Trash2,
  Eye,
  Link2,
  AlertCircle,
  Check,
  QrCode,
  Globe,
} from 'lucide-react';
import {
  formatUsageSummary,
  getUsagePercent,
  formatExpire,
  formatInterval,
  formatRelativeTime,
  getSubTypeMeta,
} from '../utils/format';

export default function SubscriptionCard({
  sub,
  compact = false,
  isRefreshing = false,
  copiedKey = '',
  onRefresh,
  onCopyIndirect,
  onCopyOfficial,
  onOpenQr,
  onOpenDetail,
  onEdit,
  onDelete,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const usageText = formatUsageSummary(sub.usage);
  const percent = getUsagePercent(sub.usage);
  const expireInfo = formatExpire(sub.usage?.expire);
  const hasError = sub.lastSync?.status === 'error';
  const hasUsage = Boolean(sub.usage && sub.usage.total > 0);
  const usedBytes = (sub.usage?.upload || 0) + (sub.usage?.download || 0);
  const typeMeta = getSubTypeMeta(sub.subType);

  const copiedIndirect = copiedKey === `indirect:${sub.id}`;
  const copiedOfficial = copiedKey === `official:${sub.id}`;

  return (
    <div
      onClick={() => onOpenDetail(sub)}
      className="sub-card group relative cursor-pointer px-5 py-[18px] select-none"
    >
      {/* Row 1: Title + Note + Refresh + More */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3
            className="truncate text-[17px] leading-snug font-bold tracking-[-0.015em] text-[#111827]"
            title={sub.name}
          >
            {sub.name}
          </h3>
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
            title={`订阅类型：${typeMeta.label}`}
          >
            {typeMeta.shortLabel}
          </span>
          {sub.isDemo && (
            <span className="shrink-0 rounded-md bg-[#f3f4f6] px-1.5 py-0.5 text-[11px] font-medium text-[#9ca3af]">
              示例
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {sub.note && (
            <span
              className="mr-0.5 max-w-[110px] truncate rounded-md bg-[#f4f5f7] px-2 py-0.5 text-[11.5px] text-[#6b7280] sm:max-w-[136px]"
              title={sub.note}
            >
              {sub.note}
            </span>
          )}

          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onRefresh(sub)}
              disabled={isRefreshing}
              title="立即手动从官方拉取并更新缓存"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#18181b] transition-colors hover:bg-[#f3f4f6] active:scale-95 disabled:opacity-60"
            >
              <RotateCw
                className={`h-[18px] w-[18px] ${isRefreshing ? 'animate-spin text-[#111827]' : ''}`}
                strokeWidth={2.2}
              />
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                title="更多操作"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#18181b] transition-colors hover:bg-[#f3f4f6] active:scale-95"
              >
                <MoreVertical className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-[#e5e7eb] bg-white p-1.5 shadow-lg shadow-black/8">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCopyIndirect(sub);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#111827] hover:bg-[#f3f4f6]"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#4b5563]" />
                    复制中转订阅（缓存）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCopyOfficial(sub);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[#6b7280]" />
                    复制官方订阅（备用）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenQr(sub, 'both');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#6b7280]" />
                    显示订阅二维码
                  </button>
                  <div className="my-1 border-t border-[#f3f4f6]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDetail(sub);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#6b7280]" />
                    详情与缓存预览
                  </button>
                  {sub.website && (
                    <a
                      href={sub.website}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#6b7280]" />
                      打开机场官网
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(sub);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#6b7280]" />
                    编辑订阅
                  </button>
                  <div className="my-1 border-t border-[#f3f4f6]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(sub);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除订阅
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Traffic Usage + Expiry */}
      <div className="mt-3 flex items-baseline justify-between gap-2 text-[14px] tabular-nums">
        <span
          className={`truncate font-normal transition-colors ${
            hasUsage
              ? 'text-[#1f2937] group-hover:text-[#111827]'
              : 'text-[#9ca3af]'
          }`}
        >
          {usageText}
        </span>

        <span
          className={`shrink-0 text-[13.5px] ${
            expireInfo.status === 'expired'
              ? 'font-medium text-red-600'
              : expireInfo.status === 'soon'
                ? 'font-medium text-amber-600'
                : 'text-[#374151]'
          }`}
        >
          {expireInfo.text}
        </span>
      </div>

      {/* Row 3: Monochrome Pill Progress Bar */}
      <div className="mt-2.5 h-[11px] w-full overflow-hidden rounded-full bg-[#e5e7eb]">
        {hasUsage && usedBytes > 0 && (
          <div
            className="h-full rounded-full bg-[#14171d] transition-all duration-500 ease-out"
            style={{
              width: `${Math.max(percent, 1.5)}%`,
              minWidth: '11px',
            }}
          />
        )}
      </div>

      {/* Row 4: Clean Subtle Footer for Cache Status & Quick Actions */}
      {!compact && (
        <div
          className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#f3f4f6] pt-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-[#6b7280]">
            {hasError ? (
              <span
                className="inline-flex items-center gap-1 truncate text-red-600"
                title={sub.lastSync?.error || '上次刷新失败'}
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">刷新失败</span>
              </span>
            ) : (
              <>
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    sub.cacheInfo?.hasCache ? 'bg-emerald-500' : 'bg-[#d1d5db]'
                  }`}
                />
                <span className="shrink-0 font-medium text-[#4b5563]">
                  {sub.cacheInfo?.hasCache ? '已缓存' : '待刷新'}
                </span>
                <span className="text-[#d1d5db]">·</span>
                <span
                  className="truncate"
                  title={
                    sub.autoRefreshEnabled
                      ? `定时刷新：每 ${formatInterval(sub.refreshIntervalMinutes)}`
                      : '定时刷新：已关闭'
                  }
                >
                  {formatRelativeTime(sub.cacheInfo?.updatedAt || sub.lastSync?.at)}
                  {sub.autoRefreshEnabled
                    ? ` · 每${formatInterval(sub.refreshIntervalMinutes)}`
                    : ''}
                </span>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {sub.website && (
              <a
                href={sub.website}
                target="_blank"
                rel="noreferrer"
                title={`打开机场官网：${sub.website}`}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#e5e7eb] bg-white px-2 text-[12px] font-medium text-[#4b5563] transition-all hover:border-[#d1d5db] hover:bg-[#f9fafb] hover:text-[#111827] active:scale-95"
              >
                <Globe className="h-3 w-3" />
                <span>官网</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => onOpenQr(sub, 'indirect')}
              title="显示中转与官方订阅二维码"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#e5e7eb] bg-white text-[#4b5563] transition-all hover:border-[#d1d5db] hover:bg-[#f9fafb] hover:text-[#111827] active:scale-95"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onCopyIndirect(sub)}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-all active:scale-95 ${
                copiedIndirect
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#14171d] text-white hover:bg-[#272b34]'
              }`}
              title="复制本面板提供的中转缓存订阅链接"
            >
              {copiedIndirect ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedIndirect ? '已复制' : '中转订阅'}</span>
            </button>

            <button
              type="button"
              onClick={() => onCopyOfficial(sub)}
              className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] font-medium transition-all active:scale-95 ${
                copiedOfficial
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:border-[#d1d5db] hover:bg-[#f9fafb] hover:text-[#111827]'
              }`}
              title="中转不可用时，直接复制官方原始订阅链接"
            >
              {copiedOfficial ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
              <span>{copiedOfficial ? '已复制' : '官方'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
