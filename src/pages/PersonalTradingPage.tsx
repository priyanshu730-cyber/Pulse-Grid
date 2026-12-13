import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Bookmark,
  BookOpenCheck,
  Calculator,
  Download,
  FolderKanban,
  LineChart,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { calculateRiskMetrics } from '../engine/marketMath.ts';
import type { PageId } from '../navigation.ts';

export const PersonalTradingPage: React.FC<{ mode: PageId }> = ({ mode }) => {
  const {
    snapshot,
    watchlist,
    toggleWatchlist,
    alerts,
    addAlert,
    toggleAlert,
    removeAlert,
    journal,
    addJournalEntry,
    removeJournalEntry,
    savedScans,
    removeSavedScan,
    openStockDetails,
    setActivePage,
    pushToast,
  } = useTerminal();

  const quotes = snapshot?.quotes ?? [];
  const quoteMap = useMemo(() => new Map(quotes.map((q) => [q.symbol, q])), [quotes]);

  // Watchlist add state
  const [watchSymbol, setWatchSymbol] = useState('HDFCBANK');
  const [watchNotes, setWatchNotes] = useState('');

  // Alert creation form state
  const [alertSym, setAlertSym] = useState('RELIANCE');
  const [alertCond, setAlertCond] = useState('PRICE_ABOVE');
  const [alertThreshold, setAlertThreshold] = useState('1325');
  const [alertTf, setAlertTf] = useState('15m');
  const [alertChannel, setAlertChannel] = useState('IN_APP');
  const [alertNote, setAlertNote] = useState('');

  // Journal entry form state
  const [jSym, setJSym] = useState('RELIANCE');
  const [jDir, setJDir] = useState<'LONG' | 'SHORT'>('LONG');
  const [jEntry, setJEntry] = useState('1295');
  const [jExit, setJExit] = useState('1335');
  const [jStop, setJStop] = useState('1278');
  const [jTarget, setJTarget] = useState('1338');
  const [jQty, setJQty] = useState('50');
  const [jStrategy, setJStrategy] = useState('Order Block Retest');
  const [jNotes, setJNotes] = useState('');
  const [jError, setJError] = useState('');

  // Risk calculator state
  const [rcCapital, setRcCapital] = useState(500000);
  const [rcRiskPct, setRcRiskPct] = useState(1);
  const [rcEntry, setRcEntry] = useState(1295);
  const [rcStop, setRcStop] = useState(1270);
  const [rcTarget, setRcTarget] = useState(1370);
  const [rcLeverage, setRcLeverage] = useState(1);

  const riskMetrics = useMemo(
    () =>
      calculateRiskMetrics({
        capital: rcCapital,
        riskPct: rcRiskPct,
        entryPrice: rcEntry,
        stopLoss: rcStop,
        targetPrice: rcTarget,
        leverage: rcLeverage,
      }),
    [rcCapital, rcRiskPct, rcEntry, rcStop, rcTarget, rcLeverage],
  );

  // Performance analytics derived from journal
  const perfStats = useMemo(() => {
    const closed = journal.filter((j) => j.status === 'CLOSED');
    const wins = closed.filter((j) => j.pnl > 0);
    const losses = closed.filter((j) => j.pnl < 0);
    const totalPnl = closed.reduce((s, j) => s + j.pnl, 0);
    const grossWin = wins.reduce((s, j) => s + j.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, j) => s + j.pnl, 0));
    const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const avgRr =
      closed.length > 0
        ? closed.reduce((s, j) => {
            const risk = Math.max(Math.abs(j.entryPrice - j.stopLoss), 0.01);
            const reward = Math.abs(j.targetPrice - j.entryPrice);
            return s + reward / risk;
          }, 0) / closed.length
        : 0;

    let cumulative = 0;
    const equityCurve = [...closed].reverse().map((j) => {
      cumulative += j.pnl;
      return { date: j.tradeDate, symbol: j.symbol, equity: cumulative };
    });

    return { total: journal.length, closedCount: closed.length, wins: wins.length, losses: losses.length, totalPnl, winRate, profitFactor, avgRr, equityCurve };
  }, [journal]);

  const handleJournalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJError('');
    const entry = Number(jEntry);
    const exit = jExit.trim() === '' ? null : Number(jExit);
    const stop = Number(jStop);
    const target = Number(jTarget);
    const qty = Number(jQty);

    if (!jSym.trim() || !Number.isFinite(entry) || entry <= 0 || !Number.isFinite(stop) || !Number.isFinite(target) || !Number.isInteger(qty) || qty <= 0) {
      setJError('Enter valid positive numbers for entry, stop loss, target, and integer quantity.');
      return;
    }

    await addJournalEntry({
      symbol: jSym.trim().toUpperCase(),
      direction: jDir,
      entryPrice: entry,
      exitPrice: exit !== null && Number.isFinite(exit) ? exit : null,
      stopLoss: stop,
      targetPrice: target,
      quantity: qty,
      strategy: jStrategy,
      notes: jNotes,
      status: exit !== null ? 'CLOSED' : 'OPEN',
      tradeDate: new Date().toISOString().slice(0, 10),
    });
    setJNotes('');
  };

  const exportHistoryCsv = () => {
    const header = 'Date,Symbol,Direction,Entry,Exit,StopLoss,Target,Qty,Strategy,PnL,Status';
    const rows = journal.map((j) =>
      [j.tradeDate, j.symbol, j.direction, j.entryPrice, j.exitPrice ?? '', j.stopLoss, j.targetPrice, j.quantity, `"${j.strategy}"`, j.pnl, j.status].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsegrid-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported trade history CSV', 'success');
  };

  // 1. RISK CALCULATOR
  if (mode === 'risk-calculator') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[var(--pg-warn)]" />
            Position Sizing & Risk Calculator
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">
            Quantitative capital-at-risk sizing tool. Analytical calculation only — not personalised financial advice.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--pg-text-muted)]">Account Capital (₹)</span>
                <input
                  type="number"
                  value={rcCapital}
                  onChange={(e) => setRcCapital(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--pg-text-muted)]">Risk Per Trade (%)</span>
                <input
                  type="number"
                  step="0.1"
                  value={rcRiskPct}
                  onChange={(e) => setRcRiskPct(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--pg-text-muted)]">Entry (₹)</span>
                <input
                  type="number"
                  step="0.5"
                  value={rcEntry}
                  onChange={(e) => setRcEntry(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--pg-text-muted)]">Stop Loss (₹)</span>
                <input
                  type="number"
                  step="0.5"
                  value={rcStop}
                  onChange={(e) => setRcStop(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--pg-text-muted)]">Target (₹)</span>
                <input
                  type="number"
                  step="0.5"
                  value={rcTarget}
                  onChange={(e) => setRcTarget(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[var(--pg-text-muted)]">Margin / Leverage Multiplier ({rcLeverage}x)</span>
              <input
                type="range"
                min="1"
                max="5"
                step="0.5"
                value={rcLeverage}
                onChange={(e) => setRcLeverage(Number(e.target.value))}
                className="w-full accent-[#22C9D6]"
              />
            </label>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded border border-[#22C9D6]/40 bg-[var(--pg-card)] p-4">
              <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Recommended Qty</div>
              <div className="text-2xl font-bold text-[var(--pg-cyan)] mt-1">{riskMetrics.positionSize} sh</div>
              <div className="text-[11px] text-[var(--pg-text-muted)] mt-1">{riskMetrics.direction} bias</div>
            </div>
            <div className="rounded border border-[#00E89A]/40 bg-[var(--pg-card)] p-4">
              <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Reward : Risk Ratio</div>
              <div className="text-2xl font-bold text-[var(--pg-bull)] mt-1">1 : {riskMetrics.riskRewardRatio.toFixed(2)}</div>
              <div className="text-[11px] text-[var(--pg-text-muted)] mt-1">Breakeven {riskMetrics.breakevenWinRatePct}% WR</div>
            </div>
            <div className="rounded border border-[#FF416B]/40 bg-[var(--pg-card)] p-4">
              <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Potential Loss</div>
              <div className="text-2xl font-bold text-[var(--pg-bear)] mt-1">-₹{riskMetrics.potentialLoss.toLocaleString('en-IN')}</div>
              <div className="text-[11px] text-[var(--pg-text-muted)] mt-1">₹{riskMetrics.riskPerShare}/share</div>
            </div>
            <div className="rounded border border-[#00E89A]/40 bg-[var(--pg-card)] p-4">
              <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Potential Profit</div>
              <div className="text-2xl font-bold text-[var(--pg-bull)] mt-1">+₹{riskMetrics.potentialProfit.toLocaleString('en-IN')}</div>
              <div className="text-[11px] text-[var(--pg-text-muted)] mt-1">₹{riskMetrics.rewardPerShare}/share</div>
            </div>
            <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4">
              <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Position Value</div>
              <div className="text-lg font-bold mt-1">₹{riskMetrics.positionValue.toLocaleString('en-IN')}</div>
            </div>
            <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4">
              <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Est. Margin Required</div>
              <div className="text-lg font-bold text-[var(--pg-warn)] mt-1">₹{riskMetrics.marginRequired.toLocaleString('en-IN')}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. MY WATCHLIST
  if (mode === 'my-watchlist') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
              <Bookmark className="w-5 h-5 text-[var(--pg-bull)]" />
              My Watchlist ({watchlist.length})
            </h1>
            <p className="text-xs text-[var(--pg-text-muted)]">Synced to Cloud SQL PostgreSQL when signed in with Google.</p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await toggleWatchlist(watchSymbol, watchNotes);
              setWatchNotes('');
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <select
              value={watchSymbol}
              onChange={(e) => setWatchSymbol(e.target.value)}
              aria-label="Select stock to add to watchlist"
              className="h-8 px-2.5 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] font-mono text-xs"
            >
              {quotes.map((q) => (
                <option key={q.symbol} value={q.symbol}>{q.symbol}</option>
              ))}
            </select>
            <input
              type="text"
              value={watchNotes}
              onChange={(e) => setWatchNotes(e.target.value)}
              placeholder="Setup note..."
              className="h-8 px-2.5 w-44 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] text-xs"
            />
            <button
              type="submit"
              className="h-8 px-3 rounded bg-[#00E89A]/20 border border-[#00E89A]/50 text-[var(--pg-bull)] text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add / Toggle
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {watchlist.map((w) => {
            const q = quoteMap.get(w.symbol);
            const up = (q?.changePct ?? 0) >= 0;
            return (
              <div key={w.symbol} className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between">
                  <button type="button" onClick={() => openStockDetails(w.symbol)} className="text-left">
                    <div className="font-mono text-sm font-bold text-[var(--pg-text)] hover:text-[var(--pg-cyan)]">{w.symbol}</div>
                    <div className="text-[11px] text-[var(--pg-text-muted)]">{q?.companyName ?? w.exchange}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWatchlist(w.symbol)}
                    aria-label={`Remove ${w.symbol} from watchlist`}
                    className="p-1 text-[var(--pg-text-muted)] hover:text-[var(--pg-bear)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {q && (
                  <div className="flex items-baseline justify-between font-mono">
                    <span className="text-base font-bold">₹{q.ltp.toFixed(2)}</span>
                    <span className={`text-xs font-bold ${up ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                      {up ? '+' : ''}{q.changePct.toFixed(2)}%
                    </span>
                  </div>
                )}
                {w.notes && <p className="text-[11px] text-[var(--pg-text-muted)] border-t border-[var(--pg-border)] pt-2">{w.notes}</p>}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. PRICE & TECHNICAL ALERTS
  if (mode === 'price-alerts') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            <BellRing className="w-5 h-5 text-[var(--pg-warn)]" />
            Price & Technical Condition Alerts ({alerts.length})
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">
            Configure price crossings, percentage moves, volume spikes, order block retests, liquidity sweeps, and OI deltas.
          </p>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const threshold = Number(alertThreshold);
            if (!Number.isFinite(threshold)) return;
            await addAlert({
              symbol: alertSym,
              conditionType: alertCond,
              threshold,
              timeframe: alertTf,
              channel: alertChannel,
              note: alertNote,
            });
            setAlertNote('');
          }}
          className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
        >
          <select value={alertSym} onChange={(e) => setAlertSym(e.target.value)} aria-label="Alert symbol" className="h-9 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono">
            {quotes.map((q) => <option key={q.symbol} value={q.symbol}>{q.symbol}</option>)}
          </select>
          <select value={alertCond} onChange={(e) => setAlertCond(e.target.value)} aria-label="Alert condition" className="h-9 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]">
            <option value="PRICE_ABOVE">Price Above ₹</option>
            <option value="PRICE_BELOW">Price Below ₹</option>
            <option value="PCT_MOVE">% Move ≥</option>
            <option value="VOLUME_SPIKE">Volume Spike (x)</option>
            <option value="ORDER_BLOCK">Order Block Zone ₹</option>
            <option value="LIQUIDITY_SWEEP">Liquidity Sweep ₹</option>
            <option value="OI_CHANGE">OI Change % ≥</option>
          </select>
          <input type="number" step="0.05" value={alertThreshold} onChange={(e) => setAlertThreshold(e.target.value)} required aria-label="Threshold" placeholder="Threshold" className="h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono" />
          <select value={alertTf} onChange={(e) => setAlertTf(e.target.value)} aria-label="Timeframe" className="h-9 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono">
            {['1m', '5m', '15m', '1h', '1D'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input type="text" value={alertNote} onChange={(e) => setAlertNote(e.target.value)} placeholder="Optional note..." className="h-9 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]" />
          <button type="submit" className="h-9 rounded bg-[#00E89A] text-[#05120D] font-bold hover:opacity-90">
            Create Alert
          </button>
        </form>

        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] divide-y divide-[var(--pg-border)]">
          {alerts.map((a) => (
            <div key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 font-mono">
                <button type="button" onClick={() => openStockDetails(a.symbol)} className="font-bold text-[var(--pg-text)] hover:text-[var(--pg-cyan)]">{a.symbol}</button>
                <span className="text-[var(--pg-cyan)]">{a.conditionType}</span>
                <span className="font-bold text-[var(--pg-warn)]">{a.threshold}</span>
                <span className="text-[var(--pg-text-muted)]">({a.timeframe})</span>
                {a.note && <span className="font-sans text-[var(--pg-text-muted)]">— {a.note}</span>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleAlert(a.id, !a.active)}
                  className={`px-2.5 py-1 rounded font-mono text-[11px] font-semibold border ${
                    a.active ? 'border-[#00E89A]/50 bg-[#00E89A]/15 text-[var(--pg-bull)]' : 'border-[var(--pg-border)] text-[var(--pg-text-muted)]'
                  }`}
                >
                  {a.active ? 'ARMED' : 'PAUSED'}
                </button>
                <button type="button" onClick={() => removeAlert(a.id)} aria-label={`Delete alert for ${a.symbol}`} className="p-1 text-[var(--pg-text-muted)] hover:text-[var(--pg-bear)]">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 4. SAVED SCANS
  if (mode === 'saved-scans') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-[var(--pg-cyan)]" />
            Saved Scanner Presets ({savedScans.length})
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">Launch saved filter configurations across Bullish, Bearish, or Order Block scanners.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {savedScans.map((s) => (
            <div key={s.id} className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-[var(--pg-text)]">{s.name}</div>
                  <div className="font-mono text-[11px] text-[var(--pg-cyan)] mt-0.5">{s.scannerType}</div>
                </div>
                <button type="button" onClick={() => removeSavedScan(s.id)} aria-label={`Delete saved scan ${s.name}`} className="p-1 text-[var(--pg-text-muted)] hover:text-[var(--pg-bear)]">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <pre className="text-[10.5px] font-mono text-[var(--pg-text-muted)] bg-[var(--pg-bg-secondary)] p-2 rounded overflow-x-auto">{s.filtersJson}</pre>
              <button
                type="button"
                onClick={() => setActivePage((s.scannerType as PageId) || 'bullish-scanner')}
                className="w-full py-1.5 rounded bg-[#22C9D6]/15 border border-[#22C9D6]/40 text-[var(--pg-cyan)] text-xs font-semibold hover:bg-[#22C9D6]/25"
              >
                Open Scanner →
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 5. PERFORMANCE ANALYTICS
  if (mode === 'performance-analytics') {
    const curve = perfStats.equityCurve;
    const minEq = Math.min(0, ...curve.map((c) => c.equity));
    const maxEq = Math.max(1000, ...curve.map((c) => c.equity));
    const span = Math.max(maxEq - minEq, 1);

    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            <LineChart className="w-5 h-5 text-[var(--pg-bull)]" />
            Trading Performance Analytics
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">Real-time statistical breakdown derived directly from your Trading Journal records.</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Total Net P&amp;L</div>
            <div className={`text-xl font-bold mt-1 ${perfStats.totalPnl >= 0 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
              {perfStats.totalPnl >= 0 ? '+' : ''}₹{perfStats.totalPnl.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Win Rate</div>
            <div className="text-xl font-bold text-[var(--pg-cyan)] mt-1">{perfStats.winRate.toFixed(1)}%</div>
            <div className="text-[11px] text-[var(--pg-text-muted)]">{perfStats.wins}W / {perfStats.losses}L</div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Total Trades</div>
            <div className="text-xl font-bold mt-1">{perfStats.total}</div>
            <div className="text-[11px] text-[var(--pg-text-muted)]">{perfStats.closedCount} closed</div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Profit Factor</div>
            <div className="text-xl font-bold text-[var(--pg-bull)] mt-1">{perfStats.profitFactor.toFixed(2)}</div>
          </div>
          <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3.5">
            <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Avg Planned R:R</div>
            <div className="text-xl font-bold text-[var(--pg-warn)] mt-1">1 : {perfStats.avgRr.toFixed(2)}</div>
          </div>
        </div>

        {/* SVG Cumulative Equity Curve */}
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4">
          <div className="text-xs font-semibold mb-3">Cumulative Realized Equity Curve (₹)</div>
          {curve.length < 2 ? (
            <div className="py-12 text-center text-xs text-[var(--pg-text-muted)]">Log at least 2 closed trades in Trading Journal to plot your equity curve.</div>
          ) : (
            <svg viewBox="0 0 600 180" className="w-full h-44" aria-label="Equity curve chart">
              <polyline
                fill="none"
                stroke="#00E89A"
                strokeWidth="2.5"
                points={curve
                  .map((pt, i) => {
                    const x = 20 + (i / (curve.length - 1)) * 560;
                    const y = 160 - ((pt.equity - minEq) / span) * 140;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {curve.map((pt, i) => {
                const x = 20 + (i / (curve.length - 1)) * 560;
                const y = 160 - ((pt.equity - minEq) / span) * 140;
                return (
                  <g key={`${pt.symbol}-${i}`}>
                    <circle cx={x} cy={y} r="4" fill="#22C9D6" />
                    <text x={x} y="175" textAnchor="middle" fill="#87969E" fontSize="9" fontFamily="JetBrains Mono">{pt.symbol}</text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>
    );
  }

  // 6. MY DASHBOARD / TRADING JOURNAL / TRADE HISTORY
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)] flex items-center gap-2">
            <BookOpenCheck className="w-5 h-5 text-[var(--pg-cyan)]" />
            {mode === 'my-dashboard' ? 'My Personal Trading Cockpit' : mode === 'trade-history' ? 'Trade Execution History' : 'Trading Journal'}
          </h1>
          <p className="text-xs text-[var(--pg-text-muted)]">
            Record entries, exits, stop losses, targets, strategies, and notes with automatic P&amp;L analytics.
          </p>
        </div>
        <button
          type="button"
          onClick={exportHistoryCsv}
          className="px-3 py-1.5 rounded border border-[var(--pg-border)] bg-[var(--pg-card)] hover:border-[var(--pg-cyan)] text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5 text-[var(--pg-cyan)]" />
          Export CSV
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Watchlist Symbols</div>
          <div className="text-lg font-bold mt-0.5">{watchlist.length}</div>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Active Alerts</div>
          <div className="text-lg font-bold text-[var(--pg-warn)] mt-0.5">{alerts.filter((a) => a.active).length}</div>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Win Rate</div>
          <div className="text-lg font-bold text-[var(--pg-cyan)] mt-0.5">{perfStats.winRate.toFixed(1)}%</div>
        </div>
        <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3">
          <div className="text-[11px] font-sans text-[var(--pg-text-muted)]">Realized P&amp;L</div>
          <div className={`text-lg font-bold mt-0.5 ${perfStats.totalPnl >= 0 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
            {perfStats.totalPnl >= 0 ? '+' : ''}₹{perfStats.totalPnl.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Add Journal Trade Form (shown on trading-journal & my-dashboard) */}
      {mode !== 'trade-history' && (
        <form onSubmit={handleJournalSubmit} className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-4 space-y-3 text-xs">
          <div className="font-semibold text-[var(--pg-text)]">Log New Trade Entry</div>
          {jError && <div className="text-[var(--pg-bear)] font-medium">{jError}</div>}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            <select value={jSym} onChange={(e) => setJSym(e.target.value)} aria-label="Trade symbol" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono">
              {quotes.map((q) => <option key={q.symbol} value={q.symbol}>{q.symbol}</option>)}
            </select>
            <select value={jDir} onChange={(e) => setJDir(e.target.value as 'LONG' | 'SHORT')} aria-label="Trade direction" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono">
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
            <input type="number" step="0.05" value={jEntry} onChange={(e) => setJEntry(e.target.value)} placeholder="Entry ₹" aria-label="Entry price" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono" />
            <input type="number" step="0.05" value={jExit} onChange={(e) => setJExit(e.target.value)} placeholder="Exit ₹" aria-label="Exit price" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono" />
            <input type="number" step="0.05" value={jStop} onChange={(e) => setJStop(e.target.value)} placeholder="Stop ₹" aria-label="Stop loss price" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono" />
            <input type="number" step="0.05" value={jTarget} onChange={(e) => setJTarget(e.target.value)} placeholder="Target ₹" aria-label="Target price" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono" />
            <input type="number" step="1" value={jQty} onChange={(e) => setJQty(e.target.value)} placeholder="Qty" aria-label="Quantity" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono" />
            <input type="text" value={jStrategy} onChange={(e) => setJStrategy(e.target.value)} placeholder="Strategy" aria-label="Strategy name" className="h-8 px-2 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={jNotes}
              onChange={(e) => setJNotes(e.target.value)}
              placeholder="Execution rationale, confluence, emotional discipline notes..."
              aria-label="Trade notes"
              className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]"
            />
            <button type="submit" className="h-8 px-4 rounded bg-[#00E89A] text-[#05120D] font-bold hover:opacity-90">
              Record Trade
            </button>
          </div>
        </form>
      )}

      {/* Journal Ledger Table */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] overflow-x-auto pg-scrollbar">
        <table className="w-full text-xs border-collapse font-mono">
          <thead>
            <tr className="border-b border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text-muted)] text-[11px]">
              <th className="text-left py-2.5 px-3">Date</th>
              <th className="text-left py-2.5 px-3">Symbol</th>
              <th className="text-left py-2.5 px-3">Dir</th>
              <th className="text-right py-2.5 px-3">Entry</th>
              <th className="text-right py-2.5 px-3">Exit</th>
              <th className="text-right py-2.5 px-3">SL / Target</th>
              <th className="text-right py-2.5 px-3">Qty</th>
              <th className="text-left py-2.5 px-3">Strategy & Notes</th>
              <th className="text-right py-2.5 px-3">P&amp;L (₹)</th>
              <th className="text-right py-2.5 px-3">Del</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pg-border)]">
            {journal.map((j) => (
              <tr key={j.id} className="hover:bg-white/[0.02]">
                <td className="py-2 px-3 text-[var(--pg-text-muted)]">{j.tradeDate}</td>
                <td className="py-2 px-3 font-bold">
                  <button type="button" onClick={() => openStockDetails(j.symbol)} className="hover:text-[var(--pg-cyan)]">{j.symbol}</button>
                </td>
                <td className={`py-2 px-3 font-bold ${j.direction === 'LONG' ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>{j.direction}</td>
                <td className="py-2 px-3 text-right">₹{j.entryPrice.toFixed(1)}</td>
                <td className="py-2 px-3 text-right">{j.exitPrice !== null ? `₹${j.exitPrice.toFixed(1)}` : 'OPEN'}</td>
                <td className="py-2 px-3 text-right text-[var(--pg-text-muted)]">{j.stopLoss} / {j.targetPrice}</td>
                <td className="py-2 px-3 text-right">{j.quantity}</td>
                <td className="py-2 px-3 font-sans">
                  <div className="font-medium text-[var(--pg-text)]">{j.strategy}</div>
                  {j.notes && <div className="text-[11px] text-[var(--pg-text-muted)] truncate max-w-[260px]">{j.notes}</div>}
                </td>
                <td className={`py-2 px-3 text-right font-bold ${j.pnl >= 0 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                  {j.pnl >= 0 ? '+' : ''}₹{j.pnl.toLocaleString('en-IN')}
                </td>
                <td className="py-2 px-3 text-right">
                  <button type="button" onClick={() => removeJournalEntry(j.id)} aria-label={`Delete journal trade ${j.symbol}`} className="p-1 text-[var(--pg-text-muted)] hover:text-[var(--pg-bear)]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
