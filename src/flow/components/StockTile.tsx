import React, { useMemo } from 'react';
import type { PopupAnchor, Stock } from '../types.ts';

interface StockTileProps {
  stock: Stock;
  col: 1 | 2 | 3 | 4;
  isActive: boolean;
  isDimmed: boolean;
  isLocked: boolean;
  flashSide?: 'bull' | 'bear';
  onHoverStart: (symbol: string, anchor: PopupAnchor) => void;
  onHoverEnd: () => void;
  onClick: (symbol: string, anchor: PopupAnchor) => void;
}

function formatBuildupShort(stock: Stock): string {
  switch (stock.buildupCategory) {
    case 'LONG_BUILDUP':
      return 'LONG BUILD-UP';
    case 'SHORT_COVERING':
      return 'SHORT COVER';
    case 'SHORT_BUILDUP':
      return 'SHORT BUILD-UP';
    case 'LONG_UNWINDING':
      return 'LONG UNWIND';
    default:
      return stock.buildUp === 'LONG' ? 'LONG BUILD-UP' : 'SHORT BUILD-UP';
  }
}

/**
 * Memoized high-density HUD glassmorphism card for the 4 progressive Branch Columns (Zone D).
 * Every card carries rank, symbol, company name, LTP, % change, RS, volume strength, OI delta,
 * build-up classification, signal strength, mini volume profile/bars, mini price sparkline,
 * and signal timestamp — with heightened luminosity & HUD brackets on Top 3 leaders (Col 4).
 */
export const StockTile: React.FC<StockTileProps> = React.memo(
  ({
    stock,
    col,
    isActive,
    isDimmed,
    isLocked,
    flashSide,
    onHoverStart,
    onHoverEnd,
    onClick,
  }) => {
    const isBull = stock.side === 'bull';
    const accent = isBull ? '#00E08A' : '#FF2D55';
    const tagText = formatBuildupShort(stock);
    const blurClass = isLocked ? 'radar-paywall-blur' : '';

    const sparkPoints = useMemo(() => {
      const arr = stock.sparkline.slice(-10);
      if (arr.length < 2) return '';
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      const span = Math.max(0.01, max - min);
      return arr
        .map((v, i) => {
          const x = (i / (arr.length - 1)) * 42;
          const y = 11 - ((v - min) / span) * 9;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    }, [stock.sparkline]);

    const getAnchor = (el: HTMLElement): PopupAnchor => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left + r.width * 0.5,
        y: r.top + r.height * 0.5,
        preferredSide: col <= 2 ? 'right' : 'left',
      };
    };

    const handleMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
      onHoverStart(stock.symbol, getAnchor(e.currentTarget));
    };

    const handleFocus = (e: React.FocusEvent<HTMLButtonElement>) => {
      onHoverStart(stock.symbol, getAnchor(e.currentTarget));
    };

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick(stock.symbol, getAnchor(e.currentTarget));
    };

    const isTop3 = col === 4 || stock.rank <= 3;

    const activeBorder = isActive
      ? isBull
        ? 'border-[#00E08A] shadow-[0_0_20px_rgba(0,224,138,0.5)] bg-[#08261D]/95 z-10'
        : 'border-[#FF2D55] shadow-[0_0_20px_rgba(255,45,85,0.5)] bg-[#280A15]/95 z-10'
      : isTop3
        ? isBull
          ? 'border-[#00E08A]/60 bg-[#071D17]/80 shadow-[inset_0_0_16px_rgba(0,224,138,0.1)] hover:border-[#00E08A]'
          : 'border-[#FF2D55]/60 bg-[#1F0812]/80 shadow-[inset_0_0_16px_rgba(255,45,85,0.1)] hover:border-[#FF2D55]'
        : isBull
          ? 'border-[#00E08A]/30 bg-[rgba(255,255,255,0.03)] hover:border-[#00E08A]/85'
          : 'border-[#FF2D55]/30 bg-[rgba(255,255,255,0.03)] hover:border-[#FF2D55]/85';

    const flashClass =
      flashSide === 'bull' ? 'animate-flip-bull' : flashSide === 'bear' ? 'animate-flip-bear' : '';

    const vpBars = col === 4 ? stock.volumeProfile.slice(0, 9) : stock.volumeProfile.slice(0, 5);

    return (
      <button
        type="button"
        data-testid={`branch-tile-${stock.symbol}`}
        data-symbol={stock.symbol}
        data-col={col}
        data-side={stock.side}
        data-rank={stock.rank}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={onHoverEnd}
        onFocus={handleFocus}
        onBlur={onHoverEnd}
        onClick={handleClick}
        aria-label={`Rank ${stock.rank} ${stock.symbol} ${stock.companyName}, ${tagText}, ₹${stock.ltp}`}
        className={`group relative w-full text-left rounded-[5px] border transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${activeBorder} ${flashClass} ${
          isDimmed ? 'radar-dimmed-tile' : 'opacity-100'
        } ${col === 1 ? 'px-1.5 py-1' : col === 2 ? 'px-1.5 py-1' : col === 3 ? 'px-1.5 py-1' : 'px-2 py-1.5'}`}
      >
        {/* HUD Corner Brackets on active/hovered or Top 3 Col 4 institutional tiles */}
        {(isActive || isTop3) && (
          <>
            <span
              className="pointer-events-none absolute -top-px -left-px w-2 h-2 border-t-[1.5px] border-l-[1.5px]"
              style={{ borderColor: accent }}
            />
            <span
              className="pointer-events-none absolute -top-px -right-px w-2 h-2 border-t-[1.5px] border-r-[1.5px]"
              style={{ borderColor: accent }}
            />
            <span
              className="pointer-events-none absolute -bottom-px -left-px w-2 h-2 border-b-[1.5px] border-l-[1.5px]"
              style={{ borderColor: accent }}
            />
            <span
              className="pointer-events-none absolute -bottom-px -right-px w-2 h-2 border-b-[1.5px] border-r-[1.5px]"
              style={{ borderColor: accent }}
            />
          </>
        )}

        {/* Col 1: Ranks 15-20 — Compact dense tile with rank, symbol, company, LTP, %, RS/Vol/OI, sparkline & mini bars */}
        {col === 1 && (
          <>
            <div className="flex items-center justify-between gap-1 font-mono text-[8px]">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[#9AA4B2] shrink-0">#{stock.rank}</span>
                <span className={`font-bold text-[#E6EDF3] truncate ${blurClass}`}>{stock.symbol}</span>
              </div>
              <span className={`shrink-0 font-semibold ${blurClass}`} style={{ color: accent }}>
                {stock.changePct >= 0 ? '+' : ''}
                {stock.changePct.toFixed(1)}%
              </span>
            </div>
            <div className={`text-[7px] text-[#9AA4B2] truncate leading-tight ${blurClass}`}>
              {stock.companyName}
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-1 font-mono text-[7.5px]">
              <span className={`text-[#E6EDF3] font-medium ${blurClass}`}>₹{stock.ltp.toFixed(0)}</span>
              {sparkPoints && (
                <svg viewBox="0 0 42 12" className="w-8 h-2.5 shrink-0" aria-hidden="true">
                  <polyline fill="none" stroke={accent} strokeWidth="1.2" points={sparkPoints} />
                </svg>
              )}
              <span className="text-[#F5B301] font-semibold shrink-0">{stock.conviction}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between font-mono text-[6.8px] text-[#9AA4B2]">
              <span>RS {stock.relativeStrength}</span>
              <span>{stock.volumeRatio.toFixed(1)}x</span>
              <span className={blurClass}>OI {stock.oiDelta >= 0 ? '+' : ''}{stock.oiDelta.toFixed(0)}%</span>
            </div>
            <div className="mt-0.5 space-y-[1.5px]">
              {stock.volumeProfile.slice(0, 2).map((bin, bi) => (
                <div key={bi} className="h-[2px] w-full bg-white/[0.06] rounded-[1px] overflow-hidden">
                  <div
                    className="h-full rounded-[1px]"
                    style={{
                      width: `${Math.max(18, Math.round(bin.vol * 100))}%`,
                      backgroundColor: bi === 1 ? '#E6EDF3' : accent,
                      opacity: bi === 1 ? 0.9 : 0.72,
                    }}
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {/* Col 2: Ranks 9-14 — Medium tile with sparkline, vertical volume bars, build-up & metrics */}
        {col === 2 && (
          <>
            <div className="flex items-center justify-between gap-1 font-mono text-[8.5px]">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-[7.5px] text-[#9AA4B2] shrink-0">#{stock.rank}</span>
                <span className={`font-bold text-[#E6EDF3] truncate ${blurClass}`}>{stock.symbol}</span>
              </div>
              <span className={`text-[8px] font-semibold shrink-0 ${blurClass}`} style={{ color: accent }}>
                {stock.changePct >= 0 ? '+' : ''}
                {stock.changePct.toFixed(1)}%
              </span>
            </div>
            <div className={`flex items-center justify-between gap-1 text-[7px] text-[#9AA4B2] leading-tight ${blurClass}`}>
              <span className="truncate">{stock.companyName}</span>
              <span className="font-mono shrink-0">{stock.signalTime}</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between font-mono text-[8px]">
              <span className={`text-[#E6EDF3] font-semibold ${blurClass}`}>₹{stock.ltp.toFixed(0)}</span>
              <span className="text-[7px] font-bold uppercase tracking-tighter" style={{ color: accent }}>
                {stock.buildUp === 'LONG' ? 'LONG BU' : 'SHORT BU'}
              </span>
            </div>
            <div className="mt-1 flex items-end gap-[1.5px] h-3.5">
              {stock.volumeProfile.slice(0, 8).map((bin, idx) => (
                <span
                  key={idx}
                  className="flex-1 rounded-t-[1px]"
                  style={{
                    height: `${Math.max(20, Math.round(bin.vol * 100))}%`,
                    backgroundColor: idx === stock.pocIndex % 8 ? '#FFFFFF' : accent,
                    opacity: idx === stock.pocIndex % 8 ? 0.95 : 0.55 + bin.vol * 0.4,
                  }}
                />
              ))}
            </div>
            <div className="mt-0.5 flex items-center justify-between font-mono text-[7px] text-[#9AA4B2]">
              <span>RS {stock.relativeStrength}</span>
              <span>{stock.volumeRatio.toFixed(1)}x</span>
              <span className="text-[#F5B301] font-semibold">S{stock.conviction}</span>
            </div>
          </>
        )}

        {/* Col 3 & Col 4: Ranks 4-8 (Col 3) and Top 3 Institutional Leaders (Col 4) */}
        {(col === 3 || col === 4) && (
          <>
            <div className="flex items-center justify-between gap-1 font-mono">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  className="w-3 h-3 rounded-[2px] border flex items-center justify-center text-[7px] font-bold shrink-0"
                  style={{
                    borderColor: `${accent}88`,
                    backgroundColor: `${accent}24`,
                    color: accent,
                  }}
                >
                  {stock.rank}
                </span>
                <span className={`text-[9px] font-bold text-[#E6EDF3] truncate ${blurClass}`}>
                  {stock.symbol}
                </span>
              </div>
              <span className={`text-[8.5px] font-bold shrink-0 ${blurClass}`} style={{ color: accent }}>
                {stock.changePct >= 0 ? '+' : ''}
                {stock.changePct.toFixed(1)}%
              </span>
            </div>

            <div className={`flex items-center justify-between gap-1 text-[7px] text-[#9AA4B2] leading-tight mt-0.5 ${blurClass}`}>
              <span className="truncate">{stock.companyName}</span>
              <span className="font-mono text-[#E6EDF3] shrink-0">₹{stock.ltp.toFixed(0)}</span>
            </div>

            {/* Tag: LONG BUILD-UP / SHORT BUILD-UP + 4-dot conviction indicator */}
            <div className="mt-1 flex items-center justify-between gap-1">
              <span
                className="font-mono text-[7.5px] leading-none font-bold tracking-tighter uppercase whitespace-nowrap"
                style={{ color: accent }}
              >
                {tagText}
              </span>
              <span className="inline-flex items-center gap-[1.5px] shrink-0" aria-hidden="true">
                {[0, 1, 2, 3].map((dot) => {
                  const filled = dot < Math.max(1, Math.round((stock.conviction / 100) * 4));
                  return (
                    <span
                      key={dot}
                      className="w-[3.5px] h-[3.5px] rounded-full"
                      style={{
                        backgroundColor: filled ? accent : 'rgba(154,164,178,0.28)',
                        boxShadow: filled ? `0 0 4px ${accent}` : undefined,
                      }}
                    />
                  );
                })}
              </span>
            </div>

            {/* Horizontal Volume Profile Histogram with glowing white POC bar */}
            <div className={`mt-1 space-y-[2px] ${col === 4 ? 'py-0.5' : ''}`}>
              {vpBars.map((bin, bi) => {
                const isPoc = bi === Math.min(vpBars.length - 1, stock.pocIndex);
                const pct = Math.max(16, Math.min(100, bin.vol * 100));
                return (
                  <div key={bi} className="flex items-center gap-1">
                    <div
                      className="h-[3px] rounded-r-[1px] transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: isPoc ? '#FFFFFF' : accent,
                        opacity: isPoc ? 0.96 : 0.35 + bin.vol * 0.55,
                        boxShadow: isPoc ? '0 0 6px rgba(255,255,255,0.75)' : undefined,
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Dense metrics footer: RS, Vol ratio, OI delta, Strength, Sparkline & Signal Timestamp */}
            <div className="mt-1 pt-1 border-t border-white/[0.07] flex items-center justify-between gap-0.5 font-mono text-[6.8px] text-[#9AA4B2] whitespace-nowrap">
              <span className={blurClass}>
                OI{stock.oiDelta >= 0 ? '+' : ''}
                {stock.oiDelta.toFixed(0)}%
              </span>
              <span>{stock.volumeRatio.toFixed(1)}x</span>
              <span className="text-[#F5B301] font-semibold">RS{stock.relativeStrength}</span>
            </div>

            {col === 4 && (
              <div className="mt-0.5 flex items-center justify-between gap-1 font-mono text-[7px] whitespace-nowrap">
                {sparkPoints && (
                  <svg viewBox="0 0 42 12" className="w-8 h-2.5 shrink-0" aria-hidden="true">
                    <polyline fill="none" stroke={accent} strokeWidth="1.35" points={sparkPoints} />
                  </svg>
                )}
                <span className="text-[#9AA4B2]">{stock.signalTime}</span>
                <span className="text-[#E6EDF3] font-bold">S{stock.conviction}</span>
              </div>
            )}
          </>
        )}
      </button>
    );
  },
);
StockTile.displayName = 'StockTile';
