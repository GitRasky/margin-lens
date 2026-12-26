import {
  ArrowUpDown,
  Filter,
  PanelLeftClose,
  RefreshCw,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ScreenerRow, StockSortOption, StockStore } from '../types/margin';
import { formatPercent, formatRatio, formatYen } from '../utils/format';
import { scrollChildIntoContainer } from '../utils/navigation';
import { filterStocksByQuery, getLatestRecord } from '../utils/stockList';

interface StockSidebarProps {
  stocks: StockStore[];
  activeCode: string;
  screenerRowMap: Map<string, ScreenerRow>;
  sortBy: StockSortOption;
  isScreenerMode: boolean;
  patrolLabel: string;
  onChangeSort: (sort: StockSortOption) => void;
  onSelectStock: (code: string) => void;
  onClearScreenerPatrol: () => void;
  onOpenManager: () => void;
  onOpenAutoUpdate: () => void;
  onCollapse: () => void;
}

const SORT_OPTIONS: Array<{ value: StockSortOption; label: string }> = [
  { value: 'code_asc', label: 'コード順' },
  { value: 'name_asc', label: '銘柄名順' },
  { value: 'updated_desc', label: '更新が新しい順' },
  { value: 'ratio_desc', label: '信用倍率が高い順' },
  { value: 'ratio_asc', label: '信用倍率が低い順' },
  { value: 'count_desc', label: '日数が多い順' },
];

function pnlTextColor(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'text-slate-500';
  }
  if (value > 0) return 'text-emerald-400';
  if (value < 0) return 'text-rose-400';
  return 'text-slate-300';
}

export function StockSidebar({
  stocks,
  activeCode,
  screenerRowMap,
  sortBy,
  isScreenerMode,
  patrolLabel,
  onChangeSort,
  onSelectStock,
  onClearScreenerPatrol,
  onOpenManager,
  onOpenAutoUpdate,
  onCollapse,
}: StockSidebarProps) {
  const [query, setQuery] = useState('');
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  const visibleStocks = useMemo(
    () => filterStocksByQuery(stocks, query),
    [stocks, query]
  );

  useEffect(() => {
    scrollChildIntoContainer(
      listContainerRef.current,
      activeItemRef.current,
      'y',
      'smooth'
    );
  }, [activeCode]);

  return (
    <aside
      aria-label="PC銘柄サイドバー"
      className="sticky top-[80px] hidden h-[calc(100vh-96px)] w-64 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-lg lg:flex xl:w-72"
    >
      {/* ヘッダー */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs font-bold text-slate-100">
            {isScreenerMode ? 'スクリーナー連動' : '銘柄一覧'}
          </h2>
          <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-300 tabular-nums">
            {stocks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          title="サイドバーを閉じる"
          aria-label="サイドバーを閉じる"
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* スクリーナー連動バナー */}
      {isScreenerMode && (
        <div className="flex items-center justify-between gap-2 border-b border-sky-500/25 bg-sky-500/10 px-3 py-2 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5 font-semibold text-sky-200">
            <Filter className="h-3 w-3 shrink-0 text-sky-400" />
            <span className="truncate" title={patrolLabel}>
              {patrolLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearScreenerPatrol}
            className="inline-flex shrink-0 items-center gap-0.5 rounded border border-slate-700 bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 transition hover:text-slate-100"
          >
            <X className="h-2.5 w-2.5" />
            全銘柄に戻す
          </button>
        </div>
      )}

      {/* 検索＋並び替え */}
      <div className="space-y-2 border-b border-slate-800 p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="コード・銘柄名で検索"
            aria-label="サイドバー銘柄検索"
            className="h-8 w-full rounded-lg border border-slate-700 bg-slate-950 pr-7 pl-8 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="検索をクリア"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-100"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {!isScreenerMode && (
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as StockSortOption)}
              aria-label="サイドバー並び替え"
              className="h-7 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 銘柄リスト */}
      <div ref={listContainerRef} className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {visibleStocks.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-slate-500">
            一致する銘柄がありません
          </p>
        ) : (
          <ul className="space-y-1">
            {visibleStocks.map((stock) => {
              const isActive = stock.code === activeCode;
              const row = screenerRowMap.get(stock.code);
              const latest = getLatestRecord(stock);

              return (
                <li key={stock.code}>
                  <button
                    ref={isActive ? activeItemRef : null}
                    type="button"
                    onClick={() => onSelectStock(stock.code)}
                    className={`w-full rounded-xl border px-2.5 py-2 text-left transition ${
                      isActive
                        ? 'border-sky-500/60 bg-sky-500/15 shadow-inner'
                        : 'border-transparent hover:border-slate-700/70 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-bold tabular-nums ${
                          isActive ? 'text-sky-300' : 'text-sky-400'
                        }`}
                      >
                        {stock.code}
                      </span>
                      <span className="text-[11px] font-semibold text-purple-300 tabular-nums">
                        {latest ? formatRatio(latest.ratio) : '—'}
                      </span>
                    </div>
                    <div
                      className={`mt-0.5 truncate text-xs font-semibold ${
                        isActive ? 'text-slate-50' : 'text-slate-200'
                      }`}
                    >
                      {stock.name}
                    </div>
                    {row && (
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] tabular-nums">
                        <span className="text-slate-400">{formatYen(row.close, 0)}</span>
                        <div className="flex items-center gap-1.5">
                          <span className={pnlTextColor(row.buyPnL)}>
                            買{formatPercent(row.buyPnL, 1)}
                          </span>
                          <span className={pnlTextColor(row.sellPnL)}>
                            売{formatPercent(row.sellPnL, 1)}
                          </span>
                        </div>
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* フッター */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800 p-2">
        <button
          type="button"
          onClick={onOpenAutoUpdate}
          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] font-semibold text-slate-200 transition hover:border-sky-500/50 hover:bg-slate-800"
        >
          <RefreshCw className="h-3 w-3 text-sky-400" />
          一括更新
        </button>
        <button
          type="button"
          onClick={onOpenManager}
          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 text-[11px] font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
        >
          <Settings2 className="h-3 w-3 text-slate-400" />
          一覧管理
        </button>
      </div>
    </aside>
  );
}
