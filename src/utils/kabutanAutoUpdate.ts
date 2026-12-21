import type { CloudSyncConfig, StockStore } from '../types/margin';

export interface KabutanAutoUpdateItemResult {
  code: string;
  name: string;
  sourceUrl: string;
  totalImported: number;
  addedCount: number;
  updatedCount: number;
  store: StockStore;
}

interface GasFetchKabutanResponse {
  ok: boolean;
  error?: string;
  code?: string;
  name?: string;
  sourceUrl?: string;
  totalImported?: number;
  addedCount?: number;
  updatedCount?: number;
  store?: StockStore;
}

/**
 * 保存済み銘柄の sourceUrl から再利用可能な株探 URL テンプレート（{CODE} 置換式）を抽出する
 */
export function extractKabutanUrlTemplate(stocks: StockStore[]): string | null {
  for (const stock of stocks) {
    const url = (stock.sourceUrl || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (!url.toLowerCase().includes('kabutan.jp')) continue;
    if (url.toLowerCase().includes('weekly')) continue;

    const escapedCode = stock.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const codeRegex = new RegExp(`(?<=[=/])${escapedCode}(?=[/?&#]|$)`, 'i');
    if (codeRegex.test(url)) {
      return url.replace(codeRegex, '{CODE}');
    }
  }
  return null;
}

/**
 * 銘柄個別の巡回対象 URL を解決する（固有 sourceUrl を優先し、無ければテンプレートから生成）
 */
export function buildStockFetchUrl(
  stock: StockStore,
  urlTemplate: string | null
): string | undefined {
  const ownUrl = (stock.sourceUrl || '').trim();
  if (
    ownUrl &&
    /^https?:\/\//i.test(ownUrl) &&
    !ownUrl.toLowerCase().includes('weekly')
  ) {
    return ownUrl;
  }
  if (urlTemplate && urlTemplate.includes('{CODE}')) {
    return urlTemplate.replace(/\{CODE\}/g, encodeURIComponent(stock.code));
  }
  return undefined;
}

/**
 * GAS 経由で株探の日次信用残ページを取得・パース・Google ドライブ保存する
 */
export async function requestFetchKabutanViaGas(
  config: CloudSyncConfig,
  params: {
    code: string;
    name: string;
    sourceUrl?: string;
    urlTemplate?: string;
  }
): Promise<KabutanAutoUpdateItemResult> {
  const baseUrl = config.gasUrl.trim();
  if (!/^https:\/\/script\.google\.com\//i.test(baseUrl)) {
    throw new Error('GAS ウェブアプリURLが不正です。ドライブ同期設定を確認してください。');
  }

  const res = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      token: config.token.trim(),
      action: 'fetch_kabutan',
      code: params.code,
      name: params.name,
      sourceUrl: params.sourceUrl,
      urlTemplate: params.urlTemplate,
    }),
  });

  if (!res.ok) {
    throw new Error(`通信エラー（HTTP ${res.status}）が発生しました。`);
  }

  let data: GasFetchKabutanResponse;
  try {
    data = (await res.json()) as GasFetchKabutanResponse;
  } catch {
    throw new Error(
      'GAS から有効な JSON が返りませんでした。最新の Code.gs で「新バージョン」をデプロイ済みか確認してください。'
    );
  }

  if (!data.ok || !data.store) {
    throw new Error(data.error || '株探からのデータ取得に失敗しました。');
  }

  return {
    code: data.code ?? data.store.code,
    name: data.name ?? data.store.name,
    sourceUrl: data.sourceUrl ?? '',
    totalImported: data.totalImported ?? 0,
    addedCount: data.addedCount ?? 0,
    updatedCount: data.updatedCount ?? 0,
    store: data.store,
  };
}
