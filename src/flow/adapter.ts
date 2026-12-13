import { scaleLinear } from 'd3-scale';
import { quadtree, type Quadtree } from 'd3-quadtree';
import { curveBasis, line } from 'd3-shape';
import type { BuildupCategory, MarketQuote, MarketSnapshotPayload, SectorSummary, Timeframe } from '../engine/types.ts';
import { computeCompositeScore, stabilizeRanking } from './scoring.ts';
import type {
  FlowCurveGeometry,
  FlowCurvePoint,
  FlowSectorBand,
  RadarCandle,
  SectorTrunkGeometry,
  Stock,
  VolumeProfileBin,
} from './types.ts';

// Module-level rank hysteresis cache so live 5s updates preserve stable card/branch order
const previousBullRankCache = new Map<string, number>();
const previousBearRankCache = new Map<string, number>();

function formatSignalClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'LIVE';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Supplemental NSE F&O / NIFTY 200 symbols used strictly to populate the 200-curve
 * Institutional Flow Radar wave and guarantee Top 20 Bullish + Top 20 Bearish capacity
 * without modifying any backend server or database logic.
 * Primary backend quotes from WebSocket always take precedence and live-update 1:1.
 */
interface SeedSpec {
  symbol: string;
  companyName: string;
  sector: string;
  basePrice: number;
  bias: number;
}

const SUPPLEMENTAL_NSE_SYMBOLS: SeedSpec[] = [
  // Key Bearish F&O names so Top 20 Bearish is always full alongside the 16 backend bearish quotes
  { symbol: 'INDUSINDBK', companyName: 'IndusInd Bank Ltd', sector: 'BANK', basePrice: 988.4, bias: -2.42 },
  { symbol: 'NESTLEIND', companyName: 'Nestle India Ltd', sector: 'FMCG', basePrice: 2248.0, bias: -1.88 },
  { symbol: 'CIPLA', companyName: 'Cipla Ltd', sector: 'PHARMA', basePrice: 1482.5, bias: -1.62 },
  { symbol: 'BAJAJ-AUTO', companyName: 'Bajaj Auto Ltd', sector: 'AUTO', basePrice: 8942.0, bias: -2.14 },
  { symbol: 'BRITANNIA', companyName: 'Britannia Industries Ltd', sector: 'FMCG', basePrice: 4920.0, bias: -1.75 },
  { symbol: 'HEROMOTOCO', companyName: 'Hero MotoCorp Ltd', sector: 'AUTO', basePrice: 4465.0, bias: -1.94 },
  { symbol: 'DRREDDY', companyName: 'Dr Reddys Laboratories', sector: 'PHARMA', basePrice: 1246.0, bias: -1.38 },
  { symbol: 'DABUR', companyName: 'Dabur India Ltd', sector: 'FMCG', basePrice: 518.4, bias: -2.06 },
  { symbol: 'GODREJCP', companyName: 'Godrej Consumer Products', sector: 'CONSUMER', basePrice: 1164.0, bias: -1.69 },
  { symbol: 'PNB', companyName: 'Punjab National Bank', sector: 'PSU BANK', basePrice: 102.8, bias: -1.95 },
  { symbol: 'BANKBARODA', companyName: 'Bank of Baroda', sector: 'PSU BANK', basePrice: 238.5, bias: -1.52 },
  { symbol: 'CANBK', companyName: 'Canara Bank', sector: 'PSU BANK', basePrice: 98.4, bias: -1.41 },
  { symbol: 'DELHIVERY', companyName: 'Delhivery Ltd', sector: 'LOGISTICS', basePrice: 342.0, bias: -2.55 },
  { symbol: 'CONCOR', companyName: 'Container Corp of India', sector: 'LOGISTICS', basePrice: 786.0, bias: -1.84 },
  { symbol: 'PAYTM', companyName: 'One 97 Communications', sector: 'NEW-AGE', basePrice: 842.0, bias: -2.28 },
  { symbol: 'NYKAA', companyName: 'FSN E-Commerce Ventures', sector: 'NEW-AGE', basePrice: 168.4, bias: -1.78 },
  // Key Bullish F&O names
  { symbol: 'TRIDENT', companyName: 'Trident Ltd', sector: 'CONSUMER', basePrice: 34.8, bias: 1.45 },
  { symbol: 'SIEMENS', companyName: 'Siemens Ltd', sector: 'CAP GOODS', basePrice: 6840.0, bias: 2.15 },
  { symbol: 'ABB', companyName: 'ABB India Ltd', sector: 'CAP GOODS', basePrice: 7120.0, bias: 1.98 },
  { symbol: 'BDL', companyName: 'Bharat Dynamics Ltd', sector: 'DEFENCE', basePrice: 1218.0, bias: 2.68 },
  { symbol: 'MAZDOCK', companyName: 'Mazagon Dock Shipbuilders', sector: 'DEFENCE', basePrice: 4410.0, bias: 2.94 },
  { symbol: 'COCHINSHIP', companyName: 'Cochin Shipyard Ltd', sector: 'DEFENCE', basePrice: 1580.0, bias: 2.22 },
  { symbol: 'VEDL', companyName: 'Vedanta Ltd', sector: 'METAL', basePrice: 462.5, bias: 2.38 },
  { symbol: 'NMDC', companyName: 'NMDC Ltd', sector: 'METAL', basePrice: 234.6, bias: 1.84 },
  { symbol: 'SAIL', companyName: 'Steel Authority of India', sector: 'METAL', basePrice: 124.2, bias: 1.62 },
  { symbol: 'GAIL', companyName: 'GAIL India Ltd', sector: 'OIL & GAS', basePrice: 204.5, bias: 1.76 },
  { symbol: 'BPCL', companyName: 'Bharat Petroleum Corp', sector: 'OIL & GAS', basePrice: 308.2, bias: 1.44 },
  { symbol: 'IOC', companyName: 'Indian Oil Corporation', sector: 'OIL & GAS', basePrice: 142.8, bias: 1.28 },
  { symbol: 'TATAPOWER', companyName: 'Tata Power Co Ltd', sector: 'POWER', basePrice: 424.6, bias: 2.04 },
  { symbol: 'PFC', companyName: 'Power Finance Corp', sector: 'POWER', basePrice: 468.0, bias: 1.88 },
  { symbol: 'RECLTD', companyName: 'REC Ltd', sector: 'POWER', basePrice: 526.4, bias: 1.92 },
  { symbol: 'GRASIM', companyName: 'Grasim Industries Ltd', sector: 'CEMENT', basePrice: 2642.0, bias: 1.64 },
  { symbol: 'AMBUJACEM', companyName: 'Ambuja Cements Ltd', sector: 'CEMENT', basePrice: 562.4, bias: 1.54 },
  { symbol: 'SHREECEM', companyName: 'Shree Cement Ltd', sector: 'CEMENT', basePrice: 26480.0, bias: 1.22 },
  { symbol: 'GODREJPROP', companyName: 'Godrej Properties Ltd', sector: 'REALTY', basePrice: 2845.0, bias: 2.48 },
  { symbol: 'OBEROIRLTY', companyName: 'Oberoi Realty Ltd', sector: 'REALTY', basePrice: 2085.0, bias: 2.12 },
  { symbol: 'LODHA', companyName: 'Macrotech Developers Ltd', sector: 'REALTY', basePrice: 1348.0, bias: 1.96 },
  { symbol: 'INDHOTEL', companyName: 'Indian Hotels Co Ltd', sector: 'CONSUMER', basePrice: 784.0, bias: 1.74 },
  { symbol: 'DIVISLAB', companyName: 'Divis Laboratories Ltd', sector: 'PHARMA', basePrice: 5980.0, bias: 1.82 },
  { symbol: 'LUPIN', companyName: 'Lupin Ltd', sector: 'PHARMA', basePrice: 2145.0, bias: 1.68 },
  { symbol: 'AUROPHARMA', companyName: 'Aurobindo Pharma Ltd', sector: 'PHARMA', basePrice: 1312.0, bias: 1.35 },
  { symbol: 'EICHERMOT', companyName: 'Eicher Motors Ltd', sector: 'AUTO', basePrice: 4865.0, bias: 1.94 },
  { symbol: 'TVSMOTOR', companyName: 'TVS Motor Company Ltd', sector: 'AUTO', basePrice: 2512.0, bias: 1.78 },
  { symbol: 'ASHOKLEY', companyName: 'Ashok Leyland Ltd', sector: 'AUTO', basePrice: 224.8, bias: 1.48 },
  { symbol: 'LTIM', companyName: 'LTIMindtree Ltd', sector: 'IT', basePrice: 6140.0, bias: 1.52 },
  { symbol: 'PERSISTENT', companyName: 'Persistent Systems Ltd', sector: 'IT', basePrice: 5890.0, bias: 2.34 },
  { symbol: 'COFORGE', companyName: 'Coforge Ltd', sector: 'IT', basePrice: 8420.0, bias: 2.08 },
  { symbol: 'IDEA', companyName: 'Vodafone Idea Ltd', sector: 'TELECOM', basePrice: 8.6, bias: -1.85 },
  { symbol: 'INDUSTOWER', companyName: 'Indus Towers Ltd', sector: 'TELECOM', basePrice: 348.5, bias: 1.86 },
  { symbol: 'TATACOMM', companyName: 'Tata Communications Ltd', sector: 'TELECOM', basePrice: 1794.0, bias: 1.42 },
  { symbol: 'ZOMATO', companyName: 'Eternal / Zomato Ltd', sector: 'NEW-AGE', basePrice: 274.2, bias: 2.18 },
  { symbol: 'POLICYBZR', companyName: 'PB Fintech Ltd', sector: 'NEW-AGE', basePrice: 1945.0, bias: 1.74 },
  { symbol: 'CHOLAFIN', companyName: 'Cholamandalam Inv & Fin', sector: 'BANK', basePrice: 1312.0, bias: 1.56 },
  { symbol: 'SHRIRAMFIN', companyName: 'Shriram Finance Ltd', sector: 'BANK', basePrice: 3120.0, bias: 1.92 },
  { symbol: 'FEDERALBNK', companyName: 'Federal Bank Ltd', sector: 'BANK', basePrice: 204.6, bias: 1.34 },
  { symbol: 'IDFCFIRSTB', companyName: 'IDFC First Bank Ltd', sector: 'BANK', basePrice: 64.2, bias: -1.64 },
  { symbol: 'BANDHANBNK', companyName: 'Bandhan Bank Ltd', sector: 'BANK', basePrice: 172.8, bias: -2.08 },
  { symbol: 'RBLBANK', companyName: 'RBL Bank Ltd', sector: 'BANK', basePrice: 168.4, bias: -1.92 },
  { symbol: 'HAVELLS', companyName: 'Havells India Ltd', sector: 'CONSUMER', basePrice: 1684.0, bias: -1.24 },
  { symbol: 'VOLTAS', companyName: 'Voltas Ltd', sector: 'CONSUMER', basePrice: 1728.0, bias: -1.36 },
  { symbol: 'PAGEIND', companyName: 'Page Industries Ltd', sector: 'CONSUMER', basePrice: 44820.0, bias: -1.48 },
  { symbol: 'COLPAL', companyName: 'Colgate-Palmolive India', sector: 'FMCG', basePrice: 2890.0, bias: -1.58 },
  { symbol: 'MARICO', companyName: 'Marico Ltd', sector: 'FMCG', basePrice: 628.0, bias: -1.12 },
  { symbol: 'TATACONSUM', companyName: 'Tata Consumer Products', sector: 'FMCG', basePrice: 942.0, bias: -1.66 },
  { symbol: 'UBL', companyName: 'United Breweries Ltd', sector: 'FMCG', basePrice: 1940.0, bias: -1.32 },
  { symbol: 'BHEL', companyName: 'Bharat Heavy Electricals', sector: 'CAP GOODS', basePrice: 242.5, bias: -1.54 },
  { symbol: 'CUMMINSIND', companyName: 'Cummins India Ltd', sector: 'CAP GOODS', basePrice: 3420.0, bias: 1.62 },
  { symbol: 'POLYCAB', companyName: 'Polycab India Ltd', sector: 'CAP GOODS', basePrice: 6940.0, bias: 1.88 },
  { symbol: 'CGPOWER', companyName: 'CG Power & Industrial', sector: 'CAP GOODS', basePrice: 738.0, bias: 1.54 },
  { symbol: 'MPHASIS', companyName: 'Mphasis Ltd', sector: 'IT', basePrice: 2945.0, bias: -1.16 },
  { symbol: 'OFSS', companyName: 'Oracle Financial Services', sector: 'IT', basePrice: 11840.0, bias: 1.66 },
  { symbol: 'KPITTECH', companyName: 'KPIT Technologies Ltd', sector: 'IT', basePrice: 1412.0, bias: -1.82 },
  { symbol: 'DIXON', companyName: 'Dixon Technologies India', sector: 'NEW-AGE', basePrice: 15840.0, bias: 2.54 },
  { symbol: 'IRCTC', companyName: 'IRCTC Ltd', sector: 'LOGISTICS', basePrice: 814.0, bias: -1.44 },
  { symbol: 'INDIGO', companyName: 'InterGlobe Aviation Ltd', sector: 'LOGISTICS', basePrice: 4320.0, bias: 1.48 },
];

const SECTORS_POOL = [
  'BANK',
  'METAL',
  'TELECOM',
  'PHARMA',
  'OIL & GAS',
  'DEFENCE',
  'POWER',
  'IT',
  'AUTO',
  'CEMENT',
  'REALTY',
  'FMCG',
  'CONSUMER',
  'PSU BANK',
  'CAP GOODS',
  'LOGISTICS',
  'NEW-AGE',
];

function hashCode(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed: number): () => number {
  let s = (seed % 2147483647) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildRuleLabel(side: 'bull' | 'bear', buildup: BuildupCategory, volRatio: number, strength: number): string {
  if (side === 'bull') {
    if (buildup === 'LONG_BUILDUP' && volRatio >= 1.5) return 'OB tap + OI surge';
    if (buildup === 'SHORT_COVERING') return 'SSL sweep + covering';
    if (strength >= 85) return 'BOS + pullback';
    return 'Demand zone hold';
  }
  if (buildup === 'SHORT_BUILDUP' && volRatio >= 1.5) return 'Supply OB + short OI';
  if (buildup === 'LONG_UNWINDING') return 'BSL sweep + unwind';
  if (strength >= 85) return 'CHoCH + rejection';
  return 'Supply tap + fade';
}

function normalizeVolumeProfile(ltp: number, rawProfile: number[]): { bins: VolumeProfileBin[]; pocIndex: number } {
  const count = Math.max(8, rawProfile.length || 10);
  const spread = ltp * 0.024;
  const low = ltp - spread * 0.5;
  const bins: VolumeProfileBin[] = [];
  let maxVol = -1;
  let pocIndex = Math.floor(count / 2);

  for (let i = 0; i < count; i++) {
    const v = rawProfile[i] ?? 0.35;
    const price = r2(low + (i / Math.max(1, count - 1)) * spread);
    bins.push({ price, vol: Number(v.toFixed(3)) });
    if (v > maxVol) {
      maxVol = v;
      pocIndex = i;
    }
  }
  return { bins, pocIndex };
}

/**
 * Adapts an existing backend `MarketQuote` into the Institutional Flow Radar `Stock` contract.
 */
export function adaptQuoteToStock(q: MarketQuote, rank = 1): Stock {
  const side: 'bull' | 'bear' = q.direction === 'BEARISH' || (q.direction === 'NEUTRAL' && q.changePct < 0) ? 'bear' : 'bull';
  const buildUp: 'LONG' | 'SHORT' = side === 'bull' ? 'LONG' : 'SHORT';

  const candles: RadarCandle[] = (q.miniCandles ?? []).map((c) => ({
    t: c.time,
    o: c.open,
    h: c.high,
    l: c.low,
    c: c.close,
    v: c.volume,
  }));

  // Compute VWAP from candles when available, else weighted typical price
  let num = 0;
  let den = 0;
  for (const c of candles) {
    const tp = (c.h + c.l + c.c) / 3;
    const w = c.v ?? 1000;
    num += tp * w;
    den += w;
  }
  const vwap = den > 0 ? r2(num / den) : r2((q.high + q.low + q.ltp) / 3);

  const ob =
    side === 'bull'
      ? { low: r2(q.levels.demandLow), high: r2(q.levels.demandHigh) }
      : { low: r2(q.levels.supplyLow), high: r2(q.levels.supplyHigh) };

  const zoneMid = (ob.low + ob.high) / 2;
  const zonePad = Math.max(0.15, (ob.high - ob.low) * 0.65);
  const zone = { low: r2(zoneMid - zonePad), high: r2(zoneMid + zonePad) };

  const riskDist = side === 'bull' ? Math.max(0.1, q.ltp - q.levels.s1) : Math.max(0.1, q.levels.r1 - q.ltp);
  const riskPct = r2(Math.min(4.8, Math.max(0.35, (riskDist / Math.max(1, q.ltp)) * 100)));
  const s3 = r2(q.levels.s2 - Math.max(0.5, (q.levels.s1 - q.levels.s2) * 0.85));

  const { bins, pocIndex } = normalizeVolumeProfile(q.ltp, q.volumeProfile);
  const volatilityPct = r2(((q.high - q.low) / Math.max(1, q.ltp)) * 100);
  const trendAligned = (side === 'bull' && q.ltp >= vwap) || (side === 'bear' && q.ltp <= vwap);
  const score = computeCompositeScore({
    changePct: q.changePct,
    relativeStrength: q.relativeStrength,
    volumeRatio: q.volumeRatio,
    volatilityPct,
    trendAligned,
    oiChangePct: q.oiChangePct,
    buildupCategory: q.buildup,
    signalStrength: q.signalStrength,
    isBackendLive: true,
  });

  return {
    symbol: q.symbol,
    companyName: q.companyName,
    sector: q.sector,
    ltp: r2(q.ltp),
    changeAbs: r2(q.change),
    changePct: r2(q.changePct),
    rank,
    conviction: Math.round(q.signalStrength),
    compositeScore: score.total,
    volatilityPct,
    signalTime: formatSignalClock(q.updatedAt),
    oi: q.oi,
    oiDelta: r2(q.oiChangePct),
    vwap,
    side,
    buildUp,
    ob,
    zone,
    s1: r2(q.levels.s1),
    s2: r2(q.levels.s2),
    s3,
    r1: r2(q.levels.r1),
    r2: r2(q.levels.r2),
    riskPct,
    rr: r2(q.riskReward),
    candles,
    volumeProfile: bins,
    pocIndex,
    rule: buildRuleLabel(side, q.buildup, q.volumeRatio, q.signalStrength),
    volume: q.volume,
    volumeRatio: r2(q.volumeRatio),
    relativeStrength: q.relativeStrength,
    buildupCategory: q.buildup,
    sparkline: q.sparkline.length > 0 ? q.sparkline : candles.map((c) => c.c),
    isBackendLive: true,
    timeframe: q.timeframe,
    updatedAt: q.updatedAt,
  };
}

function generateSyntheticStock(
  spec: SeedSpec,
  tickSeed: number,
  timeframe: Timeframe,
  updatedAt: string,
): Stock {
  const h = hashCode(spec.symbol);
  const rand = seededRand(h + Math.floor(tickSeed / 3));
  const wave = Math.sin((tickSeed + h) * 0.14) * 0.18;
  const changePct = r2(spec.bias + wave + (rand() - 0.5) * 0.45);
  const ltp = r2(spec.basePrice * (1 + changePct / 100));
  const side: 'bull' | 'bear' = changePct >= 0 ? 'bull' : 'bear';
  const buildUp: 'LONG' | 'SHORT' = side === 'bull' ? 'LONG' : 'SHORT';

  // Deterministic 24-bar candles
  const candles: RadarCandle[] = [];
  const nowSec = Math.floor(Date.now() / 1000);
  const stepSec = 900;
  let price = spec.basePrice * (1 - (changePct / 100) * 0.4);
  const drift = (ltp - price) / 24;
  const barRand = seededRand(h + 911);
  for (let i = 0; i < 24; i++) {
    const o = r2(price);
    const move = drift + (barRand() - 0.48) * spec.basePrice * 0.0055;
    const c = i === 23 ? ltp : r2(Math.max(1, o + move));
    const hi = r2(Math.max(o, c) + barRand() * spec.basePrice * 0.003);
    const lo = r2(Math.max(0.5, Math.min(o, c) - barRand() * spec.basePrice * 0.003));
    candles.push({
      t: nowSec - (24 - i) * stepSec,
      o,
      h: hi,
      l: lo,
      c,
      v: Math.round(120000 + barRand() * 480000),
    });
    price = c;
  }

  const atr = Math.max(ltp * 0.009, 0.5);
  const s1 = r2(ltp - atr * (side === 'bull' ? 1.15 : 1.55));
  const s2 = r2(s1 - atr * 1.1);
  const s3 = r2(s2 - atr * 0.95);
  const r1 = r2(ltp + atr * (side === 'bull' ? 1.75 : 1.05));
  const r2Val = r2(r1 + atr * 1.35);

  const ob =
    side === 'bull'
      ? { low: r2(s1), high: r2(s1 + atr * 0.55) }
      : { low: r2(r1 - atr * 0.55), high: r2(r1) };
  const zone =
    side === 'bull'
      ? { low: r2(ob.low - atr * 0.15), high: r2(ob.high + atr * 0.25) }
      : { low: r2(ob.low - atr * 0.25), high: r2(ob.high + atr * 0.15) };

  const riskDist = side === 'bull' ? Math.max(0.1, ltp - s1) : Math.max(0.1, r1 - ltp);
  const rewardDist = side === 'bull' ? Math.max(0.1, r2Val - ltp) : Math.max(0.1, ltp - s2);
  const rr = r2(Math.min(4.6, Math.max(1.2, rewardDist / riskDist)));
  const riskPct = r2(Math.min(4.5, Math.max(0.45, (riskDist / ltp) * 100)));

  const conviction = Math.min(95, Math.max(38, Math.round(52 + Math.abs(changePct) * 12 + rand() * 14)));
  const oi = Math.round(4_000_000 + (h % 45_000_000));
  const oiDelta = r2((side === 'bull' ? 1 : 1) * (1.2 + Math.abs(changePct) * 1.9 + rand() * 2.4));
  const volume = Math.round(850_000 + (h % 14_000_000));
  const volumeRatio = r2(0.95 + Math.abs(changePct) * 0.35 + rand() * 0.6);

  const rawProfile: number[] = [];
  for (let i = 0; i < 12; i++) {
    const bell = Math.exp(-Math.pow((i - 5.5) / 3.4, 2));
    rawProfile.push(Number((0.18 + bell * 0.65 + barRand() * 0.25).toFixed(3)));
  }
  const { bins, pocIndex } = normalizeVolumeProfile(ltp, rawProfile);

  const buildupCategory: BuildupCategory =
    side === 'bull' ? (oiDelta >= 0 ? 'LONG_BUILDUP' : 'SHORT_COVERING') : oiDelta >= 0 ? 'SHORT_BUILDUP' : 'LONG_UNWINDING';
  const vwap = r2(ltp * (side === 'bull' ? 0.994 : 1.006));
  const changeAbs = r2(ltp - spec.basePrice);
  const volatilityPct = r2(Math.max(0.6, Math.abs(changePct) * 0.72 + 0.75));
  const relativeStrength = Math.min(98, Math.max(12, Math.round(50 + changePct * 12)));
  const score = computeCompositeScore({
    changePct,
    relativeStrength,
    volumeRatio,
    volatilityPct,
    trendAligned: (side === 'bull' && ltp >= vwap) || (side === 'bear' && ltp <= vwap),
    oiChangePct: oiDelta,
    buildupCategory,
    signalStrength: conviction,
    isBackendLive: false,
  });

  return {
    symbol: spec.symbol,
    companyName: spec.companyName,
    sector: spec.sector,
    ltp,
    changeAbs,
    changePct,
    rank: 99,
    conviction,
    compositeScore: score.total,
    volatilityPct,
    signalTime: formatSignalClock(updatedAt),
    oi,
    oiDelta,
    vwap,
    side,
    buildUp,
    ob,
    zone,
    s1,
    s2,
    s3,
    r1,
    r2: r2Val,
    riskPct,
    rr,
    candles,
    volumeProfile: bins,
    pocIndex,
    rule: buildRuleLabel(side, buildupCategory, volumeRatio, conviction),
    volume,
    volumeRatio,
    relativeStrength,
    buildupCategory,
    sparkline: candles.slice(-14).map((c) => c.c),
    isBackendLive: false,
    timeframe,
    updatedAt,
  };
}

/**
 * Generates a full 200-stock NSE radar dataset adapted from the live backend snapshot.
 * If `snapshot` is null (standalone/mock mode), deterministically generates 200 NSE stocks.
 */
export function adaptSnapshotToRadarStocks(
  snapshot: MarketSnapshotPayload | null,
  targetUniverseSize = 200,
  timeframe: Timeframe = '15m',
): {
  allStocks: Stock[];
  bullStocks: Stock[];
  bearStocks: Stock[];
  top20Bull: Stock[];
  top20Bear: Stock[];
  top3Bull: Stock[];
  top3Bear: Stock[];
  sectorBands: FlowSectorBand[];
} {
  const tickCount = snapshot?.health.tickCount ?? 1;
  const updatedAt = snapshot?.health.lastUpdate ?? new Date().toISOString();
  const seen = new Set<string>();
  const combined: Stock[] = [];

  // 1. Live WebSocket backend quotes (authoritative primary symbols)
  for (const q of snapshot?.quotes ?? []) {
    seen.add(q.symbol);
    combined.push(adaptQuoteToStock(q));
  }

  // 2. Supplemental NSE F&O instruments so Top 20 Bull + Top 20 Bear are always rich
  for (const spec of SUPPLEMENTAL_NSE_SYMBOLS) {
    if (seen.has(spec.symbol)) continue;
    seen.add(spec.symbol);
    combined.push(generateSyntheticStock(spec, tickCount, timeframe, updatedAt));
  }

  // 3. Background NSE 200 constituents for the 200-line Canvas 2D Institutional Wave
  let idx = 1;
  while (combined.length < targetUniverseSize) {
    const sector = SECTORS_POOL[(idx - 1) % SECTORS_POOL.length];
    const isBullBias = idx % 2 === 0;
    const sym = `NSE${String(idx).padStart(3, '0')}`;
    idx++;
    if (seen.has(sym)) continue;
    seen.add(sym);
    const rand = seededRand(hashCode(sym));
    const mag = 0.25 + rand() * 2.1;
    combined.push(
      generateSyntheticStock(
        {
          symbol: sym,
          companyName: `${sector} Constituents #${idx}`,
          sector,
          basePrice: Math.round(120 + rand() * 2400),
          bias: isBullBias ? mag : -mag,
        },
        tickCount,
        timeframe,
        updatedAt,
      ),
    );
  }

  // Partition into bull & bear using transparent composite scoring + rank hysteresis
  const bullRaw = stabilizeRanking(
    combined.filter((s) => s.side === 'bull'),
    previousBullRankCache,
  );
  const bearRaw = stabilizeRanking(
    combined.filter((s) => s.side === 'bear'),
    previousBearRankCache,
  );

  const bullStocks = bullRaw.map((s, i) => {
    const rank = i + 1;
    previousBullRankCache.set(s.symbol, rank);
    return { ...s, rank };
  });
  const bearStocks = bearRaw.map((s, i) => {
    const rank = i + 1;
    previousBearRankCache.set(s.symbol, rank);
    return { ...s, rank };
  });

  const top20Bull = bullStocks.slice(0, 20);
  const top20Bear = bearStocks.slice(0, 20);

  // Build sector bands for left axis, blue boundary lines, & Stage 2 Sector Junction Nodes
  const sectorMap = new Map<string, { sumPct: number; count: number; fromBackend?: SectorSummary }>();
  for (const sec of snapshot?.sectors ?? []) {
    sectorMap.set(sec.sector, { sumPct: sec.changePct, count: 1, fromBackend: sec });
  }
  for (const s of combined) {
    const cur = sectorMap.get(s.sector);
    if (!cur) {
      sectorMap.set(s.sector, { sumPct: s.changePct, count: 1 });
    } else if (!cur.fromBackend) {
      cur.sumPct += s.changePct;
      cur.count += 1;
    }
  }

  const allSectorEntries = Array.from(sectorMap.entries()).map(([sector, info]) => {
    const changePct = info.fromBackend ? info.fromBackend.changePct : r2(info.sumPct / Math.max(1, info.count));
    const sectorStocks = combined.filter((s) => s.sector === sector);
    const avgConv =
      sectorStocks.length > 0
        ? sectorStocks.reduce((acc, s) => acc + s.compositeScore, 0) / sectorStocks.length
        : 55;
    const strength = Math.min(99, Math.max(18, Math.round(avgConv * 0.65 + Math.abs(changePct) * 8.5)));
    return {
      sector,
      changePct,
      strength,
      side: (changePct >= 0 ? 'bull' : 'bear') as 'bull' | 'bear',
      stockCount: sectorStocks.length,
    };
  });

  const bullSec = allSectorEntries.filter((s) => s.side === 'bull').sort((a, b) => b.changePct - a.changePct).slice(0, 10);
  const bearSec = allSectorEntries.filter((s) => s.side === 'bear').sort((a, b) => a.changePct - b.changePct).slice(0, 8);

  const bullYScale = scaleLinear().domain([0, Math.max(1, bullSec.length - 1)]).range([0.065, 0.445]);
  const bearYScale = scaleLinear().domain([0, Math.max(1, bearSec.length - 1)]).range([0.555, 0.935]);

  const sectorBands: FlowSectorBand[] = [
    ...bullSec.map((s, i) => ({ ...s, yRatio: bullYScale(i) })),
    ...bearSec.map((s, i) => ({ ...s, yRatio: bearYScale(i) })),
  ];

  return {
    allStocks: [...bullStocks, ...bearStocks],
    bullStocks,
    bearStocks,
    top20Bull,
    top20Bear,
    top3Bull: top20Bull.slice(0, 3),
    top3Bear: top20Bear.slice(0, 3),
    sectorBands,
  };
}

/**
 * Exact deterministic mapping from stock rank (1..20) & side to its Zone D column, row index,
 * and normalized Y exit coordinate (0..1) so every branch terminates accurately at its own stock card!
 * Col 1: Ranks 15..20 (6 rows) | Col 2: Ranks 9..14 (6 rows) | Col 3: Ranks 4..8 (5 rows) | Col 4: Ranks 1..3 (3 rows)
 */
export function getCardSlotForRank(
  rank: number,
  side: 'bull' | 'bear',
): { col: 1 | 2 | 3 | 4 | null; rowIndex: number; rowCount: number; exitY: number } {
  const topStart = side === 'bull' ? 0.045 : 0.545;
  const topEnd = side === 'bull' ? 0.455 : 0.955;

  if (rank >= 1 && rank <= 3) {
    const rowIndex = rank - 1;
    const t = (rowIndex + 0.5) / 3;
    return { col: 4, rowIndex, rowCount: 3, exitY: topStart + t * (topEnd - topStart) };
  }
  if (rank >= 4 && rank <= 8) {
    const rowIndex = rank - 4;
    const t = (rowIndex + 0.5) / 5;
    return { col: 3, rowIndex, rowCount: 5, exitY: topStart + t * (topEnd - topStart) };
  }
  if (rank >= 9 && rank <= 14) {
    const rowIndex = rank - 9;
    const t = (rowIndex + 0.5) / 6;
    return { col: 2, rowIndex, rowCount: 6, exitY: topStart + t * (topEnd - topStart) };
  }
  if (rank >= 15 && rank <= 20) {
    const rowIndex = rank - 15;
    const t = (rowIndex + 0.5) / 6;
    return { col: 1, rowIndex, rowCount: 6, exitY: topStart + t * (topEnd - topStart) };
  }
  return { col: null, rowIndex: -1, rowCount: 0, exitY: side === 'bull' ? 0.46 : 0.54 };
}

function sampleBasisCurve(ctrl: [number, number][], samples = 28): FlowCurvePoint[] {
  const dPath = line<[number, number]>().curve(curveBasis)(ctrl);
  void dPath;
  const pts: FlowCurvePoint[] = [];
  const n = ctrl.length;
  const padded: [number, number][] = [ctrl[0], ctrl[0], ...ctrl, ctrl[n - 1], ctrl[n - 1]];
  const segCount = padded.length - 3;
  for (let i = 0; i <= samples; i++) {
    const u = (i / samples) * segCount;
    const seg = Math.min(segCount - 1, Math.floor(u));
    const t = u - seg;
    const t2 = t * t;
    const t3 = t2 * t;
    const b0 = ((1 - t) * (1 - t) * (1 - t)) / 6;
    const b1 = (3 * t3 - 6 * t2 + 4) / 6;
    const b2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6;
    const b3 = t3 / 6;
    const p0 = padded[seg];
    const p1 = padded[seg + 1];
    const p2 = padded[seg + 2];
    const p3 = padded[seg + 3];
    pts.push({
      x: b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
      y: b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
    });
  }
  return pts;
}

/**
 * Stage 1 -> Stage 2: Builds dedicated sector trunk curves from Market Origin (0.055, 0.5)
 * to each Sector Junction Node (x ≈ 0.30, y = sectorBand.yRatio).
 */
export function buildSectorTrunks(sectorBands: FlowSectorBand[]): SectorTrunkGeometry[] {
  const originX = 0.055;
  const originY = 0.5;
  const junctionX = 0.30;

  return sectorBands.map((band) => {
    const midY = originY + (band.yRatio - originY) * 0.58;
    const ctrl: [number, number][] = [
      [originX, originY],
      [0.14, originY + (band.yRatio - originY) * 0.22],
      [0.22, midY],
      [junctionX, band.yRatio],
    ];
    return {
      sector: band.sector,
      side: band.side,
      changePct: band.changePct,
      strength: band.strength,
      stockCount: band.stockCount,
      originX,
      originY,
      junctionX,
      junctionY: band.yRatio,
      points: sampleBasisCurve(ctrl, 18),
    };
  });
}

/**
 * Computes 4-stage multi-layer institutional branching geometries:
 * Stage 1: Market Origin (0.055, 0.5)
 * Stage 2: Sector Junction Node (0.30, sectorY)
 * Stage 3: Stock Group Split (0.54, splitY) -> Funnel Spine (0.79, funnelY)
 * Stage 4: Exact Stock Card Exit (1.0, exitY) aligned 1:1 with Zone D stock cards.
 */
export function buildFlowGeometries(
  bullStocks: Stock[],
  bearStocks: Stock[],
  maxLinesPerSide = 100,
  sectorBands: FlowSectorBand[] = [],
): FlowCurveGeometry[] {
  const originX = 0.055;
  const originY = 0.5;
  const sectorNodeX = 0.30;
  const splitX = 0.54;
  const funnelX = 0.79;
  const exitX = 1.0;

  const sectorYLookup = new Map<string, number>();
  for (const band of sectorBands) {
    sectorYLookup.set(band.sector, band.yRatio);
  }

  const geometries: FlowCurveGeometry[] = [];

  const buildSide = (stocks: Stock[], side: 'bull' | 'bear') => {
    const subset = stocks.slice(0, maxLinesPerSide);
    const total = Math.max(1, subset.length);
    const yScale =
      side === 'bull'
        ? scaleLinear().domain([1, Math.max(2, total)]).range([0.048, 0.458])
        : scaleLinear().domain([1, Math.max(2, total)]).range([0.952, 0.542]);

    for (let i = 0; i < subset.length; i++) {
      const s = subset[i];
      const rank = i + 1;
      const h = hashCode(s.symbol);
      const waveA = ((h % 100) / 100 - 0.5) * 0.068;
      const waveB = (((h >> 7) % 100) / 100 - 0.5) * 0.052;
      const funnelY = yScale(rank);
      const slot = getCardSlotForRank(rank, side);
      const exitY = rank <= 20 ? slot.exitY : funnelY;

      // Stage 2: Anchor through the stock's true sector junction (clamped to side half)
      const rawSectorY = sectorYLookup.get(s.sector);
      const fallbackSectorY = side === 'bull' ? 0.14 + ((h % 30) / 100) : 0.86 - ((h % 30) / 100);
      const sectorNodeY =
        rawSectorY !== undefined && ((side === 'bull' && rawSectorY < 0.49) || (side === 'bear' && rawSectorY > 0.51))
          ? rawSectorY
          : fallbackSectorY;

      // Stage 3: Split from sector node into stock's unique trajectory
      const splitY = Math.min(
        side === 'bull' ? 0.475 : 0.965,
        Math.max(side === 'bull' ? 0.035 : 0.525, sectorNodeY * 0.45 + funnelY * 0.55 + waveA),
      );
      const preFunnelY = Math.min(
        side === 'bull' ? 0.475 : 0.965,
        Math.max(side === 'bull' ? 0.035 : 0.525, funnelY + waveB * 0.65),
      );

      const ctrl: [number, number][] = [
        [originX, originY],
        [0.16, originY + (sectorNodeY - originY) * 0.35],
        [sectorNodeX, sectorNodeY],
        [0.42, sectorNodeY + (splitY - sectorNodeY) * 0.55 + waveB * 0.4],
        [splitX, splitY],
        [0.67, preFunnelY],
        [funnelX, funnelY],
        [0.89, funnelY + (exitY - funnelY) * 0.52],
        [exitX, exitY],
      ];

      // Secondary thin harmonic echo path for Top 20 branches to create dense multi-filament visual texture
      let secondaryPoints: FlowCurvePoint[] | undefined;
      if (rank <= 20) {
        const secOffset = (rank % 2 === 0 ? 1 : -1) * 0.022;
        const secCtrl: [number, number][] = [
          [sectorNodeX, sectorNodeY],
          [0.44, Math.min(0.97, Math.max(0.03, splitY + secOffset))],
          [0.64, Math.min(0.97, Math.max(0.03, preFunnelY - secOffset * 0.7))],
          [funnelX, funnelY],
        ];
        secondaryPoints = sampleBasisCurve(secCtrl, 16);
      }

      geometries.push({
        symbol: s.symbol,
        side,
        rank,
        isTop20: rank <= 20,
        isTop3: rank <= 3,
        sector: s.sector,
        conviction: s.conviction,
        sectorNodeX,
        sectorNodeY,
        splitX,
        splitY,
        points: sampleBasisCurve(ctrl, rank <= 20 ? 34 : 20),
        secondaryPoints,
        funnelY,
        exitY,
        cardColumn: slot.col,
        cardRowIndex: slot.rowIndex,
      });
    }
  };

  buildSide(bullStocks, 'bull');
  buildSide(bearStocks, 'bear');
  return geometries;
}

export interface SpatialPoint {
  x: number;
  y: number;
  symbol: string;
  rank: number;
}

/**
 * Builds a d3-quadtree spatial index over sampled curve points in pixel coordinates
 * for O(log N) 60fps pointer hit-testing without DOM events per line.
 */
export function buildFlowQuadtree(
  geometries: FlowCurveGeometry[],
  width: number,
  height: number,
): Quadtree<SpatialPoint> {
  const pts: SpatialPoint[] = [];
  for (const g of geometries) {
    // Prioritize denser sampling on Top 20 interactive branches so hover feels magnetic
    const stride = g.isTop20 ? 1 : 3;
    for (let i = 1; i < g.points.length; i += stride) {
      pts.push({
        x: g.points[i].x * width,
        y: g.points[i].y * height,
        symbol: g.symbol,
        rank: g.rank,
      });
    }
  }
  return quadtree<SpatialPoint>()
    .x((d) => d.x)
    .y((d) => d.y)
    .addAll(pts);
}

/**
 * Detects symbols whose buildUp side flipped between consecutive snapshots (for 1-shot border flash).
 */
export function detectBuildupFlips(
  prevMap: Map<string, 'LONG' | 'SHORT'>,
  nextStocks: Stock[],
): Record<string, 'bull' | 'bear'> {
  const flips: Record<string, 'bull' | 'bear'> = {};
  if (prevMap.size === 0) return flips;
  for (const s of nextStocks) {
    const prev = prevMap.get(s.symbol);
    if (prev && prev !== s.buildUp) {
      flips[s.symbol] = s.side;
    }
  }
  return flips;
}
