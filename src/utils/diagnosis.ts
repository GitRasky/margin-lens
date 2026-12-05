import type {
  CalculatedMarginRecord,
  DiagnosisResult,
  DiagnosisTone,
  FocusLineInfo,
} from '../types/margin';
import { formatPercent, formatSignedYen, formatYen } from './format';

export const DIAGNOSIS_DISCLAIMER =
  '※数値に基づく機械的なルール判定であり、決算・優待クロス・地合い等の外部要因は考慮していません。';

function evaluateSupplyBalance(ratio: number): { label: string; tone: DiagnosisTone } {
  if (ratio >= 5.0) {
    return {
      label: '大幅な買い長（上値に将来の戻り売り圧力）',
      tone: 'danger',
    };
  }
  if (ratio >= 1.5) {
    return {
      label: 'やや買い長',
      tone: 'warning',
    };
  }
  if (ratio >= 0.8) {
    return {
      label: '拮抗（バランス良好）',
      tone: 'neutral',
    };
  }
  return {
    label: '売り長（踏み上げ予備軍の好需給）',
    tone: 'positive',
  };
}

function evaluateBuyStatus(buyPnL: number | null): { label: string; tone: DiagnosisTone } {
  if (buyPnL === null) {
    return { label: '買残データなし', tone: 'neutral' };
  }
  if (buyPnL <= -10) {
    return {
      label: '買方は深い含み損（やれやれ売り警戒）',
      tone: 'danger',
    };
  }
  if (buyPnL > 0) {
    return {
      label: '買方は含み益（利確売りが出やすい）',
      tone: 'warning',
    };
  }
  return {
    label: '買方は小幅な含み損（建値付近の攻防）',
    tone: 'neutral',
  };
}

function evaluateSellStatus(sellPnL: number | null): { label: string; tone: DiagnosisTone } {
  if (sellPnL === null) {
    return { label: '売残データなし', tone: 'neutral' };
  }
  if (sellPnL <= -5) {
    return {
      label: '売方は含み損（買い戻し圧力強）',
      tone: 'positive',
    };
  }
  if (sellPnL > 0) {
    return {
      label: '売方は含み益（余裕あり）',
      tone: 'neutral',
    };
  }
  return {
    label: '売方は小幅な含み損（様子見圏内）',
    tone: 'warning',
  };
}

function buildFocusLine(
  label: string,
  roleDescription: string,
  avgPrice: number | null,
  close: number
): FocusLineInfo {
  if (avgPrice === null || close <= 0) {
    return {
      label,
      roleDescription,
      price: avgPrice,
      diffFromClose: null,
      diffPctFromClose: null,
    };
  }
  const diffFromClose = avgPrice - close;
  const diffPctFromClose = (diffFromClose / close) * 100;
  return {
    label,
    roleDescription,
    price: avgPrice,
    diffFromClose,
    diffPctFromClose,
  };
}

/**
 * 最新日の算出レコードに基づき、ルールベース自動診断結果を生成する
 */
export function generateDiagnosis(latest: CalculatedMarginRecord): DiagnosisResult {
  const supplyBalance = evaluateSupplyBalance(latest.ratio);
  const buyStatus = evaluateBuyStatus(latest.buyPnL);
  const sellStatus = evaluateSellStatus(latest.sellPnL);

  const buyAvgLine = buildFocusLine(
    '買残平均建値',
    '上値抵抗・戻り売り目安',
    latest.buyAvg,
    latest.close
  );
  const sellAvgLine = buildFocusLine(
    '売残平均建値',
    '踏み上げ分岐点目安',
    latest.sellAvg,
    latest.close
  );

  const summaryBullets: string[] = [
    `需給バランス（信用倍率 ${latest.ratio.toFixed(2)}倍）：${supplyBalance.label}`,
    `買方状況（含み損益率 ${formatPercent(latest.buyPnL)}）：${buyStatus.label}`,
    `売方状況（含み損益率 ${formatPercent(latest.sellPnL)}）：${sellStatus.label}`,
  ];

  if (buyAvgLine.price !== null) {
    summaryBullets.push(
      `焦点ライン（${buyAvgLine.roleDescription}）：買残平均建値 ${formatYen(buyAvgLine.price, 1)}（現在終値比 ${formatSignedYen(buyAvgLine.diffFromClose, 1)} / ${formatPercent(buyAvgLine.diffPctFromClose)}）`
    );
  }
  if (sellAvgLine.price !== null) {
    summaryBullets.push(
      `焦点ライン（${sellAvgLine.roleDescription}）：売残平均建値 ${formatYen(sellAvgLine.price, 1)}（現在終値比 ${formatSignedYen(sellAvgLine.diffFromClose, 1)} / ${formatPercent(sellAvgLine.diffPctFromClose)}）`
    );
  }

  return {
    supplyBalance,
    buyStatus,
    sellStatus,
    focusLines: {
      buyAvgLine,
      sellAvgLine,
    },
    summaryBullets,
    disclaimer: DIAGNOSIS_DISCLAIMER,
  };
}
