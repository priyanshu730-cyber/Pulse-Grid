import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Quadtree } from 'd3-quadtree';
import {
  buildFlowGeometries,
  buildFlowQuadtree,
  buildSectorTrunks,
  type SpatialPoint,
} from '../adapter.ts';
import type { FlowCurveGeometry, FlowSectorBand, PopupAnchor, Stock } from '../types.ts';
import { FunnelBracket } from './FunnelBracket.tsx';

interface FlowCanvasProps {
  bullStocks: Stock[];
  bearStocks: Stock[];
  top20Bull: Stock[];
  top20Bear: Stock[];
  sectorBands: FlowSectorBand[];
  activeSymbol: string | null;
  activeSector: string;
  onSelectSector: (sector: string) => void;
  onHoverSymbol: (symbol: string | null, anchor?: PopupAnchor | null) => void;
  onPinSymbol: (symbol: string, anchor: PopupAnchor) => void;
  animationsPaused: boolean;
  compactMobile?: boolean;
}

interface LerpedCurve {
  currentY: number[];
  targetY: number[];
  startY: number[];
  lerpStartMs: number;
}

const BULL_HEX = '#00E08A';
const BEAR_HEX = '#FF2D55';
const BLUE_REF = 'rgba(59, 130, 246, 0.28)';

function pointsToSvgPath(points: { x: number; y: number }[], scaleX = 1000, scaleY = 1000): string {
  if (points.length === 0) return '';
  let d = `M ${(points[0].x * scaleX).toFixed(1)} ${(points[0].y * scaleY).toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${(points[i].x * scaleX).toFixed(1)} ${(points[i].y * scaleY).toFixed(1)}`;
  }
  return d;
}

/**
 * Zone B + C: Hybrid SVG + HTML Canvas 2D 4-Stage Institutional Flow Network.
 * - Stage 1: Central-left glowing market origin node with bullish/bearish particle streams.
 * - Stage 2: Dedicated sector trunk curves & glowing junction nodes (linked to left Sector Strength panel).
 * - Stage 3: Dense 200-stock multi-layer splitting network with harmonic secondary filaments & scan-line matrix.
 * - Stage 4: Interactive SVG branch overlay for Top 20 Bullish + Top 20 Bearish paths terminating 1:1 at stock cards.
 */
export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  bullStocks,
  bearStocks,
  top20Bull,
  top20Bear,
  sectorBands,
  activeSymbol,
  activeSector,
  onSelectSector,
  onHoverSymbol,
  onPinSymbol,
  animationsPaused,
  compactMobile = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({ width: 520, height: 640, dpr: 1 });
  const quadtreeRef = useRef<Quadtree<SpatialPoint> | null>(null);
  const lerpMapRef = useRef<Map<string, LerpedCurve>>(new Map());
  const mountTimeRef = useRef<number>(performance.now());
  const dimFactorRef = useRef<number>(1);
  const [hoveredSector, setHoveredSector] = useState<string | null>(null);

  const activeSymbolRef = useRef<string | null>(activeSymbol);
  activeSymbolRef.current = activeSymbol;
  const hoveredSectorRef = useRef<string | null>(hoveredSector);
  hoveredSectorRef.current = hoveredSector;
  const activeSectorRef = useRef<string>(activeSector);
  activeSectorRef.current = activeSector;
  const pausedRef = useRef<boolean>(animationsPaused);
  pausedRef.current = animationsPaused;
  const compactRef = useRef<boolean>(compactMobile);
  compactRef.current = compactMobile;

  const sectorTrunks = useMemo(() => buildSectorTrunks(sectorBands), [sectorBands]);

  const geometries = useMemo<FlowCurveGeometry[]>(
    () => buildFlowGeometries(bullStocks, bearStocks, compactMobile ? 45 : 100, sectorBands),
    [bullStocks, bearStocks, compactMobile, sectorBands],
  );

  // Top 20 Bull + Top 20 Bear real interactive SVG branches
  const interactiveBranches = useMemo(
    () => (compactMobile ? [] : geometries.filter((g) => g.isTop20)),
    [geometries, compactMobile],
  );

  const geometriesRef = useRef<FlowCurveGeometry[]>(geometries);
  geometriesRef.current = geometries;
  const sectorTrunksRef = useRef(sectorTrunks);
  sectorTrunksRef.current = sectorTrunks;
  const sectorBandsRef = useRef<FlowSectorBand[]>(sectorBands);
  sectorBandsRef.current = sectorBands;
  const top20BullRef = useRef<Stock[]>(top20Bull);
  top20BullRef.current = top20Bull;
  const top20BearRef = useRef<Stock[]>(top20Bear);
  top20BearRef.current = top20Bear;

  const drawFrameRef = useRef<((now: number) => void) | null>(null);
  const scheduleDrawRef = useRef<(() => void) | null>(null);

  // Smooth 600ms live-update position morphing (lerp) without random rearranging
  useEffect(() => {
    const now = performance.now();
    const map = lerpMapRef.current;
    for (const g of geometries) {
      const nextY = g.points.map((p) => p.y);
      const existing = map.get(g.symbol);
      if (!existing || existing.currentY.length !== nextY.length) {
        map.set(g.symbol, {
          currentY: [...nextY],
          startY: [...nextY],
          targetY: [...nextY],
          lerpStartMs: now,
        });
      } else {
        existing.startY = [...existing.currentY];
        existing.targetY = nextY;
        existing.lerpStartMs = now;
      }
    }
    const { width, height } = sizeRef.current;
    if (width > 0 && height > 0) {
      quadtreeRef.current = buildFlowQuadtree(geometries, width, height);
    }
    scheduleDrawRef.current?.();
  }, [geometries]);

  useEffect(() => {
    scheduleDrawRef.current?.();
  }, [activeSymbol, hoveredSector, activeSector, animationsPaused, sectorBands, top20Bull, top20Bear]);

  // ResizeObserver using inner clientWidth/clientHeight (never mutates layout -> zero resize feedback)
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const updateSize = () => {
      const width = Math.max(240, Math.floor(el.clientWidth));
      const height = Math.max(compactRef.current ? 150 : 480, Math.floor(el.clientHeight));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelW = Math.floor(width * dpr);
      const pixelH = Math.floor(height * dpr);

      if (
        sizeRef.current.width === width &&
        sizeRef.current.height === height &&
        sizeRef.current.dpr === dpr &&
        canvas.width === pixelW &&
        canvas.height === pixelH
      ) {
        return;
      }

      sizeRef.current = { width, height, dpr };
      canvas.width = pixelW;
      canvas.height = pixelH;
      quadtreeRef.current = buildFlowQuadtree(geometriesRef.current, width, height);
      drawFrameRef.current?.(performance.now());
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Main batched Canvas 2D multi-layer network + flowing particle engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = 0;
    let disposed = false;

    const renderFrame = (now: number) => {
      const { width: W, height: H, dpr } = sizeRef.current;
      if (W <= 0 || H <= 0) return false;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const elapsed = prefersReducedMotion ? 10_000 : Math.max(0, now - mountTimeRef.current);
      const zeroLineProgress = Math.min(1, elapsed / 550);
      const entryDone = elapsed >= 1550;

      const activeSym = activeSymbolRef.current;
      const focusSector = hoveredSectorRef.current ?? (activeSectorRef.current !== 'ALL' ? activeSectorRef.current : null);
      const targetDim = activeSym ? 0.16 : 1;
      dimFactorRef.current += (targetDim - dimFactorRef.current) * 0.28;
      if (Math.abs(targetDim - dimFactorRef.current) < 0.01) {
        dimFactorRef.current = targetDim;
      }
      const dim = dimFactorRef.current;

      const originX = W * 0.055;
      const originY = H * 0.5;
      const funnelX = W * 0.79;

      // 0. Subtle institutional telemetry matrix / scan-line lattice texture (Reference Image 1 depth)
      if (!compactRef.current) {
        ctx.save();
        const scanAlpha = 0.065 * dim;
        ctx.fillStyle = `rgba(0, 224, 138, ${scanAlpha.toFixed(3)})`;
        const rowGap = 11;
        for (let y = 20; y < originY - 12; y += rowGap) {
          const seed = (y * 37) % 100;
          const xStart = W * (0.14 + (seed % 18) * 0.012);
          const segW = Math.max(24, (funnelX - xStart - 22) * (0.38 + (seed % 50) * 0.01));
          ctx.fillRect(xStart, y, segW, 1.4);
          // Micro telemetry blip
          ctx.fillRect(xStart + segW + 6, y, 5, 1.4);
        }
        ctx.fillStyle = `rgba(255, 45, 85, ${scanAlpha.toFixed(3)})`;
        for (let y = originY + 14; y < H - 18; y += rowGap) {
          const seed = (y * 53) % 100;
          const xStart = W * (0.14 + (seed % 18) * 0.012);
          const segW = Math.max(24, (funnelX - xStart - 22) * (0.38 + (seed % 50) * 0.01));
          ctx.fillRect(xStart, y, segW, 1.4);
          ctx.fillRect(xStart + segW + 6, y, 5, 1.4);
        }
        ctx.restore();
      }

      // 1. Horizontal blue sector boundary reference lines (#3B82F6) — single batched stroke
      if (!compactRef.current && sectorBandsRef.current.length > 0) {
        ctx.save();
        ctx.strokeStyle = BLUE_REF;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (const band of sectorBandsRef.current) {
          const y = band.yRatio * H;
          ctx.moveTo(0, y);
          ctx.lineTo(funnelX - 16, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 2. Stage 1 -> Stage 2: Dedicated Sector Trunk Paths & Glowing Sector Junction Nodes
      if (!compactRef.current && sectorTrunksRef.current.length > 0) {
        const trunks = sectorTrunksRef.current;
        ctx.save();
        for (const trunk of trunks) {
          const isSecFocus = focusSector === trunk.sector;
          const isBull = trunk.side === 'bull';
          const baseA = isSecFocus ? 0.72 : focusSector ? 0.14 : 0.34;
          const a = baseA * (activeSym ? 0.35 : 1);
          ctx.strokeStyle = isBull
            ? `rgba(0, 224, 138, ${a.toFixed(3)})`
            : `rgba(255, 45, 85, ${a.toFixed(3)})`;
          ctx.lineWidth = isSecFocus ? 2.1 : 1.05 + (trunk.strength / 100) * 0.75;
          ctx.beginPath();
          ctx.moveTo(trunk.points[0].x * W, trunk.points[0].y * H);
          for (let i = 1; i < trunk.points.length; i++) {
            ctx.lineTo(trunk.points[i].x * W, trunk.points[i].y * H);
          }
          ctx.stroke();

          // Stage 2 Sector Junction Node glow dot
          const jx = trunk.junctionX * W;
          const jy = trunk.junctionY * H;
          const r = isSecFocus ? 4.2 : 2.4;
          ctx.fillStyle = isSecFocus
            ? '#FFFFFF'
            : isBull
              ? `rgba(0, 224, 138, ${(0.82 * dim).toFixed(2)})`
              : `rgba(255, 45, 85, ${(0.82 * dim).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(jx, jy, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Stage 2 -> Stage 3 -> Stage 4: Batch all 200 individual stock curves & secondary harmonic filaments
      const geoms = geometriesRef.current;
      const lerpMap = lerpMapRef.current;
      let activeGeom: FlowCurveGeometry | null = null;
      let activeLerpedY: number[] | null = null;
      let anyLerping = false;

      const pulsePhase = pausedRef.current || prefersReducedMotion ? 0.55 : (now % 1150) / 1150;
      const particleClock = pausedRef.current || prefersReducedMotion ? 0.35 : (now % 2800) / 2800;

      const buckets = {
        bullBg: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bearBg: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bullSec: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bearSec: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bullTop20: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bearTop20: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bullTop3: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bearTop3: [] as Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        bullSecondary: [] as FlowCurveGeometry[],
        bearSecondary: [] as FlowCurveGeometry[],
      };

      const bullParticles: Array<{ x: number; y: number; r: number }> = [];
      const bearParticles: Array<{ x: number; y: number; r: number }> = [];
      const splitNodesBull: Array<{ x: number; y: number }> = [];
      const splitNodesBear: Array<{ x: number; y: number }> = [];

      for (let gi = 0; gi < geoms.length; gi++) {
        const g = geoms[gi];
        const lEntry = lerpMap.get(g.symbol);
        let ys: number[];
        if (lEntry) {
          const tLerp = prefersReducedMotion ? 1 : Math.min(1, (now - lEntry.lerpStartMs) / 600);
          if (tLerp < 1) anyLerping = true;
          const ease = 1 - Math.pow(1 - tLerp, 3);
          for (let k = 0; k < lEntry.currentY.length; k++) {
            lEntry.currentY[k] = lEntry.startY[k] + (lEntry.targetY[k] - lEntry.startY[k]) * ease;
          }
          ys = lEntry.currentY;
        } else {
          ys = g.points.map((p) => p.y);
        }

        if (activeSym && g.symbol === activeSym) {
          activeGeom = g;
          activeLerpedY = ys;
          continue;
        }

        const staggerDelay = 90 + Math.min(100, g.rank) * 5.0;
        const drawProgress = prefersReducedMotion ? 1 : Math.max(0, Math.min(1, (elapsed - staggerDelay) / 620));
        if (drawProgress <= 0.01) continue;

        const maxIdx = Math.max(1, Math.floor((g.points.length - 1) * drawProgress));
        const item = { g, ys, maxIdx };
        const inFocusSector = Boolean(focusSector && g.sector === focusSector);

        if (g.side === 'bull') {
          if (inFocusSector) buckets.bullSec.push(item);
          else if (g.isTop3) buckets.bullTop3.push(item);
          else if (g.isTop20) buckets.bullTop20.push(item);
          else buckets.bullBg.push(item);
          if (g.secondaryPoints && drawProgress >= 0.85) buckets.bullSecondary.push(g);
          if (g.isTop20 && drawProgress >= 0.8) splitNodesBull.push({ x: g.splitX * W, y: g.splitY * H });
        } else {
          if (inFocusSector) buckets.bearSec.push(item);
          else if (g.isTop3) buckets.bearTop3.push(item);
          else if (g.isTop20) buckets.bearTop20.push(item);
          else buckets.bearBg.push(item);
          if (g.secondaryPoints && drawProgress >= 0.85) buckets.bearSecondary.push(g);
          if (g.isTop20 && drawProgress >= 0.8) splitNodesBear.push({ x: g.splitX * W, y: g.splitY * H });
        }

        // Flowing particles travelling Origin -> Stock Card along Top 20 + selected sector paths
        if (!activeSym && (g.isTop20 || inFocusSector) && drawProgress >= 0.96) {
          const streams = g.isTop3 ? 2 : 1;
          for (let sIdx = 0; sIdx < streams; sIdx++) {
            const pPos = (particleClock + ((g.rank * 0.11 + sIdx * 0.5) % 1)) % 1;
            const idxF = pPos * (g.points.length - 1);
            const idx0 = Math.floor(idxF);
            const idx1 = Math.min(g.points.length - 1, idx0 + 1);
            const frac = idxF - idx0;
            const dot = {
              x: (g.points[idx0].x + (g.points[idx1].x - g.points[idx0].x) * frac) * W,
              y: (ys[idx0] + (ys[idx1] - ys[idx0]) * frac) * H,
              r: g.isTop3 ? 2.1 : 1.35,
            };
            if (g.side === 'bull') bullParticles.push(dot);
            else bearParticles.push(dot);
          }
        }
      }

      const strokeBucket = (
        list: Array<{ g: FlowCurveGeometry; ys: number[]; maxIdx: number }>,
        strokeStyle: string,
        lineWidth: number,
      ) => {
        if (list.length === 0) return;
        ctx.beginPath();
        for (let b = 0; b < list.length; b++) {
          const { g, ys, maxIdx } = list[b];
          ctx.moveTo(g.points[0].x * W, ys[0] * H);
          for (let i = 1; i <= maxIdx; i++) {
            ctx.lineTo(g.points[i].x * W, ys[i] * H);
          }
        }
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      };

      const strokeSecondary = (list: FlowCurveGeometry[], strokeStyle: string) => {
        if (list.length === 0) return;
        ctx.beginPath();
        for (const g of list) {
          const sp = g.secondaryPoints;
          if (!sp || sp.length < 2) continue;
          ctx.moveTo(sp[0].x * W, sp[0].y * H);
          for (let i = 1; i < sp.length; i++) {
            ctx.lineTo(sp[i].x * W, sp[i].y * H);
          }
        }
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = 0.55;
        ctx.stroke();
      };

      const sectorDim = focusSector && !activeSym ? 0.35 : 1;
      strokeBucket(buckets.bullBg, `rgba(0, 224, 138, ${(0.17 * dim * sectorDim).toFixed(3)})`, 0.65);
      strokeBucket(buckets.bearBg, `rgba(255, 45, 85, ${(0.17 * dim * sectorDim).toFixed(3)})`, 0.65);
      strokeSecondary(buckets.bullSecondary, `rgba(0, 224, 138, ${(0.20 * dim * sectorDim).toFixed(3)})`);
      strokeSecondary(buckets.bearSecondary, `rgba(255, 45, 85, ${(0.20 * dim * sectorDim).toFixed(3)})`);
      strokeBucket(buckets.bullTop20, `rgba(0, 224, 138, ${(0.42 * dim * sectorDim).toFixed(3)})`, 1.0);
      strokeBucket(buckets.bearTop20, `rgba(255, 45, 85, ${(0.42 * dim * sectorDim).toFixed(3)})`, 1.0);
      strokeBucket(buckets.bullTop3, `rgba(0, 224, 138, ${(0.72 * dim * sectorDim).toFixed(3)})`, 1.5);
      strokeBucket(buckets.bearTop3, `rgba(255, 45, 85, ${(0.72 * dim * sectorDim).toFixed(3)})`, 1.5);
      // Sector-focused illuminated bundle
      strokeBucket(buckets.bullSec, `rgba(0, 224, 138, ${(0.82 * dim).toFixed(3)})`, 1.45);
      strokeBucket(buckets.bearSec, `rgba(255, 45, 85, ${(0.82 * dim).toFixed(3)})`, 1.45);

      // Stage 3 Stock Split Micro-Nodes
      if (!compactRef.current) {
        if (splitNodesBull.length > 0) {
          ctx.fillStyle = `rgba(0, 224, 138, ${(0.58 * dim).toFixed(2)})`;
          ctx.beginPath();
          for (const n of splitNodesBull) {
            ctx.moveTo(n.x + 1.5, n.y);
            ctx.arc(n.x, n.y, 1.5, 0, Math.PI * 2);
          }
          ctx.fill();
        }
        if (splitNodesBear.length > 0) {
          ctx.fillStyle = `rgba(255, 45, 85, ${(0.58 * dim).toFixed(2)})`;
          ctx.beginPath();
          for (const n of splitNodesBear) {
            ctx.moveTo(n.x + 1.5, n.y);
            ctx.arc(n.x, n.y, 1.5, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }

      // Draw animated flowing particles
      if (bullParticles.length > 0) {
        ctx.fillStyle = 'rgba(130, 255, 210, 0.88)';
        ctx.beginPath();
        for (const d of bullParticles) {
          ctx.moveTo(d.x + d.r, d.y);
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      if (bearParticles.length > 0) {
        ctx.fillStyle = 'rgba(255, 130, 160, 0.88)';
        ctx.beginPath();
        for (const d of bearParticles) {
          ctx.moveTo(d.x + d.r, d.y);
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        }
        ctx.fill();
      }

      // 4. Funnel Convergence Spine & Signature Dark Lens-Shaped Gap (Zone C)
      if (!compactRef.current) {
        const spineW = 30;
        const spineLeft = funnelX - spineW / 2;
        const topPad = 14;
        const botPad = H - 14;

        ctx.save();
        ctx.fillStyle = 'rgba(6, 12, 17, 0.88)';
        ctx.strokeStyle = 'rgba(154, 164, 178, 0.24)';
        ctx.lineWidth = 1;
        ctx.fillRect(spineLeft, topPad, spineW, botPad - topPad);
        ctx.strokeRect(spineLeft, topPad, spineW, botPad - topPad);

        const bList = top20BullRef.current;
        const upperSpan = originY - topPad - 18;
        const bStep = upperSpan / Math.max(1, bList.length);
        for (let i = 0; i < bList.length; i++) {
          const st = bList[i];
          const isAct = activeSym === st.symbol;
          const barW = Math.max(7, Math.min(spineW - 4, (st.compositeScore / 100) * (spineW - 4)));
          const by = topPad + 8 + i * bStep;
          const alpha = activeSym ? (isAct ? 1 : 0.18) : i < 3 ? 0.92 : 0.4 + (st.conviction / 100) * 0.48;
          ctx.fillStyle = isAct ? '#FFFFFF' : `rgba(0, 224, 138, ${alpha.toFixed(2)})`;
          ctx.fillRect(spineLeft + 2, by, barW, Math.max(2.5, bStep - 3));
        }

        const rList = top20BearRef.current;
        const lowerSpan = botPad - originY - 18;
        const rStep = lowerSpan / Math.max(1, rList.length);
        for (let i = 0; i < rList.length; i++) {
          const st = rList[i];
          const isAct = activeSym === st.symbol;
          const barW = Math.max(7, Math.min(spineW - 4, (st.compositeScore / 100) * (spineW - 4)));
          const by = originY + 10 + i * rStep;
          const alpha = activeSym ? (isAct ? 1 : 0.18) : i < 3 ? 0.92 : 0.4 + (st.conviction / 100) * 0.48;
          ctx.fillStyle = isAct ? '#FFFFFF' : `rgba(255, 45, 85, ${alpha.toFixed(2)})`;
          ctx.fillRect(spineLeft + 2, by, barW, Math.max(2.5, rStep - 3));
        }

        // Dark lens-shaped void carving along the right edge of the funnel spine
        const lensX = spineLeft + spineW + 2;
        ctx.beginPath();
        ctx.moveTo(lensX, topPad + 28);
        ctx.quadraticCurveTo(lensX + 34, originY, lensX, botPad - 28);
        ctx.quadraticCurveTo(lensX - 18, originY, lensX, topPad + 28);
        ctx.closePath();
        const lensGrad = ctx.createRadialGradient(lensX + 4, originY, 4, lensX + 4, originY, H * 0.38);
        lensGrad.addColorStop(0, 'rgba(3, 5, 8, 0.96)');
        lensGrad.addColorStop(0.75, 'rgba(5, 7, 10, 0.72)');
        lensGrad.addColorStop(1, 'rgba(5, 7, 10, 0)');
        ctx.fillStyle = lensGrad;
        ctx.fill();

        // Neon glowing outgoing endpoints on the right edge (aligned 1:1 with Zone D stock cards)
        for (const g of geoms) {
          if (!g.isTop20) continue;
          const isAct = activeSym === g.symbol;
          const ey = g.exitY * H;
          ctx.fillStyle = isAct
            ? '#FFFFFF'
            : g.side === 'bull'
              ? `rgba(0, 224, 138, ${(0.82 * dim).toFixed(2)})`
              : `rgba(255, 45, 85, ${(0.82 * dim).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(W - 3.5, ey, isAct ? 3.8 : g.isTop3 ? 2.4 : 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. White Horizontal "Zero Line" from Origin across screen with glowing head
      ctx.save();
      const zeroEndX = originX + (W - originX) * zeroLineProgress;
      const zeroGrad = ctx.createLinearGradient(originX, originY, zeroEndX, originY);
      zeroGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      zeroGrad.addColorStop(0.45, 'rgba(220, 245, 255, 0.55)');
      zeroGrad.addColorStop(0.85, 'rgba(255, 255, 255, 0.85)');
      zeroGrad.addColorStop(1, 'rgba(255, 255, 255, 1)');
      ctx.strokeStyle = zeroGrad;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(zeroEndX, originY);
      ctx.stroke();

      const headGlow = ctx.createRadialGradient(zeroEndX - 2, originY, 0, zeroEndX - 2, originY, 10);
      headGlow.addColorStop(0, 'rgba(255, 255, 255, 1)');
      headGlow.addColorStop(0.4, 'rgba(180, 240, 255, 0.65)');
      headGlow.addColorStop(1, 'rgba(0, 224, 138, 0)');
      ctx.fillStyle = headGlow;
      ctx.beginPath();
      ctx.arc(zeroEndX - 2, originY, 10, 0, Math.PI * 2);
      ctx.fill();

      // Stage 1 Central-left Market Origin Glowing Node
      const origGlow = ctx.createRadialGradient(originX, originY, 0, originX, originY, 22);
      origGlow.addColorStop(0, 'rgba(255, 255, 255, 1)');
      origGlow.addColorStop(0.28, 'rgba(130, 248, 225, 0.86)');
      origGlow.addColorStop(0.65, 'rgba(0, 224, 138, 0.25)');
      origGlow.addColorStop(1, 'rgba(0, 224, 138, 0)');
      ctx.fillStyle = origGlow;
      ctx.beginPath();
      ctx.arc(originX, originY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(originX, originY, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6. Highlighted Active Branch ON TOP with multi-pass neon glow, junction highlights & streaming particles
      if (activeGeom && activeLerpedY) {
        const isBull = activeGeom.side === 'bull';
        const mainColor = isBull ? BULL_HEX : BEAR_HEX;
        const outerHalo = isBull ? 'rgba(0, 224, 138, 0.22)' : 'rgba(255, 45, 85, 0.22)';
        const midHalo = isBull ? 'rgba(0, 224, 138, 0.52)' : 'rgba(255, 45, 85, 0.52)';

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(activeGeom.points[0].x * W, activeLerpedY[0] * H);
        for (let i = 1; i < activeGeom.points.length; i++) {
          ctx.lineTo(activeGeom.points[i].x * W, activeLerpedY[i] * H);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.strokeStyle = outerHalo;
        ctx.lineWidth = 11;
        ctx.stroke();

        ctx.strokeStyle = midHalo;
        ctx.lineWidth = 5.2;
        ctx.stroke();

        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.lineWidth = 1.05;
        ctx.stroke();

        // Highlight Stage 2 Sector Junction & Stage 3 Split Node on the active branch
        const markers = [
          { x: activeGeom.sectorNodeX * W, y: activeGeom.sectorNodeY * H, r: 4.5 },
          { x: activeGeom.splitX * W, y: activeGeom.splitY * H, r: 3.5 },
          { x: W - 3.5, y: activeGeom.exitY * H, r: 4.2 },
        ];
        for (const m of markers) {
          ctx.fillStyle = midHalo;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }

        // Dual travelling light pulses along the active branch
        const totalPts = activeGeom.points.length - 1;
        for (const offset of [0, 0.5]) {
          const ph = (pulsePhase + offset) % 1;
          const segStart = Math.max(0, Math.floor((ph - 0.1) * totalPts));
          const segEnd = Math.min(totalPts, Math.ceil((ph + 0.05) * totalPts));
          if (segEnd > segStart) {
            ctx.beginPath();
            ctx.moveTo(activeGeom.points[segStart].x * W, activeLerpedY[segStart] * H);
            for (let i = segStart + 1; i <= segEnd; i++) {
              ctx.lineTo(activeGeom.points[i].x * W, activeLerpedY[i] * H);
            }
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.lineWidth = 6;
            ctx.stroke();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.6;
            ctx.stroke();
          }

          const idxF = ph * totalPts;
          const i0 = Math.floor(idxF);
          const i1 = Math.min(totalPts, i0 + 1);
          const frac = idxF - i0;
          const orbX = (activeGeom.points[i0].x + (activeGeom.points[i1].x - activeGeom.points[i0].x) * frac) * W;
          const orbY = (activeLerpedY[i0] + (activeLerpedY[i1] - activeLerpedY[i0]) * frac) * H;
          const orbGrad = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, 12);
          orbGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
          orbGrad.addColorStop(0.35, isBull ? 'rgba(0, 224, 138, 0.85)' : 'rgba(255, 45, 85, 0.85)');
          orbGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(orbX, orbY, 12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      return (
        (!pausedRef.current && !prefersReducedMotion) ||
        !entryDone ||
        anyLerping ||
        Math.abs(targetDim - dimFactorRef.current) >= 0.01
      );
    };

    const draw = (now: number) => {
      rafId = 0;
      if (disposed) return;

      const minInterval = activeSymbolRef.current ? 33 : 40;
      if (lastDraw > 0 && now - lastDraw < minInterval) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;

      const needsContinuous = renderFrame(now);
      if (needsContinuous) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const scheduleDraw = () => {
      if (!disposed && rafId === 0) {
        rafId = requestAnimationFrame(draw);
      }
    };
    drawFrameRef.current = (now: number) => {
      if (!disposed) renderFrame(now);
    };
    scheduleDrawRef.current = scheduleDraw;
    renderFrame(performance.now());
    scheduleDraw();

    return () => {
      disposed = true;
      drawFrameRef.current = null;
      scheduleDrawRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (compactMobile) return;
    const canvas = canvasRef.current;
    const tree = quadtreeRef.current;
    if (!canvas || !tree) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const hit = tree.find(x, y, 18);
    if (hit) {
      onHoverSymbol(hit.symbol, { x: e.clientX, y: e.clientY, preferredSide: 'right' });
    } else {
      onHoverSymbol(null);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (compactMobile) return;
    const canvas = canvasRef.current;
    const tree = quadtreeRef.current;
    if (!canvas || !tree) return;
    const rect = canvas.getBoundingClientRect();
    const hit = tree.find(e.clientX - rect.left, e.clientY - rect.top, 22);
    if (hit) {
      onPinSymbol(hit.symbol, { x: e.clientX, y: e.clientY, preferredSide: 'right' });
    }
  };

  const bullRatioPct = Math.round((bullStocks.length / Math.max(1, bullStocks.length + bearStocks.length)) * 100);
  const bullSectors = sectorBands.filter((s) => s.side === 'bull');
  const bearSectors = sectorBands.filter((s) => s.side === 'bear');

  return (
    <div
      ref={containerRef}
      data-testid="flow-canvas-container"
      data-active-symbol={activeSymbol ?? ''}
      className={`relative w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#05080D]/85 ${
        compactMobile ? 'h-[150px]' : 'min-h-[540px] h-full'
      }`}
    >
      {/* Far-left vertical Bull/Bear ratio rail */}
      <div
        className="pointer-events-none absolute left-1.5 top-3 bottom-3 w-[3px] rounded-full bg-white/10 overflow-hidden flex flex-col z-10"
        aria-hidden="true"
      >
        <div className="bg-[#00E08A] shadow-[0_0_8px_rgba(0,224,138,0.8)]" style={{ height: `${bullRatioPct}%` }} />
        <div className="h-[2px] bg-white shrink-0" />
        <div className="bg-[#FF2D55] shadow-[0_0_8px_rgba(255,45,85,0.8)] flex-1" />
      </div>

      {/* Stage 2 Left-axis Sector Performance & Strength Panel (desktop) */}
      {!compactMobile && (
        <div
          className="absolute left-3.5 top-2.5 bottom-2.5 w-[124px] flex flex-col justify-between z-20 pointer-events-none"
          data-testid="sector-performance-panel"
        >
          <div className="space-y-[3px]">
            {bullSectors.map((sec) => {
              const selected = activeSector === sec.sector;
              const isHov = hoveredSector === sec.sector;
              return (
                <button
                  key={sec.sector}
                  type="button"
                  onMouseEnter={() => setHoveredSector(sec.sector)}
                  onMouseLeave={() => setHoveredSector(null)}
                  onClick={() => onSelectSector(selected ? 'ALL' : sec.sector)}
                  title={`${sec.sector}: +${sec.changePct.toFixed(2)}% · Strength ${sec.strength} · ${sec.stockCount} stocks`}
                  className={`pointer-events-auto relative w-full overflow-hidden flex items-center justify-between gap-1 px-1.5 py-[2.5px] rounded-[3px] font-mono text-[8px] transition-all duration-150 ${
                    selected || isHov
                      ? 'bg-[#00E08A]/25 text-[#E6EDF3] ring-1 ring-[#00E08A]'
                      : 'bg-[#070E14]/88 text-[#9AA4B2] hover:text-[#E6EDF3] hover:bg-[#00E08A]/14'
                  } ${activeSymbol ? 'opacity-35' : 'opacity-100'}`}
                >
                  {/* Subtle inline sector strength bar */}
                  <span
                    className="pointer-events-none absolute left-0 bottom-0 h-[1.5px] bg-[#00E08A]/70"
                    style={{ width: `${sec.strength}%` }}
                  />
                  <span className="truncate font-medium">{sec.sector}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span className="text-[7px] text-[#9AA4B2]/80">{sec.strength}</span>
                    <span className="text-[#00E08A] font-semibold">+{sec.changePct.toFixed(1)}%</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-[3px]">
            {bearSectors.map((sec) => {
              const selected = activeSector === sec.sector;
              const isHov = hoveredSector === sec.sector;
              return (
                <button
                  key={sec.sector}
                  type="button"
                  onMouseEnter={() => setHoveredSector(sec.sector)}
                  onMouseLeave={() => setHoveredSector(null)}
                  onClick={() => onSelectSector(selected ? 'ALL' : sec.sector)}
                  title={`${sec.sector}: ${sec.changePct.toFixed(2)}% · Strength ${sec.strength} · ${sec.stockCount} stocks`}
                  className={`pointer-events-auto relative w-full overflow-hidden flex items-center justify-between gap-1 px-1.5 py-[2.5px] rounded-[3px] font-mono text-[8px] transition-all duration-150 ${
                    selected || isHov
                      ? 'bg-[#FF2D55]/25 text-[#E6EDF3] ring-1 ring-[#FF2D55]'
                      : 'bg-[#12080D]/88 text-[#9AA4B2] hover:text-[#E6EDF3] hover:bg-[#FF2D55]/14'
                  } ${activeSymbol ? 'opacity-35' : 'opacity-100'}`}
                >
                  <span
                    className="pointer-events-none absolute left-0 bottom-0 h-[1.5px] bg-[#FF2D55]/70"
                    style={{ width: `${sec.strength}%` }}
                  />
                  <span className="truncate font-medium">{sec.sector}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span className="text-[7px] text-[#9AA4B2]/80">{sec.strength}</span>
                    <span className="text-[#FF2D55] font-semibold">{sec.changePct.toFixed(1)}%</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Layer 1: HTML Canvas 2D Engine (200 background waves, scan-lines, particles, funnel spine, dark lens) */}
      <canvas
        ref={canvasRef}
        data-testid="institutional-flow-canvas"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => onHoverSymbol(null)}
        onClick={handleClick}
        className={`absolute inset-0 block w-full h-full ${compactMobile ? 'pointer-events-none' : 'cursor-crosshair'}`}
      />

      {/* Layer 2: Real Interactive SVG Branch Paths for Top 20 Bullish + Top 20 Bearish independent stock paths */}
      {!compactMobile && interactiveBranches.length > 0 && (
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          data-testid="interactive-svg-branches"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-label="Interactive stock flow branches"
        >
          {interactiveBranches.map((g) => {
            const d = pointsToSvgPath(g.points);
            const isAct = activeSymbol === g.symbol;
            const accent = g.side === 'bull' ? BULL_HEX : BEAR_HEX;
            return (
              <g key={g.symbol}>
                {/* Subtle crisp vector overlay stroke for Top 20 branches */}
                <path
                  d={d}
                  fill="none"
                  stroke={isAct ? '#FFFFFF' : accent}
                  strokeWidth={isAct ? 2.2 : g.isTop3 ? 1.2 : 0.7}
                  strokeOpacity={activeSymbol ? (isAct ? 0.9 : 0.04) : g.isTop3 ? 0.42 : 0.16}
                  vectorEffect="non-scaling-stroke"
                />
                {/* Wide invisible interactive SVG hit-path bound 1:1 to stock symbol */}
                <path
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={11}
                  vectorEffect="non-scaling-stroke"
                  data-testid={`flow-branch-${g.symbol}`}
                  data-symbol={g.symbol}
                  data-sector={g.sector}
                  data-side={g.side}
                  data-rank={g.rank}
                  role="button"
                  tabIndex={g.rank <= 6 ? 0 : -1}
                  aria-label={`Rank ${g.rank} ${g.side === 'bull' ? 'bullish' : 'bearish'} branch for ${g.symbol} (${g.sector})`}
                  className="pointer-events-auto cursor-pointer focus:outline-none"
                  onMouseEnter={(e) =>
                    onHoverSymbol(g.symbol, { x: e.clientX, y: e.clientY, preferredSide: 'right' })
                  }
                  onMouseMove={(e) =>
                    onHoverSymbol(g.symbol, { x: e.clientX, y: e.clientY, preferredSide: 'right' })
                  }
                  onMouseLeave={() => onHoverSymbol(null)}
                  onFocus={(e) => {
                    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    if (rect) {
                      onHoverSymbol(g.symbol, {
                        x: rect.left + rect.width * 0.72,
                        y: rect.top + rect.height * g.exitY,
                        preferredSide: 'right',
                      });
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPinSymbol(g.symbol, { x: e.clientX, y: e.clientY, preferredSide: 'right' });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                      if (rect) {
                        onPinSymbol(g.symbol, {
                          x: rect.left + rect.width * 0.72,
                          y: rect.top + rect.height * g.exitY,
                          preferredSide: 'right',
                        });
                      }
                    }
                  }}
                />
              </g>
            );
          })}
        </svg>
      )}

      {/* Zone C HUD Funnel Corner Markers */}
      {!compactMobile && (
        <FunnelBracket topBullCount={top20Bull.length} topBearCount={top20Bear.length} />
      )}
    </div>
  );
};
