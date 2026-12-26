import type { StockStore } from '../types/margin';

/**
 * スクリーナー連動巡回コンテキスト
 */
export interface ScreenerPatrolContext {
  /** 表示用ラベル（プリセット名や「スクリーナー抽出」など） */
  label: string;
  /** 巡回対象の銘柄コード配列（表示順） */
  codes: string[];
}

/**
 * 解決済みの巡回対象リスト
 */
export interface ResolvedNavigationList {
  /** 実際に巡回対象となる銘柄配列 */
  stocks: StockStore[];
  /** スクリーナー連動モードが有効かどうか */
  isScreenerMode: boolean;
  /** 表示用ラベル */
  label: string;
}

/**
 * 全銘柄リストとスクリーナー連動コンテキストから、実際の巡回対象リストを解決する。
 * スクリーナー連動中のコードが存在しなくなった場合は全銘柄モードへ自動フォールバックする。
 */
export function resolveNavigationStocks(
  allSortedStocks: StockStore[],
  screenerPatrol: ScreenerPatrolContext | null
): ResolvedNavigationList {
  if (!screenerPatrol || screenerPatrol.codes.length === 0) {
    return {
      stocks: allSortedStocks,
      isScreenerMode: false,
      label: '全銘柄',
    };
  }

  const stockMap = new Map<string, StockStore>();
  for (const stock of allSortedStocks) {
    stockMap.set(stock.code, stock);
  }

  const seen = new Set<string>();
  const resolved: StockStore[] = [];
  for (const code of screenerPatrol.codes) {
    if (seen.has(code)) continue;
    const stock = stockMap.get(code);
    if (stock) {
      seen.add(code);
      resolved.push(stock);
    }
  }

  if (resolved.length === 0) {
    return {
      stocks: allSortedStocks,
      isScreenerMode: false,
      label: '全銘柄',
    };
  }

  return {
    stocks: resolved,
    isScreenerMode: true,
    label: screenerPatrol.label,
  };
}

/**
 * 現在選択中の銘柄コードから、前後（ループ対応）の銘柄コードを返す。
 * 対象が1銘柄以下の場合は null を返す。
 */
export function getAdjacentStockCode(
  stocks: StockStore[],
  activeCode: string,
  direction: 'prev' | 'next'
): string | null {
  if (stocks.length <= 1) {
    return null;
  }

  const currentIdx = stocks.findIndex((s) => s.code === activeCode);
  if (currentIdx === -1) {
    return stocks[0].code;
  }

  const delta = direction === 'next' ? 1 : -1;
  const nextIdx = (currentIdx + delta + stocks.length) % stocks.length;
  return stocks[nextIdx].code;
}

/**
 * 巡回リスト内における現在銘柄の位置（1始まり）と総数を返す。
 */
export function getStockPosition(
  stocks: StockStore[],
  activeCode: string
): { index: number; total: number } {
  const total = stocks.length;
  if (total === 0) {
    return { index: 0, total: 0 };
  }
  const idx = stocks.findIndex((s) => s.code === activeCode);
  return {
    index: idx === -1 ? 0 : idx + 1,
    total,
  };
}

/**
 * ページ全体（window）を一切動かさず、指定スクロールコンテナ内でのみ子要素が可視範囲に入るよう調整する。
 * Element.scrollIntoView() は祖先ウィンドウまでスクロールしてしまうため使用しない。
 */
export function scrollChildIntoContainer(
  container: HTMLElement | null,
  child: HTMLElement | null,
  axis: 'x' | 'y',
  behavior: ScrollBehavior = 'smooth'
): void {
  if (!container || !child) {
    return;
  }

  const containerRect = container.getBoundingClientRect();
  const childRect = child.getBoundingClientRect();

  if (axis === 'x') {
    let targetLeft = container.scrollLeft;
    if (childRect.left < containerRect.left) {
      targetLeft += childRect.left - containerRect.left;
    } else if (childRect.right > containerRect.right) {
      targetLeft += childRect.right - containerRect.right;
    } else {
      return;
    }
    const clampedLeft = Math.max(0, targetLeft);
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ left: clampedLeft, behavior });
    } else {
      container.scrollLeft = clampedLeft;
    }
    return;
  }

  let targetTop = container.scrollTop;
  if (childRect.top < containerRect.top) {
    targetTop += childRect.top - containerRect.top;
  } else if (childRect.bottom > containerRect.bottom) {
    targetTop += childRect.bottom - containerRect.bottom;
  } else {
    return;
  }
  const clampedTop = Math.max(0, targetTop);
  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top: clampedTop, behavior });
  } else {
    container.scrollTop = clampedTop;
  }
}
