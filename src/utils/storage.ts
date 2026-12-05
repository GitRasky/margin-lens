import type {
  AppStorage,
  DailyMarginRecord,
  MergeResult,
  ParsedImportResult,
  StockStore,
} from '../types/margin';

export const STORAGE_KEY = 'margin_lens_stocks_v1';
export const ACTIVE_CODE_STORAGE_KEY = 'margin_lens_active_code_v1';

/**
 * 最後に選択されていた銘柄コードを読み込む
 */
export function loadActiveCode(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return '';
    }
    return window.localStorage.getItem(ACTIVE_CODE_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/**
 * 選択中の銘柄コードを保存する
 */
export function saveActiveCode(code: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (code) {
      window.localStorage.setItem(ACTIVE_CODE_STORAGE_KEY, code);
    } else {
      window.localStorage.removeItem(ACTIVE_CODE_STORAGE_KEY);
    }
  } catch {
    // ストレージ書き込み不可環境では無視する
  }
}

/**
 * 既存ストアと新規取り込みレコードを日付（YYYY-MM-DD）キーでマージ・重複排除する純粋関数
 */
export function mergeStockRecords(
  existing: StockStore | undefined,
  incoming: ParsedImportResult,
  nowIso: string = new Date().toISOString()
): MergeResult {
  // 同一バッチ内に重複日付が含まれる場合は後勝ちで重複排除
  const dedupedIncoming = new Map<string, DailyMarginRecord>();
  for (const rec of incoming.records) {
    dedupedIncoming.set(rec.date, rec);
  }

  const baseRecords: Record<string, DailyMarginRecord> = existing
    ? { ...existing.records }
    : {};

  let addedCount = 0;
  let updatedCount = 0;

  for (const [date, rec] of dedupedIncoming.entries()) {
    if (Object.prototype.hasOwnProperty.call(baseRecords, date)) {
      updatedCount += 1;
    } else {
      addedCount += 1;
    }
    baseRecords[date] = rec;
  }

  // 既存に正式名があり、新規名が空またはコードと同一の場合は既存名を優先
  const incomingName = incoming.name.trim();
  const resolvedName =
    existing && existing.name && existing.name !== incoming.code && (!incomingName || incomingName === incoming.code)
      ? existing.name
      : incomingName || existing?.name || incoming.code;

  const store: StockStore = {
    code: incoming.code,
    name: resolvedName,
    updatedAt: nowIso,
    records: baseRecords,
  };

  return {
    store,
    totalImported: dedupedIncoming.size,
    addedCount,
    updatedCount,
  };
}

/**
 * localStorage から全銘柄データを読み込む
 */
export function loadStorage(): AppStorage {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {};
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as AppStorage;
  } catch {
    return {};
  }
}

/**
 * localStorage へ全銘柄データを書き込む
 */
export function saveStorage(storage: AppStorage): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
}

/**
 * 取り込み結果をストレージにマージ保存し、最新のストレージと件数サマリーを返す
 */
export function upsertStockRecords(
  currentStorage: AppStorage,
  incoming: ParsedImportResult
): { storage: AppStorage; result: MergeResult } {
  const existing = currentStorage[incoming.code];
  const result = mergeStockRecords(existing, incoming);
  const nextStorage: AppStorage = {
    ...currentStorage,
    [incoming.code]: result.store,
  };
  saveStorage(nextStorage);
  return { storage: nextStorage, result };
}

/**
 * 指定銘柄をストレージから削除する
 */
export function deleteStock(currentStorage: AppStorage, code: string): AppStorage {
  const nextStorage: AppStorage = { ...currentStorage };
  delete nextStorage[code];
  saveStorage(nextStorage);
  return nextStorage;
}
