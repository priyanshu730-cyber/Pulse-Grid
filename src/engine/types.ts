export type Exchange = 'NSE' | 'BSE';

export type Timeframe = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1D';

export type FeedMode = 'DEMO' | 'DELAYED' | 'LIVE';

export type Direction = 'BULLISH' | 'BEARISH' | 'NEUTRAL';

export type BuildupCategory =
  | 'LONG_BUILDUP'
  | 'SHORT_BUILDUP'
  | 'SHORT_COVERING'
  | 'LONG_UNWINDING'
  | 'NEUTRAL';

export type OrderBlockStatus = 'FRESH' | 'TESTED' | 'MITIGATED' | 'INVALIDATED';

export interface OhlcCandle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBlockZone {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  type: 'BULLISH' | 'BEARISH';
  zoneKind: 'DEMAND' | 'SUPPLY';
  high: number;
  low: number;
  midpoint: number;
  candleTime: number;
  impulseTime: number;
  status: OrderBlockStatus;
  strength: number; // 0-100
  volumeRatio: number;
  displacementPct: number;
  hasBos: boolean;
  hasChoch: boolean;
  ruleSummary: string;
}

export interface StructureEvent {
  type: 'BOS' | 'CHOCH';
  direction: 'BULLISH' | 'BEARISH';
  price: number;
  time: number;
  brokenSwingPrice: number;
}

export interface LiquidityLevel {
  id: string;
  symbol: string;
  kind: 'BSL' | 'SSL' | 'EQH' | 'EQL' | 'SWING_HIGH' | 'SWING_LOW';
  price: number;
  touches: number;
  firstTime: number;
  lastTime: number;
  swept: boolean;
  sweepTime?: number;
  concentrationScore: number; // 0-100 estimated stop concentration
  breakoutPotential: 'HIGH' | 'MEDIUM' | 'LOW';
  note: string;
}

export interface SupportResistanceLevels {
  s1: number;
  s2: number;
  r1: number;
  r2: number;
  pivot: number;
  demandLow: number;
  demandHigh: number;
  supplyLow: number;
  supplyHigh: number;
}

export interface OptionChainRow {
  strike: number;
  callOi: number;
  callOiChg: number;
  callLtp: number;
  callIv: number;
  putOi: number;
  putOiChg: number;
  putLtp: number;
  putIv: number;
}

export interface DerivativesSnapshot {
  contractName: string;
  expiry: string;
  comparisonPeriod: string;
  futuresPrice: number;
  futuresOi: number;
  oiChange: number;
  oiChangePct: number;
  buildup: BuildupCategory;
  pcr: number;
  maxPain: number;
  lotSize: number;
  optionsChain: OptionChainRow[];
}

export interface MarketQuote {
  symbol: string;
  companyName: string;
  exchange: Exchange;
  sector: string;
  indices: string[];
  isFno: boolean;
  ltp: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePct: number;
  volume: number;
  avgVolume: number;
  volumeRatio: number;
  bid: number;
  ask: number;
  deliveryPct: number;
  oi: number;
  oiChange: number;
  oiChangePct: number;
  buildup: BuildupCategory;
  direction: Direction;
  relativeStrength: number; // 0-100
  signalStrength: number; // 0-100
  momentumScore: number; // -100 to +100
  volatilityPct: number;
  riskReward: number;
  signalCategory: string;
  timeframe: Timeframe;
  levels: SupportResistanceLevels;
  sparkline: number[];
  miniCandles: OhlcCandle[];
  volumeProfile: number[]; // 10 normalized horizontal volume bars
  signalGeneratedAt: string;
  updatedAt: string;
  dataSource: FeedMode;
}

export interface IndexQuote {
  symbol: string;
  name: string;
  exchange: Exchange;
  ltp: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  updatedAt: string;
}

export interface SectorSummary {
  sector: string;
  changePct: number;
  advances: number;
  declines: number;
  neutral: number;
  avgStrength: number;
  totalVolume: number;
  topStock: string;
  direction: Direction;
}

export interface MarketBreadth {
  total: number;
  bullish: number;
  bearish: number;
  neutral: number;
  advances: number;
  declines: number;
  unchanged: number;
  adRatio: number;
  sentiment: 'STRONGLY BULLISH' | 'BULLISH' | 'NEUTRAL' | 'BEARISH' | 'STRONGLY BEARISH';
  sentimentScore: number; // 0-100
  totalVolume: number;
  avgVolatility: number;
  updatedAt: string;
}

export interface FeedHealth {
  mode: FeedMode;
  providerName: string;
  connected: boolean;
  marketOpen: boolean;
  sessionLabel: string;
  delaySeconds: number;
  lastUpdate: string;
  stale: boolean;
  tickCount: number;
  connectedClients: number;
  subscribedSymbols: number;
  uptimeSeconds: number;
}

export interface MarketSnapshotPayload {
  health: FeedHealth;
  breadth: MarketBreadth;
  indices: IndexQuote[];
  sectors: SectorSummary[];
  quotes: MarketQuote[];
}

export interface OrderBlockConfig {
  minDisplacementRatio: number; // body / avgBody threshold (e.g. 1.45)
  minVolumeRatio: number; // candle vol / avgVol threshold (e.g. 1.15)
  swingLookback: number; // bars for BOS/CHoCH detection
}

export interface RiskCalcInput {
  capital: number;
  riskPct: number;
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  leverage?: number;
}

export interface RiskCalcOutput {
  direction: 'LONG' | 'SHORT';
  riskPerShare: number;
  rewardPerShare: number;
  riskRewardRatio: number;
  maxCapitalAtRisk: number;
  positionSize: number;
  positionValue: number;
  marginRequired: number;
  potentialProfit: number;
  potentialLoss: number;
  breakevenWinRatePct: number;
}
