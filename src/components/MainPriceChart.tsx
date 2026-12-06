import { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CalculatedMarginRecord } from '../types/margin';
import { formatPercent, formatRatio, formatYen } from '../utils/format';

interface MainPriceChartProps {
  records: CalculatedMarginRecord[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: CalculatedMarginRecord }>;
}

function MainPriceTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const d = payload[0].payload;

  return (
    <div className="min-w-[230px] rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl backdrop-blur">
      <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1.5">
        <span className="font-semibold text-slate-100 tabular-nums">{d.date}</span>
        <span className="text-slate-400 tabular-nums">信用倍率: {formatRatio(d.ratio)}</span>
      </div>

      <div className="space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-rose-400">買残 平均建値</span>
          <span className="font-semibold text-slate-100">{formatYen(d.buyAvg, 1)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">買方 含み損益率</span>
          <span
            className={
              d.buyPnL === null
                ? 'text-slate-400'
                : d.buyPnL >= 0
                  ? 'font-semibold text-emerald-400'
                  : 'font-semibold text-rose-400'
            }
          >
            {formatPercent(d.buyPnL)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-sky-400">売残 平均建値</span>
          <span className="font-semibold text-slate-100">{formatYen(d.sellAvg, 1)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">売方 含み損益率</span>
          <span
            className={
              d.sellPnL === null
                ? 'text-slate-400'
                : d.sellPnL >= 0
                  ? 'font-semibold text-emerald-400'
                  : 'font-semibold text-rose-400'
            }
          >
            {formatPercent(d.sellPnL)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-1.5">
          <span className="text-amber-400">終値</span>
          <span className="font-bold text-amber-300">{formatYen(d.close, 1)}</span>
        </div>

        <div className="flex items-center justify-between gap-4 pt-0.5">
          <span className="text-slate-400">推定増減単価 (買/売)</span>
          <span className="font-semibold text-slate-200">
            <span className="text-rose-300">{formatYen(d.estBuyPrice, 0)}</span>
            <span className="mx-1 text-slate-600">/</span>
            <span className="text-sky-300">{formatYen(d.estSellPrice, 0)}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function MainPriceChart({ records }: MainPriceChartProps) {
  const [showClose, setShowClose] = useState(true);
  const [showEstPrice, setShowEstPrice] = useState(false);

  return (
    <section
      aria-label="平均建値と終値の推移グラフ"
      className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            買残・売残 平均建値と終値の推移
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            平均建値と現在株価の位置関係から、買い方・売り方のコスト水準を比較します
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600">
            <input
              type="checkbox"
              checked={showClose}
              onChange={(e) => setShowClose(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-amber-400"
            />
            終値を表示
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600">
            <input
              type="checkbox"
              checked={showEstPrice}
              onChange={(e) => setShowEstPrice(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-rose-400"
            />
            推定増減単価を表示
          </label>
        </div>
      </div>

      <div className="h-[340px] w-full sm:h-[380px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={records} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id="closeAreaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="displayDate"
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              minTickGap={20}
            />
            <YAxis
              stroke="#64748b"
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              domain={['auto', 'auto']}
              tickFormatter={(val: number) => `${val.toLocaleString('ja-JP')}`}
              width={64}
            />
            <Tooltip
              content={<MainPriceTooltip />}
              cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            <Legend
              wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
              formatter={(value: string) => <span className="text-slate-300">{value}</span>}
            />

            {showClose && (
              <Area
                type="linear"
                dataKey="close"
                name="終値"
                stroke="#fbbf24"
                strokeWidth={2}
                strokeDasharray="5 4"
                fill="url(#closeAreaGradient)"
                dot={false}
                activeDot={{ r: 4, fill: '#fbbf24', stroke: '#0f172a', strokeWidth: 2 }}
              />
            )}

            <Line
              type="linear"
              dataKey="buyAvg"
              name="買残 平均建値"
              stroke="#f43f5e"
              strokeWidth={2.5}
              dot={false}
              connectNulls
              activeDot={{ r: 5, fill: '#f43f5e', stroke: '#0f172a', strokeWidth: 2 }}
            />
            <Line
              type="linear"
              dataKey="sellAvg"
              name="売残 平均建値"
              stroke="#38bdf8"
              strokeWidth={2.5}
              dot={false}
              connectNulls
              activeDot={{ r: 5, fill: '#38bdf8', stroke: '#0f172a', strokeWidth: 2 }}
            />

            {showEstPrice && (
              <Line
                type="linear"
                dataKey="estBuyPrice"
                name="推定増減単価（買）"
                stroke="#fda4af"
                strokeWidth={1.5}
                strokeDasharray="2 3"
                dot={{ r: 3, fill: '#fb7185', strokeWidth: 0 }}
                connectNulls={false}
                activeDot={{ r: 5, fill: '#fb7185', stroke: '#0f172a', strokeWidth: 2 }}
              />
            )}

            {showEstPrice && (
              <Line
                type="linear"
                dataKey="estSellPrice"
                name="推定増減単価（売）"
                stroke="#7dd3fc"
                strokeWidth={1.5}
                strokeDasharray="2 3"
                dot={{ r: 3, fill: '#38bdf8', strokeWidth: 0 }}
                connectNulls={false}
                activeDot={{ r: 5, fill: '#38bdf8', stroke: '#0f172a', strokeWidth: 2 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
