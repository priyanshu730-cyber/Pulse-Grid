import React from 'react';
import { Keyboard, ShieldAlert, X } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';

export const HelpModal: React.FC = () => {
  const { helpOpen, setHelpOpen, snapshot } = useTerminal();
  if (!helpOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PULSEGRID Help and Compliance Disclosure"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      onClick={() => setHelpOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded border border-[var(--pg-border-strong)] bg-[var(--pg-card)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--pg-border)] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--pg-text)]">PULSEGRID Terminal Guide & Data Disclosures</h2>
          <button
            type="button"
            onClick={() => setHelpOpen(false)}
            aria-label="Close help modal"
            className="p-1 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs leading-relaxed">
          <div className="rounded border border-[#FFC857]/40 bg-[#FFC857]/10 p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--pg-warn)]">
              <ShieldAlert className="w-4 h-4" />
              Market Data Mode & Compliance Disclosure
            </div>
            <p className="text-[var(--pg-text)]">
              Active Feed: <strong className="font-mono">{snapshot?.health.mode ?? 'DEMO'} MODE</strong> — {snapshot?.health.providerName}.
              Simulated sample quotes are streamed for development and analytics demonstration. Do not rely on demo prices for live order execution.
            </p>
            <p className="text-[var(--pg-text-muted)]">
              PULSEGRID provides quantitative charting, rule-based price-action zone detection, and risk calculators strictly for educational and analytical research—not SEBI-registered investment advice or guaranteed returns.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--pg-text)]">
              <Keyboard className="w-4 h-4 text-[var(--pg-cyan)]" />
              Keyboard Shortcuts
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]">
                <span>Global Stock Search</span>
                <kbd className="text-[var(--pg-cyan)]">Ctrl + K</kbd>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]">
                <span>Close Drawers / Modals</span>
                <kbd className="text-[var(--pg-cyan)]">Esc</kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
