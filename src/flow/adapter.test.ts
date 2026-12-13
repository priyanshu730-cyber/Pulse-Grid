import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptSnapshotToRadarStocks,
  buildFlowGeometries,
  buildFlowQuadtree,
  buildSectorTrunks,
  detectBuildupFlips,
  getCardSlotForRank,
} from './adapter.ts';
import { computeCompositeScore, stabilizeRanking } from './scoring.ts';

test('adaptSnapshotToRadarStocks generates 200 stocks with Top 20 Bullish, Top 20 Bearish, and Top 3 each', () => {
  const result = adaptSnapshotToRadarStocks(null, 200, '15m');

  assert.equal(result.allStocks.length, 200);
  assert.equal(result.top20Bull.length, 20);
  assert.equal(result.top20Bear.length, 20);
  assert.equal(result.top3Bull.length, 3);
  assert.equal(result.top3Bear.length, 3);

  // Ranks must be monotonically 1..20 on both sides
  assert.equal(result.top20Bull[0].rank, 1);
  assert.equal(result.top20Bull[19].rank, 20);
  assert.equal(result.top20Bear[0].rank, 1);
  assert.equal(result.top20Bear[19].rank, 20);

  // Every stock satisfies strict numeric contract including transparent composite score
  for (const s of [...result.top20Bull, ...result.top20Bear]) {
    assert.ok(Number.isFinite(s.ltp) && s.ltp > 0, `${s.symbol} ltp valid`);
    assert.ok(Number.isFinite(s.vwap) && s.vwap > 0, `${s.symbol} vwap valid`);
    assert.ok(Number.isFinite(s.rr) && s.rr > 0, `${s.symbol} rr valid`);
    assert.ok(s.compositeScore > 0 && s.compositeScore <= 100, `${s.symbol} compositeScore valid`);
    assert.ok(s.ob.low <= s.ob.high, `${s.symbol} ob ordered`);
    assert.ok(s.zone.low <= s.zone.high, `${s.symbol} zone ordered`);
    assert.ok(s.candles.length >= 10, `${s.symbol} has candles`);
    assert.ok(s.volumeProfile.length >= 8, `${s.symbol} has volumeProfile`);
  }
});

test('buildFlowGeometries produces 4-stage sector-to-stock branching with exact card slot exits and quadtree hit-test', () => {
  const { bullStocks, bearStocks, sectorBands } = adaptSnapshotToRadarStocks(null, 200, '15m');
  const trunks = buildSectorTrunks(sectorBands);
  const geometries = buildFlowGeometries(bullStocks, bearStocks, 100, sectorBands);

  assert.equal(trunks.length, sectorBands.length);
  assert.equal(geometries.length, Math.min(100, bullStocks.length) + Math.min(100, bearStocks.length));

  // Every branch must have a unique stock symbol
  const symbols = new Set(geometries.map((g) => g.symbol));
  assert.equal(symbols.size, geometries.length, 'Every stock must have its own independent branch');

  const bullTop1 = geometries.find((g) => g.side === 'bull' && g.rank === 1)!;
  const bearTop1 = geometries.find((g) => g.side === 'bear' && g.rank === 1)!;

  assert.ok(bullTop1.funnelY < 0.5 && bullTop1.exitY < 0.5, 'Bullish branch terminates in upper half');
  assert.ok(bearTop1.funnelY > 0.5 && bearTop1.exitY > 0.5, 'Bearish branch terminates in lower half');
  assert.equal(bullTop1.cardColumn, 4, 'Rank #1 maps to Col 4');
  assert.equal(bullTop1.exitY, getCardSlotForRank(1, 'bull').exitY, 'Exit Y matches exact card slot');
  assert.ok(bullTop1.secondaryPoints && bullTop1.secondaryPoints.length > 5, 'Top 20 has secondary harmonic split path');

  const tree = buildFlowQuadtree(geometries, 600, 500);
  const targetPt = bullTop1.points[Math.floor(bullTop1.points.length / 2)];
  const hit = tree.find(targetPt.x * 600, targetPt.y * 500, 20);

  assert.ok(hit, 'Quadtree should locate nearby curve point');
  assert.equal(hit!.symbol, bullTop1.symbol);
});

test('computeCompositeScore and stabilizeRanking reward stronger setups and resist noise flips', () => {
  const strong = computeCompositeScore({
    changePct: 4.1,
    relativeStrength: 92,
    volumeRatio: 2.6,
    volatilityPct: 1.9,
    trendAligned: true,
    oiChangePct: 9.2,
    buildupCategory: 'LONG_BUILDUP',
    signalStrength: 90,
    isBackendLive: true,
  });
  const weak = computeCompositeScore({
    changePct: 0.4,
    relativeStrength: 42,
    volumeRatio: 0.7,
    volatilityPct: 4.2,
    trendAligned: false,
    oiChangePct: 0.5,
    buildupCategory: 'LONG_UNWINDING',
    signalStrength: 38,
    isBackendLive: false,
  });

  assert.ok(strong.total > weak.total + 25, 'Strong setup clearly outscores weak setup');

  const prev = new Map<string, number>([
    ['AAA', 1],
    ['BBB', 2],
  ]);
  // Tiny 0.5pt score nudge stays within 2.4pt hysteresis margin -> preserves stable order
  const stable = stabilizeRanking(
    [
      { symbol: 'BBB', compositeScore: 81.5 },
      { symbol: 'AAA', compositeScore: 81.0 },
    ],
    prev,
    2.4,
  );
  assert.equal(stable[0].symbol, 'AAA');
  assert.equal(stable[1].symbol, 'BBB');
});

test('detectBuildupFlips detects LONG <-> SHORT flips accurately', () => {
  const { top3Bull } = adaptSnapshotToRadarStocks(null, 40, '15m');
  const prev = new Map<string, 'LONG' | 'SHORT'>();
  prev.set(top3Bull[0].symbol, 'SHORT');
  prev.set(top3Bull[1].symbol, 'LONG');

  const flips = detectBuildupFlips(prev, top3Bull);
  assert.equal(flips[top3Bull[0].symbol], 'bull');
  assert.equal(flips[top3Bull[1].symbol], undefined);
});
