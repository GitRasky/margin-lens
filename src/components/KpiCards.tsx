import type { KpiSummary } from '../types/margin';
import {
  formatManShares,
  formatPercent,
  formatRatio,
  formatSignedYen,
  formatYen,
} from '../utils/format';

interface KpiCardsProps {
  kpi: KpiSummary;
}

function PnlBadge({ label, value }: { label: string; value: number | null }) {
  if (value === null) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-400 tabular-nums">
        {label}: —
      </span>
    );
  }
  const isPositive = value >= 0;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
        isPositive
          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
      }`}
    >
      {label}: {formatPercent(value)}
    </span>
  );
}

export function KpiCards({ kpi }: KpiCardsProps) {
  const ratioDiffSign = kpi.ratioDiff > 0 ? '+' : '';

  return (
    <section
      aria-label="主要指標サマリー"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* 1. 買残 平均建値 */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-rose-400">
            買残 平均建値
          </span>
          <PnlBadge label="含み損益" value={kpi.buyPnL} />
        </div>
        <div className="mt-3 text-2xl font-bold text-slate-50 tabular-nums">
          {formatYen(kpi.buyAvg, 1)}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
          <span>期間開始比 ({kpi.startDisplayDate})</span>
          <span className="font-medium text-slate-200">
            {formatSignedYen(kpi.buyAvgDiff, 1)} ({formatPercent(kpi.buyAvgDiffPct)})
          </span>
        </div>
      </div>

      {/* 2. 売残 平均建値 */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-sky-400">
            売残 平均建値
          </span>
          <PnlBadge label="含み損益" value={kpi.sellPnL} />
        </div>
        <div className="mt-3 text-2xl font-bold text-slate-50 tabular-nums">
          {formatYen(kpi.sellAvg, 1)}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
          <span>期間開始比 ({kpi.startDisplayDate})</span>
          <span className="font-medium text-slate-200">
            {formatSignedYen(kpi.sellAvgDiff, 1)} ({formatPercent(kpi.sellAvgDiffPct)})
          </span>
        </div>
      </div>

      {/* 3. 終値 */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-amber-400">
            最新終値 ({kpi.latestDisplayDate})
          </span>
          <span className="text-xs text-slate-400 tabular-nums">
            期間比{' '}
            <span
              className={
                kpi.closeDiff >= 0 ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'
              }
            >
              {formatPercent(kpi.closeDiffPct)}
            </span>
          </span>
        </div>
        <div className="mt-3 text-2xl font-bold text-slate-50 tabular-nums">
          {formatYen(kpi.close, 1)}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
          <span>期間レンジ</span>
          <span className="font-medium text-slate-200">
            {formatYen(kpi.minClose, 0)} 〜 {formatYen(kpi.maxClose, 0)}
          </span>
        </div>
      </div>

      {/* 4. 信用倍率 */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-purple-400">信用倍率</span>
          <span className="text-xs text-slate-400 tabular-nums">
            期間開始比 {ratioDiffSign}
            {kpi.ratioDiff.toFixed(2)}倍
          </span>
        </div>
        <div className="mt-3 text-2xl font-bold text-slate-50 tabular-nums">
          {formatRatio(kpi.ratio)}
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-slate-400 tabular-nums">
          <span>買残 / 売残</span>
          <span className="font-medium text-slate-200">
            {formatManShares(kpi.buyShares)} / {formatManShares(kpi.sellShares)}
          </span>
        </div>
      </div>
    </section>
  );
}
