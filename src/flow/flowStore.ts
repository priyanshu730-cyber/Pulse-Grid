import { create } from 'zustand';
import type { PopupAnchor, RadarScopeFilter, RadarSortMode } from './types.ts';

interface FlowStoreState {
  hoveredSymbol: string | null;
  pinnedSymbol: string | null;
  popupSymbol: string | null;
  popupAnchor: PopupAnchor | null;
  isPointerInPopup: boolean;

  // Filters & controls
  scopeFilter: RadarScopeFilter;
  sectorFilter: string;
  tickerQuery: string;
  minStrength: number;
  minVolRatio: number;
  sortBy: RadarSortMode;
  viewMode: 'flow' | 'list';

  // Live build-up flip flash map: symbol -> side ('bull' | 'bear')
  flashedSymbols: Record<string, 'bull' | 'bear'>;

  // Actions
  setHovered: (symbol: string | null, anchor?: PopupAnchor | null) => void;
  setPopup: (symbol: string | null, anchor?: PopupAnchor | null) => void;
  setPointerInPopup: (inside: boolean) => void;
  pinStock: (symbol: string | null, anchor?: PopupAnchor | null) => void;
  unpinAll: () => void;

  setScopeFilter: (scope: RadarScopeFilter) => void;
  setSectorFilter: (sector: string) => void;
  setTickerQuery: (q: string) => void;
  setMinStrength: (n: number) => void;
  setMinVolRatio: (n: number) => void;
  setSortBy: (s: RadarSortMode) => void;
  setViewMode: (m: 'flow' | 'list') => void;

  triggerFlashes: (flips: Record<string, 'bull' | 'bear'>) => void;
  clearFlashes: () => void;
}

export const useFlowStore = create<FlowStoreState>((set) => ({
  hoveredSymbol: null,
  pinnedSymbol: null,
  popupSymbol: null,
  popupAnchor: null,
  isPointerInPopup: false,

  scopeFilter: 'ALL',
  sectorFilter: 'ALL',
  tickerQuery: '',
  minStrength: 0,
  minVolRatio: 0,
  sortBy: 'rank',
  viewMode: 'flow',

  flashedSymbols: {},

  setHovered: (symbol, anchor) =>
    set((state) => ({
      hoveredSymbol: symbol,
      popupAnchor: anchor !== undefined ? anchor : state.popupAnchor,
    })),

  setPopup: (symbol, anchor) =>
    set((state) => ({
      popupSymbol: symbol,
      popupAnchor: anchor !== undefined ? anchor : state.popupAnchor,
    })),

  setPointerInPopup: (inside) => set({ isPointerInPopup: inside }),

  pinStock: (symbol, anchor) =>
    set({
      pinnedSymbol: symbol,
      hoveredSymbol: symbol,
      popupSymbol: symbol,
      popupAnchor: anchor ?? { x: Math.round(window.innerWidth * 0.44), y: Math.round(window.innerHeight * 0.44) },
    }),

  unpinAll: () =>
    set({
      pinnedSymbol: null,
      hoveredSymbol: null,
      popupSymbol: null,
      isPointerInPopup: false,
    }),

  setScopeFilter: (scopeFilter) => set({ scopeFilter }),
  setSectorFilter: (sectorFilter) => set({ sectorFilter }),
  setTickerQuery: (tickerQuery) => set({ tickerQuery }),
  setMinStrength: (minStrength) => set({ minStrength }),
  setMinVolRatio: (minVolRatio) => set({ minVolRatio }),
  setSortBy: (sortBy) => set({ sortBy }),
  setViewMode: (viewMode) => set({ viewMode }),

  triggerFlashes: (flips) => set({ flashedSymbols: flips }),
  clearFlashes: () => set({ flashedSymbols: {} }),
}));
