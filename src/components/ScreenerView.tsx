import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Download,
  Filter,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  DiagnosisTone,
  PnlSignCondition,
  PositionFlowInfo,
  PositionFlowTone,
  PriceVsAvgCondition,
  SavedScreenerPreset,
  ScreenerFilter,
  ScreenerRow,
  ScreenerSortKey,
  SignalCondition,
  TrendCondition,
} from '../types/margin';
import { formatPercent, formatRatio, formatYen } from '../utils/format';
import type { ScreenerPatrolContext } from '../utils/navigation';
import {
  applyScreenerFilter,
  BUILT_IN_SCREENER_PRESETS,
  BUY_FLOW_OPTIONS,
  createDefaultScreenerFilter,
  downloadScreenerCsv,
  getActiveSignalLabels,
  isFilterActive,
  loadSavedScreenerPresets,
  saveSavedScreenerPresets,
  SELL_FLOW_OPTIONS,
  SIGNAL_LABELS,
  sortScreenerRows,
} from '../utils/screener';
import { ScreenerMap } from './ScreenerMap';

interface ScreenerViewProps {
  allRows: ScreenerRow[];
  filter: ScreenerFilter;
  onChangeFilter: (next: ScreenerFilter) => void;
  activePresetId: string | null;
  onChangeActivePresetId: (id: string | null) => void;
  sortKey: ScreenerSortKey;
  onChangeSortKey: (key: ScreenerSortKey) => void;
  sortDir: 'asc' | 'desc';
  onChangeSortDir: (dir: 'asc' | 'desc') => void;
  onSelectStock: (
    code: string,
    patrolContext?: ScreenerPatrolContext | null
  ) => void;
  onOpenAutoUpdate: () => void;
}

const PRESET_TONE_CLASS = {
  positive: {
    idle: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200 hover:bg-emerald-500/15',
    active: 'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/50',
  },
  warning: {
    idle: 'border-amber-500/30 bg-amber-500/5 text-amber-200 hover:bg-amber-500/15',
    active: 'border-amber-400 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/50',
  },
  danger: {
    idle: 'border-rose-500/30 bg-rose-500/5 text-rose-200 hover:bg-rose-500/15',
    active: 'border-rose-400 bg-rose-500/20 text-rose-100 ring-1 ring-rose-400/50',
  },
  neutral: {
    idle: 'border-sky-500/30 bg-sky-500/5 text-sky-200 hover:bg-sky-500/15',
    active: 'border-sky-400 bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/50',
  },
} as const;

const DIAGNOSIS_BADGE_CLASS: Record<DiagnosisTone, string> = {
  positive: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  danger: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  neutral: 'border-slate-700 bg-slate-800/80 text-slate-300',
};

const FLOW_BADGE_CLASS: Record<PositionFlowTone, string> = {
  positive: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  negative: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  neutral: 'border-slate-700 bg-slate-800/80 text-slate-300',
};

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none tabular-nums';

const LABEL_CLASS = 'mb-1 block text-[11px] font-semibold text-slate-400';

function pnlColorClass(value: number | null): string {
  if (value === null) return 'text-slate-500';
  if (value > 0) return 'text-emerald-400';
  if (value < 0) return 'text-rose-400';
  return 'text-slate-300';
}

function FlowMiniCell({
  buyFlow,
  sellFlow,
}: {
  buyFlow: PositionFlowInfo | null;
  sellFlow: PositionFlowInfo | null;
}) {
  return (
    <div className="space-y-1 text-left">
      <div className="flex items-center gap-1 whitespace-nowrap">
        <span className="w-3 text-[10px] font-bold text-rose-400">買</span>
        {buyFlow ? (
          <span
            title={buyFlow.description}
            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${FLOW_BADGE_CLASS[buyFlow.tone]}`}
          >
            {buyFlow.label}
          </span>
        ) : (
          <span className="text-[10px] text-slate-500">—</span>
        )}
      </div>
      <div className="flex items-center gap-1 whitespace-nowrap">
        <span className="w-3 text-[10px] font-bold text-sky-400">売</span>
        {sellFlow ? (
          <span
            title={sellFlow.description}
            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${FLOW_BADGE_CLASS[sellFlow.tone]}`}
          >
            {sellFlow.label}
          </span>
        ) : (
          <span className="text-[10px] text-slate-500">—</span>
        )}
      </div>
    </div>
  );
}

function SortIcon({
  columnKey,
  activeKey,
  sortDir,
}: {
  columnKey: ScreenerSortKey;
  activeKey: ScreenerSortKey;
  sortDir: 'asc' | 'desc';
}) {
  if (columnKey !== activeKey) {
    return <ArrowUpDown className="inline h-3 w-3 text-slate-600" />;
  }
  return sortDir === 'asc' ? (
    <ArrowUp className="inline h-3 w-3 text-sky-400" />
  ) : (
    <ArrowDown className="inline h-3 w-3 text-sky-400" />
  );
}

function shortDiagnosisLabel(fullLabel: string): string {
  const idx = fullLabel.indexOf('（');
  return idx > 0 ? fullLabel.slice(0, idx) : fullLabel;
}

export function ScreenerView({
  allRows,
  filter,
  onChangeFilter,
  activePresetId,
  onChangeActivePresetId,
  sortKey,
  onChangeSortKey,
  sortDir,
  onChangeSortDir,
  onSelectStock,
  onOpenAutoUpdate,
}: ScreenerViewProps) {
  const [savedPresets, setSavedPresets] = useState<SavedScreenerPreset[]>(() =>
    loadSavedScreenerPresets()
  );
  const [presetNameInput, setPresetNameInput] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(true);

  const updateFilter = (patch: Partial<ScreenerFilter>) => {
    onChangeActivePresetId(null);
    onChangeFilter({ ...filter, ...patch });
  };

  const handleApplyBuiltIn = (presetId: string) => {
    const preset = BUILT_IN_SCREENER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (activePresetId === presetId) {
      onChangeActivePresetId(null);
      onChangeFilter(createDefaultScreenerFilter());
      return;
    }
    onChangeActivePresetId(presetId);
    onChangeFilter({
      ...createDefaultScreenerFilter(),
      ...preset.filter,
    });
  };

  const handleApplySaved = (preset: SavedScreenerPreset) => {
    onChangeActivePresetId(`saved:${preset.id}`);
    onChangeFilter({
      ...createDefaultScreenerFilter(),
      ...preset.filter,
    });
  };

  const handleSaveCurrentPreset = () => {
    const name = presetNameInput.trim();
    if (!name) return;
    const newPreset: SavedScreenerPreset = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      filter: { ...filter },
      createdAt: new Date().toISOString(),
    };
    const next = [newPreset, ...savedPresets];
    setSavedPresets(next);
    saveSavedScreenerPresets(next);
    onChangeActivePresetId(`saved:${newPreset.id}`);
    setPresetNameInput('');
  };

  const handleDeleteSavedPreset = (id: string) => {
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    saveSavedScreenerPresets(next);
    if (activePresetId === `saved:${id}`) {
      onChangeActivePresetId(null);
    }
  };

  const handleReset = () => {
    onChangeActivePresetId(null);
    onChangeFilter(createDefaultScreenerFilter());
  };

  const handleSort = (key: ScreenerSortKey) => {
    if (sortKey === key) {
      onChangeSortDir(sortDir === 'asc' ? 'desc' : 'asc');
      return;
    }
    onChangeSortKey(key);
    // コード・銘柄名・信用倍率は昇順スタート、それ以外は降順スタート
    onChangeSortDir(
      key === 'code' || key === 'name' || key === 'ratio' ? 'asc' : 'desc'
    );
  };

  const presetCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const preset of BUILT_IN_SCREENER_PRESETS) {
      counts[preset.id] = applyScreenerFilter(allRows, {
        ...createDefaultScreenerFilter(),
        ...preset.filter,
      }).length;
    }
    return counts;
  }, [allRows]);

  const filteredRows = useMemo(
    () => applyScreenerFilter(allRows, filter),
    [allRows, filter]
  );

  const sortedRows = useMemo(
    () => sortScreenerRows(filteredRows, sortKey, sortDir),
    [filteredRows, sortKey, sortDir]
  );

  const matchedCodes = useMemo(
    () => new Set(filteredRows.map((r) => r.code)),
    [filteredRows]
  );

  const hasActiveFilter = isFilterActive(filter);

  const currentPatrolLabel = useMemo(() => {
    if (activePresetId) {
      if (activePresetId.startsWith('saved:')) {
        const savedId = activePresetId.slice('saved:'.length);
        const saved = savedPresets.find((p) => p.id === savedId);
        if (saved) return saved.name;
      } else {
        const builtIn = BUILT_IN_SCREENER_PRESETS.find((p) => p.id === activePresetId);
        if (builtIn) return builtIn.name;
      }
    }
    return hasActiveFilter ? 'スクリーナー抽出' : 'スクリーナー順';
  }, [activePresetId, savedPresets, hasActiveFilter]);

  const buildPatrolContext = (): ScreenerPatrolContext => ({
    label: currentPatrolLabel,
    codes: sortedRows.map((r) => r.code),
  });

  const handleRowOrMapSelect = (code: string) => {
    onSelectStock(code, hasActiveFilter ? buildPatrolContext() : null);
  };

  const handleStartPatrol = () => {
    if (sortedRows.length === 0) return;
    onSelectStock(sortedRows[0].code, buildPatrolContext());
  };

  return (
    <div className="space-y-6">
      {/* 戦略プリセット & マイ条件 */}
      <section
        aria-label="戦略プリセット"
        className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <h2 className="text-base font-bold text-slate-100">
              戦略プリセット
            </h2>
            <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold text-sky-300 tabular-nums">
              抽出 {filteredRows.length} / 全 {allRows.length} 銘柄
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartPatrol}
              disabled={sortedRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              <Play className="h-3.5 w-3.5" />
              {hasActiveFilter ? '抽出結果をグラフ巡回' : 'この順でグラフ巡回'}
            </button>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                条件リセット
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAutoUpdate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/50 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
              一括自動更新
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {BUILT_IN_SCREENER_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            const toneStyle = PRESET_TONE_CLASS[preset.tone];
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyBuiltIn(preset.id)}
                className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition ${
                  active ? toneStyle.active : toneStyle.idle
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-bold">{preset.name}</span>
                  <span className="rounded-md bg-slate-950/60 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                    {presetCounts[preset.id] ?? 0}件
                  </span>
                </div>
                <span className="mt-1 text-[11px] text-slate-300/85">
                  {preset.description}
                </span>
              </button>
            );
          })}
        </div>

        {savedPresets.length > 0 && (
          <div className="mt-4 border-t border-slate-800 pt-3">
            <p className="mb-2 text-[11px] font-semibold text-slate-400">
              マイ条件（保存済み）
            </p>
            <div className="flex flex-wrap gap-2">
              {savedPresets.map((preset) => {
                const active = activePresetId === `saved:${preset.id}`;
                return (
                  <div
                    key={preset.id}
                    className={`inline-flex items-center rounded-lg border text-xs transition ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleApplySaved(preset)}
                      className="px-2.5 py-1 font-semibold"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedPreset(preset.id)}
                      aria-label={`${preset.name}を削除`}
                      className="border-l border-slate-800 px-1.5 py-1 text-slate-400 hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* カスタムフィルタービルダー（AND条件） */}
      <section
        aria-label="カスタム絞り込み条件"
        className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
      >
        <button
          type="button"
          onClick={() => setIsFilterOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-sky-400" />
            <h2 className="text-base font-bold text-slate-100">
              カスタム絞り込み条件（AND条件）
            </h2>
            {hasActiveFilter && (
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                適用中
              </span>
            )}
          </div>
          {isFilterOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {isFilterOpen && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* キーワード検索 */}
              <div>
                <label className={LABEL_CLASS} htmlFor="screener-query">
                  銘柄コード・名称
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                  <input
                    id="screener-query"
                    type="text"
                    value={filter.query}
                    onChange={(e) => updateFilter({ query: e.target.value })}
                    placeholder="例: 9984 / そふと"
                    className={`${INPUT_CLASS} pl-8`}
                  />
                </div>
              </div>

              {/* 信用倍率範囲 */}
              <div>
                <span className={LABEL_CLASS}>信用倍率（倍）</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    value={filter.ratioMin}
                    onChange={(e) => updateFilter({ ratioMin: e.target.value })}
                    placeholder="下限"
                    aria-label="信用倍率下限"
                    className={INPUT_CLASS}
                  />
                  <span className="text-xs text-slate-500">〜</span>
                  <input
                    type="number"
                    step="0.1"
                    value={filter.ratioMax}
                    onChange={(e) => updateFilter({ ratioMax: e.target.value })}
                    placeholder="上限"
                    aria-label="信用倍率上限"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* 終値 vs 買残平均建値 */}
              <div>
                <label className={LABEL_CLASS} htmlFor="screener-vs-buy">
                  終値 vs 買残平均建値
                </label>
                <select
                  id="screener-vs-buy"
                  value={filter.closeVsBuyAvg}
                  onChange={(e) =>
                    updateFilter({
                      closeVsBuyAvg: e.target.value as PriceVsAvgCondition,
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="any">指定なし</option>
                  <option value="close_above">終値が買建値より上</option>
                  <option value="close_below">終値が買建値より下</option>
                  <option value="near_3pct">買建値の ±3% 以内</option>
                  <option value="near_5pct">買建値の ±5% 以内</option>
                </select>
              </div>

              {/* 終値 vs 売残平均建値 */}
              <div>
                <label className={LABEL_CLASS} htmlFor="screener-vs-sell">
                  終値 vs 売残平均建値
                </label>
                <select
                  id="screener-vs-sell"
                  value={filter.closeVsSellAvg}
                  onChange={(e) =>
                    updateFilter({
                      closeVsSellAvg: e.target.value as PriceVsAvgCondition,
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="any">指定なし</option>
                  <option value="close_above">終値が売建値より上</option>
                  <option value="close_below">終値が売建値より下</option>
                  <option value="near_3pct">売建値の ±3% 以内</option>
                  <option value="near_5pct">売建値の ±5% 以内</option>
                </select>
              </div>

              {/* 買方含み損益率 */}
              <div className="sm:col-span-2 lg:col-span-2">
                <span className={LABEL_CLASS}>買方 含み損益率（%）</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={filter.buyPnlSign}
                    onChange={(e) =>
                      updateFilter({
                        buyPnlSign: e.target.value as PnlSignCondition,
                      })
                    }
                    aria-label="買方含み損益率の符号"
                    className={INPUT_CLASS}
                  >
                    <option value="any">すべて</option>
                    <option value="positive">プラス（含み益）</option>
                    <option value="negative">マイナス（含み損）</option>
                  </select>
                  <input
                    type="number"
                    step="0.5"
                    value={filter.buyPnlMin}
                    onChange={(e) => updateFilter({ buyPnlMin: e.target.value })}
                    placeholder="下限 %"
                    aria-label="買方含み損益率下限"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="number"
                    step="0.5"
                    value={filter.buyPnlMax}
                    onChange={(e) => updateFilter({ buyPnlMax: e.target.value })}
                    placeholder="上限 %"
                    aria-label="買方含み損益率上限"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* 売方含み損益率 */}
              <div className="sm:col-span-2 lg:col-span-2">
                <span className={LABEL_CLASS}>売方 含み損益率（%）</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={filter.sellPnlSign}
                    onChange={(e) =>
                      updateFilter({
                        sellPnlSign: e.target.value as PnlSignCondition,
                      })
                    }
                    aria-label="売方含み損益率の符号"
                    className={INPUT_CLASS}
                  >
                    <option value="any">すべて</option>
                    <option value="positive">プラス（含み益）</option>
                    <option value="negative">マイナス（含み損）</option>
                  </select>
                  <input
                    type="number"
                    step="0.5"
                    value={filter.sellPnlMin}
                    onChange={(e) => updateFilter({ sellPnlMin: e.target.value })}
                    placeholder="下限 %"
                    aria-label="売方含み損益率下限"
                    className={INPUT_CLASS}
                  />
                  <input
                    type="number"
                    step="0.5"
                    value={filter.sellPnlMax}
                    onChange={(e) => updateFilter({ sellPnlMax: e.target.value })}
                    placeholder="上限 %"
                    aria-label="売方含み損益率上限"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* トレンド期間 + 各種トレンド */}
              <div>
                <span className={LABEL_CLASS}>トレンド比較期間</span>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => updateFilter({ trendPeriod: '1d' })}
                    className={`rounded-md py-1 font-semibold transition ${
                      filter.trendPeriod === '1d'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    1日比
                  </button>
                  <button
                    type="button"
                    onClick={() => updateFilter({ trendPeriod: '5d' })}
                    className={`rounded-md py-1 font-semibold transition ${
                      filter.trendPeriod === '5d'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    5日比
                  </button>
                </div>
              </div>

              <div>
                <label className={LABEL_CLASS} htmlFor="screener-buy-trend">
                  買残増減（{filter.trendPeriod === '1d' ? '1日' : '5日'}）
                </label>
                <select
                  id="screener-buy-trend"
                  value={filter.buySharesTrend}
                  onChange={(e) =>
                    updateFilter({
                      buySharesTrend: e.target.value as TrendCondition,
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="any">指定なし</option>
                  <option value="up">増加</option>
                  <option value="down">減少</option>
                </select>
              </div>

              <div>
                <label className={LABEL_CLASS} htmlFor="screener-sell-trend">
                  売残増減（{filter.trendPeriod === '1d' ? '1日' : '5日'}）
                </label>
                <select
                  id="screener-sell-trend"
                  value={filter.sellSharesTrend}
                  onChange={(e) =>
                    updateFilter({
                      sellSharesTrend: e.target.value as TrendCondition,
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="any">指定なし</option>
                  <option value="up">増加</option>
                  <option value="down">減少</option>
                </select>
              </div>

              <div>
                <label className={LABEL_CLASS} htmlFor="screener-ratio-trend">
                  信用倍率変化（{filter.trendPeriod === '1d' ? '1日' : '5日'}）
                </label>
                <select
                  id="screener-ratio-trend"
                  value={filter.ratioTrend}
                  onChange={(e) =>
                    updateFilter({
                      ratioTrend: e.target.value as TrendCondition,
                    })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="any">指定なし</option>
                  <option value="up">上昇</option>
                  <option value="down">低下</option>
                </select>
              </div>

              {/* 建玉変動タイプ */}
              <div>
                <label className={LABEL_CLASS} htmlFor="screener-buy-flow">
                  建玉変動タイプ（買）
                </label>
                <select
                  id="screener-buy-flow"
                  value={filter.buyFlowLabel}
                  onChange={(e) =>
                    updateFilter({ buyFlowLabel: e.target.value })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">指定なし</option>
                  {BUY_FLOW_OPTIONS.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={LABEL_CLASS} htmlFor="screener-sell-flow">
                  建玉変動タイプ（売）
                </label>
                <select
                  id="screener-sell-flow"
                  value={filter.sellFlowLabel}
                  onChange={(e) =>
                    updateFilter({ sellFlowLabel: e.target.value })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">指定なし</option>
                  {SELL_FLOW_OPTIONS.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {/* シグナル */}
              <div className="sm:col-span-2 lg:col-span-2">
                <label className={LABEL_CLASS} htmlFor="screener-signal">
                  直近営業日の反転・節目シグナル
                </label>
                <select
                  id="screener-signal"
                  value={filter.signal}
                  onChange={(e) =>
                    updateFilter({ signal: e.target.value as SignalCondition })
                  }
                  className={INPUT_CLASS}
                >
                  <option value="any">指定なし</option>
                  {(
                    Object.keys(SIGNAL_LABELS) as Array<
                      Exclude<SignalCondition, 'any'>
                    >
                  ).map((key) => (
                    <option key={key} value={key}>
                      {SIGNAL_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* マイ条件保存バー */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCurrentPreset();
                  }
                }}
                placeholder="現在の条件に名前をつけて保存（例: 割安踏み上げ候補）"
                className="min-w-[240px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveCurrentPreset}
                disabled={!presetNameInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                マイ条件に保存
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4象限 需給ポジショニングマップ */}
      <ScreenerMap
        allRows={allRows}
        matchedCodes={matchedCodes}
        onSelectStock={handleRowOrMapSelect}
      />

      {/* 横断比較テーブル */}
      <section
        aria-label="全銘柄横断比較テーブル"
        className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              横断比較テーブル（{sortedRows.length} / {allRows.length}銘柄）
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              行をクリックするとその銘柄の個別分析画面に切り替わります。ヘッダーで並び替え可能（未算出データは末尾）。
            </p>
          </div>

          <button
            type="button"
            onClick={() => downloadScreenerCsv(sortedRows)}
            disabled={sortedRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            抽出結果を CSV 出力
          </button>
        </div>

        {sortedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-12 text-center">
            <p className="text-sm font-semibold text-slate-300">
              条件に一致する銘柄がありません
            </p>
            <p className="text-xs text-slate-500">
              フィルター条件を緩和するか、「条件リセット」で全銘柄を表示してください。
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleReset}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                条件をリセット
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-[540px] overflow-auto rounded-xl border border-slate-800">
            <table className="w-full min-w-[1320px] border-collapse text-right text-xs tabular-nums">
              <thead className="sticky top-0 z-20 bg-slate-950 text-[11px] font-semibold text-slate-300 shadow-sm">
                <tr className="border-b border-slate-800">
                  <th className="sticky left-0 z-30 bg-slate-950 px-3 py-3 text-left whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('code')}
                      className="inline-flex items-center gap-1 hover:text-sky-300"
                    >
                      銘柄
                      <SortIcon columnKey="code" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="ml-2 text-[10px] font-normal text-slate-400 hover:text-sky-300"
                    >
                      名順
                      <SortIcon columnKey="name" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('latestDate')}
                      className="inline-flex items-center gap-1 hover:text-sky-300"
                    >
                      最新日
                      <SortIcon columnKey="latestDate" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('close')}
                      className="inline-flex items-center gap-1 hover:text-sky-300"
                    >
                      終値
                      <SortIcon columnKey="close" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap text-purple-300">
                    <button
                      type="button"
                      onClick={() => handleSort('ratio')}
                      className="inline-flex items-center gap-1 hover:text-purple-200"
                    >
                      信用倍率
                      <SortIcon columnKey="ratio" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('ratioDiff5d')}
                      className="inline-flex items-center gap-1 hover:text-sky-300"
                    >
                      5日倍率差
                      <SortIcon columnKey="ratioDiff5d" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap text-rose-300">
                    <button
                      type="button"
                      onClick={() => handleSort('buyPnL')}
                      className="inline-flex items-center gap-1 hover:text-rose-200"
                    >
                      買方損益%
                      <SortIcon columnKey="buyPnL" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap text-sky-300">
                    <button
                      type="button"
                      onClick={() => handleSort('sellPnL')}
                      className="inline-flex items-center gap-1 hover:text-sky-200"
                    >
                      売方損益%
                      <SortIcon columnKey="sellPnL" activeKey={sortKey} sortDir={sortDir} />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap" title="+は終値が買残平均建値より上">
                    終値vs買建値
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap" title="+は終値が売残平均建値より上">
                    終値vs売建値
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('buySharesChangePct5d')}
                      className="inline-flex items-center gap-1 hover:text-sky-300"
                    >
                      5日買残%
                      <SortIcon
                        columnKey="buySharesChangePct5d"
                        activeKey={sortKey}
                        sortDir={sortDir}
                      />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('sellSharesChangePct5d')}
                      className="inline-flex items-center gap-1 hover:text-sky-300"
                    >
                      5日売残%
                      <SortIcon
                        columnKey="sellSharesChangePct5d"
                        activeKey={sortKey}
                        sortDir={sortDir}
                      />
                    </button>
                  </th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">建玉変動（買/売）</th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">点灯シグナル</th>
                  <th className="px-2.5 py-3 text-left whitespace-nowrap">診断</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {sortedRows.map((row) => {
                  const activeSignals = getActiveSignalLabels(row.signals);
                  return (
                    <tr
                      key={row.code}
                      onClick={() => handleRowOrMapSelect(row.code)}
                      className="group cursor-pointer bg-slate-900 transition hover:bg-slate-800/70"
                    >
                      <td className="sticky left-0 z-10 max-w-[180px] bg-slate-900 px-3 py-2.5 text-left transition group-hover:bg-slate-800/90">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-sky-400">
                            {row.code}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            ({row.recordCount}日)
                          </span>
                        </div>
                        <div className="truncate text-xs font-semibold text-slate-100">
                          {row.name}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-slate-400">
                        {row.latestDate.slice(5).replace('-', '/')}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap font-semibold text-slate-100">
                        {formatYen(row.close, 1)}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap font-bold text-purple-300">
                        {formatRatio(row.ratio)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 whitespace-nowrap font-semibold ${
                          row.ratioDiff5d === null
                            ? 'text-slate-500'
                            : row.ratioDiff5d < 0
                            ? 'text-emerald-400'
                            : row.ratioDiff5d > 0
                            ? 'text-rose-400'
                            : 'text-slate-300'
                        }`}
                      >
                        {formatRatio(row.ratioDiff5d, true)}
                      </td>
                      <td className={`px-2.5 py-2.5 whitespace-nowrap font-semibold ${pnlColorClass(row.buyPnL)}`}>
                        {formatPercent(row.buyPnL)}
                      </td>
                      <td className={`px-2.5 py-2.5 whitespace-nowrap font-semibold ${pnlColorClass(row.sellPnL)}`}>
                        {formatPercent(row.sellPnL)}
                      </td>
                      <td className={`px-2.5 py-2.5 whitespace-nowrap ${pnlColorClass(row.closeVsBuyAvgPct)}`}>
                        {formatPercent(row.closeVsBuyAvgPct)}
                      </td>
                      <td className={`px-2.5 py-2.5 whitespace-nowrap ${pnlColorClass(row.closeVsSellAvgPct)}`}>
                        {formatPercent(row.closeVsSellAvgPct)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 whitespace-nowrap ${
                          row.buySharesChangePct5d === null
                            ? 'text-slate-500'
                            : row.buySharesChangePct5d < 0
                            ? 'text-emerald-400'
                            : row.buySharesChangePct5d > 0
                            ? 'text-amber-300'
                            : 'text-slate-300'
                        }`}
                      >
                        {formatPercent(row.buySharesChangePct5d, 1)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 whitespace-nowrap ${
                          row.sellSharesChangePct5d === null
                            ? 'text-slate-500'
                            : row.sellSharesChangePct5d > 0
                            ? 'text-sky-300'
                            : row.sellSharesChangePct5d < 0
                            ? 'text-slate-300'
                            : 'text-slate-300'
                        }`}
                      >
                        {formatPercent(row.sellSharesChangePct5d, 1)}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <FlowMiniCell buyFlow={row.buyFlow} sellFlow={row.sellFlow} />
                      </td>
                      <td className="px-2.5 py-2.5 text-left">
                        {activeSignals.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {activeSignals.map((sig) => (
                              <span
                                key={sig}
                                className="whitespace-nowrap rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300"
                              >
                                {sig}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-left">
                        <span
                          title={row.diagnosis.supplyBalance.label}
                          className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold ${DIAGNOSIS_BADGE_CLASS[row.diagnosis.supplyBalance.tone]}`}
                        >
                          {shortDiagnosisLabel(row.diagnosis.supplyBalance.label)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
