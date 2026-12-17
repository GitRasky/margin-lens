import type {
  DailyMarginRecord,
  StockSortOption,
  StockStore,
} from '../types/margin';

/**
 * 検索用に文字列を正規化する（前後空白除去・全角英数→半角・ひらがな→カタカナ・小文字化）
 */
export function normalizeSearchText(input: string): string {
  const trimmed = (input || '').trim();
  let result = '';

  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    // 全角英数字・記号（！〜～: 0xFF01..0xFF5E）を半角へ変換
    if (code >= 0xff01 && code <= 0xff5e) {
      result += String.fromCharCode(code - 0xfee0);
    } else if (code === 0x3000) {
      // 全角スペースを半角スペースへ
      result += ' ';
    } else if (code >= 0x3041 && code <= 0x3096) {
      // ひらがな（ぁ..ゖ）をカタカナ（ァ..ヶ）へ統一
      result += String.fromCharCode(code + 0x60);
    } else {
      result += trimmed[i];
    }
  }

  return result.toLowerCase().replace(/\s+/g, '');
}

/**
 * 銘柄ストア内の最新営業日レコードを返す（無ければ null）
 */
export function getLatestRecord(stock: StockStore): DailyMarginRecord | null {
  const records = Object.values(stock.records);
  if (records.length === 0) {
    return null;
  }
  let latest = records[0];
  for (let i = 1; i < records.length; i += 1) {
    if (records[i].date > latest.date) {
      latest = records[i];
    }
  }
  return latest;
}

/**
 * 保存済み銘柄一覧を指定オプションで並び替える（非破壊・同点時は code 昇順）
 */
export function sortStocks(
  stocks: StockStore[],
  sortBy: StockSortOption
): StockStore[] {
  const copy = [...stocks];

  copy.sort((a, b) => {
    switch (sortBy) {
      case 'code_asc':
        return a.code.localeCompare(b.code, 'ja');

      case 'name_asc': {
        const nameCmp = a.name.localeCompare(b.name, 'ja');
        return nameCmp !== 0 ? nameCmp : a.code.localeCompare(b.code, 'ja');
      }

      case 'updated_desc': {
        const ua = a.updatedAt || '';
        const ub = b.updatedAt || '';
        if (ub !== ua) {
          return ub.localeCompare(ua);
        }
        return a.code.localeCompare(b.code, 'ja');
      }

      case 'ratio_desc': {
        const ra = getLatestRecord(a)?.ratio ?? -Infinity;
        const rb = getLatestRecord(b)?.ratio ?? -Infinity;
        if (rb !== ra) {
          return rb - ra;
        }
        return a.code.localeCompare(b.code, 'ja');
      }

      case 'ratio_asc': {
        const ra = getLatestRecord(a)?.ratio ?? Infinity;
        const rb = getLatestRecord(b)?.ratio ?? Infinity;
        if (ra !== rb) {
          return ra - rb;
        }
        return a.code.localeCompare(b.code, 'ja');
      }

      case 'count_desc': {
        const ca = Object.keys(a.records).length;
        const cb = Object.keys(b.records).length;
        if (cb !== ca) {
          return cb - ca;
        }
        return a.code.localeCompare(b.code, 'ja');
      }

      default:
        return a.code.localeCompare(b.code, 'ja');
    }
  });

  return copy;
}

/**
 * 検索クエリ（銘柄コード・名称の一部、ひらがな/カタカナ・全角英数対応）で銘柄を絞り込み、
 * マッチ優先度（コード前方一致 > 名前前方一致 > コード部分一致 > 名前部分一致）でソートして返す
 */
export function filterStocksByQuery(
  stocks: StockStore[],
  query: string
): StockStore[] {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) {
    return stocks;
  }

  const scored: Array<{ stock: StockStore; rank: number; index: number }> = [];

  stocks.forEach((stock, index) => {
    const normCode = normalizeSearchText(stock.code);
    const normName = normalizeSearchText(stock.name);

    let rank = 99;
    if (normCode.startsWith(normQuery)) {
      rank = 1;
    } else if (normName.startsWith(normQuery)) {
      rank = 2;
    } else if (normCode.includes(normQuery)) {
      rank = 3;
    } else if (normName.includes(normQuery)) {
      rank = 4;
    }

    if (rank < 99) {
      scored.push({ stock, rank, index });
    }
  });

  scored.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.index - b.index));
  return scored.map((item) => item.stock);
}
