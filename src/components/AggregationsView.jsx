import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Plus,
  MoreVertical,
  Copy,
  Check,
  QrCode,
  Eye,
  Pencil,
  Trash2,
  X,
  Loader2,
  GitMerge,
  Layers,
  Shield,
  FileText,
  Download,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import {
  TARGET_FORMAT_OPTIONS,
  getTargetFormatMeta,
  buildAggSubUrl,
  copyToClipboard,
  formatUsageSummary,
  getUsagePercent,
  getSubTypeMeta,
} from '../utils/format';

const GROUPING_MODE_LABELS = {
  none: '默认精简',
  by_region: '按地区分组',
  by_source: '按机场分组',
  custom_rules: '自定义分组',
};

const GROUP_TYPE_OPTIONS = [
  { value: 'url-test', label: '自动测速 (url-test)' },
  { value: 'select', label: '手动选择 (select)' },
  { value: 'fallback', label: '故障转移 (fallback)' },
];

const PROTOCOL_FILTER_OPTIONS = [
  { value: '', label: '全部协议' },
  { value: 'ss', label: 'Shadowsocks' },
  { value: 'vmess', label: 'VMess' },
  { value: 'vless', label: 'VLESS' },
  { value: 'trojan', label: 'Trojan' },
  { value: 'hysteria2', label: 'Hysteria2' },
  { value: 'tuic', label: 'TUIC' },
];

const DEFAULT_SELECTED_REGIONS = ['reg-hk', 'reg-tw', 'reg-jp', 'reg-sg', 'reg-us'];

const COUNTRY_REGION_OPTIONS = [
  { id: 'reg-hk', label: '🇭🇰 香港' },
  { id: 'reg-tw', label: '🇹🇼 台湾' },
  { id: 'reg-jp', label: '🇯🇵 日本' },
  { id: 'reg-sg', label: '🇸🇬 新加坡' },
  { id: 'reg-us', label: '🇺🇸 美国' },
  { id: 'reg-kr', label: '🇰🇷 韩国' },
  { id: 'reg-uk', label: '🇬🇧 英国' },
  { id: 'reg-de', label: '🇩🇪 德国' },
  { id: 'reg-fr', label: '🇫🇷 法国' },
  { id: 'reg-nl', label: '🇳🇱 荷兰' },
  { id: 'reg-ca', label: '🇨🇦 加拿大' },
  { id: 'reg-au', label: '🇦🇺 澳大利亚' },
  { id: 'reg-in', label: '🇮🇳 印度' },
  { id: 'reg-tr', label: '🇹🇷 土耳其' },
  { id: 'reg-ar', label: '🇦🇷 阿根廷' },
  { id: 'reg-eu', label: '🇪🇺 欧洲' },
];

const REGION_PRESET_RULES = [
  { id: 'r-hk', name: '🇭🇰 香港节点', type: 'url-test', matchRegex: '香港|港|HK|Hong\\s?Kong', matchSourceIds: [], matchProtocols: [] },
  { id: 'r-tw', name: '🇹🇼 台湾节点', type: 'url-test', matchRegex: '台湾|台灣|台|TW|Taiwan', matchSourceIds: [], matchProtocols: [] },
  { id: 'r-jp', name: '🇯🇵 日本节点', type: 'url-test', matchRegex: '日本|日|JP|Japan|东京|大阪', matchSourceIds: [], matchProtocols: [] },
  { id: 'r-sg', name: '🇸🇬 新加坡节点', type: 'url-test', matchRegex: '新加坡|狮城|坡|SG|Singapore', matchSourceIds: [], matchProtocols: [] },
  { id: 'r-us', name: '🇺🇸 美国节点', type: 'url-test', matchRegex: '美国|美國|美|US|USA|洛杉矶|硅谷', matchSourceIds: [], matchProtocols: [] },
];

function formatGroupingSummary(grouping) {
  const mode = grouping?.mode || 'none';
  if (mode === 'by_region') {
    const count = Array.isArray(grouping?.selectedRegions)
      ? grouping.selectedRegions.length
      : DEFAULT_SELECTED_REGIONS.length;
    return `按地区分组 (${count}个)`;
  }
  if (mode === 'custom_rules') {
    return `自定义分组 (${grouping?.rules?.length || 0})`;
  }
  return GROUPING_MODE_LABELS[mode] || '默认精简';
}

function ToggleSwitch({ checked, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
        checked ? 'bg-[#14171d]' : 'bg-[#d1d5db]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function AggCard({
  agg,
  copied,
  onCopy,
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

  const fmtMeta = getTargetFormatMeta(agg.targetFormat);
  const hasUsage = Boolean(agg.combinedUsage && agg.combinedUsage.total > 0);
  const percent = getUsagePercent(agg.combinedUsage);
  const usedBytes = (agg.combinedUsage?.upload || 0) + (agg.combinedUsage?.download || 0);

  return (
    <div
      onClick={() => onOpenDetail(agg)}
      className="sub-card group relative cursor-pointer px-5 py-[18px] select-none"
    >
      {/* Row 1: Title + Target Format + Note + Menu */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3
            className="truncate text-[17px] leading-snug font-bold tracking-[-0.015em] text-[#111827]"
            title={agg.name}
          >
            {agg.name}
          </h3>
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${fmtMeta.badgeClass}`}
          >
            {fmtMeta.shortLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {agg.note && (
            <span
              className="mr-0.5 max-w-[110px] truncate rounded-md bg-[#f4f5f7] px-2 py-0.5 text-[11.5px] text-[#6b7280] sm:max-w-[136px]"
              title={agg.note}
            >
              {agg.note}
            </span>
          )}

          <div className="relative" ref={menuRef} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              title="更多操作"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#18181b] transition-colors hover:bg-[#f3f4f6] active:scale-95"
            >
              <MoreVertical className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-[#e5e7eb] bg-white p-1.5 shadow-lg shadow-black/8">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopy(agg);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-[#111827] hover:bg-[#f3f4f6]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#4b5563]" />
                  复制聚合链接
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenQr(agg);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                >
                  <QrCode className="h-3.5 w-3.5 text-[#6b7280]" />
                  显示二维码
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDetail(agg);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                >
                  <Eye className="h-3.5 w-3.5 text-[#6b7280]" />
                  详情与输出预览
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(agg);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#f3f4f6]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#6b7280]" />
                  编辑聚合
                </button>
                <div className="my-1 border-t border-[#f3f4f6]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(agg);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  删除聚合
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Combined Traffic / Sources + Active Node Count */}
      <div className="mt-3 flex items-baseline justify-between gap-2 text-[14px] tabular-nums">
        <span className="truncate text-[#374151]">
          {hasUsage ? formatUsageSummary(agg.combinedUsage) : `已选 ${agg.sourceNames.length} 个订阅`}
        </span>
        <span className="shrink-0 text-[13.5px] font-medium text-[#111827]">
          {agg.activeNodeCount} 个节点
        </span>
      </div>

      {/* Row 3: Combined Traffic Pill Bar */}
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

      {/* Row 3.5: Source Pills */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {agg.sourceNames.slice(0, 4).map((name) => (
          <span
            key={name}
            className="max-w-[120px] truncate rounded-md bg-[#f4f5f7] px-2 py-0.5 text-[11px] text-[#4b5563]"
          >
            {name}
          </span>
        ))}
        {agg.sourceNames.length > 4 && (
          <span className="rounded-md bg-[#f4f5f7] px-1.5 py-0.5 text-[11px] text-[#6b7280]">
            +{agg.sourceNames.length - 4}
          </span>
        )}
        {agg.includeCustomNodes && (
          <span className="rounded-md bg-[#f4f5f7] px-2 py-0.5 text-[11px] text-[#4b5563]">
            +手动节点
          </span>
        )}
      </div>

      {/* Row 4: Footer */}
      <div
        className="mt-3 flex items-center justify-between gap-2 border-t border-[#f3f4f6] pt-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-[#6b7280]">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate">
            {formatGroupingSummary(agg.grouping)}
            {agg.encrypted ? ' · Token 加密' : ''}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenQr(agg)}
            title="显示聚合订阅二维码"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#e5e7eb] bg-white text-[#4b5563] transition hover:border-[#d1d5db] hover:bg-[#f9fafb] hover:text-[#111827] active:scale-95"
          >
            <QrCode className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onCopy(agg)}
            className={`inline-flex h-7 items-center gap-1 rounded-full px-3 text-[12px] font-medium transition active:scale-95 ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-[#14171d] text-white hover:bg-[#272b34]'
            }`}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? '已复制' : '聚合订阅'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AggregationsView({
  subscriptions,
  security,
  refreshSignal,
  onToast,
}) {
  const [aggregations, setAggregations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState('');

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAgg, setEditingAgg] = useState(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [targetFormat, setTargetFormat] = useState('clash');
  const [sourceSubIds, setSourceSubIds] = useState([]);
  const [includeCustomNodes, setIncludeCustomNodes] = useState(false);
  const [prefixSourceName, setPrefixSourceName] = useState(true);
  const [excludeKeywords, setExcludeKeywords] = useState('');
  const [groupingMode, setGroupingMode] = useState('by_region');
  const [groupType, setGroupType] = useState('url-test');
  const [selectedRegions, setSelectedRegions] = useState([...DEFAULT_SELECTED_REGIONS]);
  const [includeOthers, setIncludeOthers] = useState(true);
  const [customRules, setCustomRules] = useState([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Detail & Preview Modal
  const [detailAgg, setDetailAgg] = useState(null);
  const [previewState, setPreviewState] = useState({ open: false, loading: false, data: null, error: '' });

  // QR Modal
  const [qrAgg, setQrAgg] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const loadAggregations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listAggregations();
      setAggregations(res.aggregations || []);
    } catch (err) {
      onToast(err?.message || '加载聚合订阅失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadAggregations();
  }, [loadAggregations, refreshSignal]);

  useEffect(() => {
    if (!qrAgg) {
      setQrDataUrl('');
      return;
    }
    const url = buildAggSubUrl(qrAgg);
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#14171d', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [qrAgg]);

  const openCreateModal = () => {
    setEditingAgg(null);
    setName('');
    setSlug('');
    setTargetFormat('clash');
    setSourceSubIds(subscriptions.map((s) => s.id));
    setIncludeCustomNodes(false);
    setPrefixSourceName(true);
    setExcludeKeywords('剩余流量|套餐到期|官网');
    setGroupingMode('by_region');
    setGroupType('url-test');
    setSelectedRegions([...DEFAULT_SELECTED_REGIONS]);
    setIncludeOthers(true);
    setCustomRules([]);
    setNote('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (agg) => {
    setEditingAgg(agg);
    setName(agg.name || '');
    setSlug(agg.slug || '');
    setTargetFormat(agg.targetFormat || 'clash');
    setSourceSubIds(agg.sourceSubIds || []);
    setIncludeCustomNodes(Boolean(agg.includeCustomNodes));
    setPrefixSourceName(agg.prefixSourceName !== false);
    setExcludeKeywords(agg.excludeKeywords || '');
    setGroupingMode(agg.grouping?.mode || 'none');
    setGroupType(agg.grouping?.groupType || 'url-test');
    setSelectedRegions(
      Array.isArray(agg.grouping?.selectedRegions)
        ? agg.grouping.selectedRegions
        : [...DEFAULT_SELECTED_REGIONS]
    );
    setIncludeOthers(agg.grouping?.includeOthers !== false);
    setCustomRules(
      Array.isArray(agg.grouping?.rules)
        ? agg.grouping.rules.map((r, i) => ({
            id: r.id || `rule-${i + 1}`,
            name: r.name || '',
            type: r.type || 'url-test',
            matchRegex: r.matchRegex || '',
            matchSourceIds: Array.isArray(r.matchSourceIds) ? r.matchSourceIds : [],
            matchProtocols: Array.isArray(r.matchProtocols) ? r.matchProtocols : [],
          }))
        : []
    );
    setNote(agg.note || '');
    setFormError('');
    setModalOpen(true);
  };

  const addCustomRule = () => {
    setCustomRules((prev) => [
      ...prev,
      {
        id: `rule-${Date.now()}-${prev.length + 1}`,
        name: '',
        type: 'url-test',
        matchRegex: '',
        matchSourceIds: [],
        matchProtocols: [],
      },
    ]);
  };

  const updateCustomRule = (idx, patch) => {
    setCustomRules((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeCustomRule = (idx) => {
    setCustomRules((prev) => prev.filter((_, i) => i !== idx));
  };

  const loadRegionPresetsIntoCustom = () => {
    setCustomRules(
      REGION_PRESET_RULES.map((r) => ({
        ...r,
        id: `${r.id}-${Date.now().toString(36)}`,
      }))
    );
  };

  const toggleRegion = (regionId) => {
    setSelectedRegions((prev) =>
      prev.includes(regionId)
        ? prev.filter((id) => id !== regionId)
        : [...prev, regionId]
    );
  };

  const toggleSourceId = (id) => {
    setSourceSubIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('请输入聚合订阅名称');
      return;
    }
    if (sourceSubIds.length === 0 && !includeCustomNodes) {
      setFormError('请至少选择一个要聚合的订阅，或开启包含手动节点');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim(),
        targetFormat,
        sourceSubIds,
        includeCustomNodes,
        prefixSourceName,
        excludeKeywords: excludeKeywords.trim(),
        grouping: {
          mode: groupingMode,
          groupType,
          selectedRegions,
          includeOthers,
          rules: customRules
            .filter((r) => r.name.trim())
            .map((r) => ({
              ...r,
              name: r.name.trim(),
              matchRegex: r.matchRegex.trim(),
            })),
        },
        note: note.trim(),
      };

      if (editingAgg) {
        const res = await api.updateAggregation(editingAgg.id, payload);
        setAggregations((prev) =>
          prev.map((a) => (a.id === editingAgg.id ? res.aggregation : a))
        );
        onToast(`已更新聚合订阅「${res.aggregation.name}」`);
      } else {
        const res = await api.createAggregation(payload);
        setAggregations((prev) => [res.aggregation, ...prev]);
        onToast(`已创建聚合订阅「${res.aggregation.name}」`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err?.message || '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (agg) => {
    if (!window.confirm(`确定删除聚合订阅「${agg.name}」吗？（不会删除原本的来源订阅）`)) {
      return;
    }
    try {
      await api.deleteAggregation(agg.id);
      setAggregations((prev) => prev.filter((a) => a.id !== agg.id));
      if (detailAgg?.id === agg.id) setDetailAgg(null);
      onToast(`已删除聚合订阅「${agg.name}」`);
    } catch (err) {
      onToast(err?.message || '删除失败', 'error');
    }
  };

  const handleCopy = async (agg) => {
    try {
      await copyToClipboard(buildAggSubUrl(agg));
      setCopiedId(agg.id);
      onToast(`已复制「${agg.name}」聚合订阅链接`);
      setTimeout(() => setCopiedId((prev) => (prev === agg.id ? '' : prev)), 1800);
    } catch {
      onToast('复制失败', 'error');
    }
  };

  const openDetail = (agg) => {
    setDetailAgg(agg);
    setPreviewState({ open: false, loading: false, data: null, error: '' });
  };

  const toggleDetailPreview = async () => {
    if (!detailAgg) return;
    if (previewState.open) {
      setPreviewState({ open: false, loading: false, data: null, error: '' });
      return;
    }
    setPreviewState({ open: true, loading: true, data: null, error: '' });
    try {
      const res = await api.previewAggregation(detailAgg.id);
      setPreviewState({ open: true, loading: false, data: res, error: '' });
    } catch (err) {
      setPreviewState({ open: true, loading: false, data: null, error: err?.message || '生成预览失败' });
    }
  };

  const previewSlug = slug.trim() || '自动生成别名';
  const canReusePath = Boolean(editingAgg?.aggPath && slug.trim() === (editingAgg?.slug || ''));
  const previewAggUrl = canReusePath
    ? buildAggSubUrl(editingAgg)
    : security?.subTokenEnabled
      ? `${buildAggSubUrl(previewSlug)}/<加密Token>`
      : buildAggSubUrl(previewSlug);

  return (
    <div className="space-y-4">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e5e7eb] bg-white/85 px-4 py-3">
        <div className="text-[13px] text-[#4b5563]">
          共 <span className="font-semibold text-[#111827]">{aggregations.length}</span> 个聚合订阅 ·
          将多个已缓存订阅的节点自动合并并转换为目标代理内核格式
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#14171d] px-3.5 text-[12.5px] font-medium text-white shadow-xs transition hover:bg-[#272b34] active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>新建聚合订阅</span>
        </button>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-[156px] animate-pulse rounded-[18px] border border-[#ebedf0] bg-white p-5"
            />
          ))}
        </div>
      ) : aggregations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d1d5db] bg-white/75 px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3f4f6] text-[#6b7280]">
            <GitMerge className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-[15px] font-semibold text-[#111827]">
            还没有创建任何聚合订阅
          </h3>
          <p className="mt-1 max-w-md text-[13px] text-[#6b7280]">
            把多个机场的节点合并成一条订阅链接，自动转换为 Clash / V2Ray / Sing-box 等对应内核格式，客户端只需导入这一条链接。
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#14171d] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#272b34]"
          >
            <Plus className="h-4 w-4" />
            <span>创建第一个聚合订阅</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {aggregations.map((agg) => (
            <AggCard
              key={agg.id}
              agg={agg}
              copied={copiedId === agg.id}
              onCopy={handleCopy}
              onOpenQr={setQrAgg}
              onOpenDetail={openDetail}
              onEdit={openEditModal}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Aggregation Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[18px] font-bold text-[#111827]">
                  {editingAgg ? '编辑聚合订阅' : '新建聚合订阅'}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#6b7280]">
                  选择多个来源订阅合并为一条链接，并自动转换为目标内核格式
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                  聚合订阅名称 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：主力全机场聚合 / 手机轻量聚合"
                  className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2.5 text-[14px] outline-none focus:border-[#14171d] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                    输出内核格式
                  </label>
                  <select
                    value={targetFormat}
                    onChange={(e) => setTargetFormat(e.target.value)}
                    className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-2.5 text-[13.5px] outline-none focus:border-[#14171d] focus:bg-white"
                  >
                    {TARGET_FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                    聚合路径别名（可选）
                  </label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="例如：all-clash"
                    className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2.5 font-mono text-[13px] outline-none focus:border-[#14171d] focus:bg-white"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#f4f5f7] px-3 py-2 text-[12px] text-[#4b5563]">
                <span className="font-medium text-[#111827]">聚合订阅地址预览：</span>
                <span className="break-all font-mono">{previewAggUrl}</span>
              </div>

              {/* Source Subscriptions Multi-Select */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[13px] font-medium text-[#374151]">
                    选择要聚合的来源订阅（已选 {sourceSubIds.length} 个）
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSourceSubIds(
                        sourceSubIds.length === subscriptions.length
                          ? []
                          : subscriptions.map((s) => s.id)
                      )
                    }
                    className="text-[12px] font-medium text-[#4b5563] hover:text-[#111827]"
                  >
                    {sourceSubIds.length === subscriptions.length ? '取消全选' : '全选'}
                  </button>
                </div>

                <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-2.5">
                  {subscriptions.length === 0 ? (
                    <div className="py-4 text-center text-[12.5px] text-[#9ca3af]">
                      暂无来源订阅，请先在「订阅管理」中添加
                    </div>
                  ) : (
                    subscriptions.map((sub) => {
                      const checked = sourceSubIds.includes(sub.id);
                      const typeMeta = getSubTypeMeta(sub.subType);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => toggleSourceId(sub.id)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                            checked
                              ? 'border-[#14171d] bg-white shadow-xs'
                              : 'border-transparent bg-white/60 hover:bg-white'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-[#14171d] bg-[#14171d] text-white'
                                  : 'border-[#d1d5db] bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                            <span className="truncate text-[13px] font-medium text-[#111827]">
                              {sub.name}
                            </span>
                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}>
                              {typeMeta.shortLabel}
                            </span>
                          </div>
                          <span className="shrink-0 text-[11.5px] text-[#6b7280]">
                            {sub.cacheInfo?.hasCache ? '已缓存' : '未缓存'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Node Processing Options */}
              <div className="space-y-3 rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-medium text-[#111827]">包含手动添加的节点</div>
                    <div className="text-[11.5px] text-[#6b7280]">
                      同时合并「节点管理」中手动添加的自建/独立节点
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={includeCustomNodes}
                    onChange={setIncludeCustomNodes}
                    ariaLabel="包含手动节点"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#e5e7eb] pt-3">
                  <div>
                    <div className="text-[13px] font-medium text-[#111827]">自动添加来源机场前缀</div>
                    <div className="text-[11.5px] text-[#6b7280]">
                      如 <code className="font-mono">[良心云] 香港 01</code>，防止多机场节点重名冲突
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={prefixSourceName}
                    onChange={setPrefixSourceName}
                    ariaLabel="自动添加来源前缀"
                  />
                </div>

                <div className="border-t border-[#e5e7eb] pt-3">
                  <label className="mb-1 block text-[12.5px] font-medium text-[#374151]">
                    排除关键词（可选，用 | 分隔或正则）
                  </label>
                  <input
                    type="text"
                    value={excludeKeywords}
                    onChange={(e) => setExcludeKeywords(e.target.value)}
                    placeholder="例如：剩余流量|套餐到期|官网"
                    className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-1.5 font-mono text-[12px] outline-none focus:border-[#14171d]"
                  />
                </div>
              </div>

              {/* Node Grouping Rules & Optional Routing Rules */}
              <div className="space-y-3 rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#4b5563]" />
                    <span>节点分组规则</span>
                  </div>
                  {!['clash', 'singbox', 'surge'].includes(targetFormat) && (
                    <span className="text-[11px] text-amber-600">
                      仅 Clash / Sing-box / Surge 支持分组
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#374151]">
                      分组模式
                    </label>
                    <select
                      value={groupingMode}
                      onChange={(e) => setGroupingMode(e.target.value)}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#14171d]"
                    >
                      <option value="none">默认精简（自动选择 + 手动选择）</option>
                      <option value="by_region">按地区自动分组（自选国家/地区）</option>
                      <option value="by_source">按来源机场分组（含多机场故障转移）</option>
                      <option value="custom_rules">自定义分组规则</option>
                    </select>
                  </div>

                  {(groupingMode === 'by_region' || groupingMode === 'by_source') && (
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#374151]">
                        各分组选节点策略
                      </label>
                      <select
                        value={groupType}
                        onChange={(e) => setGroupType(e.target.value)}
                        className="w-full rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#14171d]"
                      >
                        {GROUP_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Selectable Country / Region Checkboxes */}
                {groupingMode === 'by_region' && (
                  <div className="space-y-2 border-t border-[#e5e7eb] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#374151]">
                        勾选需要生成的国家/地区分组（已选 {selectedRegions.length} 个）
                      </span>
                      <div className="flex items-center gap-2 text-[11.5px]">
                        <button
                          type="button"
                          onClick={() => setSelectedRegions([...DEFAULT_SELECTED_REGIONS])}
                          className="font-medium text-[#4b5563] hover:text-[#111827]"
                        >
                          常用5个
                        </button>
                        <span className="text-[#d1d5db]">|</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedRegions(COUNTRY_REGION_OPTIONS.map((r) => r.id))
                          }
                          className="font-medium text-[#4b5563] hover:text-[#111827]"
                        >
                          全选
                        </button>
                        <span className="text-[#d1d5db]">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedRegions([])}
                          className="font-medium text-[#6b7280] hover:text-[#111827]"
                        >
                          清空
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {COUNTRY_REGION_OPTIONS.map((region) => {
                        const checked = selectedRegions.includes(region.id);
                        return (
                          <button
                            key={region.id}
                            type="button"
                            onClick={() => toggleRegion(region.id)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[12px] transition ${
                              checked
                                ? 'border-[#14171d] bg-[#14171d] font-medium text-white'
                                : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:border-[#d1d5db]'
                            }`}
                          >
                            <span
                              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-white/40 bg-white/20 text-white'
                                  : 'border-[#d1d5db] bg-white'
                              }`}
                            >
                              {checked && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <span className="truncate">{region.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Custom Grouping Rules Builder */}
                {groupingMode === 'custom_rules' && (
                  <div className="space-y-2 border-t border-[#e5e7eb] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#4b5563]">
                        规则列表（共 {customRules.length} 条，无匹配节点的分组会自动隐藏）
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={loadRegionPresetsIntoCustom}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#374151] hover:bg-[#f3f4f6]"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>导入常用地区</span>
                        </button>
                        <button
                          type="button"
                          onClick={addCustomRule}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#14171d] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#272b34]"
                        >
                          <Plus className="h-3 w-3" />
                          <span>新增分组</span>
                        </button>
                      </div>
                    </div>

                    {customRules.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#d1d5db] bg-white py-4 text-center text-[12px] text-[#9ca3af]">
                        暂无自定义分组，可点击上方「导入常用地区」或「新增分组」开始配置
                      </div>
                    ) : (
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                        {customRules.map((rule, idx) => (
                          <div
                            key={rule.id}
                            className="space-y-2 rounded-xl border border-[#e5e7eb] bg-white p-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={rule.name}
                                onChange={(e) => updateCustomRule(idx, { name: e.target.value })}
                                placeholder="分组名称，如 ⚡ 专线节点"
                                className="min-w-0 flex-1 rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#14171d] focus:bg-white"
                              />
                              <select
                                value={rule.type}
                                onChange={(e) => updateCustomRule(idx, { type: e.target.value })}
                                className="w-36 shrink-0 rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-2 py-1.5 text-[12px] outline-none focus:border-[#14171d]"
                              >
                                {GROUP_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => removeCustomRule(idx)}
                                title="删除该规则"
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                              <input
                                type="text"
                                value={rule.matchRegex}
                                onChange={(e) =>
                                  updateCustomRule(idx, { matchRegex: e.target.value })
                                }
                                placeholder="关键词/正则，如 港|HK|IPLC"
                                className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-2.5 py-1 font-mono text-[11.5px] outline-none focus:border-[#14171d] focus:bg-white"
                              />
                              <select
                                value={rule.matchSourceIds?.[0] || ''}
                                onChange={(e) =>
                                  updateCustomRule(idx, {
                                    matchSourceIds: e.target.value ? [e.target.value] : [],
                                  })
                                }
                                className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-2 py-1 text-[11.5px] outline-none focus:border-[#14171d]"
                              >
                                <option value="">全部来源</option>
                                {subscriptions.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    仅：{s.name}
                                  </option>
                                ))}
                                <option value="custom">仅：手动节点</option>
                              </select>
                              <select
                                value={rule.matchProtocols?.[0] || ''}
                                onChange={(e) =>
                                  updateCustomRule(idx, {
                                    matchProtocols: e.target.value ? [e.target.value] : [],
                                  })
                                }
                                className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-2 py-1 text-[11.5px] outline-none focus:border-[#14171d]"
                              >
                                {PROTOCOL_FILTER_OPTIONS.map((opt) => (
                                  <option key={opt.value || 'all'} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {(groupingMode === 'by_region' || groupingMode === 'custom_rules') && (
                  <div className="flex items-center justify-between gap-2 border-t border-[#e5e7eb] pt-2.5">
                    <span className="text-[12.5px] text-[#374151]">
                      未勾选/未匹配的节点自动归入「🌐 其他{groupingMode === 'by_region' ? '地区' : '节点'}」
                    </span>
                    <ToggleSwitch
                      checked={includeOthers}
                      onChange={setIncludeOthers}
                      ariaLabel="包含其他兜底分组"
                    />
                  </div>
                )}

                <p className="border-t border-[#e5e7eb] pt-2 text-[11.5px] text-[#6b7280]">
                  生成顺序：1. ♻️ 自动选择 → 2. 🖐 手动选择 → 3. 已勾选的地区/来源/自定义分组
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[#374151]">
                  备注（可选）
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="例如：电脑 Clash Verge 主用"
                  className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3.5 py-2 text-[13.5px] outline-none focus:border-[#14171d] focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
                  <span>{editingAgg ? '保存修改' : '创建聚合'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Output Preview Modal */}
      {detailAgg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          onClick={() => setDetailAgg(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-[19px] font-bold text-[#111827]">
                    {detailAgg.name}
                  </h2>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      getTargetFormatMeta(detailAgg.targetFormat).badgeClass
                    }`}
                  >
                    {getTargetFormatMeta(detailAgg.targetFormat).label}
                  </span>
                </div>
                {detailAgg.note && (
                  <p className="mt-1 text-[13px] text-[#6b7280]">{detailAgg.note}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailAgg;
                    setDetailAgg(null);
                    openEditModal(target);
                  }}
                  title="编辑聚合"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#374151] hover:bg-[#f3f4f6]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDetailAgg(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Aggregated URL */}
            <div className="mt-4 rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827]">
                  <Shield className="h-4 w-4 text-emerald-600" />
                  <span>聚合订阅地址</span>
                  {detailAgg.encrypted && (
                    <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                      Token 加密
                    </span>
                  )}
                </div>
                <span className="text-[11.5px] text-[#6b7280]">
                  有效节点 {detailAgg.activeNodeCount} 个
                </span>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <div className="min-w-0 flex-1 truncate rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 font-mono text-[12.5px] text-[#111827]">
                  {buildAggSubUrl(detailAgg)}
                </div>
                <button
                  type="button"
                  onClick={() => setQrAgg(detailAgg)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-2 text-[12.5px] font-medium text-[#374151] hover:bg-[#f9fafb]"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>二维码</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(detailAgg)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium text-white ${
                    copiedId === detailAgg.id ? 'bg-emerald-600' : 'bg-[#14171d] hover:bg-[#272b34]'
                  }`}
                >
                  {copiedId === detailAgg.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedId === detailAgg.id ? '已复制' : '复制'}</span>
                </button>
              </div>
            </div>

            {/* Sources & Grouping Info */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f8f9fb] p-3.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#374151]">
                  <Layers className="h-3.5 w-3.5" />
                  <span>聚合来源 ({detailAgg.sourceNames.length})</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {detailAgg.sourceNames.map((n) => (
                    <span
                      key={n}
                      className="rounded-md bg-white px-2 py-0.5 text-[11.5px] text-[#374151] ring-1 ring-[#e5e7eb]"
                    >
                      {n}
                    </span>
                  ))}
                  {detailAgg.includeCustomNodes && (
                    <span className="rounded-md bg-white px-2 py-0.5 text-[11.5px] text-[#374151] ring-1 ring-[#e5e7eb]">
                      手动节点
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#f8f9fb] p-3.5">
                <div className="flex items-center justify-between text-[12px] font-semibold text-[#374151]">
                  <span className="flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    节点分组规则
                  </span>
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-[#4b5563] ring-1 ring-[#e5e7eb]">
                    {GROUPING_MODE_LABELS[detailAgg.grouping?.mode] || '默认精简'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11.5px] text-[#6b7280]">
                  {detailAgg.grouping?.mode === 'by_region' &&
                    `已选 ${detailAgg.grouping?.selectedRegions?.length ?? DEFAULT_SELECTED_REGIONS.length} 个国家/地区 · 策略：${detailAgg.grouping.groupType || 'url-test'}`}
                  {detailAgg.grouping?.mode === 'by_source' &&
                    `按来源机场分组（含故障转移） · 策略：${detailAgg.grouping.groupType || 'url-test'}`}
                  {detailAgg.grouping?.mode === 'custom_rules' &&
                    `自定义规则 ${detailAgg.grouping?.rules?.length || 0} 条`}
                  {(!detailAgg.grouping?.mode || detailAgg.grouping?.mode === 'none') &&
                    '默认分组（♻️ 自动选择 → 🖐 手动选择）'}
                </p>
              </div>
            </div>

            {/* Converted Output Preview */}
            <div className="mt-4 flex items-center justify-between text-[12px] text-[#6b7280]">
              <span>
                {detailAgg.excludeKeywords ? `已配置排除词：${detailAgg.excludeKeywords}` : '自动跳过节点管理中已禁用的节点'}
              </span>
              <button
                type="button"
                onClick={toggleDetailPreview}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-[#374151] hover:bg-[#f3f4f6]"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{previewState.open ? '收起转换预览' : '查看转换后配置预览'}</span>
              </button>
            </div>

            {previewState.open && (
              <div className="mt-3 rounded-xl border border-[#e5e7eb] bg-[#14171d] p-3.5 text-[12px] text-[#e5e7eb]">
                {previewState.loading ? (
                  <div className="py-5 text-center text-[#9ca3af]">正在实时聚合转换...</div>
                ) : previewState.error ? (
                  <div className="text-red-400">{previewState.error}</div>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between text-[11px] text-[#9ca3af]">
                      <span>
                        格式: {previewState.data?.targetFormat?.toUpperCase()} · 已转换{' '}
                        {previewState.data?.convertedCount} 个节点
                        {previewState.data?.groupCount > 0
                          ? ` · ${previewState.data.groupCount} 个策略组`
                          : ''}
                      </span>
                      <span>共 {previewState.data?.totalLines} 行</span>
                    </div>
                    <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-relaxed">
                      {previewState.data?.preview}
                    </pre>
                    {previewState.data?.truncated && (
                      <div className="mt-2 text-center text-[11px] text-[#9ca3af]">
                        仅展示前 120 行预览
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Aggregation QR Modal */}
      {qrAgg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          onClick={() => setQrAgg(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="truncate text-[17px] font-bold text-[#111827]">
                {qrAgg.name} · 二维码
              </h3>
              <button
                type="button"
                onClick={() => setQrAgg(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-2xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
              <div className="flex h-[216px] w-[216px] items-center justify-center rounded-2xl border border-[#ebedf0] bg-white p-3">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={qrAgg.name} className="h-full w-full object-contain" />
                ) : (
                  <div className="h-full w-full animate-pulse rounded-lg bg-[#f3f4f6]" />
                )}
              </div>

              <div className="mt-3 w-full truncate rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-1.5 text-center font-mono text-[11.5px] text-[#4b5563]">
                {buildAggSubUrl(qrAgg)}
              </div>

              <div className="mt-3 flex w-full gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(qrAgg)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#14171d] py-2 text-[12.5px] font-medium text-white hover:bg-[#272b34]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>复制链接</span>
                </button>
                <button
                  type="button"
                  disabled={!qrDataUrl}
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = qrDataUrl;
                    a.download = `${qrAgg.slug}-agg-qr.png`;
                    a.click();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-[12.5px] font-medium text-[#374151] hover:bg-[#f9fafb]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>保存</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
