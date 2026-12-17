import type {
  AiAnalysisReport,
  CalculatedMarginRecord,
  CloudSyncConfig,
  DiagnosisResult,
  KpiSummary,
} from '../types/margin';
import {
  formatManShares,
  formatPercent,
  formatRatio,
  formatShares,
  formatSignedYen,
  formatYen,
} from './format';

export const AI_REPORTS_STORAGE_KEY = 'margin_lens_ai_reports_v1';

export const AI_ANALYSIS_DISCLAIMER =
  '※AIによる情報整理・シナリオ分析であり、特定の売買を推奨する投資助言ではありません。最新情報や一次ソースは必ずご自身でご確認ください。';

export interface BuildAiPromptParams {
  code: string;
  name: string;
  records: CalculatedMarginRecord[];
  kpi: KpiSummary | null;
  diagnosis: DiagnosisResult | null;
  focusNote?: string;
}

export type MarkdownBlock =
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; text: string };

/**
 * 対象銘柄の最新日次需給データと診断要約から AI 分析用プロンプトを構築する
 */
export function buildAiAnalysisPrompt({
  code,
  name,
  records,
  kpi,
  diagnosis,
  focusNote,
}: BuildAiPromptParams): string {
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const recentRows = sorted.slice(-10);

  const lines: string[] = [
    `日本株「${name}（証券コード: ${code}）」について、Web検索で最新のニュース・決算・適時開示・市場材料を収集したうえで、下記の「日次信用残データ」と掛け合わせて総合的な需給・材料分析を行ってください。`,
    '',
    '## 1. 対象銘柄・最新日の信用需給指標',
  ];

  if (latest) {
    lines.push(
      `- 基準日: ${latest.date}`,
      `- 終値: ${formatYen(latest.close, 1)}`,
      `- 買残 平均建値: ${formatYen(latest.buyAvg, 1)}（買方含み損益率: ${formatPercent(latest.buyPnL)}）`,
      `- 売残 平均建値: ${formatYen(latest.sellAvg, 1)}（売方含み損益率: ${formatPercent(latest.sellPnL)}）`,
      `- 信用倍率: ${formatRatio(latest.ratio)}（買残: ${formatManShares(latest.buyShares)} / 売残: ${formatManShares(latest.sellShares)}）`,
      `- 直近前日比増減: 買残 ${formatShares(latest.deltaBuyShares, true)} / 売残 ${formatShares(latest.deltaSellShares, true)}`,
      `- 推定増減単価（買 / 売）: ${formatYen(latest.estBuyPrice, 0)} / ${formatYen(latest.estSellPrice, 0)}`
    );
  }

  if (kpi) {
    lines.push(
      '',
      `## 2. 選択期間の推移サマリー（${kpi.startDate} 〜 ${kpi.latestDate} / ${kpi.recordCount}営業日）`,
      `- 終値変化: ${formatSignedYen(kpi.closeDiff, 1)}（${formatPercent(kpi.closeDiffPct)}）、期間レンジ: ${formatYen(kpi.minClose, 0)} 〜 ${formatYen(kpi.maxClose, 0)}`,
      `- 買残平均建値変化: ${formatSignedYen(kpi.buyAvgDiff, 1)}（${formatPercent(kpi.buyAvgDiffPct)}）`,
      `- 売残平均建値変化: ${formatSignedYen(kpi.sellAvgDiff, 1)}（${formatPercent(kpi.sellAvgDiffPct)}）`,
      `- 信用倍率変化: ${kpi.ratioDiff >= 0 ? '+' : ''}${kpi.ratioDiff.toFixed(2)}倍`
    );
  }

  if (diagnosis) {
    const buyLine = diagnosis.focusLines.buyAvgLine;
    const sellLine = diagnosis.focusLines.sellAvgLine;
    lines.push(
      '',
      '## 3. 機械的ルール判定・焦点ライン',
      `- 需給バランス: ${diagnosis.supplyBalance.label}`,
      `- 買方状況: ${diagnosis.buyStatus.label}`,
      `- 売方状況: ${diagnosis.sellStatus.label}`,
      `- 上値抵抗・戻り売り目安（買残平均建値）: ${formatYen(buyLine.price, 1)}（終値比 ${formatSignedYen(buyLine.diffFromClose, 1)} / ${formatPercent(buyLine.diffPctFromClose)}）`,
      `- 踏み上げ分岐点目安（売残平均建値）: ${formatYen(sellLine.price, 1)}（終値比 ${formatSignedYen(sellLine.diffFromClose, 1)} / ${formatPercent(sellLine.diffPctFromClose)}）`
    );
  }

  if (recentRows.length > 0) {
    lines.push('', `## 4. 直近${recentRows.length}営業日の日次推移`);
    lines.push('日付 | 終値 | 買残平均建値(乖離) | 売残平均建値(乖離) | 信用倍率 | 買残前日比 | 売残前日比 | 推定単価(買/売)');
    for (const r of recentRows) {
      lines.push(
        `${r.date} | ${formatYen(r.close, 1)} | ${formatYen(r.buyAvg, 1)}(${formatPercent(r.buyPnL)}) | ${formatYen(r.sellAvg, 1)}(${formatPercent(r.sellPnL)}) | ${formatRatio(r.ratio)} | ${formatShares(r.deltaBuyShares, true)} | ${formatShares(r.deltaSellShares, true)} | ${formatYen(r.estBuyPrice, 0)}/${formatYen(r.estSellPrice, 0)}`
      );
    }
  }

  if (focusNote && focusNote.trim()) {
    lines.push('', '## 5. ユーザーからの追加観点・確認したいテーマ', focusNote.trim());
  }

  lines.push(
    '',
    '## 出力構成の指定（日本語・Markdown形式）',
    '以下の4つの見出し構成で、具体的な数値や日付を引用しながら簡潔かつ実践的にまとめてください。',
    '## 1. 最新ニュース・決算・材料（Web検索）',
    '## 2. 信用需給 × 材料の掛け合わせ分析',
    '## 3. 注目価格帯と今後のシナリオ',
    '## 4. リスク・注意点'
  );

  return lines.join('\n');
}

interface GasAiAnalyzeResponse {
  ok: boolean;
  error?: string;
  report?: AiAnalysisReport;
}

/**
 * GAS 経由で Gemini API（Google 検索グラウンディング付き）を呼び出して分析レポートを取得する
 */
export async function requestAiAnalysisViaGas(
  config: CloudSyncConfig,
  params: {
    code: string;
    name: string;
    prompt: string;
    useWebSearch: boolean;
  }
): Promise<AiAnalysisReport> {
  const baseUrl = config.gasUrl.trim();
  if (!/^https:\/\/script\.google\.com\//i.test(baseUrl)) {
    throw new Error('GAS ウェブアプリURLが不正です。ドライブ同期設定を確認してください。');
  }

  const res = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      token: config.token.trim(),
      action: 'ai_analyze',
      code: params.code,
      name: params.name,
      prompt: params.prompt,
      useWebSearch: params.useWebSearch,
    }),
  });

  if (!res.ok) {
    throw new Error(`通信エラー（HTTP ${res.status}）が発生しました。`);
  }

  let data: GasAiAnalyzeResponse;
  try {
    data = (await res.json()) as GasAiAnalyzeResponse;
  } catch {
    throw new Error(
      'GAS から有効な JSON が返りませんでした。最新の Code.gs で「新バージョン」をデプロイ済みか確認してください。'
    );
  }

  if (!data.ok || !data.report) {
    throw new Error(data.error || 'AI 分析結果を取得できませんでした。');
  }

  return data.report;
}

/**
 * キャッシュ済み AI レポートを読み込む（銘柄単位）
 */
export function loadCachedAiReport(code: string): AiAnalysisReport | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(AI_REPORTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, AiAnalysisReport>;
    return parsed?.[code] ?? null;
  } catch {
    return null;
  }
}

/**
 * AI レポートを銘柄単位で localStorage にキャッシュ保存する
 */
export function saveCachedAiReport(report: AiAnalysisReport): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const raw = window.localStorage.getItem(AI_REPORTS_STORAGE_KEY);
    const current = raw ? (JSON.parse(raw) as Record<string, AiAnalysisReport>) : {};
    current[report.code] = report;
    window.localStorage.setItem(AI_REPORTS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ストレージ保存失敗時は無視する
  }
}

/**
 * Markdown 文字列を安全なブロック配列へ構造化する（HTML文字列化を行わず XSS を防ぐ）
 */
export function parseMarkdownToBlocks(markdown: string): MarkdownBlock[] {
  const lines = (markdown || '').split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let paragraphLines: string[] = [];
  let ulItems: string[] = [];
  let olItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'p', text: paragraphLines.join('\n') });
      paragraphLines = [];
    }
  };

  const flushUl = () => {
    if (ulItems.length > 0) {
      blocks.push({ type: 'ul', items: ulItems });
      ulItems = [];
    }
  };

  const flushOl = () => {
    if (olItems.length > 0) {
      blocks.push({ type: 'ol', items: olItems });
      olItems = [];
    }
  };

  const flushAll = () => {
    flushParagraph();
    flushUl();
    flushOl();
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushAll();
      continue;
    }

    if (/^#{1,2}\s+/.test(trimmed)) {
      flushAll();
      blocks.push({ type: 'h2', text: trimmed.replace(/^#{1,2}\s+/, '') });
      continue;
    }

    if (/^#{3,6}\s+/.test(trimmed)) {
      flushAll();
      blocks.push({ type: 'h3', text: trimmed.replace(/^#{3,6}\s+/, '') });
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      flushParagraph();
      flushOl();
      ulItems.push(trimmed.replace(/^[-*+]\s+/, ''));
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      flushParagraph();
      flushUl();
      olItems.push(trimmed.replace(/^\d+[.)]\s+/, ''));
      continue;
    }

    flushUl();
    flushOl();
    paragraphLines.push(trimmed);
  }

  flushAll();
  return blocks;
}
