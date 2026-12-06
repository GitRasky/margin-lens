import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import gasCodeTemplate from '../../gas/Code.gs?raw';
import type { CloudSyncConfig, SyncStatus } from '../types/margin';
import { buildSyncShareUrl, testCloudConnection } from '../utils/cloudSync';

interface CloudSyncModalProps {
  isOpen: boolean;
  config: CloudSyncConfig | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onClose: () => void;
  onSaveAndSync: (config: CloudSyncConfig) => Promise<void>;
  onDisconnect: () => void;
}

function generateRandomToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(24);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function detectCurrentBaseUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://YOUR_DEPLOYED_APP_URL';
  }
  return `${window.location.origin}${window.location.pathname}`
    .replace(/\/index\.html$/i, '')
    .replace(/\/+$/, '');
}

async function copyTextToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

export function CloudSyncModal({
  isOpen,
  config,
  syncStatus,
  lastSyncedAt,
  syncError,
  onClose,
  onSaveAndSync,
  onDisconnect,
}: CloudSyncModalProps) {
  const [gasUrl, setGasUrl] = useState(config?.gasUrl ?? '');
  const [token, setToken] = useState(config?.token ?? '');
  const [autoSync, setAutoSync] = useState(config?.autoSync ?? true);
  const [showGuide, setShowGuide] = useState(!config);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'gas' | 'share' | null>(null);

  useEffect(() => {
    if (isOpen) {
      setGasUrl(config?.gasUrl ?? '');
      setToken(config?.token ?? '');
      setAutoSync(config?.autoSync ?? true);
      setShowGuide(!config);
      setFormError(null);
      setCopiedType(null);
    }
  }, [isOpen, config]);

  const preparedGasCode = useMemo(() => {
    const cleanToken = token.trim();
    if (!cleanToken) {
      return gasCodeTemplate;
    }
    const escaped = cleanToken.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return gasCodeTemplate.replace(
      "const API_TOKEN = 'CHANGE_THIS_TO_YOUR_SECRET_TOKEN';",
      `const API_TOKEN = '${escaped}';`
    );
  }, [token]);

  const shareUrl = useMemo(() => {
    if (!gasUrl.trim() || !token.trim()) {
      return '';
    }
    return buildSyncShareUrl(detectCurrentBaseUrl(), {
      gasUrl: gasUrl.trim(),
      token: token.trim(),
      autoSync,
    });
  }, [gasUrl, token, autoSync]);

  if (!isOpen) {
    return null;
  }

  const handleCopyGasCode = async () => {
    await copyTextToClipboard(preparedGasCode);
    setCopiedType('gas');
    window.setTimeout(() => setCopiedType(null), 2000);
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    await copyTextToClipboard(shareUrl);
    setCopiedType('share');
    window.setTimeout(() => setCopiedType(null), 2500);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextConfig: CloudSyncConfig = {
      gasUrl: gasUrl.trim(),
      token: token.trim(),
      autoSync,
    };

    if (!/^https:\/\/script\.google\.com\//i.test(nextConfig.gasUrl)) {
      setFormError(
        'GAS ウェブアプリURLは https://script.google.com/ で始まるURLを入力してください。'
      );
      return;
    }
    if (!nextConfig.token) {
      setFormError('合言葉（API_TOKEN）を入力してください。');
      return;
    }

    setSubmitting(true);
    try {
      await testCloudConnection(nextConfig);
      await onSaveAndSync(nextConfig);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Google ドライブとの接続に失敗しました。URLと合言葉を確認してください。'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-emerald-400" />
            <h2 id="cloud-sync-modal-title" className="text-lg font-bold text-slate-100">
              Google ドライブ自動同期（GAS 連携）
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="モーダルを閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* 同期ステータス表示 */}
          {config && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    syncStatus === 'error'
                      ? 'bg-rose-400'
                      : syncStatus === 'syncing'
                        ? 'animate-pulse bg-sky-400'
                        : 'bg-emerald-400'
                  }`}
                />
                <span className="font-semibold text-slate-200">
                  {syncStatus === 'error'
                    ? '同期エラー'
                    : syncStatus === 'syncing'
                      ? '同期中...'
                      : 'Google ドライブと連携中'}
                </span>
              </div>
              {lastSyncedAt && (
                <span className="text-slate-400 tabular-nums">
                  最終同期: {new Date(lastSyncedAt).toLocaleString('ja-JP')}
                </span>
              )}
            </div>
          )}

          {syncError && !formError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{syncError}</span>
            </div>
          )}

          {/* 接続フォーム */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="gas-url-input" className="block text-xs font-semibold text-slate-300">
                GAS ウェブアプリ URL <span className="text-rose-400">*</span>
              </label>
              <input
                id="gas-url-input"
                type="url"
                required
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/xxxxxx/exec"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="gas-token-input" className="block text-xs font-semibold text-slate-300">
                  合言葉（GAS 内の API_TOKEN） <span className="text-rose-400">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setToken(generateRandomToken())}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  ランダム生成
                </button>
              </div>
              <input
                id="gas-token-input"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="例: random-secret-key-2026"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none sm:text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                先にここで「ランダム生成」してから下の GAS コードをコピーすると、合言葉が自動で埋め込まれます。
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-emerald-400"
              />
              起動時・データ取り込み時・タブ復帰時に Google ドライブへ自動同期する
            </label>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {config && (
                  <button
                    type="button"
                    onClick={() => {
                      onDisconnect();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                  >
                    <CloudOff className="h-4 w-4" />
                    連携を解除
                  </button>
                )}

                {shareUrl && (
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      copiedType === 'share'
                        ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-500/50 hover:text-sky-300'
                    }`}
                  >
                    {copiedType === 'share' ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Share2 className="h-4 w-4 text-sky-400" />
                    )}
                    {copiedType === 'share'
                      ? '引き継ぎリンクをコピーしました'
                      : 'スマホ引き継ぎリンクをコピー'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
                >
                  閉じる
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} />
                  {submitting ? '接続確認中...' : '保存して今すぐ同期'}
                </button>
              </div>
            </div>
          </form>

          {/* GAS 初回セットアップガイド（折りたたみ） */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:text-sky-300"
            >
              <span>初回セットアップ手順（Google Apps Script の作成方法）</span>
              <span className="text-slate-400">{showGuide ? '▲ 閉じる' : '▼ 開く'}</span>
            </button>

            {showGuide && (
              <div className="space-y-3 border-t border-slate-800 px-4 py-3.5 text-xs leading-relaxed text-slate-300">
                <ol className="list-decimal space-y-1.5 pl-4 text-slate-400">
                  <li>
                    上の「合言葉」を入力（または「ランダム生成」）した状態で、下の{' '}
                    <span className="font-semibold text-slate-200">「GAS コードをコピー」</span>{' '}
                    を押します。
                  </li>
                  <li>
                    <a
                      href="https://script.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 underline underline-offset-2 hover:text-sky-300"
                    >
                      Google Apps Script
                    </a>{' '}
                    を開いて「新しいプロジェクト」を作成し、元のコードを消してコピーしたコードを貼り付け・保存します。
                  </li>
                  <li>
                    右上の「デプロイ」→「新しいデプロイ」→ 種類で{' '}
                    <span className="font-semibold text-slate-200">「ウェブアプリ」</span>{' '}
                    を選びます。
                  </li>
                  <li>
                    次のユーザーとして実行：
                    <span className="font-semibold text-slate-200">「自分」</span>、アクセスできるユーザー：
                    <span className="font-semibold text-slate-200">「全員」</span>{' '}
                    に設定してデプロイし、Google ドライブへのアクセスを許可します。
                  </li>
                  <li>
                    表示された「ウェブアプリ URL」を上の入力欄に貼り付け、
                    <span className="font-semibold text-slate-200">「保存して今すぐ同期」</span>{' '}
                    を押せば設定完了です（スマホへは「スマホ引き継ぎリンクをコピー」でURLを送って開くだけで同じ設定が反映されます）。
                  </li>
                </ol>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500">
                    保存先：マイドライブ / ForMyTool / MarginLens / margin-lens-data.json
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyGasCode}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      copiedType === 'gas'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {copiedType === 'gas' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedType === 'gas' ? 'GAS コードをコピーしました' : 'GAS コードをコピー'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
