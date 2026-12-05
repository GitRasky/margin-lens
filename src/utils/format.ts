/**
 * 数値フォーマット用ヘルパー関数群
 */

/**
 * 円金額をフォーマットする（例: 3,135円 / 3,135.4円）
 */
export function formatYen(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `${value.toLocaleString('ja-JP', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}円`;
}

/**
 * 符号付き円差分をフォーマットする（例: +120円 / -45円）
 */
export function formatSignedYen(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('ja-JP', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}円`;
}

/**
 * パーセンテージをフォーマットする（例: +5.23% / -12.40%）
 */
export function formatPercent(
  value: number | null | undefined,
  decimals = 2,
  withSign = true
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

/**
 * 株数をフォーマットする（例: 40,849,500株）
 */
export function formatShares(value: number | null | undefined, withSign = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}${Math.round(value).toLocaleString('ja-JP')}株`;
}

/**
 * 株数を万株単位でフォーマットする（例: 4,084.9万株）
 */
export function formatManShares(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const man = value / 10000;
  return `${man.toLocaleString('ja-JP', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}万株`;
}

/**
 * 倍率をフォーマットする（例: 6.40倍）
 */
export function formatRatio(value: number | null | undefined, withSign = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}倍`;
}
