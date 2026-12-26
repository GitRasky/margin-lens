import { ChevronDown, RefreshCw, Sparkles } from 'lucide-react';
import type {
  DiagnosisResult,
  DiagnosisTone,
  KpiSummary,
  StockStore,
} from '../types/margin';
import { formatPercent, formatRatio, formatYen } from '../utils/format';

interface CompactSummaryStripProps {
  stock: StockStore;
  kpi: KpiSummary | null;
  diagnosis: DiagnosisResult | null;
  onExpandDetails: () => void;
  onOpenAiAnalysis: () => void;
  onOpenAutoUpdate: () => void;
}

const TONE_BADGE_CLASS: Record<DiagnosisTone, string> = {
  danger: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  neutral: 'border-slate-700 bg-slate-800 text-slate-200',
  positive: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

function shortLabel(fullLabel: string): string {
  const idx = fullLabel.indexOf('（');
  return idx > 0 ? fullLabel.slice(0, idx) : fullLabel;
}

function pnlColor(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'text-slate-400';
  }
  return value >= 0 ? 'text-emerald-300' : 'text-rose-300';
}

export function CompactSummaryStrip({
  stock,
  kpi,
  diagnosis,
  onExpandDetails,
  onOpenAiAnalysis,
  onOpenAutoUpdate,
}: CompactSummaryStripProps) {
  return (
    <section
      aria-label="コンパクト銘柄サマリー"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 shadow-md"
    >
      {/* 左側：銘柄名＋主要KPI＋短縮診断 */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs tabular-nums">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-300">
            {stock.code}
          </span>
          <span className="truncate font-bold text-slate-100">{stock.name}</span>
        </div>

        {kpi && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-bold text-amber-300">{formatYen(kpi.close, 1)}</span>
            <span className="font-semibold text-purple-300">
              倍率 {formatRatio(kpi.ratio)}
            </span>
            <span className={`font-semibold ${pnlColor(kpi.buyPnL)}`}>
              買 {formatPercent(kpi.buyPnL, 1)}
            </span>
            <span className={`font-semibold ${pnlColor(kpi.sellPnL)}`}>
              売 {formatPercent(kpi.sellPnL, 1)}
            </span>
          </div>
        )}

        {diagnosis && (
          <span
            title={diagnosis.supplyBalance.label}
            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${TONE_BADGE_CLASS[diagnosis.supplyBalance.tone]}`}
          >
            {shortLabel(diagnosis.supplyBalance.label)}
          </span>
        )}
      </div>

      {/* 右側：クイックアクション */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenAiAnalysis}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 text-[11px] font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden sm:inline">AI分析</span>
        </button>

        <button
          type="button"
          onClick={onOpenAutoUpdate}
          title="一括自動更新"
          aria-label="一括自動更新"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-950 text-sky-400 transition hover:border-sky-500/50 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onExpandDetails}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-[11px] font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
        >
          <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
          詳細を展開
        </button>
      </div>
    </section>
  );
}
