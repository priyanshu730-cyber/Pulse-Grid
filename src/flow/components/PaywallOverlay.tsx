import React from 'react';
import { Lock } from 'lucide-react';

interface PaywallOverlayProps {
  locked: boolean;
  onUnlock?: () => void;
  compact?: boolean;
}

/**
 * Centered dark glass "ACCESS LOCKED" pill overlay over charts while preserving the visible
 * candlestick structure behind it (exact match to Reference Image 2).
 */
export const PaywallOverlay: React.FC<PaywallOverlayProps> = ({ locked, onUnlock, compact = false }) => {
  if (!locked) return null;

  if (compact) {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#05070A]/28 backdrop-blur-[1px]"
        data-testid="paywall-locked-overlay"
      >
        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#070C12]/90 text-[#E6EDF3] font-mono tracking-wider uppercase px-2.5 py-0.5 text-[8.5px] shadow-[0_6px_20px_rgba(0,0,0,0.75)]">
          <Lock className="w-2.5 h-2.5 text-[#9AA4B2]" />
          <span>ACCESS LOCKED</span>
        </span>
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-[#05070A]/28 backdrop-blur-[1px] pointer-events-auto"
      data-testid="paywall-locked-overlay"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onUnlock?.();
        }}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#070C12]/90 text-[#E6EDF3] font-mono tracking-wider uppercase shadow-[0_6px_24px_rgba(0,0,0,0.75)] hover:border-[#00E08A]/70 hover:text-[#00E08A] transition-colors px-3.5 py-1.5 text-[10.5px]"
      >
        <Lock className="w-3 h-3 text-[#9AA4B2]" />
        <span>ACCESS LOCKED</span>
      </button>
    </div>
  );
};
