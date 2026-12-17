import {
  AlertTriangle,
  ExternalLink,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CloudSyncConfig, StockSortOption, StockStore } from '../types/margin';
import { getKabutanUrl } from '../utils/cloudSync';
import { formatRatio, formatYen } from '../utils/format';
import { filterStocksByQuery, getLatestRecord } from '../utils/stockList';

interface StockManagerModalProps {
  isOpen: boolean;
  stocks: StockStore[];
  activeCode: string;
  sortBy: StockSortOption;
  syncConfig: CloudSyncConfig | null;
  onChangeSort: (sort: StockSortOption) => void;
  onSelectStock: (code: string) => void;
  onDeleteStocks: (codes: string[]) => void;
  onClose: () => void;
}

const SORT_LABELS: Array<{ value: StockSortOption; label: string }> = [
  { value: 'code_asc', label: '銘柄コード順' },
  { value: 'name_asc', label: '銘柄名順' },
  { value: 'updated_desc', label: '更新が新しい順' },
  { value: 'ratio_desc', label: '信用倍率が高い順' },
  { value: 'ratio_asc', label: '信用倍率が低い順' },
  { value: 'count_desc', label: 'データ日数が多い順' },
];

export function StockManagerModal({
  isOpen,
  stocks,
  activeCode,
  sortBy,
  syncConfig,
  onChangeSort,
  onSelectStock,
  onDeleteStocks,
  onClose,
}: StockManagerModalProps) {
  const [query, setQuery] = useState('');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [pendingDeleteCodes, setPendingDeleteCodes] = useState<string[] | null>(
    null
  );

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedCodes([]);
      setPendingDeleteCodes(null);
    }
  }, [isOpen]);

  const filteredStocks = useMemo(
    () => filterStocksByQuery(stocks, query),
    [stocks, query]
  );

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const allVisibleSelected =
    filteredStocks.length > 0 &&
    filteredStocks.every((s) => selectedSet.has(s.code));

  if (!isOpen) {
    return null;
  }

  const toggleSelect = (code: string) => {
    setPendingDeleteCodes(null);
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toggleSelectAllVisible = () => {
    setPendingDeleteCodes(null);
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredStocks.map((s) => s.code));
      setSelectedCodes((prev) => prev.filter((c) => !visibleSet.has(c)));
    } else {
      const merged = new Set(selectedCodes);
      for (const s of filteredStocks) {
        merged.add(s.code);
      }
      setSelectedCodes(Array.from(merged));
    }
  };

  const handleConfirmDelete = () => {
    if (!pendingDeleteCodes || pendingDeleteCodes.length === 0) {
      return;
    }
    onDeleteStocks(pendingDeleteCodes);
    const deletedSet = new Set(pendingDeleteCodes);
    setSelectedCodes((prev) => prev.filter((c) => !deletedSet.has(c)));
    setPendingDeleteCodes(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-manager-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="stock-manager-title" className="text-lg font-bold text-slate-100">
              保存済み銘柄の管理・整理（全{stocks.length}件）
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              検索・並び替え、銘柄の切り替え、および不要な銘柄の個別・一括削除ができます
            </p>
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

        {/* 検索・並び替えバー */}
        <div className="flex flex-col gap-3 border-b border-slate-800/80 bg-slate-950/40 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="コード・銘柄名で絞り込み（例: 9984 / きおく）"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-8 pl-9 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-100"
                aria-label="検索条件をクリア"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="manager-sort-select" className="text-xs text-slate-400 whitespace-nowrap">
              並び替え
            </label>
            <select
              id="manager-sort-select"
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as StockSortOption)}
              className="h-9 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              {SORT_LABELS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 一括操作ツールバー */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-6 py-2.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-300">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              disabled={filteredStocks.length === 0}
              className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-sky-400"
            />
            表示中の銘柄をすべて選択（{filteredStocks.length}件）
          </label>

          {selectedCodes.length > 0 && (
            <button
              type="button"
              onClick={() => setPendingDeleteCodes([...selectedCodes])}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              選択した {selectedCodes.length} 件を削除
            </button>
          )}
        </div>

        {/* 削除確認バナー */}
        {pendingDeleteCodes && pendingDeleteCodes.length > 0 && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/40 bg-rose-500/15 px-6 py-3 text-xs text-rose-100"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold">
                  {pendingDeleteCodes.length === 1
                    ? `${pendingDeleteCodes[0]} ${
                        stocks.find((s) => s.code === pendingDeleteCodes[0])?.name ?? ''
                      } を削除しますか？`
                    : `選択した ${pendingDeleteCodes.length} 銘柄（${pendingDeleteCodes.join(', ')}）を削除しますか？`}
                </p>
                <p className="mt-0.5 text-[11px] text-rose-200/80">
                  {syncConfig
                    ? 'ブラウザおよび Google ドライブ側のデータからも削除されます。この操作は取り消せません。'
                    : 'ブラウザに保存されているデータが削除されます。この操作は取り消せません。'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteCodes(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
              >
                削除を実行
              </button>
            </div>
          </div>
        )}

        {/* 銘柄リスト */}
        <div className="flex-1 overflow-y-auto px-6 py-3">
          {filteredStocks.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              条件に一致する保存済み銘柄が見つかりませんでした。
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {filteredStocks.map((stock) => {
                const isActive = stock.code === activeCode;
                const isSelected = selectedSet.has(stock.code);
                const latest = getLatestRecord(stock);
                const count = Object.keys(stock.records).length;
                const updatedText = stock.updatedAt
                  ? new Date(stock.updatedAt).toLocaleDateString('ja-JP')
                  : '—';

                return (
                  <li
                    key={stock.code}
                    className={`flex items-center justify-between gap-3 py-3 transition ${
                      isActive ? 'bg-sky-500/5 -mx-2 px-2 rounded-xl' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(stock.code)}
                        aria-label={`${stock.code} ${stock.name} を選択`}
                        className="h-4 w-4 shrink-0 rounded border-slate-600 bg-slate-800 accent-sky-400"
                      />

                      <button
                        type="button"
                        onClick={() => {
                          onSelectStock(stock.code);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left group"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs font-bold text-sky-300 tabular-nums">
                            {stock.code}
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-100 group-hover:text-sky-300">
                            {stock.name}
                          </span>
                          {isActive && (
                            <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                              表示中
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                          <span>{count}営業日</span>
                          {latest && (
                            <>
                              <span>終値: {formatYen(latest.close, 1)}</span>
                              <span>信用倍率: {formatRatio(latest.ratio)}</span>
                              <span>最新日: {latest.date}</span>
                            </>
                          )}
                          <span>更新: {updatedText}</span>
                        </div>
                      </button>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <a
                        href={getKabutanUrl(stock)}
                        target="_blank"
                        rel="noreferrer"
                        title="株探ページを別タブで開く"
                        aria-label={`${stock.code} の株探ページを開く`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-400 transition hover:border-emerald-500/50 hover:text-emerald-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>

                      <button
                        type="button"
                        onClick={() => setPendingDeleteCodes([stock.code])}
                        title={`${stock.code} を削除`}
                        aria-label={`${stock.code} を削除`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-slate-400 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* フッター */}
        <div className="flex justify-end border-t border-slate-800 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
