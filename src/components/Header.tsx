import {
  Bookmark,
  ClipboardPaste,
  Cloud,
  Download,
  LineChart,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { CloudSyncConfig, StockStore, SyncStatus } from '../types/margin';

interface HeaderProps {
  stocks: StockStore[];
  activeStock: StockStore | null;
  activeDateRange: { start: string; end: string; count: number } | null;
  syncConfig: CloudSyncConfig | null;
  syncStatus: SyncStatus;
  onSelectStock: (code: string) => void;
  onDeleteStock: (code: string) => void;
  onOpenPasteModal: () => void;
  onOpenAiAnalysis: () => void;
  onOpenBookmarklet: () => void;
  onOpenSyncModal: () => void;
  onManualSync: () => void;
  onExportCsv: () => void;
}

export function Header({
  stocks,
  activeStock,
  activeDateRange,
  syncConfig,
  syncStatus,
  onSelectStock,
  onDeleteStock,
  onOpenPasteModal,
  onOpenAiAnalysis,
  onOpenBookmarklet,
  onOpenSyncModal,
  onManualSync,
  onExportCsv,
}: HeaderProps) {
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  const handleConfirmDelete = () => {
    if (confirmDeleteCode) {
      onDeleteStock(confirmDeleteCode);
      setConfirmDeleteCode(null);
    }
  };

  const syncButtonStyle = !syncConfig
    ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300'
    : syncStatus === 'error'
      ? 'border-rose-500/50 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
      : syncStatus === 'syncing'
        ? 'border-sky-500/50 bg-sky-500/10 text-sky-300'
        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20';

  const syncLabel = !syncConfig
    ? 'ドライブ同期'
    : syncStatus === 'error'
      ? '同期エラー'
      : syncStatus === 'syncing'
        ? '同期中...'
        : 'ドライブ同期済';

  return (
    <>
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur lg:sticky lg:top-0 lg:z-30">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          {/* 左側：タイトルとアクティブ銘柄情報 */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
                <LineChart className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-50 sm:text-lg">
                  MarginLens
                </h1>
                <p className="text-[11px] text-slate-400">株探 日次信用残分析ダッシュボード</p>
              </div>
            </div>

            {activeStock && (
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 border-l border-slate-800 pl-4">
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-sky-300 tabular-nums">
                  {activeStock.code}
                </span>
                <span className="min-w-0 truncate text-sm font-semibold text-slate-100">{activeStock.name}</span>
                {activeDateRange && (
                  <span className="text-xs text-slate-400 tabular-nums">
                    ({activeDateRange.count}件 / {activeDateRange.start} 〜 {activeDateRange.end})
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 右側：銘柄切替・削除・貼り付け・CSV出力・ブックマークレット・ドライブ同期 */}
          <div className="flex flex-wrap items-center gap-2">
            {stocks.length > 0 && activeStock && (
              <div className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto">
                <label htmlFor="stock-selector" className="sr-only">
                  保存済み銘柄を選択
                </label>
                <select
                  id="stock-selector"
                  value={activeStock.code}
                  onChange={(e) => onSelectStock(e.target.value)}
                  className="h-9 max-w-full min-w-0 flex-1 truncate rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 focus:border-sky-500 focus:outline-none sm:w-auto sm:max-w-[260px]"
                >
                  {stocks.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} {s.name} ({Object.keys(s.records).length}日)
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteCode(activeStock.code)}
                  title="表示中の銘柄を削除"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-400 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-400"
                  aria-label="選択中の銘柄を削除"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenPasteModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 sm:text-sm"
            >
              <ClipboardPaste className="h-4 w-4" />
              テキスト貼り付けで追加
            </button>

            <button
              type="button"
              onClick={onOpenAiAnalysis}
              disabled={!activeStock}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-indigo-500/50 bg-indigo-500/15 px-3 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              AI分析
            </button>

            <button
              type="button"
              onClick={onExportCsv}
              disabled={!activeStock}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              <Download className="h-4 w-4" />
              CSV出力
            </button>

            <button
              type="button"
              onClick={onOpenBookmarklet}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:bg-slate-800 hover:text-sky-300 sm:text-sm"
            >
              <Bookmark className="h-4 w-4 text-sky-400" />
              ブックマークレット
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenSyncModal}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition sm:text-sm ${syncButtonStyle}`}
              >
                <Cloud className="h-4 w-4" />
                {syncLabel}
              </button>

              {syncConfig && (
                <button
                  type="button"
                  onClick={onManualSync}
                  disabled={syncStatus === 'syncing'}
                  title="Google ドライブと今すぐ同期"
                  aria-label="Google ドライブと今すぐ同期"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin text-sky-400' : ''}`}
                  />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* 銘柄削除確認ダイアログ */}
      {confirmDeleteCode && activeStock && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <h2 id="delete-dialog-title" className="text-lg font-bold text-slate-100">
              銘柄データの削除確認
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              <span className="font-semibold text-slate-100">
                {activeStock.code} {activeStock.name}
              </span>
              の保存済み日次データ（{Object.keys(activeStock.records).length}
              件）をブラウザから削除しますか？
              {syncConfig ? '（Google ドライブ側のデータからも削除されます）' : ''}
              この操作は取り消せません。
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteCode(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
