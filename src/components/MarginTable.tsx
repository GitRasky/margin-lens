import { ArrowDownUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CalculatedMarginRecord,
  PositionFlowInfo,
  PositionFlowTone,
} from '../types/margin';
import {
  formatPercent,
  formatRatio,
  formatShares,
  formatYen,
} from '../utils/format';

interface MarginTableProps {
  records: CalculatedMarginRecord[];
}

const FLOW_BADGE_CLASS: Record<PositionFlowTone, string> = {
  positive: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  negative: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  neutral: 'border-slate-700 bg-slate-800/80 text-slate-300',
};

function FlowBadgeRow({
  sideLabel,
  sideColorClass,
  flow,
}: {
  sideLabel: '買' | '売';
  sideColorClass: string;
  flow: PositionFlowInfo | null;
}) {
  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap">
      <span className={`w-3 text-[10px] font-bold ${sideColorClass}`}>{sideLabel}</span>
      {flow ? (
        <span
          title={flow.description}
          className={`inline-block cursor-help rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${FLOW_BADGE_CLASS[flow.tone]}`}
        >
          {flow.label}
        </span>
      ) : (
        <span className="text-[11px] text-slate-500">—</span>
      )}
    </div>
  );
}

export function MarginTable({ records }: MarginTableProps) {
  // 仕様4.2: テーブル初期表示は日付降順（新しい順）
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const sortedRecords = useMemo(() => {
    const copy = [...records];
    copy.sort((a, b) =>
      sortOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
    return copy;
  }, [records, sortOrder]);

  return (
    <section
      aria-label="日次信用残データ一覧表"
      className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-100">日次データ一覧表</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            推定増減単価は異常値ガード（極小増減・±50%外等）に該当する場合「—」を表示します。建玉変動タイプは終値比±2%目安で分類（ホバーで詳細表示）
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
        >
          <ArrowDownUp className="h-3.5 w-3.5 text-sky-400" />
          並び替え：{sortOrder === 'desc' ? '新しい順' : '古い順'}
        </button>
      </div>

      <div className="max-h-[440px] overflow-auto rounded-xl border border-slate-800">
        <table className="w-full min-w-[1160px] border-collapse text-right text-xs tabular-nums">
          <thead className="sticky top-0 z-20 bg-slate-950 text-[11px] font-semibold text-slate-300 shadow-sm">
            <tr className="border-b border-slate-800">
              <th className="sticky left-0 z-30 bg-slate-950 px-3 py-3 text-left">日付</th>
              <th className="px-3 py-3">終値</th>
              <th className="px-3 py-3 whitespace-nowrap">推定増減単価（買 / 売）</th>
              <th className="px-3 py-3 text-left whitespace-nowrap">建玉変動タイプ（買 / 売）</th>
              <th className="px-3 py-3 text-rose-400">買残平均建値</th>
              <th className="px-3 py-3">買方乖離%</th>
              <th className="px-3 py-3 text-sky-400">売残平均建値</th>
              <th className="px-3 py-3">売方乖離%</th>
              <th className="px-3 py-3 text-purple-400">信用倍率</th>
              <th className="px-3 py-3">買残株数（前日比）</th>
              <th className="px-3 py-3">売残株数（前日比）</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 bg-slate-900">
            {sortedRecords.map((r) => {
              const buyPnlColor =
                r.buyPnL === null
                  ? 'text-slate-400'
                  : r.buyPnL >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400';
              const sellPnlColor =
                r.sellPnL === null
                  ? 'text-slate-400'
                  : r.sellPnL >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400';

              return (
                <tr key={r.date} className="group transition hover:bg-slate-800/50">
                  <td className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5 text-left font-medium text-slate-200 group-hover:bg-slate-800">
                    {r.date}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-amber-300">
                    {formatYen(r.close, 1)}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-300">
                    <span className="text-rose-300">{formatYen(r.estBuyPrice, 0)}</span>
                    <span className="mx-1 text-slate-600">/</span>
                    <span className="text-sky-300">{formatYen(r.estSellPrice, 0)}</span>
                  </td>
                  <td className="px-3 py-2 text-left">
                    <div className="flex flex-col gap-1">
                      <FlowBadgeRow
                        sideLabel="買"
                        sideColorClass="text-rose-400"
                        flow={r.buyFlow}
                      />
                      <FlowBadgeRow
                        sideLabel="売"
                        sideColorClass="text-sky-400"
                        flow={r.sellFlow}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-100">{formatYen(r.buyAvg, 1)}</td>
                  <td className={`px-3 py-2.5 font-semibold ${buyPnlColor}`}>
                    {formatPercent(r.buyPnL)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-100">{formatYen(r.sellAvg, 1)}</td>
                  <td className={`px-3 py-2.5 font-semibold ${sellPnlColor}`}>
                    {formatPercent(r.sellPnL)}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-purple-300">
                    {formatRatio(r.ratio)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-200">
                    <div>{formatShares(r.buyShares)}</div>
                    <div
                      className={`text-[11px] ${
                        r.deltaBuyShares === null
                          ? 'text-slate-500'
                          : r.deltaBuyShares >= 0
                            ? 'text-rose-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      ({formatShares(r.deltaBuyShares, true)})
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-200">
                    <div>{formatShares(r.sellShares)}</div>
                    <div
                      className={`text-[11px] ${
                        r.deltaSellShares === null
                          ? 'text-slate-500'
                          : r.deltaSellShares >= 0
                            ? 'text-sky-400'
                            : 'text-slate-400'
                      }`}
                    >
                      ({formatShares(r.deltaSellShares, true)})
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
