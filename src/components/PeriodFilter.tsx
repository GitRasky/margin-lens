import type { PeriodOption } from '../types/margin';

interface PeriodFilterProps {
  value: PeriodOption;
  onChange: (period: PeriodOption) => void;
  totalCount: number;
  visibleCount: number;
}

const PERIOD_OPTIONS: Array<{ value: PeriodOption; label: string }> = [
  { value: '10d', label: '直近10日' },
  { value: '30d', label: '直近30日' },
  { value: '60d', label: '直近60日' },
  { value: 'all', label: '全期間' },
];

export function PeriodFilter({
  value,
  onChange,
  totalCount,
  visibleCount,
}: PeriodFilterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div
        role="group"
        aria-label="表示期間フィルター"
        className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1"
      >
        {PERIOD_OPTIONS.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                active
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-400 tabular-nums">
        表示対象: <span className="font-semibold text-slate-200">{visibleCount}</span> / 保存合計{' '}
        {totalCount} 営業日
      </p>
    </div>
  );
}
