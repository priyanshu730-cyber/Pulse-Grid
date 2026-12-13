import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookA,
  Check,
  CreditCard,
  GraduationCap,
  HelpCircle,
  LogIn,
  LogOut,
  Pause,
  Play,
  Radio,
  Search,
  Server,
  Settings,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { PageId } from '../navigation.ts';

const GLOSSARY_TERMS = [
  { term: 'Long Build-Up', category: 'Derivatives', def: 'Futures price rises alongside rising Open Interest (OI), indicating fresh long positions entering the contract.' },
  { term: 'Short Build-Up', category: 'Derivatives', def: 'Futures price falls while Open Interest increases, reflecting aggressive fresh short positioning.' },
  { term: 'Short Covering', category: 'Derivatives', def: 'Price rises while Open Interest declines as existing short sellers close positions.' },
  { term: 'Long Unwinding', category: 'Derivatives', def: 'Price falls while Open Interest declines as existing long holders exit positions.' },
  { term: 'Order Block (OB)', category: 'Price Action', def: 'The final opposing candle preceding a high-displacement, volume-confirmed impulse candle. Used analytically as a potential demand/supply zone—not proof of institutional orders.' },
  { term: 'Break of Structure (BOS)', category: 'Structure', def: 'A candle close beyond the previous trend-aligned swing high (uptrend) or swing low (downtrend), confirming trend continuation.' },
  { term: 'Change of Character (CHoCH)', category: 'Structure', def: 'The first counter-trend candle close breaking the most recent opposing swing pivot, signaling a potential structural shift.' },
  { term: 'Buy-Side Liquidity (BSL)', category: 'Liquidity', def: 'Estimated stop-loss clusters resting above prominent swing highs or equal highs (EQH).' },
  { term: 'Sell-Side Liquidity (SSL)', category: 'Liquidity', def: 'Estimated stop-loss clusters resting below prominent swing lows or equal lows (EQL).' },
  { term: 'Max Pain', category: 'Options', def: 'The option strike price at which option writers face the lowest aggregate payout at expiry.' },
  { term: 'Put-Call Ratio (PCR)', category: 'Options', def: 'Total Put Open Interest divided by Total Call Open Interest across active strikes.' },
  { term: 'VWAP', category: 'Indicators', def: 'Volume Weighted Average Price — cumulative intraday benchmark weighted by traded volume.' },
];

const PLANS = [
  {
    id: 'free' as const,
    name: 'Free',
    audience: 'For learners & observers',
    monthly: 0,
    annual: 0,
    features: ['DEMO MODE Market Flow', 'Top 10 Bullish/Bearish Scanner rows', '5 Watchlist symbols', 'Risk Calculator & Academy'],
  },
  {
    id: 'basic' as const,
    name: 'Basic',
    audience: 'For part-time swing traders',
    monthly: 999,
    annual: 9590,
    features: ['Full NSE/BSE Equity Scanners', 'Order Block Scanner (15m–1D)', '50 Watchlist & 25 Active Alerts', 'Trading Journal + CSV Export'],
  },
  {
    id: 'pro' as const,
    name: 'Pro',
    audience: 'For active intraday & F&O traders',
    monthly: 2499,
    annual: 23990,
    recommended: true,
    features: ['Full Live Market Flow Matrix', 'All Timeframes (1m–1D) OB & Liquidity', 'Derivatives OI Build-Up & Options Chain', 'Unlimited Alerts & Cloud SQL Sync'],
  },
  {
    id: 'premium' as const,
    name: 'Premium',
    audience: 'For prop desks & quant teams',
    monthly: 4999,
    annual: 47990,
    features: ['Everything in Pro', 'Priority Authorized Broker Adapter Hooks', 'Custom Scanner Threshold Profiles', 'Dedicated Desk Support & Audit Logs'],
  },
];

export const LearningAccountAdminPage: React.FC<{ mode: PageId }> = ({ mode }) => {
  const {
    firebaseUser,
    displayName,
    userRole,
    signIn,
    signOutUser,
    subscription,
    updatePlan,
    notifications,
    markNotificationsRead,
    theme,
    toggleTheme,
    exchange,
    setExchange,
    animationsPaused,
    toggleAnimationsPaused,
    snapshot,
    wsConnected,
    updateProfile,
    pushToast,
  } = useTerminal();

  const [glossarySearch, setGlossarySearch] = useState('');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(subscription.billingCycle);
  const [nameInput, setNameInput] = useState(displayName);
  const [adminOverview, setAdminOverview] = useState<{
    users: { id: number; email: string; displayName: string; role: string; plan: string; createdAt: string }[];
    serverUptimeSec: number;
    memoryMb: number;
  } | null>(null);

  useEffect(() => {
    setNameInput(displayName);
  }, [displayName]);

  useEffect(() => {
    const isAdminPage = ['user-management', 'subscription-management', 'data-provider-status', 'system-monitoring', 'admin-settings'].includes(mode);
    if (!isAdminPage || !firebaseUser) return;
    authFetch('/api/admin/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setAdminOverview(data);
      })
      .catch(() => {
        // Fallback telemetry from snapshot health
      });
  }, [mode, firebaseUser]);

  // =========================================================================
  // 06. LEARNING CENTER
  // =========================================================================
  if (mode === 'glossary') {
    const q = glossarySearch.trim().toLowerCase();
    const filtered = GLOSSARY_TERMS.filter(
      (t) => t.term.toLowerCase().includes(q) || t.def.toLowerCase().includes(q) || t.category.toLowerCase().includes(q),
    );
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold flex items-center gap-2">
              <BookA className="w-5 h-5 text-[var(--pg-cyan)]" />
              Indian Market & Price-Action Glossary
            </h1>
            <p className="text-xs text-[var(--pg-text-muted)]">Reference definitions for NSE F&O build-up, structure, and liquidity concepts.</p>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--pg-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={glossarySearch}
              onChange={(e) => setGlossarySearch(e.target.value)}
              placeholder="Search terms..."
              aria-label="Search glossary terms"
              className="h-8 pl-8 pr-3 w-56 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((item) => (
            <div key={item.term} className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-sm font-bold text-[var(--pg-text)]">{item.term}</h2>
                <span className="font-mono text-[10.5px] text-[var(--pg-cyan)]">{item.category}</span>
              </div>
              <p className="mt-1.5 text-xs text-[var(--pg-text-muted)] leading-relaxed">{item.def}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (['trading-academy', 'order-block-guide', 'liquidity-concepts', 'trading-strategies'].includes(mode)) {
    const modules = [
      {
        id: 'order-block-guide',
        title: 'Rule-Based Order Block Detection',
        summary: 'How PULSEGRID programmatically scans OHLCV candles without fabricating institutional claims.',
        points: [
          'Step 1: Compute rolling average candle body and volume over the selected timeframe.',
          'Step 2: Detect an impulse candle exceeding Min Displacement Ratio (default 1.45x) and Min Volume Ratio (default 1.15x).',
          'Step 3: Mark the immediately preceding opposing candle range [Low, High] as a Bullish (Demand) or Bearish (Supply) zone.',
          'Step 4: Track subsequent candles to classify lifecycle: FRESH (untouched), TESTED (wick entry), MITIGATED (≥50% fill), or INVALIDATED (close through).',
        ],
      },
      {
        id: 'liquidity-concepts',
        title: 'Liquidity Pools, EQH/EQL & Wick Sweeps',
        summary: 'Understanding stop-cluster geometry above swing highs and below swing lows.',
        points: [
          'Buy-Side Liquidity (BSL) clusters above prominent swing highs and Equal Highs (within 0.25% tolerance).',
          'Sell-Side Liquidity (SSL) clusters beneath swing lows and Equal Lows.',
          'A Liquidity Sweep occurs when price wicks beyond a pool and closes back inside the range—often preceding CHoCH.',
          'All PULSEGRID liquidity markers are analytically derived from price history and explicitly labeled as calculated levels.',
        ],
      },
      {
        id: 'trading-strategies',
        title: 'Confluence Playbooks (Derivatives + Structure + Risk)',
        summary: 'Combining NSE F&O Open Interest build-up with strict position sizing.',
        points: [
          'Playbook A — Long Build-Up Continuation: Filter Bullish Scanner for LONG BUILD-UP + Fresh 15m Demand OB + RS ≥ 70.',
          'Playbook B — Liquidity Sweep Reversal: Watch Liquidity Board for swept EQH followed by 5m Bearish CHoCH + Short Build-Up.',
          'Risk Governance: Always size positions via the Risk Calculator (≤1% capital risk per trade, minimum 1:2 R:R).',
        ],
      },
    ];

    const prioritized = mode === 'trading-academy' ? modules : [...modules].sort((a, b) => (a.id === mode ? -1 : b.id === mode ? 1 : 0));

    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[var(--pg-bull)]" />
            PULSEGRID Learning Center
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">Educational documentation on quantitative scanners, price-action structure, and disciplined risk management.</p>
        </div>

        <div className="space-y-3">
          {prioritized.map((mod, idx) => (
            <div key={mod.id} className={`rounded border bg-[var(--pg-card)] p-5 space-y-2.5 ${idx === 0 && mode !== 'trading-academy' ? 'border-[#00E89A]/50' : 'border-[var(--pg-border)]'}`}>
              <h2 className="text-base font-bold text-[var(--pg-text)]">{mod.title}</h2>
              <p className="text-xs text-[var(--pg-cyan)]">{mod.summary}</p>
              <ul className="space-y-1.5 text-xs text-[var(--pg-text-muted)] list-disc pl-5 leading-relaxed">
                {mod.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 07. ACCOUNT PAGES
  // =========================================================================
  if (mode === 'subscription-billing') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[var(--pg-cyan)]" />
              Subscription &amp; Billing (Sandbox Environment)
            </h1>
            <p className="text-xs text-[var(--pg-text-muted)]">
              Current Plan: <strong className="font-mono text-[var(--pg-bull)] uppercase">{subscription.plan}</strong> · Status: <span className="font-mono">{subscription.status}</span> · Renewal: <span className="font-mono">{subscription.renewalDate}</span>
            </p>
          </div>

          <div className="flex items-center p-0.5 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] text-xs">
            {(['monthly', 'annual'] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setBillingCycle(cycle)}
                className={`px-3 py-1 rounded font-mono capitalize ${
                  billingCycle === cycle ? 'bg-[#22C9D6]/20 text-[var(--pg-cyan)] font-bold' : 'text-[var(--pg-text-muted)]'
                }`}
              >
                {cycle} {cycle === 'annual' ? '(-20%)' : ''}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {PLANS.map((p) => {
            const price = billingCycle === 'annual' ? p.annual : p.monthly;
            const current = subscription.plan === p.id && subscription.billingCycle === billingCycle;
            return (
              <div
                key={p.id}
                className={`rounded border bg-[var(--pg-card)] p-4 flex flex-col justify-between gap-4 ${
                  p.recommended ? 'border-[#00E89A]/60' : 'border-[var(--pg-border)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[var(--pg-text)]">{p.name}</h2>
                    {p.recommended && <span className="font-mono text-[10px] font-bold text-[var(--pg-bull)]">POPULAR</span>}
                  </div>
                  <p className="text-[11px] text-[var(--pg-text-muted)]">{p.audience}</p>
                  <div className="font-mono text-2xl font-bold pt-1">
                    ₹{price.toLocaleString('en-IN')}
                    <span className="text-xs font-normal text-[var(--pg-text-muted)]">/{billingCycle === 'annual' ? 'yr' : 'mo'}</span>
                  </div>
                  <ul className="space-y-1.5 pt-2 text-xs text-[var(--pg-text-muted)]">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-[var(--pg-bull)] shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={current}
                  onClick={() => updatePlan(p.id, billingCycle)}
                  className={`w-full py-2 rounded text-xs font-bold transition-colors ${
                    current
                      ? 'bg-white/10 text-[var(--pg-text-muted)] cursor-default'
                      : p.recommended
                        ? 'bg-[#00E89A] text-[#05120D] hover:opacity-90'
                        : 'border border-[var(--pg-border-strong)] hover:border-[var(--pg-cyan)] text-[var(--pg-text)]'
                  }`}
                >
                  {current ? 'Active Plan' : `Switch to ${p.name} (Sandbox)`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'notifications') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Bell className="w-5 h-5 text-[var(--pg-cyan)]" />
            Notifications Center
          </h1>
          <button type="button" onClick={markNotificationsRead} className="text-xs text-[var(--pg-cyan)] hover:underline">
            Mark all as read
          </button>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] divide-y divide-[var(--pg-border)]">
          {notifications.map((n) => (
            <div key={n.id} className={`p-3.5 flex items-start justify-between gap-3 text-xs ${n.read ? 'opacity-65' : ''}`}>
              <div>
                <div className="font-semibold text-[var(--pg-text)]">{n.title}</div>
                <p className="text-[var(--pg-text-muted)] mt-0.5">{n.message}</p>
              </div>
              <span className="font-mono text-[10.5px] text-[var(--pg-text-muted)] shrink-0">{n.createdAt.slice(0, 19).replace('T', ' ')}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'profile' || mode === 'preferences' || mode === 'help-support') {
    return (
      <div className="space-y-4 max-w-3xl">
        <h1 className="text-lg font-bold flex items-center gap-2">
          {mode === 'preferences' ? <Settings className="w-5 h-5 text-[var(--pg-cyan)]" /> : mode === 'help-support' ? <HelpCircle className="w-5 h-5 text-[var(--pg-warn)]" /> : <User className="w-5 h-5 text-[var(--pg-bull)]" />}
          {mode === 'preferences' ? 'Terminal Preferences' : mode === 'help-support' ? 'Help, Support & Regulatory Disclosures' : 'User Profile & Authentication'}
        </h1>

        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--pg-border)]">
            <div>
              <div className="font-semibold text-sm">{firebaseUser ? displayName : 'Guest Demo Session'}</div>
              <div className="text-[var(--pg-text-muted)] font-mono">
                {firebaseUser ? `${firebaseUser.email} · Role: ${userRole.toUpperCase()}` : 'Sign in with Google to persist watchlists, alerts & trade journal in Cloud SQL PostgreSQL.'}
              </div>
            </div>
            {firebaseUser ? (
              <button type="button" onClick={signOutUser} className="px-3 py-1.5 rounded border border-[#FF416B]/50 text-[var(--pg-bear)] font-semibold inline-flex items-center gap-1.5">
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button type="button" onClick={signIn} className="px-3 py-1.5 rounded bg-[#00E89A] text-[#05120D] font-bold inline-flex items-center gap-1.5">
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Google
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateProfile(nameInput, { theme, exchange });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            <label className="space-y-1">
              <span className="text-[var(--pg-text-muted)]">Display Name</span>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[var(--pg-text-muted)]">Default Exchange</span>
              <div className="flex gap-2">
                {(['NSE', 'BSE'] as const).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setExchange(ex)}
                    className={`flex-1 h-9 rounded border font-mono font-bold ${
                      exchange === ex ? 'border-[#22C9D6] bg-[#22C9D6]/15 text-[var(--pg-cyan)]' : 'border-[var(--pg-border)]'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <button type="button" onClick={toggleTheme} className="px-3 py-1.5 rounded border border-[var(--pg-border)] hover:border-[var(--pg-cyan)]">
                  Theme: {theme.toUpperCase()}
                </button>
                <button type="button" onClick={toggleAnimationsPaused} className="px-3 py-1.5 rounded border border-[var(--pg-border)] hover:border-[var(--pg-cyan)]">
                  Flow Animations: {animationsPaused ? 'PAUSED' : 'ACTIVE'}
                </button>
              </div>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#22C9D6] text-[#051014] font-bold">
                Save Preferences
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-[var(--pg-border)] text-[11px] text-[var(--pg-text-muted)] leading-relaxed">
            <strong className="text-[var(--pg-warn)]">Compliance &amp; Licensing Notice:</strong> PULSEGRID currently operates in <strong>DEMO MODE</strong> using seeded sample quotes. Verify SEBI regulations and commercial NSE/BSE market-data redistribution agreements before connecting live broker/exchange feeds for commercial subscribers.
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 08. ADMINISTRATION PAGES
  // =========================================================================
  const health = snapshot?.health;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            {mode === 'data-provider-status' ? (
              <Radio className="w-5 h-5 text-[var(--pg-warn)]" />
            ) : mode === 'system-monitoring' ? (
              <Server className="w-5 h-5 text-[var(--pg-cyan)]" />
            ) : mode === 'user-management' ? (
              <Users className="w-5 h-5 text-[var(--pg-bull)]" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[var(--pg-cyan)]" />
            )}
            Administration — {mode.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">Protected administrative controls backed by server-side Firebase RBAC verification.</p>
        </div>

        <button
          type="button"
          onClick={toggleAnimationsPaused}
          className="px-3 py-1.5 rounded border border-[var(--pg-border-strong)] bg-[var(--pg-card)] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          {animationsPaused ? <Play className="w-3.5 h-3.5 text-[var(--pg-bull)]" /> : <Pause className="w-3.5 h-3.5 text-[var(--pg-warn)]" />}
          {animationsPaused ? 'Resume Demo Feed' : 'Pause Demo Feed'}
        </button>
      </div>

      {/* Live Infrastructure & Provider Telemetry */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Feed Mode</div>
          <div className="text-base font-bold text-[var(--pg-warn)] mt-1">{health?.mode ?? 'DEMO'} MODE</div>
          <div className="text-[10.5px] text-[var(--pg-text-muted)] mt-0.5 truncate">{health?.providerName}</div>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">WebSocket Status</div>
          <div className={`text-base font-bold mt-1 ${wsConnected ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
            {wsConnected ? 'CONNECTED' : 'RECONNECTING'}
          </div>
          <div className="text-[10.5px] text-[var(--pg-text-muted)] mt-0.5">{health?.connectedClients ?? 1} active client(s)</div>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Ticks Broadcast</div>
          <div className="text-base font-bold text-[var(--pg-cyan)] mt-1">{health?.tickCount ?? 0}</div>
          <div className="text-[10.5px] text-[var(--pg-text-muted)] mt-0.5">{health?.subscribedSymbols ?? 36} symbols</div>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Server Memory / Uptime</div>
          <div className="text-base font-bold mt-1">{adminOverview?.memoryMb ?? '—'} MB</div>
          <div className="text-[10.5px] text-[var(--pg-text-muted)] mt-0.5">{health?.uptimeSeconds ?? 0}s uptime</div>
        </div>
      </div>

      {/* Authorized Provider Adapter Setup Guide */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-2 text-xs">
        <div className="font-semibold text-[var(--pg-text)]">Authorized Live Data Provider Configuration (Server-Side Secrets)</div>
        <p className="text-[var(--pg-text-muted)] leading-relaxed">
          To transition from DEMO MODE to an authorized Indian market data feed (DhanHQ, Zerodha Kite Connect, Upstox, or TrueData), configure <code className="text-[var(--pg-cyan)]">MARKET_DATA_PROVIDER</code>, <code className="text-[var(--pg-cyan)]">MARKET_DATA_API_KEY</code>, and <code className="text-[var(--pg-cyan)]">MARKET_DATA_API_SECRET</code> exclusively in server environment variables. Client bundles never receive provider credentials.
        </p>
      </div>

      {/* Registered Users Table (when signed in as admin) */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold font-mono text-[var(--pg-cyan)]">REGISTERED USERS (POSTGRESQL)</h2>
          {!firebaseUser && (
            <button type="button" onClick={signIn} className="text-xs text-[var(--pg-bull)] hover:underline">
              Sign in as Admin to inspect live DB users
            </button>
          )}
        </div>
        {adminOverview?.users ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[var(--pg-border)] text-[var(--pg-text-muted)] text-[11px]">
                  <th className="text-left py-2">Email</th>
                  <th className="text-left py-2">Name</th>
                  <th className="text-left py-2">Role</th>
                  <th className="text-left py-2">Plan</th>
                  <th className="text-right py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pg-border)]">
                {adminOverview.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2">{u.email}</td>
                    <td className="py-2 font-sans">{u.displayName}</td>
                    <td className="py-2 text-[var(--pg-cyan)] uppercase">{u.role}</td>
                    <td className="py-2 text-[var(--pg-bull)] uppercase">{u.plan}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextPlan = u.plan === 'premium' ? 'pro' : 'premium';
                          await authFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ plan: nextPlan }) });
                          pushToast(`Updated ${u.email} to ${nextPlan.toUpperCase()}`, 'success');
                        }}
                        className="text-[11px] text-[var(--pg-cyan)] hover:underline"
                      >
                        Toggle Plan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-[var(--pg-text-muted)]">
            Authenticate with your authorized administrator Google account to view and manage PostgreSQL user records.
          </p>
        )}
      </div>
    </div>
  );
};
