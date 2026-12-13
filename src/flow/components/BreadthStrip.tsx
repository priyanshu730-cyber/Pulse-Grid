import React from 'react';
import type { MarketBreadth } from '../../engine/types.ts';
import type { Stock } from '../types.ts';

interface BreadthStripProps {
  bullStocks: Stock[];
  bearStocks: Stock[];
  breadth?: MarketBreadth;
  lastUpdated: string;
  isDemoMode: boolean;
}

/**
 * Zone A: Thin market breadth histogram strip (red left -> cyan/white flare -> green right)
 * with BULLISH ▲ / BEARISH ▼ labels matching Reference Images 1 & 2.
 */
export const BreadthStrip: React.FC<BreadthStripProps> = React.memo(
  ({ bullStocks, bearStocks, breadth, lastUpdated, isDemoMode }) => {
    const leftBear = bearStocks.slice(0, 14).reverse();
    const rightBull = bullStocks.slice(0, 16);
    const totalCount = Math.max(1, bullStocks.length + bearStocks.length);
    const bullPct = Math.round((bullStocks.length / totalCount) * 100);
    const bearPct = 100 - bullPct;

    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1.5 mb-1.5 border-b border-white/[0.07]">
        {/* Left: Red -> White Flare -> Green Breadth Sparkline Histogram */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="relative flex items-center h-6 gap-[2px] px-1 shrink-0"
            aria-label={`Market breadth histogram: ${bullPct}% bullish, ${bearPct}% bearish`}
          >
            {/* Horizontal subtle baseline */}
            <span className="absolute left-0 right-0 top-1/2 h-[1px] bg-gradient-to-r from-[#FF2D55]/50 via-white/70 to-[#00E08A]/50 pointer-events-none" />

            {/* Bearish bars dipping down */}
            <div className="flex items-start gap-[2px] pt-[12px]">
              {leftBear.map((s) => {
                const h = Math.max(4, Math.min(12, Math.abs(s.changePct) * 4));
                return (
                  <span
                    key={s.symbol}
                    title={`${s.symbol} ${s.changePct.toFixed(2)}%`}
                    className="w-[2.5px] rounded-b-[1px] bg-[#FF2D55]"
                    style={{ height: `${h}px`, opacity: 0.55 + Math.min(0.45, Math.abs(s.changePct) / 3.5) }}
                  />
                );
              })}
            </div>

            {/* Center glowing flare node */}
            <span className="relative mx-1.5 w-2 h-2 rounded-full bg-white shadow-[0_0_12px_#ffffff,0_0_20px_#00E08A] shrink-0" />

            {/* Bullish bars rising up */}
            <div className="flex items-end gap-[2px] pb-[12px]">
              {rightBull.map((s) => {
                const h = Math.max(4, Math.min(12, Math.abs(s.changePct) * 4));
                return (
                  <span
                    key={s.symbol}
                    title={`${s.symbol} +${s.changePct.toFixed(2)}%`}
                    className="w-[2.5px] rounded-t-[1px] bg-[#00E08A]"
                    style={{ height: `${h}px`, opacity: 0.55 + Math.min(0.45, Math.abs(s.changePct) / 3.5) }}
                  />
                );
              })}
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 font-mono text-[10.5px] whitespace-nowrap">
            <span className="text-[#E6EDF3] font-semibold">INSTITUTIONAL FLOW RADAR</span>
            <span className="text-[#9AA4B2]" aria-hidden="true">·</span>
            <span className="text-[#9AA4B2]">
              A/D <strong className="text-[#E6EDF3]">{breadth?.adRatio?.toFixed(2) ?? '1.18'}</strong>
            </span>
            <span className="text-[#9AA4B2]" aria-hidden="true">·</span>
            <span className="text-[#F5B301]">
              {isDemoMode ? 'DEMO DERIVED' : 'LIVE'} · {lastUpdated.slice(11, 19) || '--:--:--'}
            </span>
          </div>
        </div>

        {/* Right: BULLISH ▲ / BEARISH ▼ Readouts */}
        <div className="flex items-center gap-3 font-mono text-[10.5px] shrink-0">
          <span className="text-[#00E08A] font-semibold whitespace-nowrap">
            ▲ BULLISH {bullStocks.length} ({bullPct}%)
          </span>
          <span className="text-[#FF2D55] font-semibold whitespace-nowrap">
            ▼ BEARISH {bearStocks.length} ({bearPct}%)
          </span>
        </div>
      </div>
    );
  },
);
BreadthStrip.displayName = 'BreadthStrip';
