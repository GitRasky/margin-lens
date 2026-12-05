import { Layers, Plus } from 'lucide-react';
import type { StockStore } from '../types/margin';

interface SavedStocksBarProps {
  stocks: StockStore[];
  activeCode: string;
  onSelectStock: (code: string) => void;
  onAddNewStock: () => void;
}

export function SavedStocksBar({
  stocks,
  activeCode,
  onSelectStock,
  onAddNewStock,
}: SavedStocksBarProps) {
  if (stocks.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="保存済み銘柄の切り替え"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-3 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <Layers className="h-4 w-4 text-sky-400" />
          <span>保存済み銘柄（{stocks.length}件）</span>
        </div>

        <button
          type="button"
          onClick={onAddNewStock}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-sky-300 transition hover:border-sky-500/50 hover:bg-sky-500/10"
        >
          <Plus className="h-3.5 w-3.5" />
          新規銘柄を追加
        </button>
      </div>

      <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {stocks.map((stock) => {
          const isActive = stock.code === activeCode;
          const recordCount = Object.keys(stock.records).length;

          return (
            <button
              key={stock.code}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectStock(stock.code)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition whitespace-nowrap ${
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
              <span className="max-w-[140px] truncate font-medium sm:max-w-[180px]">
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
    </section>
  );
}
