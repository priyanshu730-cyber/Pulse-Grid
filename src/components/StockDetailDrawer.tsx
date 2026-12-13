import React, { useEffect, useState } from 'react';
import { BellPlus, Bookmark, BookmarkCheck, ExternalLink, Layers, TrendingDown, TrendingUp, X } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { buildupLabel } from '../engine/marketMath.ts';
import type { DerivativesSnapshot, LiquidityLevel, MarketQuote, OhlcCandle, OrderBlockZone, StructureEvent } from '../engine/types.ts';

interface StockDetailPayload {
  quote: MarketQuote;
  candles: OhlcCandle[];
  orderBlocks: OrderBlockZone[];
  liquidity: LiquidityLevel[];
  structureEvents: StructureEvent[];
  derivatives: DerivativesSnapshot;
}

export const StockDetailDrawer: React.FC = () => {
  const {
    drawerSymbol,
    closeStockDrawer,
    openStockDetails,
    timeframe,
    isWatched,
    toggleWatchlist,
    addAlert,
    getQuote,
  } = useTerminal();

  const [detail, setDetail] = useState<StockDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [alertPrice, setAlertPrice] = useState('');
  const [alertCondition, setAlertCondition] = useState('PRICE_ABOVE');

  useEffect(() => {
    if (!drawerSymbol) return;
    let active = true;
    setLoading(true);
    fetch(`/api/market/stock/${encodeURIComponent(drawerSymbol)}?timeframe=${timeframe}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setDetail(data);
        setAlertPrice(String(data.quote.levels.r1));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [drawerSymbol, timeframe]);

  if (!drawerSymbol) return null;

  const liveQuote = getQuote(drawerSymbol) ?? detail?.quote;
  const isBull = (liveQuote?.changePct ?? 0) >= 0;
  const watched = isWatched(drawerSymbol);

  const handleQuickAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const threshold = Number(alertPrice);
    if (!Number.isFinite(threshold) || threshold <= 0) return;
    await addAlert({
      symbol: drawerSymbol,
      conditionType: alertCondition,
      threshold,
      timeframe,
      channel: 'IN_APP',
      note: `Created from Live Market Flow drawer`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`${drawerSymbol} stock analysis drawer`}>
      <div className="fixed inset-0 bg-black/65 backdrop-blur-xs" onClick={closeStockDrawer} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-lg h-full bg-[var(--pg-card)] border-l border-[var(--pg-border-strong)] shadow-2xl flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-4 py-3 border-b border-[var(--pg-border)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-mono text-lg font-bold text-[var(--pg-text)]">{drawerSymbol}</h2>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                  isBull ? 'bg-[#00E89A]/20 text-[var(--pg-bull)]' : 'bg-[#FF416B]/20 text-[var(--pg-bear)]'
                }`}
              >
                {liveQuote?.direction ?? 'NEUTRAL'}
              </span>
              <span className="text-[10.5px] font-mono text-[var(--pg-warn)]">DEMO</span>
            </div>
            <p className="text-xs text-[var(--pg-text-muted)] truncate">
              {liveQuote?.companyName} · {liveQuote?.sector}
            </p>
          </div>
          <button
            type="button"
            onClick={closeStockDrawer}
            aria-label="Close analysis drawer"
            className="p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pg-scrollbar p-4 space-y-4">
          {liveQuote && (
            <>
              {/* Quote & Primary Actions */}
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--pg-border)]">
                <div className="font-mono">
                  <div className="text-2xl font-bold text-[var(--pg-text)]">
                    ₹{liveQuote.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div
                    className={`text-xs font-semibold inline-flex items-center gap-1 ${
                      isBull ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'
                    }`}
                  >
                    {isBull ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    {isBull ? '+' : ''}
                    {liveQuote.change.toFixed(2)} ({isBull ? '+' : ''}
                    {liveQuote.changePct.toFixed(2)}%)
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleWatchlist(drawerSymbol)}
                    className={`px-3 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      watched
                        ? 'border-[#00E89A]/50 bg-[#00E89A]/15 text-[var(--pg-bull)]'
                        : 'border-[var(--pg-border)] hover:border-[var(--pg-cyan)] text-[var(--pg-text)]'
                    }`}
                  >
                    {watched ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                    {watched ? 'Watched' : 'Watchlist'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openStockDetails(drawerSymbol)}
                    className="px-3 py-1.5 rounded bg-[#22C9D6] text-[#051014] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                  >
                    Full Research
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Key Telemetry Grid */}
              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] p-2">
                  <div className="text-[10px] text-[var(--pg-text-muted)]">Build-Up</div>
                  <div className={`font-bold mt-0.5 ${isBull ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                    {buildupLabel(liveQuote.buildup)}
                  </div>
                </div>
                <div className="rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] p-2">
                  <div className="text-[10px] text-[var(--pg-text-muted)]">Signal / RS</div>
                  <div className="font-bold mt-0.5 text-[var(--pg-text)]">
                    {liveQuote.signalStrength} / {liveQuote.relativeStrength}
                  </div>
                </div>
                <div className="rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] p-2">
                  <div className="text-[10px] text-[var(--pg-text-muted)]">OI Change</div>
                  <div className="font-bold mt-0.5 text-[var(--pg-cyan)]">
                    {liveQuote.oiChangePct >= 0 ? '+' : ''}
                    {liveQuote.oiChangePct.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Support, Resistance & Order Block Levels */}
              <div className="rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] p-3 space-y-2">
                <div className="text-xs font-semibold text-[var(--pg-text)]">Key Price Levels & Zones ({timeframe})</div>
                <div className="grid grid-cols-4 gap-2 font-mono text-xs">
                  <div>
                    <div className="text-[10px] text-[var(--pg-text-muted)]">S2</div>
                    <div className="text-[var(--pg-bull)] font-semibold">₹{liveQuote.levels.s2.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--pg-text-muted)]">S1</div>
                    <div className="text-[var(--pg-bull)] font-semibold">₹{liveQuote.levels.s1.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--pg-text-muted)]">R1</div>
                    <div className="text-[var(--pg-bear)] font-semibold">₹{liveQuote.levels.r1.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--pg-text-muted)]">R2</div>
                    <div className="text-[var(--pg-bear)] font-semibold">₹{liveQuote.levels.r2.toFixed(1)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--pg-border)] font-mono text-[11px]">
                  <div>
                    <span className="text-[var(--pg-text-muted)]">Demand Zone: </span>
                    <span className="text-[var(--pg-bull)] font-semibold">
                      ₹{liveQuote.levels.demandLow.toFixed(1)} – ₹{liveQuote.levels.demandHigh.toFixed(1)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--pg-text-muted)]">Supply Zone: </span>
                    <span className="text-[var(--pg-bear)] font-semibold">
                      ₹{liveQuote.levels.supplyLow.toFixed(1)} – ₹{liveQuote.levels.supplyHigh.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Detected Order Blocks */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Layers className="w-3.5 h-3.5 text-[var(--pg-cyan)]" />
                  Rule-Based Order Blocks ({detail?.orderBlocks.length ?? 0})
                </div>
                {loading ? (
                  <div className="h-20 rounded bg-white/5 animate-pulse" />
                ) : (
                  <div className="space-y-1.5">
                    {(detail?.orderBlocks ?? []).slice(0, 4).map((ob) => (
                      <div
                        key={ob.id}
                        className="rounded border border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-mono">
                          <span className={ob.type === 'BULLISH' ? 'text-[var(--pg-bull)] font-bold' : 'text-[var(--pg-bear)] font-bold'}>
                            {ob.type} OB ({ob.status})
                          </span>
                          <span className="text-[var(--pg-text)] font-semibold">
                            ₹{ob.low.toFixed(1)} – ₹{ob.high.toFixed(1)}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--pg-text-muted)]">{ob.ruleSummary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Derivatives Snapshot */}
              {detail?.derivatives && (
                <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{detail.derivatives.contractName}</span>
                    <span className="font-mono text-[10.5px] text-[var(--pg-text-muted)]">Exp {detail.derivatives.expiry}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] pt-1">
                    <div>
                      <div className="text-[var(--pg-text-muted)]">PCR</div>
                      <div className="font-bold text-[var(--pg-text)]">{detail.derivatives.pcr.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[var(--pg-text-muted)]">Max Pain</div>
                      <div className="font-bold text-[var(--pg-warn)]">₹{detail.derivatives.maxPain}</div>
                    </div>
                    <div>
                      <div className="text-[var(--pg-text-muted)]">Lot Size</div>
                      <div className="font-bold text-[var(--pg-text)]">{detail.derivatives.lotSize}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Alert Creation Form */}
              <form onSubmit={handleQuickAlert} className="rounded border border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <BellPlus className="w-3.5 h-3.5 text-[var(--pg-warn)]" />
                  Create Quick Alert for {drawerSymbol}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={alertCondition}
                    onChange={(e) => setAlertCondition(e.target.value)}
                    aria-label="Alert condition type"
                    className="h-8 px-2 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
                  >
                    <option value="PRICE_ABOVE">Price Crosses Above</option>
                    <option value="PRICE_BELOW">Price Crosses Below</option>
                    <option value="ORDER_BLOCK">Order Block Retest</option>
                    <option value="LIQUIDITY_SWEEP">Liquidity Sweep</option>
                    <option value="OI_CHANGE">OI Change % ≥</option>
                  </select>
                  <input
                    type="number"
                    step="0.05"
                    value={alertPrice}
                    onChange={(e) => setAlertPrice(e.target.value)}
                    placeholder="Level"
                    aria-label="Alert threshold level"
                    required
                    className="h-8 px-2 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] font-mono text-xs text-[var(--pg-text)]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded bg-[#00E89A]/20 border border-[#00E89A]/50 text-[var(--pg-bull)] text-xs font-semibold hover:bg-[#00E89A]/30 transition-colors"
                >
                  Arm Alert
                </button>
              </form>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
