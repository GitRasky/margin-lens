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
import { formatManShares, formatPercent, formatRatio, formatShares } from '../utils/format';

interface SecondaryChartsProps {
  records: CalculatedMarginRecord[];
}

type SecondaryTab = 'pnl' | 'shares' | 'delta';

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
      </div>
    </section>
  );
}
