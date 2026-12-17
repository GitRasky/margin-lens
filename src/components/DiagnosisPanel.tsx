import { Activity, Crosshair, Sparkles } from 'lucide-react';
import type { CalculatedMarginRecord, DiagnosisTone } from '../types/margin';
import { generateDiagnosis } from '../utils/diagnosis';
import { formatPercent, formatSignedYen, formatYen } from '../utils/format';

interface DiagnosisPanelProps {
  latestRecord: CalculatedMarginRecord;
  onOpenAiAnalysis?: () => void;
}

const TONE_BADGE_CLASS: Record<DiagnosisTone, string> = {
  danger: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  neutral: 'border-slate-700 bg-slate-800 text-slate-200',
  positive: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

export function DiagnosisPanel({ latestRecord, onOpenAiAnalysis }: DiagnosisPanelProps) {
  const diagnosis = generateDiagnosis(latestRecord);
  const { buyAvgLine, sellAvgLine } = diagnosis.focusLines;

  return (
    <section
      aria-label="ルールベース自動診断"
      className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-sky-400" />
          <h2 className="text-base font-bold text-slate-100">
            需給・建値 自動診断サマリー
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs text-slate-400 tabular-nums">
            基準日: {latestRecord.date}
          </span>

          {onOpenAiAnalysis && (
            <button
              type="button"
              onClick={onOpenAiAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 transition hover:from-sky-400 hover:to-indigo-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI 銘柄分析
            </button>
          )}
        </div>
      </div>

      {/* 3つのステータスバッジ */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <p className="text-xs font-medium text-slate-400">需給バランス判定</p>
          <span
            className={`mt-2 inline-block rounded-lg border px-2.5 py-1 text-xs font-semibold ${TONE_BADGE_CLASS[diagnosis.supplyBalance.tone]}`}
          >
            {diagnosis.supplyBalance.label}
          </span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <p className="text-xs font-medium text-slate-400">買方損益ステータス</p>
          <span
            className={`mt-2 inline-block rounded-lg border px-2.5 py-1 text-xs font-semibold ${TONE_BADGE_CLASS[diagnosis.buyStatus.tone]}`}
          >
            {diagnosis.buyStatus.label}
          </span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <p className="text-xs font-medium text-slate-400">売方損益ステータス</p>
          <span
            className={`mt-2 inline-block rounded-lg border px-2.5 py-1 text-xs font-semibold ${TONE_BADGE_CLASS[diagnosis.sellStatus.tone]}`}
          >
            {diagnosis.sellStatus.label}
          </span>
        </div>
      </div>

      {/* 焦点ライン */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {[buyAvgLine, sellAvgLine].map((line, index) => {
          const accent = index === 0 ? 'text-rose-400' : 'text-sky-400';
          return (
            <div
              key={line.label}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
            >
              <div className="flex items-start gap-2.5">
                <Crosshair className={`mt-0.5 h-4 w-4 shrink-0 ${accent}`} />
                <div>
                  <p className={`text-xs font-semibold ${accent}`}>
                    {line.label}（{line.roleDescription}）
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-100 tabular-nums">
                    {formatYen(line.price, 1)}
                  </p>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-[11px] text-slate-400">現在終値との乖離</p>
                <p className="text-xs font-semibold text-slate-200">
                  {formatSignedYen(line.diffFromClose, 1)} ({formatPercent(line.diffPctFromClose)})
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 要約コメントと免責注記 */}
      <ul className="mt-4 space-y-1 text-xs leading-relaxed text-slate-300">
        {diagnosis.summaryBullets.map((bullet, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
            <span className="tabular-nums">{bullet}</span>
          </li>
        ))}
      </ul>

      <p className="mt-3 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-500">
        {diagnosis.disclaimer}
      </p>
    </section>
  );
}
