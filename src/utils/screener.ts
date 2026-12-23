import type {
  AppStorage,
  PriceVsAvgCondition,
  SavedScreenerPreset,
  ScreenerFilter,
  ScreenerRow,
  ScreenerSignals,
  ScreenerSortKey,
  SignalCondition,
  TrendCondition,
} from '../types/margin';
import { calculateMarginRecords } from './calculator';
import { generateDiagnosis } from './diagnosis';
import { normalizeSearchText } from './stockList';

export const SCREENER_PRESETS_STORAGE_KEY = 'margin_lens_screener_presets_v1';

/**
 * 建玉変動タイプ（買）の選択肢（calculator.ts の classifyPositionFlow と完全一致）
 */
export const BUY_FLOW_OPTIONS: readonly string[] = [
  '安玉決済・高値増',
  '高玉整理・安値増',
  '終値付近で新規増',
  '高値玉の整理',
  '安値玉の利確',
  '終値付近の決済減',
];

/**
 * 建玉変動タイプ（売）の選択肢（calculator.ts の classifyPositionFlow と完全一致）
 */
export const SELL_FLOW_OPTIONS: readonly string[] = [
  '安玉踏上・高値売増',
  '高玉利確・安値売増',
  '終値付近で新規売増',
  '高値売玉の利確',
  '安値売玉の踏上',
  '終値付近の買戻減',
];

/**
 * 反転・節目シグナルの表示ラベル
 */
export const SIGNAL_LABELS: Record<Exclude<SignalCondition, 'any'>, string> = {
  crossedAboveBuyAvg: '買建値突破',
  crossedAboveSellAvg: '売建値突破',
  ratioDroppedBelow1: '倍率1倍割れ',
  sellTurnedLoss: '売方含み損転落',
};

/**
 * 初期（全件表示）フィルター条件を生成する
 */
export function createDefaultScreenerFilter(): ScreenerFilter {
  return {
    query: '',
    ratioMin: '',
    ratioMax: '',
    closeVsBuyAvg: 'any',
    closeVsSellAvg: 'any',
    buyPnlSign: 'any',
    buyPnlMin: '',
    buyPnlMax: '',
    sellPnlSign: 'any',
    sellPnlMin: '',
    sellPnlMax: '',
    trendPeriod: '5d',
    buySharesTrend: 'any',
    sellSharesTrend: 'any',
    ratioTrend: 'any',
    buyFlowLabel: '',
    sellFlowLabel: '',
    signal: 'any',
  };
}

export interface BuiltInScreenerPreset {
  id: string;
  name: string;
  description: string;
  tone: 'positive' | 'warning' | 'danger' | 'neutral';
  filter: Partial<ScreenerFilter>;
}

/**
 * ワンタップで適用できる組み込み戦略プリセット（6種）
 */
export const BUILT_IN_SCREENER_PRESETS: readonly BuiltInScreenerPreset[] = [
  {
    id: 'squeeze',
    name: '踏み上げ予備軍',
    description: '信用倍率1.0倍以下かつ売方が含み損',
    tone: 'positive',
    filter: {
      ratioMax: '1.0',
      sellPnlSign: 'negative',
    },
  },
  {
    id: 'short_pinch',
    name: '売方ピンチ',
    description: '売方含み損益率が -5% 以下（買戻し圧力強）',
    tone: 'positive',
    filter: {
      sellPnlMax: '-5',
    },
  },
  {
    id: 'breakout',
    name: '戻り売り突破',
    description: '直近営業日で終値が買残平均建値を上抜け',
    tone: 'warning',
    filter: {
      signal: 'crossedAboveBuyAvg',
    },
  },
  {
    id: 'heavy_overhead',
    name: 'しこり警戒',
    description: '信用倍率5.0倍以上かつ買方含み損益率が -5% 以下',
    tone: 'danger',
    filter: {
      ratioMin: '5.0',
      buyPnlMax: '-5',
    },
  },
  {
    id: 'improving_supply',
    name: '需給良化トレンド',
    description: '直近5営業日で買残減かつ信用倍率低下',
    tone: 'neutral',
    filter: {
      trendPeriod: '5d',
      buySharesTrend: 'down',
      ratioTrend: 'down',
    },
  },
  {
    id: 'buy_avg_battle',
    name: '買残建値攻防中',
    description: '終値が買残平均建値の ±3% 以内',
    tone: 'warning',
    filter: {
      closeVsBuyAvg: 'near_3pct',
    },
  },
];

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const normalized = trimmed.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
  ).replace(/－/g, '-').replace(/．/g, '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function calcChangePct(current: number, base: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(base) || base <= 0) {
    return null;
  }
  return ((current - base) / base) * 100;
}

function matchPriceVsAvg(
  diffPct: number | null,
  condition: PriceVsAvgCondition
): boolean {
  if (condition === 'any') return true;
  if (diffPct === null || !Number.isFinite(diffPct)) return false;
  switch (condition) {
    case 'close_above':
      return diffPct > 0;
    case 'close_below':
      return diffPct < 0;
    case 'near_3pct':
      return Math.abs(diffPct) <= 3;
    case 'near_5pct':
      return Math.abs(diffPct) <= 5;
    default:
      return true;
  }
}

function matchTrend(value: number | null, condition: TrendCondition): boolean {
  if (condition === 'any') return true;
  if (value === null || !Number.isFinite(value)) return false;
  return condition === 'up' ? value > 0 : value < 0;
}

/**
 * 現在のフィルターが初期状態から変更されているか判定する
 */
export function isFilterActive(filter: ScreenerFilter): boolean {
  const def = createDefaultScreenerFilter();
  return (
    filter.query.trim() !== def.query ||
    filter.ratioMin.trim() !== def.ratioMin ||
    filter.ratioMax.trim() !== def.ratioMax ||
    filter.closeVsBuyAvg !== def.closeVsBuyAvg ||
    filter.closeVsSellAvg !== def.closeVsSellAvg ||
    filter.buyPnlSign !== def.buyPnlSign ||
    filter.buyPnlMin.trim() !== def.buyPnlMin ||
    filter.buyPnlMax.trim() !== def.buyPnlMax ||
    filter.sellPnlSign !== def.sellPnlSign ||
    filter.sellPnlMin.trim() !== def.sellPnlMin ||
    filter.sellPnlMax.trim() !== def.sellPnlMax ||
    filter.buySharesTrend !== def.buySharesTrend ||
    filter.sellSharesTrend !== def.sellSharesTrend ||
    filter.ratioTrend !== def.ratioTrend ||
    filter.buyFlowLabel !== def.buyFlowLabel ||
    filter.sellFlowLabel !== def.sellFlowLabel ||
    filter.signal !== def.signal
  );
}

/**
 * AppStorage 内の全銘柄（0件銘柄を除く）からスクリーナー用サマリー行を構築する
 */
export function buildScreenerRows(storage: AppStorage): ScreenerRow[] {
  const rows: ScreenerRow[] = [];

  for (const stock of Object.values(storage)) {
    const rawRecords = Object.values(stock.records);
    if (rawRecords.length === 0) {
      continue;
    }

    const records = calculateMarginRecords(rawRecords);
    const len = records.length;
    const latest = records[len - 1];
    const prev = len >= 2 ? records[len - 2] : null;
    // 5営業日前の基準（6件以上なければ先頭レコードを比較基準にする）
    const base5d = len >= 2 ? records[Math.max(0, len - 6)] : null;

    const closeVsBuyAvgPct =
      latest.buyAvg !== null && latest.buyAvg > 0
        ? ((latest.close - latest.buyAvg) / latest.buyAvg) * 100
        : null;
    const closeVsSellAvgPct =
      latest.sellAvg !== null && latest.sellAvg > 0
        ? ((latest.close - latest.sellAvg) / latest.sellAvg) * 100
        : null;

    const signals: ScreenerSignals = {
      crossedAboveBuyAvg:
        prev !== null &&
        prev.buyAvg !== null &&
        latest.buyAvg !== null &&
        prev.close <= prev.buyAvg &&
        latest.close > latest.buyAvg,
      crossedAboveSellAvg:
        prev !== null &&
        prev.sellAvg !== null &&
        latest.sellAvg !== null &&
        prev.close <= prev.sellAvg &&
        latest.close > latest.sellAvg,
      ratioDroppedBelow1:
        prev !== null && prev.ratio >= 1.0 && latest.ratio < 1.0,
      sellTurnedLoss:
        prev !== null &&
        prev.sellPnL !== null &&
        latest.sellPnL !== null &&
        prev.sellPnL >= 0 &&
        latest.sellPnL < 0,
    };

    const diagnosis = generateDiagnosis(latest);

    rows.push({
      code: stock.code,
      name: stock.name,
      recordCount: len,
      latestDate: latest.date,
      close: latest.close,
      ratio: latest.ratio,
      buyShares: latest.buyShares,
      sellShares: latest.sellShares,
      buyAvg: latest.buyAvg,
      sellAvg: latest.sellAvg,
      buyPnL: latest.buyPnL,
      sellPnL: latest.sellPnL,
      closeVsBuyAvgPct,
      closeVsSellAvgPct,
      deltaBuyShares1d: latest.deltaBuyShares,
      deltaSellShares1d: latest.deltaSellShares,
      ratioDiff1d: prev !== null ? latest.ratio - prev.ratio : null,
      buySharesChangePct1d:
        prev !== null ? calcChangePct(latest.buyShares, prev.buyShares) : null,
      sellSharesChangePct1d:
        prev !== null ? calcChangePct(latest.sellShares, prev.sellShares) : null,
      closeChangePct1d:
        prev !== null ? calcChangePct(latest.close, prev.close) : null,
      ratioDiff5d: base5d !== null ? latest.ratio - base5d.ratio : null,
      buySharesChangePct5d:
        base5d !== null ? calcChangePct(latest.buyShares, base5d.buyShares) : null,
      sellSharesChangePct5d:
        base5d !== null ? calcChangePct(latest.sellShares, base5d.sellShares) : null,
      closeChangePct5d:
        base5d !== null ? calcChangePct(latest.close, base5d.close) : null,
      buyFlow: latest.buyFlow,
      sellFlow: latest.sellFlow,
      signals,
      diagnosis,
    });
  }

  return rows;
}

/**
 * スクリーナー行に対して AND 条件で絞り込みを適用する
 */
export function applyScreenerFilter(
  rows: ScreenerRow[],
  filter: ScreenerFilter
): ScreenerRow[] {
  const normQuery = normalizeSearchText(filter.query);
  const ratioMin = parseOptionalNumber(filter.ratioMin);
  const ratioMax = parseOptionalNumber(filter.ratioMax);
  const buyPnlMin = parseOptionalNumber(filter.buyPnlMin);
  const buyPnlMax = parseOptionalNumber(filter.buyPnlMax);
  const sellPnlMin = parseOptionalNumber(filter.sellPnlMin);
  const sellPnlMax = parseOptionalNumber(filter.sellPnlMax);

  return rows.filter((row) => {
    if (normQuery) {
      const codeMatch = normalizeSearchText(row.code).includes(normQuery);
      const nameMatch = normalizeSearchText(row.name).includes(normQuery);
      if (!codeMatch && !nameMatch) return false;
    }

    if (ratioMin !== null && row.ratio < ratioMin) return false;
    if (ratioMax !== null && row.ratio > ratioMax) return false;

    if (!matchPriceVsAvg(row.closeVsBuyAvgPct, filter.closeVsBuyAvg)) return false;
    if (!matchPriceVsAvg(row.closeVsSellAvgPct, filter.closeVsSellAvg)) return false;

    // 買方含み損益率
    if (filter.buyPnlSign !== 'any') {
      if (row.buyPnL === null) return false;
      if (filter.buyPnlSign === 'positive' && row.buyPnL <= 0) return false;
      if (filter.buyPnlSign === 'negative' && row.buyPnL >= 0) return false;
    }
    if (buyPnlMin !== null && (row.buyPnL === null || row.buyPnL < buyPnlMin)) {
      return false;
    }
    if (buyPnlMax !== null && (row.buyPnL === null || row.buyPnL > buyPnlMax)) {
      return false;
    }

    // 売方含み損益率
    if (filter.sellPnlSign !== 'any') {
      if (row.sellPnL === null) return false;
      if (filter.sellPnlSign === 'positive' && row.sellPnL <= 0) return false;
      if (filter.sellPnlSign === 'negative' && row.sellPnL >= 0) return false;
    }
    if (sellPnlMin !== null && (row.sellPnL === null || row.sellPnL < sellPnlMin)) {
      return false;
    }
    if (sellPnlMax !== null && (row.sellPnL === null || row.sellPnL > sellPnlMax)) {
      return false;
    }

    // トレンド（1日 / 5日）
    const buyTrendVal =
      filter.trendPeriod === '1d' ? row.buySharesChangePct1d : row.buySharesChangePct5d;
    const sellTrendVal =
      filter.trendPeriod === '1d' ? row.sellSharesChangePct1d : row.sellSharesChangePct5d;
    const ratioTrendVal =
      filter.trendPeriod === '1d' ? row.ratioDiff1d : row.ratioDiff5d;

    if (!matchTrend(buyTrendVal, filter.buySharesTrend)) return false;
    if (!matchTrend(sellTrendVal, filter.sellSharesTrend)) return false;
    if (!matchTrend(ratioTrendVal, filter.ratioTrend)) return false;

    // 建玉変動タイプ
    if (filter.buyFlowLabel && row.buyFlow?.label !== filter.buyFlowLabel) {
      return false;
    }
    if (filter.sellFlowLabel && row.sellFlow?.label !== filter.sellFlowLabel) {
      return false;
    }

    // シグナル
    if (filter.signal !== 'any' && !row.signals[filter.signal]) {
      return false;
    }

    return true;
  });
}

/**
 * スクリーナー行を指定キー・方向でソートする（null 値は常に末尾へ配置）
 */
export function sortScreenerRows(
  rows: ScreenerRow[],
  sortKey: ScreenerSortKey,
  sortDir: 'asc' | 'desc'
): ScreenerRow[] {
  const dir = sortDir === 'asc' ? 1 : -1;
  const copy = [...rows];

  copy.sort((a, b) => {
    if (sortKey === 'code') {
      return a.code.localeCompare(b.code, 'ja') * dir;
    }
    if (sortKey === 'name') {
      const cmp = a.name.localeCompare(b.name, 'ja') * dir;
      return cmp !== 0 ? cmp : a.code.localeCompare(b.code, 'ja');
    }
    if (sortKey === 'latestDate') {
      const cmp = a.latestDate.localeCompare(b.latestDate) * dir;
      return cmp !== 0 ? cmp : a.code.localeCompare(b.code, 'ja');
    }

    const va = a[sortKey];
    const vb = b[sortKey];
    const aNull = va === null || !Number.isFinite(va);
    const bNull = vb === null || !Number.isFinite(vb);
    if (aNull && bNull) {
      return a.code.localeCompare(b.code, 'ja');
    }
    if (aNull) return 1;
    if (bNull) return -1;
    if (va !== vb) {
      return (va - vb) * dir;
    }
    return a.code.localeCompare(b.code, 'ja');
  });

  return copy;
}

/**
 * 点灯しているシグナルの日本語ラベル配列を返す
 */
export function getActiveSignalLabels(signals: ScreenerSignals): string[] {
  const labels: string[] = [];
  if (signals.crossedAboveBuyAvg) labels.push(SIGNAL_LABELS.crossedAboveBuyAvg);
  if (signals.crossedAboveSellAvg) labels.push(SIGNAL_LABELS.crossedAboveSellAvg);
  if (signals.ratioDroppedBelow1) labels.push(SIGNAL_LABELS.ratioDroppedBelow1);
  if (signals.sellTurnedLoss) labels.push(SIGNAL_LABELS.sellTurnedLoss);
  return labels;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCsvNum(value: number | null, decimals?: number): string {
  if (value === null || !Number.isFinite(value)) return '';
  return decimals !== undefined ? value.toFixed(decimals) : String(value);
}

/**
 * スクリーナー抽出結果の UTF-8 BOM 付き CSV 文字列を生成する
 */
export function buildScreenerCsvContent(rows: ScreenerRow[]): string {
  const headers = [
    '銘柄コード',
    '銘柄名',
    '最新日付',
    '収録日数',
    '終値(円)',
    '信用倍率(倍)',
    '5日倍率変化',
    '買方含み損益率(%)',
    '売方含み損益率(%)',
    '買残平均建値(円)',
    '終値vs買建値(%)',
    '売残平均建値(円)',
    '終値vs売建値(%)',
    '買い残(株)',
    '5日買残増減(%)',
    '売り残(株)',
    '5日売残増減(%)',
    '5日終値変化(%)',
    '建玉変動タイプ_買',
    '建玉変動タイプ_売',
    '点灯シグナル',
    '自動診断ラベル',
  ];

  const lines = [headers.join(',')];

  for (const r of rows) {
    const row = [
      escapeCsvCell(r.code),
      escapeCsvCell(r.name),
      r.latestDate,
      String(r.recordCount),
      formatCsvNum(r.close),
      formatCsvNum(r.ratio, 2),
      formatCsvNum(r.ratioDiff5d, 2),
      formatCsvNum(r.buyPnL, 2),
      formatCsvNum(r.sellPnL, 2),
      formatCsvNum(r.buyAvg, 1),
      formatCsvNum(r.closeVsBuyAvgPct, 2),
      formatCsvNum(r.sellAvg, 1),
      formatCsvNum(r.closeVsSellAvgPct, 2),
      formatCsvNum(r.buyShares),
      formatCsvNum(r.buySharesChangePct5d, 2),
      formatCsvNum(r.sellShares),
      formatCsvNum(r.sellSharesChangePct5d, 2),
      formatCsvNum(r.closeChangePct5d, 2),
      escapeCsvCell(r.buyFlow?.label ?? ''),
      escapeCsvCell(r.sellFlow?.label ?? ''),
      escapeCsvCell(getActiveSignalLabels(r.signals).join(' / ')),
      escapeCsvCell(r.diagnosis.supplyBalance.label),
    ];
    lines.push(row.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * スクリーナー抽出結果を CSV ファイルとしてダウンロードする
 */
export function downloadScreenerCsv(rows: ScreenerRow[]): void {
  if (rows.length === 0) return;
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const filename = `margin_lens_screener_${y}-${m}-${d}.csv`;

  const csv = buildScreenerCsvContent(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * localStorage からユーザー保存のマイ条件を読み込む
 */
export function loadSavedScreenerPresets(): SavedScreenerPreset[] {
  try {
    const raw = window.localStorage.getItem(SCREENER_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedScreenerPreset =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedScreenerPreset).id === 'string' &&
          typeof (item as SavedScreenerPreset).name === 'string' &&
          Boolean((item as SavedScreenerPreset).filter) &&
          typeof (item as SavedScreenerPreset).filter === 'object'
      )
      .map((item) => ({
        ...item,
        filter: {
          ...createDefaultScreenerFilter(),
          ...item.filter,
        },
      }));
  } catch {
    return [];
  }
}

/**
 * ユーザー保存のマイ条件を localStorage へ保存する
 */
export function saveSavedScreenerPresets(presets: SavedScreenerPreset[]): void {
  try {
    window.localStorage.setItem(
      SCREENER_PRESETS_STORAGE_KEY,
      JSON.stringify(presets)
    );
  } catch {
    // localStorage 容量超過や利用不可環境では無視する
  }
}
