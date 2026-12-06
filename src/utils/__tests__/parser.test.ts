import { describe, expect, it } from 'vitest';
import type { ImportPayload } from '../../types/margin';
import {
  cleanNumber,
  completeYears,
  extractStockInfo,
  MarginParseError,
  parseHashImport,
  parseHashSyncConfig,
  parseImportPayload,
  parsePastedText,
} from '../parser';

const SAMPLE_HEADERS = [
  '日付',
  '終値',
  '前日比率',
  '信用倍率',
  '売り残(株)',
  '売り残(額)',
  '買い残(株)',
  '買い残(額)',
];

describe('cleanNumber', () => {
  it('カンマ・単位・空白を除去して数値変換する', () => {
    expect(cleanNumber('3,135.0')).toBe(3135);
    expect(cleanNumber('6,384,700株')).toBe(6384700);
    expect(cleanNumber('-3.1%')).toBe(-3.1);
    expect(cleanNumber(' 22,330,948,850円 ')).toBe(22330948850);
  });

  it('ハイフンや空文字等の欠損値を null として扱う', () => {
    expect(cleanNumber('-')).toBeNull();
    expect(cleanNumber('—')).toBeNull();
    expect(cleanNumber('－')).toBeNull();
    expect(cleanNumber('--')).toBeNull();
    expect(cleanNumber('')).toBeNull();
    expect(cleanNumber(undefined)).toBeNull();
  });
});

describe('extractStockInfo', () => {
  it('株探タイトルとURLから銘柄コードと銘柄名を抽出する', () => {
    expect(
      extractStockInfo(
        'ソフトバンクグループ【9984】の日次信用残 | 株探',
        'https://kabutan.jp/stock/kabuka?code=9984&ashi=day'
      )
    ).toEqual({ code: '9984', name: 'ソフトバンクグループ' });

    expect(
      extractStockInfo('日次信用残データ', 'https://s.kabutan.jp/stocks/285A/margin')
    ).toEqual({ code: '285A', name: '285A' });
  });
});

describe('completeYears', () => {
  it('通常のMM/DD形式を現在年で補完する', () => {
    const ref = new Date('2026-12-05T12:00:00+09:00');
    const result = completeYears(['12/02', '12/01', '11/28'], ref);
    expect(result).toEqual([
      { date: '2026-12-02', displayDate: '12/02' },
      { date: '2026-12-01', displayDate: '12/01' },
      { date: '2026-11-28', displayDate: '11/28' },
    ]);
  });

  it('現在1月でデータが12月の場合は先頭行を前年として補完する', () => {
    const ref = new Date('2026-01-03T12:00:00+09:00');
    const result = completeYears(['12/30', '12/29'], ref);
    expect(result).toEqual([
      { date: '2025-12-30', displayDate: '12/30' },
      { date: '2025-12-29', displayDate: '12/29' },
    ]);
  });

  it('降順走査中に年またぎ（01月→12月）を検知したら年をデクリメントする', () => {
    const ref = new Date('2026-02-10T12:00:00+09:00');
    const result = completeYears(['01/06', '01/05', '12/30', '12/29', '01/04', '12/28'], ref);
    expect(result).toEqual([
      { date: '2026-01-06', displayDate: '01/06' },
      { date: '2026-01-05', displayDate: '01/05' },
      { date: '2025-12-30', displayDate: '12/30' },
      { date: '2025-12-29', displayDate: '12/29' },
      { date: '2025-01-04', displayDate: '01/04' },
      { date: '2024-12-28', displayDate: '12/28' },
    ]);
  });

  it('すでに YYYY/MM/DD 形式の場合はそのまま使用する', () => {
    const ref = new Date('2026-12-05T12:00:00+09:00');
    const result = completeYears(['2025/12/30', '2025-12-29'], ref);
    expect(result).toEqual([
      { date: '2025-12-30', displayDate: '12/30' },
      { date: '2025-12-29', displayDate: '12/29' },
    ]);
  });
});

describe('parseHashImport / parseImportPayload', () => {
  const validPayload: ImportPayload = {
    sourceUrl: 'https://kabutan.jp/stock/kabuka?code=9984',
    pageTitle: 'ソフトバンクグループ【9984】の日次信用残推移',
    headers: SAMPLE_HEADERS,
    rows: [
      [
        '12/02',
        '3,135.0',
        '-3.1%',
        '6.40',
        '6,384,700株',
        '22,330,948,850',
        '40,849,500株',
        '183,071,478,390',
      ],
      [
        '12/01',
        '3,235.0',
        '+1.2%',
        '6.25',
        '6,400,000株',
        '22,400,000,000',
        '40,000,000株',
        '180,000,000,000',
      ],
    ],
  };

  it('URIエンコードJSON形式のURLハッシュを正しくパースする', () => {
    const hash = '#import=' + encodeURIComponent(JSON.stringify(validPayload));
    const ref = new Date('2026-12-05T00:00:00+09:00');
    const parsed = parseHashImport(hash, ref);
    expect(parsed).not.toBeNull();
    expect(parsed?.code).toBe('9984');
    expect(parsed?.name).toBe('ソフトバンクグループ');
    expect(parsed?.records).toHaveLength(2);
    expect(parsed?.records[0]).toEqual({
      date: '2026-12-02',
      displayDate: '12/02',
      close: 3135,
      ratio: 6.4,
      sellShares: 6384700,
      sellAmt: 22330948850,
      buyShares: 40849500,
      buyAmt: 183071478390,
    });
  });

  it('Base64エンコードJSON形式のURLハッシュも正しくパースする', () => {
    const bytes = new TextEncoder().encode(JSON.stringify(validPayload));
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    const base64 = btoa(binary);
    const hash = '#import=' + base64;
    const ref = new Date('2026-12-05T00:00:00+09:00');
    const parsed = parseHashImport(hash, ref);
    expect(parsed?.code).toBe('9984');
    expect(parsed?.records).toHaveLength(2);
  });

  it('#import= 以外のハッシュは null を返す', () => {
    expect(parseHashImport('')).toBeNull();
    expect(parseHashImport('#section1')).toBeNull();
  });

  it('sourceUrl に weekly が含まれる場合はエラーで拒否する', () => {
    const weeklyPayload: ImportPayload = {
      ...validPayload,
      sourceUrl: 'https://kabutan.jp/stock/kabuka?code=9984&ashi=weekly',
    };
    expect(() => parseImportPayload(weeklyPayload)).toThrowError(MarginParseError);
    expect(() => parseImportPayload(weeklyPayload)).toThrow(/週次/);
  });

  it('ヘッダーに前週比が含まれる場合は週次データとしてエラーで拒否する', () => {
    const weeklyHeaderPayload: ImportPayload = {
      ...validPayload,
      headers: ['日付', '終値', '前週比', '信用倍率', '売り残(株)', '売り残(額)', '買い残(株)', '買い残(額)'],
    };
    expect(() => parseImportPayload(weeklyHeaderPayload)).toThrowError(MarginParseError);
    expect(() => parseImportPayload(weeklyHeaderPayload)).toThrow(/週次/);
  });

  it('金額列（売り残(額)・買い残(額)）が欠損している場合はエラーで拒否する', () => {
    const missingAmtPayload: ImportPayload = {
      ...validPayload,
      headers: ['日付', '終値', '信用倍率', '売り残(株)', '買い残(株)'],
      rows: [['12/02', '3,135.0', '6.40', '6,384,700株', '40,849,500株']],
    };
    expect(() => parseImportPayload(missingAmtPayload)).toThrowError(MarginParseError);
    expect(() => parseImportPayload(missingAmtPayload)).toThrow(/金額列/);
  });

  it('列順が入れ替わっていてもヘッダー名で動的にマッピングする', () => {
    const reorderedPayload: ImportPayload = {
      ...validPayload,
      headers: ['買い残(額)', '買い残(株)', '売り残(額)', '売り残(株)', '信用倍率', '終値', '日付'],
      rows: [
        ['183,071,478,390', '40,849,500株', '22,330,948,850', '6,384,700株', '6.40', '3,135.0', '12/02'],
      ],
    };
    const parsed = parseImportPayload(reorderedPayload, new Date('2026-12-05T00:00:00+09:00'));
    expect(parsed.records[0].close).toBe(3135);
    expect(parsed.records[0].buyShares).toBe(40849500);
    expect(parsed.records[0].sellAmt).toBe(22330948850);
  });
});

describe('parsePastedText', () => {
  it('TSVテキストを解析し、複数ページ貼り付け時の途中重複ヘッダーをスキップする', () => {
    const tsv = [
      '日付\t終値\t前日比率\t信用倍率\t売り残(株)\t売り残(額)\t買い残(株)\t買い残(額)',
      '01/05\t3,200.0\t+1.0%\t6.10\t6,100,000株\t20,000,000,000\t37,210,000株\t130,000,000,000',
      '日付\t終値\t前日比率\t信用倍率\t売り残(株)\t売り残(額)\t買い残(株)\t買い残(額)',
      '12/30\t3,135.0\t-3.1%\t6.40\t6,384,700株\t22,330,948,850\t40,849,500株\t183,071,478,390',
      '12/29\t-\t—\t6.00\t6,000,000株\t21,000,000,000\t36,000,000株\t160,000,000,000',
    ].join('\n');

    const parsed = parsePastedText(
      tsv,
      '9984',
      'ソフトバンクグループ',
      new Date('2026-01-10T00:00:00+09:00')
    );

    expect(parsed.code).toBe('9984');
    expect(parsed.name).toBe('ソフトバンクグループ');
    expect(parsed.records).toHaveLength(3);
    expect(parsed.records[0].date).toBe('2026-01-05');
    expect(parsed.records[1].date).toBe('2025-12-30');
    expect(parsed.records[2].date).toBe('2025-12-29');
    expect(parsed.records[2].close).toBe(0); // '-' 欠損値の安全処理
  });

  it('銘柄コードが4桁英数字でない場合や金額列欠損時はエラーになる', () => {
    const validTsv = [
      '日付\t終値\t信用倍率\t売り残(株)\t売り残(額)\t買い残(株)\t買い残(額)',
      '12/02\t3,135\t6.40\t1000\t3000000\t6400\t20000000',
    ].join('\n');
    expect(() => parsePastedText(validTsv, '99')).toThrowError(MarginParseError);

    const noAmtTsv = [
      '日付\t終値\t信用倍率\t売り残(株)\t買い残(株)',
      '12/02\t3,135\t6.40\t1000\t6400',
    ].join('\n');
    expect(() => parsePastedText(noAmtTsv, '9984')).toThrowError(MarginParseError);
  });

  it('PC版株探の2段ヘッダー・セル内改行・YY/MM/DD日付・右端信用倍率を正しくパースする', () => {
    const pcKabutanText = [
      '日付\t終値\t前日',
      '比率\t売り残\t買い残\t信用',
      '倍率',
      '株数\t金額\t株数\t金額',
      '26/12/03\t3,409.0\t+8.74\t7,150,200\t25,012,021,068\t37,260,200\t170,880,626,390\t5.21',
    ].join('\n');

    const parsed = parsePastedText(pcKabutanText, '9984', 'ソフトバンクグループ');
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]).toEqual({
      date: '2026-12-03',
      displayDate: '12/03',
      close: 3409,
      ratio: 5.21,
      sellShares: 7150200,
      sellAmt: 25012021068,
      buyShares: 37260200,
      buyAmt: 170880626390,
    });
  });

  it('PC版株探形式で複数ページ分（途中に同じ4行ヘッダーが再出現）を一括貼り付けしても取り込める', () => {
    const multiPageText = [
      '日付\t終値\t前日',
      '比率\t売り残\t買い残\t信用',
      '倍率',
      '株数\t金額\t株数\t金額',
      '26/12/03\t3,409.0\t+8.74\t7,150,200\t25,012,021,068\t37,260,200\t170,880,626,390\t5.21',
      '日付\t終値\t前日',
      '比率\t売り残\t買い残\t信用',
      '倍率',
      '株数\t金額\t株数\t金額',
      '25/12/30\t3,100.0\t-1.20\t6,000,000\t18,600,000,000\t30,000,000\t93,000,000,000\t5.00',
    ].join('\n');

    const parsed = parsePastedText(multiPageText, '9984');
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[0].date).toBe('2026-12-03');
    expect(parsed.records[1].date).toBe('2025-12-30');
  });

  it('PC版2段ヘッダーでも週次（前週比）や金額列欠損はエラーでブロックする', () => {
    const weeklyTwoRow = [
      '日付\t終値\t前日\t売り残\t買い残\t信用倍率',
      '株数\t前週比\t株数\t前週比',
      '26/12/03\t3,409.0\t+8.74\t7,150,200\t+100,000\t37,260,200\t-200,000\t5.21',
    ].join('\n');
    expect(() => parsePastedText(weeklyTwoRow, '9984')).toThrowError(MarginParseError);
    expect(() => parsePastedText(weeklyTwoRow, '9984')).toThrow(/週次/);

    const missingAmtTwoRow = [
      '日付\t終値\t前日比率\t売り残\t買い残\t信用倍率',
      '株数\t株数',
      '26/12/03\t3,409.0\t+8.74\t7,150,200\t37,260,200\t5.21',
    ].join('\n');
    expect(() => parsePastedText(missingAmtTwoRow, '9984')).toThrowError(MarginParseError);
    expect(() => parsePastedText(missingAmtTwoRow, '9984')).toThrow(/金額列/);
  });
});

describe('completeYears（YY/MM/DD対応）', () => {
  it('YY/MM/DD形式を2000年代のYYYY-MM-DDとMM/DDに変換する', () => {
    const ref = new Date('2026-12-05T00:00:00+09:00');
    expect(completeYears(['26/12/03', '25/12/30'], ref)).toEqual([
      { date: '2026-12-03', displayDate: '12/03' },
      { date: '2025-12-30', displayDate: '12/30' },
    ]);
  });
});

describe('parseImportPayload（2段ヘッダーJSONフォールバック）', () => {
  it('headersとrows[0]が2段ヘッダー構成でも自動展開してパースできる', () => {
    const twoRowPayload: ImportPayload = {
      sourceUrl: 'https://kabutan.jp/stock/kabuka?code=9984&ashi=day',
      pageTitle: 'ソフトバンクグループ【9984】 | 株探',
      headers: ['日付', '終値', '前日比率', '売り残', '買い残', '信用倍率'],
      rows: [
        ['株数', '金額', '株数', '金額'],
        ['26/12/03', '3,409.0', '+8.74', '7,150,200', '25,012,021,068', '37,260,200', '170,880,626,390', '5.21'],
      ],
    };
    const parsed = parseImportPayload(twoRowPayload);
    expect(parsed.code).toBe('9984');
    expect(parsed.sourceUrl).toBe('https://kabutan.jp/stock/kabuka?code=9984&ashi=day');
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].date).toBe('2026-12-03');
    expect(parsed.records[0].buyAmt).toBe(170880626390);
    expect(parsed.records[0].ratio).toBe(5.21);
  });
});

describe('parseHashSyncConfig', () => {
  it('有効な #sync= ハッシュから GAS URL と合言葉を抽出する', () => {
    const hash =
      '#sync=' +
      encodeURIComponent(
        JSON.stringify({
          gasUrl: 'https://script.google.com/macros/s/AKfycbxTest123/exec',
          token: 'my-secret-token',
        })
      );
    expect(parseHashSyncConfig(hash)).toEqual({
      gasUrl: 'https://script.google.com/macros/s/AKfycbxTest123/exec',
      token: 'my-secret-token',
    });
  });

  it('#sync= 以外のハッシュは null を返す', () => {
    expect(parseHashSyncConfig('')).toBeNull();
    expect(parseHashSyncConfig('#import=abc')).toBeNull();
  });

  it('不正なURLまたは空トークンの場合は MarginParseError を投げる', () => {
    const badUrlHash =
      '#sync=' +
      encodeURIComponent(
        JSON.stringify({ gasUrl: 'https://evil.example.com/exec', token: 'abc' })
      );
    expect(() => parseHashSyncConfig(badUrlHash)).toThrowError(MarginParseError);

    const emptyTokenHash =
      '#sync=' +
      encodeURIComponent(
        JSON.stringify({
          gasUrl: 'https://script.google.com/macros/s/AKfycbxTest123/exec',
          token: '   ',
        })
      );
    expect(() => parseHashSyncConfig(emptyTokenHash)).toThrowError(MarginParseError);
  });
});
