import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateMaxPain,
  calculatePCR,
  calculateRiskMetrics,
  calculateRSI,
  calculateSMA,
  calculateVWAP,
  classifyBuildup,
  detectLiquidityZones,
  detectOrderBlocks,
} from './marketMath';
import type { OhlcCandle, OptionChainRow } from './types';

test('classifyBuildup identifies all four futures OI regimes accurately', () => {
  assert.equal(classifyBuildup(1.8, 5.4), 'LONG_BUILDUP');
  assert.equal(classifyBuildup(-1.5, 4.2), 'SHORT_BUILDUP');
  assert.equal(classifyBuildup(1.2, -3.1), 'SHORT_COVERING');
  assert.equal(classifyBuildup(-0.9, -2.5), 'LONG_UNWINDING');
  assert.equal(classifyBuildup(0.01, 0.05), 'NEUTRAL');
});

test('SMA, EMA, RSI, MACD, VWAP, and Bollinger Bands compute valid series', () => {
  const closes = Array.from({ length: 40 }, (_, i) => 100 + i * 1.5 + (i % 3 === 0 ? -0.8 : 0.6));
  const sma10 = calculateSMA(closes, 10);
  const ema10 = calculateEMA(closes, 10);
  const rsi14 = calculateRSI(closes, 14);
  const macd = calculateMACD(closes);
  const bb = calculateBollingerBands(closes, 20, 2);

  assert.equal(sma10[8], null);
  assert.ok(sma10[9] !== null && sma10[39]! > sma10[9]!);
  assert.ok(ema10[39]! > ema10[9]!);
  assert.ok(rsi14[39]! > 60 && rsi14[39]! <= 100);
  assert.ok(macd.macd[39]! > 0);
  assert.ok(bb.upper[39]! > bb.middle[39]! && bb.middle[39]! > bb.lower[39]!);

  const candles: OhlcCandle[] = closes.map((c, idx) => ({
    time: 1700000000 + idx * 900,
    open: c - 0.5,
    high: c + 1,
    low: c - 1,
    close: c,
    volume: 10000 + idx * 500,
  }));
  const vwap = calculateVWAP(candles);
  assert.equal(vwap.length, candles.length);
  assert.ok(vwap[vwap.length - 1] > vwap[0]);
});

test('detectOrderBlocks finds bullish order block with displacement and evaluates status', () => {
  const baseTime = 1700000000;
  const candles: OhlcCandle[] = [];
  for (let i = 0; i < 12; i++) {
    candles.push({
      time: baseTime + i * 300,
      open: 100,
      high: 101,
      low: 99,
      close: 100.3,
      volume: 1000,
    });
  }
  // Down-close base candle (order block candidate)
  candles.push({
    time: baseTime + 12 * 300,
    open: 101,
    high: 101.2,
    low: 98.5,
    close: 99,
    volume: 1400,
  });
  // Strong bullish displacement candle with high volume
  candles.push({
    time: baseTime + 13 * 300,
    open: 99.1,
    high: 107.5,
    low: 99,
    close: 107,
    volume: 4200,
  });
  // Follow-through staying above zone -> FRESH
  candles.push({
    time: baseTime + 14 * 300,
    open: 107,
    high: 109,
    low: 106,
    close: 108.5,
    volume: 1600,
  });

  const blocks = detectOrderBlocks('RELIANCE', '5m', candles);
  assert.ok(blocks.length >= 1, 'Expected at least one bullish order block');
  const bullOb = blocks.find((b) => b.type === 'BULLISH');
  assert.ok(bullOb, 'Expected BULLISH order block');
  assert.equal(bullOb.status, 'FRESH');
  assert.equal(bullOb.low, 98.5);
  assert.equal(bullOb.high, 101.2);
});

test('detectLiquidityZones detects Equal Highs and liquidity sweeps', () => {
  const baseTime = 1700000000;
  const prices = [
    100, 101, 103, 105, 102, 100, 99,
    101, 103, 105.05, 102, 100, 99,
    101, 104, 103, 102, 101, 100,
  ];
  const candles: OhlcCandle[] = prices.map((p, idx) => ({
    time: baseTime + idx * 300,
    open: p - 0.5,
    high: p + 0.5,
    low: p - 1,
    close: p,
    volume: 2000,
  }));
  // Add a sweep candle that wicks above 105.55 and closes back at 104
  candles.push({
    time: baseTime + candles.length * 300,
    open: 103,
    high: 106.2,
    low: 102.5,
    close: 104,
    volume: 5000,
  });

  const zones = detectLiquidityZones('HDFCBANK', candles, 0.3);
  const eqh = zones.find((z) => z.kind === 'EQH');
  assert.ok(eqh, 'Expected Equal Highs (EQH) cluster');
  assert.equal(eqh.touches, 2);
  assert.equal(eqh.swept, true);
});

test('calculateMaxPain and calculatePCR compute accurate derivatives metrics', () => {
  const chain: OptionChainRow[] = [
    { strike: 24000, callOi: 50000, callOiChg: 5000, callLtp: 280, callIv: 13, putOi: 180000, putOiChg: 12000, putLtp: 40, putIv: 14 },
    { strike: 24100, callOi: 110000, callOiChg: 15000, callLtp: 190, callIv: 12.5, putOi: 160000, putOiChg: 8000, putLtp: 80, putIv: 13.5 },
    { strike: 24200, callOi: 220000, callOiChg: 25000, callLtp: 110, callIv: 12, putOi: 90000, putOiChg: -4000, putLtp: 160, putIv: 13 },
  ];
  assert.equal(calculateMaxPain(chain), 24100);
  assert.equal(calculatePCR(chain), 1.13);
});

test('calculateRiskMetrics computes position size, R:R, and breakeven accurately', () => {
  const res = calculateRiskMetrics({
    capital: 500000,
    riskPct: 1,
    entryPrice: 1000,
    stopLoss: 980,
    targetPrice: 1060,
    leverage: 1,
  });
  assert.equal(res.direction, 'LONG');
  assert.equal(res.riskPerShare, 20);
  assert.equal(res.rewardPerShare, 60);
  assert.equal(res.riskRewardRatio, 3);
  assert.equal(res.maxCapitalAtRisk, 5000);
  assert.equal(res.positionSize, 250);
  assert.equal(res.potentialProfit, 15000);
  assert.equal(res.potentialLoss, 5000);
  assert.equal(res.breakevenWinRatePct, 25);
});
