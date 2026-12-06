import type { DailyMarginRecord, ImportPayload, ParsedImportResult } from '../types/margin';

/**
 * 株探データ取り込み時のバリデーション・パースエラー
 */
export class MarginParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarginParseError';
  }
}

interface HeaderIndices {
  date: number;
  close: number;
  ratio: number;
  sellShares: number;
  sellAmt: number;
  buyShares: number;
  buyAmt: number;
}

const REQUIRED_COLUMNS: Array<{
  key: keyof HeaderIndices;
  label: string;
  patterns: string[];
}> = [
  { key: 'date', label: '日付', patterns: ['日付'] },
  { key: 'close', label: '終値', patterns: ['終値'] },
  { key: 'ratio', label: '信用倍率', patterns: ['信用倍率'] },
  { key: 'sellShares', label: '売り残(株)', patterns: ['売り残(株)'] },
  { key: 'sellAmt', label: '売り残(額)', patterns: ['売り残(額)'] },
  { key: 'buyShares', label: '買い残(株)', patterns: ['買い残(株)'] },
  { key: 'buyAmt', label: '買い残(額)', patterns: ['買い残(額)'] },
];

/**
 * ヘッダー文字列を比較用に正規化する（全角括弧・空白・改行を統一）
 */
function normalizeHeaderText(header: string): string {
  return header
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .trim();
}

/**
 * カンマ・単位・空白を除去して数値へ変換する。欠損値（'-', '—', 空文字など）は null を返す。
 */
export function cleanNumber(raw: string | undefined | null): number | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw
    .replace(/[\s\u3000]/g, '')
    .replace(/,/g, '')
    .replace(/株/g, '')
    .replace(/%/g, '')
    .replace(/円/g, '');

  if (
    trimmed === '' ||
    trimmed === '-' ||
    trimmed === '—' ||
    trimmed === '－' ||
    trimmed === '--' ||
    trimmed === '―'
  ) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
}

/**
 * pageTitle と sourceUrl から銘柄コード（4桁英数字）と銘柄名を抽出する
 */
export function extractStockInfo(
  pageTitle: string,
  sourceUrl: string
): { code: string; name: string } {
  const title = (pageTitle || '').trim();
  const url = (sourceUrl || '').trim();

  // タイトル内の【9984】や (9984) / （9984）を優先して探索
  let code = '';
  let name = '';

  const bracketMatch = title.match(/^(.*?)【([0-9A-Za-z]{4})】/);
  if (bracketMatch) {
    name = bracketMatch[1].trim();
    code = bracketMatch[2].toUpperCase();
  } else {
    const parenMatch = title.match(/^(.*?)[(（]([0-9A-Za-z]{4})[)）]/);
    if (parenMatch) {
      name = parenMatch[1].trim();
      code = parenMatch[2].toUpperCase();
    }
  }

  if (!code) {
    const urlMatch =
      url.match(/\/stocks\/([0-9A-Za-z]{4})(?:[/?#]|$)/i) ??
      url.match(/[?&]code=([0-9A-Za-z]{4})(?:[&#]|$)/i);
    if (urlMatch) {
      code = urlMatch[1].toUpperCase();
    }
  }

  if (!code) {
    throw new MarginParseError(
      '銘柄コード（4桁英数字）をページ情報から抽出できませんでした。テキスト貼り付け入力をご利用ください。'
    );
  }

  // 銘柄名に前置きや記号が残っていれば最低限トリムし、空なら銘柄コードを採用
  const cleanedName = name.replace(/[-|｜:：]+$/, '').trim() || code;
  return { code, name: cleanedName };
}

/**
 * ヘッダー行およびソースURLから日次データ妥当性・必須列インデックスを解決する
 */
export function resolveHeaderIndices(headers: string[], sourceUrl = ''): HeaderIndices {
  if (sourceUrl.toLowerCase().includes('weekly')) {
    throw new MarginParseError(
      'エラー：週次データURLが検出されました。日次信用残データ専用のため取り込めません。'
    );
  }

  const normalizedHeaders = headers.map(normalizeHeaderText);

  if (normalizedHeaders.some((h) => h.includes('前週比'))) {
    throw new MarginParseError(
      'エラー：週次データ（前週比列）が検出されました。株探の「日次」タブのデータを指定してください。'
    );
  }

  const missingLabels: string[] = [];
  const indices: Partial<HeaderIndices> = {};

  for (const col of REQUIRED_COLUMNS) {
    const idx = normalizedHeaders.findIndex((h) =>
      col.patterns.some((pattern) => h.includes(pattern))
    );
    if (idx === -1) {
      missingLabels.push(col.label);
    } else {
      indices[col.key] = idx;
    }
  }

  if (missingLabels.length > 0) {
    const hasAmtMissing =
      missingLabels.includes('売り残(額)') || missingLabels.includes('買い残(額)');
    const detail = hasAmtMissing
      ? '金額列（売り残(額)・買い残(額)）が欠損しているため平均建値を算出できません。株探の「日次」データか確認してください。'
      : '株探の日次信用残テーブルの形式と一致しません。';
    throw new MarginParseError(
      `エラー：必須列が不足しています（${missingLabels.join('、')}）。${detail}`
    );
  }

  return indices as HeaderIndices;
}

/**
 * 日付文字列配列（降順＝新しい順を想定）に対して YYYY を補完し、
 * YYYY-MM-DD と MM/DD を返す
 */
export function completeYears(
  rawDates: string[],
  referenceDate: Date = new Date()
): Array<{ date: string; displayDate: string }> {
  const baseYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth() + 1;

  let rollingYear = baseYear;
  let prevMonth: number | null = null;

  return rawDates.map((raw) => {
    const cleaned = raw.trim().replace(/\s+/g, '');

    // すでに YYYY/MM/DD または YYYY-MM-DD の場合はそのまま正規化
    const fullMatch = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (fullMatch) {
      const y = Number(fullMatch[1]);
      const m = Number(fullMatch[2]);
      const d = Number(fullMatch[3]);
      if (m < 1 || m > 12 || d < 1 || d > 31) {
        throw new MarginParseError(`不正な日付形式が含まれています: ${raw}`);
      }
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      rollingYear = y;
      prevMonth = m;
      return {
        date: `${y}-${mm}-${dd}`,
        displayDate: `${mm}/${dd}`,
      };
    }

    // YY/MM/DD または YY-MM-DD 形式（例: PC版株探 "26/12/03"）
    const shortYearMatch = cleaned.match(/^(\d{2})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (shortYearMatch) {
      const yy = Number(shortYearMatch[1]);
      const m = Number(shortYearMatch[2]);
      const d = Number(shortYearMatch[3]);
      if (m < 1 || m > 12 || d < 1 || d > 31) {
        throw new MarginParseError(`不正な日付形式が含まれています: ${raw}`);
      }
      const y = yy >= 70 ? 1900 + yy : 2000 + yy;
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      rollingYear = y;
      prevMonth = m;
      return {
        date: `${y}-${mm}-${dd}`,
        displayDate: `${mm}/${dd}`,
      };
    }

    // MM/DD または MM-DD 形式
    const mdMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})$/);
    if (!mdMatch) {
      throw new MarginParseError(`不正な日付形式が含まれています: ${raw}`);
    }

    const month = Number(mdMatch[1]);
    const day = Number(mdMatch[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      throw new MarginParseError(`不正な日付が含まれています: ${raw}`);
    }

    if (prevMonth === null) {
      // 先頭行（最新日）の月が現在月より大きい場合は前年から開始
      if (month > currentMonth) {
        rollingYear = baseYear - 1;
      }
    } else if (prevMonth < month) {
      // 降順走査で前の行の月 < 現在の行の月（例: 01/05 → 12/30）なら年を1つ戻す
      rollingYear -= 1;
    }

    prevMonth = month;

    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return {
      date: `${rollingYear}-${mm}-${dd}`,
      displayDate: `${mm}/${dd}`,
    };
  });
}

function isDateLike(value: string): boolean {
  const v = value.trim();
  return (
    /^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(v) ||
    /^\d{2}[/-]\d{1,2}[/-]\d{1,2}$/.test(v) ||
    /^\d{1,2}[/-]\d{1,2}$/.test(v)
  );
}

const SUB_HEADER_KEYWORDS = [
  '株数',
  '金額',
  '前日比',
  '前週比',
  '前日比率',
  '増減',
  '株',
  '額',
];

/**
 * PC版株探テーブルの2段目サブヘッダー行（例: ["株数", "金額", "株数", "金額"]）か判定する
 */
function isSubHeaderRow(cells: string[]): boolean {
  const nonEmpty = cells
    .map((c) => normalizeHeaderText(c))
    .filter((c) => c.length > 0);
  if (nonEmpty.length < 2) {
    return false;
  }
  if (
    nonEmpty.some(
      (c) =>
        c.includes('日付') ||
        c.includes('売り残') ||
        c.includes('買い残') ||
        isDateLike(c)
    )
  ) {
    return false;
  }
  return nonEmpty.every((c) =>
    SUB_HEADER_KEYWORDS.some((kw) => c === kw || c.includes(kw))
  );
}

/**
 * 2段ヘッダー（1段目: 売り残/買い残, 2段目: 株数/金額 等）を1段のヘッダー配列へ展開する
 */
function expandTwoRowHeaders(mainHeaders: string[], subHeaders: string[]): string[] {
  const normalizedMain = mainHeaders.map(normalizeHeaderText).filter((h) => h.length > 0);
  const normalizedSub = subHeaders.map(normalizeHeaderText).filter((h) => h.length > 0);

  const isGroupParent = (h: string): boolean =>
    (h === '売り残' || h === '買い残') ||
    ((h.includes('売り残') || h.includes('買い残')) &&
      !h.includes('株') &&
      !h.includes('額'));

  const groupCount = normalizedMain.filter(isGroupParent).length;
  if (groupCount === 0 || normalizedSub.length < groupCount) {
    return normalizedMain;
  }

  const perGroup = Math.floor(normalizedSub.length / groupCount);
  const expanded: string[] = [];
  let subOffset = 0;

  for (const h of normalizedMain) {
    if (!isGroupParent(h)) {
      expanded.push(h);
      continue;
    }

    const parent = h.includes('売り残') ? '売り残' : '買い残';
    for (let i = 0; i < perGroup; i += 1) {
      const sub = normalizedSub[subOffset] ?? '';
      subOffset += 1;
      if (sub.includes('株')) {
        expanded.push(`${parent}(株)`);
      } else if (sub.includes('金額') || sub.includes('額')) {
        expanded.push(`${parent}(額)`);
      } else {
        expanded.push(`${parent}(${sub})`);
      }
    }
  }

  return expanded;
}

/**
 * ヘッダーと行配列から DailyMarginRecord[] を構築する
 */
export function parseRowsToRecords(
  headers: string[],
  rows: string[][],
  options: { sourceUrl?: string; referenceDate?: Date } = {}
): DailyMarginRecord[] {
  let effectiveHeaders = headers.map(normalizeHeaderText);
  let effectiveRows = rows;

  // 2段ヘッダーのまま渡された場合のフォールバック展開
  const hasGroupParent = effectiveHeaders.some(
    (h) => (h === '売り残' || h === '買い残')
  );
  if (hasGroupParent && effectiveRows.length > 0 && isSubHeaderRow(effectiveRows[0])) {
    effectiveHeaders = expandTwoRowHeaders(effectiveHeaders, effectiveRows[0]);
    effectiveRows = effectiveRows.slice(1);
  }

  const idx = resolveHeaderIndices(effectiveHeaders, options.sourceUrl);

  interface RawParsedRow {
    rawDate: string;
    close: number;
    ratio: number;
    sellShares: number;
    sellAmt: number;
    buyShares: number;
    buyAmt: number;
  }

  const rawRows: RawParsedRow[] = [];

  for (const row of effectiveRows) {
    if (!row || row.length === 0) {
      continue;
    }

    const dateCell = (row[idx.date] ?? '').trim();
    // 複数ページ貼り付け時の途中重複ヘッダー行や見出し行をスキップ
    if (!dateCell || dateCell.includes('日付')) {
      continue;
    }
    if (!isDateLike(dateCell)) {
      continue;
    }

    const close = cleanNumber(row[idx.close]) ?? 0;
    const ratio = cleanNumber(row[idx.ratio]) ?? 0;
    const sellShares = cleanNumber(row[idx.sellShares]) ?? 0;
    const sellAmt = cleanNumber(row[idx.sellAmt]) ?? 0;
    const buyShares = cleanNumber(row[idx.buyShares]) ?? 0;
    const buyAmt = cleanNumber(row[idx.buyAmt]) ?? 0;

    rawRows.push({
      rawDate: dateCell,
      close,
      ratio,
      sellShares,
      sellAmt,
      buyShares,
      buyAmt,
    });
  }

  if (rawRows.length === 0) {
    throw new MarginParseError(
      '取り込み可能なデータ行が見つかりませんでした。株探の日次信用残テーブルのデータか確認してください。'
    );
  }

  const completedDates = completeYears(
    rawRows.map((r) => r.rawDate),
    options.referenceDate
  );

  return rawRows.map((r, i) => ({
    date: completedDates[i].date,
    displayDate: completedDates[i].displayDate,
    close: r.close,
    ratio: r.ratio,
    sellShares: r.sellShares,
    sellAmt: r.sellAmt,
    buyShares: r.buyShares,
    buyAmt: r.buyAmt,
  }));
}

/**
 * ImportPayload オブジェクトをパースし、銘柄情報とレコード配列を返す
 */
export function parseImportPayload(
  payload: ImportPayload,
  referenceDate?: Date
): ParsedImportResult {
  if (!payload || !Array.isArray(payload.headers) || !Array.isArray(payload.rows)) {
    throw new MarginParseError('取り込みデータの形式が不正です（headers/rows が不足しています）。');
  }

  const { code, name } = extractStockInfo(payload.pageTitle, payload.sourceUrl);
  const records = parseRowsToRecords(payload.headers, payload.rows, {
    sourceUrl: payload.sourceUrl,
    referenceDate,
  });

  return {
    code,
    name,
    sourceUrl: payload.sourceUrl ? payload.sourceUrl.trim() : undefined,
    records,
  };
}

/**
 * UTF-8 対応の Base64 デコード
 */
function decodeBase64Utf8(base64: string): string {
  const normalized = base64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');

  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * URLハッシュ（#import=...）をデコード・パースする。
 * #import= で始まらない場合は null を返す。
 */
export function parseHashImport(
  hash: string,
  referenceDate?: Date
): ParsedImportResult | null {
  const trimmed = (hash || '').trim();
  if (!trimmed.startsWith('#import=')) {
    return null;
  }

  const rawToken = trimmed.slice('#import='.length);
  if (!rawToken) {
    throw new MarginParseError('URLハッシュ内の取り込みデータが空です。');
  }

  let parsedJson: unknown = null;

  // 1) URIエンコードされた JSON を試行
  try {
    const decoded = decodeURIComponent(rawToken);
    parsedJson = JSON.parse(decoded);
  } catch {
    // 2) Base64 エンコードされた JSON を試行（URIエンコード併用も考慮）
    try {
      const candidate = rawToken.includes('%') ? decodeURIComponent(rawToken) : rawToken;
      const jsonStr = decodeBase64Utf8(candidate);
      parsedJson = JSON.parse(jsonStr);
    } catch {
      throw new MarginParseError(
        'URLハッシュ内のJSONデータを解析できませんでした。ブックマークレットを再実行してください。'
      );
    }
  }

  return parseImportPayload(parsedJson as ImportPayload, referenceDate);
}

/**
 * URLハッシュ（#sync=...）から Google ドライブ同期設定（gasUrl, token）を解析する。
 * #sync= で始まらない場合は null を返す。
 */
export function parseHashSyncConfig(
  hash: string
): { gasUrl: string; token: string } | null {
  const trimmed = (hash || '').trim();
  if (!trimmed.startsWith('#sync=')) {
    return null;
  }

  const rawToken = trimmed.slice('#sync='.length);
  if (!rawToken) {
    throw new MarginParseError('同期設定リンクのデータが空です。');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(rawToken));
  } catch {
    throw new MarginParseError('同期設定リンクを解析できませんでした。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new MarginParseError('同期設定リンクの形式が不正です。');
  }

  const obj = parsed as { gasUrl?: unknown; token?: unknown };
  const gasUrl = typeof obj.gasUrl === 'string' ? obj.gasUrl.trim() : '';
  const token = typeof obj.token === 'string' ? obj.token.trim() : '';

  if (!gasUrl || !/^https:\/\/script\.google\.com\//i.test(gasUrl)) {
    throw new MarginParseError('同期設定リンク内の GAS ウェブアプリURLが不正です。');
  }
  if (!token) {
    throw new MarginParseError('同期設定リンク内の合言葉が空です。');
  }

  return { gasUrl, token };
}

/**
 * テキスト貼り付け（TSV / 複数スペース区切り）をパースする
 */
export function parsePastedText(
  text: string,
  codeInput: string,
  nameInput?: string,
  referenceDate?: Date
): ParsedImportResult {
  const code = codeInput.trim().toUpperCase();
  if (!/^[0-9A-Za-z]{4}$/.test(code)) {
    throw new MarginParseError('銘柄コードは4桁の英数字で入力してください（例: 9984）。');
  }

  // ダブルクォート内のセル内改行（例: "前日\n比率"）を正規化
  const normalizedText = text.replace(/"([^"]*)"/g, (_match, inner: string) =>
    inner.replace(/\r?\n/g, '')
  );

  const lines = normalizedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    throw new MarginParseError(
      'ヘッダー行と1行以上のデータ行を含む表テキストを貼り付けてください。'
    );
  }

  const splitLine = (line: string): string[] => {
    if (line.includes('\t')) {
      return line.split('\t').map((cell) => cell.trim());
    }
    return line.split(/\s{2,}/).map((cell) => cell.trim());
  };

  const splitLines = lines.map(splitLine);
  const headerIndex = splitLines.findIndex((cells) =>
    cells.some((c) => normalizeHeaderText(c).includes('日付'))
  );

  if (headerIndex === -1) {
    throw new MarginParseError(
      'ヘッダー行（「日付」「終値」「売り残(株)」等を含む行）が見つかりませんでした。表のヘッダーを含めてコピーしてください。'
    );
  }

  // PC版株探コピペで発生する「セル内改行の分割」と「2段ヘッダー」を結合・展開する
  const mainHeaders = [...splitLines[headerIndex]];
  let subHeaders: string[] | null = null;
  let dataStartIndex = headerIndex + 1;

  for (let i = headerIndex + 1; i < splitLines.length; i += 1) {
    const cells = splitLines[i];
    const firstCell = (cells[0] ?? '').trim();

    if (isDateLike(firstCell)) {
      dataStartIndex = i;
      break;
    }

    if (isSubHeaderRow(cells)) {
      subHeaders = cells;
      dataStartIndex = i + 1;
      break;
    }

    // セル内改行により先頭セルが直前の末尾ヘッダーの続きになっている行を結合
    if (mainHeaders.length > 0) {
      mainHeaders[mainHeaders.length - 1] = `${mainHeaders[mainHeaders.length - 1]}${firstCell}`;
      for (let j = 1; j < cells.length; j += 1) {
        if (cells[j]) {
          mainHeaders.push(cells[j]);
        }
      }
    }
    dataStartIndex = i + 1;
  }

  const headers = subHeaders
    ? expandTwoRowHeaders(mainHeaders, subHeaders)
    : mainHeaders;
  const rows = splitLines.slice(dataStartIndex);
  const records = parseRowsToRecords(headers, rows, { referenceDate });

  const name = (nameInput || '').trim() || code;
  return { code, name, records };
}
