import type { CalculatedMarginRecord } from '../types/margin';

function formatCsvValue(value: number | null, decimals?: number): string {
  if (value === null || !Number.isFinite(value)) {
    return '';
  }
  if (decimals !== undefined) {
    return value.toFixed(decimals);
  }
  return String(value);
}

/**
 * UTF-8 BOM付きCSV文字列を生成する
 */
export function buildCsvContent(records: CalculatedMarginRecord[]): string {
  const headers = [
    '日付',
    '終値',
    '信用倍率',
    '売り残(株)',
    '売り残(額)',
    '買い残(株)',
    '買い残(額)',
    '買残平均建値',
    '買方含み損益率(%)',
    '売残平均建値',
    '売方含み損益率(%)',
    '買残前日比(株)',
    '買残前日比(円)',
    '売残前日比(株)',
    '売残前日比(円)',
    '推定増減単価_買(円)',
    '推定増減単価_売(円)',
    '建玉変動タイプ_買',
    '建玉変動タイプ_売',
  ];

  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  const lines = [headers.join(',')];

  for (const r of sorted) {
    const row = [
      r.date,
      formatCsvValue(r.close),
      formatCsvValue(r.ratio, 2),
      formatCsvValue(r.sellShares),
      formatCsvValue(r.sellAmt),
      formatCsvValue(r.buyShares),
      formatCsvValue(r.buyAmt),
      formatCsvValue(r.buyAvg, 1),
      formatCsvValue(r.buyPnL, 2),
      formatCsvValue(r.sellAvg, 1),
      formatCsvValue(r.sellPnL, 2),
      formatCsvValue(r.deltaBuyShares),
      formatCsvValue(r.deltaBuyAmt),
      formatCsvValue(r.deltaSellShares),
      formatCsvValue(r.deltaSellAmt),
      formatCsvValue(r.estBuyPrice, 1),
      formatCsvValue(r.estSellPrice, 1),
      r.buyFlow?.label ?? '',
      r.sellFlow?.label ?? '',
    ];
    lines.push(row.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * 算出済みレコードをCSVとしてブラウザからダウンロードする
 */
export function downloadCsv(code: string, records: CalculatedMarginRecord[]): void {
  if (records.length === 0) {
    return;
  }
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  const startDate = sorted[0].date;
  const endDate = sorted[sorted.length - 1].date;
  const filename = `${code}_daily_margin_${startDate}_${endDate}.csv`;

  const csv = buildCsvContent(sorted);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
