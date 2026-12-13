import type {
  BuildupCategory,
  Direction,
  LiquidityLevel,
  OhlcCandle,
  OrderBlockConfig,
  OrderBlockStatus,
  OrderBlockZone,
  OptionChainRow,
  RiskCalcInput,
  RiskCalcOutput,
  StructureEvent,
  SupportResistanceLevels,
  Timeframe,
} from './types.ts';

export const DEFAULT_OB_CONFIG: OrderBlockConfig = {
  minDisplacementRatio: 1.45,
  minVolumeRatio: 1.15,
  swingLookback: 4,
};

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Classifies futures price + open interest change into derivatives build-up regime.
 */
export function classifyBuildup(priceChangePct: number, oiChangePct: number): BuildupCategory {
  const priceEps = 0.05;
  const oiEps = 0.25;
  if (Math.abs(priceChangePct) < priceEps && Math.abs(oiChangePct) < oiEps) {
    return 'NEUTRAL';
  }
  if (priceChangePct >= 0 && oiChangePct >= 0) return 'LONG_BUILDUP';
  if (priceChangePct < 0 && oiChangePct >= 0) return 'SHORT_BUILDUP';
  if (priceChangePct >= 0 && oiChangePct < 0) return 'SHORT_COVERING';
  return 'LONG_UNWINDING';
}

export function buildupLabel(buildup: BuildupCategory): string {
  switch (buildup) {
    case 'LONG_BUILDUP':
      return 'LONG BUILD-UP';
    case 'SHORT_BUILDUP':
      return 'SHORT BUILD-UP';
    case 'SHORT_COVERING':
      return 'SHORT COVERING';
    case 'LONG_UNWINDING':
      return 'LONG UNWINDING';
    default:
      return 'BALANCED';
  }
}

export function classifyDirection(changePct: number, relativeStrength: number): Direction {
  if (changePct >= 0.25 || relativeStrength >= 58) return 'BULLISH';
  if (changePct <= -0.25 || relativeStrength <= 42) return 'BEARISH';
  return 'NEUTRAL';
}

/**
 * Simple Moving Average
 */
export function calculateSMA(values: number[], period: number): (number | null)[] {
  if (period <= 0) return values.map(() => null);
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = round2(sum / period);
  }
  return out;
}

/**
 * Exponential Moving Average
 */
export function calculateEMA(values: number[], period: number): (number | null)[] {
  if (period <= 0 || values.length === 0) return values.map(() => null);
  const out: (number | null)[] = new Array(values.length).fill(null);
  const k = 2 / (period + 1);
  let sum = 0;
  let ema: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (i < period) {
      sum += values[i];
      if (i === period - 1) {
        ema = sum / period;
        out[i] = round2(ema);
      }
    } else if (ema !== null) {
      ema = values[i] * k + ema * (1 - k);
      out[i] = round2(ema);
    }
  }
  return out;
}

/**
 * Relative Strength Index (Wilder smoothing)
 */
export function calculateRSI(closes: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;

  out[period] = avgLoss === 0 ? 100 : round2(100 - 100 / (1 + avgGain / avgLoss));

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : round2(100 - 100 / (1 + avgGain / avgLoss));
  }
  return out;
}

/**
 * MACD (12, 26, 9)
 */
export function calculateMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const emaFast = calculateEMA(closes, fast);
  const emaSlow = calculateEMA(closes, slow);
  const macd: (number | null)[] = closes.map((_, i) =>
    emaFast[i] !== null && emaSlow[i] !== null ? round2(emaFast[i]! - emaSlow[i]!) : null,
  );

  const validMacd: number[] = [];
  const validIndices: number[] = [];
  macd.forEach((v, idx) => {
    if (v !== null) {
      validMacd.push(v);
      validIndices.push(idx);
    }
  });

  const sigValues = calculateEMA(validMacd, signalPeriod);
  const signal: (number | null)[] = new Array(closes.length).fill(null);
  const histogram: (number | null)[] = new Array(closes.length).fill(null);

  sigValues.forEach((sv, idx) => {
    const targetIdx = validIndices[idx];
    if (sv !== null && macd[targetIdx] !== null) {
      signal[targetIdx] = sv;
      histogram[targetIdx] = round2(macd[targetIdx]! - sv);
    }
  });

  return { macd, signal, histogram };
}

/**
 * Cumulative session VWAP
 */
export function calculateVWAP(candles: OhlcCandle[]): number[] {
  let cumPv = 0;
  let cumVol = 0;
  return candles.map((c) => {
    const typical = (c.high + c.low + c.close) / 3;
    cumPv += typical * c.volume;
    cumVol += c.volume;
    return cumVol > 0 ? round2(cumPv / cumVol) : round2(typical);
  });
}

/**
 * Bollinger Bands (20, 2)
 */
export function calculateBollingerBands(
  closes: number[],
  period = 20,
  stdDevMultiplier = 2,
): {
  middle: (number | null)[];
  upper: (number | null)[];
  lower: (number | null)[];
} {
  const middle = calculateSMA(closes, period);
  const upper: (number | null)[] = new Array(closes.length).fill(null);
  const lower: (number | null)[] = new Array(closes.length).fill(null);

  for (let i = period - 1; i < closes.length; i++) {
    const mean = middle[i]!;
    let sumSq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sumSq += (closes[j] - mean) ** 2;
    }
    const sd = Math.sqrt(sumSq / period);
    upper[i] = round2(mean + stdDevMultiplier * sd);
    lower[i] = round2(mean - stdDevMultiplier * sd);
  }
  return { middle, upper, lower };
}

/**
 * Standard Pivot + Support/Resistance + Demand/Supply bounds from OHLC history.
 */
export function calculateSupportResistance(
  candles: OhlcCandle[],
  ltp: number,
): SupportResistanceLevels {
  if (candles.length === 0) {
    return {
      s1: round2(ltp * 0.985),
      s2: round2(ltp * 0.97),
      r1: round2(ltp * 1.015),
      r2: round2(ltp * 1.03),
      pivot: round2(ltp),
      demandLow: round2(ltp * 0.982),
      demandHigh: round2(ltp * 0.991),
      supplyLow: round2(ltp * 1.009),
      supplyHigh: round2(ltp * 1.019),
    };
  }

  const window = candles.slice(-24);
  const high = Math.max(...window.map((c) => c.high));
  const low = Math.min(...window.map((c) => c.low));
  const close = window[window.length - 1].close;
  const pivot = (high + low + close) / 3;
  const range = Math.max(high - low, ltp * 0.018);

  const rawR1 = 2 * pivot - low;
  const rawS1 = 2 * pivot - high;
  const r1 = Math.max(rawR1, ltp + range * 0.42);
  const r2 = Math.max(pivot + range, r1 + range * 0.55);
  const s1 = Math.min(rawS1, ltp - range * 0.28);
  const s2 = Math.min(pivot - range, s1 - range * 0.45);

  return {
    s1: round2(s1),
    s2: round2(s2),
    r1: round2(r1),
    r2: round2(r2),
    pivot: round2(pivot),
    demandLow: round2(Math.min(s1, ltp - range * 0.34)),
    demandHigh: round2(Math.min(ltp * 0.996, s1 + range * 0.14)),
    supplyLow: round2(Math.max(ltp * 1.004, r1 - range * 0.14)),
    supplyHigh: round2(Math.max(r1, ltp + range * 0.34)),
  };
}

/**
 * Detects market structure breaks (BOS & CHoCH) from fractal swing highs/lows.
 */
export function detectMarketStructure(
  candles: OhlcCandle[],
  lookback = 3,
): {
  swingHighs: { index: number; price: number; time: number }[];
  swingLows: { index: number; price: number; time: number }[];
  events: StructureEvent[];
} {
  const swingHighs: { index: number; price: number; time: number }[] = [];
  const swingLows: { index: number; price: number; time: number }[] = [];
  const events: StructureEvent[] = [];

  if (candles.length < lookback * 2 + 1) {
    return { swingHighs, swingLows, events };
  }

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= lookback; k++) {
      if (candles[i].high <= candles[i - k].high || candles[i].high < candles[i + k].high) {
        isHigh = false;
      }
      if (candles[i].low >= candles[i - k].low || candles[i].low > candles[i + k].low) {
        isLow = false;
      }
    }
    if (isHigh) swingHighs.push({ index: i, price: candles[i].high, time: candles[i].time });
    if (isLow) swingLows.push({ index: i, price: candles[i].low, time: candles[i].time });
  }

  let currentTrend: 'BULLISH' | 'BEARISH' | null = null;
  let lastHigh = swingHighs[0];
  let lastLow = swingLows[0];

  for (let i = lookback + 1; i < candles.length; i++) {
    const c = candles[i];
    const newerHigh = swingHighs.find((s) => s.index === i - lookback);
    if (newerHigh) lastHigh = newerHigh;
    const newerLow = swingLows.find((s) => s.index === i - lookback);
    if (newerLow) lastLow = newerLow;

    if (lastHigh && c.close > lastHigh.price && i > lastHigh.index) {
      const eventType: 'BOS' | 'CHOCH' = currentTrend === 'BEARISH' ? 'CHOCH' : 'BOS';
      events.push({
        type: eventType,
        direction: 'BULLISH',
        price: round2(c.close),
        time: c.time,
        brokenSwingPrice: round2(lastHigh.price),
      });
      currentTrend = 'BULLISH';
      lastHigh = { index: i, price: c.high, time: c.time };
    } else if (lastLow && c.close < lastLow.price && i > lastLow.index) {
      const eventType: 'BOS' | 'CHOCH' = currentTrend === 'BULLISH' ? 'CHOCH' : 'BOS';
      events.push({
        type: eventType,
        direction: 'BEARISH',
        price: round2(c.close),
        time: c.time,
        brokenSwingPrice: round2(lastLow.price),
      });
      currentTrend = 'BEARISH';
      lastLow = { index: i, price: c.low, time: c.time };
    }
  }

  return { swingHighs, swingLows, events };
}

/**
 * Rule-based Order Block Detection Engine.
 * Identifies the last opposing candle prior to a high-displacement, volume-confirmed
 * impulse candle, then evaluates lifecycle status (FRESH / TESTED / MITIGATED / INVALIDATED).
 * Note: Algorithmic price-action zone detection only; does not claim verified institutional intent.
 */
export function detectOrderBlocks(
  symbol: string,
  timeframe: Timeframe,
  candles: OhlcCandle[],
  config: OrderBlockConfig = DEFAULT_OB_CONFIG,
): OrderBlockZone[] {
  if (candles.length < 10) return [];

  const bodies = candles.map((c) => Math.abs(c.close - c.open));
  const avgBody = bodies.reduce((a, b) => a + b, 0) / bodies.length || 0.01;
  const avgVol = candles.reduce((a, c) => a + c.volume, 0) / candles.length || 1;
  const structure = detectMarketStructure(candles, Math.max(2, Math.min(config.swingLookback, 5)));

  const zones: OrderBlockZone[] = [];

  for (let i = 2; i < candles.length - 1; i++) {
    const prev = candles[i - 1];
    const imp = candles[i];
    const impBody = Math.abs(imp.close - imp.open);
    const displacementRatio = impBody / avgBody;
    const volumeRatio = imp.volume / avgVol;

    if (displacementRatio < config.minDisplacementRatio || volumeRatio < config.minVolumeRatio) {
      continue;
    }

    const isBullishImpulse = imp.close > imp.open && prev.close < prev.open;
    const isBearishImpulse = imp.close < imp.open && prev.close > prev.open;

    if (!isBullishImpulse && !isBearishImpulse) continue;

    const type: 'BULLISH' | 'BEARISH' = isBullishImpulse ? 'BULLISH' : 'BEARISH';
    const high = round2(prev.high);
    const low = round2(prev.low);
    const midpoint = round2((high + low) / 2);

    // Evaluate lifecycle on subsequent candles
    let status: OrderBlockStatus = 'FRESH';
    let touches = 0;
    for (let j = i + 1; j < candles.length; j++) {
      const future = candles[j];
      if (type === 'BULLISH') {
        if (future.close < low) {
          status = 'INVALIDATED';
          break;
        }
        if (future.low <= high) {
          touches++;
          if (future.low <= midpoint) {
            status = 'MITIGATED';
          } else if (status === 'FRESH') {
            status = 'TESTED';
          }
        }
      } else {
        if (future.close > high) {
          status = 'INVALIDATED';
          break;
        }
        if (future.high >= low) {
          touches++;
          if (future.high >= midpoint) {
            status = 'MITIGATED';
          } else if (status === 'FRESH') {
            status = 'TESTED';
          }
        }
      }
    }

    const nearbyEvents = structure.events.filter(
      (ev) => ev.direction === type && ev.time >= prev.time && ev.time <= candles[Math.min(candles.length - 1, i + 4)].time,
    );
    const hasBos = nearbyEvents.some((ev) => ev.type === 'BOS');
    const hasChoch = nearbyEvents.some((ev) => ev.type === 'CHOCH');

    const displacementPct = round2((impBody / Math.max(prev.close, 1)) * 100);
    const freshnessBonus = status === 'FRESH' ? 18 : status === 'TESTED' ? 8 : status === 'MITIGATED' ? -8 : -25;
    const structureBonus = (hasBos ? 12 : 0) + (hasChoch ? 14 : 0);
    const strength = clamp(
      Math.round(40 + displacementRatio * 12 + volumeRatio * 10 + freshnessBonus + structureBonus - touches * 3),
      15,
      98,
    );

    zones.push({
      id: `${symbol}-${timeframe}-${type}-${prev.time}`,
      symbol,
      timeframe,
      type,
      zoneKind: type === 'BULLISH' ? 'DEMAND' : 'SUPPLY',
      high,
      low,
      midpoint,
      candleTime: prev.time,
      impulseTime: imp.time,
      status,
      strength,
      volumeRatio: round2(volumeRatio),
      displacementPct,
      hasBos,
      hasChoch,
      ruleSummary: `${type === 'BULLISH' ? 'Down-close' : 'Up-close'} base candle before ${round2(displacementRatio)}x body impulse (${round2(volumeRatio)}x avg vol)${hasChoch ? ' + CHoCH' : hasBos ? ' + BOS' : ''}`,
    });
  }

  // Return most recent & strongest zones first (deduped by closeness)
  return zones.sort((a, b) => b.candleTime - a.candleTime).slice(0, 8);
}

/**
 * Liquidity Analysis Engine.
 * Detects swing highs/lows, Equal Highs (EQH), Equal Lows (EQL), Buy-Side Liquidity (BSL),
 * Sell-Side Liquidity (SSL), and Liquidity Sweeps (wick pierce + close back inside).
 */
export function detectLiquidityZones(
  symbol: string,
  candles: OhlcCandle[],
  equalTolerancePct = 0.25,
): LiquidityLevel[] {
  if (candles.length < 10) return [];
  const { swingHighs, swingLows } = detectMarketStructure(candles, 3);
  const levels: LiquidityLevel[] = [];

  const clusterSwings = (
    swings: { index: number; price: number; time: number }[],
    isHigh: boolean,
  ) => {
    const used = new Set<number>();
    for (let i = 0; i < swings.length; i++) {
      if (used.has(i)) continue;
      const base = swings[i];
      const cluster = [base];
      used.add(i);

      for (let j = i + 1; j < swings.length; j++) {
        if (used.has(j)) continue;
        const diffPct = (Math.abs(swings[j].price - base.price) / base.price) * 100;
        if (diffPct <= equalTolerancePct) {
          cluster.push(swings[j]);
          used.add(j);
        }
      }

      const avgPrice = round2(cluster.reduce((s, p) => s + p.price, 0) / cluster.length);
      const lastItem = cluster[cluster.length - 1];
      let swept = false;
      let sweepTime: number | undefined;

      for (let k = lastItem.index + 1; k < candles.length; k++) {
        const c = candles[k];
        if (isHigh && c.high > avgPrice && c.close < avgPrice) {
          swept = true;
          sweepTime = c.time;
          break;
        }
        if (!isHigh && c.low < avgPrice && c.close > avgPrice) {
          swept = true;
          sweepTime = c.time;
          break;
        }
      }

      const isEqualCluster = cluster.length >= 2;
      const kind = isHigh
        ? isEqualCluster
          ? 'EQH'
          : cluster[0].index >= candles.length - 18
            ? 'BSL'
            : 'SWING_HIGH'
        : isEqualCluster
          ? 'EQL'
          : cluster[0].index >= candles.length - 18
            ? 'SSL'
            : 'SWING_LOW';

      const concentrationScore = clamp(
        52 + cluster.length * 16 + (swept ? 12 : 0) + (kind === 'BSL' || kind === 'SSL' ? 8 : 0),
        35,
        97,
      );

      levels.push({
        id: `${symbol}-${kind}-${lastItem.time}`,
        symbol,
        kind,
        price: avgPrice,
        touches: cluster.length,
        firstTime: cluster[0].time,
        lastTime: lastItem.time,
        swept,
        sweepTime,
        concentrationScore,
        breakoutPotential: concentrationScore >= 78 ? 'HIGH' : concentrationScore >= 60 ? 'MEDIUM' : 'LOW',
        note: swept
          ? `Calculated ${kind} swept via wick rejection (estimated stop cluster)`
          : isEqualCluster
            ? `${cluster.length} aligned swings within ${equalTolerancePct}% tolerance (calculated level)`
            : `Fractal ${isHigh ? 'buy-side' : 'sell-side'} swing pool (calculated level)`,
      });
    }
  };

  clusterSwings(swingHighs, true);
  clusterSwings(swingLows, false);

  return levels.sort((a, b) => b.concentrationScore - a.concentrationScore).slice(0, 10);
}

/**
 * Calculates Max Pain strike from an option chain snapshot.
 */
export function calculateMaxPain(chain: OptionChainRow[]): number {
  if (chain.length === 0) return 0;
  let minPayout = Infinity;
  let maxPainStrike = chain[0].strike;

  for (const candidate of chain) {
    let totalPayout = 0;
    for (const row of chain) {
      if (candidate.strike > row.strike) {
        totalPayout += (candidate.strike - row.strike) * row.callOi;
      } else if (candidate.strike < row.strike) {
        totalPayout += (row.strike - candidate.strike) * row.putOi;
      }
    }
    if (totalPayout < minPayout) {
      minPayout = totalPayout;
      maxPainStrike = candidate.strike;
    }
  }
  return maxPainStrike;
}

/**
 * Calculates Put-Call Ratio (PCR) from total put OI / total call OI.
 */
export function calculatePCR(chain: OptionChainRow[]): number {
  const totalPut = chain.reduce((s, r) => s + r.putOi, 0);
  const totalCall = chain.reduce((s, r) => s + r.callOi, 0);
  if (totalCall <= 0) return 1;
  return round2(totalPut / totalCall);
}

/**
 * Position Sizing & Risk/Reward Calculator.
 */
export function calculateRiskMetrics(input: RiskCalcInput): RiskCalcOutput {
  const capital = Math.max(0, input.capital);
  const riskPct = clamp(input.riskPct, 0.05, 100);
  const leverage = Math.max(1, input.leverage ?? 1);
  const direction: 'LONG' | 'SHORT' = input.targetPrice >= input.entryPrice ? 'LONG' : 'SHORT';

  const riskPerShare = Math.abs(input.entryPrice - input.stopLoss);
  const rewardPerShare = Math.abs(input.targetPrice - input.entryPrice);
  const maxCapitalAtRisk = round2((capital * riskPct) / 100);

  const rawQty = riskPerShare > 0 ? Math.floor(maxCapitalAtRisk / riskPerShare) : 0;
  const maxAffordableQty =
    input.entryPrice > 0 ? Math.floor((capital * leverage) / input.entryPrice) : 0;
  const positionSize = Math.max(0, Math.min(rawQty, maxAffordableQty));

  const positionValue = round2(positionSize * input.entryPrice);
  const marginRequired = round2(positionValue / leverage);
  const potentialLoss = round2(positionSize * riskPerShare);
  const potentialProfit = round2(positionSize * rewardPerShare);
  const riskRewardRatio = riskPerShare > 0 ? round2(rewardPerShare / riskPerShare) : 0;
  const breakevenWinRatePct =
    riskRewardRatio > 0 ? round2((1 / (1 + riskRewardRatio)) * 100) : 100;

  return {
    direction,
    riskPerShare: round2(riskPerShare),
    rewardPerShare: round2(rewardPerShare),
    riskRewardRatio,
    maxCapitalAtRisk,
    positionSize,
    positionValue,
    marginRequired,
    potentialProfit,
    potentialLoss,
    breakevenWinRatePct,
  };
}

/**
 * Computes normalized horizontal volume profile buckets (10 bins) for card display.
 */
export function computeVolumeProfile(candles: OhlcCandle[], bins = 10): number[] {
  if (candles.length === 0) return new Array(bins).fill(0.3);
  const minP = Math.min(...candles.map((c) => c.low));
  const maxP = Math.max(...candles.map((c) => c.high));
  const span = Math.max(maxP - minP, 0.01);
  const buckets = new Array(bins).fill(0);

  for (const c of candles) {
    const mid = (c.high + c.low) / 2;
    const idx = clamp(Math.floor(((mid - minP) / span) * bins), 0, bins - 1);
    buckets[idx] += c.volume;
  }

  const maxBucket = Math.max(...buckets, 1);
  return buckets.map((b) => round2(Math.max(0.12, b / maxBucket)));
}
