import { describe, expect, it } from 'vitest';
import type { StockStore } from '../../types/margin';
import { buildStockFetchUrl, extractKabutanUrlTemplate } from '../kabutanAutoUpdate';

function makeStock(code: string, sourceUrl?: string): StockStore {
  return {
    code,
    name: code,
    updatedAt: '2026-12-22T00:00:00Z',
    sourceUrl,
    records: {},
  };
}

describe('extractKabutanUrlTemplate', () => {
  it('PC版クエリ形式（code=9984）の URL からテンプレートを生成する', () => {
    const stocks = [
      makeStock('9984', 'https://kabutan.jp/stock/kabuka?code=9984&ashi=shin'),
    ];
    expect(extractKabutanUrlTemplate(stocks)).toBe(
      'https://kabutan.jp/stock/kabuka?code={CODE}&ashi=shin'
    );
  });

  it('スマホ版パス形式（/stocks/285A/...）から大文字小文字無視でテンプレートを生成する', () => {
    const stocks = [
      makeStock('285A', 'https://s.kabutan.jp/stocks/285a/historical_prices/daily/'),
    ];
    expect(extractKabutanUrlTemplate(stocks)).toBe(
      'https://s.kabutan.jp/stocks/{CODE}/historical_prices/daily/'
    );
  });

  it('weekly URL や非 kabutan URL は除外し、該当なしなら null を返す', () => {
    const stocks = [
      makeStock('9984', 'https://kabutan.jp/stock/kabuka?code=9984&ashi=weekly'),
      makeStock('7203', 'https://example.com/stocks/7203'),
      makeStock('6758'),
    ];
    expect(extractKabutanUrlTemplate(stocks)).toBeNull();
  });
});

describe('buildStockFetchUrl', () => {
  it('銘柄固有の有効な sourceUrl を優先し、無ければテンプレートから生成する', () => {
    const tpl = 'https://kabutan.jp/stock/kabuka?code={CODE}&ashi=shin';

    expect(
      buildStockFetchUrl(
        makeStock('9984', 'https://s.kabutan.jp/stocks/9984/custom/'),
        tpl
      )
    ).toBe('https://s.kabutan.jp/stocks/9984/custom/');

    expect(buildStockFetchUrl(makeStock('7203'), tpl)).toBe(
      'https://kabutan.jp/stock/kabuka?code=7203&ashi=shin'
    );

    expect(
      buildStockFetchUrl(
        makeStock('6758', 'https://kabutan.jp/stock/kabuka?code=6758&ashi=weekly'),
        tpl
      )
    ).toBe('https://kabutan.jp/stock/kabuka?code=6758&ashi=shin');

    expect(buildStockFetchUrl(makeStock('8035'), null)).toBeUndefined();
  });
});
