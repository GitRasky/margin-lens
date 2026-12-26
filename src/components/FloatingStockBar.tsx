import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Filter,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ScreenerRow, StockStore } from '../types/margin';
import { formatPercent, formatRatio, formatYen } from '../utils/format';
import { getStockPosition } from '../utils/navigation';
import { filterStocksByQuery, getLatestRecord } from '../utils/stockList';

interface FloatingStockBarProps {
  stocks: StockStore[];
  activeStock: StockStore;
  screenerRowMap: Map<string, ScreenerRow>;
  isScreenerMode: boolean;
  patrolLabel: string;
  onSelectStock: (code: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onClearScreenerPatrol: () => void;
  onReturnToScreener: () => void;
}

function pnlTextColor(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'text-slate-400';
  }
  if (value > 0) return 'text-emerald-400';
  if (value < 0) return 'text-rose-400';
  return 'text-slate-300';
}

export function FloatingStockBar({
  stocks,
  activeStock,
  screenerRowMap,
  isScreenerMode,
  patrolLabel,
  onSelectStock,
  onPrev,
  onNext,
  onClearScreenerPatrol,
  onReturnToScreener,
}: FloatingStockBarProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  const { index, total } = useMemo(
    () => getStockPosition(stocks, activeStock.code),
    [stocks, activeStock.code]
  );

  const activeRow = screenerRowMap.get(activeStock.code);
  const filteredStocks = useMemo(
    () => filterStocksByQuery(stocks, query),
    [stocks, query]
  );

  useEffect(() => {
    if (!isPickerOpen) {
      setQuery('');
      return;
    }
    // ピッカー表示時に検索欄をフォーカスせず（スマホのキーボード暴発防止）、現在選択中の行を見える位置へ調整
    const timer = window.setTimeout(() => {
      activeItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isPickerOpen]);

  useEffect(() => {
    if (!isPickerOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsPickerOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPickerOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPickerOpen]);

  const handlePickStock = (code: string) => {
    onSelectStock(code);
    setIsPickerOpen(false);
  };

  const canStep = stocks.length > 1;

  return (
    <div
      ref={containerRef}
      aria-label="銘柄巡回バー"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2"
    >
      {/* 上方向クイック選択ピッカー */}
      {isPickerOpen && (
        <div
          role="dialog"
          aria-label="銘柄クイック選択"
          className="mb-2 overflow-hidden rounded-2xl border border-slate-700 bg-slate-950/95 shadow-2xl backdrop-blur"
        >
          <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="コード・銘柄名で絞り込み"
              aria-label="巡回リスト内の銘柄を検索"
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                aria-label="検索語をクリア"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsPickerOpen(false)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800"
            >
              閉じる
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5">
            {filteredStocks.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-400">
                「{query}」に一致する銘柄がありません
              </p>
            ) : (
              <ul role="listbox" aria-label="巡回対象銘柄リスト" className="space-y-0.5">
                {filteredStocks.map((stock) => {
                  const isActive = stock.code === activeStock.code;
                  const row = screenerRowMap.get(stock.code);
                  const latest = getLatestRecord(stock);

                  return (
                    <li key={stock.code}>
                      <button
                        ref={isActive ? activeItemRef : null}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => handlePickStock(stock.code)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                          isActive
                            ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-500/40'
                            : 'text-slate-200 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-sky-300 tabular-nums">
                              {stock.code}
                            </span>
                            <span className="truncate text-xs font-semibold">
                              {stock.name}
                            </span>
                          </div>
                          {row && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                              <span className={pnlTextColor(row.buyPnL)}>
                                買 {formatPercent(row.buyPnL, 1)}
                              </span>
                              <span className={pnlTextColor(row.sellPnL)}>
                                売 {formatPercent(row.sellPnL, 1)}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right text-[11px] tabular-nums">
                          <div className="font-semibold text-purple-300">
                            {latest ? formatRatio(latest.ratio) : '—'}
                          </div>
                          <div className="text-slate-400">
                            {row ? formatYen(row.close, 0) : '—'}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* メインのフローティングバー */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900/95 shadow-2xl shadow-slate-950/80 backdrop-blur-md">
        {/* スクリーナー連動ストリップ */}
        {isScreenerMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-[11px]">
            <div className="flex min-w-0 items-center gap-1.5 font-semibold text-sky-200">
              <Filter className="h-3 w-3 shrink-0 text-sky-400" />
              <span className="truncate">
                スクリーナー連動: {patrolLabel}（{index}/{total}）
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onReturnToScreener}
                className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-slate-950/60 px-2 py-0.5 font-semibold text-sky-200 transition hover:bg-sky-500/20"
              >
                <SlidersHorizontal className="h-3 w-3" />
                スクリーナーへ
              </button>
              <button
                type="button"
                onClick={onClearScreenerPatrol}
                className="inline-flex items-center gap-0.5 rounded-md border border-slate-700 bg-slate-950/60 px-1.5 py-0.5 font-semibold text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
                title="全銘柄巡回に戻す"
              >
                <X className="h-3 w-3" />
                全銘柄に戻す
              </button>
            </div>
          </div>
        )}

        {/* 前へ・中央ピッカー・次へ */}
        <div className="flex items-center gap-1.5 p-1.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={!canStep}
            aria-label="前の銘柄へ"
            title="前の銘柄へ（PC: ←キー）"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800 hover:text-sky-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsPickerOpen((prev) => !prev)}
            aria-expanded={isPickerOpen}
            aria-label="銘柄リストを開いて選択"
            className="flex min-w-0 flex-1 flex-col justify-center rounded-xl border border-transparent px-2.5 py-1 text-left transition hover:border-slate-700 hover:bg-slate-800/70"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 font-mono text-xs font-bold text-sky-400 tabular-nums">
                  {activeStock.code}
                </span>
                <span className="truncate text-xs font-bold text-slate-100 sm:text-sm">
                  {activeStock.name}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-400 tabular-nums">
                <span>
                  {index}/{total}
                </span>
                <ChevronUp
                  className={`h-3.5 w-3.5 transition-transform ${
                    isPickerOpen ? 'rotate-180 text-sky-400' : ''
                  }`}
                />
              </div>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] leading-tight text-slate-400 tabular-nums sm:text-[11px]">
              {activeRow ? (
                <>
                  <span className="font-semibold text-amber-300">
                    {formatYen(activeRow.close, 1)}
                  </span>
                  <span className="font-semibold text-purple-300">
                    {formatRatio(activeRow.ratio)}
                  </span>
                  <span className={pnlTextColor(activeRow.buyPnL)}>
                    買{formatPercent(activeRow.buyPnL, 1)}
                  </span>
                  <span className={pnlTextColor(activeRow.sellPnL)}>
                    売{formatPercent(activeRow.sellPnL, 1)}
                  </span>
                </>
              ) : (
                <span>タップして銘柄を選択</span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!canStep}
            aria-label="次の銘柄へ"
            title="次の銘柄へ（PC: →キー）"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800 hover:text-sky-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
