import { Bookmark, ClipboardPaste, Download, LineChart, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { StockStore } from '../types/margin';

interface HeaderProps {
  stocks: StockStore[];
  activeStock: StockStore | null;
  activeDateRange: { start: string; end: string; count: number } | null;
  onSelectStock: (code: string) => void;
  onDeleteStock: (code: string) => void;
  onOpenPasteModal: () => void;
  onOpenBookmarklet: () => void;
  onExportCsv: () => void;
}

export function Header({
  stocks,
  activeStock,
  activeDateRange,
  onSelectStock,
  onDeleteStock,
  onOpenPasteModal,
  onOpenBookmarklet,
  onExportCsv,
}: HeaderProps) {
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  const handleConfirmDelete = () => {
    if (confirmDeleteCode) {
      onDeleteStock(confirmDeleteCode);
      setConfirmDeleteCode(null);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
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
              <div className="flex flex-wrap items-center gap-2 border-l border-slate-800 pl-4">
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-sky-300 tabular-nums">
                  {activeStock.code}
                </span>
                <span className="text-sm font-semibold text-slate-100">{activeStock.name}</span>
                {activeDateRange && (
                  <span className="text-xs text-slate-400 tabular-nums">
                    ({activeDateRange.count}件 / {activeDateRange.start} 〜 {activeDateRange.end})
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 右側：銘柄切替・削除・貼り付け・CSV出力 */}
          <div className="flex flex-wrap items-center gap-2">
            {stocks.length > 0 && activeStock && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="stock-selector" className="sr-only">
                  保存済み銘柄を選択
                </label>
                <select
                  id="stock-selector"
                  value={activeStock.code}
                  onChange={(e) => onSelectStock(e.target.value)}
                  className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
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
              件）をブラウザから削除しますか？この操作は取り消せません。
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
