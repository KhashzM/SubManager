import React from 'react';
import { X, Lock, KeyRound, ShieldCheck, LogOut, Cloud, DoorClosed, Server } from 'lucide-react';

export default function SecurityModal({ open, security, onClose, onLogout }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14171d] text-white">
              <ShieldCheck className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2 className="text-[18px] font-bold text-[#111827]">安全状态</h2>
              <p className="text-[12.5px] text-[#6b7280]">
                入口、密码与加密 Token 仅通过 Cloudflare Secrets 托管
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {/* ADMIN_PATH Status */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111827]">
                <DoorClosed className="h-4 w-4 text-[#4b5563]" />
                <span>安全入口路径</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                  security?.adminPathEnabled
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                }`}
              >
                {security?.adminPathEnabled ? '已启用' : '未配置'}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#6b7280]">
              环境变量名：<code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#111827]">ADMIN_PATH</code>
              <br />
              配置后访问根路径 <code className="font-mono text-[11px]">/</code> 或直接探测 <code className="font-mono text-[11px]">/api/*</code> 均返回 404，必须访问{' '}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#111827]">
                /&lt;安全入口&gt;/
              </code>{' '}
              才能进入面板（不影响 <code className="font-mono text-[11px]">/sub/</code> 与 <code className="font-mono text-[11px]">/agg/</code> 订阅）。
            </p>
          </div>

          {/* ADMIN_PASSWORD Status */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111827]">
                <Lock className="h-4 w-4 text-[#4b5563]" />
                <span>网站访问密码</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                  security?.passwordEnabled
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                }`}
              >
                {security?.passwordEnabled ? '已启用' : '未配置'}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#6b7280]">
              环境变量名：<code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#111827]">ADMIN_PASSWORD</code>
              <br />
              配置后访问面板与所有管理接口均需密码登录。
            </p>
          </div>

          {/* SUB_TOKEN Status */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111827]">
                <KeyRound className="h-4 w-4 text-[#4b5563]" />
                <span>订阅链接加密 Token</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                  security?.subTokenEnabled
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                }`}
              >
                {security?.subTokenEnabled ? '已启用' : '未配置'}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#6b7280]">
              环境变量名：<code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#111827]">SUB_TOKEN</code>
              <br />
              配置后每条中转与聚合订阅自动派生独立签名链接，主密钥永不暴露在 URL 中。
            </p>
          </div>

          {/* FETCH_PROXY Status */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-[#f8f9fb] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111827]">
                <Server className="h-4 w-4 text-[#4b5563]" />
                <span>中转拉取代理（Vercel / VPS）</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                  security?.fetchProxyEnabled
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-white text-[#6b7280] ring-1 ring-[#e5e7eb]'
                }`}
              >
                {security?.fetchProxyEnabled ? '已配置' : '未配置'}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#6b7280]">
              环境变量名：<code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#111827]">FETCH_PROXY_URL</code> / <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[#111827]">FETCH_PROXY_KEY</code>
              <br />
              用于解决上游机场屏蔽 Cloudflare 机房 IP 返回 403 的问题。
            </p>
          </div>
        </div>

        {/* Cloudflare Configuration Guide */}
        <div className="mt-4 rounded-xl bg-[#f4f5f7] px-3.5 py-3 text-[12px] leading-relaxed text-[#4b5563]">
          <div className="flex items-center gap-1.5 font-semibold text-[#111827]">
            <Cloud className="h-3.5 w-3.5 text-[#f38020]" />
            <span>如何配置或修改</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11.5px]">
            <li>
              <strong>Cloudflare 线上部署</strong>：Worker →{' '}
              <span className="font-medium text-[#111827]">Settings → Variables and Secrets</span>，添加 Secret：
              <code className="font-mono">ADMIN_PATH</code>（例如 <code className="font-mono">my-gate-888</code>）、
              <code className="font-mono">ADMIN_PASSWORD</code> 与{' '}
              <code className="font-mono">SUB_TOKEN</code>。
            </li>
            <li>
              <strong>本地调试</strong>：在根目录 <code className="font-mono">.dev.vars</code> 中填写同名变量即可生效。
            </li>
          </ul>
          <p className="mt-2 text-[11px] text-[#6b7280]">
            系统内部不提供任何密钥修改接口，也不在 KV 中存储入口路径、密码或 Token。
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <div>
            {security?.passwordEnabled && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-[13px] font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>退出登录</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#14171d] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#272b34]"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}
