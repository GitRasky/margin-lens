import { ChevronDown, ChevronUp, Crosshair } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { ScreenerRow } from '../types/margin';
import { formatPercent, formatRatio, formatYen } from '../utils/format';

interface ScreenerMapProps {
  allRows: ScreenerRow[];
  matchedCodes: Set<string>;
  onSelectStock: (code: string) => void;
}

interface MapPoint {
  code: string;
  name: string;
  buyPnL: number;
  sellPnL: number;
  close: number;
  ratio: number;
  diagnosisLabel: string;
  matched: boolean;
}

function getNiceBound(minVal: number, maxVal: number, minSpan = 10): [number, number] {
  const rawMin = Math.min(minVal, -minSpan);
  const rawMax = Math.max(maxVal, minSpan);
  const padMin = Math.max(2, Math.abs(rawMin) * 0.12);
  const padMax = Math.max(2, Math.abs(rawMax) * 0.12);
  return [Math.floor(rawMin - padMin), Math.ceil(rawMax + padMax)];
}

function MapTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: MapPoint }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="min-w-[210px] rounded-xl border border-slate-700 bg-slate-950/95 p-3 text-xs shadow-2xl tabular-nums">
      <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-slate-800 pb-1">
        <span className="font-bold text-slate-100">
          {d.code} {d.name}
        </span>
        {!d.matched && (
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
            条件外
          </span>
        )}
      </div>
      <div className="space-y-1">
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">終値</span>
          <span className="font-semibold text-slate-100">{formatYen(d.close, 1)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">信用倍率</span>
          <span className="font-semibold text-purple-300">{formatRatio(d.ratio)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-rose-400">買方含み損益率</span>
          <span
            className={`font-semibold ${
              d.buyPnL > 0 ? 'text-emerald-300' : d.buyPnL < 0 ? 'text-rose-300' : 'text-slate-200'
            }`}
          >
            {formatPercent(d.buyPnL)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-sky-400">売方含み損益率</span>
          <span
            className={`font-semibold ${
              d.sellPnL > 0 ? 'text-emerald-300' : d.sellPnL < 0 ? 'text-rose-300' : 'text-slate-200'
            }`}
          >
            {formatPercent(d.sellPnL)}
          </span>
        </div>
        <p className="mt-1.5 border-t border-slate-800 pt-1 text-[11px] text-slate-300">
          {d.diagnosisLabel}
        </p>
      </div>
    </div>
  );
}

export function ScreenerMap({
  allRows,
  matchedCodes,
  onSelectStock,
}: ScreenerMapProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [compareMode, setCompareMode] = useState<'matched_only' | 'compare_all'>('compare_all');

  const { matchedPoints, unmatchedPoints, omittedCount, xDomain, yDomain } = useMemo(() => {
    const matched: MapPoint[] = [];
    const unmatched: MapPoint[] = [];
    let omitted = 0;

    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    let hasPoint = false;

    for (const row of allRows) {
      if (
        row.buyPnL === null ||
        row.sellPnL === null ||
        !Number.isFinite(row.buyPnL) ||
        !Number.isFinite(row.sellPnL)
      ) {
        if (matchedCodes.has(row.code) || compareMode === 'compare_all') {
          omitted += 1;
        }
        continue;
      }

      const isMatched = matchedCodes.has(row.code);
      if (compareMode === 'matched_only' && !isMatched) {
        continue;
      }

      const pt: MapPoint = {
        code: row.code,
        name: row.name,
        buyPnL: Number(row.buyPnL.toFixed(2)),
        sellPnL: Number(row.sellPnL.toFixed(2)),
        close: row.close,
        ratio: row.ratio,
        diagnosisLabel: row.diagnosis.supplyBalance.label,
        matched: isMatched,
      };

      if (!hasPoint) {
        minX = pt.buyPnL;
        maxX = pt.buyPnL;
        minY = pt.sellPnL;
        maxY = pt.sellPnL;
        hasPoint = true;
      } else {
        if (pt.buyPnL < minX) minX = pt.buyPnL;
        if (pt.buyPnL > maxX) maxX = pt.buyPnL;
        if (pt.sellPnL < minY) minY = pt.sellPnL;
        if (pt.sellPnL > maxY) maxY = pt.sellPnL;
      }

      if (isMatched) {
        matched.push(pt);
      } else {
        unmatched.push(pt);
      }
    }

    return {
      matchedPoints: matched,
      unmatchedPoints: unmatched,
      omittedCount: omitted,
      xDomain: getNiceBound(minX, maxX, 10),
      yDomain: getNiceBound(minY, maxY, 10),
    };
  }, [allRows, matchedCodes, compareMode]);

  const handlePointClick = (entry: unknown) => {
    if (!entry || typeof entry !== 'object') return;
    const maybeCode =
      (entry as { code?: unknown }).code ??
      (entry as { payload?: { code?: unknown } }).payload?.code;
    if (typeof maybeCode === 'string' && maybeCode) {
      onSelectStock(maybeCode);
    }
  };

  return (
    <section
      aria-label="4象限 需給ポジショニングマップ"
      className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2 text-left"
        >
          <Crosshair className="h-4 w-4 text-sky-400" />
          <h2 className="text-base font-bold text-slate-100">
            4象限 需給ポジショニングマップ
          </h2>
          {isOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {isOpen && (
          <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setCompareMode('compare_all')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                compareMode === 'compare_all'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              全銘柄と比較表示
            </button>
            <button
              type="button"
              onClick={() => setCompareMode('matched_only')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                compareMode === 'matched_only'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              条件一致のみ表示
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-slate-400">
            横軸：買方含み損益率（%）／ 縦軸：売方含み損益率（%）。点をクリックすると個別分析画面を開きます。
            {omittedCount > 0 && (
              <span className="ml-1 text-slate-500">
                （売残・買残のいずれかが0の{omittedCount}銘柄はマップ外）
              </span>
            )}
          </p>

          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-rose-300">
              <span className="font-bold">左上：</span>戻り売り警戒（買損・売益）
            </div>
            <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-sky-300">
              <span className="font-bold">右上：</span>両方含み益
            </div>
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-amber-300">
              <span className="font-bold">左下：</span>両方含み損
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-300">
              <span className="font-bold">右下：</span>踏み上げ優勢（買益・売損）
            </div>
          </div>

          {matchedPoints.length === 0 && unmatchedPoints.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 text-xs text-slate-400">
              表示できる銘柄データがありません（条件を緩和するか売残/買残データを確認してください）。
            </div>
          ) : (
            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 16, right: 20, bottom: 20, left: 4 }}>
                  <ReferenceArea
                    x1={xDomain[0]}
                    x2={0}
                    y1={0}
                    y2={yDomain[1]}
                    fill="#f43f5e"
                    fillOpacity={0.06}
                  />
                  <ReferenceArea
                    x1={0}
                    x2={xDomain[1]}
                    y1={0}
                    y2={yDomain[1]}
                    fill="#38bdf8"
                    fillOpacity={0.05}
                  />
                  <ReferenceArea
                    x1={xDomain[0]}
                    x2={0}
                    y1={yDomain[0]}
                    y2={0}
                    fill="#f59e0b"
                    fillOpacity={0.05}
                  />
                  <ReferenceArea
                    x1={0}
                    x2={xDomain[1]}
                    y1={yDomain[0]}
                    y2={0}
                    fill="#10b981"
                    fillOpacity={0.08}
                  />

                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="buyPnL"
                    name="買方含み損益率"
                    domain={xDomain}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    stroke="#334155"
                    label={{
                      value: '買方含み損益率 (%)',
                      position: 'insideBottom',
                      offset: -12,
                      fill: '#94a3b8',
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="sellPnL"
                    name="売方含み損益率"
                    domain={yDomain}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    stroke="#334155"
                    width={56}
                    label={{
                      value: '売方含み損益率 (%)',
                      angle: -90,
                      position: 'insideLeft',
                      offset: 8,
                      fill: '#94a3b8',
                      fontSize: 11,
                      style: { textAnchor: 'middle' },
                    }}
                  />
                  <ZAxis range={[90, 90]} />

                  <ReferenceLine x={0} stroke="#64748b" strokeDasharray="4 4" />
                  <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" />

                  <Tooltip content={<MapTooltip />} cursor={{ strokeDasharray: '3 3', stroke: '#475569' }} />

                  {compareMode === 'compare_all' && unmatchedPoints.length > 0 && (
                    <Scatter
                      name="条件外"
                      data={unmatchedPoints}
                      fill="#64748b"
                      fillOpacity={0.45}
                      stroke="#94a3b8"
                      strokeOpacity={0.35}
                      className="cursor-pointer"
                      onClick={handlePointClick}
                      isAnimationActive={false}
                    />
                  )}
                  <Scatter
                    name="条件一致"
                    data={matchedPoints}
                    fill="#38bdf8"
                    fillOpacity={0.95}
                    stroke="#e0f2fe"
                    strokeWidth={1.5}
                    className="cursor-pointer"
                    onClick={handlePointClick}
                    isAnimationActive={false}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-sky-100 bg-sky-400" />
              条件一致（{matchedPoints.length}銘柄）
            </span>
            {compareMode === 'compare_all' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-500/70" />
                条件外（{unmatchedPoints.length}銘柄）
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
