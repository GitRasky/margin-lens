import { BarChart3, ClipboardPaste, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  onOpenPasteModal: () => void;
  onLoadSample: () => void;
}

export function EmptyState({ onOpenPasteModal, onLoadSample }: EmptyStateProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 px-6 py-14 text-center shadow-xl sm:px-10">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 text-sky-400">
        <BarChart3 className="h-8 w-8" />
      </div>

      <h2 className="text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
        MarginLens へようこそ
      </h2>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
        株探（Kabutan）の「日次信用残」データを取り込み、買残・売残の平均建値、含み損益率、需給バランスを即座に可視化・蓄積できます。まずはデータを取り込むか、サンプルデータで操作感をお試しください。
      </p>

      <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <button
          type="button"
          onClick={onOpenPasteModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
        >
          <ClipboardPaste className="h-4 w-4" />
          テキスト貼り付けでデータを取り込む
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-700/80 focus:outline-none focus:ring-2 focus:ring-slate-500"
        >
          <Sparkles className="h-4 w-4 text-amber-400" />
          サンプルデータ（ソフトバンクグループ 9984）を読み込んで試す
        </button>
      </div>

      <div className="mt-8 w-full rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-left text-xs leading-relaxed text-slate-400">
        <p className="font-semibold text-slate-300">対応データについて</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          <li>
            株探の個別銘柄ページ「時系列 → 信用残 → <span className="text-sky-400">日次</span>」専用です（週次データはエラーで自動ブロックされます）。
          </li>
          <li>
            取り込んだデータはブラウザの <code className="text-slate-300">localStorage</code> に銘柄別・日付キーで自動マージ保存されます。
          </li>
        </ul>
      </div>
    </div>
  );
}
