import {
  AlertCircle,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Globe,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import gasCodeTemplate from '../../gas/Code.gs?raw';
import type {
  AiAnalysisReport,
  CalculatedMarginRecord,
  CloudSyncConfig,
  DiagnosisResult,
  KpiSummary,
  StockStore,
} from '../types/margin';
import {
  AI_ANALYSIS_DISCLAIMER,
  buildAiAnalysisPrompt,
  loadCachedAiReport,
  parseMarkdownToBlocks,
  requestAiAnalysisViaGas,
  saveCachedAiReport,
} from '../utils/aiAnalysis';
import { formatPercent, formatRatio } from '../utils/format';

interface AiAnalysisModalProps {
  isOpen: boolean;
  stock: StockStore | null;
  records: CalculatedMarginRecord[];
  kpi: KpiSummary | null;
  diagnosis: DiagnosisResult | null;
  syncConfig: CloudSyncConfig | null;
  onOpenSyncModal: () => void;
  onClose: () => void;
}

async function copyToClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

/**
 * **太字** と `コード` の簡易インライン記法を安全な React ノードに変換する
 */
function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-50">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] text-sky-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return token;
  });
}

const AI_WEB_SEARCH_KEY = 'margin_lens_ai_web_search_v1';

function loadInitialWebSearch(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    return window.localStorage.getItem(AI_WEB_SEARCH_KEY) === 'true';
  } catch {
    return false;
  }
}

const EXTERNAL_AI_SERVICES = [
  { id: 'gemini', label: 'Gemini で開く', url: 'https://gemini.google.com/app' },
  { id: 'chatgpt', label: 'ChatGPT で開く', url: 'https://chatgpt.com/' },
  { id: 'perplexity', label: 'Perplexity で開く', url: 'https://www.perplexity.ai/' },
] as const;

export function AiAnalysisModal({
  isOpen,
  stock,
  records,
  kpi,
  diagnosis,
  syncConfig,
  onOpenSyncModal,
  onClose,
}: AiAnalysisModalProps) {
  const [focusNote, setFocusNote] = useState('');
  const [useWebSearch, setUseWebSearch] = useState<boolean>(() =>
    loadInitialWebSearch()
  );
  const [report, setReport] = useState<AiAnalysisReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<
    'prompt' | 'report' | 'gas' | string | null
  >(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const latestRecord = records.length > 0 ? records[records.length - 1] : null;

  useEffect(() => {
    if (isOpen && stock) {
      const cached = loadCachedAiReport(stock.code);
      setReport(cached);
      setErrorMsg(null);
      setCopiedTarget(null);
    }
  }, [isOpen, stock]);

  const prompt = useMemo(() => {
    if (!stock) return '';
    return buildAiAnalysisPrompt({
      code: stock.code,
      name: stock.name,
      records,
      kpi,
      diagnosis,
      focusNote,
    });
  }, [stock, records, kpi, diagnosis, focusNote]);

  const preparedGasCode = useMemo(() => {
    const cleanToken = syncConfig?.token.trim() ?? '';
    if (!cleanToken) {
      return gasCodeTemplate;
    }
    const escaped = cleanToken.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return gasCodeTemplate.replace(
      "const API_TOKEN = 'CHANGE_THIS_TO_YOUR_SECRET_TOKEN';",
      `const API_TOKEN = '${escaped}';`
    );
  }, [syncConfig]);

  const blocks = useMemo(
    () => (report ? parseMarkdownToBlocks(report.markdown) : []),
    [report]
  );

  if (!isOpen || !stock) {
    return null;
  }

  const markCopied = (key: string) => {
    setCopiedTarget(key);
    window.setTimeout(() => setCopiedTarget(null), 2500);
  };

  const handleRunInAppAnalysis = async () => {
    if (!syncConfig) {
      setErrorMsg('アプリ内自動分析を行うには、先に「ドライブ同期（GAS）」を設定してください。');
      return;
    }
    setLoading(true);
    setErrorMsg(null);

    try {
      const nextReport = await requestAiAnalysisViaGas(syncConfig, {
        code: stock.code,
        name: stock.name,
        prompt,
        useWebSearch,
      });
      saveCachedAiReport(nextReport);
      setReport(nextReport);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI 分析の実行中にエラーが発生しました。'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPrompt = async () => {
    await copyToClipboard(prompt);
    markCopied('prompt');
  };

  const handleOpenExternalAi = async (serviceId: string, url: string) => {
    const textToCopy = report
      ? `${prompt}\n\n---\n【参考：アプリ内AIによる一次分析結果】\n${report.markdown}\n\n上記の一次分析を踏まえて、さらに深掘りして教えてください。`
      : prompt;
    await copyToClipboard(textToCopy);
    markCopied(serviceId);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyReport = async () => {
    if (!report) return;
    await copyToClipboard(report.markdown);
    markCopied('report');
  };

  const handleCopyGasCode = async () => {
    await copyToClipboard(preparedGasCode);
    markCopied('gas');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-analysis-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-400" />
              <h2 id="ai-analysis-modal-title" className="text-lg font-bold text-slate-100">
                AI 銘柄分析（Web情報 × 日次信用需給）
              </h2>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono font-bold text-sky-300">
                {stock.code}
              </span>
              <span className="font-semibold text-slate-200">{stock.name}</span>
              {latestRecord && (
                <>
                  <span className="text-slate-500">|</span>
                  <span className="text-slate-400">基準日: {latestRecord.date}</span>
                  <span className="rounded border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-purple-300">
                    信用倍率 {formatRatio(latestRecord.ratio)}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 ${
                      (latestRecord.buyPnL ?? 0) >= 0
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    買方 {formatPercent(latestRecord.buyPnL)}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="モーダルを閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 本文スクロール領域 */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* オプション・実行コントロール */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div>
              <label htmlFor="ai-focus-note" className="block text-xs font-semibold text-slate-300">
                追加で注目・調査したい観点（任意）
              </label>
              <input
                id="ai-focus-note"
                type="text"
                value={focusNote}
                onChange={(e) => setFocusNote(e.target.value)}
                placeholder="例: 直近決算の評価、AI半導体関連の最新ニュース、配当権利落ちの影響 など"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none sm:text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={useWebSearch}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseWebSearch(checked);
                    try {
                      window.localStorage.setItem(AI_WEB_SEARCH_KEY, String(checked));
                    } catch {
                      // 保存不可環境では無視する
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-sky-400"
                />
                <Globe className="h-3.5 w-3.5 text-sky-400" />
                Google 検索で最新ニュース・決算・材料を自動収集して分析する
              </label>
              {!useWebSearch && (
                <p className="pl-6 text-[11px] text-slate-500">
                  ※無料枠向け高速モード（最新ニュース込みの Web 分析は下の外部 AI ボタンから無料利用できます）
                </p>
              )}
            </div>

            {/* 主実行ボタン（GAS + Gemini） */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRunInAppAnalysis}
                disabled={loading || !syncConfig || records.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition hover:from-sky-400 hover:to-indigo-400 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                {loading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {loading
                  ? 'Web情報と需給データを分析中...'
                  : report
                    ? '最新情報で再分析する（アプリ内 Gemini）'
                    : 'アプリ内で AI 分析を実行（Gemini）'}
              </button>

              {!syncConfig && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSyncModal();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  ドライブ同期（GAS）を設定する
                </button>
              )}
            </div>

            {/* 外部AI連携（設定ゼロでいつでも利用可能） */}
            <div className="border-t border-slate-800/80 pt-3">
              <p className="text-[11px] font-medium text-slate-400">
                外部 AI チャット連携（API キー不要・現在の需給データと検索指示プロンプトを自動コピーします）
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    copiedTarget === 'prompt'
                      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/50 hover:text-sky-300'
                  }`}
                >
                  {copiedTarget === 'prompt' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedTarget === 'prompt' ? 'プロンプトをコピーしました' : 'プロンプトをコピー'}
                </button>

                {EXTERNAL_AI_SERVICES.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => handleOpenExternalAi(svc.id, svc.url)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      copiedTarget === svc.id
                        ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-slate-100'
                    }`}
                  >
                    <ExternalLink className="h-3 w-3 text-sky-400" />
                    {copiedTarget === svc.id ? 'コピーして開きました' : svc.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* エラー表示 */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {errorMsg.includes('GEMINI_API_KEY') && (
                  <button
                    type="button"
                    onClick={() => setShowSetupGuide(true)}
                    className="font-semibold text-sky-300 underline underline-offset-2"
                  >
                    API キーの設定手順を開く
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 分析レポート表示エリア */}
          {report && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                  <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300">
                    {report.model}
                  </span>
                  {report.usedWebSearch && (
                    <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-300">
                      <Globe className="h-3 w-3" />
                      Web検索参照あり
                    </span>
                  )}
                  <span>分析日時: {new Date(report.analyzedAt).toLocaleString('ja-JP')}</span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-slate-100"
                >
                  {copiedTarget === 'report' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedTarget === 'report' ? 'コピー済' : 'レポートをコピー'}
                </button>
              </div>

              {/* Markdown レンダリング */}
              <div className="space-y-3 text-sm leading-relaxed text-slate-200">
                {blocks.map((block, i) => {
                  if (block.type === 'h2') {
                    return (
                      <h3
                        key={i}
                        className="mt-4 border-l-2 border-sky-400 pl-2.5 text-sm font-bold text-sky-300 first:mt-0 sm:text-base"
                      >
                        {renderInlineMarkdown(block.text)}
                      </h3>
                    );
                  }
                  if (block.type === 'h3') {
                    return (
                      <h4 key={i} className="mt-3 text-xs font-bold text-slate-100 sm:text-sm">
                        {renderInlineMarkdown(block.text)}
                      </h4>
                    );
                  }
                  if (block.type === 'ul') {
                    return (
                      <ul key={i} className="list-disc space-y-1 pl-5 text-xs text-slate-300 sm:text-sm">
                        {block.items.map((item, idx) => (
                          <li key={idx}>{renderInlineMarkdown(item)}</li>
                        ))}
                      </ul>
                    );
                  }
                  if (block.type === 'ol') {
                    return (
                      <ol
                        key={i}
                        className="list-decimal space-y-1 pl-5 text-xs text-slate-300 sm:text-sm"
                      >
                        {block.items.map((item, idx) => (
                          <li key={idx}>{renderInlineMarkdown(item)}</li>
                        ))}
                      </ol>
                    );
                  }
                  return (
                    <p key={i} className="whitespace-pre-line text-xs text-slate-300 sm:text-sm">
                      {renderInlineMarkdown(block.text)}
                    </p>
                  );
                })}
              </div>

              {/* 参照ソース（Web 検索結果） */}
              {report.sources.length > 0 && (
                <div className="mt-5 border-t border-slate-800 pt-3.5">
                  <p className="text-xs font-semibold text-slate-300">
                    参照した Web 情報ソース（{report.sources.length}件）
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {report.sources.map((src, idx) => (
                      <a
                        key={`${src.url}-${idx}`}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300 transition hover:border-sky-500/50 hover:text-sky-200"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{src.title || src.url}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {report.searchQueries.length > 0 && (
                <p className="mt-2.5 text-[11px] text-slate-500">
                  検索クエリ: {report.searchQueries.join(' / ')}
                </p>
              )}

              <p className="mt-4 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-500">
                {AI_ANALYSIS_DISCLAIMER}
              </p>
            </div>
          )}

          {/* 初回向け Gemini API キー設定ガイド */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70">
            <button
              type="button"
              onClick={() => setShowSetupGuide((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-300 hover:text-sky-300"
            >
              <span>アプリ内 Gemini 分析の設定ガイド（初回のみ・無料枠利用可）</span>
              <span className="text-slate-400">{showSetupGuide ? '▲ 閉じる' : '▼ 開く'}</span>
            </button>

            {showSetupGuide && (
              <div className="space-y-3 border-t border-slate-800 px-4 py-3.5 text-xs leading-relaxed text-slate-300">
                <ol className="list-decimal space-y-1.5 pl-4 text-slate-400">
                  <li>
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 underline underline-offset-2 hover:text-sky-300"
                    >
                      Google AI Studio
                    </a>{' '}
                    で Gemini API キーを発行（コピー）します。
                  </li>
                  <li>
                    ご自身の Google Apps Script プロジェクトで左メニューの{' '}
                    <span className="font-semibold text-slate-200">
                      「プロジェクトの設定（歯車）」→「スクリプト プロパティ」
                    </span>{' '}
                    を開き、プロパティ名{' '}
                    <code className="rounded bg-slate-800 px-1 py-0.5 text-sky-300">
                      GEMINI_API_KEY
                    </code>{' '}
                    に API キーを登録して保存します（モデルを変更・予備設定したい場合は任意で{' '}
                    <code className="rounded bg-slate-800 px-1 py-0.5 text-sky-300">
                      GEMINI_MODEL
                    </code>{' '}
                    にカンマ区切りで複数指定でき、503/429時に自動フォールバックします。例：
                    <code className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">
                      gemini-3.8-flash,gemini-3.5-flash-lite,gemini-4-hydrogen
                    </code>
                    ）。
                  </li>
                  <li>
                    下の「最新 GAS コードをコピー」から最新の <code className="text-slate-200">Code.gs</code>{' '}
                    を貼り付けて保存し、右上{' '}
                    <span className="font-semibold text-slate-200">
                      「デプロイ」→「デプロイを管理」→ 新バージョンでデプロイ
                    </span>{' '}
                    すれば完了です。
                  </li>
                </ol>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCopyGasCode}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      copiedTarget === 'gas'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {copiedTarget === 'gas' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedTarget === 'gas' ? '最新 GAS コードをコピーしました' : '最新 GAS コードをコピー'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* フッター */}
        <div className="flex justify-end border-t border-slate-800 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
