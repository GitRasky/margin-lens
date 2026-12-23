import { describe, expect, it } from 'vitest';
import type { AppStorage, DailyMarginRecord, StockStore } from '../../types/margin';
import {
  applyScreenerFilter,
  BUILT_IN_SCREENER_PRESETS,
  buildScreenerCsvContent,
  buildScreenerRows,
  createDefaultScreenerFilter,
  sortScreenerRows,
} from '../screener';

function makeRecord(
  date: string,
  close: number,
  buyShares: number,
  buyAvg: number,
  sellShares: number,
  sellAvg: number
): DailyMarginRecord {
  const ratio = sellShares > 0 ? Number((buyShares / sellShares).toFixed(2)) : 0;
  return {
    date,
    displayDate: date.slice(5).replace('-', '/'),
    close,
    ratio,
    buyShares,
    buyAmt: buyShares * buyAvg,
    sellShares,
    sellAmt: sellShares * sellAvg,
  };
}

function makeStock(
  code: string,
  name: string,
  records: DailyMarginRecord[]
): StockStore {
  const map: Record<string, DailyMarginRecord> = {};
  for (const r of records) {
    map[r.date] = r;
  }
  return {
    code,
    name,
    updatedAt: '2026-12-20T00:00:00.000Z',
    records: map,
  };
}

function createFixtureStorage(): AppStorage {
  // 1001: 踏み上げ予備軍 & 売方ピンチ & 倍率1倍割れ & 売方含み損転落（既に買建値上）
  const s1001 = makeStock('1001', 'アルファテック', [
    makeRecord('2026-12-10', 980, 1200, 990, 1000, 1000),
    makeRecord('2026-12-11', 990, 1100, 990, 1000, 1000),
    makeRecord('2026-12-12', 995, 1050, 990, 1000, 1000),
    makeRecord('2026-12-13', 998, 1020, 990, 1000, 1000),
    makeRecord('2026-12-14', 1000, 1000, 990, 1000, 1000), // ratio=1.0, sellPnL=0, close>buyAvg
    makeRecord('2026-12-15', 1100, 900, 1000, 1000, 1000),  // ratio=0.9, sellPnL=-10%, buyPnL=+10%
  ]);

  // 2002: しこり警戒（ratio >= 5.0 かつ buyPnL <= -5%）
  const s2002 = makeStock('2002', 'ベータ重工', [
    makeRecord('2026-12-14', 1000, 6000, 1200, 1000, 1100),
    makeRecord('2026-12-15', 1080, 6000, 1200, 1000, 1100), // ratio=6.0, buyPnL=-10%, sellPnL=+1.82%
  ]);

  // 3003: 戻り売り突破（前日 close <= buyAvg → 当日 close > buyAvg）& 建玉攻防（±3%以内）
  const s3003 = makeStock('3003', 'ガンマ商事', [
    makeRecord('2026-12-10', 950, 1500, 1000, 500, 950),
    makeRecord('2026-12-15', 1020, 1200, 1000, 600, 950), // 前日950<=1000 → 1020>1000 (+2%), ratio: 3.0 -> 2.0
  ]);

  // 4004: 売残0（sellAvg/sellPnL が null）
  const s4004 = makeStock('4004', 'デルタ食品', [
    makeRecord('2026-12-15', 500, 1000, 500, 0, 0),
  ]);

  // 5005: 0件銘柄（除外されるべき）
  const s5005 = makeStock('5005', 'ゼロレコード', []);

  return {
    '1001': s1001,
    '2002': s2002,
    '3003': s3003,
    '4004': s4004,
    '5005': s5005,
  };
}

describe('screener utils', () => {
  it('buildScreenerRows は0件銘柄を除外し指標・シグナルを正しく算出する', () => {
    const rows = buildScreenerRows(createFixtureStorage());
    expect(rows).toHaveLength(4);
    expect(rows.find((r) => r.code === '5005')).toBeUndefined();

    const r1001 = rows.find((r) => r.code === '1001')!;
    expect(r1001.buyAvg).toBeCloseTo(1000, 4);
    expect(r1001.sellAvg).toBeCloseTo(1000, 4);
    expect(r1001.buyPnL).toBeCloseTo(10, 4);
    expect(r1001.sellPnL).toBeCloseTo(-10, 4);
    expect(r1001.closeVsBuyAvgPct).toBeCloseTo(10, 4);
    expect(r1001.closeVsSellAvgPct).toBeCloseTo(10, 4);
    expect(r1001.ratioDiff5d).toBeCloseTo(-0.3, 4); // 0.9 - 1.2
    expect(r1001.buySharesChangePct5d).toBeCloseTo(-25, 4); // (900-1200)/1200
    expect(r1001.signals.ratioDroppedBelow1).toBe(true);
    expect(r1001.signals.sellTurnedLoss).toBe(true);
    expect(r1001.signals.crossedAboveBuyAvg).toBe(false);

    const r3003 = rows.find((r) => r.code === '3003')!;
    expect(r3003.signals.crossedAboveBuyAvg).toBe(true);
    expect(r3003.closeVsBuyAvgPct).toBeCloseTo(2, 4);

    const r4004 = rows.find((r) => r.code === '4004')!;
    expect(r4004.sellAvg).toBeNull();
    expect(r4004.sellPnL).toBeNull();
    expect(r4004.ratioDiff5d).toBeNull();
  });

  it('applyScreenerFilter は検索・数値範囲・符号・null除外をANDで判定する', () => {
    const rows = buildScreenerRows(createFixtureStorage());

    // ひらがな・部分一致検索
    const byQuery = applyScreenerFilter(rows, {
      ...createDefaultScreenerFilter(),
      query: 'あるふぁ',
    });
    expect(byQuery.map((r) => r.code)).toEqual(['1001']);

    // 売方含み損指定で null（4004）を除外する
    const sellNeg = applyScreenerFilter(rows, {
      ...createDefaultScreenerFilter(),
      sellPnlSign: 'negative',
    });
    expect(sellNeg.map((r) => r.code).sort()).toEqual(['1001', '3003']);

    // 終値が買残平均建値より下かつ信用倍率 5 以上
    const heavy = applyScreenerFilter(rows, {
      ...createDefaultScreenerFilter(),
      closeVsBuyAvg: 'close_below',
      ratioMin: '5',
    });
    expect(heavy.map((r) => r.code)).toEqual(['2002']);

    // 1日トレンド判定
    const down1d = applyScreenerFilter(rows, {
      ...createDefaultScreenerFilter(),
      trendPeriod: '1d',
      buySharesTrend: 'down',
      ratioTrend: 'down',
    });
    expect(down1d.map((r) => r.code).sort()).toEqual(['1001', '3003']);
  });

  it('BUILT_IN_SCREENER_PRESETS の6戦略プリセットが期待通りに抽出する', () => {
    const rows = buildScreenerRows(createFixtureStorage());
    const runPreset = (id: string) => {
      const preset = BUILT_IN_SCREENER_PRESETS.find((p) => p.id === id);
      expect(preset).toBeDefined();
      return applyScreenerFilter(rows, {
        ...createDefaultScreenerFilter(),
        ...preset!.filter,
      }).map((r) => r.code);
    };

    expect(BUILT_IN_SCREENER_PRESETS).toHaveLength(6);
    expect(runPreset('squeeze')).toEqual(['1001']);
    expect(runPreset('short_pinch').sort()).toEqual(['1001', '3003']);
    expect(runPreset('breakout')).toEqual(['3003']);
    expect(runPreset('heavy_overhead')).toEqual(['2002']);
    expect(runPreset('improving_supply').sort()).toEqual(['1001', '3003']);
    expect(runPreset('buy_avg_battle').sort()).toEqual(['3003', '4004']);
  });

  it('sortScreenerRows は null 値を昇順・降順に関わらず常に末尾に配置する', () => {
    const rows = buildScreenerRows(createFixtureStorage());

    const asc = sortScreenerRows(rows, 'sellPnL', 'asc');
    expect(asc[asc.length - 1].code).toBe('4004');
    expect(asc[0].code).toBe('1001'); // -10%

    const desc = sortScreenerRows(rows, 'sellPnL', 'desc');
    expect(desc[desc.length - 1].code).toBe('4004');
    expect(desc[0].code).toBe('2002'); // +1.82%

    const ratioAsc = sortScreenerRows(rows, 'ratio', 'asc');
    expect(ratioAsc.map((r) => r.code)).toEqual(['4004', '1001', '3003', '2002']);
  });

  it('buildScreenerCsvContent は UTF-8 BOM 付きでヘッダーと値を出力する', () => {
    const rows = sortScreenerRows(buildScreenerRows(createFixtureStorage()), 'code', 'asc');
    const csv = buildScreenerCsvContent(rows);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(5); // header + 4 rows
    expect(lines[0]).toContain('銘柄コード,銘柄名,最新日付');
    expect(lines[1]).toContain('1001,アルファテック,2026-12-15');
    expect(lines[1]).toContain('倍率1倍割れ');
  });
});
