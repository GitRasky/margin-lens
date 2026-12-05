import type { DailyMarginRecord, ParsedImportResult } from '../types/margin';

/**
 * 2026年12月時点までの約60営業日分のサンプル営業日リストを生成する（土日除外）
 */
function generateBusinessDates(endDateStr: string, count: number): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${endDateStr}T00:00:00`);
  while (dates.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${d}`);
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return dates.reverse();
}

/**
 * 初回動作確認用サンプルデータ（ソフトバンクグループ 9984・60営業日分）
 */
export function createSampleSoftBankImport(): ParsedImportResult {
  const dates = generateBusinessDates('2026-12-04', 60);

  const records: DailyMarginRecord[] = dates.map((date, i) => {
    // 序盤上昇 → 中盤高値圏で買い残増加 → 終盤調整局面で買い長・含み損拡大、というリアルな推移を再現
    const wave = Math.sin(i * 0.14) * 180 + Math.cos(i * 0.07) * 90;
    const trend = i < 35 ? i * 11 : 35 * 11 - (i - 35) * 18;
    const close = Math.round((3120 + trend + wave) * 10) / 10;

    // 買い残株数は徐々に膨らみ、最終日に約4,085万株へ到達
    const buySharesBase = 30_500_000 + i * 175_000 + Math.round(Math.sin(i * 0.35) * 320_000);
    // 特定日（index=15）は増減極小（0.1%未満）にして異常値ガード挙動も確認できるようにする
    const buyShares =
      i === 15
        ? 30_500_000 + 14 * 175_000 + Math.round(Math.sin(14 * 0.35) * 320_000) + 12_000
        : buySharesBase;

    const sellShares = 7_600_000 - i * 20_000 + Math.round(Math.cos(i * 0.28) * 180_000);

    // 平均建値が高値圏で取り残されるように金額を設計
    const buyAvgTarget = 3380 + Math.sin(i * 0.1) * 75 + (i > 30 ? (i - 30) * 6 : 0);
    const sellAvgTarget = 3340 + Math.cos(i * 0.12) * 55 + (i > 40 ? (i - 40) * 5 : 0);

    const buyAmt = Math.round(buyShares * buyAvgTarget);
    const sellAmt = Math.round(sellShares * sellAvgTarget);
    const ratio = Math.round((buyShares / sellShares) * 100) / 100;

    return {
      date,
      displayDate: date.slice(5).replace('-', '/'),
      close,
      ratio,
      sellShares,
      sellAmt,
      buyShares,
      buyAmt,
    };
  });

  // 最終日の数値を仕様書例に近いリアルな水準に調整
  const lastIdx = records.length - 1;
  records[lastIdx] = {
    ...records[lastIdx],
    close: 3135.0,
    ratio: 6.4,
    sellShares: 6_384_700,
    sellAmt: 22_330_948_850,
    buyShares: 40_849_500,
    buyAmt: 183_071_478_390,
  };

  return {
    code: '9984',
    name: 'ソフトバンクグループ',
    records,
  };
}
