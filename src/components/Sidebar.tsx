import React, { useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowUpRight,
  BarChart3,
  Bell,
  BellRing,
  BookA,
  BookMarked,
  BookOpenCheck,
  Bookmark,
  Box,
  Calculator,
  CandlestickChart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Compass,
  CreditCard,
  Database,
  Droplets,
  FileSearch,
  Flame,
  FolderKanban,
  GitCommitHorizontal,
  GraduationCap,
  Grid3X3,
  HelpCircle,
  History,
  Layers,
  LayoutDashboard,
  LineChart,
  PieChart,
  Radio,
  Receipt,
  ScanLine,
  Server,
  Settings,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
  User,
  Users,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { NAV_GROUPS, type PageId } from '../navigation.ts';
import { useTerminal } from '../context/TerminalContext.tsx';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Activity,
  Compass,
  TrendingUp,
  TrendingDown,
  Layers,
  Droplets,
  ScanLine,
  Grid3X3,
  SlidersHorizontal,
  BarChart3,
  CandlestickChart,
  Columns3,
  GitCommitHorizontal,
  Box,
  ArrowUpRight,
  Shuffle,
  Database,
  Zap,
  ArrowUpCircle,
  ArrowDownCircle,
  Flame,
  PieChart,
  FileSearch,
  Bookmark,
  BellRing,
  FolderKanban,
  BookOpenCheck,
  History,
  LineChart,
  Calculator,
  GraduationCap,
  BookMarked,
  Waves,
  Target,
  BookA,
  User,
  CreditCard,
  Bell,
  Settings,
  HelpCircle,
  Users,
  Receipt,
  Radio,
  Server,
  ShieldCheck,
};

export const Sidebar: React.FC = () => {
  const {
    activePage,
    setActivePage,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    isAdmin,
  } = useTerminal();

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    workspace: true,
    intelligence: true,
    charts: true,
    research: true,
    personal: true,
    learning: false,
    account: false,
    admin: false,
  });

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelect = (id: PageId) => {
    setActivePage(id);
    setMobileMenuOpen(false);
  };

  const visibleGroups = NAV_GROUPS.filter((g) => !g.adminOnly || isAdmin);

  const renderSidebarContent = (isMobile: boolean) => {
    const collapsed = !isMobile && sidebarCollapsed;

    return (
      <div className="flex h-full flex-col bg-[var(--pg-sidebar)] border-r border-[var(--pg-border)] select-none">
        {/* Collapse Toggle Header */}
        <div className="flex items-center justify-between px-3 h-11 border-b border-[var(--pg-border)] shrink-0">
          {!collapsed && (
            <span className="text-[11px] font-semibold tracking-wider text-[var(--pg-text-muted)] uppercase truncate">
              Terminal Menu
            </span>
          )}
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation drawer"
              className="p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] hover:bg-white/5 transition-colors ml-auto"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded text-[var(--pg-text-muted)] hover:text-[var(--pg-cyan)] hover:bg-white/5 transition-colors ml-auto"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Independent Scrollable Menu */}
        <nav aria-label="Main terminal navigation" className="flex-1 overflow-y-auto pg-scrollbar py-2 px-2 space-y-2">
          {visibleGroups.map((group) => {
            const isOpen = collapsed || expandedGroups[group.id] !== false;
            return (
              <div key={group.id} className="space-y-0.5">
                {!collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between px-2 py-1.5 text-[10px] font-semibold tracking-wider text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] transition-colors rounded"
                  >
                    <span className="truncate">{group.title}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                  </button>
                ) : (
                  <div className="my-2 border-t border-[var(--pg-border)]" />
                )}

                {isOpen && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = ICON_MAP[item.icon] || Activity;
                      const active = activePage === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          title={collapsed ? item.label : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`group relative w-full flex items-center ${
                            collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5'
                          } rounded text-left text-[12.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[#00E89A]/12 text-[var(--pg-bull)] ring-1 ring-inset ring-[#00E89A]/35'
                              : 'text-[var(--pg-text-muted)] hover:text-[var(--pg-text)] hover:bg-black/5 dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-text-muted)] group-hover:text-[var(--pg-cyan)]'
                            }`}
                          />
                          {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Compact Mode Disclosure */}
        {!collapsed && (
          <div className="px-3 py-2 border-t border-[var(--pg-border)] text-[10px] text-[var(--pg-text-muted)] leading-snug shrink-0">
            <div className="font-mono text-[var(--pg-warn)] font-medium">DEMO ANALYTICS FEED</div>
            <div className="mt-0.5 opacity-80">Analytical tools only — not SEBI-registered investment advice.</div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out h-[calc(100vh-48px)] sticky top-12 z-20 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[250px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile & Tablet Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[270px] max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
