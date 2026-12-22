/**
 * MarginLens — Google ドライブ連携用 Google Apps Script (GAS)
 *
 * 【セットアップ手順】
 * 1. https://script.google.com/ で「新しいプロジェクト」を作成し、このコード全体を貼り付けます。
 * 2. 下の API_TOKEN を推測されにくい任意の合言葉に書き換えます。
 * 3. 右上「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」を選択します。
 * 4. 次のユーザーとして実行：「自分」／ アクセスできるユーザー：「全員」に設定してデプロイします。
 * 5. 表示されたウェブアプリURLと合言葉を、MarginLens の「ドライブ同期」画面に登録します。
 */

// ▼ ご自身だけの合言葉（トークン）に書き換えてください
const API_TOKEN = 'CHANGE_THIS_TO_YOUR_SECRET_TOKEN';

// Google ドライブ上の保存フォルダ名とファイル名（マイドライブ/ForMyTool/MarginLens/margin-lens-data.json）
const PARENT_FOLDER_NAME = 'ForMyTool';
const FOLDER_NAME = 'MarginLens';
const DATA_FILE_NAME = 'margin-lens-data.json';

// AI 銘柄分析用 Gemini API 設定（APIキーは「プロジェクトの設定 → スクリプト プロパティ」の GEMINI_API_KEY に設定推奨）
// GEMINI_MODEL はカンマ区切りで複数指定でき、503/429時に自動で次の候補へフォールバックします
// GEMINI_THINKING_LEVEL（既定: low）で Gemini 4 系の思考時間を短縮できます
const DEFAULT_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
];
const DEFAULT_GEMINI_THINKING_LEVEL = 'low';
const GEMINI_API_KEY_FALLBACK = '';

/**
 * JSONレスポンスを生成するヘルパー
 */
function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * トークン検証
 */
function isValidToken(token) {
  if (!API_TOKEN || API_TOKEN === 'CHANGE_THIS_TO_YOUR_SECRET_TOKEN') {
    return false;
  }
  return String(token || '').trim() === API_TOKEN;
}

/**
 * 親フォルダ（マイドライブ/ForMyTool）を取得または新規作成する
 */
function getOrCreateParentFolder() {
  const rootFolders = DriveApp.getRootFolder().getFoldersByName(PARENT_FOLDER_NAME);
  if (rootFolders.hasNext()) {
    return rootFolders.next();
  }
  const anyFolders = DriveApp.getFoldersByName(PARENT_FOLDER_NAME);
  if (anyFolders.hasNext()) {
    return anyFolders.next();
  }
  return DriveApp.getRootFolder().createFolder(PARENT_FOLDER_NAME);
}

/**
 * 保存フォルダ（マイドライブ/ForMyTool/MarginLens）を取得または新規作成する
 */
function getOrCreateFolder() {
  const parentFolder = getOrCreateParentFolder();
  const folders = parentFolder.getFoldersByName(FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return parentFolder.createFolder(FOLDER_NAME);
}

/**
 * 保存JSONファイルを取得または初期作成する
 */
function getOrCreateDataFile() {
  const folder = getOrCreateFolder();
  const files = folder.getFilesByName(DATA_FILE_NAME);
  if (files.hasNext()) {
    return files.next();
  }
  return folder.createFile(DATA_FILE_NAME, '{}', MimeType.PLAIN_TEXT);
}

/**
 * Google ドライブから保存済みストレージを読み込む
 */
function readStorageFromDrive() {
  const file = getOrCreateDataFile();
  const text = file.getBlob().getDataAsString('UTF-8');
  if (!text || !text.trim()) {
    return {};
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed;
  } catch (e) {
    return {};
  }
}

/**
 * Google ドライブへストレージを書き込む
 */
function writeStorageToDrive(storage) {
  const file = getOrCreateDataFile();
  file.setContent(JSON.stringify(storage, null, 2));
}

/**
 * GET リクエストハンドラ（接続テスト・データ取得）
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (API_TOKEN === 'CHANGE_THIS_TO_YOUR_SECRET_TOKEN') {
      return createJsonResponse({
        ok: false,
        error: 'GAS 側の API_TOKEN が初期値のままです。Code.gs の API_TOKEN を変更して再デプロイしてください。',
      });
    }
    if (!isValidToken(params.token)) {
      return createJsonResponse({
        ok: false,
        error: '認証エラー：合言葉が一致しません。',
      });
    }

    const action = params.action || 'get';
    if (action === 'ping') {
      return createJsonResponse({
        ok: true,
        message: '接続成功',
      });
    }

    const storage = readStorageFromDrive();
    return createJsonResponse({
      ok: true,
      storage: storage,
      lastScheduledUpdate: getLastScheduledUpdateServer(),
    });
  } catch (err) {
    return createJsonResponse({
      ok: false,
      error: err && err.message ? err.message : 'GET処理中にエラーが発生しました。',
    });
  }
}

/**
 * POST リクエストハンドラ（双方向マージ同期・削除・ブックマークレット直接取り込み・AI分析）
 */
function doPost(e) {
  let lock = null;
  try {
    if (API_TOKEN === 'CHANGE_THIS_TO_YOUR_SECRET_TOKEN') {
      return createJsonResponse({
        ok: false,
        error: 'GAS 側の API_TOKEN が初期値のままです。Code.gs の API_TOKEN を変更して再デプロイしてください。',
      });
    }

    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(rawBody);

    if (!isValidToken(body.token)) {
      return createJsonResponse({
        ok: false,
        error: '認証エラー：合言葉が一致しません。',
      });
    }

    const action = body.action;

    // AI 分析はドライブ書き込みを行わないためロックを取得せず即実行する
    if (action === 'ai_analyze') {
      return createJsonResponse(handleAiAnalyzeServer(body));
    }

    // 株探 HTML 取得はネットワーク待ちが長いためロック外で実行し、書き込み時のみ短時間ロックする
    if (action === 'fetch_kabutan') {
      return createJsonResponse(handleFetchKabutanServer(body));
    }

    lock = LockService.getScriptLock();
    lock.waitLock(15000);

    const remoteStorage = readStorageFromDrive();

    if (action === 'sync') {
      const clientStorage =
        body.storage && typeof body.storage === 'object' && !Array.isArray(body.storage)
          ? body.storage
          : {};
      const merged = mergeAppStoragesServer(clientStorage, remoteStorage);
      writeStorageToDrive(merged);
      return createJsonResponse({
        ok: true,
        storage: merged,
        lastScheduledUpdate: getLastScheduledUpdateServer(),
      });
    }

    if (action === 'delete') {
      const targetCodes = [];
      if (Array.isArray(body.codes)) {
        body.codes.forEach(function (c) {
          const normalized = String(c || '').trim().toUpperCase();
          if (normalized) targetCodes.push(normalized);
        });
      }
      if (body.code) {
        const single = String(body.code).trim().toUpperCase();
        if (single && targetCodes.indexOf(single) === -1) {
          targetCodes.push(single);
        }
      }
      if (targetCodes.length === 0) {
        return createJsonResponse({ ok: false, error: '削除対象の銘柄コードが指定されていません。' });
      }
      targetCodes.forEach(function (code) {
        delete remoteStorage[code];
      });
      writeStorageToDrive(remoteStorage);
      return createJsonResponse({
        ok: true,
        storage: remoteStorage,
      });
    }

    if (action === 'import_raw') {
      const payload = body.payload;
      const parsed = parseImportPayloadServer(payload);
      const mergeResult = mergeStockRecordsServer(remoteStorage[parsed.code], parsed);
      remoteStorage[parsed.code] = mergeResult.store;
      writeStorageToDrive(remoteStorage);

      return createJsonResponse({
        ok: true,
        code: mergeResult.store.code,
        name: mergeResult.store.name,
        totalImported: mergeResult.totalImported,
        addedCount: mergeResult.addedCount,
        updatedCount: mergeResult.updatedCount,
      });
    }

    return createJsonResponse({
      ok: false,
      error: '未知の action が指定されました: ' + String(action),
    });
  } catch (err) {
    return createJsonResponse({
      ok: false,
      error: err && err.message ? err.message : 'POST処理中にエラーが発生しました。',
    });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (ignore) {
        // ロック未取得時の解放エラーは無視
      }
    }
  }
}

/* ============================================================================
 * 以下、同期マージおよびブックマークレット直接取り込み用のサーバー側ヘルパー
 * ============================================================================ */

function mergeStockStorePairServer(localStore, remoteStore) {
  const localUpdated = localStore.updatedAt || '';
  const remoteUpdated = remoteStore.updatedAt || '';
  const localNewer = localUpdated >= remoteUpdated;

  const mergedRecords = {};
  const older = localNewer ? remoteStore.records || {} : localStore.records || {};
  const newer = localNewer ? localStore.records || {} : remoteStore.records || {};

  Object.keys(older).forEach(function (date) {
    mergedRecords[date] = older[date];
  });
  Object.keys(newer).forEach(function (date) {
    mergedRecords[date] = newer[date];
  });

  const code = localStore.code || remoteStore.code;
  const primaryName = localNewer ? localStore.name : remoteStore.name;
  const fallbackName = localNewer ? remoteStore.name : localStore.name;
  const resolvedName =
    primaryName && primaryName !== code
      ? primaryName
      : fallbackName && fallbackName !== code
        ? fallbackName
        : primaryName || fallbackName || code;

  const sourceUrl = localNewer
    ? localStore.sourceUrl || remoteStore.sourceUrl
    : remoteStore.sourceUrl || localStore.sourceUrl;

  const merged = {
    code: code,
    name: resolvedName,
    updatedAt: localNewer ? localUpdated : remoteUpdated,
    records: mergedRecords,
  };
  if (sourceUrl) {
    merged.sourceUrl = sourceUrl;
  }
  return merged;
}

function mergeAppStoragesServer(localStorageData, remoteStorageData) {
  const merged = {};
  const codes = {};
  Object.keys(remoteStorageData || {}).forEach(function (c) {
    codes[c] = true;
  });
  Object.keys(localStorageData || {}).forEach(function (c) {
    codes[c] = true;
  });

  Object.keys(codes).forEach(function (code) {
    const localStore = localStorageData[code];
    const remoteStore = remoteStorageData[code];
    if (localStore && remoteStore) {
      merged[code] = mergeStockStorePairServer(localStore, remoteStore);
    } else {
      merged[code] = localStore || remoteStore;
    }
  });

  return merged;
}

function mergeStockRecordsServer(existing, incoming) {
  const deduped = {};
  incoming.records.forEach(function (rec) {
    deduped[rec.date] = rec;
  });

  const baseRecords = existing && existing.records ? Object.assign({}, existing.records) : {};
  let addedCount = 0;
  let updatedCount = 0;

  Object.keys(deduped).forEach(function (date) {
    if (Object.prototype.hasOwnProperty.call(baseRecords, date)) {
      updatedCount += 1;
    } else {
      addedCount += 1;
    }
    baseRecords[date] = deduped[date];
  });

  const incomingName = String(incoming.name || '').trim();
  const resolvedName =
    existing &&
    existing.name &&
    existing.name !== incoming.code &&
    (!incomingName || incomingName === incoming.code)
      ? existing.name
      : incomingName || (existing && existing.name) || incoming.code;

  const store = {
    code: incoming.code,
    name: resolvedName,
    updatedAt: new Date().toISOString(),
    records: baseRecords,
  };
  const resolvedSourceUrl = incoming.sourceUrl || (existing && existing.sourceUrl);
  if (resolvedSourceUrl) {
    store.sourceUrl = resolvedSourceUrl;
  }

  return {
    store: store,
    totalImported: Object.keys(deduped).length,
    addedCount: addedCount,
    updatedCount: updatedCount,
  };
}

function normalizeHeaderTextServer(header) {
  return String(header || '')
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .trim();
}

function cleanNumberServer(raw) {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = String(raw)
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
  return isFinite(parsed) ? parsed : null;
}

function isDateLikeServer(value) {
  const v = String(value || '').trim();
  return (
    /^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(v) ||
    /^\d{2}[/-]\d{1,2}[/-]\d{1,2}$/.test(v) ||
    /^\d{1,2}[/-]\d{1,2}$/.test(v)
  );
}

function isSubHeaderRowServer(cells) {
  const keywords = ['株数', '金額', '前日比', '前週比', '前日比率', '増減', '株', '額'];
  const nonEmpty = cells.map(normalizeHeaderTextServer).filter(function (c) {
    return c.length > 0;
  });
  if (nonEmpty.length < 2) {
    return false;
  }
  if (
    nonEmpty.some(function (c) {
      return c.indexOf('日付') !== -1 || c.indexOf('売り残') !== -1 || c.indexOf('買い残') !== -1 || isDateLikeServer(c);
    })
  ) {
    return false;
  }
  return nonEmpty.every(function (c) {
    return keywords.some(function (kw) {
      return c === kw || c.indexOf(kw) !== -1;
    });
  });
}

function expandTwoRowHeadersServer(mainHeaders, subHeaders) {
  const normalizedMain = mainHeaders.map(normalizeHeaderTextServer).filter(function (h) {
    return h.length > 0;
  });
  const normalizedSub = subHeaders.map(normalizeHeaderTextServer).filter(function (h) {
    return h.length > 0;
  });

  function isGroupParent(h) {
    return (
      h === '売り残' ||
      h === '買い残' ||
      ((h.indexOf('売り残') !== -1 || h.indexOf('買い残') !== -1) &&
        h.indexOf('株') === -1 &&
        h.indexOf('額') === -1)
    );
  }

  const groupCount = normalizedMain.filter(isGroupParent).length;
  if (groupCount === 0 || normalizedSub.length < groupCount) {
    return normalizedMain;
  }

  const perGroup = Math.floor(normalizedSub.length / groupCount);
  const expanded = [];
  let subOffset = 0;

  normalizedMain.forEach(function (h) {
    if (!isGroupParent(h)) {
      expanded.push(h);
      return;
    }
    const parent = h.indexOf('売り残') !== -1 ? '売り残' : '買い残';
    for (let i = 0; i < perGroup; i += 1) {
      const sub = normalizedSub[subOffset] || '';
      subOffset += 1;
      if (sub.indexOf('株') !== -1) {
        expanded.push(parent + '(株)');
      } else if (sub.indexOf('金額') !== -1 || sub.indexOf('額') !== -1) {
        expanded.push(parent + '(額)');
      } else {
        expanded.push(parent + '(' + sub + ')');
      }
    }
  });

  return expanded;
}

function extractStockInfoServer(pageTitle, sourceUrl) {
  const title = String(pageTitle || '').trim();
  const url = String(sourceUrl || '').trim();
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
      url.match(/\/stocks\/([0-9A-Za-z]{4})(?:[/?#]|$)/i) ||
      url.match(/[?&]code=([0-9A-Za-z]{4})(?:[&#]|$)/i);
    if (urlMatch) {
      code = urlMatch[1].toUpperCase();
    }
  }

  if (!code) {
    throw new Error('銘柄コード（4桁英数字）を抽出できませんでした。');
  }

  const cleanedName = name.replace(/[-|｜:：]+$/, '').trim() || code;
  return { code: code, name: cleanedName };
}

function completeYearsServer(rawDates) {
  const now = new Date();
  const baseYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  let rollingYear = baseYear;
  let prevMonth = null;

  return rawDates.map(function (raw) {
    const cleaned = String(raw || '').trim().replace(/\s+/g, '');
    const fullMatch = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (fullMatch) {
      const y = Number(fullMatch[1]);
      const m = Number(fullMatch[2]);
      const d = Number(fullMatch[3]);
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      rollingYear = y;
      prevMonth = m;
      return { date: y + '-' + mm + '-' + dd, displayDate: mm + '/' + dd };
    }

    const shortYearMatch = cleaned.match(/^(\d{2})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (shortYearMatch) {
      const yy = Number(shortYearMatch[1]);
      const y = yy >= 70 ? 1900 + yy : 2000 + yy;
      const m = Number(shortYearMatch[2]);
      const d = Number(shortYearMatch[3]);
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      rollingYear = y;
      prevMonth = m;
      return { date: y + '-' + mm + '-' + dd, displayDate: mm + '/' + dd };
    }

    const mdMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})$/);
    if (!mdMatch) {
      throw new Error('不正な日付形式が含まれています: ' + raw);
    }

    const month = Number(mdMatch[1]);
    const day = Number(mdMatch[2]);
    if (prevMonth === null) {
      if (month > currentMonth) {
        rollingYear = baseYear - 1;
      }
    } else if (prevMonth < month) {
      rollingYear -= 1;
    }
    prevMonth = month;

    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return { date: rollingYear + '-' + mm + '-' + dd, displayDate: mm + '/' + dd };
  });
}

function parseImportPayloadServer(payload) {
  if (!payload || !Array.isArray(payload.headers) || !Array.isArray(payload.rows)) {
    throw new Error('取り込みデータの形式が不正です。');
  }

  const sourceUrl = String(payload.sourceUrl || '');
  if (sourceUrl.toLowerCase().indexOf('weekly') !== -1) {
    throw new Error('週次データには対応していません。「日次」タブで実行してください。');
  }

  const info = extractStockInfoServer(payload.pageTitle, sourceUrl);
  let effectiveHeaders = payload.headers.map(normalizeHeaderTextServer);
  let effectiveRows = payload.rows;

  const hasGroupParent = effectiveHeaders.some(function (h) {
    return h === '売り残' || h === '買い残';
  });
  if (hasGroupParent && effectiveRows.length > 0 && isSubHeaderRowServer(effectiveRows[0])) {
    effectiveHeaders = expandTwoRowHeadersServer(effectiveHeaders, effectiveRows[0]);
    effectiveRows = effectiveRows.slice(1);
  }

  if (
    effectiveHeaders.some(function (h) {
      return h.indexOf('前週比') !== -1;
    })
  ) {
    throw new Error('週次データ（前週比）が検出されたため取り込めません。');
  }

  const requiredCols = [
    { key: 'date', label: '日付', pattern: '日付' },
    { key: 'close', label: '終値', pattern: '終値' },
    { key: 'ratio', label: '信用倍率', pattern: '信用倍率' },
    { key: 'sellShares', label: '売り残(株)', pattern: '売り残(株)' },
    { key: 'sellAmt', label: '売り残(額)', pattern: '売り残(額)' },
    { key: 'buyShares', label: '買い残(株)', pattern: '買い残(株)' },
    { key: 'buyAmt', label: '買い残(額)', pattern: '買い残(額)' },
  ];

  const idx = {};
  const missing = [];
  requiredCols.forEach(function (col) {
    const found = effectiveHeaders.findIndex(function (h) {
      return h.indexOf(col.pattern) !== -1;
    });
    if (found === -1) {
      missing.push(col.label);
    } else {
      idx[col.key] = found;
    }
  });

  if (missing.length > 0) {
    throw new Error('必須列が不足しています（' + missing.join('、') + '）。');
  }

  const rawRows = [];
  effectiveRows.forEach(function (row) {
    if (!row || row.length === 0) return;
    const dateCell = String(row[idx.date] || '').trim();
    if (!dateCell || dateCell.indexOf('日付') !== -1 || !isDateLikeServer(dateCell)) {
      return;
    }
    rawRows.push({
      rawDate: dateCell,
      close: cleanNumberServer(row[idx.close]) || 0,
      ratio: cleanNumberServer(row[idx.ratio]) || 0,
      sellShares: cleanNumberServer(row[idx.sellShares]) || 0,
      sellAmt: cleanNumberServer(row[idx.sellAmt]) || 0,
      buyShares: cleanNumberServer(row[idx.buyShares]) || 0,
      buyAmt: cleanNumberServer(row[idx.buyAmt]) || 0,
    });
  });

  if (rawRows.length === 0) {
    throw new Error('取り込み可能なデータ行が見つかりませんでした。');
  }

  const completedDates = completeYearsServer(
    rawRows.map(function (r) {
      return r.rawDate;
    })
  );

  const records = rawRows.map(function (r, i) {
    return {
      date: completedDates[i].date,
      displayDate: completedDates[i].displayDate,
      close: r.close,
      ratio: r.ratio,
      sellShares: r.sellShares,
      sellAmt: r.sellAmt,
      buyShares: r.buyShares,
      buyAmt: r.buyAmt,
    };
  });

  return {
    code: info.code,
    name: info.name,
    sourceUrl: sourceUrl,
    records: records,
  };
}

/* ============================================================================
 * Gemini API 連携（Google 検索グラウンディング付き AI 銘柄分析）
 * ============================================================================ */

function getGeminiConfig() {
  const props = PropertiesService.getScriptProperties();
  const apiKey = (props.getProperty('GEMINI_API_KEY') || GEMINI_API_KEY_FALLBACK || '').trim();
  const rawModels = String(props.getProperty('GEMINI_MODEL') || '').trim();
  const parsedModels = rawModels
    ? rawModels
        .split(',')
        .map(function (m) {
          return m.trim();
        })
        .filter(Boolean)
    : [];
  const models = parsedModels.length > 0 ? parsedModels : DEFAULT_GEMINI_MODELS.slice();
  const thinkingLevel = String(
    props.getProperty('GEMINI_THINKING_LEVEL') || DEFAULT_GEMINI_THINKING_LEVEL
  )
    .trim()
    .toLowerCase();
  return { apiKey: apiKey, models: models, thinkingLevel: thinkingLevel };
}

function callGeminiOnceServer(
  apiKey,
  model,
  prompt,
  useWebSearch,
  thinkingLevel,
  code,
  name
) {
  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  const generationConfig = {
    temperature: 0.3,
    maxOutputTokens: 2500,
  };

  // Gemini 4 系（Hydrogen 等）のデフォルト長考を抑え、応答速度を大幅に短縮する
  const lowerModel = String(model || '').toLowerCase();
  if (
    thinkingLevel &&
    (lowerModel.indexOf('hydrogen') !== -1 || lowerModel.indexOf('gemini-4') !== -1)
  ) {
    generationConfig.thinkingConfig = {
      thinkingLevel: thinkingLevel,
    };
  }

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: generationConfig,
  };

  if (useWebSearch) {
    payload.tools = [{ google_search: {} }];
  }

  const response = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });

  const statusCode = response.getResponseCode();
  const responseText = response.getContentText('UTF-8');
  let parsed = null;
  try {
    parsed = JSON.parse(responseText);
  } catch (ignore) {
    parsed = null;
  }

  if (statusCode < 200 || statusCode >= 300) {
    const apiErrMsg =
      parsed && parsed.error && parsed.error.message
        ? parsed.error.message
        : responseText || 'HTTP ' + statusCode;
    return {
      ok: false,
      statusCode: statusCode,
      error: 'Gemini API エラー (' + statusCode + '): ' + apiErrMsg,
    };
  }

  const candidate = parsed && parsed.candidates && parsed.candidates[0];
  if (!candidate || !candidate.content || !Array.isArray(candidate.content.parts)) {
    return {
      ok: false,
      statusCode: 500,
      error: 'Gemini API から有効な分析結果を取得できませんでした。',
    };
  }

  const markdown = candidate.content.parts
    .map(function (p) {
      return p && typeof p.text === 'string' ? p.text : '';
    })
    .join('\n')
    .trim();

  if (!markdown) {
    return {
      ok: false,
      statusCode: 500,
      error: 'Gemini API の応答本文が空でした。',
    };
  }

  const grounding = candidate.groundingMetadata || {};
  const chunks = Array.isArray(grounding.groundingChunks) ? grounding.groundingChunks : [];
  const seenUrls = {};
  const sources = [];

  chunks.forEach(function (chunk) {
    const web = chunk && chunk.web;
    if (!web || !web.uri) return;
    const uri = String(web.uri).trim();
    if (!uri || seenUrls[uri]) return;
    seenUrls[uri] = true;
    sources.push({
      title: String(web.title || uri).trim(),
      url: uri,
    });
  });

  const searchQueries = Array.isArray(grounding.webSearchQueries)
    ? grounding.webSearchQueries
        .map(function (q) {
          return String(q || '').trim();
        })
        .filter(Boolean)
    : [];

  return {
    ok: true,
    report: {
      code: String(code || '').trim().toUpperCase(),
      name: String(name || '').trim(),
      analyzedAt: new Date().toISOString(),
      model: model,
      usedWebSearch: useWebSearch,
      markdown: markdown,
      sources: sources,
      searchQueries: searchQueries,
    },
  };
}

function handleAiAnalyzeServer(body) {
  const cfg = getGeminiConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      error:
        'Gemini API キーが未設定です。Google Apps Script の「プロジェクトの設定 → スクリプト プロパティ」に GEMINI_API_KEY を追加してください。',
    };
  }

  const prompt = String(body.prompt || '').trim();
  if (!prompt) {
    return { ok: false, error: '分析プロンプトが空です。' };
  }

  const useWebSearch = body.useWebSearch !== false;
  const failures = [];

  for (let i = 0; i < cfg.models.length; i += 1) {
    const model = cfg.models[i];
    let result = callGeminiOnceServer(
      cfg.apiKey,
      model,
      prompt,
      useWebSearch,
      cfg.thinkingLevel,
      body.code,
      body.name
    );

    if (result.ok) {
      return result;
    }

    // 一時的なサーバー混雑(503)や5xxエラー時は2秒待機して同モデルを1回リトライ
    if (result.statusCode === 503 || result.statusCode >= 500) {
      Utilities.sleep(2000);
      result = callGeminiOnceServer(
        cfg.apiKey,
        model,
        prompt,
        useWebSearch,
        cfg.thinkingLevel,
        body.code,
        body.name
      );
      if (result.ok) {
        return result;
      }
    }

    failures.push('[' + model + '] ' + result.error);

    // API キー自体が無効な場合(401/403)は即座にエラー返却
    if (result.statusCode === 401 || result.statusCode === 403) {
      return { ok: false, error: result.error };
    }
  }

  return {
    ok: false,
    error: 'すべての候補モデルで分析に失敗しました: ' + failures.join(' / '),
  };
}

/**
 * 外部通信権限（UrlFetchApp）を手動承認・確認するためのテスト用関数
 */
function authorizeExternalRequest() {
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/', {
    muteHttpExceptions: true,
  });
  Logger.log('外部通信OK HTTPステータス: ' + res.getResponseCode());
}

/* ============================================================================
 * 株探（Kabutan）日次信用残ページ 自動取得・パース・ドライブ保存
 * ============================================================================ */

function decodeHtmlEntitiesServer(input) {
  return String(input || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, function (_m, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    })
    .replace(/&#(\d+);/g, function (_m, dec) {
      return String.fromCharCode(parseInt(dec, 10));
    });
}

function stripHtmlTagsServer(htmlFragment) {
  return decodeHtmlEntitiesServer(
    String(htmlFragment || '')
      .replace(/<br\s*\/?>/gi, '')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, '')
    .trim();
}

function extractTitleFromHtmlServer(html) {
  const m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return '';
  return decodeHtmlEntitiesServer(m[1].replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTablesFromHtmlServer(html) {
  const cleaned = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const tables = [];
  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tableMatch;

  while ((tableMatch = tableRegex.exec(cleaned)) !== null) {
    const tableHtml = tableMatch[1];
    const rows = [];
    const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let trMatch;

    while ((trMatch = trRegex.exec(tableHtml)) !== null) {
      const trHtml = trMatch[1];
      const cells = [];
      const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let cellMatch;

      while ((cellMatch = cellRegex.exec(trHtml)) !== null) {
        cells.push(stripHtmlTagsServer(cellMatch[2]));
      }

      if (cells.length > 0 && cells.some(function (c) { return c.length > 0; })) {
        rows.push(cells);
      }
    }

    if (rows.length >= 2) {
      tables.push(rows);
    }
  }

  return tables;
}

function findDailyMarginTableServer(tables) {
  for (let i = 0; i < tables.length; i += 1) {
    const rows = tables[i];
    const headerStart = rows.findIndex(function (r) {
      return r.some(function (c) {
        return c.indexOf('日付') !== -1;
      });
    });
    if (headerStart === -1) continue;

    const sliced = rows.slice(headerStart);
    const allText = sliced
      .map(function (r) {
        return r.map(normalizeHeaderTextServer).join(' ');
      })
      .join(' ');

    if (
      allText.indexOf('売り残') === -1 ||
      allText.indexOf('買い残') === -1 ||
      allText.indexOf('信用') === -1
    ) {
      continue;
    }

    if (allText.indexOf('前週比') !== -1) {
      continue;
    }

    const headCells = sliced
      .slice(0, 3)
      .reduce(function (acc, r) {
        return acc.concat(r.map(normalizeHeaderTextServer));
      }, []);

    const hasAmt =
      (headCells.some(function (c) {
        return c.indexOf('売り残(額)') !== -1;
      }) &&
        headCells.some(function (c) {
          return c.indexOf('買い残(額)') !== -1;
        })) ||
      headCells.some(function (c) {
        return c.indexOf('金額') !== -1;
      });

    if (hasAmt && sliced.length >= 2) {
      return sliced;
    }
  }
  return null;
}

function buildKabutanCandidateUrlsServer(code, sourceUrl, urlTemplate) {
  const candidates = [];
  const seen = {};

  function add(url) {
    const trimmed = String(url || '').trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) return;
    if (trimmed.toLowerCase().indexOf('weekly') !== -1) return;
    if (seen[trimmed]) return;
    seen[trimmed] = true;
    candidates.push(trimmed);
  }

  // 最優先：スマホ版株探の日次信用残URL（GAS から HTTP 200 で直接取得可能）
  add(
    'https://s.kabutan.jp/stocks/' +
      encodeURIComponent(code) +
      '/historical_margins/daily/'
  );

  // 次点：s.kabutan.jp の個別保存 URL / テンプレート
  if (sourceUrl && String(sourceUrl).toLowerCase().indexOf('s.kabutan.jp') !== -1) {
    add(sourceUrl);
  }
  if (
    urlTemplate &&
    String(urlTemplate).toLowerCase().indexOf('s.kabutan.jp') !== -1 &&
    String(urlTemplate).indexOf('{CODE}') !== -1
  ) {
    add(String(urlTemplate).replace(/\{CODE\}/g, encodeURIComponent(code)));
  }

  return candidates;
}

function handleFetchKabutanServer(body) {
  const code = String(body.code || '').trim().toUpperCase();
  if (!/^[0-9A-Za-z]{4}$/.test(code)) {
    return { ok: false, error: '銘柄コードが不正です: ' + code };
  }

  const candidateUrls = buildKabutanCandidateUrlsServer(
    code,
    body.sourceUrl,
    body.urlTemplate
  );
  const attempts = [];
  let matchedParsed = null;
  let usedUrl = '';

  for (let i = 0; i < candidateUrls.length; i += 1) {
    const url = candidateUrls[i];
    try {
      const response = UrlFetchApp.fetch(url, {
        method: 'get',
        followRedirects: true,
        muteHttpExceptions: true,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
        },
      });

      const status = response.getResponseCode();
      const html = response.getContentText('UTF-8');
      const title = extractTitleFromHtmlServer(html);

      if (status < 200 || status >= 300) {
        attempts.push(url + ' (HTTP ' + status + ')');
        continue;
      }

      const tables = extractTablesFromHtmlServer(html);
      const marginTable = findDailyMarginTableServer(tables);
      if (!marginTable) {
        const preview = tables
          .slice(0, 5)
          .map(function (t, idx) {
            return (
              'T' +
              (idx + 1) +
              ':[' +
              t
                .slice(0, 2)
                .map(function (r) {
                  return r.join('|');
                })
                .join(' / ') +
              ']'
            );
          })
          .join(', ');
        attempts.push(
          url +
            ' (HTTP ' +
            status +
            ', タイトル: ' +
            (title || '不明') +
            ', テーブル数: ' +
            tables.length +
            (preview ? ', 先頭内容: ' + preview : '') +
            ')'
        );
        continue;
      }

      const payload = {
        sourceUrl: url,
        pageTitle: title || String(body.name || '') + '【' + code + '】',
        headers: marginTable[0],
        rows: marginTable.slice(1),
      };

      matchedParsed = parseImportPayloadServer(payload);
      // クライアント側で既知の正式銘柄名があり、取得タイトルからコードのみ返った場合は補完
      if (
        body.name &&
        String(body.name).trim() &&
        (!matchedParsed.name || matchedParsed.name === matchedParsed.code)
      ) {
        matchedParsed.name = String(body.name).trim();
      }
      usedUrl = url;
      break;
    } catch (err) {
      attempts.push(
        url + ' (取得エラー: ' + (err && err.message ? err.message : '不明') + ')'
      );
    }
  }

  if (!matchedParsed) {
    return {
      ok: false,
      error:
        '日次信用残テーブルを取得できませんでした。試行結果: ' + attempts.join(' / '),
    };
  }

  // ドライブ書き込み時のみ短時間ロックして競合を防ぐ
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const remoteStorage = readStorageFromDrive();
    const mergeResult = mergeStockRecordsServer(
      remoteStorage[matchedParsed.code],
      matchedParsed
    );
    remoteStorage[matchedParsed.code] = mergeResult.store;
    writeStorageToDrive(remoteStorage);

    return {
      ok: true,
      code: mergeResult.store.code,
      name: mergeResult.store.name,
      sourceUrl: usedUrl,
      totalImported: mergeResult.totalImported,
      addedCount: mergeResult.addedCount,
      updatedCount: mergeResult.updatedCount,
      store: mergeResult.store,
    };
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {
      // ロック未取得時の解放エラーは無視
    }
  }
}

/* ============================================================================
 * 毎営業日 19時頃 時間主導型トリガー用 定時自動更新
 * ※ 追加の OAuth 権限エラーを防ぐため ScriptApp は使用せず、
 *    GAS 左メニュー「トリガー（時計アイコン）」から本関数を登録してください。
 * ============================================================================ */

const LAST_SCHEDULED_UPDATE_KEY = 'LAST_SCHEDULED_UPDATE';

function getLastScheduledUpdateServer() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(LAST_SCHEDULED_UPDATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (ignore) {
    return null;
  }
}

/**
 * 毎営業日 19時〜20時のトリガーから呼び出される全銘柄自動更新関数
 */
function scheduledDailyMarginUpdate() {
  const startedAt = Date.now();
  const maxDurationMs = 270000; // 4分30秒（GASの6分制限より手前で安全終了）
  const dayOfWeek = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'u'); // 1=月..5=金, 6=土, 7=日

  if (dayOfWeek === '6' || dayOfWeek === '7') {
    Logger.log('週末のため定時自動更新をスキップしました（曜日番号: ' + dayOfWeek + '）');
    return;
  }

  const storage = readStorageFromDrive();
  const codes = Object.keys(storage).sort();
  if (codes.length === 0) {
    Logger.log('保存済み銘柄が0件のため定時自動更新を終了しました。');
    return;
  }

  let processed = 0;
  let successCount = 0;
  let errorCount = 0;
  const errors = [];

  for (let i = 0; i < codes.length; i += 1) {
    if (Date.now() - startedAt > maxDurationMs) {
      Logger.log(
        '実行時間上限に近づいたため中断しました（処理済: ' +
          processed +
          '/' +
          codes.length +
          '件）'
      );
      break;
    }

    const code = codes[i];
    const stock = storage[code];
    processed += 1;

    try {
      const result = handleFetchKabutanServer({
        code: code,
        name: stock && stock.name ? stock.name : code,
        sourceUrl: stock && stock.sourceUrl ? stock.sourceUrl : '',
      });
      if (result && result.ok) {
        successCount += 1;
        Logger.log(
          '[成功] ' +
            code +
            ' ' +
            result.name +
            ' (' +
            result.totalImported +
            '件 / 新規' +
            result.addedCount +
            '件)'
        );
      } else {
        errorCount += 1;
        const msg = code + ': ' + (result && result.error ? result.error : '取得失敗');
        Logger.log('[失敗] ' + msg);
        if (errors.length < 5) {
          errors.push(msg);
        }
      }
    } catch (err) {
      errorCount += 1;
      const errText = err && err.message ? err.message : '不明なエラー';
      const msg = code + ': ' + errText;
      Logger.log('[例外] ' + msg);
      if (errors.length < 5) {
        errors.push(msg);
      }
    }

    if (i < codes.length - 1 && Date.now() - startedAt <= maxDurationMs) {
      Utilities.sleep(2500);
    }
  }

  const summary = {
    ranAt: new Date().toISOString(),
    total: codes.length,
    processed: processed,
    successCount: successCount,
    errorCount: errorCount,
    errors: errors,
  };

  PropertiesService.getScriptProperties().setProperty(
    LAST_SCHEDULED_UPDATE_KEY,
    JSON.stringify(summary)
  );
  Logger.log('定時自動更新完了: ' + JSON.stringify(summary));
}
