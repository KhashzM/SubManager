import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  ArrowLeftRight,
  RotateCw,
  Trash2,
  Pencil,
  Check,
  X,
  Copy,
  Download,
  FilterX,
  Loader2,
  Server,
} from 'lucide-react';
import { api } from '../api/client';
import { TARGET_FORMAT_OPTIONS, copyToClipboard } from '../utils/format';

const PROTOCOL_BADGE = {
  ss: 'bg-sky-50 text-sky-700',
  vmess: 'bg-violet-50 text-violet-700',
  vless: 'bg-emerald-50 text-emerald-700',
  trojan: 'bg-amber-50 text-amber-700',
  hysteria2: 'bg-rose-50 text-rose-700',
  tuic: 'bg-indigo-50 text-indigo-700',
  socks5: 'bg-[#f3f4f6] text-[#4b5563]',
  http: 'bg-[#f3f4f6] text-[#4b5563]',
};

const INFO_NODE_REGEX = /(剩余|流量|到期|过期|官网|网址|重置|距离下次|续费|群组|通知|频道|公告|订阅)/i;

export default function NodesView({ subscriptions, onToast, onNodesChanged }) {
  const [nodes, setNodes] = useState([]);
  const [summary, setSummary] = useState({ total: 0, enabled: 0, disabled: 0, protocols: {} });
  const [loading, setLoading] = useState(true);

  const [sourceFilter, setSourceFilter] = useState('all');
  const [protocolFilter, setProtocolFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [selectedUids, setSelectedUids] = useState(() => new Set());
  const [editingUid, setEditingUid] = useState(null);
  const [editingName, setEditingName] = useState('');

  // Add custom nodes modal
  const [addOpen, setAddOpen] = useState(false);
  const [customUris, setCustomUris] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);

  // Format converter modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertMode, setConvertMode] = useState('nodes'); // 'nodes' | 'raw'
  const [convertTargetUids, setConvertTargetUids] = useState([]);
  const [convertRawInput, setConvertRawInput] = useState('');
  const [convertFormat, setConvertFormat] = useState('clash');
  const [convertPrefix, setConvertPrefix] = useState(false);
  const [convertResult, setConvertResult] = useState(null);
  const [converting, setConverting] = useState(false);

  const loadNodes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listNodes();
      setNodes(res.nodes || []);
      setSummary(res.summary || { total: 0, enabled: 0, disabled: 0, protocols: {} });
    } catch (err) {
      onToast(err?.message || '加载节点列表失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadNodes();
  }, [loadNodes]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nodes.filter((n) => {
      if (sourceFilter !== 'all' && n.sourceSubId !== sourceFilter) return false;
      if (protocolFilter !== 'all' && n.protocol !== protocolFilter) return false;
      if (statusFilter === 'enabled' && !n.enabled) return false;
      if (statusFilter === 'disabled' && n.enabled) return false;
      if (q) {
        const hay = `${n.name} ${n.originalName} ${n.server} ${n.port} ${n.sourceSubName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [nodes, sourceFilter, protocolFilter, statusFilter, search]);

  const protocolOptions = useMemo(() => {
    const keys = Object.keys(summary.protocols || {}).sort();
    return keys;
  }, [summary.protocols]);

  const handleToggleNode = async (node) => {
    const nextEnabled = !node.enabled;
    setNodes((prev) =>
      prev.map((n) => (n.uid === node.uid ? { ...n, enabled: nextEnabled } : n))
    );
    try {
      await api.updateNodeOverrides([{ uid: node.uid, enabled: nextEnabled }]);
      setSummary((prev) => ({
        ...prev,
        enabled: prev.enabled + (nextEnabled ? 1 : -1),
        disabled: prev.disabled + (nextEnabled ? -1 : 1),
      }));
      onNodesChanged?.();
    } catch (err) {
      loadNodes();
      onToast(err?.message || '更新节点状态失败', 'error');
    }
  };

  const handleBatchToggle = async (targetEnabled) => {
    const uids = Array.from(selectedUids);
    if (uids.length === 0) return;
    try {
      await api.updateNodeOverrides(uids.map((uid) => ({ uid, enabled: targetEnabled })));
      await loadNodes();
      onNodesChanged?.();
      onToast(`已${targetEnabled ? '启用' : '禁用'} ${uids.length} 个节点`);
    } catch (err) {
      onToast(err?.message || '批量更新失败', 'error');
    }
  };

  const handleDisableInfoNodes = async () => {
    const infoNodes = nodes.filter((n) => n.enabled && INFO_NODE_REGEX.test(n.name));
    if (infoNodes.length === 0) {
      onToast('未检测到需要屏蔽的流量/公告类提示节点');
      return;
    }
    try {
      await api.updateNodeOverrides(infoNodes.map((n) => ({ uid: n.uid, enabled: false })));
      await loadNodes();
      onNodesChanged?.();
      onToast(`已自动禁用 ${infoNodes.length} 个提示信息节点`);
    } catch (err) {
      onToast(err?.message || '操作失败', 'error');
    }
  };

  const handleSaveRename = async (node) => {
    const trimmed = editingName.trim();
    const customName = trimmed === node.originalName ? '' : trimmed;
    setEditingUid(null);
    try {
      await api.updateNodeOverrides([{ uid: node.uid, customName }]);
      setNodes((prev) =>
        prev.map((n) =>
          n.uid === node.uid
            ? { ...n, customName, name: customName || n.originalName }
            : n
        )
      );
      onNodesChanged?.();
      onToast('节点名称已更新');
    } catch (err) {
      onToast(err?.message || '重命名失败', 'error');
    }
  };

  const handleAddCustom = async (e) => {
    e.preventDefault();
    if (!customUris.trim()) return;
    setAddingCustom(true);
    try {
      const res = await api.addCustomNodes(customUris.trim());
      setAddOpen(false);
      setCustomUris('');
      await loadNodes();
      onNodesChanged?.();
      onToast(`成功解析并添加 ${res.addedCount} 个手动节点`);
    } catch (err) {
      onToast(err?.message || '添加节点失败', 'error');
    } finally {
      setAddingCustom(false);
    }
  };

  const handleDeleteCustom = async (node) => {
    if (!window.confirm(`确定删除手动节点「${node.name}」吗？`)) return;
    try {
      await api.deleteCustomNode(node.uid);
      await loadNodes();
      onNodesChanged?.();
      onToast(`已删除节点「${node.name}」`);
    } catch (err) {
      onToast(err?.message || '删除失败', 'error');
    }
  };

  const openConverterFor = (uids, mode = 'nodes') => {
    setConvertMode(mode);
    setConvertTargetUids(uids);
    setConvertResult(null);
    setConvertOpen(true);
  };

  const runConvert = async (fmt = convertFormat, mode = convertMode, uids = convertTargetUids, prefix = convertPrefix) => {
    setConverting(true);
    setConvertResult(null);
    try {
      const payload =
        mode === 'raw'
          ? { rawText: convertRawInput, targetFormat: fmt }
          : { uids, targetFormat: fmt, prefixSourceName: prefix };
      const res = await api.convertNodes(payload);
      setConvertResult(res);
    } catch (err) {
      onToast(err?.message || '格式转换失败', 'error');
    } finally {
      setConverting(false);
    }
  };

  useEffect(() => {
    if (convertOpen && convertMode === 'nodes' && convertTargetUids.length > 0) {
      runConvert(convertFormat, 'nodes', convertTargetUids, convertPrefix);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convertOpen, convertFormat, convertPrefix]);

  const allFilteredSelected =
    filteredNodes.length > 0 && filteredNodes.every((n) => selectedUids.has(n.uid));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const next = new Set(selectedUids);
      filteredNodes.forEach((n) => next.delete(n.uid));
      setSelectedUids(next);
    } else {
      const next = new Set(selectedUids);
      filteredNodes.forEach((n) => next.add(n.uid));
      setSelectedUids(next);
    }
  };

  const toggleSelectOne = (uid) => {
    const next = new Set(selectedUids);
    if (next.has(uid)) next.delete(uid);
    else next.add(uid);
    setSelectedUids(next);
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar Card */}
      <div className="rounded-[18px] border border-[#ebedf0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#4b5563]">
            <span className="font-semibold text-[#111827]">全部节点 {summary.total}</span>
            <span className="text-[#d1d5db]">·</span>
            <span className="text-emerald-700">已启用 {summary.enabled}</span>
            <span className="text-[#d1d5db]">·</span>
            <span className="text-[#9ca3af]">已禁用 {summary.disabled}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDisableInfoNodes}
              title="自动屏蔽含剩余流量/到期/官网等提示类假节点"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3 text-[12.5px] font-medium text-[#374151] hover:bg-[#f9fafb]"
            >
              <FilterX className="h-3.5 w-3.5" />
              <span>屏蔽信息节点</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const targetUids =
                  selectedUids.size > 0
                    ? Array.from(selectedUids)
                    : filteredNodes.filter((n) => n.enabled).map((n) => n.uid);
                openConverterFor(targetUids, targetUids.length > 0 ? 'nodes' : 'raw');
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3 text-[12.5px] font-medium text-[#111827] hover:bg-[#f9fafb]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>格式转换</span>
            </button>

            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#14171d] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#272b34]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>手动节点</span>
            </button>

            <button
              type="button"
              onClick={loadNodes}
              title="重新从缓存解析节点"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f9fafb]"
            >
              <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9ca3af]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索节点名 / 地址..."
              className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] py-1.5 pl-8 pr-3 text-[13px] outline-none focus:border-[#14171d] focus:bg-white"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-1.5 text-[13px] text-[#111827] outline-none focus:border-[#14171d] focus:bg-white"
          >
            <option value="all">全部来源订阅</option>
            {subscriptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="custom">手动节点</option>
          </select>

          <select
            value={protocolFilter}
            onChange={(e) => setProtocolFilter(e.target.value)}
            className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-1.5 text-[13px] text-[#111827] outline-none focus:border-[#14171d] focus:bg-white"
          >
            <option value="all">全部协议</option>
            {protocolOptions.map((p) => (
              <option key={p} value={p}>
                {p.toUpperCase()} ({summary.protocols[p]})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-1.5 text-[13px] text-[#111827] outline-none focus:border-[#14171d] focus:bg-white"
          >
            <option value="all">全部状态</option>
            <option value="enabled">仅已启用</option>
            <option value="disabled">仅已禁用</option>
          </select>
        </div>

        {/* Batch Action Bar */}
        {selectedUids.size > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f4f5f7] px-3 py-2 text-[12.5px]">
            <span className="font-medium text-[#111827]">已选择 {selectedUids.size} 个节点</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleBatchToggle(true)}
                className="rounded-lg bg-white px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-[#e5e7eb] hover:bg-emerald-50"
              >
                批量启用
              </button>
              <button
                type="button"
                onClick={() => handleBatchToggle(false)}
                className="rounded-lg bg-white px-2.5 py-1 font-medium text-[#4b5563] ring-1 ring-[#e5e7eb] hover:bg-[#f3f4f6]"
              >
                批量禁用
              </button>
              <button
                type="button"
                onClick={() => openConverterFor(Array.from(selectedUids), 'nodes')}
                className="rounded-lg bg-[#14171d] px-2.5 py-1 font-medium text-white hover:bg-[#272b34]"
              >
                转换已选节点
              </button>
              <button
                type="button"
                onClick={() => setSelectedUids(new Set())}
                className="px-2 py-1 text-[#6b7280] hover:text-[#111827]"
              >
                清空选择
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nodes Table / List */}
      <div className="overflow-hidden rounded-[18px] border border-[#ebedf0] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#f3f4f6] bg-[#fafafa] px-4 py-2.5 text-[12px] font-medium text-[#6b7280]">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleSelectAll}
              className="h-3.5 w-3.5 rounded accent-[#14171d]"
            />
            <span>节点名称 / 来源（共匹配 {filteredNodes.length} 个）</span>
          </label>
          <span>状态与操作</span>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-[#f3f4f6]" />
            ))}
          </div>
        ) : filteredNodes.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Server className="h-8 w-8 text-[#d1d5db]" />
            <p className="mt-2.5 text-[14px] font-medium text-[#374151]">暂无符合条件的节点</p>
            <p className="mt-1 text-[12.5px] text-[#9ca3af]">
              请先在「订阅管理」刷新缓存，或点击上方「手动节点」粘贴节点链接
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#f3f4f6]">
            {filteredNodes.map((node) => {
              const isEditing = editingUid === node.uid;
              return (
                <div
                  key={node.uid}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#fafafa] ${
                    node.enabled ? '' : 'opacity-55'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedUids.has(node.uid)}
                      onChange={() => toggleSelectOne(node.uid)}
                      className="h-3.5 w-3.5 shrink-0 rounded accent-[#14171d]"
                    />

                    <span
                      className={`w-14 shrink-0 rounded-md py-0.5 text-center text-[10.5px] font-semibold uppercase ${
                        PROTOCOL_BADGE[node.protocol] || 'bg-[#f3f4f6] text-[#4b5563]'
                      }`}
                    >
                      {node.protocol === 'hysteria2' ? 'HY2' : node.protocol}
                    </span>

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRename(node);
                              if (e.key === 'Escape') setEditingUid(null);
                            }}
                            autoFocus
                            className="w-full max-w-xs rounded-lg border border-[#14171d] bg-white px-2 py-0.5 text-[13px] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(node)}
                            className="rounded-md bg-[#14171d] p-1 text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUid(null)}
                            className="rounded-md bg-[#f3f4f6] p-1 text-[#4b5563]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className="truncate text-[13.5px] font-medium text-[#111827]"
                            title={node.name}
                          >
                            {node.name}
                          </span>
                          <span className="shrink-0 rounded bg-[#f3f4f6] px-1.5 py-0.5 text-[10.5px] text-[#6b7280]">
                            {node.sourceSubName}
                          </span>
                        </div>
                      )}

                      <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11.5px] text-[#9ca3af]">
                        <span className="truncate">
                          {node.server}:{node.port}
                        </span>
                        {node.network && node.network !== 'tcp' && (
                          <span className="uppercase">{node.network}</span>
                        )}
                        {node.tls && <span>TLS</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openConverterFor([node.uid], 'nodes')}
                      title="转换此节点格式"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingUid(node.uid);
                        setEditingName(node.name);
                      }}
                      title="重命名节点"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    {node.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(node)}
                        title="删除手动节点"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={node.enabled}
                      onClick={() => handleToggleNode(node)}
                      title={node.enabled ? '点击禁用（聚合时将跳过）' : '点击启用'}
                      className={`relative ml-1 inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                        node.enabled ? 'bg-[#14171d]' : 'bg-[#d1d5db]'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
                          node.enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Manual Nodes Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[17px] font-bold text-[#111827]">添加手动节点</h3>
                <p className="mt-0.5 text-[12px] text-[#6b7280]">
                  支持粘贴 ss / vmess / vless / trojan / hysteria2 / tuic 链接、Base64、Clash YAML 或 Sing-box JSON
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustom} className="mt-4 space-y-3">
              <textarea
                rows={6}
                value={customUris}
                onChange={(e) => setCustomUris(e.target.value)}
                placeholder="一行一条节点链接，例如：&#10;vless://uuid@server:443?security=tls#自建香港&#10;ss://..."
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-[12px] outline-none focus:border-[#14171d] focus:bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-xl border border-[#e5e7eb] px-4 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#f9fafb]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={addingCustom || !customUris.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#14171d] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#272b34] disabled:opacity-50"
                >
                  {addingCustom && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>解析并添加</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Node Format Converter Modal */}
      {convertOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          onClick={() => setConvertOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[18px] font-bold text-[#111827]">多内核节点格式转换</h3>
                <p className="mt-0.5 text-[12.5px] text-[#6b7280]">
                  将已选节点或临时粘贴的节点实时转换为不同代理内核对应的配置格式
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#f3f4f6] p-1 text-[12.5px]">
                <button
                  type="button"
                  onClick={() => setConvertMode('nodes')}
                  className={`rounded-lg px-3 py-1 font-medium transition ${
                    convertMode === 'nodes'
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#6b7280] hover:text-[#111827]'
                  }`}
                >
                  已选节点 ({convertTargetUids.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConvertMode('raw')}
                  className={`rounded-lg px-3 py-1 font-medium transition ${
                    convertMode === 'raw'
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#6b7280] hover:text-[#111827]'
                  }`}
                >
                  临时粘贴转换
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[12.5px] text-[#6b7280]">目标格式</span>
                <select
                  value={convertFormat}
                  onChange={(e) => setConvertFormat(e.target.value)}
                  className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-3 py-1.5 text-[13px] text-[#111827] outline-none focus:border-[#14171d]"
                >
                  {TARGET_FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {convertMode === 'nodes' && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-[#f8f9fb] px-3.5 py-2 text-[12.5px]">
                <span className="text-[#4b5563]">转换结果自动加上来源机场前缀（如 [良心云]）</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={convertPrefix}
                  onClick={() => setConvertPrefix((p) => !p)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                    convertPrefix ? 'bg-[#14171d]' : 'bg-[#d1d5db]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform ${
                      convertPrefix ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            )}

            {convertMode === 'raw' && (
              <div className="mt-3 space-y-2">
                <textarea
                  rows={4}
                  value={convertRawInput}
                  onChange={(e) => setConvertRawInput(e.target.value)}
                  placeholder="粘贴任意 Clash YAML / Sing-box JSON / Base64 / 节点 URI..."
                  className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-[12px] outline-none focus:border-[#14171d] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => runConvert(convertFormat, 'raw', [], false)}
                  disabled={converting || !convertRawInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#14171d] px-4 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#272b34] disabled:opacity-50"
                >
                  {converting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>开始转换</span>
                </button>
              </div>
            )}

            {/* Output Box */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#6b7280]">
                <span>
                  转换输出
                  {convertResult ? ` · 成功转换 ${convertResult.convertedCount} 个节点` : ''}
                </span>
                {convertResult && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await copyToClipboard(convertResult.body);
                        onToast('已复制转换后的订阅内容');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#14171d] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#272b34]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>复制结果</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([convertResult.body], { type: convertResult.contentType });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `subhub-converted.${convertResult.extension}`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] bg-white px-2.5 py-1 text-[12px] font-medium text-[#374151] hover:bg-[#f9fafb]"
                    >
                      <Download className="h-3 w-3" />
                      <span>下载文件</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#e5e7eb] bg-[#14171d] p-3.5 text-[#e5e7eb]">
                {converting ? (
                  <div className="py-10 text-center text-[12.5px] text-[#9ca3af]">正在转换节点格式...</div>
                ) : convertResult ? (
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-relaxed">
                    {convertResult.body}
                  </pre>
                ) : (
                  <div className="py-10 text-center text-[12.5px] text-[#9ca3af]">
                    {convertMode === 'raw' ? '粘贴内容后点击「开始转换」' : '请选择至少一个节点进行转换'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
