export type PageId =
  // 01. WORKSPACE
  | 'overview'
  | 'live-market-flow'
  | 'my-dashboard'
  // 02. MARKET INTELLIGENCE
  | 'bullish-scanner'
  | 'bearish-scanner'
  | 'order-block-scanner'
  | 'liquidity-board'
  | 'market-xray'
  | 'sector-heatmap'
  | 'stock-screener'
  | 'market-breadth'
  // 03. CHARTS & ANALYSIS
  | 'advanced-charts'
  | 'multi-timeframe'
  | 'support-resistance'
  | 'supply-demand'
  | 'break-of-structure'
  | 'change-of-character'
  // 04. STOCK RESEARCH
  | 'all-stocks'
  | 'fno-stocks'
  | 'top-gainers'
  | 'top-losers'
  | 'unusual-volume'
  | 'open-interest'
  | 'stock-details'
  // 05. PERSONAL TRADING
  | 'my-watchlist'
  | 'price-alerts'
  | 'saved-scans'
  | 'trading-journal'
  | 'trade-history'
  | 'performance-analytics'
  | 'risk-calculator'
  // 06. LEARNING CENTER
  | 'trading-academy'
  | 'order-block-guide'
  | 'liquidity-concepts'
  | 'trading-strategies'
  | 'glossary'
  // 07. ACCOUNT
  | 'profile'
  | 'subscription-billing'
  | 'notifications'
  | 'preferences'
  | 'help-support'
  // 08. ADMINISTRATION
  | 'user-management'
  | 'subscription-management'
  | 'data-provider-status'
  | 'system-monitoring'
  | 'admin-settings';

export interface NavItem {
  id: PageId;
  label: string;
  icon: string;
  shortDesc: string;
}

export interface NavGroup {
  id: string;
  title: string;
  adminOnly?: boolean;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    title: '01. WORKSPACE',
    items: [
      { id: 'overview', label: 'Overview', icon: 'LayoutDashboard', shortDesc: 'Executive Indian market pulse & top signals' },
      { id: 'live-market-flow', label: 'Live Market Flow', icon: 'Activity', shortDesc: 'Interactive institutional bullish/bearish flow matrix' },
      { id: 'my-dashboard', label: 'My Dashboard', icon: 'Compass', shortDesc: 'Personal watchlist, alerts & journal cockpit' },
    ],
  },
  {
    id: 'intelligence',
    title: '02. MARKET INTELLIGENCE',
    items: [
      { id: 'bullish-scanner', label: 'Bullish Scanner', icon: 'TrendingUp', shortDesc: 'High relative-strength & long build-up equities' },
      { id: 'bearish-scanner', label: 'Bearish Scanner', icon: 'TrendingDown', shortDesc: 'Short build-up, breakdown & supply rejection stocks' },
      { id: 'order-block-scanner', label: 'Order Block Scanner', icon: 'Layers', shortDesc: 'Rule-based demand/supply zones, BOS & CHoCH' },
      { id: 'liquidity-board', label: 'Liquidity Board', icon: 'Droplets', shortDesc: 'BSL, SSL, Equal Highs/Lows & sweep detection' },
      { id: 'market-xray', label: 'Market X-Ray', icon: 'ScanLine', shortDesc: 'Complete breadth, sector rotation & volatility diagnostics' },
      { id: 'sector-heatmap', label: 'Sector Heatmap', icon: 'Grid3X3', shortDesc: 'NSE sectoral performance & participation treemap' },
      { id: 'stock-screener', label: 'Stock Screener', icon: 'SlidersHorizontal', shortDesc: 'Multi-factor quantitative equity screener' },
      { id: 'market-breadth', label: 'Market Breadth', icon: 'BarChart3', shortDesc: 'Advance/decline ratio & bullish/bearish internals' },
    ],
  },
  {
    id: 'charts',
    title: '03. CHARTS & ANALYSIS',
    items: [
      { id: 'advanced-charts', label: 'Advanced Charts', icon: 'CandlestickChart', shortDesc: 'Interactive OHLC charts with EMA, VWAP, BB, RSI, MACD & OB' },
      { id: 'multi-timeframe', label: 'Multi-Timeframe Analysis', icon: 'Columns3', shortDesc: 'Synchronized 5m, 15m, 1h & Daily bias matrix' },
      { id: 'support-resistance', label: 'Support & Resistance', icon: 'GitCommitHorizontal', shortDesc: 'Automated Pivot, S1/S2 & R1/R2 key level map' },
      { id: 'supply-demand', label: 'Supply & Demand Zones', icon: 'Box', shortDesc: 'Unmitigated institutional-style demand & supply bands' },
      { id: 'break-of-structure', label: 'Break of Structure', icon: 'ArrowUpRight', shortDesc: 'Trend continuation BOS scanner across NSE F&O' },
      { id: 'change-of-character', label: 'Change of Character', icon: 'Shuffle', shortDesc: 'Early market structure reversal CHoCH monitor' },
    ],
  },
  {
    id: 'research',
    title: '04. STOCK RESEARCH',
    items: [
      { id: 'all-stocks', label: 'All Stocks', icon: 'Database', shortDesc: 'Full NSE/BSE tracked equity universe' },
      { id: 'fno-stocks', label: 'F&O Stocks', icon: 'Zap', shortDesc: 'NSE derivatives universe with futures OI & build-up' },
      { id: 'top-gainers', label: 'Top Gainers', icon: 'ArrowUpCircle', shortDesc: 'Strongest intraday gainers by % change' },
      { id: 'top-losers', label: 'Top Losers', icon: 'ArrowDownCircle', shortDesc: 'Steepest intraday decliners by % change' },
      { id: 'unusual-volume', label: 'Unusual Volume', icon: 'Flame', shortDesc: 'Equities trading well above average daily volume' },
      { id: 'open-interest', label: 'Open Interest Analysis', icon: 'PieChart', shortDesc: 'Futures build-up, PCR, Max Pain & options chain' },
      { id: 'stock-details', label: 'Stock Details', icon: 'FileSearch', shortDesc: 'Deep single-stock technical, OB, liquidity & OI dossier' },
    ],
  },
  {
    id: 'personal',
    title: '05. PERSONAL TRADING',
    items: [
      { id: 'my-watchlist', label: 'My Watchlist', icon: 'Bookmark', shortDesc: 'Tracked symbols synced to Cloud SQL PostgreSQL' },
      { id: 'price-alerts', label: 'Price Alerts', icon: 'BellRing', shortDesc: 'Configurable price, OI, volume & order block alerts' },
      { id: 'saved-scans', label: 'Saved Scans', icon: 'FolderKanban', shortDesc: 'Reusable scanner filter presets' },
      { id: 'trading-journal', label: 'Trading Journal', icon: 'BookOpenCheck', shortDesc: 'Structured trade logging with stop loss, target & notes' },
      { id: 'trade-history', label: 'Trade History', icon: 'History', shortDesc: 'Filterable execution ledger with CSV export' },
      { id: 'performance-analytics', label: 'Performance Analytics', icon: 'LineChart', shortDesc: 'Win rate, equity curve, profit factor & average R:R' },
      { id: 'risk-calculator', label: 'Risk Calculator', icon: 'Calculator', shortDesc: 'Position sizing, capital at risk & breakeven math' },
    ],
  },
  {
    id: 'learning',
    title: '06. LEARNING CENTER',
    items: [
      { id: 'trading-academy', label: 'Trading Academy', icon: 'GraduationCap', shortDesc: 'Structured curriculum on Indian market microstructure' },
      { id: 'order-block-guide', label: 'Order Block Guide', icon: 'BookMarked', shortDesc: 'Exact algorithmic detection rules & zone lifecycle' },
      { id: 'liquidity-concepts', label: 'Liquidity Concepts', icon: 'Waves', shortDesc: 'Understanding BSL, SSL, EQH/EQL & liquidity sweeps' },
      { id: 'trading-strategies', label: 'Trading Strategies', icon: 'Target', shortDesc: 'Playbooks combining OI build-up, OB & R:R discipline' },
      { id: 'glossary', label: 'Glossary', icon: 'BookA', shortDesc: 'Searchable Indian F&O and price-action terminology' },
    ],
  },
  {
    id: 'account',
    title: '07. ACCOUNT',
    items: [
      { id: 'profile', label: 'Profile', icon: 'User', shortDesc: 'Account identity, Firebase authentication & role' },
      { id: 'subscription-billing', label: 'Subscription & Billing', icon: 'CreditCard', shortDesc: 'Free, Basic, Pro & Premium sandbox plan management' },
      { id: 'notifications', label: 'Notifications', icon: 'Bell', shortDesc: 'Alert triggers and platform announcements' },
      { id: 'preferences', label: 'Preferences', icon: 'Settings', shortDesc: 'Theme, exchange default, timeframe & animation controls' },
      { id: 'help-support', label: 'Help & Support', icon: 'HelpCircle', shortDesc: 'Keyboard shortcuts, data disclosures & compliance' },
    ],
  },
  {
    id: 'admin',
    title: '08. ADMINISTRATION',
    adminOnly: true,
    items: [
      { id: 'user-management', label: 'User Management', icon: 'Users', shortDesc: 'Manage registered users, roles & plans' },
      { id: 'subscription-management', label: 'Subscription Management', icon: 'Receipt', shortDesc: 'Tier distribution, sandbox trials & revenue overview' },
      { id: 'data-provider-status', label: 'Data Provider Status', icon: 'Radio', shortDesc: 'Live/Delayed/Demo adapter health & feed controls' },
      { id: 'system-monitoring', label: 'System Monitoring', icon: 'Server', shortDesc: 'WebSocket connections, tick rate, uptime & memory' },
      { id: 'admin-settings', label: 'Admin Settings', icon: 'ShieldCheck', shortDesc: 'Scanner thresholds, rate limits & compliance banners' },
    ],
  },
];

export function findNavItem(id: PageId): { group: NavGroup; item: NavItem } {
  for (const group of NAV_GROUPS) {
    const found = group.items.find((i) => i.id === id);
    if (found) return { group, item: found };
  }
  return { group: NAV_GROUPS[0], item: NAV_GROUPS[0].items[1] };
}
