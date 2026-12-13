import { useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTerminal } from '../context/TerminalContext.tsx';
import type { MarketSnapshotPayload, OhlcCandle, Timeframe } from '../engine/types.ts';
import { adaptSnapshotToRadarStocks, detectBuildupFlips } from './adapter.ts';
import { useFlowStore } from './flowStore.ts';
import type { RadarCandle, Stock } from './types.ts';

/**
 * Combines real-time WebSocket snapshot updates from TerminalContext with
 * TanStack Query 5-second fallback polling so radar lines and cards stay fresh
 * whether WebSocket or REST polling is active.
 */
export function useFlowRadarData() {
  const { snapshot, exchange, timeframe, animationsPaused } = useTerminal();
  const triggerFlashes = useFlowStore((s) => s.triggerFlashes);
  const clearFlashes = useFlowStore((s) => s.clearFlashes);
  const prevBuildUpRef = useRef<Map<string, 'LONG' | 'SHORT'>>(new Map());

  const { data: polledSnapshot, isLoading, refetch } = useQuery<MarketSnapshotPayload>({
    queryKey: ['flow-radar-snapshot', exchange],
    queryFn: async () => {
      const res = await fetch(`/api/market/snapshot?exchange=${exchange}`);
      if (!res.ok) throw new Error('Snapshot fetch failed');
      return res.json();
    },
    refetchInterval: animationsPaused ? false : 5000,
    staleTime: 4000,
    retry: 1,
  });

  // Prefer the fresher of WebSocket snapshot vs TanStack Query snapshot
  const activeSnapshot = useMemo(() => {
    if (!snapshot) return polledSnapshot ?? null;
    if (!polledSnapshot) return snapshot;
    return snapshot.health.tickCount >= polledSnapshot.health.tickCount ? snapshot : polledSnapshot;
  }, [snapshot, polledSnapshot]);

  const adapted = useMemo(
    () => adaptSnapshotToRadarStocks(activeSnapshot, 200, timeframe),
    [activeSnapshot, timeframe],
  );

  // Detect LONG <-> SHORT build-up flips and trigger 1-shot border flash
  useEffect(() => {
    const flips = detectBuildupFlips(prevBuildUpRef.current, adapted.allStocks);
    const nextMap = new Map<string, 'LONG' | 'SHORT'>();
    for (const s of adapted.allStocks) {
      nextMap.set(s.symbol, s.buildUp);
    }
    prevBuildUpRef.current = nextMap;

    if (Object.keys(flips).length > 0) {
      triggerFlashes(flips);
      const timer = setTimeout(() => clearFlashes(), 950);
      return () => clearTimeout(timer);
    }
  }, [adapted.allStocks, triggerFlashes, clearFlashes]);

  return {
    ...adapted,
    snapshot: activeSnapshot,
    isLoading: isLoading && !activeSnapshot,
    refetch,
  };
}

/**
 * Fetches full historical candles for the hovered/pinned stock inside DetailPopup
 * for the selected timeframe (1m..1D) via TanStack Query, falling back gracefully
 * to the stock's adapted candles when a supplemental NSE symbol is hovered.
 */
export function usePopupStockCandles(stock: Stock | null, timeframe: Timeframe) {
  return useQuery<RadarCandle[]>({
    queryKey: ['flow-popup-candles', stock?.symbol, timeframe],
    enabled: Boolean(stock),
    staleTime: 10_000,
    queryFn: async () => {
      if (!stock) return [];
      if (!stock.isBackendLive) {
        return stock.candles;
      }
      try {
        const res = await fetch(`/api/market/stock/${encodeURIComponent(stock.symbol)}?timeframe=${timeframe}`);
        if (!res.ok) return stock.candles;
        const data = await res.json();
        const raw: OhlcCandle[] = data.candles ?? [];
        if (raw.length === 0) return stock.candles;
        return raw.slice(-60).map((c) => ({
          t: c.time,
          o: c.open,
          h: c.high,
          l: c.low,
          c: c.close,
          v: c.volume,
        }));
      } catch {
        return stock.candles;
      }
    },
  });
}
