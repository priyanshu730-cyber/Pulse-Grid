import type { BuildupCategory, Timeframe } from '../engine/types.ts';

export interface RadarCandle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v?: number;
}

export interface VolumeProfileBin {
  price: number;
  vol: number;
}

/**
 * Exact Institutional Flow Radar stock data contract (Section 7),
 * enriched with non-breaking optional UI fields for company name, S3, rule tag, and source attribution.
 */
export type Stock = {
  symbol: string;
  sector: string;
  ltp: number;
  changePct: number;
  rank: number;
  conviction: number;
  oi: number;
  oiDelta: number;
  vwap: number;
  side: 'bull' | 'bear';
  buildUp: 'LONG' | 'SHORT';
  ob: { low: number; high: number };
  zone: { low: number; high: number };
  s1: number;
  s2?: number;
  r1: number;
  r2?: number;
  riskPct: number;
  rr: number;
  candles: RadarCandle[];
  volumeProfile: VolumeProfileBin[];

  // Extended UI metadata adapted from existing MarketQuote
  companyName: string;
  changeAbs: number;
  compositeScore: number;
  volatilityPct: number;
  signalTime: string;
  s3: number;
  rule: string;
  volume: number;
  volumeRatio: number;
  relativeStrength: number;
  buildupCategory: BuildupCategory;
  sparkline: number[];
  pocIndex: number;
  isBackendLive: boolean;
  timeframe: Timeframe;
  updatedAt: string;
};

export interface FlowSectorBand {
  sector: string;
  changePct: number;
  strength: number; // 0..100 normalized sector strength
  side: 'bull' | 'bear';
  yRatio: number; // 0..1 normalized Y position on left axis & sector junction node
  stockCount: number;
}

export interface FlowCurvePoint {
  x: number;
  y: number;
}

export interface SectorTrunkGeometry {
  sector: string;
  side: 'bull' | 'bear';
  changePct: number;
  strength: number;
  stockCount: number;
  originX: number;
  originY: number;
  junctionX: number;
  junctionY: number;
  points: FlowCurvePoint[];
}

export interface FlowCurveGeometry {
  symbol: string;
  side: 'bull' | 'bear';
  rank: number;
  isTop20: boolean;
  isTop3: boolean;
  sector: string;
  conviction: number;
  /** Stage 2 Sector Junction coordinate in normalized [0..1] x [0..1] */
  sectorNodeX: number;
  sectorNodeY: number;
  /** Stage 3 secondary split coordinate in normalized [0..1] x [0..1] */
  splitX: number;
  splitY: number;
  /** Smooth sampled points from origin -> sector junction -> stock split -> funnel -> exact card exit */
  points: FlowCurvePoint[];
  /** Secondary thin harmonic echo curve for dense institutional network texture */
  secondaryPoints?: FlowCurvePoint[];
  /** Funnel anchor Y in normalized [0..1] */
  funnelY: number;
  /** Exact outgoing right anchor Y matching the stock's card slot in normalized [0..1] */
  exitY: number;
  /** Which column (1..4) this stock occupies in Zone D (null for rank > 20) */
  cardColumn: 1 | 2 | 3 | 4 | null;
  /** Row index inside that column (0-based) */
  cardRowIndex: number;
}

export type RadarScopeFilter = 'ALL' | 'BULLISH' | 'BEARISH' | 'TOP3' | 'TOP20';
export type RadarSortMode = 'rank' | 'changePct' | 'volume';

export interface PopupAnchor {
  x: number;
  y: number;
  preferredSide?: 'left' | 'right';
}
