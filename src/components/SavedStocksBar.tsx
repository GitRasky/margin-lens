import {
  ArrowUpDown,
  ExternalLink,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { StockSortOption, StockStore } from '../types/margin';
import { getKabutanUrl } from '../utils/cloudSync';
import { formatRatio } from '../utils/format';
import { scrollChildIntoContainer } from '../utils/navigation';
import { filterStocksByQuery, getLatestRecord } from '../utils/stockList';

interface SavedStocksBarProps {
  stocks: StockStore[];
  activeCode: string;
  sortBy: StockSortOption;
  onChangeSort: (sort: StockSortOption) => void;
  onSelectStock: (code: string) => void;
  onOpenManager: () => void;
  onOpenAutoUpdate: () => void;
  onAddNewStock: () => void;
}

const SORT_OPTIONS: Array<{ value: StockSortOption; label: string }> = [
  { value: 'code_asc', label: 'コード順' },
  { value: 'name_asc', label: '銘柄名順' },
  { value: 'updated_desc', label: '更新が新しい順' },
  { value: 'ratio_desc', label: '信用倍率が高い順' },
  { value: 'ratio_asc', label: '信用倍率が低い順' },
  { value: 'count_desc', label: '日数が多い順' },
];

export function SavedStocksBar({
  stocks,
  activeCode,
  sortBy,
  onChangeSort,
  onSelectStock,
  onOpenManager,
  onOpenAutoUpdate,
  onAddNewStock,
}: SavedStocksBarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSuggestOpen, setIsSuggestOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [showPatrolLinks, setShowPatrolLinks] = useState(false);
  const pillsContainerRef = useRef<HTMLDivElement | null>(null);
  const activePillRef = useRef<HTMLButtonElement | null>(null);

  const suggestions = useMemo(() => {
    const matched = filterStocksByQuery(stocks, searchQuery);
    return matched.slice(0, 10);
  }, [stocks, searchQuery]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [searchQuery]);

  // ページ全体を動かさず、横スクロールピル領域内でのみ選択中銘柄を見える位置へ調整
  useEffect(() => {
    scrollChildIntoContainer(
      pillsContainerRef.current,
      activePillRef.current,
      'x',
      'smooth'
    );
  }, [activeCode]);

  if (stocks.length === 0) {
    return null;
  }

  const handleSelectSuggestion = (code: string) => {
    onSelectStock(code);
    setSearchQuery('');
    setIsSuggestOpen(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isSuggestOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsSuggestOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setHighlightedIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      }
    } else if (e.key === 'Enter' && suggestions.length > 0 && searchQuery.trim()) {
      e.preventDefault();
      const target = suggestions[highlightedIdx] ?? suggestions[0];
      if (target) {
        handleSelectSuggestion(target.code);
      }
    } else if (e.key === 'Escape') {
      setIsSuggestOpen(false);
    }
  };

  return (
    <section
      aria-label="保存済み銘柄の切り替え・検索"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-3 shadow-lg"
    >
      {/* 上段：検索サジェスト・並び替え・管理・巡回・新規追加 */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 whitespace-nowrap">
            <Layers className="h-4 w-4 text-sky-400" />
            <span>保存済み（{stocks.length}件）</span>
          </div>

          {/* 検索＆サジェストコンボボックス */}
          <div className="relative w-full min-w-0 flex-1 sm:min-w-[200px] sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              role="combobox"
              aria-expanded={isSuggestOpen}
              aria-autocomplete="list"
              aria-label="保存済み銘柄を検索"
              value={searchQuery}
              onFocus={() => setIsSuggestOpen(true)}
              onBlur={() => {
                // 候補クリックが先に発火するよう少し遅らせて閉じる
                window.setTimeout(() => setIsSuggestOpen(false), 150);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSuggestOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="コード・銘柄名で検索（例: 9984 / きおく）"
              className="h-8 w-full rounded-lg border border-slate-700 bg-slate-950 pr-7 pl-8 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSuggestOpen(false);
                }}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-100"
                aria-label="検索をクリア"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {/* サジェストドロップダウン */}
            {isSuggestOpen && (searchQuery.trim().length > 0 || stocks.length > 0) && (
              <div className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-700 bg-slate-950/95 p-1 shadow-2xl backdrop-blur">
                {suggestions.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-400">
                    「{searchQuery}」に一致する銘柄がありません
                  </p>
                ) : (
                  <ul role="listbox">
                    {suggestions.map((stock, idx) => {
                      const isActive = stock.code === activeCode;
                      const isHighlighted = idx === highlightedIdx;
                      const latest = getLatestRecord(stock);
                      const count = Object.keys(stock.records).length;

                      return (
                        <li key={`suggest-${stock.code}`}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestion(stock.code);
                            }}
                            onMouseEnter={() => setHighlightedIdx(idx)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                              isHighlighted
                                ? 'bg-sky-500/20 text-sky-100'
                                : 'text-slate-200 hover:bg-slate-800/80'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono font-bold text-sky-300 tabular-nums">
                                {stock.code}
                              </span>
                              <span className="truncate font-medium">{stock.name}</span>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                              {latest && <span>{formatRatio(latest.ratio)}</span>}
                              <span>{count}日</span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* 並び替えセレクト */}
          <div className="flex items-center gap-1">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
            <label htmlFor="stock-sort-select" className="sr-only">
              保存済み銘柄の並び替え
            </label>
            <select
              id="stock-sort-select"
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as StockSortOption)}
              className="h-8 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 右側アクションボタン群 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAutoUpdate}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
            一括自動更新
          </button>

          <button
            type="button"
            onClick={onOpenManager}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/50 hover:text-sky-300"
          >
            <Settings2 className="h-3.5 w-3.5 text-slate-400" />
            一覧・削除
          </button>

          <button
            type="button"
            onClick={() => setShowPatrolLinks((prev) => !prev)}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
              showPatrolLinks
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-slate-600 hover:text-slate-100'
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {showPatrolLinks ? '巡回リンクを閉じる' : '株探巡回'}
          </button>

          <button
            type="button"
            onClick={onAddNewStock}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 text-xs font-semibold text-sky-300 transition hover:border-sky-500/50 hover:bg-sky-500/10"
          >
            <Plus className="h-3.5 w-3.5" />
            新規追加
          </button>
        </div>
      </div>

      {/* 下段：1行横スクロールのコンパクトピル一覧 */}
      <div
        ref={pillsContainerRef}
        className="mt-2.5 flex gap-2 overflow-x-auto pb-1"
      >
        {stocks.map((stock) => {
          const isActive = stock.code === activeCode;
          const recordCount = Object.keys(stock.records).length;

          return (
            <button
              key={stock.code}
              ref={isActive ? activePillRef : null}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectStock(stock.code)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs whitespace-nowrap transition ${
                isActive
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-100 shadow-sm'
                  : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-slate-600 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              <span
                className={`font-mono font-bold tabular-nums ${
                  isActive ? 'text-sky-300' : 'text-slate-400'
                }`}
              >
                {stock.code}
              </span>
              <span className="max-w-[130px] truncate font-medium sm:max-w-[160px]">
                {stock.name}
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  isActive
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {recordCount}日
              </span>
            </button>
          );
        })}
      </div>

      {showPatrolLinks && (
        <div className="mt-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <p className="text-[11px] leading-relaxed text-slate-400">
            各銘柄の株探ページを別タブで開きます。開いたページ上でブックマークレットを実行すると効率よく連続更新できます。
          </p>
          <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {stocks.map((stock) => (
              <a
                key={`patrol-${stock.code}`}
                href={getKabutanUrl(stock)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <span className="font-mono font-semibold text-sky-300 tabular-nums">
                  {stock.code}
                </span>
                <span className="max-w-[120px] truncate">{stock.name}</span>
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
