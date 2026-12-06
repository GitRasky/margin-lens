import type {
  CalculatedMarginRecord,
  DailyMarginRecord,
  KpiSummary,
  PeriodOption,
  PositionFlowInfo,
} from '../types/margin';

/**
 * 異常値ガード付き推定増減単価を算出する。
 * 仕様5.6に基づき、以下の場合は null を返す:
 * 1) 分母（deltaShares）が 0、または総株数の 0.1% 未満の極小値
 * 2) 算出単価が 0 以下、または当日終値の ±50% 範囲外
 */
export function calculateEstimatedPrice(
  deltaAmt: number,
  deltaShares: number,
  totalShares: number,
  close: number
): number | null {
  if (deltaShares === 0 || !Number.isFinite(deltaShares) || !Number.isFinite(deltaAmt)) {
    return null;
  }
  if (totalShares <= 0 || Math.abs(deltaShares) < totalShares * 0.001) {
    return null;
  }

  const price = deltaAmt / deltaShares;
  if (!Number.isFinite(price) || price <= 0) {
    return null;
  }

  if (close <= 0 || price < close * 0.5 || price > close * 1.5) {
    return null;
  }

  return price;
}

/**
 * 推定増減単価と前日比株数の組み合わせから、建玉の入れ替わりタイプを分類する。
 * 当日終値との乖離が thresholdPct（デフォルト ±2%）以内は「終値付近」と判定する。
 */
export function classifyPositionFlow(
  side: 'buy' | 'sell',
  deltaShares: number | null,
  estPrice: number | null,
  close: number,
  thresholdPct = 2.0
): PositionFlowInfo | null {
  if (
    deltaShares === null ||
    deltaShares === 0 ||
    estPrice === null ||
    !Number.isFinite(estPrice) ||
    close <= 0
  ) {
    return null;
  }

  const diffPct = ((estPrice - close) / close) * 100;
  const isIncrease = deltaShares > 0;

  if (side === 'buy') {
    if (isIncrease) {
      if (diffPct > thresholdPct) {
        return {
          label: '安玉決済・高値増',
          description:
            '終値より安い建玉の決済＋高い新規買い（建値切り上がり／またはザラ場高値での新規買い）',
          tone: 'warning',
        };
      }
      if (diffPct < -thresholdPct) {
        return {
          label: '高玉整理・安値増',
          description:
            '終値より高い建玉の損切り＋安い新規買い（建値切り下がり／またはザラ場安値での新規買い）',
          tone: 'positive',
        };
      }
      return {
        label: '終値付近で新規増',
        description: '当日終値付近の水準で新規買い残が増加',
        tone: 'neutral',
      };
    }

    if (diffPct > thresholdPct) {
      return {
        label: '高値玉の整理',
        description: '終値より高い建玉（含み損玉など）の損切り・整理が進行',
        tone: 'positive',
      };
    }
    if (diffPct < -thresholdPct) {
      return {
        label: '安値玉の利確',
        description: '終値より低い建玉（含み益玉など）の利確決済が進行',
        tone: 'negative',
      };
    }
    return {
      label: '終値付近の決済減',
      description: '当日終値付近の建玉の決済により買い残が減少',
      tone: 'neutral',
    };
  }

  // 売り残（ショート：高値玉＝含み益、安値玉＝含み損）
  if (isIncrease) {
    if (diffPct > thresholdPct) {
      return {
        label: '安玉踏上・高値売増',
        description:
          '終値より安い売玉の踏み上げ＋高い新規売り（建値切り上がり／またはザラ場高値での新規売り）',
        tone: 'warning',
      };
    }
    if (diffPct < -thresholdPct) {
      return {
        label: '高玉利確・安値売増',
        description:
          '終値より高い売玉の利確＋安い新規売り（建値切り下がり／またはザラ場安値での新規売り）',
        tone: 'positive',
      };
    }
    return {
      label: '終値付近で新規売増',
      description: '当日終値付近の水準で新規売り残が増加',
      tone: 'neutral',
    };
  }

  if (diffPct > thresholdPct) {
    return {
      label: '高値売玉の利確',
      description: '終値より高い売玉（含み益玉など）の利確買戻しが進行',
      tone: 'neutral',
    };
  }
  if (diffPct < -thresholdPct) {
    return {
      label: '安値売玉の踏上',
      description: '終値より低い売玉（含み損玉など）の踏み上げ・損切り買戻しが進行',
      tone: 'warning',
    };
  }
  return {
    label: '終値付近の買戻減',
    description: '当日終値付近の売玉の買戻しにより売り残が減少',
    tone: 'neutral',
  };
}

/**
 * 日次レコード群を日付昇順でソートし、平均建値・含み損益率・前営業日比・推定増減単価を算出する
 */
export function calculateMarginRecords(
  records: DailyMarginRecord[]
): CalculatedMarginRecord[] {
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));

  return sorted.map((curr, index) => {
    const buyAvg = curr.buyShares > 0 ? curr.buyAmt / curr.buyShares : null;
    const sellAvg = curr.sellShares > 0 ? curr.sellAmt / curr.sellShares : null;

    const buyPnL =
      buyAvg !== null && buyAvg > 0 ? ((curr.close - buyAvg) / buyAvg) * 100 : null;
    const sellPnL =
      sellAvg !== null && sellAvg > 0 ? ((sellAvg - curr.close) / sellAvg) * 100 : null;

    if (index === 0) {
      return {
        ...curr,
        buyAvg,
        sellAvg,
        buyPnL,
        sellPnL,
        deltaBuyShares: null,
        deltaBuyAmt: null,
        deltaSellShares: null,
        deltaSellAmt: null,
        estBuyPrice: null,
        estSellPrice: null,
        buyFlow: null,
        sellFlow: null,
      };
    }

    const prev = sorted[index - 1];
    const deltaBuyShares = curr.buyShares - prev.buyShares;
    const deltaBuyAmt = curr.buyAmt - prev.buyAmt;
    const deltaSellShares = curr.sellShares - prev.sellShares;
    const deltaSellAmt = curr.sellAmt - prev.sellAmt;

    const estBuyPrice = calculateEstimatedPrice(
      deltaBuyAmt,
      deltaBuyShares,
      curr.buyShares,
      curr.close
    );
    const estSellPrice = calculateEstimatedPrice(
      deltaSellAmt,
      deltaSellShares,
      curr.sellShares,
      curr.close
    );

    const buyFlow = classifyPositionFlow('buy', deltaBuyShares, estBuyPrice, curr.close);
    const sellFlow = classifyPositionFlow('sell', deltaSellShares, estSellPrice, curr.close);

    return {
      ...curr,
      buyAvg,
      sellAvg,
      buyPnL,
      sellPnL,
      deltaBuyShares,
      deltaBuyAmt,
      deltaSellShares,
      deltaSellAmt,
      estBuyPrice,
      estSellPrice,
      buyFlow,
      sellFlow,
    };
  });
}

/**
 * 指定期間の末尾レコードを切り出す（入力は日付昇順を想定）
 */
export function filterByPeriod(
  records: CalculatedMarginRecord[],
  period: PeriodOption
): CalculatedMarginRecord[] {
  if (period === 'all') {
    return records;
  }
  const limitMap: Record<Exclude<PeriodOption, 'all'>, number> = {
    '10d': 10,
    '30d': 30,
    '60d': 60,
  };
  const count = limitMap[period];
  if (records.length <= count) {
    return records;
  }
  return records.slice(records.length - count);
}

/**
 * 表示期間内のレコード群からKPIサマリーを算出する
 */
export function calculateKpiSummary(records: CalculatedMarginRecord[]): KpiSummary | null {
  if (records.length === 0) {
    return null;
  }

  const start = records[0];
  const latest = records[records.length - 1];

  let minClose = latest.close;
  let maxClose = latest.close;
  for (const r of records) {
    if (r.close < minClose) minClose = r.close;
    if (r.close > maxClose) maxClose = r.close;
  }

  const buyAvgDiff =
    latest.buyAvg !== null && start.buyAvg !== null ? latest.buyAvg - start.buyAvg : null;
  const buyAvgDiffPct =
    buyAvgDiff !== null && start.buyAvg !== null && start.buyAvg > 0
      ? (buyAvgDiff / start.buyAvg) * 100
      : null;

  const sellAvgDiff =
    latest.sellAvg !== null && start.sellAvg !== null ? latest.sellAvg - start.sellAvg : null;
  const sellAvgDiffPct =
    sellAvgDiff !== null && start.sellAvg !== null && start.sellAvg > 0
      ? (sellAvgDiff / start.sellAvg) * 100
      : null;

  const closeDiff = latest.close - start.close;
  const closeDiffPct = start.close > 0 ? (closeDiff / start.close) * 100 : 0;
  const ratioDiff = latest.ratio - start.ratio;

  return {
    startDate: start.date,
    latestDate: latest.date,
    startDisplayDate: start.displayDate,
    latestDisplayDate: latest.displayDate,
    recordCount: records.length,
    buyAvg: latest.buyAvg,
    buyAvgDiff,
    buyAvgDiffPct,
    buyPnL: latest.buyPnL,
    sellAvg: latest.sellAvg,
    sellAvgDiff,
    sellAvgDiffPct,
    sellPnL: latest.sellPnL,
    close: latest.close,
    closeDiff,
    closeDiffPct,
    minClose,
    maxClose,
    ratio: latest.ratio,
    ratioDiff,
    buyShares: latest.buyShares,
    sellShares: latest.sellShares,
  };
}
