import { describe, expect, it } from 'vitest';
import type { CalculatedMarginRecord } from '../../types/margin';
import { DIAGNOSIS_DISCLAIMER, generateDiagnosis } from '../diagnosis';

function makeCalculated(overrides: Partial<CalculatedMarginRecord>): CalculatedMarginRecord {
  return {
    date: '2026-12-02',
    displayDate: '12/02',
    close: 3000,
    ratio: 2.0,
    sellShares: 1_000_000,
    sellAmt: 3_000_000_000,
    buyShares: 2_000_000,
    buyAmt: 6_600_000_000,
    buyAvg: 3300,
    sellAvg: 3000,
    buyPnL: -9.09,
    sellPnL: 0,
    deltaBuyShares: 0,
    deltaBuyAmt: 0,
    deltaSellShares: 0,
    deltaSellAmt: 0,
    estBuyPrice: null,
    estSellPrice: null,
    buyFlow: null,
    sellFlow: null,
    ...overrides,
  };
}

describe('generateDiagnosis', () => {
  it('信用倍率4区分の需給バランス判定を正しく行う', () => {
    expect(generateDiagnosis(makeCalculated({ ratio: 5.0 })).supplyBalance.label).toContain(
      '大幅な買い長'
    );
    expect(generateDiagnosis(makeCalculated({ ratio: 4.99 })).supplyBalance.label).toContain(
      'やや買い長'
    );
    expect(generateDiagnosis(makeCalculated({ ratio: 1.5 })).supplyBalance.label).toContain(
      'やや買い長'
    );
    expect(generateDiagnosis(makeCalculated({ ratio: 1.49 })).supplyBalance.label).toContain(
      '拮抗'
    );
    expect(generateDiagnosis(makeCalculated({ ratio: 0.8 })).supplyBalance.label).toContain(
      '拮抗'
    );
    expect(generateDiagnosis(makeCalculated({ ratio: 0.79 })).supplyBalance.label).toContain(
      '売り長'
    );
  });

  it('買方・売方の損益ステータス判定を正しく行う', () => {
    const deepLoss = generateDiagnosis(makeCalculated({ buyPnL: -10.0, sellPnL: -5.0 }));
    expect(deepLoss.buyStatus.label).toContain('深い含み損');
    expect(deepLoss.sellStatus.label).toContain('買い戻し圧力強');

    const inProfit = generateDiagnosis(makeCalculated({ buyPnL: 2.5, sellPnL: 4.0 }));
    expect(inProfit.buyStatus.label).toContain('買方は含み益');
    expect(inProfit.sellStatus.label).toContain('売方は含み益');

    const slightLoss = generateDiagnosis(makeCalculated({ buyPnL: -3.0, sellPnL: -2.0 }));
    expect(slightLoss.buyStatus.label).toContain('小幅な含み損');
    expect(slightLoss.sellStatus.label).toContain('小幅な含み損');
  });

  it('焦点ライン（乖離額・乖離率）と免責注記を生成する', () => {
    const diag = generateDiagnosis(
      makeCalculated({
        close: 3000,
        buyAvg: 3300, // +300円 / +10%
        sellAvg: 2850, // -150円 / -5%
      })
    );
    expect(diag.focusLines.buyAvgLine.diffFromClose).toBe(300);
    expect(diag.focusLines.buyAvgLine.diffPctFromClose).toBeCloseTo(10, 6);
    expect(diag.focusLines.sellAvgLine.diffFromClose).toBe(-150);
    expect(diag.focusLines.sellAvgLine.diffPctFromClose).toBeCloseTo(-5, 6);
    expect(diag.disclaimer).toBe(DIAGNOSIS_DISCLAIMER);
    expect(diag.summaryBullets.some((b) => b.includes('3,300.0円'))).toBe(true);
    expect(diag.summaryBullets.some((b) => b.includes('2,850.0円'))).toBe(true);
  });
});
