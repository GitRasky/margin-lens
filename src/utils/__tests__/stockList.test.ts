import { describe, expect, it } from 'vitest';
import type { StockStore } from '../../types/margin';
import {
  filterStocksByQuery,
  getLatestRecord,
  normalizeSearchText,
  sortStocks,
} from '../stockList';

function makeStock(
  code: string,
  name: string,
  updatedAt: string,
  days: Array<{ date: string; ratio: number }>
): StockStore {
  const records: StockStore['records'] = {};
  for (const d of days) {
    records[d.date] = {
      date: d.date,
      displayDate: d.date.slice(5).replace('-', '/'),
      close: 1000,
      ratio: d.ratio,
      sellShares: 1000,
      sellAmt: 1000000,
      buyShares: 2000,
      buyAmt: 2000000,
    };
  }
  return { code, name, updatedAt, records };
}

const SAMPLE_STOCKS: StockStore[] = [
  makeStock('9984', 'ソフトバンクグループ', '2026-12-05T10:00:00Z', [
    { date: '2026-12-04', ratio: 6.4 },
  ]),
  makeStock('285A', 'キオクシアホールディングス', '2026-12-07T09:00:00Z', [
    { date: '2026-12-04', ratio: 3.2 },
    { date: '2026-12-05', ratio: 2.8 },
  ]),
  makeStock('7203', 'トヨタ自動車', '2026-12-06T12:00:00Z', [
    { date: '2026-12-01', ratio: 1.1 },
    { date: '2026-12-02', ratio: 1.2 },
    { date: '2026-12-03', ratio: 0.9 },
  ]),
];

describe('normalizeSearchText', () => {
  it('全角英数・ひらがな・大文字小文字を統一正規化する', () => {
    expect(normalizeSearchText('　きおくしあ ')).toBe('キオクシア');
    expect(normalizeSearchText('２８５ａ')).toBe('285a');
    expect(normalizeSearchText('そふと ば ん く')).toBe('ソフトバンク');
  });
});

describe('getLatestRecord', () => {
  it('最大日付のレコードを返す', () => {
    expect(getLatestRecord(SAMPLE_STOCKS[2])?.date).toBe('2026-12-03');
    expect(getLatestRecord(SAMPLE_STOCKS[2])?.ratio).toBe(0.9);
  });
});

describe('sortStocks', () => {
  it('全6種の並び替えを正しく行う', () => {
    expect(sortStocks(SAMPLE_STOCKS, 'code_asc').map((s) => s.code)).toEqual([
      '285A',
      '7203',
      '9984',
    ]);
    expect(sortStocks(SAMPLE_STOCKS, 'name_asc').map((s) => s.code)).toEqual([
      '285A', // キオクシア
      '9984', // ソフトバンク
      '7203', // トヨタ
    ]);
    expect(sortStocks(SAMPLE_STOCKS, 'updated_desc').map((s) => s.code)).toEqual([
      '285A',
      '7203',
      '9984',
    ]);
    expect(sortStocks(SAMPLE_STOCKS, 'ratio_desc').map((s) => s.code)).toEqual([
      '9984', // 6.4
      '285A', // 2.8
      '7203', // 0.9
    ]);
    expect(sortStocks(SAMPLE_STOCKS, 'ratio_asc').map((s) => s.code)).toEqual([
      '7203', // 0.9
      '285A', // 2.8
      '9984', // 6.4
    ]);
    expect(sortStocks(SAMPLE_STOCKS, 'count_desc').map((s) => s.code)).toEqual([
      '7203', // 3日
      '285A', // 2日
      '9984', // 1日
    ]);
  });
});

describe('filterStocksByQuery', () => {
  it('コード・名称・ひらがな・全角英数で柔軟に絞り込み、前方一致を優先する', () => {
    expect(filterStocksByQuery(SAMPLE_STOCKS, '')).toHaveLength(3);
    expect(filterStocksByQuery(SAMPLE_STOCKS, 'きおく').map((s) => s.code)).toEqual(['285A']);
    expect(filterStocksByQuery(SAMPLE_STOCKS, '２８５ａ').map((s) => s.code)).toEqual(['285A']);
    expect(filterStocksByQuery(SAMPLE_STOCKS, '自動車').map((s) => s.code)).toEqual(['7203']);

    // 前方一致優先のテスト: コード前方一致 > 名前前方一致 > 部分一致
    const extra: StockStore[] = [
      makeStock('1234', '株式会社テスト28', '2026-12-01T00:00:00Z', []),
      makeStock('5678', '28ホールディングス', '2026-12-01T00:00:00Z', []),
      makeStock('285A', 'キオクシア', '2026-12-01T00:00:00Z', []),
      makeStock('9028', 'テスト商事', '2026-12-01T00:00:00Z', []),
    ];
    expect(filterStocksByQuery(extra, '28').map((s) => s.code)).toEqual([
      '285A', // コード前方一致
      '5678', // 名前前方一致
      '9028', // コード部分一致
      '1234', // 名前部分一致
    ]);
  });
});
