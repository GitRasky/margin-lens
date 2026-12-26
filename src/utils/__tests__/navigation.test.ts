import { describe, expect, it, vi } from 'vitest';
import type { StockStore } from '../../types/margin';
import {
  getAdjacentStockCode,
  getStockPosition,
  resolveNavigationStocks,
  scrollChildIntoContainer,
} from '../navigation';

function makeStock(code: string, name: string): StockStore {
  return {
    code,
    name,
    updatedAt: '2026-12-26T00:00:00.000Z',
    records: {},
  };
}

describe('navigation utils', () => {
  const allStocks = [
    makeStock('1001', 'アルファ'),
    makeStock('2002', 'ベータ'),
    makeStock('3003', 'ガンマ'),
    makeStock('4004', 'デルタ'),
  ];

  describe('resolveNavigationStocks', () => {
    it('スクリーナー連動が null の場合は全銘柄モードを返す', () => {
      const res = resolveNavigationStocks(allStocks, null);
      expect(res.isScreenerMode).toBe(false);
      expect(res.label).toBe('全銘柄');
      expect(res.stocks.map((s) => s.code)).toEqual(['1001', '2002', '3003', '4004']);
    });

    it('スクリーナー連動時は指定順序を維持し、存在しない銘柄や重複を除外する', () => {
      const res = resolveNavigationStocks(allStocks, {
        label: '踏み上げ予備軍',
        codes: ['3003', '9999', '1001', '3003'],
      });
      expect(res.isScreenerMode).toBe(true);
      expect(res.label).toBe('踏み上げ予備軍');
      expect(res.stocks.map((s) => s.code)).toEqual(['3003', '1001']);
    });

    it('連動対象がすべて削除済みの場合は全銘柄モードにフォールバックする', () => {
      const res = resolveNavigationStocks(allStocks, {
        label: '削除済み条件',
        codes: ['8888', '9999'],
      });
      expect(res.isScreenerMode).toBe(false);
      expect(res.label).toBe('全銘柄');
      expect(res.stocks).toHaveLength(4);
    });
  });

  describe('getAdjacentStockCode', () => {
    it('前後移動および先頭⇄末尾のループができる', () => {
      expect(getAdjacentStockCode(allStocks, '1001', 'next')).toBe('2002');
      expect(getAdjacentStockCode(allStocks, '4004', 'next')).toBe('1001');
      expect(getAdjacentStockCode(allStocks, '1001', 'prev')).toBe('4004');
      expect(getAdjacentStockCode(allStocks, '3003', 'prev')).toBe('2002');
    });

    it('0件または1件の場合は null を返す', () => {
      expect(getAdjacentStockCode([], '1001', 'next')).toBeNull();
      expect(getAdjacentStockCode([allStocks[0]], '1001', 'next')).toBeNull();
      expect(getAdjacentStockCode([allStocks[0]], '1001', 'prev')).toBeNull();
    });

    it('現在コードがリスト内にない場合は先頭銘柄コードを返す', () => {
      expect(getAdjacentStockCode(allStocks, '9999', 'next')).toBe('1001');
      expect(getAdjacentStockCode(allStocks, '9999', 'prev')).toBe('1001');
    });
  });

  describe('getStockPosition', () => {
    it('1始まりの位置と総数を返し、未検出時は index=0 を返す', () => {
      expect(getStockPosition(allStocks, '1001')).toEqual({ index: 1, total: 4 });
      expect(getStockPosition(allStocks, '4004')).toEqual({ index: 4, total: 4 });
      expect(getStockPosition(allStocks, '9999')).toEqual({ index: 0, total: 4 });
      expect(getStockPosition([], '1001')).toEqual({ index: 0, total: 0 });
    });
  });

  describe('scrollChildIntoContainer', () => {
    function mockElement(
      rect: { left: number; right: number; top: number; bottom: number },
      scrollLeft = 0,
      scrollTop = 0
    ) {
      const scrollTo = vi.fn();
      const el = {
        scrollLeft,
        scrollTop,
        getBoundingClientRect: () => rect,
        scrollTo,
      } as unknown as HTMLElement;
      return { el, scrollTo };
    }

    it('横方向で右にはみ出した場合、container のみスクロールする', () => {
      const container = mockElement({ left: 100, right: 300, top: 0, bottom: 50 }, 20, 0);
      const child = mockElement({ left: 260, right: 360, top: 0, bottom: 40 });
      scrollChildIntoContainer(container.el, child.el, 'x', 'smooth');
      expect(container.scrollTo).toHaveBeenCalledWith({ left: 80, behavior: 'smooth' });
    });

    it('縦方向で上にはみ出した場合、container のみスクロールする', () => {
      const container = mockElement({ left: 0, right: 200, top: 100, bottom: 400 }, 0, 150);
      const child = mockElement({ left: 0, right: 200, top: 60, bottom: 110 });
      scrollChildIntoContainer(container.el, child.el, 'y', 'auto');
      expect(container.scrollTo).toHaveBeenCalledWith({ top: 110, behavior: 'auto' });
    });

    it('可視範囲内に収まっている場合はスクロールしない', () => {
      const container = mockElement({ left: 0, right: 300, top: 0, bottom: 400 }, 50, 50);
      const child = mockElement({ left: 40, right: 200, top: 20, bottom: 100 });
      scrollChildIntoContainer(container.el, child.el, 'x');
      scrollChildIntoContainer(container.el, child.el, 'y');
      expect(container.scrollTo).not.toHaveBeenCalled();
    });
  });
});
