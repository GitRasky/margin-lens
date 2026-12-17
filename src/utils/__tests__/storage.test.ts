import { describe, expect, it } from 'vitest';
import type { AppStorage, DailyMarginRecord, ParsedImportResult, StockStore } from '../../types/margin';
import { deleteStocks, mergeAppStorages, mergeStockRecords } from '../storage';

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

  it('sourceUrl が指定された場合は保存し、未指定時は既存 sourceUrl を維持する', () => {
    const first = mergeStockRecords(
      undefined,
      {
        code: '9984',
        name: 'ソフトバンクグループ',
        sourceUrl: 'https://kabutan.jp/stock/kabuka?code=9984&ashi=shin',
        records: [makeRecord('2026-12-01', 3100)],
      },
      '2026-12-01T00:00:00.000Z'
    );
    expect(first.store.sourceUrl).toBe('https://kabutan.jp/stock/kabuka?code=9984&ashi=shin');

    const second = mergeStockRecords(
      first.store,
      {
        code: '9984',
        name: 'ソフトバンクグループ',
        records: [makeRecord('2026-12-02', 3150)],
      },
      '2026-12-02T00:00:00.000Z'
    );
    expect(second.store.sourceUrl).toBe('https://kabutan.jp/stock/kabuka?code=9984&ashi=shin');
  });
});

describe('mergeAppStorages', () => {
  it('PCとスマホのAppStorageを全銘柄・日付キー単位で非破壊マージする', () => {
    const local: AppStorage = {
      '9984': {
        code: '9984',
        name: 'ソフトバンクグループ',
        updatedAt: '2026-12-05T10:00:00.000Z',
        sourceUrl: 'https://kabutan.jp/stock/kabuka?code=9984&ashi=shin',
        records: {
          '2026-12-01': makeRecord('2026-12-01', 3100),
          '2026-12-02': makeRecord('2026-12-02', 3200), // localの方が新しいので採用される
        },
      },
      '7203': {
        code: '7203',
        name: 'トヨタ自動車',
        updatedAt: '2026-12-04T10:00:00.000Z',
        records: {
          '2026-12-01': makeRecord('2026-12-01', 2600),
        },
      },
    };

    const remote: AppStorage = {
      '9984': {
        code: '9984',
        name: '9984',
        updatedAt: '2026-12-03T10:00:00.000Z',
        records: {
          '2026-11-30': makeRecord('2026-11-30', 3050), // remoteにのみ存在
          '2026-12-02': makeRecord('2026-12-02', 3180), // 古い方なのでlocalに上書きされる
        },
      },
      '285A': {
        code: '285A',
        name: 'キオクシア',
        updatedAt: '2026-12-05T12:00:00.000Z',
        records: {
          '2026-12-03': makeRecord('2026-12-03', 12500),
        },
      },
    };

    const merged = mergeAppStorages(local, remote);
    expect(Object.keys(merged).sort()).toEqual(['285A', '7203', '9984']);
    expect(Object.keys(merged['9984'].records).sort()).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(merged['9984'].records['2026-12-02'].close).toBe(3200);
    expect(merged['9984'].name).toBe('ソフトバンクグループ');
    expect(merged['9984'].sourceUrl).toBe('https://kabutan.jp/stock/kabuka?code=9984&ashi=shin');
    expect(merged['285A'].records['2026-12-03'].close).toBe(12500);
    expect(merged['7203'].records['2026-12-01'].close).toBe(2600);
  });
});

describe('deleteStocks', () => {
  it('指定した複数銘柄を一括で削除し、対象外は残す', () => {
    const initial: AppStorage = {
      '9984': {
        code: '9984',
        name: 'ソフトバンクグループ',
        updatedAt: '2026-12-05T00:00:00Z',
        records: {},
      },
      '285A': {
        code: '285A',
        name: 'キオクシア',
        updatedAt: '2026-12-05T00:00:00Z',
        records: {},
      },
      '7203': {
        code: '7203',
        name: 'トヨタ自動車',
        updatedAt: '2026-12-05T00:00:00Z',
        records: {},
      },
    };

    const next = deleteStocks(initial, ['9984', '7203']);
    expect(Object.keys(next)).toEqual(['285A']);
    expect(Object.keys(initial).sort()).toEqual(['285A', '7203', '9984']);
  });
});
