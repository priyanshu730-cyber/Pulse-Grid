import React, { useState } from 'react';
import { motion } from 'motion/react';
import type { PopupAnchor, RadarCandle, Stock } from '../types.ts';
import { PaywallOverlay } from './PaywallOverlay.tsx';

interface TopCardsProps {
  topBullCards: Stock[];
  topBearCards: Stock[];
  showBull: boolean;
  showBear: boolean;
  activeSymbol: string | null;
  isLocked: boolean;
  flashedSymbols: Record<string, 'bull' | 'bear'>;
  onHoverStart: (symbol: string, anchor: PopupAnchor) => void;
  onHoverEnd: () => void;
  onClickCard: (symbol: string, anchor: PopupAnchor) => void;
  onUnlock: () => void;
}

function formatCompactVol(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '--';
  if (v >= 10_000_000) return `${(v / 10_000_000).toFixed(1)}Cr`;
  if (v >= 100_000) return `${(v / 100_000).toFixed(1)}L`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return String(v);
}

function formatBuildupFull(stock: Stock): string {
  switch (stock.buildupCategory) {
    case 'LONG_BUILDUP':
      return 'LONG BUILD-UP';
    case 'SHORT_COVERING':
      return 'SHORT COVERING';
    case 'SHORT_BUILDUP':
      return 'SHORT BUILD-UP';
    case 'LONG_UNWINDING':
      return 'LONG UNWINDING';
    default:
      return stock.buildUp === 'LONG' ? 'LONG BUILD-UP' : 'SHORT BUILD-UP';
  }
}

/** Crisp embedded mini candlestick chart with green/red OB box, trend arrow, Z line, S1/S2 amber, R1/R2 labels */
const CardMiniCandleChart: React.FC<{
  candles: RadarCandle[];
  stock: Stock;
  tall: boolean;
  isLocked: boolean;
  onUnlock: () => void;
}> = React.memo(({ candles, stock, tall, isLocked, onUnlock }) => {
  const isBull = stock.side === 'bull';
  const list = candles.slice(-20);
  if (list.length === 0) return null;

  const w = 216;
  const h = tall ? 46 : 36;
  const minP = Math.min(...list.map((c) => c.l), stock.s1, stock.ob.low) * 0.998;
  const maxP = Math.max(...list.map((c) => c.h), stock.r1, stock.ob.high) * 1.002;
  const span = Math.max(maxP - minP, 0.01);
  const toY = (p: number) => h - 5 - ((p - minP) / span) * (h - 10);
  const step = (w - 28) / Math.max(1, list.length);

  const obTop = toY(stock.ob.high);
  const obBot = toY(stock.ob.low);
  const zY = toY((stock.zone.low + stock.zone.high) / 2);
  const r1Y = toY(stock.r1);
  const s1Y = toY(stock.s1);
  const lastC = list[list.length - 1];
  const lastX = 4 + (list.length - 1) * step + step * 0.5;
  const lastY = toY(lastC.c);

  return (
    <div className="relative rounded-[6px] bg-[#04080C]/92 border border-white/[0.08] px-1.5 py-1 overflow-hidden">
      <div className="flex items-center justify-between gap-1 font-mono text-[8px] mb-0.5">
        <span
          className="font-bold tracking-tight uppercase truncate"
          style={{ color: isBull ? '#00E08A' : '#FF2D55' }}
        >
          {formatBuildupFull(stock)}
        </span>
        <span className={`text-[#9AA4B2] shrink-0 ${isLocked ? 'radar-paywall-blur' : ''}`}>
          OI {stock.oiDelta >= 0 ? '+' : ''}
          {stock.oiDelta.toFixed(1)}%
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className={`w-full ${tall ? 'h-[42px]' : 'h-[32px]'} overflow-visible`}
        aria-hidden="true"
      >
        {/* Order Block Shaded Region */}
        <rect
          x="2"
          y={Math.min(obTop, obBot)}
          width={w - 30}
          height={Math.max(4, Math.abs(obBot - obTop))}
          fill={isBull ? 'rgba(0, 224, 138, 0.16)' : 'rgba(255, 45, 85, 0.16)'}
          stroke={isBull ? 'rgba(0, 224, 138, 0.48)' : 'rgba(255, 45, 85, 0.48)'}
          strokeWidth="0.6"
        />

        {/* R1 Resistance Line */}
        <line x1="2" y1={r1Y} x2={w - 26} y2={r1Y} stroke="#00E08A" strokeOpacity="0.52" strokeWidth="0.7" strokeDasharray="2.5 2" />
        <text x={w - 24} y={r1Y + 2.5} fill="#00E08A" fontSize="6.5" fontFamily="JetBrains Mono">R1</text>

        {/* Z (Zone) Dashed Line */}
        <line x1="2" y1={zY} x2={w - 26} y2={zY} stroke="#E6EDF3" strokeOpacity="0.45" strokeWidth="0.7" strokeDasharray="2 2" />
        <text x={w - 24} y={zY + 2.5} fill="#E6EDF3" fontSize="6.5" fontFamily="JetBrains Mono">Z</text>

        {/* S1 Support Amber Line */}
        <line x1="2" y1={s1Y} x2={w - 26} y2={s1Y} stroke="#F5B301" strokeOpacity="0.68" strokeWidth="0.75" strokeDasharray="2.5 2" />
        <text x={w - 24} y={s1Y + 2.5} fill="#F5B301" fontSize="6.5" fontFamily="JetBrains Mono">S1</text>

        {/* Candles */}
        {list.map((c, idx) => {
          const x = 4 + idx * step + step * 0.5;
          const up = c.c >= c.o;
          const col = up ? '#00E08A' : '#FF2D55';
          const yO = toY(c.o);
          const yC = toY(c.c);
          return (
            <g key={c.t}>
              <line x1={x} y1={toY(c.h)} x2={x} y2={toY(c.l)} stroke={col} strokeWidth="0.85" strokeOpacity="0.85" />
              <rect
                x={x - Math.max(1.3, step * 0.34)}
                y={Math.min(yO, yC)}
                width={Math.max(2.6, step * 0.68)}
                height={Math.max(1.4, Math.abs(yC - yO))}
                fill={col}
                rx="0.4"
              />
            </g>
          );
        })}

        {/* Last price glowing indicator */}
        <circle cx={lastX} cy={lastY} r="4.5" fill={isBull ? 'rgba(0,224,138,0.32)' : 'rgba(255,45,85,0.32)'} />
        <circle cx={lastX} cy={lastY} r="2" fill="#FFFFFF" />
      </svg>

      <div className="mt-0.5 flex items-center justify-between font-mono text-[7.5px] text-[#9AA4B2]">
        <span style={{ color: isBull ? '#00E08A' : '#FF2D55' }}>
          {isBull ? '▲ UPTREND' : '▼ DOWNTREND'}
        </span>
        <span className={isLocked ? 'radar-paywall-blur' : ''}>
          OB {stock.ob.low.toFixed(0)}–{stock.ob.high.toFixed(0)}
        </span>
        <span>VOL {formatCompactVol(stock.volume)}</span>
      </div>

      <PaywallOverlay locked={isLocked} onUnlock={onUnlock} compact />
    </div>
  );
});
CardMiniCandleChart.displayName = 'CardMiniCandleChart';

/**
 * Zone E: Right Panel — Stacked Glassmorphism Analysis Cards.
 * Shows Top 3 Bullish + Top 3 Bearish immediately above the fold, with clean expandable/scrollable
 * access to Ranks 4..8 on each side so desktop terminals inspect up to 16 rich stock cards without page bloat.
 */
export const TopCards: React.FC<TopCardsProps> = ({
  topBullCards,
  topBearCards,
  showBull,
  showBear,
  activeSymbol,
  isLocked,
  flashedSymbols,
  onHoverStart,
  onHoverEnd,
  onClickCard,
  onUnlock,
}) => {
  const [expandedSide, setExpandedSide] = useState<'none' | 'bull' | 'bear' | 'both'>('none');

  const renderCard = (stock: Stock, idx: number, side: 'bull' | 'bear') => {
    const isBull = side === 'bull';
    const isHero = idx === 0;
    const isActive = activeSymbol === stock.symbol;
    const isDimmed = Boolean(activeSymbol && !isActive);
    const accent = isBull ? '#00E08A' : '#FF2D55';
    const badgeLabel = isHero ? (isBull ? 'BULL' : 'BEAR') : isBull ? 'BULLISH' : 'BEARISH';
    const blurClass = isLocked ? 'radar-paywall-blur' : '';
    const flash = flashedSymbols[stock.symbol];
    const flashClass = flash === 'bull' ? 'animate-flip-bull' : flash === 'bear' ? 'animate-flip-bear' : '';

    const getAnchor = (el: HTMLElement): PopupAnchor => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left,
        y: r.top + r.height * 0.5,
        preferredSide: 'left',
      };
    };

    return (
      <motion.div
        key={stock.symbol}
        layout
        initial={{ opacity: 0, x: 10 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{
          layout: { type: 'spring', stiffness: 320, damping: 28 },
          duration: 0.3,
          delay: Math.min(0.65, 0.45 + idx * 0.05),
        }}
      >
        <button
          type="button"
          data-testid={`top-card-${stock.symbol}`}
          data-rank={stock.rank}
          data-side={side}
          onMouseEnter={(e) => onHoverStart(stock.symbol, getAnchor(e.currentTarget))}
          onMouseLeave={onHoverEnd}
          onFocus={(e) => onHoverStart(stock.symbol, getAnchor(e.currentTarget))}
          onBlur={onHoverEnd}
          onClick={(e) => onClickCard(stock.symbol, getAnchor(e.currentTarget))}
          aria-label={`Rank ${stock.rank} ${badgeLabel} ${stock.symbol} at ₹${stock.ltp}`}
          className={`relative w-full text-left rounded-[10px] transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
            isBull ? 'radar-glass-bull' : 'radar-glass-bear'
          } ${isHero ? 'px-2.5 py-2' : 'px-2.5 py-1.5'} ${
            isActive
              ? isBull
                ? 'ring-1 ring-[#00E08A] shadow-[0_0_24px_rgba(0,224,138,0.38)]'
                : 'ring-1 ring-[#FF2D55] shadow-[0_0_24px_rgba(255,45,85,0.38)]'
              : ''
          } ${isDimmed ? 'radar-dimmed' : 'opacity-100'} ${flashClass}`}
        >
          {/* HUD corner brackets on active/selected */}
          {isActive && (
            <>
              <span className="pointer-events-none absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 rounded-tl-[4px]" style={{ borderColor: accent }} />
              <span className="pointer-events-none absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 rounded-tr-[4px]" style={{ borderColor: accent }} />
              <span className="pointer-events-none absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 rounded-bl-[4px]" style={{ borderColor: accent }} />
              <span className="pointer-events-none absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 rounded-br-[4px]" style={{ borderColor: accent }} />
            </>
          )}

          {/* Main Grid: Identity + Price Left | Mini Candle Chart Right */}
          <div className="grid grid-cols-12 gap-2 items-center">
            <div className="col-span-5 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className="w-4 h-4 rounded-[4px] font-mono text-[8.5px] font-bold flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${accent}24`,
                      border: `1px solid ${accent}66`,
                      color: accent,
                    }}
                  >
                    #{stock.rank}
                  </span>
                  <span className={`font-mono font-bold text-[11.5px] text-[#E6EDF3] truncate ${blurClass}`}>
                    {stock.symbol}
                  </span>
                </div>
                <span className="font-mono text-[8px] font-bold text-[#F5B301] shrink-0">
                  STR {stock.conviction}
                </span>
              </div>
              <div className={`text-[9px] text-[#9AA4B2] truncate mt-0.5 ${blurClass}`}>
                {stock.companyName}
              </div>

              {/* Filled BULL / BULLISH / BEAR / BEARISH pill with pulsing ring */}
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-1.5 py-[1.5px] rounded-[4px] font-mono text-[9px] font-bold tracking-wider ${
                    isBull ? 'bg-[#00E08A] text-[#03150E]' : 'bg-[#FF2D55] text-white'
                  }`}
                >
                  {badgeLabel}
                </span>
                <span className="relative flex items-center justify-center w-4 h-4 shrink-0" aria-hidden="true">
                  <span
                    className="absolute inset-0 rounded-full border animate-radar-ring"
                    style={{ borderColor: accent }}
                  />
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: `${accent}45`, border: `1.5px solid ${accent}` }}
                  />
                </span>
                <span className="font-mono text-[8px] text-[#9AA4B2] ml-auto">{stock.signalTime}</span>
              </div>

              <div className={`mt-1 flex items-baseline gap-1 font-mono flex-wrap ${blurClass}`}>
                <span className="text-[11.5px] font-bold text-[#E6EDF3]">
                  ₹{stock.ltp.toLocaleString('en-IN', { minimumFractionDigits: 1 })}
                </span>
                <span className="text-[9px] font-semibold" style={{ color: accent }}>
                  {stock.changeAbs >= 0 ? '+' : ''}
                  {stock.changeAbs.toFixed(1)} ({stock.changePct >= 0 ? '+' : ''}
                  {stock.changePct.toFixed(2)}%)
                </span>
              </div>
            </div>

            <div className="col-span-7">
              <CardMiniCandleChart
                candles={stock.candles}
                stock={stock}
                tall={isHero}
                isLocked={isLocked}
                onUnlock={onUnlock}
              />
            </div>
          </div>

          {/* Bottom Technical Levels Strip (S1, S2, R1, R2, OB Zone, Risk %, R:R) */}
          <div className="mt-1.5 pt-1 border-t border-white/[0.08]">
            {isHero ? (
              <>
                <div className="grid grid-cols-5 gap-1 font-mono text-[8.5px] items-center">
                  <div>
                    <div className="text-[7.5px] text-[#9AA4B2]">S1 / S2</div>
                    <div className={`text-[#F5B301] font-semibold ${blurClass}`}>
                      {stock.s1.toFixed(0)}/{(stock.s2 ?? stock.s1).toFixed(0)}
                    </div>
                  </div>
                  <div className="col-span-2 truncate">
                    <div className="text-[7.5px] text-[#9AA4B2]">OB ZONE</div>
                    <div className={`text-[#E6EDF3] font-semibold ${blurClass}`}>
                      {stock.zone.low.toFixed(0)}–{stock.zone.high.toFixed(0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[7.5px] text-[#9AA4B2]">R1 / R2</div>
                    <div className={`font-semibold ${blurClass}`} style={{ color: '#00E08A' }}>
                      {stock.r1.toFixed(0)}/{(stock.r2 ?? stock.r1).toFixed(0)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[7.5px] text-[#9AA4B2]">RISK</div>
                    <div className={`text-[#E6EDF3] font-bold ${blurClass}`}>{stock.riskPct.toFixed(2)}%</div>
                  </div>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden flex">
                    <div
                      className="bg-[#F5B301]"
                      style={{ width: `${Math.min(35, Math.max(12, stock.riskPct * 8))}%` }}
                    />
                    <div
                      className="transition-all duration-300"
                      style={{
                        backgroundColor: accent,
                        width: `${Math.min(72, Math.round((stock.rr / 4.2) * 72))}%`,
                      }}
                    />
                  </div>
                  <span className={`font-mono text-[8.5px] font-bold text-[#E6EDF3] whitespace-nowrap ${blurClass}`}>
                    R:R 1:{stock.rr.toFixed(1)}
                  </span>
                </div>
              </>
            ) : (
              <div className="space-y-0.5 font-mono text-[8px]">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="whitespace-nowrap">
                    <span className="text-[#9AA4B2] mr-1">S1/S2</span>
                    <span className={`text-[#F5B301] font-semibold ${blurClass}`}>
                      {stock.s1.toFixed(0)}/{(stock.s2 ?? stock.s1).toFixed(0)}
                    </span>
                  </span>
                  <span className="whitespace-nowrap">
                    <span className="text-[#9AA4B2] mr-1">R1/R2</span>
                    <span className={`text-[#00E08A] font-semibold ${blurClass}`}>
                      {stock.r1.toFixed(0)}/{(stock.r2 ?? stock.r1).toFixed(0)}
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[7.5px]">
                  <span className="truncate">
                    <span className="text-[#9AA4B2] mr-1">ZONE</span>
                    <span className={`text-[#E6EDF3] font-semibold ${blurClass}`}>
                      {stock.zone.low.toFixed(0)}–{stock.zone.high.toFixed(0)}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span>
                      <span className="text-[#9AA4B2] mr-0.5">RISK</span>
                      <span className={`text-[#E6EDF3] font-semibold ${blurClass}`}>{stock.riskPct.toFixed(1)}%</span>
                    </span>
                    <span>
                      <span className="text-[#9AA4B2] mr-0.5">R:R</span>
                      <span className={`text-[#E6EDF3] font-bold ${blurClass}`}>1:{stock.rr.toFixed(1)}</span>
                    </span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </button>
      </motion.div>
    );
  };

  const showAllBull = expandedSide === 'bull' || expandedSide === 'both';
  const showAllBear = expandedSide === 'bear' || expandedSide === 'both';
  const visibleBull = showAllBull ? topBullCards.slice(0, 8) : topBullCards.slice(0, 3);
  const visibleBear = showAllBear ? topBearCards.slice(0, 8) : topBearCards.slice(0, 3);

  const toggleExpand = (side: 'bull' | 'bear') => {
    setExpandedSide((prev) => {
      if (side === 'bull') {
        if (prev === 'bull') return 'none';
        if (prev === 'both') return 'bear';
        return prev === 'bear' ? 'both' : 'bull';
      }
      if (prev === 'bear') return 'none';
      if (prev === 'both') return 'bull';
      return prev === 'bull' ? 'both' : 'bear';
    });
  };

  return (
    <div className="flex flex-col justify-between gap-2 h-full" data-testid="top-signal-cards">
      {showBull && (
        <div className="flex flex-col gap-1.5">
          <div className="space-y-1.5 max-h-[430px] overflow-y-auto pg-scrollbar pr-0.5">
            {visibleBull.map((s, i) => renderCard(s, i, 'bull'))}
          </div>
          {topBullCards.length > 3 && (
            <button
              type="button"
              onClick={() => toggleExpand('bull')}
              className="w-full py-0.5 rounded border border-[#00E08A]/25 bg-[#00E08A]/[0.06] hover:bg-[#00E08A]/15 font-mono text-[9px] text-[#00E08A] transition-colors"
            >
              {showAllBull
                ? '▲ Collapse to Top 3 Bullish'
                : `▼ Inspect Ranks #4–#${Math.min(8, topBullCards.length)} Bullish (${Math.min(8, topBullCards.length)} cards)`}
            </button>
          )}
        </div>
      )}

      {showBear && (
        <div className="flex flex-col gap-1.5">
          <div className="space-y-1.5 max-h-[430px] overflow-y-auto pg-scrollbar pr-0.5">
            {visibleBear.map((s, i) => renderCard(s, i, 'bear'))}
          </div>
          {topBearCards.length > 3 && (
            <button
              type="button"
              onClick={() => toggleExpand('bear')}
              className="w-full py-0.5 rounded border border-[#FF2D55]/25 bg-[#FF2D55]/[0.06] hover:bg-[#FF2D55]/15 font-mono text-[9px] text-[#FF2D55] transition-colors"
            >
              {showAllBear
                ? '▲ Collapse to Top 3 Bearish'
                : `▼ Inspect Ranks #4–#${Math.min(8, topBearCards.length)} Bearish (${Math.min(8, topBearCards.length)} cards)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
