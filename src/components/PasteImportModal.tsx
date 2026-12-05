import { AlertCircle, ClipboardPaste, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { ParsedImportResult } from '../types/margin';
import { MarginParseError, parsePastedText } from '../utils/parser';

interface PasteImportModalProps {
  isOpen: boolean;
  defaultCode?: string;
  defaultName?: string;
  onClose: () => void;
  onImport: (parsed: ParsedImportResult) => void;
}

const EXAMPLE_TSV = `日付\t終値\t前日比率\t信用倍率\t売り残(株)\t売り残(額)\t買い残(株)\t買い残(額)
12/02\t3,135.0\t-3.1%\t6.40\t6,384,700株\t22,330,948,850\t40,849,500株\t183,071,478,390`;

export function PasteImportModal({
  isOpen,
  defaultCode = '',
  defaultName = '',
  onClose,
  onImport,
}: PasteImportModalProps) {
  const [code, setCode] = useState(defaultCode);
  const [name, setName] = useState(defaultName);
  const [rawText, setRawText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCode(defaultCode);
      setName(defaultName);
      setErrorMessage(null);
    }
  }, [isOpen, defaultCode, defaultName]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    try {
      const parsed = parsePastedText(rawText, code, name);
      onImport(parsed);
      setRawText('');
      onClose();
    } catch (err) {
      if (err instanceof MarginParseError || err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('データの解析中に予期しないエラーが発生しました。');
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <ClipboardPaste className="h-5 w-5 text-sky-400" />
            <h2 id="paste-modal-title" className="text-lg font-bold text-slate-100">
              テキスト貼り付けでデータを取り込む
            </h2>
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
            <div>
              <label
                htmlFor="stock-code-input"
                className="block whitespace-nowrap text-xs font-semibold text-slate-300"
              >
                銘柄コード <span className="text-rose-400">*（必須・4桁英数字）</span>
              </label>
              <input
                id="stock-code-input"
                type="text"
                maxLength={4}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="例: 9984"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="stock-name-input"
                  className="block whitespace-nowrap text-xs font-semibold text-slate-300"
                >
                  銘柄名（任意）
                </label>
                {(code || name) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCode('');
                      setName('');
                      setErrorMessage(null);
                    }}
                    className="shrink-0 whitespace-nowrap text-[11px] font-medium text-slate-400 underline-offset-2 hover:text-sky-300 hover:underline"
                  >
                    別銘柄にする（クリア）
                  </button>
                )}
              </div>
              <input
                id="stock-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例: ソフトバンクグループ"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="tsv-textarea" className="block text-xs font-semibold text-slate-300">
                株探 日次信用残テーブルのコピー内容（TSV）
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!code) setCode('9984');
                  if (!name) setName('ソフトバンクグループ');
                  setRawText(EXAMPLE_TSV);
                  setErrorMessage(null);
                }}
                className="text-xs font-medium text-sky-400 hover:text-sky-300"
              >
                入力例をセット
              </button>
            </div>
            <textarea
              id="tsv-textarea"
              rows={8}
              wrap="off"
              required
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                '株探の「時系列 → 信用残 → 日次」の表をヘッダー行（「日付 終値 ...」）ごとコピーして貼り付けてください。\n複数ページ分を続けて貼り付けても重複ヘッダーは自動でスキップされます。'
              }
              className="mt-1.5 w-full overflow-x-auto whitespace-pre rounded-xl border border-slate-700 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              className="rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              解析して取り込む
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
