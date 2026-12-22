import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CloudSyncConfig,
  ScheduledUpdateSummary,
  StockStore,
} from '../types/margin';
import { getKabutanUrl } from '../utils/cloudSync';
import {
  buildStockFetchUrl,
  extractKabutanUrlTemplate,
  requestFetchKabutanViaGas,
} from '../utils/kabutanAutoUpdate';

interface AutoUpdateModalProps {
  isOpen: boolean;
  stocks: StockStore[];
  syncConfig: CloudSyncConfig | null;
  lastScheduledUpdate?: ScheduledUpdateSummary | null;
  onOpenSyncModal: () => void;
  onStockUpdated: (updatedStore: StockStore) => void;
  onClose: () => void;
}

type ItemStatus = 'idle' | 'running' | 'success' | 'error';

interface ItemProgress {
  status: ItemStatus;
  message?: string;
}

const FETCH_INTERVAL_MS = 2000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function AutoUpdateModal({
  isOpen,
  stocks,
  syncConfig,
  lastScheduledUpdate = null,
  onOpenSyncModal,
  onStockUpdated,
  onClose,
}: AutoUpdateModalProps) {
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, ItemProgress>>({});
  const [completedCount, setCompletedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [currentCode, setCurrentCode] = useState<string | null>(null);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [showTimerGuide, setShowTimerGuide] = useState(false);
  const cancelRef = useRef(false);

  const urlTemplate = useMemo(() => extractKabutanUrlTemplate(stocks), [stocks]);

  useEffect(() => {
    if (isOpen && !isRunning) {
      setSelectedCodes(stocks.map((s) => s.code));
      setProgressMap({});
      setCompletedCount(0);
      setTotalCount(0);
      setCurrentCode(null);
      setSummaryText(null);
      cancelRef.current = false;
    }
  }, [isOpen, stocks, isRunning]);

  if (!isOpen) {
    return null;
  }

  const selectedSet = new Set(selectedCodes);
  const allSelected = stocks.length > 0 && selectedCodes.length === stocks.length;
  const hasAnyError = Object.values(progressMap).some((p) => p.status === 'error');
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const toggleCode = (code: string) => {
    if (isRunning) return;
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toggleAll = () => {
    if (isRunning) return;
    if (allSelected) {
      setSelectedCodes([]);
    } else {
      setSelectedCodes(stocks.map((s) => s.code));
    }
  };

  const handleStop = () => {
    cancelRef.current = true;
  };

  const handleStart = async () => {
    if (!syncConfig || isRunning) return;
    const targets = stocks.filter((s) => selectedSet.has(s.code));
    if (targets.length === 0) return;

    cancelRef.current = false;
    setIsRunning(true);
    setSummaryText(null);
    setCompletedCount(0);
    setTotalCount(targets.length);

    const initialMap: Record<string, ItemProgress> = {};
    for (const s of targets) {
      initialMap[s.code] = { status: 'idle', message: '待機中' };
    }
    setProgressMap(initialMap);

    let successCount = 0;
    let errorCount = 0;
    let doneCount = 0;

    for (let i = 0; i < targets.length; i += 1) {
      if (cancelRef.current) {
        break;
      }

      const stock = targets[i];
      setCurrentCode(stock.code);
      setProgressMap((prev) => ({
        ...prev,
        [stock.code]: { status: 'running', message: '株探から取得中...' },
      }));

      try {
        const resolvedUrl = buildStockFetchUrl(stock, urlTemplate);
        const result = await requestFetchKabutanViaGas(syncConfig, {
          code: stock.code,
          name: stock.name,
          sourceUrl: resolvedUrl,
          urlTemplate: urlTemplate ?? undefined,
        });
        onStockUpdated(result.store);
        successCount += 1;
        setProgressMap((prev) => ({
          ...prev,
          [stock.code]: {
            status: 'success',
            message: `${result.totalImported}件取得（新規${result.addedCount}件・更新${result.updatedCount}件）`,
          },
        }));
      } catch (err) {
        errorCount += 1;
        const msg =
          err instanceof Error ? err.message : 'データの取得に失敗しました。';
        setProgressMap((prev) => ({
          ...prev,
          [stock.code]: { status: 'error', message: msg },
        }));
      }

      doneCount += 1;
      setCompletedCount(doneCount);

      if (i < targets.length - 1 && !cancelRef.current) {
        await sleep(FETCH_INTERVAL_MS);
      }
    }

    setCurrentCode(null);
    setIsRunning(false);
    if (cancelRef.current) {
      setSummaryText(
        `更新を停止しました（完了 ${doneCount}/${targets.length}件：成功${successCount}・失敗${errorCount}）`
      );
    } else {
      setSummaryText(
        `一括更新が完了しました（成功 ${successCount}件 / 失敗 ${errorCount}件）`
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-update-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <RefreshCw
                className={`h-5 w-5 text-emerald-400 ${isRunning ? 'animate-spin' : ''}`}
              />
              <h2 id="auto-update-modal-title" className="text-lg font-bold text-slate-100">
                全銘柄 一括自動更新（GAS 巡回）
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              株探の日次信用残ページを2秒間隔で順番に取得し、Google ドライブと画面データを一括更新します（PC・スマホ両対応）
            </p>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 disabled:opacity-40"
            aria-label="モーダルを閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 本体 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {!syncConfig && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  一括自動更新を使うには、先に Google ドライブ同期（GAS）を設定してください。
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSyncModal();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Cloud className="h-3.5 w-3.5" />
                ドライブ同期を設定
              </button>
            </div>
          )}

          {/* 定時タイマー最終実行結果 */}
          {lastScheduledUpdate && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  定時タイマー最終実行:{' '}
                  {new Date(lastScheduledUpdate.ranAt).toLocaleString('ja-JP', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span className="text-slate-300">
                  成功{' '}
                  <strong className="text-emerald-400">
                    {lastScheduledUpdate.successCount}件
                  </strong>{' '}
                  / 失敗{' '}
                  <strong
                    className={
                      lastScheduledUpdate.errorCount > 0
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }
                  >
                    {lastScheduledUpdate.errorCount}件
                  </strong>
                  （全{lastScheduledUpdate.total}件中 {lastScheduledUpdate.processed}件処理）
                </span>
              </div>
              {lastScheduledUpdate.errors && lastScheduledUpdate.errors.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-rose-300">
                  {lastScheduledUpdate.errors.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 進捗バー */}
          {totalCount > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-slate-200">
                  {isRunning && currentCode
                    ? `取得中: ${currentCode}（${completedCount}/${totalCount}件）`
                    : summaryText || `進捗: ${completedCount}/${totalCount}件`}
                </span>
                <span className="font-mono text-emerald-300">{progressPct}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* 対象選択ヘッダー */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-300">
              <input
                type="checkbox"
                checked={allSelected}
                disabled={isRunning || stocks.length === 0}
                onChange={toggleAll}
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-emerald-400"
              />
              すべて選択（{selectedCodes.length} / {stocks.length}銘柄）
            </label>

            {urlTemplate && (
              <span className="max-w-full truncate font-mono text-[11px] text-slate-500">
                巡回URLパターン検出済み
              </span>
            )}
          </div>

          {/* 銘柄リスト */}
          <ul className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/50">
            {stocks.map((stock) => {
              const isSelected = selectedSet.has(stock.code);
              const prog = progressMap[stock.code];

              return (
                <li
                  key={stock.code}
                  className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isRunning}
                      onChange={() => toggleCode(stock.code)}
                      aria-label={`${stock.code} ${stock.name} を更新対象に含める`}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 bg-slate-800 accent-emerald-400"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sky-300 tabular-nums">
                          {stock.code}
                        </span>
                        <span className="truncate font-semibold text-slate-100">
                          {stock.name}
                        </span>
                        {stock.sourceUrl ? (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-emerald-300">
                            URL記憶済
                          </span>
                        ) : (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                            URL自動推定
                          </span>
                        )}
                      </div>

                      {prog && (
                        <p
                          className={`mt-1 text-[11px] leading-snug ${
                            prog.status === 'success'
                              ? 'text-emerald-300'
                              : prog.status === 'error'
                                ? 'text-rose-300'
                                : prog.status === 'running'
                                  ? 'text-sky-300'
                                  : 'text-slate-500'
                          }`}
                        >
                          {prog.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {prog?.status === 'running' && (
                      <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                    )}
                    {prog?.status === 'success' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    )}
                    {prog?.status === 'error' && (
                      <AlertCircle className="h-4 w-4 text-rose-400" />
                    )}
                    <a
                      href={getKabutanUrl(stock)}
                      target="_blank"
                      rel="noreferrer"
                      title="株探ページを開く"
                      className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-emerald-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>

          {hasAnyError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] leading-relaxed text-rose-200">
              取得に失敗した銘柄がある場合は、一度その銘柄の株探「日次信用残」ページでブックマークレットを実行して取り込むと、正確な巡回URLが自動記憶されます。また、最新の <code className="text-rose-100">Code.gs</code> を新バージョンでデプロイ済みかもご確認ください。
            </div>
          )}

          {/* 毎営業日 19時頃の自動更新タイマー設定手順 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70">
            <button
              type="button"
              onClick={() => setShowTimerGuide((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-300 hover:text-sky-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                毎営業日 19時頃の自動更新タイマー設定手順（GAS トリガー）
              </span>
              <span className="text-slate-400">{showTimerGuide ? '▲ 閉じる' : '▼ 開く'}</span>
            </button>
            {showTimerGuide && (
              <div className="space-y-2 border-t border-slate-800 px-4 py-3 text-xs leading-relaxed text-slate-400">
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>
                    Google Apps Script の左メニューから{' '}
                    <span className="font-semibold text-slate-200">
                      「トリガー（時計アイコン）」
                    </span>{' '}
                    を開き、右下の{' '}
                    <span className="font-semibold text-slate-200">
                      「トリガーを追加」
                    </span>{' '}
                    をクリックします。
                  </li>
                  <li>
                    以下のように設定して{' '}
                    <span className="font-semibold text-slate-200">「保存」</span>{' '}
                    します：
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-300">
                      <li>
                        実行する関数:{' '}
                        <code className="rounded bg-slate-800 px-1 py-0.5 text-sky-300">
                          scheduledDailyMarginUpdate
                        </code>
                      </li>
                      <li>イベントのソース: <strong>時間主導型</strong></li>
                      <li>時間ベースのトリガーのタイプ: <strong>日付ベースのタイマー</strong></li>
                      <li>時刻を選択: <strong>午後 7 時〜8 時</strong></li>
                    </ul>
                  </li>
                  <li>
                    土日（週末）は自動でスキップされ、平日の 19 時台に全銘柄が 2.5 秒間隔で自動更新されます（追加の権限承認は不要です）。
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* フッター */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-6 py-3.5">
          <span className="text-[11px] text-slate-500">
            サーバー負荷軽減のため 2 秒間隔で順番に取得します
          </span>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 sm:text-sm"
              >
                <Square className="h-3.5 w-3.5" />
                停止
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 sm:text-sm"
                >
                  閉じる
                </button>
                <button
                  type="button"
                  disabled={!syncConfig || selectedCodes.length === 0}
                  onClick={handleStart}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  <Play className="h-3.5 w-3.5" />
                  一括更新を開始（{selectedCodes.length}銘柄）
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
