/**
 * ブックマークレットまたはデータ取り込み時に受け取る生ペイロード
 */
export interface ImportPayload {
  /** 取得元URL（日次/週次判定および銘柄コード抽出に使用） */
  sourceUrl: string;
  /** ページタイトル（銘柄コード・銘柄名抽出に使用） */
  pageTitle: string;
  /** テーブルのヘッダー行（列位置の自動判別に使用） */
  headers: string[];
  /** テーブルのデータ行（文字列配列） */
  rows: string[][];
}

/**
 * 1営業日分の日次信用残レコード（localStorage保存単位）
 */
export interface DailyMarginRecord {
  /** "YYYY-MM-DD" 形式の日付（マージ用の一意キー） */
  date: string;
  /** "MM/DD" 形式の表示用日付 */
  displayDate: string;
  /** 終値（円） */
  close: number;
  /** 信用倍率（倍） */
  ratio: number;
  /** 売り残（株） */
  sellShares: number;
  /** 売り残（円） */
  sellAmt: number;
  /** 買い残（株） */
  buyShares: number;
  /** 買い残（円） */
  buyAmt: number;
}

/**
 * 建玉変動タイプのバッジ色トーン
 */
export type PositionFlowTone = 'positive' | 'negative' | 'warning' | 'neutral';

/**
 * 推定増減単価と前日比から判定した建玉変動タイプ
 */
export interface PositionFlowInfo {
  /** 一覧表・CSVに表示する短いラベル */
  label: string;
  /** ホバー時に表示する詳細解説 */
  description: string;
  /** バッジ配色トーン */
  tone: PositionFlowTone;
}

/**
 * 各種指標を算出した日次信用残レコード
 */
export interface CalculatedMarginRecord extends DailyMarginRecord {
  /** 買残 平均建値（円） */
  buyAvg: number | null;
  /** 売残 平均建値（円） */
  sellAvg: number | null;
  /** 買方 含み損益率（%） */
  buyPnL: number | null;
  /** 売方 含み損益率（%） */
  sellPnL: number | null;
  /** 買残 前営業日比（株） */
  deltaBuyShares: number | null;
  /** 買残 前営業日比（円） */
  deltaBuyAmt: number | null;
  /** 売残 前営業日比（株） */
  deltaSellShares: number | null;
  /** 売残 前営業日比（円） */
  deltaSellAmt: number | null;
  /** 推定増減単価・買（円） */
  estBuyPrice: number | null;
  /** 推定増減単価・売（円） */
  estSellPrice: number | null;
  /** 建玉変動タイプ・買 */
  buyFlow: PositionFlowInfo | null;
  /** 建玉変動タイプ・売 */
  sellFlow: PositionFlowInfo | null;
}

/**
 * 銘柄単位のストア構造
 */
export interface StockStore {
  /** 銘柄コード（例: "9984"） */
  code: string;
  /** 銘柄名（例: "ソフトバンクグループ"） */
  name: string;
  /** 最終更新日時（ISO 8601） */
  updatedAt: string;
  /** 取得元の株探URL（巡回リンク用） */
  sourceUrl?: string;
  /** key = date ("YYYY-MM-DD") */
  records: Record<string, DailyMarginRecord>;
}

/**
 * localStorage 全体の型（key = StockStore.code）
 */
export type AppStorage = Record<string, StockStore>;

/**
 * 期間フィルター選択肢
 */
export type PeriodOption = '10d' | '30d' | '60d' | 'all';

/**
 * パース済み取り込みデータ
 */
export interface ParsedImportResult {
  code: string;
  name: string;
  sourceUrl?: string;
  records: DailyMarginRecord[];
}

/**
 * マージ保存結果
 */
export interface MergeResult {
  store: StockStore;
  totalImported: number;
  addedCount: number;
  updatedCount: number;
}

/**
 * KPIサマリーデータ
 */
export interface KpiSummary {
  startDate: string;
  latestDate: string;
  startDisplayDate: string;
  latestDisplayDate: string;
  recordCount: number;
  buyAvg: number | null;
  buyAvgDiff: number | null;
  buyAvgDiffPct: number | null;
  buyPnL: number | null;
  sellAvg: number | null;
  sellAvgDiff: number | null;
  sellAvgDiffPct: number | null;
  sellPnL: number | null;
  close: number;
  closeDiff: number;
  closeDiffPct: number;
  minClose: number;
  maxClose: number;
  ratio: number;
  ratioDiff: number;
  buyShares: number;
  sellShares: number;
}

export type DiagnosisTone = 'danger' | 'warning' | 'neutral' | 'positive';

export interface FocusLineInfo {
  label: string;
  roleDescription: string;
  price: number | null;
  diffFromClose: number | null;
  diffPctFromClose: number | null;
}

/**
 * ルールベース自動診断結果
 */
export interface DiagnosisResult {
  supplyBalance: {
    label: string;
    tone: DiagnosisTone;
  };
  buyStatus: {
    label: string;
    tone: DiagnosisTone;
  };
  sellStatus: {
    label: string;
    tone: DiagnosisTone;
  };
  focusLines: {
    buyAvgLine: FocusLineInfo;
    sellAvgLine: FocusLineInfo;
  };
  summaryBullets: string[];
  disclaimer: string;
}

/**
 * トースト通知メッセージ
 */
export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

/**
 * Google ドライブ（GAS）同期設定
 */
export interface CloudSyncConfig {
  gasUrl: string;
  token: string;
  autoSync: boolean;
}

/**
 * 同期ステータス
 */
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

/**
 * 保存済み銘柄一覧の並び替えオプション
 */
export type StockSortOption =
  | 'code_asc'
  | 'name_asc'
  | 'updated_desc'
  | 'ratio_desc'
  | 'ratio_asc'
  | 'count_desc';

/**
 * AI 分析で参照した Web ソース情報
 */
export interface AiSourceLink {
  title: string;
  url: string;
}

/**
 * AI 銘柄分析レポート
 */
export interface AiAnalysisReport {
  code: string;
  name: string;
  analyzedAt: string;
  model: string;
  usedWebSearch: boolean;
  markdown: string;
  sources: AiSourceLink[];
  searchQueries: string[];
}

/**
 * GAS 時間主導型トリガー（定時自動更新）の最終実行サマリー
 */
export interface ScheduledUpdateSummary {
  ranAt: string;
  total: number;
  processed: number;
  successCount: number;
  errorCount: number;
  errors?: string[];
}

/**
 * 終値と平均建値の比較条件
 */
export type PriceVsAvgCondition =
  | 'any'
  | 'close_above'
  | 'close_below'
  | 'near_3pct'
  | 'near_5pct';

/**
 * 含み損益率の符号条件
 */
export type PnlSignCondition = 'any' | 'positive' | 'negative';

/**
 * 増減トレンド条件
 */
export type TrendCondition = 'any' | 'up' | 'down';

/**
 * 反転・節目シグナル条件
 */
export type SignalCondition =
  | 'any'
  | 'crossedAboveBuyAvg'
  | 'crossedAboveSellAvg'
  | 'ratioDroppedBelow1'
  | 'sellTurnedLoss';

/**
 * スクリーナー一覧テーブルのソートキー
 */
export type ScreenerSortKey =
  | 'code'
  | 'name'
  | 'close'
  | 'ratio'
  | 'buyPnL'
  | 'sellPnL'
  | 'ratioDiff5d'
  | 'buySharesChangePct5d'
  | 'sellSharesChangePct5d'
  | 'latestDate';

/**
 * 直近営業日で点灯した反転・節目シグナル
 */
export interface ScreenerSignals {
  /** 終値が買残平均建値を下から上へ突破 */
  crossedAboveBuyAvg: boolean;
  /** 終値が売残平均建値を下から上へ突破 */
  crossedAboveSellAvg: boolean;
  /** 信用倍率が1.0倍割れへ低下 */
  ratioDroppedBelow1: boolean;
  /** 売方が含み益から含み損へ転落 */
  sellTurnedLoss: boolean;
}

/**
 * 全銘柄スクリーナー用の1銘柄サマリー行
 */
export interface ScreenerRow {
  code: string;
  name: string;
  recordCount: number;
  latestDate: string;
  close: number;
  ratio: number;
  buyShares: number;
  sellShares: number;
  buyAvg: number | null;
  sellAvg: number | null;
  buyPnL: number | null;
  sellPnL: number | null;
  /** 終値が買残平均建値に対して何%上/下か（+は終値が上） */
  closeVsBuyAvgPct: number | null;
  /** 終値が売残平均建値に対して何%上/下か（+は終値が上） */
  closeVsSellAvgPct: number | null;
  deltaBuyShares1d: number | null;
  deltaSellShares1d: number | null;
  ratioDiff1d: number | null;
  buySharesChangePct1d: number | null;
  sellSharesChangePct1d: number | null;
  closeChangePct1d: number | null;
  ratioDiff5d: number | null;
  buySharesChangePct5d: number | null;
  sellSharesChangePct5d: number | null;
  closeChangePct5d: number | null;
  buyFlow: PositionFlowInfo | null;
  sellFlow: PositionFlowInfo | null;
  signals: ScreenerSignals;
  diagnosis: DiagnosisResult;
}

/**
 * スクリーナーの絞り込み条件（AND結合）
 */
export interface ScreenerFilter {
  query: string;
  ratioMin: string;
  ratioMax: string;
  closeVsBuyAvg: PriceVsAvgCondition;
  closeVsSellAvg: PriceVsAvgCondition;
  buyPnlSign: PnlSignCondition;
  buyPnlMin: string;
  buyPnlMax: string;
  sellPnlSign: PnlSignCondition;
  sellPnlMin: string;
  sellPnlMax: string;
  trendPeriod: '1d' | '5d';
  buySharesTrend: TrendCondition;
  sellSharesTrend: TrendCondition;
  ratioTrend: TrendCondition;
  buyFlowLabel: string;
  sellFlowLabel: string;
  signal: SignalCondition;
}

/**
 * ユーザーが保存したカスタムスクリーニング条件
 */
export interface SavedScreenerPreset {
  id: string;
  name: string;
  filter: ScreenerFilter;
  createdAt: string;
}
