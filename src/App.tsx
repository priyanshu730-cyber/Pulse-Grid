import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { TerminalProvider, useTerminal } from './context/TerminalContext.tsx';
import { TopBar } from './components/TopBar.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { StockDetailDrawer } from './components/StockDetailDrawer.tsx';
import { HelpModal } from './components/HelpModal.tsx';
import { LiveMarketFlowPage } from './pages/LiveMarketFlowPage.tsx';
import { ScannersPage } from './pages/ScannersPage.tsx';
import { OrderBlockAndLiquidityPage } from './pages/OrderBlockAndLiquidityPage.tsx';
import { MarketXRayPage } from './pages/MarketXRayPage.tsx';
import { ChartsAndStockDetailsPage } from './pages/ChartsAndStockDetailsPage.tsx';
import { PersonalTradingPage } from './pages/PersonalTradingPage.tsx';
import { LearningAccountAdminPage } from './pages/LearningAccountAdminPage.tsx';
import type { PageId } from './navigation.ts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function renderActivePage(page: PageId) {
  switch (page) {
    case 'live-market-flow':
      return <LiveMarketFlowPage />;

    case 'bullish-scanner':
    case 'bearish-scanner':
    case 'stock-screener':
    case 'all-stocks':
    case 'fno-stocks':
    case 'top-gainers':
    case 'top-losers':
    case 'unusual-volume':
      return <ScannersPage mode={page} />;

    case 'order-block-scanner':
    case 'liquidity-board':
    case 'support-resistance':
    case 'supply-demand':
    case 'break-of-structure':
    case 'change-of-character':
      return <OrderBlockAndLiquidityPage mode={page} />;

    case 'overview':
    case 'market-xray':
    case 'sector-heatmap':
    case 'market-breadth':
    case 'open-interest':
      return <MarketXRayPage mode={page} />;

    case 'advanced-charts':
    case 'multi-timeframe':
    case 'stock-details':
      return <ChartsAndStockDetailsPage mode={page} />;

    case 'my-dashboard':
    case 'my-watchlist':
    case 'price-alerts':
    case 'saved-scans':
    case 'trading-journal':
    case 'trade-history':
    case 'performance-analytics':
    case 'risk-calculator':
      return <PersonalTradingPage mode={page} />;

    case 'trading-academy':
    case 'order-block-guide':
    case 'liquidity-concepts':
    case 'trading-strategies':
    case 'glossary':
    case 'profile':
    case 'subscription-billing':
    case 'notifications':
    case 'preferences':
    case 'help-support':
    case 'user-management':
    case 'subscription-management':
    case 'data-provider-status':
    case 'system-monitoring':
    case 'admin-settings':
      return <LearningAccountAdminPage mode={page} />;

    default:
      return <LiveMarketFlowPage />;
  }
}

const TerminalShell: React.FC = () => {
  const { activePage, toasts, dismissToast } = useTerminal();

  return (
    <div className="min-h-screen bg-[var(--pg-bg)] text-[var(--pg-text)] flex flex-col">
      <TopBar />

      <div className="flex flex-1 min-w-0">
        <Sidebar />

        <main className="flex-1 min-w-0 p-3 sm:p-4 overflow-x-hidden">
          {renderActivePage(activePage)}
        </main>
      </div>

      {/* Modals & Drawers */}
      <CommandPalette />
      <StockDetailDrawer />
      <HelpModal />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-3.5 py-2 rounded border shadow-xl text-xs flex items-center justify-between gap-3 bg-[var(--pg-card)] ${
                t.tone === 'success'
                  ? 'border-[#00E89A]/50 text-[var(--pg-bull)]'
                  : t.tone === 'error'
                    ? 'border-[#FF416B]/50 text-[var(--pg-bear)]'
                    : 'border-[#22C9D6]/40 text-[var(--pg-text)]'
              }`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TerminalProvider>
        <TerminalShell />
      </TerminalProvider>
    </QueryClientProvider>
  );
}

