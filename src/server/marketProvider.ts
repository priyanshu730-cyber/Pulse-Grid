import {
  buildupLabel,
  calculateMaxPain,
  calculatePCR,
  calculateSupportResistance,
  clamp,
  classifyBuildup,
  classifyDirection,
  computeVolumeProfile,
  detectLiquidityZones,
  detectMarketStructure,
  detectOrderBlocks,
  round2,
} from '../engine/marketMath.ts';
import type {
  DerivativesSnapshot,
  Direction,
  Exchange,
  FeedHealth,
  FeedMode,
  IndexQuote,
  LiquidityLevel,
  MarketBreadth,
  MarketQuote,
  MarketSnapshotPayload,
  OhlcCandle,
  OptionChainRow,
  OrderBlockConfig,
  OrderBlockZone,
  SectorSummary,
  StructureEvent,
  Timeframe,
} from '../engine/types.ts';

export interface StockSeed {
  symbol: string;
  companyName: string;
  sector: string;
  indices: string[];
  isFno: boolean;
  basePrice: number;
  bias: number; // initial directional bias for realistic distribution
  avgVolume: number;
  lotSize: number;
  baseOi: number;
}

const INDIAN_STOCK_UNIVERSE: StockSeed[] = [
  { symbol: 'RELIANCE', companyName: 'Reliance Industries Ltd', sector: 'OIL & GAS', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 1294.5, bias: 1.85, avgVolume: 9800000, lotSize: 500, baseOi: 42500000 },
  { symbol: 'HDFCBANK', companyName: 'HDFC Bank Ltd', sector: 'BANK', indices: ['NIFTY 50', 'BANK NIFTY', 'SENSEX'], isFno: true, basePrice: 1768.2, bias: 1.42, avgVolume: 14200000, lotSize: 550, baseOi: 61200000 },
  { symbol: 'ICICIBANK', companyName: 'ICICI Bank Ltd', sector: 'BANK', indices: ['NIFTY 50', 'BANK NIFTY', 'SENSEX'], isFno: true, basePrice: 1324.8, bias: 2.15, avgVolume: 11500000, lotSize: 700, baseOi: 54800000 },
  { symbol: 'BHARTIARTL', companyName: 'Bharti Airtel Ltd', sector: 'TELECOM', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 1682.4, bias: 2.48, avgVolume: 6400000, lotSize: 475, baseOi: 28900000 },
  { symbol: 'TATASTEEL', companyName: 'Tata Steel Ltd', sector: 'METAL', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 156.9, bias: 3.12, avgVolume: 38500000, lotSize: 5500, baseOi: 118000000 },
  { symbol: 'HINDALCO', companyName: 'Hindalco Industries Ltd', sector: 'METAL', indices: ['NIFTY 50'], isFno: true, basePrice: 678.4, bias: 2.64, avgVolume: 7200000, lotSize: 1400, baseOi: 31400000 },
  { symbol: 'JSWSTEEL', companyName: 'JSW Steel Ltd', sector: 'METAL', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 984.6, bias: 1.92, avgVolume: 4100000, lotSize: 675, baseOi: 19200000 },
  { symbol: 'SUNPHARMA', companyName: 'Sun Pharmaceutical Inds', sector: 'PHARMA', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 1842.0, bias: 1.78, avgVolume: 3200000, lotSize: 350, baseOi: 15800000 },
  { symbol: 'BEL', companyName: 'Bharat Electronics Ltd', sector: 'DEFENCE', indices: ['NIFTY 50'], isFno: true, basePrice: 314.8, bias: 3.45, avgVolume: 24500000, lotSize: 2850, baseOi: 86500000 },
  { symbol: 'HAL', companyName: 'Hindustan Aeronautics Ltd', sector: 'DEFENCE', indices: ['NIFTY NEXT 50'], isFno: true, basePrice: 4462.5, bias: 2.75, avgVolume: 2150000, lotSize: 150, baseOi: 11200000 },
  { symbol: 'NTPC', companyName: 'NTPC Ltd', sector: 'POWER', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 392.4, bias: 1.56, avgVolume: 15400000, lotSize: 1500, baseOi: 62400000 },
  { symbol: 'POWERGRID', companyName: 'Power Grid Corp of India', sector: 'POWER', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 328.9, bias: 1.18, avgVolume: 12100000, lotSize: 1800, baseOi: 48200000 },
  { symbol: 'TCS', companyName: 'Tata Consultancy Services', sector: 'IT', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 4186.0, bias: 1.32, avgVolume: 2800000, lotSize: 175, baseOi: 14100000 },
  { symbol: 'INFY', companyName: 'Infosys Ltd', sector: 'IT', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 1924.5, bias: 1.65, avgVolume: 6900000, lotSize: 400, baseOi: 35600000 },
  { symbol: 'M&M', companyName: 'Mahindra & Mahindra Ltd', sector: 'AUTO', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 3042.0, bias: 2.24, avgVolume: 3400000, lotSize: 350, baseOi: 17600000 },
  { symbol: 'MARUTI', companyName: 'Maruti Suzuki India Ltd', sector: 'AUTO', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 12185.0, bias: 0.94, avgVolume: 620000, lotSize: 50, baseOi: 3200000 },
  { symbol: 'ULTRACEMCO', companyName: 'UltraTech Cement Ltd', sector: 'CEMENT', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 11420.0, bias: 1.48, avgVolume: 490000, lotSize: 50, baseOi: 2600000 },
  { symbol: 'DLF', companyName: 'DLF Ltd', sector: 'REALTY', indices: ['NIFTY NEXT 50'], isFno: true, basePrice: 864.2, bias: 2.86, avgVolume: 8200000, lotSize: 825, baseOi: 39400000 },
  { symbol: 'ONGC', companyName: 'Oil & Natural Gas Corp', sector: 'OIL & GAS', indices: ['NIFTY 50'], isFno: true, basePrice: 268.4, bias: 1.24, avgVolume: 18600000, lotSize: 1925, baseOi: 71500000 },
  { symbol: 'BAJFINANCE', companyName: 'Bajaj Finance Ltd', sector: 'BANK', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 7248.0, bias: 1.72, avgVolume: 1580000, lotSize: 125, baseOi: 9400000 },
  // Bearish & Negative momentum names
  { symbol: 'HINDUNILVR', companyName: 'Hindustan Unilever Ltd', sector: 'FMCG', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 2418.6, bias: -2.18, avgVolume: 2650000, lotSize: 300, baseOi: 16200000 },
  { symbol: 'ITC', companyName: 'ITC Ltd', sector: 'FMCG', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 468.2, bias: -1.64, avgVolume: 16800000, lotSize: 1600, baseOi: 84200000 },
  { symbol: 'ASIANPAINT', companyName: 'Asian Paints Ltd', sector: 'CONSUMER', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 2486.0, bias: -2.84, avgVolume: 2950000, lotSize: 200, baseOi: 14800000 },
  { symbol: 'TITAN', companyName: 'Titan Company Ltd', sector: 'CONSUMER', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 3342.0, bias: -1.92, avgVolume: 1850000, lotSize: 175, baseOi: 10900000 },
  { symbol: 'SBIN', companyName: 'State Bank of India', sector: 'PSU BANK', indices: ['NIFTY 50', 'BANK NIFTY', 'SENSEX'], isFno: true, basePrice: 834.5, bias: -1.48, avgVolume: 19200000, lotSize: 750, baseOi: 78500000 },
  { symbol: 'KOTAKBANK', companyName: 'Kotak Mahindra Bank Ltd', sector: 'BANK', indices: ['NIFTY 50', 'BANK NIFTY', 'SENSEX'], isFno: true, basePrice: 1742.0, bias: -1.35, avgVolume: 5100000, lotSize: 400, baseOi: 27400000 },
  { symbol: 'AXISBANK', companyName: 'Axis Bank Ltd', sector: 'BANK', indices: ['NIFTY 50', 'BANK NIFTY', 'SENSEX'], isFno: true, basePrice: 1148.6, bias: -1.82, avgVolume: 9600000, lotSize: 625, baseOi: 49200000 },
  { symbol: 'TATAMOTORS', companyName: 'Tata Motors Ltd', sector: 'AUTO', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 816.4, bias: -2.65, avgVolume: 17400000, lotSize: 550, baseOi: 66800000 },
  { symbol: 'LT', companyName: 'Larsen & Toubro Ltd', sector: 'CAP GOODS', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 3584.0, bias: -1.74, avgVolume: 2750000, lotSize: 150, baseOi: 15400000 },
  { symbol: 'ADANIPORTS', companyName: 'Adani Ports & SEZ Ltd', sector: 'LOGISTICS', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 1246.0, bias: -2.36, avgVolume: 5800000, lotSize: 400, baseOi: 29800000 },
  { symbol: 'ADANIENT', companyName: 'Adani Enterprises Ltd', sector: 'LOGISTICS', indices: ['NIFTY 50'], isFno: true, basePrice: 2512.0, bias: -2.94, avgVolume: 3600000, lotSize: 300, baseOi: 18600000 },
  { symbol: 'WIPRO', companyName: 'Wipro Ltd', sector: 'IT', indices: ['NIFTY 50'], isFno: true, basePrice: 294.6, bias: -1.22, avgVolume: 11200000, lotSize: 1500, baseOi: 41200000 },
  { symbol: 'TECHM', companyName: 'Tech Mahindra Ltd', sector: 'IT', indices: ['NIFTY 50'], isFno: true, basePrice: 1692.0, bias: -0.95, avgVolume: 2350000, lotSize: 600, baseOi: 13500000 },
  { symbol: 'TRENT', companyName: 'Trent Ltd', sector: 'NEW-AGE', indices: ['NIFTY 50'], isFno: true, basePrice: 6824.0, bias: -3.14, avgVolume: 1480000, lotSize: 100, baseOi: 6800000 },
  { symbol: 'COALINDIA', companyName: 'Coal India Ltd', sector: 'POWER', indices: ['NIFTY 50'], isFno: true, basePrice: 416.8, bias: 0.14, avgVolume: 9800000, lotSize: 2100, baseOi: 44600000 },
  { symbol: 'HCLTECH', companyName: 'HCL Technologies Ltd', sector: 'IT', indices: ['NIFTY 50', 'SENSEX'], isFno: true, basePrice: 1862.5, bias: -0.08, avgVolume: 3100000, lotSize: 350, baseOi: 14900000 },
];

const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1D': 86400,
};

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Checks whether Indian Equity Markets (NSE/BSE: Mon-Fri 09:15–15:30 IST) are open.
 */
export function getIndianMarketSessionStatus(now = new Date()): {
  marketOpen: boolean;
  sessionLabel: string;
} {
  // Convert UTC to IST (+5:30)
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const day = ist.getUTCDay(); // 0=Sun, 6=Sat
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();

  if (day === 0 || day === 6) {
    return { marketOpen: false, sessionLabel: 'NSE/BSE Closed (Weekend — Showing Demo Session)' };
  }
  if (minutes >= 555 && minutes <= 930) {
    return { marketOpen: true, sessionLabel: 'NSE/BSE Regular Session (09:15–15:30 IST)' };
  }
  if (minutes >= 540 && minutes < 555) {
    return { marketOpen: false, sessionLabel: 'Pre-Open Call Auction (09:00–09:15 IST)' };
  }
  return { marketOpen: false, sessionLabel: 'After-Hours — Last Session / Demo Feed' };
}

export interface IMarketDataProvider {
  readonly mode: FeedMode;
  readonly providerName: string;
  start(): void;
  stop(): void;
  getSnapshot(exchange?: Exchange): MarketSnapshotPayload;
  getStockDetail(symbol: string, timeframe?: Timeframe, obConfig?: OrderBlockConfig): {
    quote: MarketQuote;
    candles: OhlcCandle[];
    orderBlocks: OrderBlockZone[];
    liquidity: LiquidityLevel[];
    structureEvents: StructureEvent[];
    derivatives: DerivativesSnapshot;
  } | null;
  getCandles(symbol: string, timeframe: Timeframe): OhlcCandle[];
  getAllOrderBlocks(timeframe: Timeframe, config?: OrderBlockConfig): OrderBlockZone[];
  getAllLiquidity(symbol?: string): LiquidityLevel[];
  getHealth(connectedClients: number): FeedHealth;
  subscribe(listener: (snapshot: MarketSnapshotPayload) => void): () => void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
}

export class DemoIndianMarketProvider implements IMarketDataProvider {
  public readonly mode: FeedMode;
  public readonly providerName: string;

  private quotes = new Map<string, MarketQuote>();
  private candlesCache = new Map<string, OhlcCandle[]>();
  private indices: IndexQuote[] = [];
  private listeners = new Set<(snapshot: MarketSnapshotPayload) => void>();
  private timer: NodeJS.Timeout | null = null;
  private startedAt = Date.now();
  private lastUpdateMs = Date.now();
  private tickCount = 0;
  private paused = false;

  constructor() {
    const envProvider = (process.env['MARKET_DATA_PROVIDER'] ?? 'DEMO').toUpperCase();
    const hasKey = Boolean(process.env['MARKET_DATA_API_KEY']?.trim());
    // Strictly never claim LIVE mode unless an authorized provider adapter + credentials are verified
    this.mode = envProvider !== 'DEMO' && hasKey ? 'DELAYED' : 'DEMO';
    this.providerName =
      this.mode === 'DEMO'
        ? 'PULSEGRID Seeded NSE/BSE Simulator (DEMO MODE)'
        : `${envProvider} Adapter (Fallback Demo Stream until Live WS Handshake)`;

    this.initializeUniverse();
  }

  private generateCandlesForSeed(seed: StockSeed, timeframe: Timeframe, count = 110): OhlcCandle[] {
    const step = TIMEFRAME_SECONDS[timeframe];
    const nowSec = Math.floor(Date.now() / 1000);
    const alignedEnd = nowSec - (nowSec % step);
    const rand = seededRandom(hashString(`${seed.symbol}-${timeframe}`));

    // Start backwards so final close lands near basePrice * (1 + bias/100)
    const targetClose = seed.basePrice * (1 + seed.bias / 100);
    const startPrice = seed.basePrice * (1 - seed.bias * 0.003);
    const candles: OhlcCandle[] = [];

    let price = startPrice;
    const driftPerBar = (targetClose - startPrice) / count;
    const baseVol = Math.max(2500, Math.round((seed.avgVolume / 75) * (step / 300)));

    for (let i = 0; i < count; i++) {
      const time = alignedEnd - (count - 1 - i) * step;
      const open = price;
      const volatility = seed.basePrice * (timeframe === '1D' ? 0.014 : 0.0045);

      // Inject periodic strong impulse bars & equal highs/lows so Order Block + Liquidity engines produce authentic signals
      const isImpulseBar = i === count - 18 || i === count - 9 || i === count - 32;
      const isOpposingBase = i === count - 19 || i === count - 10 || i === count - 33;

      let delta = driftPerBar + (rand() - 0.5) * volatility * 1.4;
      let volMultiplier = 0.7 + rand() * 0.8;

      if (isOpposingBase) {
        delta = (seed.bias >= 0 ? -1 : 1) * volatility * 0.95;
        volMultiplier = 1.25;
      } else if (isImpulseBar) {
        delta = (seed.bias >= 0 ? 1 : -1) * volatility * 2.5;
        volMultiplier = 2.35 + rand() * 0.9;
      }

      const close = Math.max(1, open + delta);
      const wickUp = rand() * volatility * 0.65;
      const wickDown = rand() * volatility * 0.65;
      const high = Math.max(open, close) + wickUp;
      const low = Math.max(0.5, Math.min(open, close) - wickDown);
      const volume = Math.round(baseVol * volMultiplier);

      candles.push({
        time,
        open: round2(open),
        high: round2(high),
        low: round2(low),
        close: round2(close),
        volume,
      });
      price = close;
    }

    return candles;
  }

  private initializeUniverse(): void {
    const nowIso = new Date().toISOString();

    for (const seed of INDIAN_STOCK_UNIVERSE) {
      const candles15m = this.generateCandlesForSeed(seed, '15m', 110);
      this.candlesCache.set(`${seed.symbol}:15m`, candles15m);

      const last = candles15m[candles15m.length - 1];
      const prevClose = round2(seed.basePrice);
      const ltp = last.close;
      const change = round2(ltp - prevClose);
      const changePct = round2((change / prevClose) * 100);
      const rand = seededRandom(hashString(seed.symbol));

      const oiChangePct = round2(
        seed.bias >= 0 ? 1.8 + rand() * 8.4 : seed.bias < -1.5 ? 2.2 + rand() * 7.5 : (rand() - 0.5) * 6,
      );
      const oi = Math.round(seed.baseOi * (1 + oiChangePct / 100));
      const oiChange = oi - seed.baseOi;
      const buildup = classifyBuildup(changePct, oiChangePct);

      const volume = Math.round(seed.avgVolume * (0.85 + Math.abs(seed.bias) * 0.28 + rand() * 0.4));
      const volumeRatio = round2(volume / seed.avgVolume);
      const relativeStrength = clamp(Math.round(50 + changePct * 12 + (volumeRatio - 1) * 8), 8, 97);
      const signalStrength = clamp(
        Math.round(55 + Math.abs(changePct) * 11 + Math.min(volumeRatio, 2.5) * 6 + Math.abs(oiChangePct) * 1.1),
        22,
        98,
      );
      const direction = classifyDirection(changePct, relativeStrength);
      const levels = calculateSupportResistance(candles15m, ltp);
      const riskDenom = Math.max(Math.abs(ltp - levels.s1), ltp * 0.005);
      const rewardNum = Math.max(Math.abs(levels.r2 - ltp), ltp * 0.01);
      const riskReward = round2(
        direction === 'BEARISH'
          ? Math.max(Math.abs(ltp - levels.s2), ltp * 0.01) / Math.max(Math.abs(levels.r1 - ltp), ltp * 0.005)
          : rewardNum / riskDenom,
      );

      const dayHigh = round2(Math.max(ltp, ...candles15m.slice(-24).map((c) => c.high)));
      const dayLow = round2(Math.min(ltp, ...candles15m.slice(-24).map((c) => c.low)));
      const volatilityPct = round2(((dayHigh - dayLow) / Math.max(prevClose, 1)) * 100);

      const quote: MarketQuote = {
        symbol: seed.symbol,
        companyName: seed.companyName,
        exchange: 'NSE',
        sector: seed.sector,
        indices: seed.indices,
        isFno: seed.isFno,
        ltp,
        open: round2(candles15m[candles15m.length - 25]?.open ?? prevClose),
        high: dayHigh,
        low: dayLow,
        prevClose,
        change,
        changePct,
        volume,
        avgVolume: seed.avgVolume,
        volumeRatio,
        bid: round2(ltp - Math.max(0.05, ltp * 0.0002)),
        ask: round2(ltp + Math.max(0.05, ltp * 0.0002)),
        deliveryPct: round2(32 + rand() * 34),
        oi,
        oiChange,
        oiChangePct,
        buildup,
        direction,
        relativeStrength,
        signalStrength,
        momentumScore: clamp(Math.round(changePct * 26 + (volumeRatio - 1) * 14), -98, 98),
        volatilityPct,
        riskReward: clamp(riskReward, 1.1, 4.8),
        signalCategory:
          direction === 'BULLISH'
            ? buildup === 'LONG_BUILDUP'
              ? 'Order Block Breakout'
              : 'Short Covering Surge'
            : direction === 'BEARISH'
              ? buildup === 'SHORT_BUILDUP'
                ? 'Supply Zone Rejection'
                : 'Long Unwinding Breakdown'
              : 'Range Consolidation',
        timeframe: '15m',
        levels,
        sparkline: candles15m.slice(-24).map((c) => c.close),
        miniCandles: candles15m.slice(-24),
        volumeProfile: computeVolumeProfile(candles15m.slice(-36), 10),
        signalGeneratedAt: nowIso,
        updatedAt: nowIso,
        dataSource: this.mode,
      };

      this.quotes.set(seed.symbol, quote);
    }

    this.indices = [
      { symbol: 'NIFTY 50', name: 'NSE NIFTY 50', exchange: 'NSE', ltp: 24684.5, prevClose: 24512.0, open: 24548.0, high: 24722.4, low: 24504.2, change: 172.5, changePct: 0.7, updatedAt: nowIso },
      { symbol: 'BANK NIFTY', name: 'NSE BANK NIFTY', exchange: 'NSE', ltp: 52846.2, prevClose: 52490.0, open: 52560.0, high: 52940.0, low: 52410.5, change: 356.2, changePct: 0.68, updatedAt: nowIso },
      { symbol: 'SENSEX', name: 'BSE SENSEX', exchange: 'BSE', ltp: 81428.75, prevClose: 80892.4, open: 81010.0, high: 81540.0, low: 80855.0, change: 536.35, changePct: 0.66, updatedAt: nowIso },
      { symbol: 'FINNIFTY', name: 'NIFTY FIN SERVICE', exchange: 'NSE', ltp: 24182.4, prevClose: 24064.0, open: 24090.0, high: 24230.0, low: 24020.0, change: 118.4, changePct: 0.49, updatedAt: nowIso },
      { symbol: 'INDIA VIX', name: 'INDIA VIX', exchange: 'NSE', ltp: 13.84, prevClose: 14.32, open: 14.2, high: 14.48, low: 13.62, change: -0.48, changePct: -3.35, updatedAt: nowIso },
    ];
  }

  public start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.paused) return;
      this.applyDemoTick();
    }, 2200);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  private applyDemoTick(): void {
    const nowIso = new Date().toISOString();
    this.tickCount++;
    this.lastUpdateMs = Date.now();

    // Update a deterministic subset of quotes per tick so prices breathe realistically without chaotic jumps
    const symbols = Array.from(this.quotes.keys());
    const batchSize = 10;
    const offset = (this.tickCount * 5) % symbols.length;

    for (let i = 0; i < batchSize; i++) {
      const sym = symbols[(offset + i) % symbols.length];
      const q = this.quotes.get(sym);
      if (!q) continue;

      const wave = Math.sin(this.tickCount * 0.7 + i * 1.9);
      const jitterPct = wave * 0.0014; // +/- 0.14% max per tick
      const nextLtp = round2(Math.max(1, q.ltp * (1 + jitterPct)));
      const nextChange = round2(nextLtp - q.prevClose);
      const nextChangePct = round2((nextChange / q.prevClose) * 100);
      const volInc = Math.round(q.avgVolume * 0.0018 * (1 + Math.abs(wave)));
      const nextVol = q.volume + volInc;
      const nextVolRatio = round2(nextVol / q.avgVolume);
      const oiDeltaPct = round2(q.oiChangePct + wave * 0.12);
      const nextOi = Math.round(q.oi * (1 + (wave * 0.001)));
      const nextBuildup = classifyBuildup(nextChangePct, oiDeltaPct);
      const nextRs = clamp(Math.round(50 + nextChangePct * 12 + (nextVolRatio - 1) * 8), 8, 97);
      const nextStrength = clamp(
        Math.round(55 + Math.abs(nextChangePct) * 11 + Math.min(nextVolRatio, 2.5) * 6 + Math.abs(oiDeltaPct) * 1.1),
        22,
        98,
      );
      const nextDir = classifyDirection(nextChangePct, nextRs);

      const nextSpark = [...q.sparkline.slice(1), nextLtp];
      const lastMini = q.miniCandles[q.miniCandles.length - 1];
      const updatedLastMini: OhlcCandle = {
        ...lastMini,
        close: nextLtp,
        high: round2(Math.max(lastMini.high, nextLtp)),
        low: round2(Math.min(lastMini.low, nextLtp)),
        volume: lastMini.volume + volInc,
      };
      const nextMiniCandles = [...q.miniCandles.slice(0, -1), updatedLastMini];

      // Update cached 15m candle tail too
      const cached15 = this.candlesCache.get(`${sym}:15m`);
      if (cached15 && cached15.length > 0) {
        cached15[cached15.length - 1] = updatedLastMini;
      }

      this.quotes.set(sym, {
        ...q,
        ltp: nextLtp,
        high: round2(Math.max(q.high, nextLtp)),
        low: round2(Math.min(q.low, nextLtp)),
        change: nextChange,
        changePct: nextChangePct,
        volume: nextVol,
        volumeRatio: nextVolRatio,
        bid: round2(nextLtp - Math.max(0.05, nextLtp * 0.0002)),
        ask: round2(nextLtp + Math.max(0.05, nextLtp * 0.0002)),
        oi: nextOi,
        oiChange: q.oiChange + (nextOi - q.oi),
        oiChangePct: oiDeltaPct,
        buildup: nextBuildup,
        direction: nextDir,
        relativeStrength: nextRs,
        signalStrength: nextStrength,
        momentumScore: clamp(Math.round(nextChangePct * 26 + (nextVolRatio - 1) * 14), -98, 98),
        sparkline: nextSpark,
        miniCandles: nextMiniCandles,
        updatedAt: nowIso,
      });
    }

    // Gently update indices
    this.indices = this.indices.map((idx, idxPos) => {
      const delta = Math.sin(this.tickCount * 0.5 + idxPos) * idx.ltp * 0.00045;
      const nextLtp = round2(idx.ltp + delta);
      const change = round2(nextLtp - idx.prevClose);
      return {
        ...idx,
        ltp: nextLtp,
        high: round2(Math.max(idx.high, nextLtp)),
        low: round2(Math.min(idx.low, nextLtp)),
        change,
        changePct: round2((change / idx.prevClose) * 100),
        updatedAt: nowIso,
      };
    });

    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  public subscribe(listener: (snapshot: MarketSnapshotPayload) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getCandles(symbol: string, timeframe: Timeframe): OhlcCandle[] {
    const clean = symbol.toUpperCase();
    const key = `${clean}:${timeframe}`;
    const existing = this.candlesCache.get(key);
    if (existing) return existing;

    const seed = INDIAN_STOCK_UNIVERSE.find((s) => s.symbol === clean);
    if (!seed) return [];

    const generated = this.generateCandlesForSeed(seed, timeframe, 110);
    // Align tail with live quote LTP
    const quote = this.quotes.get(clean);
    if (quote && generated.length > 0) {
      const last = generated[generated.length - 1];
      generated[generated.length - 1] = {
        ...last,
        close: quote.ltp,
        high: round2(Math.max(last.high, quote.ltp)),
        low: round2(Math.min(last.low, quote.ltp)),
      };
    }
    this.candlesCache.set(key, generated);
    return generated;
  }

  public getHealth(connectedClients = 0): FeedHealth {
    const session = getIndianMarketSessionStatus();
    const ageMs = Date.now() - this.lastUpdateMs;
    return {
      mode: this.mode,
      providerName: this.providerName,
      connected: true,
      marketOpen: session.marketOpen,
      sessionLabel: session.sessionLabel,
      delaySeconds: this.mode === 'DELAYED' ? 15 : 0,
      lastUpdate: new Date(this.lastUpdateMs).toISOString(),
      stale: ageMs > 15000,
      tickCount: this.tickCount,
      connectedClients,
      subscribedSymbols: this.quotes.size,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }

  public getSnapshot(exchange: Exchange = 'NSE', connectedClients = 0): MarketSnapshotPayload {
    const allQuotes = Array.from(this.quotes.values()).map((q) => {
      if (exchange === 'BSE') {
        const bseLtp = round2(q.ltp * 1.0003);
        return { ...q, exchange: 'BSE' as Exchange, ltp: bseLtp };
      }
      return q;
    });

    // Compute sector summaries
    const sectorMap = new Map<string, MarketQuote[]>();
    for (const q of allQuotes) {
      const list = sectorMap.get(q.sector) ?? [];
      list.push(q);
      sectorMap.set(q.sector, list);
    }

    const sectors: SectorSummary[] = Array.from(sectorMap.entries())
      .map(([sector, items]) => {
        const avgChg = round2(items.reduce((s, x) => s + x.changePct, 0) / items.length);
        const advances = items.filter((x) => x.changePct > 0.1).length;
        const declines = items.filter((x) => x.changePct < -0.1).length;
        const neutral = items.length - advances - declines;
        const avgStrength = Math.round(items.reduce((s, x) => s + x.relativeStrength, 0) / items.length);
        const totalVolume = items.reduce((s, x) => s + x.volume, 0);
        const topStock = [...items].sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0]?.symbol ?? '';
        const direction: Direction = avgChg >= 0.2 ? 'BULLISH' : avgChg <= -0.2 ? 'BEARISH' : 'NEUTRAL';
        return {
          sector,
          changePct: avgChg,
          advances,
          declines,
          neutral,
          avgStrength,
          totalVolume,
          topStock,
          direction,
        };
      })
      .sort((a, b) => b.changePct - a.changePct);

    const bullish = allQuotes.filter((q) => q.direction === 'BULLISH').length;
    const bearish = allQuotes.filter((q) => q.direction === 'BEARISH').length;
    const neutral = allQuotes.length - bullish - bearish;
    const advances = allQuotes.filter((q) => q.changePct > 0.05).length;
    const declines = allQuotes.filter((q) => q.changePct < -0.05).length;
    const unchanged = allQuotes.length - advances - declines;
    const adRatio = round2(declines > 0 ? advances / declines : advances);
    const sentimentScore = Math.round((bullish / Math.max(allQuotes.length, 1)) * 100);
    const sentiment =
      sentimentScore >= 65
        ? 'STRONGLY BULLISH'
        : sentimentScore >= 54
          ? 'BULLISH'
          : sentimentScore <= 35
            ? 'STRONGLY BEARISH'
            : sentimentScore <= 46
              ? 'BEARISH'
              : 'NEUTRAL';

    const breadth: MarketBreadth = {
      total: allQuotes.length,
      bullish,
      bearish,
      neutral,
      advances,
      declines,
      unchanged,
      adRatio,
      sentiment,
      sentimentScore,
      totalVolume: allQuotes.reduce((s, q) => s + q.volume, 0),
      avgVolatility: round2(allQuotes.reduce((s, q) => s + q.volatilityPct, 0) / Math.max(allQuotes.length, 1)),
      updatedAt: new Date(this.lastUpdateMs).toISOString(),
    };

    return {
      health: this.getHealth(connectedClients),
      breadth,
      indices: this.indices,
      sectors,
      quotes: allQuotes,
    };
  }

  private buildDerivativesSnapshot(quote: MarketQuote): DerivativesSnapshot {
    const seed = INDIAN_STOCK_UNIVERSE.find((s) => s.symbol === quote.symbol);
    const lotSize = seed?.lotSize ?? 500;
    const step = quote.ltp > 5000 ? 100 : quote.ltp > 1500 ? 50 : quote.ltp > 500 ? 20 : 10;
    const atm = Math.round(quote.ltp / step) * step;
    const rand = seededRandom(hashString(`OPT-${quote.symbol}`));

    const optionsChain: OptionChainRow[] = [];
    for (let offset = -5; offset <= 5; offset++) {
      const strike = atm + offset * step;
      const dist = Math.abs(offset);
      const bullishSkew = quote.direction === 'BULLISH' ? 1.28 : 0.78;
      const callOi = Math.round((240000 + rand() * 380000) * (1 + (offset > 0 ? 0.55 : -0.15)) / (1 + dist * 0.12));
      const putOi = Math.round((240000 + rand() * 380000) * bullishSkew * (1 + (offset < 0 ? 0.55 : -0.15)) / (1 + dist * 0.12));
      const callIntrinsic = Math.max(0, quote.ltp - strike);
      const putIntrinsic = Math.max(0, strike - quote.ltp);
      const timeVal = Math.max(2, step * 0.45 * Math.exp(-dist * 0.28));

      optionsChain.push({
        strike,
        callOi,
        callOiChg: Math.round((rand() - 0.35) * callOi * 0.18),
        callLtp: round2(callIntrinsic + timeVal),
        callIv: round2(13.5 + dist * 1.1 + rand() * 2.5),
        putOi,
        putOiChg: Math.round((rand() - 0.32) * putOi * 0.18),
        putLtp: round2(putIntrinsic + timeVal * 1.04),
        putIv: round2(14.2 + dist * 1.15 + rand() * 2.5),
      });
    }

    return {
      contractName: `${quote.symbol} DEC FUT (NSE F&O)`,
      expiry: '2026-12-31',
      comparisonPeriod: 'Intraday vs Previous Session Close',
      futuresPrice: round2(quote.ltp * 1.0032),
      futuresOi: quote.oi,
      oiChange: quote.oiChange,
      oiChangePct: quote.oiChangePct,
      buildup: quote.buildup,
      pcr: calculatePCR(optionsChain),
      maxPain: calculateMaxPain(optionsChain),
      lotSize,
      optionsChain,
    };
  }

  public getStockDetail(
    symbol: string,
    timeframe: Timeframe = '15m',
    obConfig?: OrderBlockConfig,
  ) {
    const clean = symbol.toUpperCase();
    const quote = this.quotes.get(clean);
    if (!quote) return null;

    const candles = this.getCandles(clean, timeframe);
    const orderBlocks = detectOrderBlocks(clean, timeframe, candles, obConfig);
    const liquidity = detectLiquidityZones(clean, candles);
    const { events: structureEvents } = detectMarketStructure(candles, 3);
    const derivatives = this.buildDerivativesSnapshot(quote);

    return {
      quote,
      candles,
      orderBlocks,
      liquidity,
      structureEvents: structureEvents.slice(-12),
      derivatives,
    };
  }

  public getAllOrderBlocks(timeframe: Timeframe = '15m', config?: OrderBlockConfig): OrderBlockZone[] {
    const all: OrderBlockZone[] = [];
    for (const sym of this.quotes.keys()) {
      const candles = this.getCandles(sym, timeframe);
      const zones = detectOrderBlocks(sym, timeframe, candles, config);
      all.push(...zones.slice(0, 2));
    }
    return all.sort((a, b) => b.strength - a.strength);
  }

  public getAllLiquidity(symbol?: string): LiquidityLevel[] {
    if (symbol) {
      const candles = this.getCandles(symbol.toUpperCase(), '15m');
      return detectLiquidityZones(symbol.toUpperCase(), candles);
    }
    const all: LiquidityLevel[] = [];
    for (const sym of Array.from(this.quotes.keys()).slice(0, 20)) {
      const candles = this.getCandles(sym, '15m');
      all.push(...detectLiquidityZones(sym, candles).slice(0, 3));
    }
    return all.sort((a, b) => b.concentrationScore - a.concentrationScore);
  }
}

export const marketProvider = new DemoIndianMarketProvider();
export { buildupLabel };
