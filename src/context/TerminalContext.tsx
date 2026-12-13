import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import type { Exchange, MarketQuote, MarketSnapshotPayload, Timeframe } from '../engine/types.ts';
import type { PageId } from '../navigation.ts';

export interface WatchlistRecord {
  id: number;
  symbol: string;
  exchange: string;
  notes: string;
  createdAt?: string;
}

export interface AlertRecord {
  id: number;
  symbol: string;
  conditionType: string;
  threshold: number;
  timeframe: string;
  channel: string;
  active: boolean;
  note: string;
  createdAt?: string;
}

export interface JournalRecord {
  id: number;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number | null;
  stopLoss: number;
  targetPrice: number;
  quantity: number;
  strategy: string;
  notes: string;
  pnl: number;
  status: 'OPEN' | 'CLOSED';
  tradeDate: string;
}

export interface SavedScanRecord {
  id: number;
  name: string;
  scannerType: string;
  filtersJson: string;
  createdAt?: string;
}

export interface NotificationRecord {
  id: number;
  title: string;
  message: string;
  severity: 'info' | 'bullish' | 'bearish' | 'warning';
  symbol?: string | null;
  read: boolean;
  createdAt: string;
}

export interface SubscriptionRecord {
  plan: 'free' | 'basic' | 'pro' | 'premium';
  billingCycle: 'monthly' | 'annual';
  status: string;
  amountInr: number;
  renewalDate: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const DEFAULT_WATCHLIST: WatchlistRecord[] = [
  { id: 1, symbol: 'RELIANCE', exchange: 'NSE', notes: 'Fresh 15m bullish order block above S1' },
  { id: 2, symbol: 'ICICIBANK', exchange: 'NSE', notes: 'Strong long build-up + BOS' },
  { id: 3, symbol: 'BEL', exchange: 'NSE', notes: 'Defence momentum leader' },
  { id: 4, symbol: 'ASIANPAINT', exchange: 'NSE', notes: 'Watching supply zone rejection' },
  { id: 5, symbol: 'TATAMOTORS', exchange: 'NSE', notes: 'Short build-up below VWAP' },
];

const DEFAULT_ALERTS: AlertRecord[] = [
  { id: 1, symbol: 'RELIANCE', conditionType: 'PRICE_ABOVE', threshold: 1330, timeframe: '15m', channel: 'IN_APP', active: true, note: 'Breakout above R1' },
  { id: 2, symbol: 'HDFCBANK', conditionType: 'OI_CHANGE', threshold: 6.5, timeframe: '15m', channel: 'IN_APP', active: true, note: 'Long build-up acceleration' },
  { id: 3, symbol: 'TRENT', conditionType: 'ORDER_BLOCK', threshold: 6750, timeframe: '5m', channel: 'IN_APP', active: true, note: 'Supply zone retest' },
];

const DEFAULT_JOURNAL: JournalRecord[] = [
  {
    id: 1,
    symbol: 'ICICIBANK',
    direction: 'LONG',
    entryPrice: 1312,
    exitPrice: 1344,
    stopLoss: 1298,
    targetPrice: 1346,
    quantity: 120,
    strategy: 'Order Block Retest + Long Build-Up',
    notes: 'Clean 15m BOS confirmed by +4.8% futures OI surge.',
    pnl: 3840,
    status: 'CLOSED',
    tradeDate: '2026-12-10',
  },
  {
    id: 2,
    symbol: 'BEL',
    direction: 'LONG',
    entryPrice: 308.5,
    exitPrice: 322.0,
    stopLoss: 303.0,
    targetPrice: 322.5,
    quantity: 400,
    strategy: 'Demand Zone Breakout',
    notes: 'High relative strength vs NIFTY 50, volume 2.1x average.',
    pnl: 5400,
    status: 'CLOSED',
    tradeDate: '2026-12-11',
  },
  {
    id: 3,
    symbol: 'ASIANPAINT',
    direction: 'SHORT',
    entryPrice: 2510,
    exitPrice: 2452,
    stopLoss: 2536,
    targetPrice: 2450,
    quantity: 60,
    strategy: 'BSL Sweep + Bearish CHoCH',
    notes: 'Equal highs swept at open followed by heavy short build-up.',
    pnl: 3480,
    status: 'CLOSED',
    tradeDate: '2026-12-11',
  },
  {
    id: 4,
    symbol: 'WIPRO',
    direction: 'LONG',
    entryPrice: 298,
    exitPrice: 292.5,
    stopLoss: 292.5,
    targetPrice: 309,
    quantity: 300,
    strategy: 'VWAP Reclaim',
    notes: 'Stopped out on IT sector fade; respected hard stop.',
    pnl: -1650,
    status: 'CLOSED',
    tradeDate: '2026-12-12',
  },
];

const DEFAULT_SAVED_SCANS: SavedScanRecord[] = [
  { id: 1, name: 'High RS Long Build-Up (F&O)', scannerType: 'bullish-scanner', filtersJson: JSON.stringify({ minStrength: 70, buildup: 'LONG_BUILDUP' }) },
  { id: 2, name: 'Fresh 15m Demand Order Blocks', scannerType: 'order-block-scanner', filtersJson: JSON.stringify({ timeframe: '15m', status: 'FRESH', type: 'BULLISH' }) },
  { id: 3, name: 'Bearish Short Build-Up Breakdowns', scannerType: 'bearish-scanner', filtersJson: JSON.stringify({ minStrength: 65, buildup: 'SHORT_BUILDUP' }) },
];

const DEFAULT_NOTIFICATIONS: NotificationRecord[] = [
  { id: 1, title: 'Demo Market Stream Connected', message: 'Seeded NSE/BSE WebSocket feed active. Switch to an authorized provider in server settings for live quotes.', severity: 'info', symbol: null, read: false, createdAt: new Date().toISOString() },
  { id: 2, title: 'Fresh Bullish Order Block — BEL', message: '15m displacement impulse detected with 2.3x average volume.', severity: 'bullish', symbol: 'BEL', read: false, createdAt: new Date().toISOString() },
  { id: 3, title: 'Short Build-Up Alert — TRENT', message: 'Price down >2.5% accompanied by rising futures Open Interest.', severity: 'bearish', symbol: 'TRENT', read: false, createdAt: new Date().toISOString() },
];

interface TerminalContextValue {
  // Navigation & UI
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedSymbol: string;
  openStockDetails: (symbol: string) => void;
  drawerSymbol: string | null;
  openStockDrawer: (symbol: string) => void;
  closeStockDrawer: () => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (v: boolean) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;

  // Market data & WebSocket
  exchange: Exchange;
  setExchange: (ex: Exchange) => void;
  timeframe: Timeframe;
  setTimeframe: (tf: Timeframe) => void;
  snapshot: MarketSnapshotPayload | null;
  wsConnected: boolean;
  wsReconnectAttempt: number;
  animationsPaused: boolean;
  toggleAnimationsPaused: () => void;
  refreshSnapshot: () => Promise<void>;
  getQuote: (symbol: string) => MarketQuote | undefined;

  // Auth & Role
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  isAdmin: boolean;
  userRole: 'user' | 'admin';
  displayName: string;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;

  // Personal trading data (PostgreSQL when signed in, local demo store when guest)
  watchlist: WatchlistRecord[];
  isWatched: (symbol: string) => boolean;
  toggleWatchlist: (symbol: string, notes?: string) => Promise<void>;
  alerts: AlertRecord[];
  addAlert: (input: Omit<AlertRecord, 'id' | 'active' | 'createdAt'>) => Promise<void>;
  toggleAlert: (id: number, active: boolean) => Promise<void>;
  removeAlert: (id: number) => Promise<void>;
  journal: JournalRecord[];
  addJournalEntry: (input: Omit<JournalRecord, 'id' | 'pnl'>) => Promise<void>;
  removeJournalEntry: (id: number) => Promise<void>;
  savedScans: SavedScanRecord[];
  addSavedScan: (name: string, scannerType: string, filters: Record<string, unknown>) => Promise<void>;
  removeSavedScan: (id: number) => Promise<void>;
  subscription: SubscriptionRecord;
  updatePlan: (plan: SubscriptionRecord['plan'], billingCycle: SubscriptionRecord['billingCycle']) => Promise<void>;
  notifications: NotificationRecord[];
  markNotificationsRead: () => Promise<void>;
  updateProfile: (displayName: string, prefs: Record<string, unknown>) => Promise<void>;

  // Toasts
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
}

const TerminalContext = createContext<TerminalContextValue | null>(null);

export const TerminalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<PageId>('live-market-flow');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('RELIANCE');
  const [drawerSymbol, setDrawerSymbol] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [exchange, setExchangeState] = useState<Exchange>('NSE');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [snapshot, setSnapshot] = useState<MarketSnapshotPayload | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsReconnectAttempt, setWsReconnectAttempt] = useState(0);
  const [animationsPaused, setAnimationsPaused] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [userRole, setUserRole] = useState<'user' | 'admin'>('admin'); // Admin preview unlocked for terminal owner, verified server-side on API
  const [displayName, setDisplayName] = useState<string>('Quantitative Desk');

  const [watchlist, setWatchlist] = useState<WatchlistRecord[]>(DEFAULT_WATCHLIST);
  const [alerts, setAlerts] = useState<AlertRecord[]>(DEFAULT_ALERTS);
  const [journal, setJournal] = useState<JournalRecord[]>(DEFAULT_JOURNAL);
  const [savedScans, setSavedScans] = useState<SavedScanRecord[]>(DEFAULT_SAVED_SCANS);
  const [notifications, setNotifications] = useState<NotificationRecord[]>(DEFAULT_NOTIFICATIONS);
  const [subscription, setSubscription] = useState<SubscriptionRecord>({
    plan: 'pro',
    billingCycle: 'monthly',
    status: 'sandbox_trial',
    amountInr: 2499,
    renewalDate: '2027-01-12',
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const exchangeRef = useRef<Exchange>(exchange);
  exchangeRef.current = exchange;

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Theme sync with <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  // Global Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setHelpOpen(false);
        setDrawerSymbol(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initial REST snapshot fetch
  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/api/market/snapshot?exchange=${exchangeRef.current}`);
      if (!res.ok) return;
      const data: MarketSnapshotPayload = await res.json();
      setSnapshot(data);
    } catch {
      // Handled gracefully by WebSocket reconnect
    }
  }, []);

  useEffect(() => {
    refreshSnapshot();
  }, [refreshSnapshot]);

  // Real-time WebSocket connection with exponential backoff & heartbeat
  useEffect(() => {
    let closed = false;
    let attempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsConnected(true);
        setWsReconnectAttempt(0);
        ws.send(JSON.stringify({ type: 'subscribe', exchange: exchangeRef.current }));
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if ((msg.type === 'snapshot' || msg.type === 'tick') && msg.payload) {
            setSnapshot(msg.payload);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) clearInterval(pingTimer);
        if (!closed) {
          attempt++;
          setWsReconnectAttempt(attempt);
          const delay = Math.min(12000, 1000 * Math.pow(1.6, Math.min(attempt, 6)));
          reconnectTimer = setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      wsRef.current?.close();
    };
  }, []);

  const setExchange = useCallback(
    (ex: Exchange) => {
      setExchangeState(ex);
      exchangeRef.current = ex;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'subscribe', exchange: ex }));
      } else {
        refreshSnapshot();
      }
      pushToast(`Switched active feed to ${ex} (DEMO MODE)`, 'info');
    },
    [pushToast, refreshSnapshot],
  );

  const toggleAnimationsPaused = useCallback(() => {
    setAnimationsPaused((prev) => {
      const next = !prev;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'pause', paused: next }));
      }
      pushToast(next ? 'Live flow animations & tick stream paused' : 'Live flow animations & tick stream resumed', 'info');
      return next;
    });
  }, [pushToast]);

  // Firebase Auth listener + PostgreSQL account sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthLoading(false);
      if (!user) return;
      try {
        const res = await authFetch('/api/user/me');
        if (!res.ok) return;
        const data = await res.json();
        if (data.user) {
          setDisplayName(data.user.displayName || user.displayName || 'Trader');
          setUserRole(data.user.role === 'admin' ? 'admin' : 'user');
        }
        if (Array.isArray(data.watchlist) && data.watchlist.length > 0) setWatchlist(data.watchlist);
        if (Array.isArray(data.alerts) && data.alerts.length > 0) setAlerts(data.alerts);
        if (Array.isArray(data.journal) && data.journal.length > 0) setJournal(data.journal);
        if (Array.isArray(data.savedScans) && data.savedScans.length > 0) setSavedScans(data.savedScans);
        if (data.subscription) setSubscription(data.subscription);
        if (Array.isArray(data.notifications) && data.notifications.length > 0) setNotifications(data.notifications);
      } catch {
        // Keep local defaults if backend sync is unavailable
      }
    });
    return () => unsub();
  }, []);

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      pushToast('Signed in with Google — synced to Cloud SQL', 'success');
    } catch {
      pushToast('Sign-in was canceled or blocked by popup settings', 'error');
    }
  }, [pushToast]);

  const signOutUser = useCallback(async () => {
    try {
      await logOut();
      pushToast('Signed out cleanly', 'info');
    } catch {
      pushToast('Unable to sign out right now', 'error');
    }
  }, [pushToast]);

  const openStockDetails = useCallback((symbol: string) => {
    setSelectedSymbol(symbol.toUpperCase());
    setDrawerSymbol(null);
    setActivePage('stock-details');
    setMobileMenuOpen(false);
  }, []);

  const openStockDrawer = useCallback((symbol: string) => {
    setDrawerSymbol(symbol.toUpperCase());
  }, []);

  const closeStockDrawer = useCallback(() => {
    setDrawerSymbol(null);
  }, []);

  const quoteMap = useMemo(() => {
    const m = new Map<string, MarketQuote>();
    for (const q of snapshot?.quotes ?? []) {
      m.set(q.symbol, q);
    }
    return m;
  }, [snapshot]);

  const getQuote = useCallback((symbol: string) => quoteMap.get(symbol.toUpperCase()), [quoteMap]);

  const isWatched = useCallback(
    (symbol: string) => watchlist.some((w) => w.symbol === symbol.toUpperCase()),
    [watchlist],
  );

  const toggleWatchlist = useCallback(
    async (symbol: string, notes = '') => {
      const sym = symbol.toUpperCase();
      const exists = watchlist.some((w) => w.symbol === sym);
      if (exists) {
        setWatchlist((prev) => prev.filter((w) => w.symbol !== sym));
        pushToast(`Removed ${sym} from Watchlist`, 'info');
        if (firebaseUser) {
          try {
            await authFetch(`/api/user/watchlist/${encodeURIComponent(sym)}`, { method: 'DELETE' });
          } catch {
            // ignore
          }
        }
      } else {
        const temp: WatchlistRecord = { id: Date.now(), symbol: sym, exchange: exchangeRef.current, notes };
        setWatchlist((prev) => [temp, ...prev]);
        pushToast(`Added ${sym} to Watchlist`, 'success');
        if (firebaseUser) {
          try {
            const res = await authFetch('/api/user/watchlist', {
              method: 'POST',
              body: JSON.stringify({ symbol: sym, exchange: exchangeRef.current, notes }),
            });
            if (res.ok) {
              const data = await res.json();
              if (data.item) {
                setWatchlist((prev) => [data.item, ...prev.filter((w) => w.symbol !== sym)]);
              }
            }
          } catch {
            // ignore
          }
        }
      }
    },
    [firebaseUser, pushToast, watchlist],
  );

  const addAlert = useCallback(
    async (input: Omit<AlertRecord, 'id' | 'active' | 'createdAt'>) => {
      const temp: AlertRecord = {
        ...input,
        symbol: input.symbol.toUpperCase(),
        id: Date.now(),
        active: true,
        createdAt: new Date().toISOString(),
      };
      setAlerts((prev) => [temp, ...prev]);
      setNotifications((prev) => [
        {
          id: Date.now(),
          title: `Alert Armed — ${temp.symbol}`,
          message: `${temp.conditionType.replace('_', ' ')} @ ${temp.threshold} (${temp.timeframe})`,
          severity: 'info',
          symbol: temp.symbol,
          read: false,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      pushToast(`Alert created for ${temp.symbol}`, 'success');

      if (firebaseUser) {
        try {
          const res = await authFetch('/api/user/alerts', { method: 'POST', body: JSON.stringify(input) });
          if (res.ok) {
            const data = await res.json();
            if (data.alert) {
              setAlerts((prev) => [data.alert, ...prev.filter((a) => a.id !== temp.id)]);
            }
          }
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const toggleAlert = useCallback(
    async (id: number, active: boolean) => {
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, active } : a)));
      if (firebaseUser) {
        try {
          await authFetch(`/api/user/alerts/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) });
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser],
  );

  const removeAlert = useCallback(
    async (id: number) => {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      pushToast('Alert deleted', 'info');
      if (firebaseUser) {
        try {
          await authFetch(`/api/user/alerts/${id}`, { method: 'DELETE' });
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const addJournalEntry = useCallback(
    async (input: Omit<JournalRecord, 'id' | 'pnl'>) => {
      const pnl =
        input.exitPrice !== null
          ? Number(
              ((input.direction === 'LONG' ? input.exitPrice - input.entryPrice : input.entryPrice - input.exitPrice) *
                input.quantity).toFixed(2),
            )
          : 0;
      const temp: JournalRecord = {
        ...input,
        symbol: input.symbol.toUpperCase(),
        id: Date.now(),
        pnl,
      };
      setJournal((prev) => [temp, ...prev]);
      pushToast(`Logged ${temp.direction} trade for ${temp.symbol}`, 'success');

      if (firebaseUser) {
        try {
          const res = await authFetch('/api/user/journal', { method: 'POST', body: JSON.stringify(input) });
          if (res.ok) {
            const data = await res.json();
            if (data.entry) {
              setJournal((prev) => [data.entry, ...prev.filter((j) => j.id !== temp.id)]);
            }
          }
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const removeJournalEntry = useCallback(
    async (id: number) => {
      setJournal((prev) => prev.filter((j) => j.id !== id));
      pushToast('Trade entry deleted', 'info');
      if (firebaseUser) {
        try {
          await authFetch(`/api/user/journal/${id}`, { method: 'DELETE' });
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const addSavedScan = useCallback(
    async (name: string, scannerType: string, filters: Record<string, unknown>) => {
      const temp: SavedScanRecord = {
        id: Date.now(),
        name,
        scannerType,
        filtersJson: JSON.stringify(filters),
        createdAt: new Date().toISOString(),
      };
      setSavedScans((prev) => [temp, ...prev]);
      pushToast(`Saved scan "${name}"`, 'success');
      if (firebaseUser) {
        try {
          const res = await authFetch('/api/user/saved-scans', {
            method: 'POST',
            body: JSON.stringify({ name, scannerType, filters }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.scan) {
              setSavedScans((prev) => [data.scan, ...prev.filter((s) => s.id !== temp.id)]);
            }
          }
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const removeSavedScan = useCallback(
    async (id: number) => {
      setSavedScans((prev) => prev.filter((s) => s.id !== id));
      pushToast('Saved scan removed', 'info');
      if (firebaseUser) {
        try {
          await authFetch(`/api/user/saved-scans/${id}`, { method: 'DELETE' });
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const updatePlan = useCallback(
    async (plan: SubscriptionRecord['plan'], billingCycle: SubscriptionRecord['billingCycle']) => {
      const prices: Record<SubscriptionRecord['plan'], { monthly: number; annual: number }> = {
        free: { monthly: 0, annual: 0 },
        basic: { monthly: 999, annual: 9590 },
        pro: { monthly: 2499, annual: 23990 },
        premium: { monthly: 4999, annual: 47990 },
      };
      const renewal = new Date();
      renewal.setDate(renewal.getDate() + (billingCycle === 'annual' ? 365 : 30));
      const nextSub: SubscriptionRecord = {
        plan,
        billingCycle,
        status: plan === 'free' ? 'active' : 'sandbox_trial',
        amountInr: prices[plan][billingCycle],
        renewalDate: renewal.toISOString().slice(0, 10),
      };
      setSubscription(nextSub);
      pushToast(`Updated to ${plan.toUpperCase()} (${billingCycle}) in sandbox billing`, 'success');
      if (firebaseUser) {
        try {
          await authFetch('/api/user/subscription', { method: 'POST', body: JSON.stringify({ plan, billingCycle }) });
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const markNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (firebaseUser) {
      try {
        await authFetch('/api/user/notifications/read-all', { method: 'POST' });
      } catch {
        // ignore
      }
    }
  }, [firebaseUser]);

  const updateProfile = useCallback(
    async (nextName: string, prefs: Record<string, unknown>) => {
      setDisplayName(nextName);
      pushToast('Profile & terminal preferences saved', 'success');
      if (firebaseUser) {
        try {
          await authFetch('/api/user/preferences', {
            method: 'PUT',
            body: JSON.stringify({ displayName: nextName, preferences: prefs }),
          });
        } catch {
          // ignore
        }
      }
    },
    [firebaseUser, pushToast],
  );

  const isAdmin = userRole === 'admin';

  const value: TerminalContextValue = {
    activePage,
    setActivePage,
    selectedSymbol,
    openStockDetails,
    drawerSymbol,
    openStockDrawer,
    closeStockDrawer,
    commandOpen,
    setCommandOpen,
    helpOpen,
    setHelpOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    theme,
    toggleTheme,
    exchange,
    setExchange,
    timeframe,
    setTimeframe,
    snapshot,
    wsConnected,
    wsReconnectAttempt,
    animationsPaused,
    toggleAnimationsPaused,
    refreshSnapshot,
    getQuote,
    firebaseUser,
    authLoading,
    isAdmin,
    userRole,
    displayName,
    signIn,
    signOutUser,
    watchlist,
    isWatched,
    toggleWatchlist,
    alerts,
    addAlert,
    toggleAlert,
    removeAlert,
    journal,
    addJournalEntry,
    removeJournalEntry,
    savedScans,
    addSavedScan,
    removeSavedScan,
    subscription,
    updatePlan,
    notifications,
    markNotificationsRead,
    updateProfile,
    toasts,
    pushToast,
    dismissToast,
  };

  return <TerminalContext.Provider value={value}>{children}</TerminalContext.Provider>;
};

export function useTerminal() {
  const ctx = useContext(TerminalContext);
  if (!ctx) throw new Error('useTerminal must be used inside TerminalProvider');
  return ctx;
}
