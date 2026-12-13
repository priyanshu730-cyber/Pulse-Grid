import React, { useEffect, useState } from 'react';
import {
  Bell,
  HelpCircle,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  User,
  AlertTriangle,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';

function formatIstClock(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().slice(11, 19);
  }
}

export const TopBar: React.FC = () => {
  const {
    exchange,
    setExchange,
    snapshot,
    wsConnected,
    setCommandOpen,
    setHelpOpen,
    setMobileMenuOpen,
    theme,
    toggleTheme,
    firebaseUser,
    displayName,
    signIn,
    signOutUser,
    notifications,
    markNotificationsRead,
    setActivePage,
  } = useTerminal();

  const [clock, setClock] = useState(() => formatIstClock(new Date()));
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setClock(formatIstClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const health = snapshot?.health;
  const isStale = Boolean(health?.stale || !wsConnected);

  return (
    <header className="sticky top-0 z-30 h-12 bg-[var(--pg-sidebar)]/95 backdrop-blur-md border-b border-[var(--pg-border)] px-3 flex items-center justify-between gap-3">
      {/* Left: Mobile Drawer Button + Brand + Market Status */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] hover:bg-white/5"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setActivePage('live-market-flow')}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#00E89A] rounded px-1 py-0.5"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
            <rect x="2" y="2" width="20" height="20" rx="4" stroke="#22C9D6" strokeWidth="1.5" fill="#0C151B" />
            <path d="M5 14L9 10L12.5 13L18.5 7" stroke="#00E89A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M5 17H19" stroke="#FF416B" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="2 2.5" />
          </svg>
          <span className="font-bold tracking-tight text-[15px] text-[var(--pg-text)]">
            PULSE<span className="text-[var(--pg-bull)]">GRID</span>
          </span>
        </button>

        {/* Market Mode & Connection Status */}
        <div className="hidden md:flex items-center gap-2 pl-2 border-l border-[var(--pg-border)] text-[11px] font-mono whitespace-nowrap">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              health?.mode === 'LIVE' ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-warn)]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                wsConnected ? (health?.mode === 'LIVE' ? 'bg-[#00E89A]' : 'bg-[#FFC857]') : 'bg-[#FF416B]'
              }`}
            />
            {health?.mode ?? 'DEMO'} MODE
          </span>
          <span className="text-[var(--pg-text-muted)]" aria-hidden="true">·</span>
          <span className="text-[var(--pg-text-muted)]">
            {health?.marketOpen ? 'Market Open' : 'Session Replay'}
          </span>
          {isStale && (
            <span className="inline-flex items-center gap-1 text-[var(--pg-bear)] font-semibold" title="Feed updates delayed or disconnected">
              <AlertTriangle className="w-3 h-3" />
              STALE
            </span>
          )}
        </div>
      </div>

      {/* Center: Global Search Palette Trigger */}
      <div className="flex-1 max-w-md min-w-0">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Search stocks (Ctrl + K)"
          className="w-full h-8 px-3 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] hover:border-[var(--pg-cyan)]/60 transition-colors flex items-center justify-between gap-2 text-xs text-[var(--pg-text-muted)]"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 text-[var(--pg-cyan)] shrink-0" />
            <span className="truncate">Search stocks, sectors, NIFTY 50...</span>
          </span>
          <kbd className="hidden sm:inline-block font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/20 dark:bg-white/5 border border-[var(--pg-border)] text-[var(--pg-text-muted)] shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right: Exchange Selector, IST Clock, Notifications, Help, Theme, Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* NSE / BSE Segmented Toggle */}
        <div
          role="group"
          aria-label="Select Indian stock exchange"
          className="hidden sm:flex items-center p-0.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]"
        >
          {(['NSE', 'BSE'] as const).map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setExchange(ex)}
              className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded transition-colors whitespace-nowrap ${
                exchange === ex
                  ? 'bg-[#22C9D6]/20 text-[var(--pg-cyan)]'
                  : 'text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]'
              }`}
            >
              {ex}
            </button>
          ))}
        </div>

        {/* Live IST Clock */}
        <div
          aria-label="Indian Standard Time"
          className="hidden xl:flex items-center gap-1 px-2 py-1 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] font-mono text-[11px] text-[var(--pg-text)] tabular-nums whitespace-nowrap"
        >
          <span>{clock}</span>
          <span className="text-[var(--pg-text-muted)]">IST</span>
        </div>

        {/* Notifications Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF416B] text-white font-mono text-[9px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded border border-[var(--pg-border-strong)] bg-[var(--pg-card)] shadow-2xl z-50 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--pg-border)]">
                <span className="text-xs font-semibold">Terminal Alerts & Feed Notices</span>
                <button
                  type="button"
                  onClick={markNotificationsRead}
                  className="text-[11px] text-[var(--pg-cyan)] hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto pg-scrollbar divide-y divide-[var(--pg-border)]">
                {notifications.slice(0, 6).map((n) => (
                  <div key={n.id} className={`px-3 py-2 text-xs ${n.read ? 'opacity-65' : ''}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          n.severity === 'bullish'
                            ? 'text-[var(--pg-bull)]'
                            : n.severity === 'bearish'
                              ? 'text-[var(--pg-bear)]'
                              : n.severity === 'warning'
                                ? 'text-[var(--pg-warn)]'
                                : 'text-[var(--pg-cyan)]'
                        }`}
                      >
                        {n.title}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--pg-text-muted)]">
                        {n.createdAt.slice(11, 16)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--pg-text-muted)] leading-relaxed">{n.message}</p>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setActivePage('notifications');
                }}
                className="w-full py-2 text-center text-[11px] font-medium text-[var(--pg-cyan)] border-t border-[var(--pg-border)] hover:bg-white/5"
              >
                Open Notifications Center
              </button>
            </div>
          )}
        </div>

        {/* Help Button */}
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          aria-label="Help and market data disclosures"
          title="Help & shortcuts"
          className="p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {/* Light / Dark Theme Switch */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-warn)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Profile / Auth Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-label="User account menu"
            className="flex items-center gap-1.5 px-2 py-1 rounded border border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] hover:border-[var(--pg-cyan)]/50 text-xs transition-colors whitespace-nowrap"
          >
            <User className="w-3.5 h-3.5 text-[var(--pg-cyan)]" />
            <span className="hidden md:inline max-w-[110px] truncate font-medium">
              {firebaseUser ? displayName : 'Sign In'}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded border border-[var(--pg-border-strong)] bg-[var(--pg-card)] shadow-2xl z-50 py-1.5 text-xs">
              <div className="px-3 py-2 border-b border-[var(--pg-border)]">
                <div className="font-semibold truncate">{firebaseUser ? displayName : 'Demo Terminal Session'}</div>
                <div className="text-[11px] text-[var(--pg-text-muted)] truncate">
                  {firebaseUser?.email ?? 'Sign in to sync with PostgreSQL'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setActivePage('profile');
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                Account Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setActivePage('subscription-billing');
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                Subscription & Billing
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setActivePage('preferences');
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-black/5 dark:hover:bg-white/5"
              >
                Preferences
              </button>
              <div className="border-t border-[var(--pg-border)] mt-1 pt-1">
                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      signOutUser();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-[var(--pg-bear)] hover:bg-white/5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      signIn();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-[var(--pg-bull)] hover:bg-white/5 font-medium"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In with Google
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
