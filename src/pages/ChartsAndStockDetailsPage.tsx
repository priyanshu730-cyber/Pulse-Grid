import React, { useEffect, useState } from 'react';
import { ArrowLeft, BellPlus, Bookmark, BookmarkCheck, CandlestickChart, Columns3, Newspaper, TrendingDown, TrendingUp } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { LightweightChartWidget } from '../components/LightweightChartWidget.tsx';
import { buildupLabel, calculateEMA, calculateRSI } from '../engine/marketMath.ts';
import type {
  DerivativesSnapshot,
  LiquidityLevel,
  MarketQuote,
  OhlcCandle,
  OrderBlockZone,
  StructureEvent,
  Timeframe,
} from '../engine/types.ts';
import type { PageId } from '../navigation.ts';

interface StockDetailPayload {
  quote: MarketQuote;
  candles: OhlcCandle[];
  orderBlocks: OrderBlockZone[];
  liquidity: LiquidityLevel[];
  structureEvents: StructureEvent[];
  derivatives: DerivativesSnapshot;
}

export const ChartsAndStockDetailsPage: React.FC<{ mode: PageId }> = ({ mode }) => {
  const {
    selectedSymbol,
    openStockDetails,
    setActivePage,
    snapshot,
    timeframe,
    setTimeframe,
    isWatched,
    toggleWatchlist,
    addAlert,
    getQuote,
  } = useTerminal();

  const [detail, setDetail] = useState<StockDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [mtfData, setMtfData] = useState<Record<string, StockDetailPayload>>({});
  const [alertPrice, setAlertPrice] = useState('');

  const quotes = snapshot?.quotes ?? [];
  const liveQuote = getQuote(selectedSymbol) ?? detail?.quote;

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/market/stock/${encodeURIComponent(selectedSymbol)}?timeframe=${timeframe}`)
      .then((r) => (r.ok ? r.json() : fetch(`/api/market/stock/RELIANCE?timeframe=${timeframe}`).then((f) => (f.ok ? f.json() : null))))
      .then((data) => {
        if (!active || !data) return;
        setDetail(data);
        setAlertPrice(String(data.quote.levels.r1));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [selectedSymbol, timeframe]);

  useEffect(() => {
    if (mode !== 'multi-timeframe') return;
    let active = true;
    const tfs: Timeframe[] = ['5m', '15m', '1h', '1D'];
    Promise.all(
      tfs.map((tf) =>
        fetch(`/api/market/stock/${encodeURIComponent(selectedSymbol)}?timeframe=${tf}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => [tf, d] as const),
      ),
    ).then((pairs) => {
      if (!active) return;
      const map: Record<string, StockDetailPayload> = {};
      for (const [tf, d] of pairs) {
        if (d) map[tf] = d;
      }
      setMtfData(map);
    });
    return () => {
      active = false;
    };
  }, [mode, selectedSymbol]);

  const handleAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const threshold = Number(alertPrice);
    if (!Number.isFinite(threshold) || threshold <= 0) return;
    await addAlert({
      symbol: selectedSymbol,
      conditionType: 'PRICE_ABOVE',
      threshold,
      timeframe,
      channel: 'IN_APP',
      note: `Created from ${selectedSymbol} research page`,
    });
  };

  // 1. MULTI-TIMEFRAME ANALYSIS VIEW
  if (mode === 'multi-timeframe') {
    const tfs: Timeframe[] = ['5m', '15m', '1h', '1D'];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
              <Columns3 className="w-5 h-5 text-[var(--pg-cyan)]" />
              Multi-Timeframe Alignment — {selectedSymbol}
            </h1>
            <p className="text-xs text-[var(--pg-text-muted)]">
              Synchronized 5m, 15m, 1h, and Daily EMA trend, RSI momentum, Order Block status, and structure confluence.
            </p>
          </div>
          <select
            value={selectedSymbol}
            onChange={(e) => openStockDetails(e.target.value)}
            aria-label="Select symbol for multi-timeframe analysis"
            className="h-8 px-3 rounded bg-[var(--pg-card)] border border-[var(--pg-border-strong)] font-mono text-xs text-[var(--pg-text)]"
          >
            {quotes.map((q) => (
              <option key={q.symbol} value={q.symbol}>{q.symbol} — {q.companyName}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {tfs.map((tf) => {
            const payload = mtfData[tf];
            if (!payload) {
              return <div key={tf} className="h-44 rounded border border-[var(--pg-border)] bg-[var(--pg-card)] animate-pulse" />;
            }
            const closes = payload.candles.map((c) => c.close);
            const ema9 = calculateEMA(closes, 9).at(-1) ?? 0;
            const ema21 = calculateEMA(closes, 21).at(-1) ?? 0;
            const rsi = calculateRSI(closes, 14).at(-1) ?? 50;
            const bias = ema9 >= ema21 ? 'BULLISH' : 'BEARISH';
            const topOb = payload.orderBlocks[0];
            return (
              <div key={tf} className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[var(--pg-cyan)]">{tf} TIMEFRAME</span>
                  <span className={`font-mono text-xs font-bold ${bias === 'BULLISH' ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                    {bias} TREND
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                  <div className="rounded bg-[var(--pg-bg-secondary)] p-2">
                    <div className="text-[10px] text-[var(--pg-text-muted)]">EMA 9 / 21</div>
                    <div className="font-semibold">{ema9.toFixed(1)} / {ema21.toFixed(1)}</div>
                  </div>
                  <div className="rounded bg-[var(--pg-bg-secondary)] p-2">
                    <div className="text-[10px] text-[var(--pg-text-muted)]">RSI (14)</div>
                    <div className={`font-bold ${rsi >= 55 ? 'text-[var(--pg-bull)]' : rsi <= 45 ? 'text-[var(--pg-bear)]' : ''}`}>{rsi.toFixed(1)}</div>
                  </div>
                  <div className="rounded bg-[var(--pg-bg-secondary)] p-2">
                    <div className="text-[10px] text-[var(--pg-text-muted)]">Order Blocks</div>
                    <div className="font-semibold">{payload.orderBlocks.length} active</div>
                  </div>
                </div>
                {topOb && (
                  <div className="text-[11px] font-mono text-[var(--pg-text-muted)] border-t border-[var(--pg-border)] pt-2">
                    Latest OB: <strong className={topOb.type === 'BULLISH' ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}>{topOb.type} {topOb.status}</strong> ₹{topOb.low.toFixed(1)}–₹{topOb.high.toFixed(1)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. ADVANCED CHARTS WORKSPACE
  if (mode === 'advanced-charts') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CandlestickChart className="w-5 h-5 text-[var(--pg-cyan)]" />
            <h1 className="text-lg font-bold text-[var(--pg-text)]">Advanced Technical Charts</h1>
          </div>
          <select
            value={selectedSymbol}
            onChange={(e) => openStockDetails(e.target.value)}
            aria-label="Choose chart instrument"
            className="h-8 px-3 rounded bg-[var(--pg-card)] border border-[var(--pg-border-strong)] font-mono text-xs text-[var(--pg-text)]"
          >
            {quotes.map((q) => (
              <option key={q.symbol} value={q.symbol}>
                {q.symbol} · ₹{q.ltp.toFixed(2)} ({q.changePct >= 0 ? '+' : ''}{q.changePct.toFixed(2)}%)
              </option>
            ))}
          </select>
        </div>

        {loading || !detail ? (
          <div className="h-[520px] rounded border border-[var(--pg-border)] bg-[var(--pg-card)] animate-pulse" />
        ) : (
          <LightweightChartWidget
            symbol={selectedSymbol}
            candles={detail.candles}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            orderBlocks={detail.orderBlocks}
            liquidity={detail.liquidity}
            levels={detail.quote.levels}
            height={520}
          />
        )}
      </div>
    );
  }

  // 3. COMPLETE INDIVIDUAL STOCK RESEARCH DETAILS PAGE
  const isBull = (liveQuote?.changePct ?? 0) >= 0;
  const watched = isWatched(selectedSymbol);

  const syntheticNews = [
    {
      time: '14:15 IST',
      source: 'Exchange Filing Feed (Demo)',
      headline: `${selectedSymbol} futures open interest ${liveQuote && liveQuote.oiChangePct >= 0 ? 'expands' : 'contracts'} by ${Math.abs(liveQuote?.oiChangePct ?? 2.4).toFixed(1)}% amid ${liveQuote?.sector ?? 'sectoral'} rotation.`,
    },
    {
      time: '12:40 IST',
      source: 'Derivatives Desk Note (Demo)',
      headline: `Options writers active around ₹${detail?.derivatives.maxPain ?? liveQuote?.ltp.toFixed(0)} Max Pain strike with PCR at ${detail?.derivatives.pcr.toFixed(2) ?? '1.05'}.`,
    },
    {
      time: '10:05 IST',
      source: 'Market Structure Monitor (Demo)',
      headline: `Algorithmic scanner logged ${detail?.orderBlocks.length ?? 0} ${timeframe} order block zones and ${detail?.liquidity.filter((l) => l.swept).length ?? 0} liquidity sweep(s).`,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Stock Header Banner */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActivePage('live-market-flow')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--pg-border-strong)] bg-[var(--pg-bg-secondary)] hover:border-[#00E08A] text-xs font-mono text-[var(--pg-text)] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#00E08A]" />
              <span>Back to Market Flow</span>
            </button>
            <select
              value={selectedSymbol}
              onChange={(e) => openStockDetails(e.target.value)}
              aria-label="Switch stock research symbol"
              className="font-mono text-lg font-bold bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] rounded px-2 py-0.5 text-[var(--pg-text)]"
            >
              {quotes.map((q) => (
                <option key={q.symbol} value={q.symbol}>{q.symbol}</option>
              ))}
            </select>
            <span className="text-xs text-[var(--pg-text-muted)]">{liveQuote?.companyName}</span>
            <span className="font-mono text-[11px] text-[var(--pg-cyan)]">{liveQuote?.sector}</span>
            <span className="font-mono text-[10.5px] text-[var(--pg-warn)]">DEMO QUOTE</span>
          </div>

          {liveQuote && (
            <div className="flex flex-wrap items-baseline gap-3 font-mono">
              <span className="text-2xl font-bold text-[var(--pg-text)]">
                ₹{liveQuote.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
              <span className={`text-sm font-semibold inline-flex items-center gap-1 ${isBull ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                {isBull ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                {isBull ? '+' : ''}{liveQuote.change.toFixed(2)} ({isBull ? '+' : ''}{liveQuote.changePct.toFixed(2)}%)
              </span>
              <span className="text-xs text-[var(--pg-text-muted)]">
                O: ₹{liveQuote.open.toFixed(1)} · H: ₹{liveQuote.high.toFixed(1)} · L: ₹{liveQuote.low.toFixed(1)} · Prev: ₹{liveQuote.prevClose.toFixed(1)}
              </span>
            </div>
          )}
        </div>

        {/* Watchlist + Alert Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleWatchlist(selectedSymbol)}
            className={`px-3 py-1.5 rounded border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              watched
                ? 'border-[#00E89A]/50 bg-[#00E89A]/15 text-[var(--pg-bull)]'
                : 'border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] hover:border-[var(--pg-cyan)]'
            }`}
          >
            {watched ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            {watched ? 'In Watchlist' : 'Add to Watchlist'}
          </button>

          <form onSubmit={handleAlertSubmit} className="flex items-center gap-1.5">
            <input
              type="number"
              step="0.05"
              value={alertPrice}
              onChange={(e) => setAlertPrice(e.target.value)}
              aria-label="Alert trigger price"
              className="w-24 h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono text-xs text-[var(--pg-text)]"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded bg-[#FFC857]/15 border border-[#FFC857]/40 text-[var(--pg-warn)] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#FFC857]/25"
            >
              <BellPlus className="w-3.5 h-3.5" />
              Create Alert
            </button>
          </form>
        </div>
      </div>

      {/* Main Interactive Candlestick Chart */}
      {loading || !detail ? (
        <div className="h-[420px] rounded border border-[var(--pg-border)] bg-[var(--pg-card)] animate-pulse" />
      ) : (
        <LightweightChartWidget
          symbol={selectedSymbol}
          candles={detail.candles}
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
          orderBlocks={detail.orderBlocks}
          liquidity={detail.liquidity}
          levels={detail.quote.levels}
          height={420}
        />
      )}

      {/* 3-Column Deep Research Breakdown */}
      {detail && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Order Blocks & Structure */}
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5 space-y-2.5">
            <h2 className="text-xs font-bold font-mono text-[var(--pg-cyan)]">ORDER BLOCKS & STRUCTURE ({timeframe})</h2>
            <div className="space-y-2">
              {detail.orderBlocks.slice(0, 4).map((ob) => (
                <div key={ob.id} className="rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] p-2.5 text-xs">
                  <div className="flex items-center justify-between font-mono">
                    <span className={ob.type === 'BULLISH' ? 'text-[var(--pg-bull)] font-bold' : 'text-[var(--pg-bear)] font-bold'}>
                      {ob.type} ({ob.status})
                    </span>
                    <span className="font-semibold">₹{ob.low.toFixed(1)}–₹{ob.high.toFixed(1)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--pg-text-muted)]">{ob.ruleSummary}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Liquidity & Support/Resistance */}
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5 space-y-2.5">
            <h2 className="text-xs font-bold font-mono text-[var(--pg-warn)]">LIQUIDITY POOLS & KEY LEVELS</h2>
            <div className="grid grid-cols-4 gap-1.5 font-mono text-xs pb-2 border-b border-[var(--pg-border)]">
              <div><div className="text-[10px] text-[var(--pg-text-muted)]">S2</div><div className="text-[var(--pg-bull)] font-semibold">{detail.quote.levels.s2.toFixed(0)}</div></div>
              <div><div className="text-[10px] text-[var(--pg-text-muted)]">S1</div><div className="text-[var(--pg-bull)] font-semibold">{detail.quote.levels.s1.toFixed(0)}</div></div>
              <div><div className="text-[10px] text-[var(--pg-text-muted)]">R1</div><div className="text-[var(--pg-bear)] font-semibold">{detail.quote.levels.r1.toFixed(0)}</div></div>
              <div><div className="text-[10px] text-[var(--pg-text-muted)]">R2</div><div className="text-[var(--pg-bear)] font-semibold">{detail.quote.levels.r2.toFixed(0)}</div></div>
            </div>
            <div className="space-y-1.5">
              {detail.liquidity.slice(0, 4).map((l) => (
                <div key={l.id} className="flex items-center justify-between text-xs font-mono py-1 border-b border-[var(--pg-border)] last:border-none">
                  <span className="text-[var(--pg-cyan)]">{l.kind} {l.swept ? '· SWEPT' : ''}</span>
                  <span className="font-bold text-[var(--pg-warn)]">₹{l.price.toFixed(2)}</span>
                  <span className="text-[var(--pg-text-muted)]">Score {l.concentrationScore}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Derivatives & Related Catalysts */}
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5 space-y-3">
            <h2 className="text-xs font-bold font-mono text-[var(--pg-bull)]">OPEN INTEREST & CATALYSTS</h2>
            <div className="grid grid-cols-2 gap-2 font-mono text-xs pb-2 border-b border-[var(--pg-border)]">
              <div>
                <div className="text-[10px] text-[var(--pg-text-muted)]">Build-Up</div>
                <div className="font-bold text-[var(--pg-text)]">{buildupLabel(detail.derivatives.buildup)}</div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--pg-text-muted)]">PCR / Max Pain</div>
                <div className="font-bold text-[var(--pg-cyan)]">{detail.derivatives.pcr.toFixed(2)} / ₹{detail.derivatives.maxPain}</div>
              </div>
            </div>
            <div className="space-y-2">
              {syntheticNews.map((n, i) => (
                <div key={i} className="text-xs">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[var(--pg-text-muted)]">
                    <Newspaper className="w-3 h-3 text-[var(--pg-cyan)]" />
                    <span>{n.time}</span> · <span>{n.source}</span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-[var(--pg-text)] leading-snug">{n.headline}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
