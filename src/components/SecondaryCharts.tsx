import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CalculatedMarginRecord } from '../types/margin';
import {
  formatManShares,
  formatPercent,
  formatRatio,
  formatShares,
  formatYen,
} from '../utils/format';

interface SecondaryChartsProps {
  records: CalculatedMarginRecord[];
}

type SecondaryTab = 'pnl' | 'shares' | 'delta' | 'estPrice';

interface ChartPoint extends CalculatedMarginRecord {
  buySharesMan: number;
  sellSharesMan: number;
}

function PnlTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl tabular-nums">
      <p className="mb-1.5 font-semibold text-slate-100">{d.date}</p>
      <p className="text-rose-400">買方 含み損益率: {formatPercent(d.buyPnL)}</p>
      <p className="text-sky-400">売方 含み損益率: {formatPercent(d.sellPnL)}</p>
    </div>
  );
}

function SharesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl tabular-nums">
      <p className="mb-1.5 font-semibold text-slate-100">{d.date}</p>
      <p className="text-rose-400">買残株数: {formatManShares(d.buyShares)}</p>
      <p className="text-sky-400">売残株数: {formatManShares(d.sellShares)}</p>
      <p className="mt-1 border-t border-slate-800 pt-1 text-purple-400">
        信用倍率: {formatRatio(d.ratio)}
      </p>
    </div>
  );
}

function DeltaTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl tabular-nums">
      <p className="mb-1.5 font-semibold text-slate-100">{d.date}</p>
      <p className="text-rose-400">買残 前日比: {formatShares(d.deltaBuyShares, true)}</p>
      <p className="text-sky-400">売残 前日比: {formatShares(d.deltaSellShares, true)}</p>
    </div>
  );
}

function EstPriceTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="min-w-[230px] rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl tabular-nums">
      <p className="mb-1.5 border-b border-slate-800 pb-1 font-semibold text-slate-100">
        {d.date}
      </p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-400">終値</span>
          <span className="font-semibold text-amber-300">{formatYen(d.close, 1)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-rose-400">推定増減単価（買）</span>
          <span className="font-semibold text-slate-100">{formatYen(d.estBuyPrice, 0)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
          <span>買残 前日比</span>
          <span>{formatShares(d.deltaBuyShares, true)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1">
          <span className="text-sky-400">推定増減単価（売）</span>
          <span className="font-semibold text-slate-100">{formatYen(d.estSellPrice, 0)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
          <span>売残 前日比</span>
          <span>{formatShares(d.deltaSellShares, true)}</span>
        </div>
      </div>
    </div>
  );
}

export function SecondaryCharts({ records }: SecondaryChartsProps) {
  const [activeTab, setActiveTab] = useState<SecondaryTab>('pnl');

  const chartData = useMemo<ChartPoint[]>(
    () =>
      records.map((r) => ({
        ...r,
        buySharesMan: Number((r.buyShares / 10000).toFixed(2)),
        sellSharesMan: Number((r.sellShares / 10000).toFixed(2)),
      })),
    [records]
  );

  const tabs: Array<{ id: SecondaryTab; label: string }> = [
    { id: 'pnl', label: '含み損益率の推移（%）' },
    { id: 'shares', label: '信用残株数・信用倍率の推移' },
    { id: 'delta', label: '日次増減株数の推移（前日比）' },
    { id: 'estPrice', label: '推定増減単価の推移（円）' },
  ];

  return (
    <section
      aria-label="補助分析グラフ"
      className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="サブグラフ切替"
          className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  isActive
                    ? 'bg-slate-800 text-sky-300 shadow'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-[300px] w-full sm:h-[340px]">
        {activeTab === 'pnl' && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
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
                tickFormatter={(v: number) => `${v}%`}
                width={52}
              />
              <Tooltip
                content={<PnlTooltip />}
                cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                formatter={(value: string) => <span className="text-slate-300">{value}</span>}
              />
              <ReferenceLine
                y={0}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                label={{
                  value: '0%',
                  position: 'insideTopRight',
                  fill: '#94a3b8',
                  fontSize: 11,
                }}
              />
              <Line
                type="linear"
                dataKey="buyPnL"
                name="買方 含み損益率 (%)"
                stroke="#f43f5e"
                strokeWidth={2.2}
                dot={false}
                connectNulls
              />
              <Line
                type="linear"
                dataKey="sellPnL"
                name="売方 含み損益率 (%)"
                stroke="#38bdf8"
                strokeWidth={2.2}
                dot={false}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        )}

        {activeTab === 'shares' && (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="displayDate"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                minTickGap={20}
              />
              <YAxis
                yAxisId="left"
                stroke="#64748b"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(v: number) => `${v.toLocaleString('ja-JP')}万`}
                width={68}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#a855f7"
                tick={{ fill: '#c084fc', fontSize: 11 }}
                domain={[0, (dataMax: number) => Math.max(2, Math.ceil(dataMax * 1.1))]}
                tickFormatter={(v: number) => `${v.toFixed(1)}倍`}
                width={52}
              />
              <Tooltip
                content={<SharesTooltip />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                formatter={(value: string) => <span className="text-slate-300">{value}</span>}
              />
              <ReferenceLine
                yAxisId="right"
                y={1}
                stroke="#c084fc"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                label={{
                  value: '1.0倍',
                  position: 'insideTopRight',
                  fill: '#d8b4fe',
                  fontSize: 11,
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="buySharesMan"
                name="買残株数 (万株)"
                fill="#f43f5e"
                fillOpacity={0.75}
                radius={[3, 3, 0, 0]}
              />
              <Bar
                yAxisId="left"
                dataKey="sellSharesMan"
                name="売残株数 (万株)"
                fill="#38bdf8"
                fillOpacity={0.75}
                radius={[3, 3, 0, 0]}
              />
              <Line
                yAxisId="right"
                type="linear"
                dataKey="ratio"
                name="信用倍率 (倍)"
                stroke="#a855f7"
                strokeWidth={2.5}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}

        {activeTab === 'delta' && (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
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
                tickFormatter={(v: number) => `${Math.round(v / 10000).toLocaleString('ja-JP')}万`}
                width={64}
              />
              <Tooltip
                content={<DeltaTooltip />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                formatter={(value: string) => <span className="text-slate-300">{value}</span>}
              />
              <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" />
              <Bar
                dataKey="deltaBuyShares"
                name="買残前日比 (株)"
                fill="#f43f5e"
                fillOpacity={0.85}
                radius={[2, 2, 0, 0]}
              />
              <Bar
                dataKey="deltaSellShares"
                name="売残前日比 (株)"
                fill="#38bdf8"
                fillOpacity={0.85}
                radius={[2, 2, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}

        {activeTab === 'estPrice' && (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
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
                content={<EstPriceTooltip />}
                cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '4 4' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                formatter={(value: string) => <span className="text-slate-300">{value}</span>}
              />
              <Line
                type="linear"
                dataKey="close"
                name="終値"
                stroke="#fbbf24"
                strokeWidth={1.8}
                strokeDasharray="5 4"
                dot={false}
              />
              <Line
                type="linear"
                dataKey="estBuyPrice"
                name="推定増減単価（買）"
                stroke="#f43f5e"
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#f43f5e', strokeWidth: 0 }}
                connectNulls={false}
                activeDot={{ r: 5, fill: '#f43f5e', stroke: '#0f172a', strokeWidth: 2 }}
              />
              <Line
                type="linear"
                dataKey="estSellPrice"
                name="推定増減単価（売）"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#38bdf8', strokeWidth: 0 }}
                connectNulls={false}
                activeDot={{ r: 5, fill: '#38bdf8', stroke: '#0f172a', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
