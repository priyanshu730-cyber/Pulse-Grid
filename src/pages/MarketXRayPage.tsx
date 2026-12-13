import React, { useEffect, useState } from 'react';
import { Activity, ArrowRight, BarChart3, Grid3X3, PieChart, ScanLine } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { buildupLabel } from '../engine/marketMath.ts';
import type { DerivativesSnapshot } from '../engine/types.ts';
import type { PageId } from '../navigation.ts';

export const MarketXRayPage: React.FC<{ mode: PageId }> = ({ mode }) => {
  const { snapshot, openStockDetails, setActivePage } = useTerminal();
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [oiSymbol, setOiSymbol] = useState<string>('RELIANCE');
  const [derivatives, setDerivatives] = useState<DerivativesSnapshot | null>(null);

  const quotes = snapshot?.quotes ?? [];
  const sectors = snapshot?.sectors ?? [];
  const breadth = snapshot?.breadth;
  const indices = snapshot?.indices ?? [];

  useEffect(() => {
    if (mode !== 'open-interest') return;
    let active = true;
    fetch(`/api/market/stock/${encodeURIComponent(oiSymbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.derivatives) setDerivatives(data.derivatives);
      });
    return () => {
      active = false;
    };
  }, [mode, oiSymbol]);

  // 1. OPEN INTEREST & DERIVATIVES INTELLIGENCE
  if (mode === 'open-interest') {
    const longBuildup = quotes.filter((q) => q.buildup === 'LONG_BUILDUP');
    const shortBuildup = quotes.filter((q) => q.buildup === 'SHORT_BUILDUP');
    const shortCovering = quotes.filter((q) => q.buildup === 'SHORT_COVERING');
    const longUnwinding = quotes.filter((q) => q.buildup === 'LONG_UNWINDING');

    const quadrants = [
      { title: 'Long Build-Up (Price ↑ · OI ↑)', color: 'text-[var(--pg-bull)]', border: 'border-[#00E89A]/35', items: longBuildup },
      { title: 'Short Build-Up (Price ↓ · OI ↑)', color: 'text-[var(--pg-bear)]', border: 'border-[#FF416B]/35', items: shortBuildup },
      { title: 'Short Covering (Price ↑ · OI ↓)', color: 'text-[var(--pg-cyan)]', border: 'border-[#22C9D6]/35', items: shortCovering },
      { title: 'Long Unwinding (Price ↓ · OI ↓)', color: 'text-[var(--pg-warn)]', border: 'border-[#FFC857]/35', items: longUnwinding },
    ];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
              <PieChart className="w-5 h-5 text-[var(--pg-cyan)]" />
              Open Interest & Derivatives Intelligence
            </h1>
            <p className="text-xs text-[var(--pg-text-muted)]">
              Futures OI build-up regimes, Put-Call Ratio (PCR), Max Pain, and strike-wise option chain (DEMO MODE).
            </p>
          </div>
          <select
            value={oiSymbol}
            onChange={(e) => setOiSymbol(e.target.value)}
            aria-label="Select F&O contract symbol"
            className="h-8 px-3 rounded bg-[var(--pg-card)] border border-[var(--pg-border-strong)] font-mono text-xs text-[var(--pg-text)]"
          >
            {quotes.filter((q) => q.isFno).map((q) => (
              <option key={q.symbol} value={q.symbol}>{q.symbol} FUT/OPT</option>
            ))}
          </select>
        </div>

        {/* 4 Futures Build-Up Quadrants */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {quadrants.map((q) => (
            <div key={q.title} className={`rounded border ${q.border} bg-[var(--pg-card)] p-3 space-y-2`}>
              <div className={`font-mono text-xs font-bold ${q.color}`}>{q.title}</div>
              <div className="space-y-1 max-h-48 overflow-y-auto pg-scrollbar">
                {q.items.length === 0 ? (
                  <div className="text-xs text-[var(--pg-text-muted)] py-4 text-center">No symbols in regime</div>
                ) : (
                  q.items.slice(0, 8).map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => setOiSymbol(item.symbol)}
                      className="w-full flex items-center justify-between px-2 py-1 rounded hover:bg-white/[0.04] font-mono text-[11px]"
                    >
                      <span className="font-bold text-[var(--pg-text)]">{item.symbol}</span>
                      <span className={item.changePct >= 0 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}>
                        {item.changePct >= 0 ? '+' : ''}{item.changePct.toFixed(2)}%
                      </span>
                      <span className="text-[var(--pg-cyan)]">
                        OI {item.oiChangePct >= 0 ? '+' : ''}{item.oiChangePct.toFixed(1)}%
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Contract Details & Options Chain */}
        {derivatives && (
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--pg-border)]">
              <div>
                <h2 className="text-sm font-bold font-mono text-[var(--pg-text)]">{derivatives.contractName}</h2>
                <p className="text-[11px] text-[var(--pg-text-muted)]">
                  Expiry: {derivatives.expiry} · Comparison: {derivatives.comparisonPeriod} · Lot Size: {derivatives.lotSize}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
                <div>Fut LTP: <strong className="text-[var(--pg-text)]">₹{derivatives.futuresPrice.toFixed(2)}</strong></div>
                <div>PCR: <strong className="text-[var(--pg-cyan)]">{derivatives.pcr.toFixed(2)}</strong></div>
                <div>Max Pain: <strong className="text-[var(--pg-warn)]">₹{derivatives.maxPain}</strong></div>
                <div>Regime: <strong className="text-[var(--pg-bull)]">{buildupLabel(derivatives.buildup)}</strong></div>
              </div>
            </div>

            <div className="overflow-x-auto pg-scrollbar">
              <table className="w-full text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text-muted)] text-[11px]">
                    <th className="text-right py-2 px-2">Call OI</th>
                    <th className="text-right py-2 px-2">Call Chg</th>
                    <th className="text-right py-2 px-2">Call IV%</th>
                    <th className="text-right py-2 px-2">Call LTP</th>
                    <th className="text-center py-2 px-3 text-[var(--pg-warn)]">STRIKE</th>
                    <th className="text-left py-2 px-2">Put LTP</th>
                    <th className="text-left py-2 px-2">Put IV%</th>
                    <th className="text-left py-2 px-2">Put Chg</th>
                    <th className="text-left py-2 px-2">Put OI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pg-border)]">
                  {derivatives.optionsChain.map((row) => {
                    const isMaxPain = row.strike === derivatives.maxPain;
                    return (
                      <tr key={row.strike} className={isMaxPain ? 'bg-[#FFC857]/10' : 'hover:bg-white/[0.02]'}>
                        <td className="py-1.5 px-2 text-right text-[var(--pg-bear)]">{row.callOi.toLocaleString('en-IN')}</td>
                        <td className="py-1.5 px-2 text-right text-[var(--pg-text-muted)]">{row.callOiChg >= 0 ? '+' : ''}{row.callOiChg.toLocaleString('en-IN')}</td>
                        <td className="py-1.5 px-2 text-right">{row.callIv.toFixed(1)}%</td>
                        <td className="py-1.5 px-2 text-right font-semibold">₹{row.callLtp.toFixed(1)}</td>
                        <td className="py-1.5 px-3 text-center font-bold text-[var(--pg-warn)]">
                          {row.strike} {isMaxPain ? '★' : ''}
                        </td>
                        <td className="py-1.5 px-2 text-left font-semibold">₹{row.putLtp.toFixed(1)}</td>
                        <td className="py-1.5 px-2 text-left">{row.putIv.toFixed(1)}%</td>
                        <td className="py-1.5 px-2 text-left text-[var(--pg-text-muted)]">{row.putOiChg >= 0 ? '+' : ''}{row.putOiChg.toLocaleString('en-IN')}</td>
                        <td className="py-1.5 px-2 text-left text-[var(--pg-bull)]">{row.putOi.toLocaleString('en-IN')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. OVERVIEW / MARKET X-RAY / SECTOR HEATMAP / MARKET BREADTH
  const sectorQuotes = selectedSector ? quotes.filter((q) => q.sector === selectedSector) : [];
  const topGainers = [...quotes].sort((a, b) => b.changePct - a.changePct).slice(0, 5);
  const topLosers = [...quotes].sort((a, b) => a.changePct - b.changePct).slice(0, 5);
  const bullPct = breadth ? Math.round((breadth.bullish / Math.max(breadth.total, 1)) * 100) : 50;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            {mode === 'sector-heatmap' ? (
              <Grid3X3 className="w-5 h-5 text-[var(--pg-cyan)]" />
            ) : mode === 'market-breadth' ? (
              <BarChart3 className="w-5 h-5 text-[var(--pg-bull)]" />
            ) : (
              <ScanLine className="w-5 h-5 text-[var(--pg-cyan)]" />
            )}
            {mode === 'overview'
              ? 'PULSEGRID Market Overview'
              : mode === 'sector-heatmap'
                ? 'NSE Sector Heatmap'
                : mode === 'market-breadth'
                  ? 'Market Breadth & Internals'
                  : 'Market X-Ray'}
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)] mt-0.5">
            Real-time breadth internals, advance/decline ratio, sectoral participation, and benchmark indices ({snapshot?.health.mode ?? 'DEMO'} MODE · Updated {snapshot?.health.lastUpdate.slice(11, 19) ?? '--'}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActivePage('live-market-flow')}
          className="px-3 py-1.5 rounded bg-[#00E89A]/15 border border-[#00E89A]/40 text-[var(--pg-bull)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#00E89A]/25"
        >
          <Activity className="w-3.5 h-3.5" />
          Open Live Market Flow
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Benchmark Indices Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {indices.map((idx) => {
          const up = idx.changePct >= 0;
          return (
            <div key={idx.symbol} className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3 font-mono">
              <div className="text-[11px] text-[var(--pg-text-muted)]">{idx.symbol}</div>
              <div className="text-base font-bold mt-0.5">{idx.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
              <div className={`text-xs font-semibold mt-0.5 ${up ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                {up ? '+' : ''}{idx.change.toFixed(1)} ({up ? '+' : ''}{idx.changePct.toFixed(2)}%)
              </div>
            </div>
          );
        })}
      </div>

      {/* Market Breadth KPI Bar */}
      {breadth && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3">
            <div className="text-[11px] text-[var(--pg-text-muted)]">Market Sentiment</div>
            <div className={`font-mono text-sm font-bold mt-1 ${bullPct >= 50 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
              {breadth.sentiment}
            </div>
            <div className="mt-2 h-2 rounded-full bg-white/10 overflow-hidden flex">
              <div className="bg-[#00E89A]" style={{ width: `${bullPct}%` }} />
              <div className="bg-[#FF416B] flex-1" />
            </div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3 font-mono">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Advance / Decline Ratio</div>
            <div className="text-lg font-bold text-[var(--pg-cyan)] mt-1">{breadth.adRatio.toFixed(2)}</div>
            <div className="text-[11px] text-[var(--pg-text-muted)] mt-0.5">
              <span className="text-[var(--pg-bull)]">{breadth.advances} Adv</span> / <span className="text-[var(--pg-bear)]">{breadth.declines} Dec</span>
            </div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3 font-mono">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Bullish vs Bearish Signals</div>
            <div className="text-lg font-bold mt-1">
              <span className="text-[var(--pg-bull)]">{breadth.bullish}</span>
              <span className="text-[var(--pg-text-muted)]"> / </span>
              <span className="text-[var(--pg-bear)]">{breadth.bearish}</span>
            </div>
            <div className="text-[11px] text-[var(--pg-text-muted)] mt-0.5">{breadth.neutral} neutral consolidation</div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3 font-mono">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Avg Intraday Volatility</div>
            <div className="text-lg font-bold text-[var(--pg-warn)] mt-1">{breadth.avgVolatility.toFixed(2)}%</div>
            <div className="text-[11px] text-[var(--pg-text-muted)] mt-0.5">
              Total Vol {(breadth.totalVolume / 10_000_000).toFixed(1)}Cr
            </div>
          </div>
        </div>
      )}

      {/* Interactive Sector Heatmap */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--pg-text)]">Interactive NSE Sector Heatmap</h2>
            <p className="text-[11px] text-[var(--pg-text-muted)]">Click any sector tile to inspect constituent equities below.</p>
          </div>
          {selectedSector && (
            <button
              type="button"
              onClick={() => setSelectedSector(null)}
              className="text-xs text-[var(--pg-cyan)] hover:underline"
            >
              Clear selection ({selectedSector})
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
          {sectors.map((sec) => {
            const up = sec.changePct >= 0;
            const intensity = Math.min(0.38, 0.1 + Math.abs(sec.changePct) * 0.08);
            const active = selectedSector === sec.sector;
            return (
              <button
                key={sec.sector}
                type="button"
                onClick={() => setSelectedSector(active ? null : sec.sector)}
                style={{
                  backgroundColor: up
                    ? `rgba(0, 232, 154, ${intensity})`
                    : `rgba(255, 65, 107, ${intensity})`,
                }}
                className={`text-left rounded p-3 border transition-all ${
                  active
                    ? 'border-[#22C9D6] ring-1 ring-[#22C9D6]'
                    : up
                      ? 'border-[#00E89A]/35 hover:border-[#00E89A]'
                      : 'border-[#FF416B]/35 hover:border-[#FF416B]'
                }`}
              >
                <div className="font-mono text-xs font-bold text-[var(--pg-text)] truncate">{sec.sector}</div>
                <div className={`font-mono text-base font-bold mt-1 ${up ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                  {up ? '+' : ''}{sec.changePct.toFixed(2)}%
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[var(--pg-text-muted)]">
                  <span>{sec.advances}A / {sec.declines}D</span>
                  <span>RS {sec.avgStrength}</span>
                </div>
              </button>
            );
          })}
        </div>

        {selectedSector && sectorQuotes.length > 0 && (
          <div className="pt-3 border-t border-[var(--pg-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {sectorQuotes.map((q) => (
              <button
                key={q.symbol}
                type="button"
                onClick={() => openStockDetails(q.symbol)}
                className="text-left rounded border border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] hover:border-[var(--pg-cyan)] p-2.5 font-mono text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">{q.symbol}</span>
                  <span className={q.changePct >= 0 ? 'text-[var(--pg-bull)] font-semibold' : 'text-[var(--pg-bear)] font-semibold'}>
                    {q.changePct >= 0 ? '+' : ''}{q.changePct.toFixed(2)}%
                  </span>
                </div>
                <div className="text-[11px] text-[var(--pg-text-muted)] mt-0.5">₹{q.ltp.toFixed(2)} · {buildupLabel(q.buildup)}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top Leaders & Laggards Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded border border-[#00E89A]/30 bg-[var(--pg-card)] p-3 space-y-2">
          <div className="text-xs font-bold text-[var(--pg-bull)] font-mono">TOP BULLISH LEADERS</div>
          <div className="divide-y divide-[var(--pg-border)]">
            {topGainers.map((q) => (
              <button
                key={q.symbol}
                type="button"
                onClick={() => openStockDetails(q.symbol)}
                className="w-full py-2 flex items-center justify-between text-xs hover:bg-white/[0.02] px-1 rounded"
              >
                <div className="text-left">
                  <div className="font-mono font-bold text-[var(--pg-text)]">{q.symbol}</div>
                  <div className="text-[10.5px] text-[var(--pg-text-muted)]">{q.sector} · {buildupLabel(q.buildup)}</div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-semibold">₹{q.ltp.toFixed(2)}</div>
                  <div className="text-[var(--pg-bull)] font-bold">+{q.changePct.toFixed(2)}%</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded border border-[#FF416B]/30 bg-[var(--pg-card)] p-3 space-y-2">
          <div className="text-xs font-bold text-[var(--pg-bear)] font-mono">TOP BEARISH LAGGARDS</div>
          <div className="divide-y divide-[var(--pg-border)]">
            {topLosers.map((q) => (
              <button
                key={q.symbol}
                type="button"
                onClick={() => openStockDetails(q.symbol)}
                className="w-full py-2 flex items-center justify-between text-xs hover:bg-white/[0.02] px-1 rounded"
              >
                <div className="text-left">
                  <div className="font-mono font-bold text-[var(--pg-text)]">{q.symbol}</div>
                  <div className="text-[10.5px] text-[var(--pg-text-muted)]">{q.sector} · {buildupLabel(q.buildup)}</div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-semibold">₹{q.ltp.toFixed(2)}</div>
                  <div className="text-[var(--pg-bear)] font-bold">{q.changePct.toFixed(2)}%</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
