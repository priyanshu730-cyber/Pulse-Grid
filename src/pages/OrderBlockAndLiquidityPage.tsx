import React, { useEffect, useMemo, useState } from 'react';
import { Droplets, Info, Layers, Sliders } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import type { LiquidityLevel, OrderBlockStatus, OrderBlockZone, Timeframe } from '../engine/types.ts';
import type { PageId } from '../navigation.ts';

const TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D'];

export const OrderBlockAndLiquidityPage: React.FC<{ mode: PageId }> = ({ mode }) => {
  const { snapshot, openStockDetails, timeframe, setTimeframe } = useTerminal();

  // Order block configurable engine parameters
  const [minDisplacement, setMinDisplacement] = useState(1.45);
  const [minVolumeRatio, setMinVolumeRatio] = useState(1.15);
  const [swingLookback, setSwingLookback] = useState(4);
  const [obTypeFilter, setObTypeFilter] = useState<'ALL' | 'BULLISH' | 'BEARISH'>('ALL');
  const [obStatusFilter, setObStatusFilter] = useState<'ALL' | OrderBlockStatus>('ALL');
  const [obZones, setObZones] = useState<OrderBlockZone[]>([]);
  const [obDisclaimer, setObDisclaimer] = useState('');
  const [loading, setLoading] = useState(false);

  // Liquidity board state
  const [liqZones, setLiqZones] = useState<LiquidityLevel[]>([]);
  const [liqKindFilter, setLiqKindFilter] = useState<string>('ALL');
  const [liqDisclaimer, setLiqDisclaimer] = useState('');

  const isLiquidity = mode === 'liquidity-board';
  const isSupportRes = mode === 'support-resistance';
  const isBos = mode === 'break-of-structure';
  const isChoch = mode === 'change-of-character';

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (isLiquidity) {
      fetch('/api/market/liquidity')
        .then((r) => r.json())
        .then((data) => {
          if (!active) return;
          setLiqZones(data.zones ?? []);
          setLiqDisclaimer(data.disclaimer ?? '');
        })
        .finally(() => active && setLoading(false));
    } else if (!isSupportRes) {
      const qs = new URLSearchParams({
        timeframe,
        minDisplacementRatio: String(minDisplacement),
        minVolumeRatio: String(minVolumeRatio),
        swingLookback: String(swingLookback),
      });
      fetch(`/api/market/order-blocks?${qs.toString()}`)
        .then((r) => r.json())
        .then((data) => {
          if (!active) return;
          setObZones(data.zones ?? []);
          setObDisclaimer(data.disclaimer ?? '');
        })
        .finally(() => active && setLoading(false));
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [isLiquidity, isSupportRes, timeframe, minDisplacement, minVolumeRatio, swingLookback]);

  const filteredObs = useMemo(() => {
    return obZones.filter((z) => {
      if (obTypeFilter !== 'ALL' && z.type !== obTypeFilter) return false;
      if (obStatusFilter !== 'ALL' && z.status !== obStatusFilter) return false;
      if (isBos && !z.hasBos) return false;
      if (isChoch && !z.hasChoch) return false;
      return true;
    });
  }, [obZones, obTypeFilter, obStatusFilter, isBos, isChoch]);

  const filteredLiq = useMemo(() => {
    return liqZones.filter((z) => (liqKindFilter === 'ALL' ? true : z.kind === liqKindFilter));
  }, [liqZones, liqKindFilter]);

  if (isSupportRes) {
    const quotes = snapshot?.quotes ?? [];
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)]">Support & Resistance Matrix</h1>
          <p className="text-xs text-[var(--pg-text-muted)]">
            Calculated Pivot, S1/S2, R1/R2, and Demand/Supply ranges across tracked NSE/BSE equities.
          </p>
        </div>

        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] overflow-x-auto pg-scrollbar">
          <table className="w-full text-xs border-collapse font-mono">
            <thead>
              <tr className="border-b border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text-muted)] text-[11px]">
                <th className="text-left py-2.5 px-3">Symbol</th>
                <th className="text-right py-2.5 px-3">LTP</th>
                <th className="text-right py-2.5 px-3 text-[var(--pg-bull)]">S2</th>
                <th className="text-right py-2.5 px-3 text-[var(--pg-bull)]">S1</th>
                <th className="text-right py-2.5 px-3 text-[var(--pg-cyan)]">Pivot</th>
                <th className="text-right py-2.5 px-3 text-[var(--pg-bear)]">R1</th>
                <th className="text-right py-2.5 px-3 text-[var(--pg-bear)]">R2</th>
                <th className="text-left py-2.5 px-3">Demand Zone</th>
                <th className="text-left py-2.5 px-3">Supply Zone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pg-border)]">
              {quotes.map((q) => (
                <tr key={q.symbol} onClick={() => openStockDetails(q.symbol)} className="hover:bg-white/[0.03] cursor-pointer">
                  <td className="py-2 px-3 font-bold text-[var(--pg-text)]">{q.symbol}</td>
                  <td className="py-2 px-3 text-right font-semibold">₹{q.ltp.toFixed(2)}</td>
                  <td className="py-2 px-3 text-right text-[var(--pg-bull)]">₹{q.levels.s2.toFixed(1)}</td>
                  <td className="py-2 px-3 text-right text-[var(--pg-bull)] font-semibold">₹{q.levels.s1.toFixed(1)}</td>
                  <td className="py-2 px-3 text-right text-[var(--pg-cyan)]">₹{q.levels.pivot.toFixed(1)}</td>
                  <td className="py-2 px-3 text-right text-[var(--pg-bear)] font-semibold">₹{q.levels.r1.toFixed(1)}</td>
                  <td className="py-2 px-3 text-right text-[var(--pg-bear)]">₹{q.levels.r2.toFixed(1)}</td>
                  <td className="py-2 px-3 text-[var(--pg-bull)]">₹{q.levels.demandLow.toFixed(1)} – ₹{q.levels.demandHigh.toFixed(1)}</td>
                  <td className="py-2 px-3 text-[var(--pg-bear)]">₹{q.levels.supplyLow.toFixed(1)} – ₹{q.levels.supplyHigh.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (isLiquidity) {
    const sweptCount = liqZones.filter((z) => z.swept).length;
    const eqCount = liqZones.filter((z) => z.kind === 'EQH' || z.kind === 'EQL').length;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
              <Droplets className="w-5 h-5 text-[var(--pg-cyan)]" />
              Liquidity Board & Sweep Radar
            </h1>
            <p className="text-xs text-[var(--pg-text-muted)] mt-0.5">
              Buy-Side Liquidity (BSL), Sell-Side Liquidity (SSL), Equal Highs/Lows, Stop-Cluster Estimates & Wick Sweeps.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 rounded bg-[var(--pg-card)] border border-[var(--pg-border)]">
              Total Pools: <strong>{liqZones.length}</strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-[var(--pg-card)] border border-[#FFC857]/40 text-[var(--pg-warn)]">
              Sweeps Detected: <strong>{sweptCount}</strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-[var(--pg-card)] border border-[#22C9D6]/40 text-[var(--pg-cyan)]">
              EQH / EQL: <strong>{eqCount}</strong>
            </span>
          </div>
        </div>

        {/* Methodology Notice */}
        <div className="rounded border border-[#22C9D6]/30 bg-[#22C9D6]/5 px-3 py-2 text-xs text-[var(--pg-text-muted)] flex items-start gap-2">
          <Info className="w-4 h-4 text-[var(--pg-cyan)] shrink-0 mt-0.5" />
          <span>{liqDisclaimer || 'Liquidity zones are analytically computed from fractal swing pivots and equal-level clusters, clearly distinguished from exchange order-book depth.'}</span>
        </div>

        {/* Visual Liquidity Concentration Chart */}
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-semibold text-[var(--pg-text)]">Estimated Liquidity Concentration Map</h2>
            <div className="flex flex-wrap items-center gap-1">
              {['ALL', 'BSL', 'SSL', 'EQH', 'EQL', 'SWING_HIGH', 'SWING_LOW'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLiqKindFilter(k)}
                  className={`px-2 py-0.5 rounded font-mono text-[10.5px] transition-colors ${
                    liqKindFilter === k
                      ? 'bg-[#22C9D6]/20 text-[var(--pg-cyan)] font-bold'
                      : 'text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredLiq.slice(0, 9).map((z) => {
              const isBuySide = z.kind === 'BSL' || z.kind === 'EQH' || z.kind === 'SWING_HIGH';
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => openStockDetails(z.symbol)}
                  className="text-left rounded border border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] hover:border-[var(--pg-cyan)] p-3 transition-colors"
                >
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold text-[var(--pg-text)]">{z.symbol}</span>
                    <span className={`font-bold ${isBuySide ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                      {z.kind} {z.swept ? '· SWEPT' : ''}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono">
                    <span className="text-sm font-bold text-[var(--pg-warn)]">₹{z.price.toFixed(2)}</span>
                    <span className="text-[11px] text-[var(--pg-text-muted)]">{z.touches} touch{z.touches > 1 ? 'es' : ''} · {z.breakoutPotential} breakout</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={isBuySide ? 'h-full bg-[#00E89A]' : 'h-full bg-[#FF416B]'}
                      style={{ width: `${z.concentrationScore}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--pg-text-muted)] line-clamp-2">{z.note}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full Liquidity Table */}
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] overflow-x-auto pg-scrollbar">
          <table className="w-full text-xs border-collapse font-mono">
            <thead>
              <tr className="border-b border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text-muted)] text-[11px]">
                <th className="text-left py-2.5 px-3">Symbol</th>
                <th className="text-left py-2.5 px-3">Pool Type</th>
                <th className="text-right py-2.5 px-3">Level (₹)</th>
                <th className="text-right py-2.5 px-3">Touches</th>
                <th className="text-left py-2.5 px-3">Sweep Status</th>
                <th className="text-right py-2.5 px-3">Est. Concentration</th>
                <th className="text-left py-2.5 px-3">Breakout Potential</th>
                <th className="text-left py-2.5 px-3">Calculation Basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pg-border)]">
              {loading ? (
                <tr><td colSpan={8} className="py-8 text-center text-[var(--pg-text-muted)]">Scanning fractal liquidity pools...</td></tr>
              ) : (
                filteredLiq.map((z) => (
                  <tr key={z.id} onClick={() => openStockDetails(z.symbol)} className="hover:bg-white/[0.03] cursor-pointer">
                    <td className="py-2 px-3 font-bold text-[var(--pg-text)]">{z.symbol}</td>
                    <td className="py-2 px-3 text-[var(--pg-cyan)] font-semibold">{z.kind}</td>
                    <td className="py-2 px-3 text-right font-semibold text-[var(--pg-warn)]">₹{z.price.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right">{z.touches}</td>
                    <td className="py-2 px-3">
                      {z.swept ? (
                        <span className="text-[var(--pg-warn)] font-bold">LIQUIDITY SWEPT</span>
                      ) : (
                        <span className="text-[var(--pg-text-muted)]">Resting Pool</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-bold">{z.concentrationScore}/100</td>
                    <td className="py-2 px-3">{z.breakoutPotential}</td>
                    <td className="py-2 px-3 font-sans text-[11px] text-[var(--pg-text-muted)]">{z.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ORDER BLOCK / SUPPLY & DEMAND / BOS / CHOCH SCANNER
  const pageTitle = isBos
    ? 'Break of Structure (BOS) Scanner'
    : isChoch
      ? 'Change of Character (CHoCH) Monitor'
      : mode === 'supply-demand'
        ? 'Supply & Demand Zones Engine'
        : 'Rule-Based Order Block Scanner';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            <Layers className="w-5 h-5 text-[var(--pg-bull)]" />
            {pageTitle}
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)] mt-0.5">
            Configurable algorithmic OHLCV displacement & volume scanner with exact candle timestamps and lifecycle tracking.
          </p>
        </div>

        {/* Timeframe Selector */}
        <div className="flex items-center p-0.5 rounded bg-[var(--pg-card)] border border-[var(--pg-border)]">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 font-mono text-[11px] rounded transition-colors ${
                timeframe === tf
                  ? 'bg-[#00E89A]/20 text-[var(--pg-bull)] font-bold'
                  : 'text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Documented Detection Rules & Configurable Thresholds */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pg-text)]">
            <Sliders className="w-3.5 h-3.5 text-[var(--pg-cyan)]" />
            Configurable Detection Rules
          </div>
          <span className="text-[11px] text-[var(--pg-warn)]">
            {obDisclaimer || 'Algorithmic price-action detection only — does not prove institutional orderflow.'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--pg-text-muted)] font-mono">
              Min Impulse Body: <strong>{minDisplacement.toFixed(2)}x</strong> avg
            </span>
            <input
              type="range"
              min="1.1"
              max="2.5"
              step="0.05"
              value={minDisplacement}
              onChange={(e) => setMinDisplacement(Number(e.target.value))}
              className="w-full accent-[#00E89A]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--pg-text-muted)] font-mono">
              Min Volume Surge: <strong>{minVolumeRatio.toFixed(2)}x</strong> avg
            </span>
            <input
              type="range"
              min="0.8"
              max="2.2"
              step="0.05"
              value={minVolumeRatio}
              onChange={(e) => setMinVolumeRatio(Number(e.target.value))}
              className="w-full accent-[#22C9D6]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[var(--pg-text-muted)] font-mono">
              Swing Pivot Lookback: <strong>{swingLookback}</strong> bars
            </span>
            <input
              type="range"
              min="2"
              max="6"
              step="1"
              value={swingLookback}
              onChange={(e) => setSwingLookback(Number(e.target.value))}
              className="w-full accent-[#FFC857]"
            />
          </label>
          <div>
            <div className="text-[11px] text-[var(--pg-text-muted)] mb-1">Direction</div>
            <select
              value={obTypeFilter}
              onChange={(e) => setObTypeFilter(e.target.value as 'ALL' | 'BULLISH' | 'BEARISH')}
              aria-label="Filter order block direction"
              className="w-full h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
            >
              <option value="ALL">All Zones</option>
              <option value="BULLISH">Bullish / Demand</option>
              <option value="BEARISH">Bearish / Supply</option>
            </select>
          </div>
          <div>
            <div className="text-[11px] text-[var(--pg-text-muted)] mb-1">Zone Lifecycle</div>
            <select
              value={obStatusFilter}
              onChange={(e) => setObStatusFilter(e.target.value as 'ALL' | OrderBlockStatus)}
              aria-label="Filter order block status"
              className="w-full h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
            >
              <option value="ALL">All Statuses</option>
              <option value="FRESH">Fresh (Untouched)</option>
              <option value="TESTED">Tested</option>
              <option value="MITIGATED">Mitigated (≥50%)</option>
              <option value="INVALIDATED">Invalidated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] overflow-x-auto pg-scrollbar">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text-muted)] font-mono text-[11px]">
              <th className="text-left py-2.5 px-3">Symbol</th>
              <th className="text-left py-2.5 px-3">Zone Type</th>
              <th className="text-left py-2.5 px-3">Zone Range (₹)</th>
              <th className="text-left py-2.5 px-3">Status</th>
              <th className="text-left py-2.5 px-3">Structure</th>
              <th className="text-right py-2.5 px-3">Vol Confirm</th>
              <th className="text-right py-2.5 px-3">Strength</th>
              <th className="text-left py-2.5 px-3">Candle Timestamp</th>
              <th className="text-left py-2.5 px-3">Rule Trigger</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pg-border)]">
            {loading ? (
              <tr><td colSpan={9} className="py-10 text-center text-[var(--pg-text-muted)]">Running OHLCV Order Block detection across universe...</td></tr>
            ) : filteredObs.length === 0 ? (
              <tr><td colSpan={9} className="py-10 text-center text-[var(--pg-text-muted)]">No zones matched current displacement/volume thresholds. Try lowering sliders above.</td></tr>
            ) : (
              filteredObs.map((ob) => {
                const isBull = ob.type === 'BULLISH';
                const ts = new Date(ob.candleTime * 1000).toISOString().replace('T', ' ').slice(0, 16);
                return (
                  <tr key={ob.id} onClick={() => openStockDetails(ob.symbol)} className="hover:bg-white/[0.03] cursor-pointer">
                    <td className="py-2.5 px-3 font-mono font-bold text-[var(--pg-text)]">{ob.symbol}</td>
                    <td className={`py-2.5 px-3 font-mono font-bold ${isBull ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                      {ob.type} ({ob.zoneKind})
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[var(--pg-text)]">
                      ₹{ob.low.toFixed(1)} – ₹{ob.high.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <span
                        className={
                          ob.status === 'FRESH'
                            ? 'text-[var(--pg-bull)] font-bold'
                            : ob.status === 'TESTED'
                              ? 'text-[var(--pg-cyan)] font-semibold'
                              : ob.status === 'MITIGATED'
                                ? 'text-[var(--pg-warn)]'
                                : 'text-[var(--pg-text-muted)] line-through'
                        }
                      >
                        {ob.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {ob.hasChoch ? (
                        <span className="text-[var(--pg-warn)] font-bold">CHoCH</span>
                      ) : ob.hasBos ? (
                        <span className="text-[var(--pg-cyan)] font-bold">BOS</span>
                      ) : (
                        <span className="text-[var(--pg-text-muted)]">Impulse</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{ob.volumeRatio.toFixed(2)}x</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">{ob.strength}/100</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--pg-text-muted)]">{ts} UTC</td>
                    <td className="py-2.5 px-3 text-[11px] text-[var(--pg-text-muted)]">{ob.ruleSummary}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
