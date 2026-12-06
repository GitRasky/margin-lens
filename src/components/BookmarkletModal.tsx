import { Bookmark, Check, Cloud, Copy, Info, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CloudSyncConfig } from '../types/margin';

interface BookmarkletModalProps {
  isOpen: boolean;
  syncConfig: CloudSyncConfig | null;
  onClose: () => void;
}

type BookmarkletMode = 'direct' | 'tab';

/**
 * 現在のアクセスURLから末尾スラッシュを除いたベースURLを取得する
 */
function detectCurrentAppUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://YOUR_DEPLOYED_APP_URL';
  }
  const raw = `${window.location.origin}${window.location.pathname}`;
  return raw.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
}

/**
 * ローカル開発用URL（localhost / プライベートIP）かどうかを判定する
 */
function isLocalAddress(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
    url.trim()
  );
}

function escapeSingleQuotes(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * 通常版ブックマークレット（同じタブ margin_lens_tab を再利用して開く）
 */
function buildTabBookmarkletCode(appUrl: string): string {
  const cleanUrl = escapeSingleQuotes(
    (appUrl.trim() || 'https://YOUR_DEPLOYED_APP_URL').replace(/\/+$/, '')
  );

  return `javascript:(()=>{const u=location.href;if(u.includes('weekly')){alert('エラー：週次データには対応していません。「日次」タブを開いて実行してください。');return;}const t=[...document.querySelectorAll('table')].find(t=>t.innerText.includes('売り残')&&t.innerText.includes('買い残')&&t.innerText.includes('信用'));if(!t){alert('エラー：信用残テーブルが見つかりません。株探の「時系列 → 信用残 → 日次」ページで実行してください。');return;}if(t.innerText.includes('前週比')){alert('エラー：週次データ（前週比）には対応していません。「日次」タブを開いて実行してください。');return;}const r=[...t.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\\s+/g,'').trim())).filter(r=>r.length>0);const h=r[0],d=r.slice(1),hc=r.slice(0,2).flat();const ok=(hc.some(x=>x.includes('売り残(額)'))&&hc.some(x=>x.includes('買い残(額)')))||hc.some(x=>x.includes('金額'));if(!ok){alert('エラー：金額データ（売り残(額)・買い残(額) / 金額）が含まれていないため取り込めません。日次ページか確認してください。');return;}const p={sourceUrl:u,pageTitle:document.title,headers:h,rows:d};window.open('${cleanUrl}/#import='+encodeURIComponent(JSON.stringify(p)),'margin_lens_tab');})();`;
}

/**
 * 画面遷移なし版ブックマークレット（Google ドライブ GAS へ直接送信し、失敗時はタブ起動へフォールバック）
 */
function buildDirectGasBookmarkletCode(
  appUrl: string,
  syncConfig: CloudSyncConfig
): string {
  const cleanAppUrl = escapeSingleQuotes(
    (appUrl.trim() || 'https://YOUR_DEPLOYED_APP_URL').replace(/\/+$/, '')
  );
  const cleanGasUrl = escapeSingleQuotes(syncConfig.gasUrl.trim());
  const cleanToken = escapeSingleQuotes(syncConfig.token.trim());

  return `javascript:(()=>{const u=location.href;if(u.includes('weekly')){alert('エラー：週次データには対応していません。「日次」タブを開いて実行してください。');return;}const t=[...document.querySelectorAll('table')].find(t=>t.innerText.includes('売り残')&&t.innerText.includes('買い残')&&t.innerText.includes('信用'));if(!t){alert('エラー：信用残テーブルが見つかりません。株探の「時系列 → 信用残 → 日次」ページで実行してください。');return;}if(t.innerText.includes('前週比')){alert('エラー：週次データ（前週比）には対応していません。「日次」タブを開いて実行してください。');return;}const r=[...t.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\\s+/g,'').trim())).filter(r=>r.length>0);const h=r[0],d=r.slice(1),hc=r.slice(0,2).flat();const ok=(hc.some(x=>x.includes('売り残(額)'))&&hc.some(x=>x.includes('買い残(額)')))||hc.some(x=>x.includes('金額'));if(!ok){alert('エラー：金額データ（売り残(額)・買い残(額) / 金額）が含まれていないため取り込めません。日次ページか確認してください。');return;}const p={sourceUrl:u,pageTitle:document.title,headers:h,rows:d};const toast=(m,err)=>{const el=document.createElement('div');el.textContent=m;el.style.cssText='position:fixed;top:16px;right:16px;z-index:2147483647;padding:12px 16px;border-radius:10px;font:600 13px/1.4 sans-serif;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.35);background:'+(err?'#e11d48':'#059669');document.body.appendChild(el);setTimeout(()=>el.remove(),2600);};fetch('${cleanGasUrl}',{method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({token:'${cleanToken}',action:'import_raw',payload:p})}).then(res=>res.json()).then(res=>{if(!res.ok)throw new Error(res.error);toast('MarginLens保存完了: ('+res.code+') '+res.name+' '+res.totalImported+'件 (新規'+res.addedCount+')',false);}).catch(()=>{window.open('${cleanAppUrl}/#import='+encodeURIComponent(JSON.stringify(p)),'margin_lens_tab');});})();`;
}

export function BookmarkletModal({
  isOpen,
  syncConfig,
  onClose,
}: BookmarkletModalProps) {
  const [appUrl, setAppUrl] = useState<string>(() => detectCurrentAppUrl());
  const [mode, setMode] = useState<BookmarkletMode>(() =>
    syncConfig ? 'direct' : 'tab'
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAppUrl(detectCurrentAppUrl());
      setMode(syncConfig ? 'direct' : 'tab');
      setCopied(false);
    }
  }, [isOpen, syncConfig]);

  const bookmarkletCode = useMemo(() => {
    if (mode === 'direct' && syncConfig) {
      return buildDirectGasBookmarkletCode(appUrl, syncConfig);
    }
    return buildTabBookmarkletCode(appUrl);
  }, [mode, appUrl, syncConfig]);

  const isLocal = useMemo(() => isLocalAddress(appUrl), [appUrl]);

  if (!isOpen) {
    return null;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = bookmarkletCode;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bookmarklet-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Bookmark className="h-5 w-5 text-sky-400" />
            <h2 id="bookmarklet-modal-title" className="text-lg font-bold text-slate-100">
              ブックマークレット設定（1クリック転送）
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

        <div className="mt-5 space-y-4">
          {/* モード切替 */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-300">取り込み方式を選択</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!syncConfig}
                onClick={() => setMode('direct')}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                  mode === 'direct' && syncConfig
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 disabled:cursor-not-allowed disabled:opacity-50'
                }`}
              >
                <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-xs font-bold">
                    画面遷移なし版（ドライブ直接送信）
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {syncConfig
                      ? 'タブを開かず株探ページ上から Google ドライブへ直接保存します（連続取り込みに最適）'
                      : '※ 先に「ドライブ同期」を設定すると利用できます'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('tab')}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                  mode === 'tab'
                    ? 'border-sky-500/60 bg-sky-500/10 text-sky-100'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <Bookmark className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div>
                  <p className="text-xs font-bold">通常版（同一タブ再利用）</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    同じ MarginLens タブを再利用して開きます（タブが増殖しません）
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="bookmarklet-app-url" className="block text-xs font-semibold text-slate-300">
              転送先 MarginLens の公開URL（フォールバック／通常版で使用）
            </label>
            <input
              id="bookmarklet-app-url"
              type="url"
              value={appUrl}
              onChange={(e) => setAppUrl(e.target.value)}
              placeholder="例: https://username.github.io/margin-lens"
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-sky-500 focus:outline-none sm:text-sm"
            />
          </div>

          {isLocal && (
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs leading-relaxed text-sky-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
              <span>
                現在はローカルURLが入力されています。GitHub Pages 公開後にその公開URLを入力するか、公開ページ上でこの画面を開くと公開URLが自動反映されます。
              </span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="bookmarklet-code-output"
                className="block text-xs font-semibold text-slate-300"
              >
                ブックマーク登録用コード（PC版・スマホ版 株探両対応）
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  copied
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                }`}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'コピーしました' : 'コードをコピー'}
              </button>
            </div>
            <textarea
              id="bookmarklet-code-output"
              readOnly
              rows={5}
              value={bookmarkletCode}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs leading-relaxed text-slate-300">
            <p className="font-semibold text-slate-100">登録・使い方（PC / スマホ）</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-slate-400">
              <li>
                <span className="font-medium text-slate-200">PC（Chrome / Edge 等）</span>：任意のページをブックマーク追加 →「その他 / 編集」からURL欄を上記コードに書き換えて保存します。
              </li>
              <li>
                <span className="font-medium text-slate-200">スマホ（iPhone Safari / Android Chrome）</span>：このページを一度ブックマーク保存し、ブックマーク編集画面でURLを上記コードに貼り替えます。
              </li>
              <li>
                株探の個別銘柄ページで <span className="text-sky-300">「時系列 → 信用残 → 日次」</span> を開いて実行すると取り込まれます（画面遷移なし版ならそのまま次の銘柄へ移動できます）。
              </li>
            </ol>
          </div>

          <div className="flex justify-end pt-1">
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
    </div>
  );
}
