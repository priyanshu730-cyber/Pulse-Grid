import type { BuildupCategory } from '../engine/types.ts';

export interface ScoringWeights {
  priceMomentum: number;
  relativeStrength: number;
  volumeRatio: number;
  priceChange: number;
  volatility: number;
  technicalTrend: number;
  oiChange: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  priceMomentum: 0.22,
  relativeStrength: 0.20,
  volumeRatio: 0.16,
  priceChange: 0.14,
  volatility: 0.08,
  technicalTrend: 0.10,
  oiChange: 0.10,
};

export interface ScoreInput {
  changePct: number;
  relativeStrength: number;
  volumeRatio: number;
  volatilityPct: number;
  trendAligned: boolean;
  oiChangePct?: number;
  buildupCategory: BuildupCategory;
  signalStrength: number;
  isBackendLive?: boolean;
}

export interface ScoreBreakdown {
  total: number;
  momentumScore: number;
  rsScore: number;
  volumeScore: number;
  changeScore: number;
  volatilityScore: number;
  trendScore: number;
  oiScore: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Transparent, deterministic composite ranking score (0..100) calculated from:
 * price momentum, relative strength, volume ratio, price change, volatility,
 * technical trend alignment, and open-interest change (when available).
 * Does not claim or fabricate confirmed institutional FII/DII trade flow.
 */
export function computeCompositeScore(
  input: ScoreInput,
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS,
): ScoreBreakdown {
  const absChg = Math.abs(input.changePct);
  const momentumScore = clamp(input.signalStrength, 0, 100);
  const rsScore = clamp(
    input.changePct >= 0 ? input.relativeStrength : 100 - input.relativeStrength,
    0,
    100,
  );
  const volumeScore = clamp((input.volumeRatio / 3.2) * 100, 0, 100);
  const changeScore = clamp((absChg / 5.5) * 100, 0, 100);
  // Healthy institutional-grade volatility sweet spot (0.8%..3.2%) scores highest
  const volatilityScore = clamp(100 - Math.abs(input.volatilityPct - 1.8) * 28, 15, 100);
  const trendScore = input.trendAligned ? 92 : 42;

  const hasOi = typeof input.oiChangePct === 'number' && Number.isFinite(input.oiChangePct);
  let oiScore = 50;
  if (hasOi) {
    const absOi = Math.abs(input.oiChangePct!);
    const alignedBuildup =
      input.buildupCategory === 'LONG_BUILDUP' || input.buildupCategory === 'SHORT_BUILDUP';
    oiScore = clamp((absOi / 12) * 100 + (alignedBuildup ? 18 : 0), 10, 100);
  }

  const rawWeighted =
    momentumScore * weights.priceMomentum +
    rsScore * weights.relativeStrength +
    volumeScore * weights.volumeRatio +
    changeScore * weights.priceChange +
    volatilityScore * weights.volatility +
    trendScore * weights.technicalTrend +
    oiScore * weights.oiChange;

  // Small priority boost for live backend quotes so primary instruments stay prominent
  const liveBonus = input.isBackendLive ? 4.5 : 0;
  const total = Math.round(clamp(rawWeighted + liveBonus, 1, 100) * 10) / 10;

  return {
    total,
    momentumScore: Math.round(momentumScore),
    rsScore: Math.round(rsScore),
    volumeScore: Math.round(volumeScore),
    changeScore: Math.round(changeScore),
    volatilityScore: Math.round(volatilityScore),
    trendScore: Math.round(trendScore),
    oiScore: Math.round(oiScore),
  };
}

/**
 * Applies gentle rank hysteresis using previous rank positions so live 5s updates
 * do not randomly scramble branch or card positions on tiny ±0.2pt noise fluctuations.
 */
export function stabilizeRanking<T extends { symbol: string; compositeScore: number }>(
  items: T[],
  previousRankMap: Map<string, number>,
  hysteresisMargin = 2.4,
): T[] {
  return [...items].sort((a, b) => {
    const scoreDiff = b.compositeScore - a.compositeScore;
    if (Math.abs(scoreDiff) > hysteresisMargin) {
      return scoreDiff;
    }
    const prevA = previousRankMap.get(a.symbol);
    const prevB = previousRankMap.get(b.symbol);
    if (prevA !== undefined && prevB !== undefined && prevA !== prevB) {
      return prevA - prevB;
    }
    if (scoreDiff !== 0) return scoreDiff;
    return a.symbol.localeCompare(b.symbol);
  });
}
