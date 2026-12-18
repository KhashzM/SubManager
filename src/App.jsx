import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RotateCw,
  Search,
  Layers,
  LayoutGrid,
  Minimize2,
  Lock,
  CheckCircle2,
  AlertCircle,
  Cloud,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  Server,
  GitMerge,
} from 'lucide-react';
import { api, setSavedToken } from './api/client';
import { buildIndirectSubUrl, copyToClipboard } from './utils/format';
import SubscriptionCard from './components/SubscriptionCard';
import SubscriptionModal from './components/SubscriptionModal';
import DetailModal from './components/DetailModal';
import QrCodeModal from './components/QrCodeModal';
import SecurityModal from './components/SecurityModal';
import NodesView from './components/NodesView';
import AggregationsView from './components/AggregationsView';

export default function App() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [security, setSecurity] = useState({
    passwordEnabled: false,
    subTokenEnabled: false,
    adminPathEnabled: false,
    fetchProxyEnabled: false,
  });
  const [loading, setLoading] = useState(true);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState('subs'); // 'subs' | 'nodes' | 'aggs'
  const [aggRefreshSignal, setAggRefreshSignal] = useState(0);
  const [search, setSearch] = useState('');
  const [compactMode, setCompactMode] = useState(false);
  const [refreshingIds, setRefreshingIds] = useState(() => new Set());
  const [refreshingAll, setRefreshingAll] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState(null);
  const [detailSubId, setDetailSubId] = useState(null);
  const [qrModalState, setQrModalState] = useState({ subId: null, tab: 'indirect' });
  const [securityModalOpen, setSecurityModalOpen] = useState(false);

  const [copiedKey, setCopiedKey] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const subRes = await api.listSubscriptions();
      setSubscriptions(subRes.subscriptions || []);
      if (subRes.security) {
        setSecurity(subRes.security);
      }
      setAuthNeeded(false);
      setAuthError('');
    } catch (err) {
      if (err?.status === 401) {
        setAuthNeeded(true);
      } else {
        showToast(err?.message || '加载订阅列表失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!passwordInput.trim() || authSubmitting) return;
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const loginRes = await api.login(passwordInput.trim());
      if (loginRes?.token) {
        setSavedToken(loginRes.token);
      }
      const subRes = await api.listSubscriptions();
      setSubscriptions(subRes.subscriptions || []);
      if (subRes.security) {
        setSecurity(subRes.security);
      }
      setAuthNeeded(false);
      setPasswordInput('');
    } catch (err) {
      setSavedToken('');
      setAuthError(err?.message || '访问密码不正确，请重试');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    setSavedToken('');
    setSecurityModalOpen(false);
    setAuthNeeded(true);
    setSubscriptions([]);
  };

  const handleCopy = async (text, key, label) => {
    try {
      await copyToClipboard(text);
      setCopiedKey(key);
      showToast(`已复制${label}`);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1800);
    } catch {
      showToast('复制失败，请手动复制', 'error');
    }
  };

  const handleCopyIndirect = (sub) => {
    handleCopy(
      buildIndirectSubUrl(sub),
      `indirect:${sub.id}`,
      sub.encrypted ? `「${sub.name}」加密中转订阅链接` : `「${sub.name}」中转缓存订阅链接`
    );
  };

  const handleCopyOfficial = (sub) => {
    handleCopy(sub.url, `official:${sub.id}`, `「${sub.name}」官方原始订阅`);
  };

  const handleCopyWebsite = (sub) => {
    if (!sub.website) return;
    handleCopy(sub.website, `website:${sub.id}`, `「${sub.name}」官网地址`);
  };

  const handleOpenQr = (sub, tab = 'indirect') => {
    setQrModalState({ subId: sub.id, tab });
  };

  const handleRefreshOne = async (sub) => {
    if (refreshingIds.has(sub.id)) return;
    setRefreshingIds((prev) => new Set(prev).add(sub.id));
    try {
      const res = await api.refreshSubscription(sub.id);
      setSubscriptions((prev) =>
        prev.map((item) => (item.id === sub.id ? res.subscription : item))
      );
      if (res.ok) {
        showToast(`「${sub.name}」已刷新并更新缓存`);
      } else {
        showToast(`「${sub.name}」拉取异常：${res.error || '未知错误'}`, 'error');
      }
    } catch (err) {
      showToast(err?.message || '刷新失败', 'error');
    } finally {
      setRefreshingIds((prev) => {
        const next = new Set(prev);
        next.delete(sub.id);
        return next;
      });
    }
  };

  const handleRefreshAll = async () => {
    if (refreshingAll || subscriptions.length === 0) return;
    setRefreshingAll(true);
    try {
      const res = await api.refreshAllSubscriptions();
      setSubscriptions(res.subscriptions || []);
      const okCount = (res.results || []).filter((r) => r.ok).length;
      const failCount = (res.results || []).length - okCount;
      if (failCount === 0) {
        showToast(`全部 ${okCount} 个订阅缓存已刷新完成`);
      } else {
        showToast(`刷新完成：${okCount} 个成功，${failCount} 个失败`, 'error');
      }
    } catch (err) {
      showToast(err?.message || '批量刷新失败', 'error');
    } finally {
      setRefreshingAll(false);
    }
  };

  const handleSaveModal = async (payload) => {
    if (editingSub) {
      const res = await api.updateSubscription(editingSub.id, payload);
      setSubscriptions((prev) =>
        prev.map((item) => (item.id === editingSub.id ? res.subscription : item))
      );
      showToast(`已更新「${res.subscription.name}」`);
    } else {
      const res = await api.createSubscription(payload);
      setSubscriptions((prev) => [res.subscription, ...prev]);
      if (res.syncError) {
        showToast(`已添加「${res.subscription.name}」，但首次拉取失败：${res.syncError}`, 'error');
      } else {
        showToast(`已添加「${res.subscription.name}」`);
      }
    }
  };

  const handleImportCache = async (sub, content) => {
    try {
      const res = await api.importSubscriptionCache(sub.id, content);
      setSubscriptions((prev) =>
        prev.map((item) => (item.id === sub.id ? res.subscription : item))
      );
      setAggRefreshSignal((n) => n + 1);
      showToast(`已手动更新「${sub.name}」缓存`);
    } catch (err) {
      showToast(err?.message || '手动导入缓存失败', 'error');
      throw err;
    }
  };

  const handleDelete = async (sub) => {
    const confirmed = window.confirm(`确定删除订阅「${sub.name}」及其缓存吗？`);
    if (!confirmed) return;
    try {
      await api.deleteSubscription(sub.id);
      setSubscriptions((prev) => prev.filter((item) => item.id !== sub.id));
      if (detailSubId === sub.id) setDetailSubId(null);
      showToast(`已删除「${sub.name}」`);
    } catch (err) {
      showToast(err?.message || '删除失败', 'error');
    }
  };

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subscriptions;
    return subscriptions.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.note || '').toLowerCase().includes(q) ||
        (s.slug || '').toLowerCase().includes(q) ||
        (s.subType || '').toLowerCase().includes(q)
    );
  }, [subscriptions, search]);

  const activeDetailSub = useMemo(
    () => subscriptions.find((s) => s.id === detailSubId) || null,
    [subscriptions, detailSubId]
  );

  const activeQrSub = useMemo(
    () => subscriptions.find((s) => s.id === qrModalState.subId) || null,
    [subscriptions, qrModalState.subId]
  );

  const hasDemoItems = subscriptions.some((s) => s.isDemo);

  if (authNeeded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] p-4">
        <form
          onSubmit={handleAuthSubmit}
          className="w-full max-w-sm rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#14171d] text-white">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-[18px] font-bold text-[#111827]">访问订阅管理面板</h1>
          <p className="mt-1 text-[13px] text-[#6b7280]">
            当前面板已启用访问密码保护，请输入密码继续。
          </p>
          {authError && (
            <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-600">
              {authError}
            </div>
          )}
          <div className="relative mt-4">
            <input
              type={showLoginPwd ? 'text' : 'password'}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="请输入网站访问密码"
              className="w-full rounded-xl border border-[#e5e7eb] bg-[#fafafa] py-2.5 pl-3.5 pr-10 text-[14px] outline-none focus:border-[#14171d] focus:bg-white"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowLoginPwd((p) => !p)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9ca3af] hover:text-[#374151]"
            >
              {showLoginPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={authSubmitting}
            className="mt-3 w-full rounded-xl bg-[#14171d] py-2.5 text-[14px] font-medium text-white hover:bg-[#272b34] disabled:opacity-60"
          >
            {authSubmitting ? '验证中...' : '解锁面板'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f5f7] pb-16">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-20 border-b border-[#e8eaee] bg-[#f4f5f7]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[940px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14171d] text-white shadow-xs">
              <Layers className="h-[18px] w-[18px]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[16px] font-bold tracking-tight text-[#111827]">
                  订阅管理面板
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#4b5563] ring-1 ring-[#e5e7eb]">
                  <Cloud className="h-3 w-3 text-[#f38020]" />
                  CF Workers
                </span>
              </div>
              <p className="text-[12px] text-[#6b7280]">
                共 {subscriptions.length} 个订阅 · 纯缓存中转 / 随时取用官方链接
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input (shown on Subs tab) */}
            {activeTab === 'subs' && (
              <div className="relative hidden lg:block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9ca3af]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索订阅..."
                  className="w-36 rounded-full border border-[#e5e7eb] bg-white py-1.5 pl-8 pr-3 text-[13px] text-[#111827] outline-none transition focus:w-48 focus:border-[#14171d]"
                />
              </div>
            )}

            {/* Read-only Security Status */}
            <button
              type="button"
              onClick={() => setSecurityModalOpen(true)}
              title="查看 Cloudflare 密码与链接加密 Token 配置状态"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3 text-[13px] font-medium text-[#374151] transition hover:border-[#d1d5db] hover:text-[#111827]"
            >
              {security.passwordEnabled && security.subTokenEnabled && security.adminPathEnabled ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
              )}
              <span>安全状态</span>
            </button>

            {activeTab === 'subs' && (
              <>
                {/* Pure Card / Standard Toggle */}
                <button
                  type="button"
                  onClick={() => setCompactMode((prev) => !prev)}
                  title={compactMode ? '切换为标准视图（显示底部快捷按钮）' : '切换为极简卡片视图'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3 text-[13px] font-medium text-[#374151] transition hover:border-[#d1d5db] hover:text-[#111827]"
                >
                  {compactMode ? (
                    <>
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">标准视图</span>
                    </>
                  ) : (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">极简卡片</span>
                    </>
                  )}
                </button>

                {/* Refresh All */}
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  disabled={refreshingAll || subscriptions.length === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3.5 text-[13px] font-medium text-[#111827] transition hover:border-[#d1d5db] hover:bg-[#fafafa] active:scale-95 disabled:opacity-50"
                >
                  <RotateCw className={`h-3.5 w-3.5 ${refreshingAll ? 'animate-spin' : ''}`} />
                  <span>全部刷新</span>
                </button>

                {/* Add Subscription */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingSub(null);
                    setModalOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#14171d] px-4 text-[13px] font-medium text-white shadow-xs transition hover:bg-[#272b34] active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                  <span>添加订阅</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[940px] px-4 pt-5 sm:px-6">
        {/* Clean Minimalist Tab Switcher */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-[#e5e7eb] bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab('subs')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-[13px] font-medium transition ${
                activeTab === 'subs'
                  ? 'bg-[#14171d] text-white shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>订阅管理</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('nodes')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-[13px] font-medium transition ${
                activeTab === 'nodes'
                  ? 'bg-[#14171d] text-white shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              <span>节点管理</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('aggs')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-[13px] font-medium transition ${
                activeTab === 'aggs'
                  ? 'bg-[#14171d] text-white shadow-xs'
                  : 'text-[#6b7280] hover:text-[#111827]'
              }`}
            >
              <GitMerge className="h-3.5 w-3.5" />
              <span>聚合订阅</span>
            </button>
          </div>
        </div>

        {activeTab === 'nodes' && (
          <NodesView
            subscriptions={subscriptions}
            onToast={showToast}
            onNodesChanged={() => setAggRefreshSignal((n) => n + 1)}
          />
        )}

        {activeTab === 'aggs' && (
          <AggregationsView
            subscriptions={subscriptions}
            security={security}
            refreshSignal={aggRefreshSignal}
            onToast={showToast}
          />
        )}

        {activeTab === 'subs' && (
          <>
            {/* Compact/Mobile search */}
            <div className="relative mb-4 lg:hidden">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索机场名称、类型或备注..."
                className="w-full rounded-full border border-[#e5e7eb] bg-white py-2 pl-9 pr-4 text-[13.5px] outline-none focus:border-[#14171d]"
              />
            </div>

            {/* Subtle hint bar when demo items are shown */}
            {hasDemoItems && !loading && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e5e7eb] bg-white/80 px-4 py-2.5 text-[12.5px] text-[#4b5563]">
                <span>
                  当前包含示例卡片，中转链接仅提供缓存数据，每条订阅可单独设置订阅类型、拉取 UA 及定时刷新间隔。
                </span>
              </div>
            )}

            {/* Cards Grid (2 columns matching screenshot) */}
            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-[132px] animate-pulse rounded-[18px] border border-[#ebedf0] bg-white p-5"
                  >
                    <div className="h-5 w-1/2 rounded-md bg-[#eef0f3]" />
                    <div className="mt-4 flex justify-between">
                      <div className="h-4 w-28 rounded bg-[#eef0f3]" />
                      <div className="h-4 w-20 rounded bg-[#eef0f3]" />
                    </div>
                    <div className="mt-3 h-[11px] w-full rounded-full bg-[#eef0f3]" />
                  </div>
                ))}
              </div>
            ) : filteredSubs.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d1d5db] bg-white/70 px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3f4f6] text-[#6b7280]">
                  <Layers className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-[#111827]">
                  {search ? '没有找到匹配的订阅' : '还没有添加任何订阅'}
                </h3>
                <p className="mt-1 text-[13px] text-[#6b7280]">
                  {search
                    ? '换个关键词试试，或清空搜索条件'
                    : '点击右上角「添加订阅」，把您的机场订阅统一收纳到这里'}
                </p>
                {!search && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSub(null);
                      setModalOpen(true);
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#14171d] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#272b34]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>添加第一个订阅</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredSubs.map((sub) => (
                  <SubscriptionCard
                    key={sub.id}
                    sub={sub}
                    compact={compactMode}
                    isRefreshing={refreshingIds.has(sub.id) || refreshingAll}
                    copiedKey={copiedKey}
                    onRefresh={handleRefreshOne}
                    onCopyIndirect={handleCopyIndirect}
                    onCopyOfficial={handleCopyOfficial}
                    onOpenQr={handleOpenQr}
                    onOpenDetail={(item) => setDetailSubId(item.id)}
                    onEdit={(item) => {
                      setEditingSub(item);
                      setModalOpen(true);
                    }}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Add / Edit Modal */}
      <SubscriptionModal
        open={modalOpen}
        initialData={editingSub}
        security={security}
        onClose={() => {
          setModalOpen(false);
          setEditingSub(null);
        }}
        onSubmit={handleSaveModal}
      />

      {/* Detail & Preview Modal */}
      <DetailModal
        sub={activeDetailSub}
        isRefreshing={Boolean(activeDetailSub && (refreshingIds.has(activeDetailSub.id) || refreshingAll))}
        copiedKey={copiedKey}
        onClose={() => setDetailSubId(null)}
        onRefresh={handleRefreshOne}
        onCopyIndirect={handleCopyIndirect}
        onCopyOfficial={handleCopyOfficial}
        onCopyWebsite={handleCopyWebsite}
        onOpenQr={handleOpenQr}
        onImportCache={handleImportCache}
        onEdit={(item) => {
          setEditingSub(item);
          setModalOpen(true);
        }}
      />

      {/* QR Code Modal (Indirect + Official) */}
      <QrCodeModal
        sub={activeQrSub}
        initialTab={qrModalState.tab}
        copiedKey={copiedKey}
        onClose={() => setQrModalState({ subId: null, tab: 'indirect' })}
        onCopyIndirect={handleCopyIndirect}
        onCopyOfficial={handleCopyOfficial}
      />

      {/* Read-only Security Status Modal */}
      <SecurityModal
        open={securityModalOpen}
        security={security}
        onClose={() => setSecurityModalOpen(false)}
        onLogout={handleLogout}
      />

      {/* Floating Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-full bg-[#14171d] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg">
            {toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
