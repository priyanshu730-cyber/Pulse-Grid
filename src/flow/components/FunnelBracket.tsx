import React from 'react';

interface FunnelBracketProps {
  topBullCount: number;
  topBearCount: number;
}

/**
 * Zone C: Accessible HUD bracket metadata overlay aligned with the Canvas Funnel Spine (x ≈ 81% of flow field).
 * Purely crisp corner markers + unobtrusive micro-labels; the high-frequency density bars & dark lens gap render on Canvas 2D.
 */
export const FunnelBracket: React.FC<FunnelBracketProps> = React.memo(({ topBullCount, topBearCount }) => {
  return (
    <div
      className="pointer-events-none absolute top-1 bottom-1 right-[15%] w-[36px] flex flex-col justify-between items-center z-10 select-none"
      aria-label={`Funnel converging top ${topBullCount} bullish and top ${topBearCount} bearish stocks`}
    >
      {/* Top Green HUD Corner Bracket */}
      <div className="w-full flex flex-col items-center">
        <div className="w-full h-2.5 border-t-[1.5px] border-l-[1.5px] border-r-[1.5px] border-[#00E08A]/85 shadow-[0_0_8px_rgba(0,224,138,0.45)]" />
        <span className="mt-0.5 font-mono text-[7.5px] tracking-wider text-[#00E08A]/80 uppercase">
          TOP {topBullCount}
        </span>
      </div>

      {/* Bottom Red HUD Corner Bracket */}
      <div className="w-full flex flex-col items-center">
        <span className="mb-0.5 font-mono text-[7.5px] tracking-wider text-[#FF2D55]/80 uppercase">
          TOP {topBearCount}
        </span>
        <div className="w-full h-2.5 border-b-[1.5px] border-l-[1.5px] border-r-[1.5px] border-[#FF2D55]/85 shadow-[0_0_8px_rgba(255,45,85,0.45)]" />
      </div>
    </div>
  );
});
FunnelBracket.displayName = 'FunnelBracket';
