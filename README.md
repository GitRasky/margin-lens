# MarginLens — 株探 日次信用残分析ダッシュボード

株探（Kabutan）の個別銘柄「日次信用残高」データを **ブックマークレット（1クリック転送）** または **テキスト貼り付け（TSV）** で取り込み、平均建値・含み損益率・需給バランスを可視化・蓄積・分析する完全静的フロントエンド Web アプリケーションです。

---

## 主な機能

- **2系統のデータ取り込み**
  - **ブックマークレット転送**：株探（PC版 `kabutan.jp` / スマホ版 `s.kabutan.jp`）の日次信用残ページから 1 クリックで `#import=...` URLハッシュ経由で転送・自動マージ
  - **テキスト貼り付け（TSV）**：複数ページを連続貼り付けしても重複ヘッダーを自動スキップ
- **厳格なバリデーションと年補完**
  - 週次データ（URL の `weekly` や `前週比` 列）・金額列（`売り残(額)` / `買い残(額)`）欠損の自動エラーガード
  - `MM/DD` 形式の年またぎ（`01月 → 12月`）自動補完および日付キー（`YYYY-MM-DD`）での重複排除マージ
- **指標算出と異常値ガード**
  - 買残／売残 平均建値、買方／売方 含み損益率、前営業日比増減
  - 異常値ガード（増減株数 0・総株数の 0.1% 未満・0円以下・終値 ±50% 外を除外）付き推定増減単価
- **インタラクティブ可視化＆自動診断**
  - 買残・売残平均建値と終値（表示 ON/OFF 切替付）のメイングラフ（Recharts）
  - 3タブ切替サブグラフ（含み損益率 / 信用残株数・信用倍率2軸 / 日次増減株数）
  - ルールベース需給・建値自動診断パネル（AI API 不要）
  - ヘッダー固定・ソート対応の日次データ表＆ **UTF-8 BOM 付き CSV 出力**

---

## 技術スタック

- React 18 / TypeScript / Vite
- Tailwind CSS（ダークモード固定）
- Recharts
- Vitest（コアロジック単体テスト）
- `localStorage` 永続化（保存キー：`margin_lens_stocks_v1`）

---

## ローカル開発コマンド

```bash
# 依存パッケージのインストール
npm install

# 開発サーバー起動
npm run dev

# コアロジック単体テストの実行
npm test

# 型チェック＋プロダクションビルド
npm run build
```

---

## 配布用ブックマークレット（URL差し替え手順あり）

以下の JavaScript コードをブラウザのブックマーク URL に登録して使用します。

> **【重要】URL差し替え箇所**
> コード内の **`https://YOUR_DEPLOYED_APP_URL`** を、実際にデプロイした MarginLens の URL（例：`https://username.github.io/margin-lens` や `https://margin-lens.vercel.app`）に書き換えてからブックマークに登録してください（末尾のスラッシュ `/` は不要です）。

### 読みやすい版（確認・編集用）

```javascript
javascript:(() => {
  const url = location.href;
  if (url.includes('weekly')) {
    alert('エラー：週次データには対応していません。「日次」タブを開いて実行してください。');
    return;
  }
  const table = [...document.querySelectorAll('table')].find(t =>
    t.innerText.includes('売り残') && t.innerText.includes('買い残') && t.innerText.includes('信用')
  );
  if (!table) {
    alert('エラー：信用残テーブルが見つかりません。株探の「時系列 → 信用残 → 日次」ページで実行してください。');
    return;
  }
  const tableText = table.innerText;
  if (tableText.includes('前週比')) {
    alert('エラー：週次データ（前週比）には対応していません。「日次」タブを開いて実行してください。');
    return;
  }
  const trs = [...table.querySelectorAll('tr')];
  const allRows = trs
    .map(tr => [...tr.querySelectorAll('th,td')].map(c => c.innerText.replace(/\s+/g, '').trim()))
    .filter(r => r.length > 0);
  const headers = allRows[0];
  const rows = allRows.slice(1);
  const headerCells = allRows.slice(0, 2).flat();
  const hasAmt =
    (headerCells.some(h => h.includes('売り残(額)')) && headerCells.some(h => h.includes('買い残(額)'))) ||
    headerCells.some(h => h.includes('金額'));
  if (!hasAmt) {
    alert('エラー：金額データ（売り残(額)・買い残(額) / 金額）が含まれていないため取り込めません。日次ページか確認してください。');
    return;
  }
  const payload = { sourceUrl: url, pageTitle: document.title, headers, rows };
  const encoded = encodeURIComponent(JSON.stringify(payload));
  // ▼ 下記の https://YOUR_DEPLOYED_APP_URL をご自身のデプロイ先URLに差し替えてください（同一タブ margin_lens_tab を再利用）
  window.open('https://YOUR_DEPLOYED_APP_URL/#import=' + encoded, 'margin_lens_tab');
})();
```

### 1行コピー用（ブックマーク登録用）

```text
javascript:(()=>{const u=location.href;if(u.includes('weekly')){alert('エラー：週次データには対応していません。「日次」タブを開いて実行してください。');return;}const t=[...document.querySelectorAll('table')].find(t=>t.innerText.includes('売り残')&&t.innerText.includes('買い残')&&t.innerText.includes('信用'));if(!t){alert('エラー：信用残テーブルが見つかりません。株探の「時系列 → 信用残 → 日次」ページで実行してください。');return;}if(t.innerText.includes('前週比')){alert('エラー：週次データ（前週比）には対応していません。「日次」タブを開いて実行してください。');return;}const r=[...t.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\s+/g,'').trim())).filter(r=>r.length>0);const h=r[0],d=r.slice(1),hc=r.slice(0,2).flat();const ok=(hc.some(x=>x.includes('売り残(額)'))&&hc.some(x=>x.includes('買い残(額)')))||hc.some(x=>x.includes('金額'));if(!ok){alert('エラー：金額データ（売り残(額)・買い残(額) / 金額）が含まれていないため取り込めません。日次ページか確認してください。');return;}const p={sourceUrl:u,pageTitle:document.title,headers:h,rows:d};window.open('https://YOUR_DEPLOYED_APP_URL/#import='+encodeURIComponent(JSON.stringify(p)),'margin_lens_tab');})();
```

### 使い方

1. ブラウザのブックマークバー等で新規ブックマークを作成し、名前に `MarginLens取り込み`、URL欄に上記コード（`https://YOUR_DEPLOYED_APP_URL` を差し替えたもの）を貼り付けて保存します。
2. 株探で任意の銘柄の **「時系列 → 信用残 → 日次」** ページを開きます（PC版・スマホ版どちらでも可）。
3. 保存したブックマークを実行すると、同じ `MarginLens` タブを再利用して開き、自動的にデータを取り込み・保存します。

---

## Google ドライブ自動同期＆画面遷移なし連続取り込み（GAS 連携）

PC とスマホでデータを自動共通化し、複数銘柄をタブ遷移なしで連続取り込みしたい場合は、`gas/Code.gs` をご自身の Google Apps Script（GAS）として公開します。

1. アプリ画面右上の **「ドライブ同期」** ボタンを開き、「合言葉」をランダム生成した状態で **「GAS コードをコピー」** をクリックします（`gas/Code.gs` に合言葉が自動反映されます）。
2. [Google Apps Script](https://script.google.com/) で新しいプロジェクトを作成して貼り付け・保存し、「デプロイ → 新しいデプロイ → ウェブアプリ（実行：**自分** / アクセス：**全員**）」で公開します。
3. 発行されたウェブアプリ URL をアプリの「ドライブ同期」画面に貼り付けて **「保存して今すぐ同期」** を実行します（保存先：`マイドライブ/ForMyTool/MarginLens/margin-lens-data.json`）。
4. スマホ側には **「スマホ引き継ぎリンクをコピー」** で生成した URL を送って開くだけで、同じ同期設定と全銘柄データが即時反映されます。
5. 連携後は、ヘッダーの **「ブックマークレット」** 画面から **「画面遷移なし版（ドライブ直接送信）」** のコードをコピーして登録すると、株探ページ上から画面遷移せずに連続取り込みでき、ダッシュボード上の **「株探巡回リンク」** と合わせて効率よく巡回できます。

### 毎営業日 19時頃の自動更新タイマー（GAS トリガー）

GAS の時間主導型トリガーを使うと、PC やスマホを開いていなくても毎営業日の 19 時台に全銘柄の日次信用残を自動更新できます。

1. Google Apps Script の左メニュー **「トリガー（時計アイコン）」→「トリガーを追加」** を開きます。
2. 実行する関数：`scheduledDailyMarginUpdate` / イベントソース：**時間主導型** / タイプ：**日付ベースのタイマー** / 時刻：**午後 7 時〜8 時** に設定して保存します。
3. 土日（週末）は自動でスキップされ、最終実行結果は MarginLens の **「一括自動更新」** モーダル上で確認できます。

---

## AI 銘柄分析機能（ハイブリッド：GAS＋Gemini API / 外部 AI 連携）

表示中の銘柄の日次信用需給データと Web の最新情報（ニュース・決算・材料）を掛け合わせて分析します。

* **アプリ内自動分析（GAS ＋ Gemini API + Google 検索グラウンディング）**
  1. [Google AI Studio](https://aistudio.google.com/apikey) で Gemini API キーを発行します。
  2. ご自身の Google Apps Script プロジェクトの **「プロジェクトの設定（歯車）」→「スクリプト プロパティ」** に `GEMINI_API_KEY` を登録して保存します（`GEMINI_MODEL` にカンマ区切りで複数指定すると 503/429 時に自動リトライ＆フォールバックします。既定：`gemini-4-hydrogen,gemini-3.8-flash,gemini-3.5-flash-lite`）。
  3. 最新の `gas/Code.gs` を貼り付けて保存し、**「デプロイ → デプロイを管理 → 新バージョンでデプロイ」** を実行します。
  4. アプリの「AI分析」または自動診断パネル内の **「AI 銘柄分析」** ボタンから、Web 検索付きの分析レポートと参照ソースリンクをアプリ内で直接表示できます。
* **外部 AI チャット連携（API キー不要）**
  * モーダル内の **「プロンプトをコピー」** や **「Gemini / ChatGPT / Perplexity で開く」** ボタンを使うと、対象銘柄の信用需給データと Web 検索指示を最適化したプロンプトを自動コピーし、普段お使いの外部 AI で深掘り分析を行えます。

---

## デプロイ手順

本アプリは完全な静的サイト（SPA）としてビルドされるため、GitHub Pages または Vercel の無料枠でそのまま公開できます（`vite.config.ts` には `base: './'` を設定済みです）。

### 方法A：GitHub Pages へデプロイ

1. GitHub 上にリポジトリを作成し、本プロジェクトをプッシュします。
2. リポジトリ内に `.github/workflows/deploy.yml` を以下の内容で作成します：

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

3. GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に変更します。
4. `main` ブランチへプッシュすると自動ビルド・公開され、`https://<ユーザー名>.github.io/<リポジトリ名>` でアクセス可能になります。

### 方法B：Vercel へデプロイ

#### Web UI（Git連携）を使う場合
1. GitHub にリポジトリをプッシュします。
2. [Vercel](https://vercel.com/) にログインし、**Add New... → Project** から該当リポジトリを選択します。
3. フレームワークプリセットとして **Vite** が自動検出されます（Build Command: `npm run build`、Output Directory: `dist`）。
4. **Deploy** をクリックすると、`https://<プロジェクト名>.vercel.app` に公開されます。

#### Vercel CLI を使う場合
```bash
npm install -g vercel
vercel
# 初回質問に回答後、本番デプロイする場合：
vercel --prod
```
