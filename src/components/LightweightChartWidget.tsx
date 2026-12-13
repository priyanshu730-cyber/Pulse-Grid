import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { Minus, Plus, Trash2 } from 'lucide-react';
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateVWAP,
} from '../engine/marketMath.ts';
import type {
  LiquidityLevel,
  OhlcCandle,
  OrderBlockZone,
  SupportResistanceLevels,
  Timeframe,
} from '../engine/types.ts';
import { useTerminal } from '../context/TerminalContext.tsx';

const TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1D'];

interface Props {
  symbol: string;
  candles: OhlcCandle[];
  timeframe: Timeframe;
  onTimeframeChange?: (tf: Timeframe) => void;
  orderBlocks?: OrderBlockZone[];
  liquidity?: LiquidityLevel[];
  levels?: SupportResistanceLevels;
  height?: number;
}

export const LightweightChartWidget: React.FC<Props> = ({
  symbol,
  candles,
  timeframe,
  onTimeframeChange,
  orderBlocks = [],
  liquidity = [],
  levels,
  height = 420,
}) => {
  const { theme } = useTerminal();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [showEma9, setShowEma9] = useState(true);
  const [showEma21, setShowEma21] = useState(true);
  const [showSma20, setShowSma20] = useState(false);
  const [showVwap, setShowVwap] = useState(true);
  const [showBb, setShowBb] = useState(false);
  const [showOb, setShowOb] = useState(true);
  const [showSr, setShowSr] = useState(true);
  const [showLiq, setShowLiq] = useState(false);
  const [drawnLevels, setDrawnLevels] = useState<number[]>([]);
  const [drawInput, setDrawInput] = useState('');

  const indicators = useMemo(() => {
    const closes = candles.map((c) => c.close);
    return {
      sma20: calculateSMA(closes, 20),
      ema9: calculateEMA(closes, 9),
      ema21: calculateEMA(closes, 21),
      vwap: calculateVWAP(candles),
      bb: calculateBollingerBands(closes, 20, 2),
      rsi: calculateRSI(closes, 14),
      macd: calculateMACD(closes),
    };
  }, [candles]);

  const latestRsi = useMemo(() => {
    for (let i = indicators.rsi.length - 1; i >= 0; i--) {
      if (indicators.rsi[i] !== null) return indicators.rsi[i];
    }
    return null;
  }, [indicators.rsi]);

  const latestMacd = useMemo(() => {
    for (let i = indicators.macd.macd.length - 1; i >= 0; i--) {
      if (indicators.macd.macd[i] !== null && indicators.macd.signal[i] !== null) {
        return {
          macd: indicators.macd.macd[i]!,
          signal: indicators.macd.signal[i]!,
          hist: indicators.macd.histogram[i] ?? 0,
        };
      }
    }
    return null;
  }, [indicators.macd]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const isDark = theme === 'dark';
    const chart = createChart(el, {
      width: el.clientWidth || 720,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#070C11' : '#FFFFFF' },
        textColor: isDark ? '#87969E' : '#475569',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(34,201,214,0.06)' : 'rgba(15,23,42,0.06)' },
        horzLines: { color: isDark ? 'rgba(34,201,214,0.06)' : 'rgba(15,23,42,0.06)' },
      },
      crosshair: {
        vertLine: { color: 'rgba(34,201,214,0.45)', labelBackgroundColor: '#0C151B' },
        horzLine: { color: 'rgba(34,201,214,0.45)', labelBackgroundColor: '#0C151B' },
      },
      rightPriceScale: {
        borderColor: isDark ? 'rgba(135,150,158,0.2)' : 'rgba(15,23,42,0.12)',
      },
      timeScale: {
        borderColor: isDark ? 'rgba(135,150,158,0.2)' : 'rgba(15,23,42,0.12)',
        timeVisible: timeframe !== '1D',
      },
    });
    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00E89A',
      downColor: '#FF416B',
      borderUpColor: '#00E89A',
      borderDownColor: '#FF416B',
      wickUpColor: '#00E89A',
      wickDownColor: '#FF416B',
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    // Volume histogram at bottom 18%
    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    volSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(0, 232, 154, 0.28)' : 'rgba(255, 65, 107, 0.28)',
      })),
    );

    const addLineOverlay = (values: (number | null)[], color: string, lineWidth: 1 | 2 = 1, dashed = false) => {
      const series = chart.addSeries(LineSeries, {
        color,
        lineWidth,
        lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const data = candles
        .map((c, i) => (values[i] !== null ? { time: c.time as UTCTimestamp, value: values[i]! } : null))
        .filter((d): d is { time: UTCTimestamp; value: number } => d !== null);
      series.setData(data);
    };

    if (showEma9) addLineOverlay(indicators.ema9, '#22C9D6', 1);
    if (showEma21) addLineOverlay(indicators.ema21, '#FFC857', 1);
    if (showSma20) addLineOverlay(indicators.sma20, '#A78BFA', 1, true);
    if (showVwap) addLineOverlay(indicators.vwap, '#ECF5F5', 1, true);
    if (showBb) {
      addLineOverlay(indicators.bb.upper, 'rgba(34,201,214,0.55)', 1, true);
      addLineOverlay(indicators.bb.lower, 'rgba(34,201,214,0.55)', 1, true);
    }

    if (showSr && levels) {
      candleSeries.createPriceLine({ price: levels.r1, color: '#FF416B', lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'R1' });
      candleSeries.createPriceLine({ price: levels.r2, color: 'rgba(255,65,107,0.65)', lineWidth: 1, lineStyle: LineStyle.Dotted, title: 'R2' });
      candleSeries.createPriceLine({ price: levels.s1, color: '#00E89A', lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'S1' });
      candleSeries.createPriceLine({ price: levels.s2, color: 'rgba(0,232,154,0.65)', lineWidth: 1, lineStyle: LineStyle.Dotted, title: 'S2' });
    }

    if (showOb) {
      orderBlocks.slice(0, 3).forEach((ob) => {
        const col = ob.type === 'BULLISH' ? '#00E89A' : '#FF416B';
        candleSeries.createPriceLine({
          price: ob.midpoint,
          color: col,
          lineWidth: 1,
          lineStyle: LineStyle.Solid,
          title: `${ob.type === 'BULLISH' ? 'BULL' : 'BEAR'} OB (${ob.status})`,
        });
      });
    }

    if (showLiq) {
      liquidity.slice(0, 4).forEach((lz) => {
        candleSeries.createPriceLine({
          price: lz.price,
          color: '#FFC857',
          lineWidth: 1,
          lineStyle: LineStyle.LargeDashed,
          title: `${lz.kind}${lz.swept ? ' SWEPT' : ''}`,
        });
      });
    }

    drawnLevels.forEach((lvl) => {
      candleSeries.createPriceLine({
        price: lvl,
        color: '#22C9D6',
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        title: `DRAW ₹${lvl.toFixed(1)}`,
      });
    });

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [
    candles,
    drawnLevels,
    height,
    indicators,
    levels,
    liquidity,
    orderBlocks,
    showBb,
    showEma21,
    showEma9,
    showLiq,
    showOb,
    showSma20,
    showSr,
    showVwap,
    theme,
    timeframe,
  ]);

  const handleAddDrawnLevel = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(drawInput);
    if (!Number.isFinite(val) || val <= 0) return;
    setDrawnLevels((prev) => [...prev, val]);
    setDrawInput('');
  };

  return (
    <div className="rounded border border-[var(--pg-border)] bg-[var(--pg-card)] overflow-hidden" data-testid="lightweight-chart">
      {/* Chart Controls Toolbar */}
      <div className="px-3 py-2 border-b border-[var(--pg-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono font-bold text-[var(--pg-text)] mr-1">{symbol}</span>
          {onTimeframeChange && (
            <div className="flex items-center p-0.5 rounded bg-[var(--pg-bg-secondary)] border border-[var(--pg-border)]">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onTimeframeChange(tf)}
                  className={`px-2 py-0.5 font-mono text-[10.5px] rounded transition-colors ${
                    timeframe === tf
                      ? 'bg-[#22C9D6]/20 text-[var(--pg-cyan)] font-bold'
                      : 'text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Indicator & Overlay Toggles */}
        <div className="flex flex-wrap items-center gap-1">
          {[
            { label: 'EMA 9', active: showEma9, toggle: () => setShowEma9((v) => !v), color: '#22C9D6' },
            { label: 'EMA 21', active: showEma21, toggle: () => setShowEma21((v) => !v), color: '#FFC857' },
            { label: 'SMA 20', active: showSma20, toggle: () => setShowSma20((v) => !v), color: '#A78BFA' },
            { label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v), color: '#ECF5F5' },
            { label: 'BB(20)', active: showBb, toggle: () => setShowBb((v) => !v), color: '#22C9D6' },
            { label: 'Order Blocks', active: showOb, toggle: () => setShowOb((v) => !v), color: '#00E89A' },
            { label: 'S/R', active: showSr, toggle: () => setShowSr((v) => !v), color: '#FF416B' },
            { label: 'Liquidity', active: showLiq, toggle: () => setShowLiq((v) => !v), color: '#FFC857' },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.toggle}
              className={`px-2 py-0.5 rounded border font-mono text-[10.5px] transition-colors whitespace-nowrap ${
                item.active
                  ? 'border-[var(--pg-border-strong)] bg-[var(--pg-bg-secondary)] text-[var(--pg-text)]'
                  : 'border-transparent text-[var(--pg-text-muted)] hover:text-[var(--pg-text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Chart Canvas */}
      <div ref={containerRef} className="w-full" style={{ minHeight: `${height}px` }} />

      {/* Bottom Indicator Readout + Horizontal Line Drawing Tool */}
      <div className="px-3 py-2 border-t border-[var(--pg-border)] bg-[var(--pg-bg-secondary)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            RSI(14):{' '}
            <strong
              className={
                latestRsi !== null && latestRsi >= 65
                  ? 'text-[var(--pg-bull)]'
                  : latestRsi !== null && latestRsi <= 35
                    ? 'text-[var(--pg-bear)]'
                    : 'text-[var(--pg-text)]'
              }
            >
              {latestRsi?.toFixed(2) ?? '—'}
            </strong>
          </span>
          {latestMacd && (
            <>
              <span>
                MACD: <strong className="text-[var(--pg-cyan)]">{latestMacd.macd.toFixed(2)}</strong>
              </span>
              <span>
                Signal: <strong className="text-[var(--pg-warn)]">{latestMacd.signal.toFixed(2)}</strong>
              </span>
              <span>
                Hist:{' '}
                <strong className={latestMacd.hist >= 0 ? 'text-[var(--pg-bull)]' : 'text-[var(--pg-bear)]'}>
                  {latestMacd.hist >= 0 ? '+' : ''}
                  {latestMacd.hist.toFixed(2)}
                </strong>
              </span>
            </>
          )}
        </div>

        {/* Drawing Tool: Pin Horizontal Price Line */}
        <form onSubmit={handleAddDrawnLevel} className="flex items-center gap-1.5">
          <Minus className="w-3.5 h-3.5 text-[var(--pg-cyan)]" />
          <input
            type="number"
            step="0.05"
            value={drawInput}
            onChange={(e) => setDrawInput(e.target.value)}
            placeholder="Draw H-Line ₹"
            aria-label="Draw horizontal price line on chart"
            className="w-28 h-6 px-2 rounded bg-[var(--pg-card)] border border-[var(--pg-border)] text-[11px] text-[var(--pg-text)]"
          />
          <button
            type="submit"
            className="h-6 px-2 rounded bg-[#22C9D6]/20 text-[var(--pg-cyan)] hover:bg-[#22C9D6]/30 inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            Add
          </button>
          {drawnLevels.length > 0 && (
            <button
              type="button"
              onClick={() => setDrawnLevels([])}
              aria-label="Clear drawn chart lines"
              className="h-6 px-1.5 rounded text-[var(--pg-bear)] hover:bg-white/5 inline-flex items-center"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
