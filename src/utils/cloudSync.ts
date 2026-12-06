import type { AppStorage, CloudSyncConfig, StockStore } from '../types/margin';

interface GasBaseResponse {
  ok: boolean;
  error?: string;
  message?: string;
  storage?: AppStorage;
}

function normalizeGasUrl(gasUrl: string): string {
  const trimmed = gasUrl.trim();
  if (!/^https:\/\/script\.google\.com\//i.test(trimmed)) {
    throw new Error('GAS ウェブアプリURLは https://script.google.com/ で始まるURLを指定してください。');
  }
  return trimmed;
}

async function parseGasJsonResponse(res: Response): Promise<GasBaseResponse> {
  if (!res.ok) {
    throw new Error(`通信エラー（HTTP ${res.status}）が発生しました。`);
  }
  let data: GasBaseResponse;
  try {
    data = (await res.json()) as GasBaseResponse;
  } catch {
    throw new Error(
      'GAS から有効な JSON が返りませんでした。デプロイ時のアクセス権限が「全員」になっているか確認してください。'
    );
  }
  if (!data.ok) {
    throw new Error(data.error || 'GAS 側で処理エラーが発生しました。');
  }
  return data;
}

/**
 * GAS ウェブアプリへの接続テストを実行する
 */
export async function testCloudConnection(config: CloudSyncConfig): Promise<void> {
  const baseUrl = normalizeGasUrl(config.gasUrl);
  const url = `${baseUrl}?action=ping&token=${encodeURIComponent(config.token.trim())}`;
  const res = await fetch(url, { method: 'GET', redirect: 'follow' });
  await parseGasJsonResponse(res);
}

/**
 * Google ドライブ上の全銘柄データを取得する
 */
export async function fetchRemoteStorage(config: CloudSyncConfig): Promise<AppStorage> {
  const baseUrl = normalizeGasUrl(config.gasUrl);
  const url = `${baseUrl}?action=get&token=${encodeURIComponent(config.token.trim())}`;
  const res = await fetch(url, { method: 'GET', redirect: 'follow' });
  const data = await parseGasJsonResponse(res);
  return data.storage ?? {};
}

/**
 * ローカルデータを送信して Google ドライブ側とマージ同期し、最新ストレージを返す
 */
export async function syncWithRemote(
  config: CloudSyncConfig,
  localStorageData: AppStorage
): Promise<AppStorage> {
  const baseUrl = normalizeGasUrl(config.gasUrl);
  const res = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    // CORS プリフライト（OPTIONS）を発生させないため text/plain を使用
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      token: config.token.trim(),
      action: 'sync',
      storage: localStorageData,
    }),
  });
  const data = await parseGasJsonResponse(res);
  return data.storage ?? {};
}

/**
 * Google ドライブ上の指定銘柄を削除する
 */
export async function deleteRemoteStock(
  config: CloudSyncConfig,
  code: string
): Promise<AppStorage> {
  const baseUrl = normalizeGasUrl(config.gasUrl);
  const res = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      token: config.token.trim(),
      action: 'delete',
      code,
    }),
  });
  const data = await parseGasJsonResponse(res);
  return data.storage ?? {};
}

/**
 * スマホ等へ同期設定を引き継ぐための URL（#sync=...）を生成する
 */
export function buildSyncShareUrl(baseUrl: string, config: CloudSyncConfig): string {
  const cleanBase = baseUrl.trim().replace(/\/index\.html$/i, '').replace(/\/+$/, '');
  const payload = {
    gasUrl: config.gasUrl.trim(),
    token: config.token.trim(),
  };
  return `${cleanBase}/#sync=${encodeURIComponent(JSON.stringify(payload))}`;
}

/**
 * 株探の日次信用残ページURLを返す（保存済み sourceUrl を優先、無ければ標準URLを生成）
 */
export function getKabutanUrl(stock: Pick<StockStore, 'code' | 'sourceUrl'>): string {
  if (stock.sourceUrl && /^https?:\/\//i.test(stock.sourceUrl)) {
    return stock.sourceUrl;
  }
  return `https://kabutan.jp/stock/kabuka?code=${encodeURIComponent(stock.code)}&ashi=shin`;
}
