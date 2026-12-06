import { describe, expect, it } from 'vitest';
import type { DailyMarginRecord } from '../../types/margin';
import {
  calculateEstimatedPrice,
  calculateKpiSummary,
  calculateMarginRecords,
  classifyPositionFlow,
  filterByPeriod,
} from '../calculator';

describe('calculateEstimatedPrice（異常値ガード）', () => {
  it('正常範囲内の増減では推定単価を返す', () => {
    // 終値 1000円、総株数 1,000,000株、増減株数 10,000株 (1%)、増減金額 10,500,000円 → 1,050円
    expect(calculateEstimatedPrice(10_500_000, 10_000, 1_000_000, 1000)).toBe(1050);
  });

  it('分母が0の場合は null を返す', () => {
    expect(calculateEstimatedPrice(1_000_000, 0, 1_000_000, 1000)).toBeNull();
  });

  it('増減株数が総株数の 0.1% 未満の場合は null を返す（ちょうど0.1%は許可）', () => {
    // 総株数 1,000,000 の 0.1% は 1,000株
    expect(calculateEstimatedPrice(999_000, 999, 1_000_000, 1000)).toBeNull();
    expect(calculateEstimatedPrice(1_000_000, 1000, 1_000_000, 1000)).toBe(1000);
  });

  it('算出単価が 0 以下の場合は null を返す', () => {
    expect(calculateEstimatedPrice(-10_000_000, 10_000, 1_000_000, 1000)).toBeNull();
    expect(calculateEstimatedPrice(0, 10_000, 1_000_000, 1000)).toBeNull();
  });

  it('当日終値の ±50% 範囲外の場合は null を返す（境界値 ±50% は許可）', () => {
    // 終値 1000円 → 500円〜1500円が有効範囲
    expect(calculateEstimatedPrice(4_990_000, 10_000, 1_000_000, 1000)).toBeNull(); // 499円
    expect(calculateEstimatedPrice(5_000_000, 10_000, 1_000_000, 1000)).toBe(500); // 500円
    expect(calculateEstimatedPrice(15_000_000, 10_000, 1_000_000, 1000)).toBe(1500); // 1500円
    expect(calculateEstimatedPrice(15_010_000, 10_000, 1_000_000, 1000)).toBeNull(); // 1501円
  });
});

describe('calculateMarginRecords', () => {
  it('平均建値・含み損益率・前日比・推定増減単価を昇順で正しく算出する', () => {
    // 意図的に降順で渡して自動昇順ソートも検証
    const records: DailyMarginRecord[] = [
      {
        date: '2026-12-02',
        displayDate: '12/02',
        close: 1100,
        ratio: 2.2,
        sellShares: 500_000,
        sellAmt: 500_000_000, // 売残平均建値 = 1000 → 売方含み損益率 = (1000-1100)/1000*100 = -10%
        buyShares: 1_100_000, // +100,000株 (+9.09%)
        buyAmt: 1_110_000_000, // +110,000,000円 → 買残推定増減単価 = 1100円
      },
      {
        date: '2026-12-01',
        displayDate: '12/01',
        close: 1000,
        ratio: 2.0,
        sellShares: 500_000,
        sellAmt: 500_000_000,
        buyShares: 1_000_000,
        buyAmt: 1_000_000_000, // 買残平均建値 = 1000
      },
    ];

    const calculated = calculateMarginRecords(records);
    expect(calculated).toHaveLength(2);

    // 最古日（t=0）
    expect(calculated[0].date).toBe('2026-12-01');
    expect(calculated[0].buyAvg).toBe(1000);
    expect(calculated[0].sellAvg).toBe(1000);
    expect(calculated[0].buyPnL).toBe(0);
    expect(calculated[0].sellPnL).toBe(0);
    expect(calculated[0].deltaBuyShares).toBeNull();
    expect(calculated[0].estBuyPrice).toBeNull();

    // 翌日（t=1）
    expect(calculated[1].date).toBe('2026-12-02');
    expect(calculated[1].buyAvg).toBeCloseTo(1_110_000_000 / 1_100_000, 6);
    expect(calculated[1].sellAvg).toBe(1000);
    expect(calculated[1].sellPnL).toBeCloseTo(-10, 6);
    expect(calculated[1].buyPnL).toBeCloseTo(
      ((1100 - 1_110_000_000 / 1_100_000) / (1_110_000_000 / 1_100_000)) * 100,
      6
    );
    expect(calculated[1].deltaBuyShares).toBe(100_000);
    expect(calculated[1].deltaBuyAmt).toBe(110_000_000);
    expect(calculated[1].estBuyPrice).toBe(1100);
    expect(calculated[1].deltaSellShares).toBe(0);
    expect(calculated[1].estSellPrice).toBeNull(); // 分母0ガード
  });

  it('株数が 0 の場合は平均建値と含み損益率を null にしてゼロ除算を防ぐ', () => {
    const calculated = calculateMarginRecords([
      {
        date: '2026-12-01',
        displayDate: '12/01',
        close: 1000,
        ratio: 0,
        sellShares: 0,
        sellAmt: 0,
        buyShares: 0,
        buyAmt: 0,
      },
    ]);
    expect(calculated[0].buyAvg).toBeNull();
    expect(calculated[0].sellAvg).toBeNull();
    expect(calculated[0].buyPnL).toBeNull();
    expect(calculated[0].sellPnL).toBeNull();
  });
});

describe('filterByPeriod & calculateKpiSummary', () => {
  it('期間切り出しとKPI比較値を正しく算出する', () => {
    const raw: DailyMarginRecord[] = Array.from({ length: 15 }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      const close = 1000 + i * 10;
      return {
        date: `2026-12-${day}`,
        displayDate: `12/${day}`,
        close,
        ratio: 2 + i * 0.1,
        sellShares: 100_000,
        sellAmt: 100_000 * 1050,
        buyShares: 200_000,
        buyAmt: 200_000 * 1100,
      };
    });

    const calculated = calculateMarginRecords(raw);
    const filtered10 = filterByPeriod(calculated, '10d');
    expect(filtered10).toHaveLength(10);
    expect(filtered10[0].date).toBe('2026-12-06');
    expect(filtered10[9].date).toBe('2026-12-15');

    const kpi = calculateKpiSummary(filtered10);
    expect(kpi).not.toBeNull();
    expect(kpi?.minClose).toBe(1050);
    expect(kpi?.maxClose).toBe(1140);
    expect(kpi?.closeDiff).toBe(90);
    expect(kpi?.ratioDiff).toBeCloseTo(0.9, 6);
  });
});

describe('classifyPositionFlow（建玉変動タイプ判定）', () => {
  it('買い残の6パターン（増減 × 高値/安値/終値付近）を正しく分類する', () => {
    // 終値 1000円、しきい値 ±2%（980円〜1020円が終値付近）
    expect(classifyPositionFlow('buy', 1000, 1050, 1000)?.label).toBe('安玉決済・高値増');
    expect(classifyPositionFlow('buy', 1000, 950, 1000)?.label).toBe('高玉整理・安値増');
    expect(classifyPositionFlow('buy', 1000, 1010, 1000)?.label).toBe('終値付近で新規増');

    expect(classifyPositionFlow('buy', -1000, 1050, 1000)?.label).toBe('高値玉の整理');
    expect(classifyPositionFlow('buy', -1000, 950, 1000)?.label).toBe('安値玉の利確');
    expect(classifyPositionFlow('buy', -1000, 990, 1000)?.label).toBe('終値付近の決済減');
  });

  it('売り残の6パターン（増減 × 高値/安値/終値付近）を正しく分類する', () => {
    expect(classifyPositionFlow('sell', 1000, 1050, 1000)?.label).toBe('安玉踏上・高値売増');
    expect(classifyPositionFlow('sell', 1000, 950, 1000)?.label).toBe('高玉利確・安値売増');
    expect(classifyPositionFlow('sell', 1000, 1000, 1000)?.label).toBe('終値付近で新規売増');

    expect(classifyPositionFlow('sell', -1000, 1050, 1000)?.label).toBe('高値売玉の利確');
    expect(classifyPositionFlow('sell', -1000, 950, 1000)?.label).toBe('安値売玉の踏上');
    expect(classifyPositionFlow('sell', -1000, 1015, 1000)?.label).toBe('終値付近の買戻減');
  });

  it('推定単価が null または増減株数が 0 / null の場合は null を返す', () => {
    expect(classifyPositionFlow('buy', null, 1050, 1000)).toBeNull();
    expect(classifyPositionFlow('buy', 0, 1050, 1000)).toBeNull();
    expect(classifyPositionFlow('buy', 1000, null, 1000)).toBeNull();
    expect(classifyPositionFlow('sell', -1000, 950, 0)).toBeNull();
  });
});
