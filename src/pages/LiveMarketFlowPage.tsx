import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  LayoutGrid,
  List,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Search,
  Unlock,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import type { Timeframe } from '../engine/types.ts';
import { useFlowStore } from '../flow/flowStore.ts';
import { useFlowRadarData } from '../flow/useFlowData.ts';
import type { PopupAnchor, RadarScopeFilter, RadarSortMode, Stock } from '../flow/types.ts';
import { BreadthStrip } from '../flow/components/BreadthStrip.tsx';
import { FlowCanvas } from '../flow/components/FlowCanvas.tsx';
import { BranchColumns } from '../flow/components/BranchColumns.tsx';
import { TopCards } from '../flow/components/TopCards.tsx';
import { DetailPopup } from '../flow/components/DetailPopup.tsx';

const TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D'];

const formatVolume = (v: number): string => {
  if (v >= 10_000_000) return `${(v / 10_000_000).toFixed(2)}Cr`;
  if (v >= 100_000) return `${(v / 100_000).toFixed(1)}L`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(v);
};

export const LiveMarketFlowPage: React.FC = () => {
  const {
    timeframe,
    setTimeframe,
    animationsPaused,
    toggleAnimationsPaused,
    refreshSnapshot,
    openStockDetails,
    subscription,
    updatePlan,
    setActivePage,
  } = useTerminal();

  const {
    allStocks,
    sectorBands,
    snapshot,
    refetch,
  } = useFlowRadarData();

  const hoveredSymbol = useFlowStore((s) => s.hoveredSymbol);
  const pinnedSymbol = useFlowStore((s) => s.pinnedSymbol);
  const popupSymbol = useFlowStore((s) => s.popupSymbol);
  const popupAnchor = useFlowStore((s) => s.popupAnchor);
  const scopeFilter = useFlowStore((s) => s.scopeFilter);
  const sectorFilter = useFlowStore((s) => s.sectorFilter);
  const tickerQuery = useFlowStore((s) => s.tickerQuery);
  const minStrength = useFlowStore((s) => s.minStrength);
  const minVolRatio = useFlowStore((s) => s.minVolRatio);
  const sortBy = useFlowStore((s) => s.sortBy);
  const viewMode = useFlowStore((s) => s.viewMode);
  const flashedSymbols = useFlowStore((s) => s.flashedSymbols);

  const setHovered = useFlowStore((s) => s.setHovered);
  const setPopup = useFlowStore((s) => s.setPopup);
  const setPointerInPopup = useFlowStore((s) => s.setPointerInPopup);
  const pinStock = useFlowStore((s) => s.pinStock);
  const unpinAll = useFlowStore((s) => s.unpinAll);
  const setScopeFilter = useFlowStore((s) => s.setScopeFilter);
  const setSectorFilter = useFlowStore((s) => s.setSectorFilter);
  const setTickerQuery = useFlowStore((s) => s.setTickerQuery);
  const setMinStrength = useFlowStore((s) => s.setMinStrength);
  const setMinVolRatio = useFlowStore((s) => s.setMinVolRatio);
  const setSortBy = useFlowStore((s) => s.setSortBy);
  const setViewMode = useFlowStore((s) => s.setViewMode);

  const hoverIntentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const [searchInput, setSearchInput] = useState(tickerQuery);
  useEffect(() => {
    setSearchInput(tickerQuery);
  }, [tickerQuery]);

  // Debounce ticker search slightly (120ms) for smooth 200-stock live filtering
  useEffect(() => {
    const id = setTimeout(() => {
      if (searchInput !== tickerQuery) {
        setTickerQuery(searchInput);
      }
    }, 120);
    return () => clearTimeout(id);
  }, [searchInput, tickerQuery, setTickerQuery]);

  const isLocked = subscription.plan === 'free';
  const activeSymbol = pinnedSymbol ?? hoveredSymbol;

  // Stale-feed check (>35s since last snapshot update)
  const isFeedStale = useMemo(() => {
    const ts = snapshot?.health.lastUpdate;
    if (!ts) return false;
    const ms = Date.parse(ts);
    return Number.isFinite(ms) && Date.now() - ms > 35_000;
  }, [snapshot?.health.lastUpdate]);

  // Escape key unpins popup & path highlight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        unpinAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unpinAll]);

  useEffect(() => {
    return () => {
      if (hoverIntentTimerRef.current) clearTimeout(hoverIntentTimerRef.current);
      if (closeDelayTimerRef.current) clearTimeout(closeDelayTimerRef.current);
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (hoverIntentTimerRef.current) {
      clearTimeout(hoverIntentTimerRef.current);
      hoverIntentTimerRef.current = null;
    }
    if (closeDelayTimerRef.current) {
      clearTimeout(closeDelayTimerRef.current);
      closeDelayTimerRef.current = null;
    }
  }, []);

  // Hover start: immediate path highlight + 120ms hover-intent delay for DetailPopup
  const handleHoverStart = useCallback(
    (symbol: string | null, anchor?: PopupAnchor | null) => {
      const state = useFlowStore.getState();
      if (state.pinnedSymbol) return; // Keep pinned selection stable while pinned

      clearTimers();

      if (!symbol) {
        // Schedule 150ms leave restoration if pointer is not inside popup
        closeDelayTimerRef.current = setTimeout(() => {
          const latest = useFlowStore.getState();
          if (!latest.pinnedSymbol && !latest.isPointerInPopup) {
            setHovered(null);
            setPopup(null);
          }
        }, 150);
        return;
      }

      setHovered(symbol, anchor);
      hoverIntentTimerRef.current = setTimeout(() => {
        const latest = useFlowStore.getState();
        if (!latest.pinnedSymbol && latest.hoveredSymbol === symbol) {
          setPopup(symbol, anchor ?? latest.popupAnchor);
        }
      }, 120);
    },
    [clearTimers, setHovered, setPopup],
  );

  const handleHoverEnd = useCallback(() => {
    const state = useFlowStore.getState();
    if (state.pinnedSymbol) return;
    if (hoverIntentTimerRef.current) {
      clearTimeout(hoverIntentTimerRef.current);
      hoverIntentTimerRef.current = null;
    }
    if (closeDelayTimerRef.current) clearTimeout(closeDelayTimerRef.current);
    closeDelayTimerRef.current = setTimeout(() => {
      const latest = useFlowStore.getState();
      if (!latest.pinnedSymbol && !latest.isPointerInPopup) {
        setHovered(null);
        setPopup(null);
      }
    }, 150);
  }, [setHovered, setPopup]);

  const handlePopupMouseEnter = useCallback(() => {
    if (closeDelayTimerRef.current) {
      clearTimeout(closeDelayTimerRef.current);
      closeDelayTimerRef.current = null;
    }
    setPointerInPopup(true);
  }, [setPointerInPopup]);

  const handlePopupMouseLeave = useCallback(() => {
    setPointerInPopup(false);
    const state = useFlowStore.getState();
    if (state.pinnedSymbol) return;
    if (closeDelayTimerRef.current) clearTimeout(closeDelayTimerRef.current);
    closeDelayTimerRef.current = setTimeout(() => {
      const latest = useFlowStore.getState();
      if (!latest.pinnedSymbol && !latest.isPointerInPopup) {
        setHovered(null);
        setPopup(null);
      }
    }, 150);
  }, [setHovered, setPointerInPopup, setPopup]);

  const handlePinOrToggle = useCallback(
    (symbol: string, anchor: PopupAnchor) => {
      clearTimers();
      const state = useFlowStore.getState();
      if (state.pinnedSymbol === symbol) {
        // Clicking the already-pinned stock again opens its full analysis page
        openStockDetails(symbol);
        return;
      }
      pinStock(symbol, anchor);
    },
    [clearTimers, openStockDetails, pinStock],
  );

  const handleUnlockCheckout = useCallback(() => {
    unpinAll();
    setActivePage('subscription-billing');
  }, [setActivePage, unpinAll]);

  const handleTogglePlanPreview = useCallback(() => {
    updatePlan(isLocked ? 'pro' : 'free', 'monthly');
  }, [isLocked, updatePlan]);

  // Apply interactive filters across Canvas curves, Branch Columns, and Right Signal Cards simultaneously
  const filteredStocks = useMemo(() => {
    const qLower = tickerQuery.trim().toLowerCase();
    const list = allStocks.filter((s) => {
      if (scopeFilter === 'BULLISH' && s.side !== 'bull') return false;
      if (scopeFilter === 'BEARISH' && s.side !== 'bear') return false;
      if (scopeFilter === 'TOP3' && s.rank > 3) return false;
      if (scopeFilter === 'TOP20' && s.rank > 20) return false;
      if (sectorFilter !== 'ALL' && s.sector !== sectorFilter) return false;
      if (s.conviction < minStrength) return false;
      if (s.volumeRatio < minVolRatio) return false;
      if (
        qLower &&
        !s.symbol.toLowerCase().includes(qLower) &&
        !s.companyName.toLowerCase().includes(qLower) &&
        !s.sector.toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });

    const sortFn = (a: Stock, b: Stock) => {
      if (sortBy === 'changePct') return Math.abs(b.changePct) - Math.abs(a.changePct);
      if (sortBy === 'volume') return b.volume - a.volume;
      return a.rank - b.rank;
    };

    return list.sort(sortFn);
  }, [allStocks, scopeFilter, sectorFilter, tickerQuery, minStrength, minVolRatio, sortBy]);

  const filteredBull = useMemo(() => filteredStocks.filter((s) => s.side === 'bull'), [filteredStocks]);
  const filteredBear = useMemo(() => filteredStocks.filter((s) => s.side === 'bear'), [filteredStocks]);

  const top20Bull = useMemo(() => filteredBull.slice(0, 20), [filteredBull]);
  const top20Bear = useMemo(() => filteredBear.slice(0, 20), [filteredBear]);
  const topBullCards = useMemo(() => top20Bull.slice(0, 8), [top20Bull]);
  const topBearCards = useMemo(() => top20Bear.slice(0, 8), [top20Bear]);

  const stockBySymbol = useMemo(() => {
    const m = new Map<string, Stock>();
    for (const s of allStocks) m.set(s.symbol, s);
    return m;
  }, [allStocks]);

  const popupStock = popupSymbol ? stockBySymbol.get(popupSymbol) ?? null : null;

  const showBull = scopeFilter !== 'BEARISH';
  const showBear = scopeFilter !== 'BULLISH';

  const uniqueSectors = useMemo(
    () => Array.from(new Set(allStocks.map((s) => s.sector))).sort(),
    [allStocks],
  );

  return (
    <div
      className="space-y-2"
      data-testid="live-market-flow-page"
      onClick={() => {
        if (pinnedSymbol) unpinAll();
      }}
    >
      {/* Compact Single-Row Institutional Radar Control Toolbar */}
      <div
        className="rounded-lg border border-white/[0.08] bg-[#070C12]/95 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[#E6EDF3]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Scope Segmented Control: All / Bullish / Bearish / Top 3 / Top 20 */}
          <div
            role="tablist"
            aria-label="Filter institutional market flow scope"
            className="flex items-center p-0.5 rounded bg-[#05080D] border border-white/10"
          >
            {(
              [
                { id: 'ALL', label: `All (${allStocks.length})` },
                { id: 'BULLISH', label: 'Bullish' },
                { id: 'BEARISH', label: 'Bearish' },
                { id: 'TOP3', label: 'Top 3' },
                { id: 'TOP20', label: 'Top 20' },
              ] as { id: RadarScopeFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={scopeFilter === tab.id}
                onClick={() => setScopeFilter(tab.id)}
                className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded transition-colors whitespace-nowrap ${
                  scopeFilter === tab.id
                    ? tab.id === 'BULLISH'
                      ? 'bg-[#00E08A]/20 text-[#00E08A]'
                      : tab.id === 'BEARISH'
                        ? 'bg-[#FF2D55]/20 text-[#FF2D55]'
                        : 'bg-[#3B82F6]/25 text-[#E6EDF3]'
                    : 'text-[#9AA4B2] hover:text-[#E6EDF3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Inline Ticker Filter (debounced) */}
          <div className="relative">
            <Search className="w-3 h-3 text-[#9AA4B2] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Filter symbol..."
              aria-label="Filter symbols in institutional flow radar"
              className="h-7 pl-6 pr-2 w-28 sm:w-32 rounded bg-[#05080D] border border-white/10 text-[11px] font-mono text-[#E6EDF3] placeholder:text-[#9AA4B2] focus:outline-none focus:border-[#00E08A]/60"
            />
          </div>

          {/* Sector Filter */}
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            aria-label="Filter by sector"
            className="h-7 px-1.5 rounded bg-[#05080D] border border-white/10 text-[10.5px] font-mono text-[#E6EDF3] focus:outline-none focus:border-[#00E08A]/60"
          >
            <option value="ALL">All Sectors</option>
            {uniqueSectors.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>

          {/* Conviction / Strength Filter */}
          <select
            value={minStrength}
            onChange={(e) => setMinStrength(Number(e.target.value))}
            aria-label="Minimum conviction score"
            className="h-7 px-1.5 rounded bg-[#05080D] border border-white/10 text-[10.5px] font-mono text-[#E6EDF3] focus:outline-none focus:border-[#00E08A]/60"
          >
            <option value={0}>Conv: Any</option>
            <option value={65}>Conv ≥ 65</option>
            <option value={75}>Conv ≥ 75</option>
            <option value={85}>Conv ≥ 85</option>
          </select>

          {/* Volume Ratio Filter */}
          <select
            value={minVolRatio}
            onChange={(e) => setMinVolRatio(Number(e.target.value))}
            aria-label="Minimum volume ratio"
            className="h-7 px-1.5 rounded bg-[#05080D] border border-white/10 text-[10.5px] font-mono text-[#E6EDF3] focus:outline-none focus:border-[#00E08A]/60"
          >
            <option value={0}>Vol: Any</option>
            <option value={1.2}>Vol ≥ 1.2x</option>
            <option value={1.5}>Vol ≥ 1.5x</option>
            <option value={2.0}>Vol ≥ 2.0x</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Timeframe Selector */}
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            aria-label="Select chart timeframe"
            className="h-7 px-1.5 rounded bg-[#05080D] border border-white/10 font-mono text-[10.5px] text-[#00E08A] focus:outline-none"
          >
            {TIMEFRAMES.map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>

          {/* Sort Mode */}
          <div className="inline-flex items-center gap-1 h-7 px-1.5 rounded bg-[#05080D] border border-white/10">
            <ArrowUpDown className="w-3 h-3 text-[#9AA4B2]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as RadarSortMode)}
              aria-label="Sort stocks"
              className="bg-transparent font-mono text-[10.5px] text-[#E6EDF3] focus:outline-none"
            >
              <option value="rank">Rank</option>
              <option value="changePct">% Change</option>
              <option value="volume">Volume</option>
            </select>
          </div>

          {/* Access Tier Preview Toggle bound to user subscription.plan */}
          <button
            type="button"
            data-testid="plan-access-toggle"
            onClick={handleTogglePlanPreview}
            title="Switch between Pro (unlocked) and Free (paywall preview) subscription states"
            className={`h-7 px-2 rounded border font-mono text-[10px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              isLocked
                ? 'border-[#F5B301]/60 bg-[#F5B301]/15 text-[#F5B301]'
                : 'border-[#00E08A]/40 bg-[#00E08A]/10 text-[#00E08A]'
            }`}
          >
            {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{isLocked ? 'FREE' : 'PRO'}</span>
          </button>

          {/* Flow / List Mode Switch */}
          <div className="flex items-center p-0.5 rounded bg-[#05080D] border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('flow')}
              aria-label="Flow radar view"
              className={`p-1 rounded ${viewMode === 'flow' ? 'bg-[#00E08A]/20 text-[#00E08A]' : 'text-[#9AA4B2]'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Ranked table view"
              className={`p-1 rounded ${viewMode === 'list' ? 'bg-[#00E08A]/20 text-[#00E08A]' : 'text-[#9AA4B2]'}`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Refresh */}
          <button
            type="button"
            onClick={() => {
              refreshSnapshot();
              refetch();
            }}
            aria-label="Refresh market snapshot"
            className="h-7 px-2 rounded bg-[#05080D] border border-white/10 hover:border-[#00E08A]/60 text-[#E6EDF3] inline-flex items-center transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
          </button>

          {/* Pause / Resume Live Motion */}
          <button
            type="button"
            onClick={toggleAnimationsPaused}
            aria-label={animationsPaused ? 'Resume live animations' : 'Pause live animations'}
            className={`h-7 px-2 rounded border font-mono text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              animationsPaused
                ? 'border-[#F5B301]/60 bg-[#F5B301]/15 text-[#F5B301]'
                : 'border-[#00E08A]/40 bg-[#00E08A]/10 text-[#00E08A]'
            }`}
          >
            {animationsPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{animationsPaused ? 'Resume' : 'Live'}</span>
          </button>
        </div>
      </div>

      {/* Compact Benchmark Index Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-1.5">
        {(snapshot?.indices ?? []).map((idx) => {
          const up = idx.changePct >= 0;
          return (
            <div
              key={idx.symbol}
              className="rounded-md border border-white/[0.08] bg-[#070C12]/90 px-2.5 py-1 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[9.5px] font-mono text-[#9AA4B2] truncate">{idx.symbol}</div>
                <div className="font-mono text-[11.5px] font-bold text-[#E6EDF3]">
                  {idx.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div
                className={`font-mono text-[10.5px] font-semibold shrink-0 ${
                  up ? 'text-[#00E08A]' : 'text-[#FF2D55]'
                }`}
              >
                {up ? '+' : ''}
                {idx.changePct.toFixed(2)}%
              </div>
            </div>
          );
        })}
      </div>

      {/* MAIN WORKSPACE: INSTITUTIONAL FLOW RADAR OR RANKED TABLE */}
      {viewMode === 'list' ? (
        <div className="rounded-xl border border-white/10 bg-[#070C12] overflow-x-auto pg-scrollbar text-[#E6EDF3]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-[#05080D] text-[#9AA4B2] font-mono text-[10.5px]">
                <th className="text-left py-2.5 px-3">Rank</th>
                <th className="text-left py-2.5 px-3">Symbol</th>
                <th className="text-left py-2.5 px-3">Sector</th>
                <th className="text-right py-2.5 px-3">LTP (₹)</th>
                <th className="text-right py-2.5 px-3">Chg %</th>
                <th className="text-right py-2.5 px-3">Volume</th>
                <th className="text-right py-2.5 px-3">OI Δ</th>
                <th className="text-left py-2.5 px-3">Build-Up</th>
                <th className="text-right py-2.5 px-3">Conv</th>
                <th className="text-right py-2.5 px-3">R:R</th>
                <th className="text-right py-2.5 px-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {[...top20Bull, ...top20Bear].map((s) => {
                const isBull = s.side === 'bull';
                const blur = isLocked ? 'radar-paywall-blur' : '';
                return (
                  <tr
                    key={`${s.side}-${s.symbol}`}
                    onClick={() => openStockDetails(s.symbol)}
                    className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                  >
                    <td className="py-2 px-3 font-mono font-bold">
                      <span className={isBull ? 'text-[#00E08A]' : 'text-[#FF2D55]'}>#{s.rank}</span>
                    </td>
                    <td className="py-2 px-3">
                      <div className={`font-mono font-bold text-[#E6EDF3] ${blur}`}>{s.symbol}</div>
                      <div className={`text-[10px] text-[#9AA4B2] truncate max-w-[160px] ${blur}`}>{s.companyName}</div>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#9AA4B2]">{s.sector}</td>
                    <td className={`py-2 px-3 text-right font-mono font-semibold ${blur}`}>₹{s.ltp.toFixed(2)}</td>
                    <td className={`py-2 px-3 text-right font-mono font-semibold ${isBull ? 'text-[#00E08A]' : 'text-[#FF2D55]'} ${blur}`}>
                      {s.changePct >= 0 ? '+' : ''}
                      {s.changePct.toFixed(2)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-[#9AA4B2]">{formatVolume(s.volume)}</td>
                    <td className={`py-2 px-3 text-right font-mono ${s.oiDelta >= 0 ? 'text-[#00E08A]' : 'text-[#F5B301]'} ${blur}`}>
                      {s.oiDelta >= 0 ? '+' : ''}
                      {s.oiDelta.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 font-mono text-[10.5px]">
                      <span className={isBull ? 'text-[#00E08A]' : 'text-[#FF2D55]'}>
                        {s.buildUp === 'LONG' ? 'LONG BUILD-UP' : 'SHORT BUILD-UP'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold">{s.conviction}</td>
                    <td className={`py-2 px-3 text-right font-mono text-[#F5B301] ${blur}`}>1:{s.rr.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openStockDetails(s.symbol);
                        }}
                        className="font-mono text-[10.5px] text-[#00E08A] hover:underline"
                      >
                        Analyze →
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="relative rounded-xl border border-white/[0.09] radar-surface text-[#E6EDF3] p-2.5 overflow-hidden"
          data-testid="market-flow-canvas"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Subtle noise grain overlay */}
          <div className="pointer-events-none absolute inset-0 radar-noise opacity-50" aria-hidden="true" />

          <div className="relative z-10">
            {/* ZONE A: Thin Breadth Sparkline Strip + Stale-Feed Warning */}
            <BreadthStrip
              bullStocks={filteredBull}
              bearStocks={filteredBear}
              breadth={snapshot?.breadth}
              lastUpdated={snapshot?.health.lastUpdate ?? ''}
              isDemoMode={(snapshot?.health.mode ?? 'DEMO') !== 'LIVE'}
            />

            {isFeedStale && (
              <div className="mb-1.5 px-2.5 py-1 rounded border border-[#F5B301]/40 bg-[#F5B301]/10 font-mono text-[10px] text-[#F5B301] flex items-center justify-between">
                <span>STALE FEED WARNING · Last market tick received at {snapshot?.health.lastUpdate?.slice(11, 19) ?? '--:--:--'}</span>
                <button
                  type="button"
                  onClick={() => {
                    refreshSnapshot();
                    refetch();
                  }}
                  className="underline font-semibold hover:text-white"
                >
                  Reconnect / Refresh
                </button>
              </div>
            )}

            {/* DESKTOP 5-ZONE LAYOUT (>=768px) vs MOBILE (<768px) VERTICAL COLLAPSE (single mounted canvas!) */}
            {!isMobileViewport ? (
              <div className="grid grid-cols-12 xl:grid-cols-[35%_36%_29%] gap-2 items-stretch">
                {/* ZONES B + C (~35%): HTML Canvas 2D Flow Field + Funnel Bracket */}
                <div className="col-span-12 xl:col-span-1 min-w-0">
                  <FlowCanvas
                    bullStocks={showBull ? filteredBull : []}
                    bearStocks={showBear ? filteredBear : []}
                    top20Bull={showBull ? top20Bull : []}
                    top20Bear={showBear ? top20Bear : []}
                    sectorBands={sectorBands}
                    activeSymbol={activeSymbol}
                    activeSector={sectorFilter}
                    onSelectSector={setSectorFilter}
                    onHoverSymbol={handleHoverStart}
                    onPinSymbol={handlePinOrToggle}
                    animationsPaused={animationsPaused}
                  />
                </div>

                {/* ZONE D (~36%): 4 Progressive Branch Columns (Top 20 Bull + Top 20 Bear) */}
                <div className="col-span-7 xl:col-span-1 min-w-0">
                  <BranchColumns
                    top20Bull={top20Bull}
                    top20Bear={top20Bear}
                    showBull={showBull}
                    showBear={showBear}
                    activeSymbol={activeSymbol}
                    isLocked={isLocked}
                    flashedSymbols={flashedSymbols}
                    onHoverStart={handleHoverStart}
                    onHoverEnd={handleHoverEnd}
                    onClickTile={handlePinOrToggle}
                  />
                </div>

                {/* ZONE E (~29%): Right Panel — Stacked Bullish + Bearish Analysis Cards */}
                <div className="col-span-5 xl:col-span-1 min-w-0">
                  <TopCards
                    topBullCards={topBullCards}
                    topBearCards={topBearCards}
                    showBull={showBull}
                    showBear={showBear}
                    activeSymbol={activeSymbol}
                    isLocked={isLocked}
                    flashedSymbols={flashedSymbols}
                    onHoverStart={handleHoverStart}
                    onHoverEnd={handleHoverEnd}
                    onClickCard={handlePinOrToggle}
                    onUnlock={handleUnlockCheckout}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3" data-testid="mobile-flow-stack">
                <FlowCanvas
                  bullStocks={showBull ? filteredBull : []}
                  bearStocks={showBear ? filteredBear : []}
                  top20Bull={showBull ? top20Bull : []}
                  top20Bear={showBear ? top20Bear : []}
                  sectorBands={sectorBands}
                  activeSymbol={activeSymbol}
                  activeSector={sectorFilter}
                  onSelectSector={setSectorFilter}
                  onHoverSymbol={handleHoverStart}
                  onPinSymbol={handlePinOrToggle}
                  animationsPaused={animationsPaused}
                  compactMobile
                />

                <TopCards
                  topBullCards={topBullCards}
                  topBearCards={topBearCards}
                  showBull={showBull}
                  showBear={showBear}
                  activeSymbol={activeSymbol}
                  isLocked={isLocked}
                  flashedSymbols={flashedSymbols}
                  onHoverStart={() => {}}
                  onHoverEnd={() => {}}
                  onClickCard={(sym, anchor) => pinStock(sym, anchor)}
                  onUnlock={handleUnlockCheckout}
                />

                <BranchColumns
                  top20Bull={top20Bull.slice(0, 8)}
                  top20Bear={top20Bear.slice(0, 8)}
                  showBull={showBull}
                  showBear={showBear}
                  activeSymbol={activeSymbol}
                  isLocked={isLocked}
                  flashedSymbols={flashedSymbols}
                  onHoverStart={() => {}}
                  onHoverEnd={() => {}}
                  onClickTile={(sym, anchor) => pinStock(sym, anchor)}
                />
              </div>
            )}

            {/* Required Educational & Derived-Data Footer Disclaimer */}
            <footer className="mt-2.5 pt-2 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#9AA4B2]">
              <span>
                Educational/analytical tool. Not investment advice. Build-up data is derived and may be inaccurate.
              </span>
              <span className="text-[#9AA4B2]/80">
                Hover any branch to trace path · Click to pin · Esc to unpin · Ctrl+K to jump
              </span>
            </footer>
          </div>
        </div>
      )}

      {/* Interactive Futuristic Hover / Pinned Detail Popup (Reference Image 2) */}
      <DetailPopup
        stock={popupStock}
        anchor={popupAnchor}
        isPinned={Boolean(pinnedSymbol && popupStock && pinnedSymbol === popupStock.symbol)}
        isLocked={isLocked}
        initialTimeframe={timeframe}
        onMouseEnter={handlePopupMouseEnter}
        onMouseLeave={handlePopupMouseLeave}
        onClose={unpinAll}
        onOpenFullAnalysis={(sym) => {
          unpinAll();
          openStockDetails(sym);
        }}
        onUnlock={handleUnlockCheckout}
      />
    </div>
  );
};
