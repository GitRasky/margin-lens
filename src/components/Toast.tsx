import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/margin';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  /** 下部フローティング巡回バーとの重なりを避けるために位置を持ち上げる */
  offsetBottom?: boolean;
}

export function ToastContainer({
  toasts,
  onDismiss,
  offsetBottom = false,
}: ToastContainerProps) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className={`fixed right-4 z-50 flex w-full max-w-md flex-col gap-2 px-4 sm:px-0 ${
        offsetBottom ? 'bottom-24 sm:bottom-20' : 'bottom-4'
      }`}
    >
      {toasts.map((toast) => {
        const styleMap = {
          success: 'border-emerald-500/40 bg-slate-900/95 text-emerald-100',
          error: 'border-rose-500/40 bg-slate-900/95 text-rose-100',
          info: 'border-sky-500/40 bg-slate-900/95 text-sky-100',
        }[toast.type];

        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
              ? AlertCircle
              : Info;

        const iconColor =
          toast.type === 'success'
            ? 'text-emerald-400'
            : toast.type === 'error'
              ? 'text-rose-400'
              : 'text-sky-400';

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-2xl backdrop-blur ${styleMap}`}
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
            <p className="flex-1 text-sm leading-relaxed">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
              aria-label="通知を閉じる"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
