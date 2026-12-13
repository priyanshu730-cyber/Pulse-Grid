import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, ExternalLink, Search, TrendingDown, TrendingUp, X } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { adaptSnapshotToRadarStocks } from '../flow/adapter.ts';
import { useFlowStore } from '../flow/flowStore.ts';

export const CommandPalette: React.FC = () => {
  const { commandOpen, setCommandOpen, snapshot, timeframe, activePage, setActivePage, openStockDetails } =
    useTerminal();
  const pinStock = useFlowStore((s) => s.pinStock);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  const radarStocks = useMemo(
    () => adaptSnapshotToRadarStocks(snapshot, 110, timeframe).allStocks,
    [snapshot, timeframe],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...radarStocks].sort((a, b) => a.rank - b.rank);
    if (!q) return sorted.slice(0, 14);
    return sorted
      .filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.companyName.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [query, radarStocks]);

  if (!commandOpen) return null;

  const jumpToRadarPath = (symbol: string) => {
    setActivePage('live-market-flow');
    pinStock(symbol, {
      x: Math.round(window.innerWidth * 0.42),
      y: Math.round(window.innerHeight * 0.48),
      preferredSide: 'right',
    });
    setCommandOpen(false);
  };

  const handlePrimarySelect = (symbol: string) => {
    if (activePage === 'live-market-flow') {
      jumpToRadarPath(symbol);
    } else {
      openStockDetails(symbol);
      setCommandOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      handlePrimarySelect(results[activeIdx].symbol);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global stock search"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/75 backdrop-blur-xs"
      onClick={() => setCommandOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-[#00E08A]/35 bg-[#070D13]/95 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden text-[#E6EDF3]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-white/10">
          <Search className="w-4 h-4 text-[#00E08A] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search NSE symbol, company, or sector (e.g. RELIANCE, HDFCBANK, BANK)..."
            aria-label="Filter Indian stocks"
            className="flex-1 bg-transparent text-sm text-[#E6EDF3] placeholder:text-[#9AA4B2] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            aria-label="Close search palette"
            className="p-1 rounded text-[#9AA4B2] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto pg-scrollbar divide-y divide-white/[0.06]">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#9AA4B2]">
              No NSE/BSE instruments matched &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((q, idx) => {
              const isBull = q.side === 'bull';
              const selected = idx === activeIdx;
              return (
                <div
                  key={q.symbol}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                    selected ? 'bg-[#00E08A]/10' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handlePrimarySelect(q.symbol)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[#E6EDF3]">{q.symbol}</span>
                      <span
                        className={`px-1.5 py-[1px] rounded font-mono text-[9px] font-bold ${
                          isBull ? 'bg-[#00E08A]/20 text-[#00E08A]' : 'bg-[#FF2D55]/20 text-[#FF2D55]'
                        }`}
                      >
                        #{q.rank} {isBull ? 'BULL' : 'BEAR'}
                      </span>
                      <span className="text-[11px] text-[#9AA4B2] truncate">{q.companyName}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10.5px] font-mono text-[#9AA4B2]">
                      <span>{q.sector}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.buildUp === 'LONG' ? 'LONG BUILD-UP' : 'SHORT BUILD-UP'}</span>
                      <span aria-hidden="true">·</span>
                      <span>CONV {q.conviction}</span>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono">
                      <div className="text-xs font-semibold text-[#E6EDF3]">
                        ₹{q.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div
                        className={`text-[10.5px] font-semibold inline-flex items-center gap-1 ${
                          isBull ? 'text-[#00E08A]' : 'text-[#FF2D55]'
                        }`}
                      >
                        {isBull ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {q.changePct >= 0 ? '+' : ''}
                        {q.changePct.toFixed(2)}%
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => jumpToRadarPath(q.symbol)}
                        title="Highlight path on Institutional Flow Radar"
                        className="px-2 py-1 rounded border border-[#00E08A]/35 bg-[#00E08A]/10 text-[#00E08A] hover:bg-[#00E08A]/20 font-mono text-[10px] inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>Flow</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          openStockDetails(q.symbol);
                          setCommandOpen(false);
                        }}
                        title="Open full stock research page"
                        className="px-2 py-1 rounded border border-white/15 bg-white/5 text-[#E6EDF3] hover:border-white/35 font-mono text-[10px] inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-[#05080D] border-t border-white/10 flex items-center justify-between text-[10.5px] text-[#9AA4B2] font-mono">
          <span>
            ↑↓ Navigate · Enter {activePage === 'live-market-flow' ? 'Highlight Radar Path' : 'Open Stock Details'} · Esc Close
          </span>
          <span>{results.length} NSE instruments</span>
        </div>
      </div>
    </div>
  );
};
