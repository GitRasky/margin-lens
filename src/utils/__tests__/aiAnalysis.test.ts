import { describe, expect, it } from 'vitest';
import type { CalculatedMarginRecord } from '../../types/margin';
import { buildAiAnalysisPrompt, parseMarkdownToBlocks } from '../aiAnalysis';
import { generateDiagnosis } from '../diagnosis';
import { calculateKpiSummary } from '../calculator';

function makeCalc(date: string, close: number, ratio: number): CalculatedMarginRecord {
  return {
    date,
    displayDate: date.slice(5).replace('-', '/'),
    close,
    ratio,
    sellShares: 1_000_000,
    sellAmt: 3_000_000_000,
    buyShares: 5_000_000,
    buyAmt: 16_500_000_000,
    buyAvg: 3300,
    sellAvg: 3000,
    buyPnL: ((close - 3300) / 3300) * 100,
    sellPnL: ((3000 - close) / 3000) * 100,
    deltaBuyShares: 100_000,
    deltaBuyAmt: 320_000_000,
    deltaSellShares: -50_000,
    deltaSellAmt: -150_000_000,
    estBuyPrice: 3200,
    estSellPrice: 3000,
    buyFlow: null,
    sellFlow: null,
  };
}

describe('buildAiAnalysisPrompt', () => {
  it('銘柄情報・需給指標・直近推移・焦点ライン・追加観点・4セクション指示をすべて含む', () => {
    const records = [
      makeCalc('2026-12-01', 3100, 4.8),
      makeCalc('2026-12-02', 3135, 5.0),
    ];
    const kpi = calculateKpiSummary(records);
    const diagnosis = generateDiagnosis(records[1]);

    const prompt = buildAiAnalysisPrompt({
      code: '9984',
      name: 'ソフトバンクグループ',
      records,
      kpi,
      diagnosis,
      focusNote: '次回決算と自社株買いの進捗を確認したい',
    });

    expect(prompt).toContain('ソフトバンクグループ（証券コード: 9984）');
    expect(prompt).toContain('2026-12-02');
    expect(prompt).toContain('3,300.0円');
    expect(prompt).toContain('5.00倍');
    expect(prompt).toContain('大幅な買い長');
    expect(prompt).toContain('次回決算と自社株買いの進捗を確認したい');
    expect(prompt).toContain('## 1. 最新ニュース・決算・材料（Web検索）');
    expect(prompt).toContain('## 2. 信用需給 × 材料の掛け合わせ分析');
    expect(prompt).toContain('## 3. 注目価格帯と今後のシナリオ');
    expect(prompt).toContain('## 4. リスク・注意点');
  });
});

describe('parseMarkdownToBlocks', () => {
  it('見出し・箇条書き・番号付きリスト・段落を構造化する', () => {
    const md = [
      '## 1. 最新ニュース',
      '決算は増収増益でした。',
      '',
      '### ポイント',
      '- 売上高が過去最高',
      '* 信用倍率は低下傾向',
      '',
      '1. 上値抵抗は3,300円',
      '2. 下値支持は3,000円',
    ].join('\n');

    expect(parseMarkdownToBlocks(md)).toEqual([
      { type: 'h2', text: '1. 最新ニュース' },
      { type: 'p', text: '決算は増収増益でした。' },
      { type: 'h3', text: 'ポイント' },
      { type: 'ul', items: ['売上高が過去最高', '信用倍率は低下傾向'] },
      { type: 'ol', items: ['上値抵抗は3,300円', '下値支持は3,000円'] },
    ]);
  });
});
