import React, { useEffect, useState } from 'react';
import { X, Loader2, ExternalLink, Clock, Server } from 'lucide-react';
import {
  SUB_TYPE_OPTIONS,
  UA_OPTIONS,
  buildIndirectSubUrl,
  normalizeWebsiteUrl,
} from '../utils/format';

const CUSTOM_UA_VALUE = '__custom__';
const PRESET_UA_SET = new Set(UA_OPTIONS.map((item) => item.value));

const REFRESH_INTERVAL_OPTIONS = [
  { label: '每 30 分钟', value: 30 },
  { label: '每 1 小时', value: 60 },
  { label: '每 3 小时', value: 180 },
  { label: '每 6 小时', value: 360 },
  { label: '每 12 小时', value: 720 },
  { label: '每 24 小时（每天）', value: 1440 },
  { label: '每 3 天', value: 4320 },
  { label: '每 7 天（每周）', value: 10080 },
];

function ToggleSwitch({ checked, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
        checked ? 'bg-[#14171d]' : 'bg-[#d1d5db]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export default function SubscriptionModal({
  open,
  initialData,
  security,
  onClose,
  onSubmit,
}) {
  const isEdit = Boolean(initialData);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [website, setWebsite] = useState('');
  const [slug, setSlug] = useState('');
  const [subType, setSubType] = useState('universal');
  const [uaSelect, setUaSelect] = useState('clash-verge/v2.0.3');
  const [customUa, setCustomUa] = useState('');
  const [useFetchProxy, setUseFetchProxy] = useState(false);
  const [customProxyUrl, setCustomProxyUrl] = useState('');
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [refreshIntervalMinutes, setRefreshIntervalMinutes] = useState(360);
  const [note, setNote] = useState('');
  const [autoSync, setAutoSync] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialData) {
      setName(initialData.name || '');
      setUrl(initialData.url || '');
      setWebsite(initialData.website || '');
      setSlug(initialData.slug || '');
      setSubType(initialData.subType || 'universal');
      const initUa = initialData.userAgent || 'clash-verge/v2.0.3';
      if (PRESET_UA_SET.has(initUa)) {
        setUaSelect(initUa);
        setCustomUa('');
      } else {
        setUaSelect(CUSTOM_UA_VALUE);
        setCustomUa(initUa);
      }
      setUseFetchProxy(Boolean(initialData.useFetchProxy));
      setCustomProxyUrl(initialData.customProxyUrl || '');
      setAutoRefreshEnabled(initialData.autoRefreshEnabled !== false);
      setRefreshIntervalMinutes(Number(initialData.refreshIntervalMinutes) || 360);
      setNote(initialData.note || '');
      setAutoSync(false);
    } else {
      setName('');
      setUrl('');
      setWebsite('');
      setSlug('');
      setSubType('universal');
      setUaSelect('clash-verge/v2.0.3');
      setCustomUa('');
      setUseFetchProxy(false);
      setCustomProxyUrl('');
      setAutoRefreshEnabled(true);
      setRefreshIntervalMinutes(360);
      setNote('');
      setAutoSync(true);
    }
  }, [open, initialData]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('请输入订阅名称');
      return;
    }
    if (!url.trim()) {
      setError('请输入官方订阅链接');
      return;
    }

    const finalUa =
      uaSelect === CUSTOM_UA_VALUE
        ? customUa.trim() || 'clash-verge/v2.0.3'
        : uaSelect;

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        url: url.trim(),
        website: normalizeWebsiteUrl(website),
        slug: slug.trim(),
        subType,
        userAgent: finalUa,
        useFetchProxy,
        customProxyUrl: customProxyUrl.trim(),
        autoRefreshEnabled,
        refreshIntervalMinutes: Number(refreshIntervalMinutes) || 360,
        note: note.trim(),
        autoSync,
      });
      onClose();
    } catch (err) {
      setError(err?.message || '保存失败，请检查输入');
    } finally {
      setSubmitting(false);
    }
  };

  const previewSlug = slug.trim() || '自动生成别名';
  const tokenEnabled = Boolean(security?.subTokenEnabled);
  const canReuseExistingPath =
    Boolean(isEdit && initialData?.subPath && slug.trim() === (initialData?.slug || ''));
  const previewUrl = canReuseExistingPath
    ? buildIndirectSubUrl(initialData)
    : tokenEnabled
      ? `${buildIndirectSubUrl(previewSlug)}/<加密Token>`
      : buildIndirectSubUrl(previewSlug);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-[#111827]">
              {isEdit ? '编辑机场订阅' : '添加机场订阅'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6b7280]">
              面板统一拉取并缓存到 KV，其他设备仅订阅缓存中转链接
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              订阅名称 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：良心云 / 【69云】 - IPLC专线"
              className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2.5 text-[14px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              官方订阅链接 <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://airport.example.com/api/v1/client/subscribe?token=..."
              className="w-full resize-none rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2.5 font-mono text-[12.5px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
            />
          </div>

          {/* Two Independent Dropdowns: Subscription Type & Request UA */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                订阅类型
              </label>
              <select
                value={subType}
                onChange={(e) => setSubType(e.target.value)}
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-2.5 text-[13.5px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
              >
                {SUB_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                拉取 UA
              </label>
              <select
                value={uaSelect}
                onChange={(e) => setUaSelect(e.target.value)}
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-2.5 text-[13.5px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
              >
                {UA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                <option value={CUSTOM_UA_VALUE}>自定义 UA...</option>
              </select>
            </div>
          </div>

          {uaSelect === CUSTOM_UA_VALUE && (
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-[#374151]">
                自定义 User-Agent
              </label>
              <input
                type="text"
                value={customUa}
                onChange={(e) => setCustomUa(e.target.value)}
                placeholder="例如：ClashMetaForAndroid/2.11.0"
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2 font-mono text-[12.5px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-[13px] font-medium text-[#374151]">
                  机场官网链接（可选）
                </label>
                {website.trim() && (
                  <a
                    href={normalizeWebsiteUrl(website)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[#2563eb] hover:underline"
                  >
                    打开测试
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="例如：mojie.net 或 https://example.com"
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2 text-[13.5px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                中转路径别名（可选）
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="留空自动生成随机后缀"
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2 font-mono text-[13px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#f4f5f7] px-3 py-2 text-[12px] text-[#4b5563]">
            <span className="font-medium text-[#111827]">中转缓存地址预览：</span>
            <span className="break-all font-mono">{previewUrl}</span>
          </div>

          {/* Per-Subscription Auto-Refresh Switch + Interval Select */}
          <div className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#4b5563]" />
                <div>
                  <div className="text-[13.5px] font-medium text-[#111827]">定时自动刷新</div>
                  <div className="text-[11.5px] text-[#6b7280]">
                    {autoRefreshEnabled
                      ? '开启后将按下方设定的间隔在后台自动更新缓存'
                      : '已关闭，仅在手动点击刷新按钮时更新缓存'}
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={autoRefreshEnabled}
                onChange={setAutoRefreshEnabled}
                ariaLabel="定时自动刷新开关"
              />
            </div>

            {autoRefreshEnabled && (
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#e5e7eb] pt-3">
                <label className="shrink-0 text-[13px] font-medium text-[#374151]">
                  刷新间隔
                </label>
                <select
                  value={refreshIntervalMinutes}
                  onChange={(e) => setRefreshIntervalMinutes(Number(e.target.value))}
                  className="w-48 rounded-xl border border-[#e5e7eb] bg-white px-3 py-1.5 text-[13px] text-[#111827] outline-none transition focus:border-[#14171d]"
                >
                  {REFRESH_INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* VPS Fetch Proxy Toggle (fixes Cloudflare 403) */}
          <div className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#4b5563]" />
                <div>
                  <div className="text-[13.5px] font-medium text-[#111827]">
                    通过中转代理拉取（Vercel / VPS，解决 403）
                  </div>
                  <div className="text-[11.5px] text-[#6b7280]">
                    {security?.fetchProxyEnabled
                      ? '默认使用 Cloudflare Secret FETCH_PROXY_URL 转发拉取'
                      : '遇到机场屏蔽 Cloudflare IP 返回 403 时开启'}
                  </div>
                </div>
              </div>
              <ToggleSwitch
                checked={useFetchProxy}
                onChange={setUseFetchProxy}
                ariaLabel="通过中转代理拉取开关"
              />
            </div>

            {useFetchProxy && (
              <div className="mt-3 border-t border-[#e5e7eb] pt-3">
                <label className="mb-1 block text-[12px] font-medium text-[#374151]">
                  自定义代理地址（{security?.fetchProxyEnabled ? '留空则用全局 FETCH_PROXY_URL' : '选填或先在 CF Secrets 配置 FETCH_PROXY_URL'}）
                </label>
                <input
                  type="text"
                  value={customProxyUrl}
                  onChange={(e) => setCustomProxyUrl(e.target.value)}
                  placeholder="https://your-relay.vercel.app/api/fetch"
                  className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-1.5 font-mono text-[12px] outline-none focus:border-[#14171d]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
              备注（可选）
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：限制3台设备、月付15元"
              className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2 text-[13.5px] text-[#111827] outline-none transition focus:border-[#14171d] focus:bg-white"
            />
          </div>

          {!isEdit && (
            <div className="flex items-center justify-between rounded-xl border border-[#e5e7eb] bg-white px-3.5 py-2.5">
              <span className="text-[13px] text-[#374151]">保存后立即拉取一次并生成缓存</span>
              <ToggleSwitch
                checked={autoSync}
                onChange={setAutoSync}
                ariaLabel="保存后立即拉取缓存"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e5e7eb] bg-white px-4 py-2 text-[13.5px] font-medium text-[#374151] hover:bg-[#f9fafb]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#14171d] px-4 py-2 text-[13.5px] font-medium text-white hover:bg-[#272b34] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isEdit ? '保存修改' : '添加订阅'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
