import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookmarkPlus, Download, Search } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { buildupLabel } from '../engine/marketMath.ts';
import type { MarketQuote } from '../engine/types.ts';
import type { PageId } from '../navigation.ts';

type SortKey = 'symbol' | 'ltp' | 'changePct' | 'volume' | 'relativeStrength' | 'oiChangePct' | 'signalStrength';

const formatVol = (v: number) =>
  v >= 10_000_000 ? `${(v / 10_000_000).toFixed(2)}Cr` : v >= 100_000 ? `${(v / 100_000).toFixed(1)}L` : v.toLocaleString('en-IN');

export const ScannersPage: React.FC<{ mode: PageId }> = ({ mode }) => {
  const { snapshot, openStockDetails, openStockDrawer, addSavedScan, pushToast } = useTerminal();

  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('ALL');
  const [buildupFilter, setBuildupFilter] = useState('ALL');
  const [minStrength, setMinStrength] = useState(0);
  const [minVolRatio, setMinVolRatio] = useState(mode === 'unusual-volume' ? 1.3 : 0);
  const [sortKey, setSortKey] = useState<SortKey>(
    mode === 'top-gainers' || mode === 'top-losers' ? 'changePct' : mode === 'unusual-volume' ? 'volume' : 'signalStrength',
  );
  const [sortAsc, setSortAsc] = useState(mode === 'top-losers');
  const [page, setPage] = useState(1);
  const [scanName, setScanName] = useState('');
  const pageSize = 12;

  const isBearishMode = mode === 'bearish-scanner' || mode === 'top-losers';
  const isBullishMode = mode === 'bullish-scanner' || mode === 'top-gainers';

  const titleMap: Partial<Record<PageId, { title: string; subtitle: string }>> = {
    'bullish-scanner': { title: 'Bullish Momentum & Long Build-Up Scanner', subtitle: 'Equities exhibiting positive relative strength, long build-up, or short covering with volume confirmation.' },
    'bearish-scanner': { title: 'Bearish Breakdown & Short Build-Up Scanner', subtitle: 'Equities showing bearish momentum, short build-up, weakness scores, and supply zone rejection.' },
    'stock-screener': { title: 'Multi-Factor Stock Screener', subtitle: 'Filter the entire NSE/BSE universe across price change, futures OI build-up, volume ratio, and strength.' },
    'all-stocks': { title: 'All Tracked NSE/BSE Equities', subtitle: 'Complete seeded Indian equity universe with real-time demo stream telemetry.' },
    'fno-stocks': { title: 'NSE F&O Derivatives Universe', subtitle: 'Futures & Options eligible stocks with live OI delta and build-up classification.' },
    'top-gainers': { title: 'Top Intraday Gainers', subtitle: 'Strongest percentage movers ranked dynamically by intraday performance.' },
    'top-losers': { title: 'Top Intraday Losers', subtitle: 'Steepest intraday decliners ranked by percentage weakness and selling participation.' },
    'unusual-volume': { title: 'Unusual Volume Scanner', subtitle: 'Stocks trading significantly above their baseline session volume profile.' },
  };
  const header = titleMap[mode] ?? { title: 'Market Scanner', subtitle: 'Dynamic quantitative stock ranking.' };

  const sectors = snapshot?.sectors ?? [];

  const filtered = useMemo(() => {
    const quotes = snapshot?.quotes ?? [];
    const q = search.trim().toLowerCase();

    return quotes
      .filter((item) => {
        if (mode === 'bullish-scanner' && !(item.direction === 'BULLISH' || item.changePct > 0)) return false;
        if (mode === 'bearish-scanner' && !(item.direction === 'BEARISH' || item.changePct < 0)) return false;
        if (mode === 'fno-stocks' && !item.isFno) return false;
        if (mode === 'top-gainers' && item.changePct <= 0) return false;
        if (mode === 'top-losers' && item.changePct >= 0) return false;
        if (sector !== 'ALL' && item.sector !== sector) return false;
        if (buildupFilter !== 'ALL' && item.buildup !== buildupFilter) return false;
        if (item.signalStrength < minStrength) return false;
        if (item.volumeRatio < minVolRatio) return false;
        if (q && !item.symbol.toLowerCase().includes(q) && !item.companyName.toLowerCase().includes(q) && !item.sector.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
      });
  }, [snapshot, mode, search, sector, buildupFilter, minStrength, minVolRatio, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Symbol', 'Company', 'Sector', 'LTP', 'Change%', 'Volume', 'VolRatio', 'RS', 'OIChg%', 'BuildUp', 'SignalStrength', 'Timeframe', 'UpdatedAt'];
    const rows = filtered.map((q: MarketQuote) => [
      q.symbol,
      `"${q.companyName}"`,
      q.sector,
      q.ltp.toFixed(2),
      q.changePct.toFixed(2),
      q.volume,
      q.volumeRatio.toFixed(2),
      q.relativeStrength,
      q.oiChangePct.toFixed(2),
      q.buildup,
      q.signalStrength,
      q.timeframe,
      q.updatedAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsegrid-${mode}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Exported ${filtered.length} rows to CSV`, 'success');
  };

  const handleSaveScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = scanName.trim() || `${header.title} (${sector})`;
    await addSavedScan(label, mode, { sector, buildupFilter, minStrength, minVolRatio });
    setScanName('');
  };

  const SortIndicator = ({ col }: { col: SortKey }) =>
    sortKey === col ? (sortAsc ? <ArrowUp className="w-3 h-3 inline ml-0.5" /> : <ArrowDown className="w-3 h-3 inline ml-0.5" />) : null;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-[var(--pg-text)]">{header.title}</h1>
          <p className="text-xs text-[var(--pg-text-muted)] mt-0.5">{header.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded border border-[var(--pg-border)] bg-[var(--pg-card)] hover:border-[var(--pg-cyan)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[var(--pg-cyan)]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--pg-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search symbol or company..."
              aria-label="Search scanner stocks"
              className="h-8 pl-8 pr-3 w-48 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)] focus:outline-none focus:border-[var(--pg-cyan)]"
            />
          </div>

          <select
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setPage(1);
            }}
            aria-label="Sector filter"
            className="h-8 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
          >
            <option value="ALL">All Sectors</option>
            {sectors.map((s) => (
              <option key={s.sector} value={s.sector}>{s.sector}</option>
            ))}
          </select>

          <select
            value={buildupFilter}
            onChange={(e) => {
              setBuildupFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Derivatives build-up filter"
            className="h-8 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
          >
            <option value="ALL">All OI Regimes</option>
            <option value="LONG_BUILDUP">Long Build-Up</option>
            <option value="SHORT_BUILDUP">Short Build-Up</option>
            <option value="SHORT_COVERING">Short Covering</option>
            <option value="LONG_UNWINDING">Long Unwinding</option>
          </select>

          <select
            value={minStrength}
            onChange={(e) => {
              setMinStrength(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Minimum signal strength"
            className="h-8 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
          >
            <option value={0}>Strength: All</option>
            <option value={60}>≥ 60</option>
            <option value={75}>≥ 75</option>
            <option value={85}>≥ 85</option>
          </select>

          <select
            value={minVolRatio}
            onChange={(e) => {
              setMinVolRatio(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Minimum volume ratio"
            className="h-8 px-2.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
          >
            <option value={0}>Vol Ratio: All</option>
            <option value={1.1}>≥ 1.1x Avg</option>
            <option value={1.4}>≥ 1.4x Avg</option>
            <option value={1.8}>≥ 1.8x Avg</option>
          </select>
        </div>

        {/* Save Scan Preset */}
        <form onSubmit={handleSaveScan} className="flex items-center gap-1.5">
          <input
            type="text"
            value={scanName}
            onChange={(e) => setScanName(e.target.value)}
            placeholder="Preset name..."
            aria-label="Save current scanner filters as preset"
            className="h-8 px-2.5 w-36 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)] text-xs text-[var(--pg-text)]"
          />
          <button
            type="submit"
            className="h-8 px-2.5 rounded bg-[#22C9D6]/15 border border-[#22C9D6]/40 text-[var(--pg-cyan)] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#22C9D6]/25"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save Scan
          </button>
        </form>
      </div>

      {/* Sortable Scanner Table */}
      <div
        className={`rounded border bg-[var(--pg-card)] overflow-x-auto pg-scrollbar ${
          isBullishMode
            ? 'border-[#00E89A]/35'
            : isBearishMode
              ? 'border-[#FF416B]/35'
              : 'border-[var(--pg-border)]'
        }`}
      >
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text-muted)] font-mono text-[11px]">
              <th className="text-left py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('symbol')} className="hover:text-[var(--pg-text)]">
                  Symbol <SortIndicator col="symbol" />
                </button>
              </th>
              <th className="text-left py-2.5 px-3">Company & Sector</th>
              <th className="text-right py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('ltp')} className="hover:text-[var(--pg-text)]">
                  LTP (₹) <SortIndicator col="ltp" />
                </button>
              </th>
              <th className="text-right py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('changePct')} className="hover:text-[var(--pg-text)]">
                  Chg % <SortIndicator col="changePct" />
                </button>
              </th>
              <th className="text-right py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('volume')} className="hover:text-[var(--pg-text)]">
                  Volume <SortIndicator col="volume" />
                </button>
              </th>
              <th className="text-right py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('relativeStrength')} className="hover:text-[var(--pg-text)]">
                  {isBearishMode ? 'Weakness' : 'Rel Str'} <SortIndicator col="relativeStrength" />
                </button>
              </th>
              <th className="text-right py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('oiChangePct')} className="hover:text-[var(--pg-text)]">
                  OI Chg % <SortIndicator col="oiChangePct" />
                </button>
              </th>
              <th className="text-left py-2.5 px-3">Signal & Build-Up</th>
              <th className="text-left py-2.5 px-3">{isBearishMode ? 'Supply / R1' : 'Demand / S1'}</th>
              <th className="text-right py-2.5 px-3">
                <button type="button" onClick={() => toggleSort('signalStrength')} className="hover:text-[var(--pg-text)]">
                  Strength <SortIndicator col="signalStrength" />
                </button>
              </th>
              <th className="text-right py-2.5 px-3">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pg-border)]">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-10 text-center text-[var(--pg-text-muted)]">
                  No stocks match the active scanner criteria. Broaden your filters above.
                </td>
              </tr>
            ) : (
              paginated.map((q) => {
                const up = q.changePct >= 0;
                const weaknessScore = 100 - q.relativeStrength;
                return (
                  <tr
                    key={q.symbol}
                    onClick={() => openStockDetails(q.symbol)}
                    className={`cursor-pointer transition-colors ${
                      up ? 'hover:bg-[#00E89A]/[0.05]' : 'hover:bg-[#FF416B]/[0.05]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-[var(--pg-text)]">
                      <div className="flex items-center gap-1.5">
                        <span>{q.symbol}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openStockDrawer(q.symbol);
                          }}
                          className="text-[10px] text-[var(--pg-cyan)] hover:underline font-normal"
                        >
                          Quick
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[var(--pg-text)] font-medium truncate max-w-[180px]">{q.companyName}</div>
                      <div className="text-[10.5px] font-mono text-[var(--pg-text-muted)]">{q.sector} · {q.timeframe}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">₹{q.ltp.toFixed(2)}</td>
                    <td className={`py-2.5 px-3 text-right font-mono font-bold ${up ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                      {up ? '+' : ''}{q.changePct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <div>{formatVol(q.volume)}</div>
                      <div className="text-[10px] text-[var(--pg-text-muted)]">{q.volumeRatio.toFixed(2)}x avg</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">
                      {isBearishMode ? (
                        <span className="text-[var(--pg-bear)]">{weaknessScore}/100</span>
                      ) : (
                        <span className={q.relativeStrength >= 55 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-text-muted)]'}>
                          {q.relativeStrength}/100
                        </span>
                      )}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono ${q.oiChangePct >= 0 ? 'text-[var(--pg-cyan)]' : 'text-[var(--pg-warn)]'}`}>
                      {q.oiChangePct >= 0 ? '+' : ''}{q.oiChangePct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3">
                      <div className={`font-mono text-[11px] font-semibold ${up ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}`}>
                        {buildupLabel(q.buildup)}
                      </div>
                      <div className="text-[10.5px] text-[var(--pg-text-muted)]">{q.signalCategory}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--pg-warn)]">
                      {isBearishMode
                        ? `₹${q.levels.supplyLow.toFixed(0)}–${q.levels.supplyHigh.toFixed(0)} (R1 ${q.levels.r1.toFixed(0)})`
                        : `₹${q.levels.demandLow.toFixed(0)}–${q.levels.demandHigh.toFixed(0)} (S1 ${q.levels.s1.toFixed(0)})`}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <div className="inline-flex items-center gap-1.5">
                        <div className="w-12 h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={up ? 'h-full bg-[#00E89A]' : 'h-full bg-[#FF416B]'}
                            style={{ width: `${q.signalStrength}%` }}
                          />
                        </div>
                        <span className="font-bold">{q.signalStrength}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[10.5px] text-[var(--pg-text-muted)]">
                      {q.updatedAt.slice(11, 19)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs font-mono text-[var(--pg-text-muted)]">
        <span>
          Showing {(safePage - 1) * pageSize + (paginated.length ? 1 : 0)}–{(safePage - 1) * pageSize + paginated.length} of {filtered.length} instruments
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded border border-[var(--pg-border)] disabled:opacity-40 hover:border-[var(--pg-cyan)]"
          >
            Prev
          </button>
          <span className="px-2">
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-2.5 py-1 rounded border border-[var(--pg-border)] disabled:opacity-40 hover:border-[var(--pg-cyan)]"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};
