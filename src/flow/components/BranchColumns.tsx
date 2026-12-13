import React from 'react';
import { motion } from 'motion/react';
import type { PopupAnchor, Stock } from '../types.ts';
import { StockTile } from './StockTile.tsx';

interface BranchColumnsProps {
  top20Bull: Stock[];
  top20Bear: Stock[];
  showBull: boolean;
  showBear: boolean;
  activeSymbol: string | null;
  isLocked: boolean;
  flashedSymbols: Record<string, 'bull' | 'bear'>;
  onHoverStart: (symbol: string, anchor: PopupAnchor) => void;
  onHoverEnd: () => void;
  onClickTile: (symbol: string, anchor: PopupAnchor) => void;
}

/**
 * Zone D: 4 progressive columns of high-density stock cards for Top 20 Bullish (upper HUD bracket)
 * and Top 20 Bearish (lower HUD bracket), with zero duplicate symbols, exact 1:1 incoming/outgoing
 * curved bezier connectors, and the glowing white horizontal zero-line separator.
 */
export const BranchColumns: React.FC<BranchColumnsProps> = ({
  top20Bull,
  top20Bear,
  showBull,
  showBear,
  activeSymbol,
  isLocked,
  flashedSymbols,
  onHoverStart,
  onHoverEnd,
  onClickTile,
}) => {
  // Strictly partition Top 20 stocks into 4 progressive columns without duplicating any symbol!
  // Col 4: Ranks 1-3 (3 cards) | Col 3: Ranks 4-8 (5 cards) | Col 2: Ranks 9-14 (6 cards) | Col 1: Ranks 15-20 (6 cards)
  const splitTop20 = (list: Stock[]) => ({
    col4: list.slice(0, 3),
    col3: list.slice(3, 8),
    col2: list.slice(8, 14),
    col1: list.slice(14, 20),
  });

  const bullCols = splitTop20(top20Bull);
  const bearCols = splitTop20(top20Bear);

  const renderSection = (
    side: 'bull' | 'bear',
    cols: ReturnType<typeof splitTop20>,
    rawCount: number,
  ) => {
    const isBull = side === 'bull';
    const accent = isBull ? '#00E08A' : '#FF2D55';
    const borderCol = isBull ? 'border-[#00E08A]/35' : 'border-[#FF2D55]/35';
    const bgCol = isBull ? 'bg-[#061412]/75' : 'bg-[#15070D]/75';

    if (rawCount === 0) {
      return (
        <div className={`rounded-lg border ${borderCol} ${bgCol} p-6 text-center font-mono text-xs text-[#9AA4B2]`}>
          No {isBull ? 'bullish' : 'bearish'} stocks match the active filter.
        </div>
      );
    }

    const activeCols = [
      { id: 1 as const, items: cols.col1, delay: 0.28 },
      { id: 2 as const, items: cols.col2, delay: 0.38 },
      { id: 3 as const, items: cols.col3, delay: 0.48 },
      { id: 4 as const, items: cols.col4, delay: 0.58 },
    ].filter((c) => c.items.length > 0);

    const gridColsClass =
      activeCols.length >= 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : activeCols.length === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : activeCols.length === 2
            ? 'grid-cols-2'
            : 'grid-cols-1';

    return (
      <div className="relative flex items-stretch gap-0 flex-1" data-testid={`branch-section-${side}`}>
        <div className={`relative flex-1 rounded-lg border ${borderCol} ${bgCol} p-2`}>
          {/* HUD Corner Brackets */}
          <span className="pointer-events-none absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2" style={{ borderColor: accent }} />
          <span className="pointer-events-none absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2" style={{ borderColor: accent }} />
          <span className="pointer-events-none absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2" style={{ borderColor: accent }} />
          <span className="pointer-events-none absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2" style={{ borderColor: accent }} />

          <div className={`grid ${gridColsClass} gap-1.5 items-stretch h-full`}>
            {activeCols.map((colDef) => (
              <motion.div
                key={colDef.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.32, delay: colDef.delay }}
                className="flex flex-col justify-between gap-1"
              >
                {colDef.items.map((s) => (
                  <StockTile
                    key={`${colDef.id}-${s.symbol}`}
                    stock={s}
                    col={colDef.id}
                    isActive={activeSymbol === s.symbol}
                    isDimmed={Boolean(activeSymbol && activeSymbol !== s.symbol)}
                    isLocked={isLocked}
                    flashSide={flashedSymbols[s.symbol]}
                    onHoverStart={onHoverStart}
                    onHoverEnd={onHoverEnd}
                    onClick={onClickTile}
                  />
                ))}
              </motion.div>
            ))}
          </div>
        </div>

        {/* Exact 1:1 Glowing Bezier Connectors linking Col 4 Top-3 cards -> Right Panel matching Top-3 cards */}
        <div className="hidden xl:block w-5 shrink-0 relative" aria-hidden="true">
          <svg viewBox="0 0 24 300" preserveAspectRatio="none" className="w-full h-full overflow-visible">
            {cols.col4.map((linked, idx) => {
              const count = Math.max(1, cols.col4.length);
              const y = ((idx + 0.5) / count) * 300;
              const isAct = activeSymbol === linked.symbol;
              const d = `M 0 ${y} C 9 ${y}, 15 ${y}, 24 ${y}`;
              return (
                <g key={linked.symbol} data-connector-symbol={linked.symbol}>
                  <path
                    d={d}
                    fill="none"
                    stroke={isAct ? '#FFFFFF' : accent}
                    strokeWidth={isAct ? 2.5 : 1.25}
                    strokeOpacity={activeSymbol ? (isAct ? 1 : 0.14) : 0.65}
                  />
                  <circle
                    cx="12"
                    cy={y}
                    r={isAct ? 3.2 : 1.9}
                    fill={isAct ? '#FFFFFF' : accent}
                    fillOpacity={activeSymbol ? (isAct ? 1 : 0.15) : 0.9}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col justify-between gap-2 h-full" data-testid="branch-columns">
      {showBull && renderSection('bull', bullCols, top20Bull.length)}

      {/* Horizontal white "zero line" separator with glowing head continuing from FlowCanvas */}
      {showBull && showBear && (
        <div className="relative h-2 flex items-center" aria-hidden="true">
          <div className="w-full h-[1px] bg-gradient-to-r from-white/75 via-white/40 to-white/90" />
          <span className="absolute right-0 w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_12px_#ffffff,0_0_18px_rgba(0,224,138,0.65)]" />
        </div>
      )}

      {showBear && renderSection('bear', bearCols, top20Bear.length)}
    </div>
  );
};
