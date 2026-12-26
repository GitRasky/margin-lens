import type {
  AppStorage,
  CloudSyncConfig,
  DailyMarginRecord,
  MergeResult,
  ParsedImportResult,
  StockSortOption,
  StockStore,
} from '../types/margin';

export const STORAGE_KEY = 'margin_lens_stocks_v1';
export const ACTIVE_CODE_STORAGE_KEY = 'margin_lens_active_code_v1';
export const CLOUD_SYNC_CONFIG_KEY = 'margin_lens_cloud_sync_v1';
export const SORT_OPTION_STORAGE_KEY = 'margin_lens_sort_option_v1';
export const CHART_FOCUS_MODE_KEY = 'margin_lens_chart_focus_mode_v1';
export const PC_SIDEBAR_OPEN_KEY = 'margin_lens_pc_sidebar_open_v1';

const VALID_SORT_OPTIONS: StockSortOption[] = [
  'code_asc',
  'name_asc',
  'updated_desc',
  'ratio_desc',
  'ratio_asc',
  'count_desc',
];

/**
 * 銘柄一覧の並び替え設定を読み込む
 */
export function loadSortOption(): StockSortOption {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return 'code_asc';
    }
    const raw = window.localStorage.getItem(SORT_OPTION_STORAGE_KEY) as StockSortOption | null;
    if (raw && VALID_SORT_OPTIONS.includes(raw)) {
      return raw;
    }
    return 'code_asc';
  } catch {
    return 'code_asc';
  }
}

/**
 * 銘柄一覧の並び替え設定を保存する
 */
export function saveSortOption(option: StockSortOption): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(SORT_OPTION_STORAGE_KEY, option);
  } catch {
    // ストレージ書き込み不可環境では無視する
  }
}

/**
 * グラフ優先モードの有効/無効を読み込む
 */
export function loadChartFocusMode(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    return window.localStorage.getItem(CHART_FOCUS_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * グラフ優先モードの有効/無効を保存する
 */
export function saveChartFocusMode(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(CHART_FOCUS_MODE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ストレージ書き込み不可環境では無視する
  }
}

/**
 * PC向け左サイドバーの開閉状態を読み込む（デフォルト: 開）
 */
export function loadPcSidebarOpen(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return true;
    }
    const raw = window.localStorage.getItem(PC_SIDEBAR_OPEN_KEY);
    if (raw === 'false') {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

/**
 * PC向け左サイドバーの開閉状態を保存する
 */
export function savePcSidebarOpen(open: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(PC_SIDEBAR_OPEN_KEY, open ? 'true' : 'false');
  } catch {
    // ストレージ書き込み不可環境では無視する
  }
}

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
  const resolvedSourceUrl = incoming.sourceUrl?.trim() || existing?.sourceUrl;
  if (resolvedSourceUrl) {
    store.sourceUrl = resolvedSourceUrl;
  }

  return {
    store,
    totalImported: dedupedIncoming.size,
    addedCount,
    updatedCount,
  };
}

/**
 * 2つの StockStore（ローカルとリモート）を日付キー（YYYY-MM-DD）単位で非破壊マージする
 */
function mergeStockStorePair(localStore: StockStore, remoteStore: StockStore): StockStore {
  const localNewer = (localStore.updatedAt || '') >= (remoteStore.updatedAt || '');
  const older = localNewer ? remoteStore.records : localStore.records;
  const newer = localNewer ? localStore.records : remoteStore.records;

  const mergedRecords: Record<string, DailyMarginRecord> = {
    ...older,
    ...newer,
  };

  const code = localStore.code || remoteStore.code;
  const primaryName = localNewer ? localStore.name : remoteStore.name;
  const fallbackName = localNewer ? remoteStore.name : localStore.name;
  const resolvedName =
    primaryName && primaryName !== code
      ? primaryName
      : fallbackName && fallbackName !== code
        ? fallbackName
        : primaryName || fallbackName || code;

  const resolvedSourceUrl = localNewer
    ? localStore.sourceUrl || remoteStore.sourceUrl
    : remoteStore.sourceUrl || localStore.sourceUrl;

  const merged: StockStore = {
    code,
    name: resolvedName,
    updatedAt: localNewer ? localStore.updatedAt : remoteStore.updatedAt,
    records: mergedRecords,
  };
  if (resolvedSourceUrl) {
    merged.sourceUrl = resolvedSourceUrl;
  }
  return merged;
}

/**
 * ローカルとリモートの AppStorage を全銘柄・全日付キーでマージする純粋関数
 */
export function mergeAppStorages(local: AppStorage, remote: AppStorage): AppStorage {
  const merged: AppStorage = {};
  const allCodes = new Set([...Object.keys(remote), ...Object.keys(local)]);

  for (const code of allCodes) {
    const localStore = local[code];
    const remoteStore = remote[code];
    if (localStore && remoteStore) {
      merged[code] = mergeStockStorePair(localStore, remoteStore);
    } else if (localStore) {
      merged[code] = localStore;
    } else if (remoteStore) {
      merged[code] = remoteStore;
    }
  }

  return merged;
}

/**
 * Google ドライブ同期設定を読み込む
 */
export function loadSyncConfig(): CloudSyncConfig | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(CLOUD_SYNC_CONFIG_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    if (!parsed || typeof parsed.gasUrl !== 'string' || typeof parsed.token !== 'string') {
      return null;
    }
    if (!parsed.gasUrl.trim() || !parsed.token.trim()) {
      return null;
    }
    return {
      gasUrl: parsed.gasUrl.trim(),
      token: parsed.token.trim(),
      autoSync: parsed.autoSync !== false,
    };
  } catch {
    return null;
  }
}

/**
 * Google ドライブ同期設定を保存する
 */
export function saveSyncConfig(config: CloudSyncConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  window.localStorage.setItem(CLOUD_SYNC_CONFIG_KEY, JSON.stringify(config));
}

/**
 * Google ドライブ同期設定を削除する
 */
export function clearSyncConfig(): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  window.localStorage.removeItem(CLOUD_SYNC_CONFIG_KEY);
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

/**
 * 複数の指定銘柄をストレージから一括削除する
 */
export function deleteStocks(currentStorage: AppStorage, codes: string[]): AppStorage {
  const nextStorage: AppStorage = { ...currentStorage };
  for (const code of codes) {
    delete nextStorage[code];
  }
  saveStorage(nextStorage);
  return nextStorage;
}
