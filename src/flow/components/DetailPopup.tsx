import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { ArrowRight, ExternalLink, Pin, X } from 'lucide-react';
import type { Timeframe } from '../../engine/types.ts';
import type { PopupAnchor, RadarCandle, Stock } from '../types.ts';
import { usePopupStockCandles } from '../useFlowData.ts';
import { PaywallOverlay } from './PaywallOverlay.tsx';

interface DetailPopupProps {
  stock: Stock | null;
  anchor: PopupAnchor | null;
  isPinned: boolean;
  isLocked: boolean;
  initialTimeframe: Timeframe;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onClose: () => void;
  onOpenFullAnalysis: (symbol: string) => void;
  onUnlock: () => void;
}

const POPUP_TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D'];

function formatCompactOi(oi: number): string {
  if (!Number.isFinite(oi) || oi <= 0) return 'N/A';
  if (oi >= 10_000_000) return `${(oi / 10_000_000).toFixed(2)}Cr`;
  if (oi >= 100_000) return `${(oi / 100_000).toFixed(1)}L`;
  if (oi >= 1_000) return `${(oi / 1_000).toFixed(1)}K`;
  return String(oi);
}

/** Interactive Lightweight Charts candlestick chart inside DetailPopup with OB box, Z, S1/S2/S3, R1/R2 & pulsing dot */
const PopupCandleChart: React.FC<{
  candles: RadarCandle[];
  stock: Stock;
  isLocked: boolean;
  onUnlock: () => void;
}> = ({ candles, stock, isLocked, onUnlock }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [overlayCoords, setOverlayCoords] = useState<{
    obTop: number;
    obHeight: number;
    lastY: number | null;
    r1Y: number | null;
    r2Y: number | null;
    zY: number | null;
    s1Y: number | null;
    s2Y: number | null;
    s3Y: number | null;
  } | null>(null);

  const isBull = stock.side === 'bull';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(el, {
      width: el.clientWidth || 380,
      height: 176,
      layout: {
        background: { type: ColorType.Solid, color: '#05090E' },
        textColor: '#8B98A5',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 9,
      },
      grid: {
        vertLines: { color: 'rgba(154, 164, 178, 0.06)' },
        horzLines: { color: 'rgba(154, 164, 178, 0.07)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(230,237,243,0.22)', style: LineStyle.Dashed },
        horzLine: { color: 'rgba(230,237,243,0.22)', style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: 'rgba(255,255,255,0.08)',
        scaleMargins: { top: 0.14, bottom: 0.22 },
      },
      timeScale: {
        borderColor: 'rgba(255,255,255,0.08)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: false, pressedMouseMove: true },
      handleScale: { mouseWheel: false, pinch: false },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00E08A',
      downColor: '#FF2D55',
      borderVisible: false,
      wickUpColor: '#00E08A',
      wickDownColor: '#FF2D55',
      lastValueVisible: true,
      priceLineVisible: false,
    });

    // Ensure strictly ascending unique timestamps for lightweight-charts
    const sorted = [...candles].sort((a, b) => a.t - b.t);
    const deduped: RadarCandle[] = [];
    for (const c of sorted) {
      if (deduped.length === 0 || c.t > deduped[deduped.length - 1].t) {
        deduped.push(c);
      }
    }

    candleSeries.setData(
      deduped.map((c) => ({
        time: c.t as UTCTimestamp,
        open: c.o,
        high: c.h,
        low: c.l,
        close: c.c,
      })),
    );

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale('vol').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volSeries.setData(
      deduped.map((c) => ({
        time: c.t as UTCTimestamp,
        value: c.v ?? 100000,
        color: c.c >= c.o ? 'rgba(0, 224, 138, 0.28)' : 'rgba(255, 45, 85, 0.28)',
      })),
    );

    // Price level lines: R2, R1, Z, S1, S2, S3
    const addLine = (price: number | undefined, color: string, title: string, style = LineStyle.Dashed) => {
      if (price === undefined || !Number.isFinite(price)) return;
      candleSeries.createPriceLine({
        price,
        color,
        lineWidth: 1,
        lineStyle: style,
        axisLabelVisible: false,
        title,
      });
    };

    addLine(stock.r2, 'rgba(0, 224, 138, 0.72)', 'R2', LineStyle.Dashed);
    addLine(stock.r1, 'rgba(0, 224, 138, 0.85)', 'R1', LineStyle.Dashed);
    addLine((stock.zone.low + stock.zone.high) / 2, 'rgba(230, 237, 243, 0.75)', 'Z', LineStyle.Dotted);
    addLine(stock.s1, 'rgba(245, 179, 1, 0.88)', 'S1', LineStyle.Dashed);
    addLine(stock.s2, 'rgba(245, 179, 1, 0.62)', 'S2', LineStyle.Dashed);
    addLine(stock.s3, 'rgba(245, 179, 1, 0.42)', 'S3', LineStyle.SparseDotted);

    chart.timeScale().fitContent();
    chartRef.current = chart;

    const computeCoords = () => {
      const yObHigh = candleSeries.priceToCoordinate(stock.ob.high);
      const yObLow = candleSeries.priceToCoordinate(stock.ob.low);
      const lastClose = deduped[deduped.length - 1]?.c ?? stock.ltp;
      const lastY = candleSeries.priceToCoordinate(lastClose);
      setOverlayCoords({
        obTop: yObHigh !== null && yObLow !== null ? Math.min(yObHigh, yObLow) : 84,
        obHeight: yObHigh !== null && yObLow !== null ? Math.max(10, Math.abs(yObLow - yObHigh)) : 18,
        lastY: lastY ?? null,
        r1Y: candleSeries.priceToCoordinate(stock.r1),
        r2Y: stock.r2 !== undefined ? candleSeries.priceToCoordinate(stock.r2) : null,
        zY: candleSeries.priceToCoordinate((stock.zone.low + stock.zone.high) / 2),
        s1Y: candleSeries.priceToCoordinate(stock.s1),
        s2Y: stock.s2 !== undefined ? candleSeries.priceToCoordinate(stock.s2) : null,
        s3Y: candleSeries.priceToCoordinate(stock.s3),
      });
    };

    const timer = setTimeout(computeCoords, 30);

    const ro = new ResizeObserver(() => {
      if (!el || !chartRef.current) return;
      chartRef.current.applyOptions({ width: el.clientWidth });
      computeCoords();
    });
    ro.observe(el);

    return () => {
      clearTimeout(timer);
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, stock.symbol, stock.ob.high, stock.ob.low, stock.r1, stock.r2, stock.s1, stock.s2, stock.s3, stock.zone.low, stock.zone.high, stock.ltp]);

  return (
    <div className="relative rounded-md border border-white/[0.08] bg-[#05090E] overflow-hidden">
      <div ref={containerRef} className="w-full h-[176px]" />

      {/* Translucent Order Block rectangle overlay + pulsing last-price dot */}
      {overlayCoords && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute left-0 right-12 border-y flex items-center justify-end pr-2"
            style={{
              top: `${Math.max(4, Math.min(150, overlayCoords.obTop))}px`,
              height: `${Math.min(36, overlayCoords.obHeight)}px`,
              backgroundColor: isBull ? 'rgba(0, 224, 138, 0.14)' : 'rgba(255, 45, 85, 0.14)',
              borderColor: isBull ? 'rgba(0, 224, 138, 0.45)' : 'rgba(255, 45, 85, 0.45)',
            }}
          >
            <span className="font-mono text-[8.5px] font-bold text-[#E6EDF3]/90">OB</span>
          </div>

          {/* Pulsing last-price dot */}
          {overlayCoords.lastY !== null && (
            <div
              className="absolute right-[54px] -translate-y-1/2 flex items-center justify-center"
              style={{ top: `${Math.max(8, Math.min(168, overlayCoords.lastY))}px` }}
            >
              <span
                className="absolute w-4 h-4 rounded-full animate-radar-ring"
                style={{ backgroundColor: isBull ? 'rgba(0,224,138,0.32)' : 'rgba(255,45,85,0.32)' }}
              />
              <span className="relative w-2 h-2 rounded-full bg-white shadow-[0_0_8px_#fff]" />
            </div>
          )}
        </div>
      )}

      {/* Centered dark ACCESS LOCKED pill for Free plan */}
      <PaywallOverlay locked={isLocked} onUnlock={onUnlock} />
    </div>
  );
};

/**
 * Reference Image 2 Futuristic Hover / Pin Stock Detail Popup (420px desktop, Bottom Sheet on <768px).
 */
export const DetailPopup: React.FC<DetailPopupProps> = ({
  stock,
  anchor,
  isPinned,
  isLocked,
  initialTimeframe,
  onMouseEnter,
  onMouseLeave,
  onClose,
  onOpenFullAnalysis,
  onUnlock,
}) => {
  const [popupTf, setPopupTf] = useState<Timeframe>(initialTimeframe);
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    setPopupTf(initialTimeframe);
  }, [initialTimeframe, stock?.symbol]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { data: queriedCandles } = usePopupStockCandles(stock, popupTf);
  const candles = queriedCandles && queriedCandles.length > 0 ? queriedCandles : stock?.candles ?? [];

  // Smart auto-flip positioning so the 420x420 popup never clips outside the viewport
  const desktopStyle = useMemo<React.CSSProperties>(() => {
    if (!anchor || isMobile) return {};
    const popupW = 424;
    const popupH = 445;
    const margin = 14;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

    let left = anchor.preferredSide === 'left' ? anchor.x - popupW - 18 : anchor.x + 18;
    if (left + popupW > vw - margin) {
      left = anchor.x - popupW - 18;
    }
    if (left < margin) {
      left = Math.min(vw - popupW - margin, anchor.x + 18);
    }
    left = Math.max(margin, Math.min(vw - popupW - margin, left));

    let top = anchor.y - popupH * 0.42;
    top = Math.max(margin + 46, Math.min(vh - popupH - margin, top));

    return {
      position: 'fixed',
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      width: `${popupW}px`,
      zIndex: 60,
    };
  }, [anchor, isMobile]);

  const isBull = stock?.side === 'bull';
  const accent = isBull ? '#00E08A' : '#FF2D55';
  const blurClass = isLocked ? 'radar-paywall-blur' : '';

  // Mini sparkline polyline points for popup header
  const sparkPoints = useMemo(() => {
    const arr = stock?.sparkline ?? [];
    if (arr.length < 2) return '';
    const min = Math.min(...arr);
    const max = Math.max(...arr);
    const span = Math.max(0.01, max - min);
    return arr
      .map((v, i) => {
        const x = (i / (arr.length - 1)) * 78;
        const y = 20 - ((v - min) / span) * 16;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [stock?.sparkline]);

  const vwapDeltaText = stock
    ? `${stock.oiDelta >= 0 ? '+' : ''}${stock.oiDelta.toFixed(1)}% · ${stock.ltp >= stock.vwap ? 'above VWAP' : 'below VWAP'}`
    : 'N/A';

  return (
    <AnimatePresence>
      {stock && (
        <>
          {/* Backdrop on mobile bottom sheet or when pinned on desktop */}
          {isMobile && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs"
            />
          )}

          <motion.div
            key={stock.symbol}
            role="dialog"
            aria-label={`${stock.symbol} institutional flow detail`}
            data-testid="flow-detail-popup"
            data-symbol={stock.symbol}
            data-pinned={isPinned ? 'true' : 'false'}
            initial={isMobile ? { y: '100%', opacity: 0.85 } : { opacity: 0, scale: 0.96, y: 4 }}
            animate={isMobile ? { y: 0, opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobile ? { y: '100%', opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34, duration: 0.18 }}
            style={
              isMobile
                ? { position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 60 }
                : desktopStyle
            }
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            onClick={(e) => e.stopPropagation()}
            className={`overflow-hidden border backdrop-blur-[10px] text-[#E6EDF3] ${
              isMobile ? 'rounded-t-2xl max-h-[86vh] overflow-y-auto' : 'rounded-[12px]'
            } ${
              isBull
                ? 'border-[#00E08A]/50 bg-[#071015]/95 shadow-[0_14px_50px_rgba(0,0,0,0.8),0_0_28px_rgba(0,224,138,0.22)]'
                : 'border-[#FF2D55]/50 bg-[#12080E]/95 shadow-[0_14px_50px_rgba(0,0,0,0.8),0_0_28px_rgba(255,45,85,0.22)]'
            }`}
          >
            {/* Mobile sheet grab handle */}
            {isMobile && (
              <div className="flex justify-center pt-2 pb-1">
                <span className="w-10 h-1 rounded-full bg-white/20" />
              </div>
            )}

            {/* Header: Logo/Initial, Symbol, Sector, LTP, % Change, Sparkline */}
            <div className="px-3.5 pt-3 pb-2 border-b border-white/[0.08]">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-[6px] font-mono font-bold text-xs flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${accent}20`,
                      border: `1px solid ${accent}70`,
                      color: accent,
                    }}
                  >
                    {stock.symbol.slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`font-mono font-bold text-sm text-[#E6EDF3] ${blurClass}`}>
                        {stock.symbol}
                      </span>
                      <span
                        className={`px-1.5 py-[1px] rounded-[3px] font-mono text-[8.5px] font-bold uppercase ${
                          isBull ? 'bg-[#00E08A] text-[#03150E]' : 'bg-[#FF2D55] text-white'
                        }`}
                      >
                        {isBull ? 'BULL' : 'BEAR'} #{stock.rank}
                      </span>
                      {isPinned && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-[#F5B301]">
                          <Pin className="w-2.5 h-2.5" /> PINNED
                        </span>
                      )}
                    </div>
                    <div className={`text-[10.5px] text-[#9AA4B2] truncate ${blurClass}`}>
                      {stock.companyName} · {stock.sector}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Small Sparkline */}
                  {sparkPoints && (
                    <svg width="80" height="24" viewBox="0 0 80 24" className="overflow-visible" aria-hidden="true">
                      <polyline
                        fill="none"
                        stroke={accent}
                        strokeWidth="1.5"
                        points={sparkPoints}
                      />
                    </svg>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close stock detail popup"
                    className="p-1 rounded text-[#9AA4B2] hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Price, Signed Change, Signal Strength & Exact Build-Up Row */}
              <div className="mt-2 flex items-baseline justify-between gap-2 font-mono">
                <div className={`text-sm font-bold text-[#E6EDF3] ${blurClass}`}>
                  ₹{stock.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  <span className="ml-1.5 text-[10.5px] font-semibold" style={{ color: accent }}>
                    {stock.changeAbs >= 0 ? '+' : ''}
                    {stock.changeAbs.toFixed(2)} ({stock.changePct >= 0 ? '+' : ''}
                    {stock.changePct.toFixed(2)}%)
                  </span>
                </div>
                <div className="text-[10px] font-semibold shrink-0" style={{ color: accent }}>
                  {stock.buildupCategory.replace('_', ' ')} · {stock.signalTime}
                </div>
              </div>
            </div>

            {/* Structured Two-Column Metrics Grid (exact Reference Image 2 columns) */}
            <div className="px-3.5 py-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[10px] border-b border-white/[0.08]">
              {/* Left Column: RANK, OI, VWAP, Z/S1, R:R */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">RANK</span>
                  <span className="font-semibold text-[#E6EDF3]">
                    #{stock.rank} · {stock.sector}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">OI</span>
                  <span className={`font-semibold text-[#E6EDF3] truncate ${blurClass}`}>
                    {formatCompactOi(stock.oi)} · {stock.buildUp}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">VWAP</span>
                  <span className={`font-semibold text-[#E6EDF3] ${blurClass}`}>
                    ₹{stock.vwap.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">Z/S1</span>
                  <span className={`font-semibold text-[#F5B301] truncate ${blurClass}`}>
                    {stock.zone.low.toFixed(0)}–{stock.zone.high.toFixed(0)} / {stock.s1.toFixed(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">R:R</span>
                  <span className={`font-bold text-[#00E08A] ${blurClass}`}>
                    1:{stock.rr.toFixed(1)}
                  </span>
                </div>
              </div>

              {/* Right Column: CONV, Δ, OB, R1/R2, RULE */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[#9AA4B2]">CONV</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#E6EDF3]">{stock.conviction}</span>
                    <span className="w-10 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${stock.conviction}%`, backgroundColor: accent }}
                      />
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">Δ</span>
                  <span className={`font-semibold truncate ${blurClass}`} style={{ color: accent }}>
                    {vwapDeltaText}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">OB</span>
                  <span className={`font-semibold text-[#E6EDF3] ${blurClass}`}>
                    {stock.ob.low.toFixed(0)}–{stock.ob.high.toFixed(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">R1/R2</span>
                  <span className={`font-semibold ${blurClass}`} style={{ color: '#00E08A' }}>
                    {stock.r1.toFixed(0)} / {(stock.r2 ?? stock.r1).toFixed(0)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[#9AA4B2]">RULE</span>
                  <span className="font-semibold text-[#E6EDF3] truncate">{stock.rule}</span>
                </div>
              </div>
            </div>

            {/* Chart Section + Timeframe Selector */}
            <div className="px-3.5 pt-2 pb-2.5">
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <div className="flex items-center gap-0.5" role="group" aria-label="Popup chart timeframe">
                  {POPUP_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setPopupTf(tf)}
                      className={`px-1.5 py-0.5 rounded font-mono text-[9px] transition-colors ${
                        popupTf === tf
                          ? 'bg-white/15 text-white font-bold'
                          : 'text-[#9AA4B2] hover:text-white'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[8.5px] text-[#9AA4B2]">
                  {stock.isBackendLive ? 'DEMO FEED' : 'DERIVED'}
                </span>
              </div>

              <PopupCandleChart
                candles={candles}
                stock={stock}
                isLocked={isLocked}
                onUnlock={onUnlock}
              />
            </div>

            {/* Footer: Full Analysis + Unlock for ₹22 a day → */}
            <div className="px-3.5 py-2.5 bg-white/[0.025] border-t border-white/[0.08] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onOpenFullAnalysis(stock.symbol)}
                className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#9AA4B2] hover:text-[#E6EDF3] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Full Analysis</span>
              </button>

              <button
                type="button"
                onClick={onUnlock}
                data-testid="popup-unlock-cta"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#A78BFA] hover:text-[#C4B5FD] transition-colors whitespace-nowrap"
              >
                <span>Unlock for ₹22 a day</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
