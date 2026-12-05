import { describe, expect, it } from 'vitest';
import type { DailyMarginRecord, ParsedImportResult, StockStore } from '../../types/margin';
import { mergeStockRecords } from '../storage';

function makeRecord(date: string, close: number): DailyMarginRecord {
  return {
    date,
    displayDate: date.slice(5).replace('-', '/'),
    close,
    ratio: 2.0,
    sellShares: 100000,
    sellAmt: 100000 * close,
    buyShares: 200000,
    buyAmt: 200000 * close,
  };
}

describe('mergeStockRecords', () => {
  it('新規銘柄の初回取り込み時は全件が新規追加になる', () => {
    const incoming: ParsedImportResult = {
      code: '9984',
      name: 'ソフトバンクグループ',
      records: [makeRecord('2026-12-01', 3100), makeRecord('2026-12-02', 3150)],
    };

    const result = mergeStockRecords(undefined, incoming, '2026-12-05T00:00:00.000Z');
    expect(result.addedCount).toBe(2);
    expect(result.updatedCount).toBe(0);
    expect(result.totalImported).toBe(2);
    expect(result.store.code).toBe('9984');
    expect(result.store.name).toBe('ソフトバンクグループ');
    expect(Object.keys(result.store.records)).toHaveLength(2);
  });

  it('同一日付は上書き・新規日付は追加として日付キーでマージする', () => {
    const existing: StockStore = {
      code: '9984',
      name: 'ソフトバンクグループ',
      updatedAt: '2026-12-02T00:00:00.000Z',
      records: {
        '2026-12-01': makeRecord('2026-12-01', 3100),
        '2026-12-02': makeRecord('2026-12-02', 3150),
      },
    };

    const incoming: ParsedImportResult = {
      code: '9984',
      name: '9984', // コードのみ指定でも既存の正式銘柄名を保持
      records: [
        makeRecord('2026-12-02', 3180), // 上書き
        makeRecord('2026-12-03', 3200), // 新規
        makeRecord('2026-12-03', 3220), // バッチ内の重複日付は後勝ち排除
      ],
    };

    const result = mergeStockRecords(existing, incoming, '2026-12-05T00:00:00.000Z');
    expect(result.totalImported).toBe(2);
    expect(result.addedCount).toBe(1);
    expect(result.updatedCount).toBe(1);
    expect(result.store.name).toBe('ソフトバンクグループ');
    expect(result.store.records['2026-12-01'].close).toBe(3100);
    expect(result.store.records['2026-12-02'].close).toBe(3180);
    expect(result.store.records['2026-12-03'].close).toBe(3220);
  });
});
