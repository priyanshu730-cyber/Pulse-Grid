# PULSEGRID — Institutional Flow Radar UI Adapter Guide

## Folder Structure & Component List

```
src/flow/
├── types.ts                      # Exact Stock data contract + FlowCurveGeometry types
├── adapter.ts                    # Typed backend -> Stock adapter, 200-stock NSE wave generator, d3-shape & d3-quadtree index
├── adapter.test.ts               # Deterministic node:test unit tests for ranking, geometry & quadtree hit-testing
├── flowStore.ts                  # Zustand store for hover, pin, popup anchor, filters & build-up flip flashes
├── useFlowData.ts                # TanStack Query + WebSocket synchronized data hook
└── components/
    ├── BreadthStrip.tsx          # Zone A: Thin market breadth histogram (red -> flare -> green) + BULLISH/BEARISH labels
    ├── FlowCanvas.tsx            # Zone B+C: DPR-aware Canvas 2D flow field, blue sector boundary lines, zero line & quadtree hit-test
    ├── FunnelBracket.tsx         # Zone C: HUD funnel corner markers overlay
    ├── BranchColumns.tsx         # Zone D: 4 progressive HUD columns (Top 20 Bull + Top 20 Bear) + glowing bezier connectors
    ├── StockTile.tsx             # Memoized glassmorphism tile (Col 1–4) with 4-dot build-up tag & volume-profile POC bar
    ├── TopCards.tsx              # Zone E: Top 3 Bullish + Top 3 Bearish stacked glassmorphism cards with Framer layout slides
    ├── DetailPopup.tsx           # Hover/pinned 420px glass popup (desktop) / bottom sheet (mobile) with Lightweight Charts OB/S1/R1 chart
    └── PaywallOverlay.tsx        # Centered "ACCESS LOCKED" dark pill overlay gated on user subscription plan
```

## Plugging In Real NSE / Broker Market Data

All UI components consume the single typed `Stock` contract defined in `src/flow/types.ts`:

```ts
export type Stock = {
  symbol: string;
  sector: string;
  ltp: number;
  changePct: number;
  rank: number;
  conviction: number;
  oi: number;
  oiDelta: number;
  vwap: number;
  side: 'bull' | 'bear';
  buildUp: 'LONG' | 'SHORT';
  ob: { low: number; high: number };
  zone: { low: number; high: number };
  s1: number;
  s2?: number;
  r1: number;
  r2?: number;
  riskPct: number;
  rr: number;
  candles: { t: number; o: number; h: number; l: number; c: number }[];
  volumeProfile: { price: number; vol: number }[];
};
```

### Steps to Connect Your Live Provider
1. **Backend WebSocket / REST**: Keep your existing `/api/market/snapshot`, `/api/market/stocks/:symbol`, and `/ws` endpoints returning `MarketSnapshotPayload`. `useFlowRadarData()` in `src/flow/useFlowData.ts` automatically syncs incoming WebSocket ticks and runs a 5-second TanStack Query fallback poll.
2. **Custom Adapter Mapping**: If your broker returns a different schema (e.g., Kite Connect, Upstox, Dhan, or Fyers), map your incoming payloads inside `adaptQuoteToStock()` in `src/flow/adapter.ts`.
3. **Standalone Mode**: Passing `null` to `adaptSnapshotToRadarStocks(null, 200)` runs the deterministic 200-stock NSE mock generator without requiring a backend.
4. **Paywall Gating**: Controlled via `subscription.plan === 'free'` from `TerminalContext`. Paid plans (`basic`, `pro`, `premium`) automatically unlock all symbols, prices, trade levels, and chart overlays.
