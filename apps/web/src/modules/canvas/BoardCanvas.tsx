import React, { useCallback, useEffect, useRef } from 'react';
import { useBoardStore, type BoardSnapshot } from '@/core/boardStore';
import { renderPaper } from '@/modules/paper/paperRenderer';
import {
  recognizeGeometricShape,
  renderStroke,
  simplifyRDP,
  smoothStrokePoints,
  stabilizePoint,
} from '@/modules/drawing/strokeEngine';
import {
  eraseAlongSegment,
  eraseByLasso,
  eraseObjectsByArea,
  eraseStrokesByArea,
} from '@/modules/selection/eraserEngine';
import { renderCanvasObject, renderShapeObject } from '@/modules/shapes/shapeRenderer';
import {
  type SnapTarget,
  computeParallelFromLine,
  computePerpendicularFromLine,
  findAllIntersections,
  findNearestLinearObject,
  findSnapTarget,
  getNextPointLabel,
  lineStyleToDash,
} from '@/modules/shapes/geoEngine';
import {
  SpatialIndex,
  bboxIntersects,
  computeObjectBBox,
  computeStrokeBBox,
  pointInPolygon,
} from '@/core/spatialIndex';
import { uid } from '@/core/defaults';
import type { BBox, Page, Point, ShapeObject, ShapeType, Stroke, StrokePoint } from '@/core/types';
import { GeometryOverlay } from '@/modules/geometry-tools/GeometryOverlay';
import { PX_PER_CM, snapPointToRulerEdge } from '@/modules/geometry-tools/geometryMath';

type LaserTrail = { points: StrokePoint[]; color: string; width: number; createdAt: number };

type Props = {
  page: Page;
  isSecondary?: boolean;
};

const TWO_TAP_OR_DRAG_SHAPES = new Set<ShapeType>(['segment', 'line', 'ray', 'vector', 'double-arrow']);

function computeSafeDpr(w: number, h: number): number {
  const base = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));
  const maxDim = 4096;
  const maxArea = 8_000_000;
  const dimCap = maxDim / Math.max(1, w, h);
  const areaCap = Math.sqrt(maxArea / Math.max(1, w * h));
  return Math.max(1, Math.min(base, dimCap, areaCap));
}

function safeSetPointerCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Safari / synthetic pointer events may throw
  }
}

function safeReleasePointerCapture(el: Element, pointerId: number): void {
  try {
    el.releasePointerCapture(pointerId);
  } catch {
    // ignore
  }
}

const SNAP_COLORS: Record<SnapTarget['kind'], string> = {
  point: '#16a34a',
  intersection: '#ea580c',
  midpoint: '#7c3aed',
  vertex: '#2563eb',
  'on-curve': '#0284c7',
};

export const BoardCanvas: React.FC<Props> = ({ page, isSecondary = false }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const paperCanvasRef = useRef<HTMLCanvasElement>(null);
  const committedCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  const spatialRef = useRef(new SpatialIndex(128));
  const activePointsRef = useRef<StrokePoint[]>([]);
  const isDrawingRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const panStartRef = useRef<{ sx: number; sy: number; sl: number; st: number; scroller: HTMLElement | null } | null>(null);
  const dragBoxRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const lassoRef = useRef<{ x: number; y: number }[]>([]);
  const dragSelectRef = useRef<{ sx: number; sy: number; moved: boolean } | null>(null);
  const dragResizeRef = useRef<{ id: string; ox: number; oy: number; ow: number; oh: number } | null>(null);
  const activePenPointerRef = useRef<number | null>(null);
  const laserTrailsRef = useRef<LaserTrail[]>([]);
  const rafActiveRef = useRef<number | null>(null);
  const rafLaserRef = useRef<number | null>(null);
  const fpsRef = useRef<{ frames: number; last: number }>({ frames: 0, last: performance.now() });

  // GeoGebra hover/snap & multi-step construction refs (zero React re-renders!)
  const hoverWorldRef = useRef<Point | null>(null);
  const snapTargetRef = useRef<SnapTarget | null>(null);
  const geoStepPointsRef = useRef<Point[]>([]);
  const geoRefLineRef = useRef<{ obj: ShapeObject; x1: number; y1: number; x2: number; y2: number } | null>(null);

  // Single-step Undo & capsule sweep eraser refs
  const eraserBeforeRef = useRef<BoardSnapshot | null>(null);
  const eraserDirtyRef = useRef(false);
  const lastErasePosRef = useRef<Point | null>(null);

  const zoom = useBoardStore((s) => s.zoom);
  const activePageId = useBoardStore((s) => s.lesson.activePageId);
  const activeTool = useBoardStore((s) => s.activeTool);
  const activeShapeType = useBoardStore((s) => s.activeShapeType);
  const touchOnlyScroll = useBoardStore((s) => s.touchOnlyScroll);
  const selectedStrokeIds = useBoardStore((s) => s.selectedStrokeIds);
  const selectedObjectIds = useBoardStore((s) => s.selectedObjectIds);
  const curtainActive = useBoardStore((s) => s.curtainActive);
  const curtainY = useBoardStore((s) => s.curtainY);
  const spotlightActive = useBoardStore((s) => s.spotlightActive);
  const spotlightPos = useBoardStore((s) => s.spotlightPos);
  const setActiveCanvasRef = useBoardStore((s) => s.setActiveCanvasRef);

  const isActivePage = activePageId === page.id;
  const pageW = page.width;
  const pageH = page.height;

  // Register active committed canvas for recording / screenshots
  useEffect(() => {
    if (!isSecondary && isActivePage && committedCanvasRef.current) {
      setActiveCanvasRef(committedCanvasRef.current);
    }
  }, [isSecondary, isActivePage, setActiveCanvasRef]);

  // Exact client -> page world coordinates using the rendered stage box itself
  const toWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
      return {
        x: ((clientX - rect.left) / rect.width) * pageW,
        y: ((clientY - rect.top) / rect.height) * pageH,
      };
    },
    [pageW, pageH]
  );

  // Render Paper Layer at safe HiDPI resolution (capped for Safari/WebKit & tall Long Note sheets)
  const drawPaperLayer = useCallback(() => {
    const c = paperCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = computeSafeDpr(pageW, pageH);
    const bw = Math.round(pageW * dpr);
    const bh = Math.round(pageH * dpr);
    if (c.width !== bw) c.width = bw;
    if (c.height !== bh) c.height = bh;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    renderPaper(ctx, pageW, pageH, page.paper);
    if (page.backgroundImage) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, pageW, pageH);
      };
      img.src = page.backgroundImage;
    }
  }, [pageW, pageH, page.paper, page.backgroundImage]);

  // Render Committed Layer (Strokes + Objects respecting layers) at safe HiDPI resolution
  const drawCommittedLayer = useCallback(() => {
    const c = committedCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = computeSafeDpr(pageW, pageH);
    const bw = Math.round(pageW * dpr);
    const bh = Math.round(pageH * dpr);
    if (c.width !== bw) c.width = bw;
    if (c.height !== bh) c.height = bh;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, pageW, pageH);

    spatialRef.current.rebuild(page.strokes, page.objects);

    const visibleLayers = page.layers.filter((l) => l.visible);
    const layerMap = new Map(visibleLayers.map((l) => [l.id, l]));

    // Draw objects and strokes per layer order
    for (const layer of visibleLayers) {
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      for (const obj of page.objects) {
        if (obj.layerId === layer.id || (!layerMap.has(obj.layerId) && layer.kind === 'content')) {
          renderCanvasObject(ctx, obj, () => drawCommittedLayer());
        }
      }
      for (const st of page.strokes) {
        if (st.erased) continue;
        if (st.layerId === layer.id || (!layerMap.has(st.layerId) && layer.kind === 'content')) {
          renderStroke(ctx, st);
        }
      }
      ctx.restore();
    }
  }, [pageW, pageH, page.layers, page.objects, page.strokes]);

  // Render Overlay Layer (selection boxes, drag marquee, laser trails, curtain/spotlight)
  const drawOverlayLayer = useCallback(() => {
    const c = overlayCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = computeSafeDpr(pageW, pageH);
    const bw = Math.round(pageW * dpr);
    const bh = Math.round(pageH * dpr);
    if (c.width !== bw) c.width = bw;
    if (c.height !== bh) c.height = bh;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, pageW, pageH);

    // Selection highlights
    if (!isSecondary && (selectedStrokeIds.length > 0 || selectedObjectIds.length > 0)) {
      const sSet = new Set(selectedStrokeIds);
      const oSet = new Set(selectedObjectIds);
      ctx.save();
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      for (const s of page.strokes) {
        if (!sSet.has(s.id)) continue;
        const b = s.bbox;
        ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
      }
      for (const o of page.objects) {
        if (!oSet.has(o.id)) continue;
        const b = computeObjectBBox(o);
        ctx.strokeRect(b.minX - 4, b.minY - 4, b.maxX - b.minX + 8, b.maxY - b.minY + 8);
        // Corner handles
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffffff';
        const pts = [
          [b.minX - 4, b.minY - 4],
          [b.maxX + 4, b.minY - 4],
          [b.minX - 4, b.maxY + 4],
          [b.maxX + 4, b.maxY + 4],
        ];
        pts.forEach(([hx, hy]) => {
          ctx.fillRect(hx - 4, hy - 4, 8, 8);
          ctx.strokeRect(hx - 4, hy - 4, 8, 8);
        });
        ctx.setLineDash([6, 4]);
      }
      ctx.restore();
    }

    // Fading Laser Trails
    const now = performance.now();
    laserTrailsRef.current = laserTrailsRef.current.filter((tr) => now - tr.createdAt < 1400);
    for (const tr of laserTrailsRef.current) {
      const alpha = Math.max(0, 1 - (now - tr.createdAt) / 1400);
      renderStroke(ctx, {
        penType: 'laser',
        color: tr.color,
        opacity: alpha,
        width: tr.width,
        points: tr.points,
      });
    }

    // Answer Curtain
    if (!isSecondary && curtainActive) {
      const yTop = Math.round(pageH * (1 - curtainY));
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.fillRect(0, yTop, pageW, pageH - yTop);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, yTop - 3, pageW, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MÀN CHE ĐÁP ÁN — Kéo thanh xanh lên/xuống để hé lộ', pageW / 2, yTop + 34);
      ctx.restore();
    }

    // Spotlight Mask
    if (!isSecondary && spotlightActive) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.rect(0, 0, pageW, pageH);
      ctx.arc(spotlightPos.x, spotlightPos.y, spotlightPos.r, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(spotlightPos.x, spotlightPos.y, spotlightPos.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    pageW,
    pageH,
    page.strokes,
    page.objects,
    selectedStrokeIds,
    selectedObjectIds,
    curtainActive,
    curtainY,
    spotlightActive,
    spotlightPos,
    isSecondary,
  ]);

  useEffect(() => {
    drawPaperLayer();
  }, [drawPaperLayer]);

  useEffect(() => {
    drawCommittedLayer();
  }, [drawCommittedLayer]);

  useEffect(() => {
    drawOverlayLayer();
  }, [drawOverlayLayer]);

  // Spacebar Pan + Escape cancel multi-step construction tracking
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') spaceHeldRef.current = true;
      if (e.code === 'Escape') {
        geoStepPointsRef.current = [];
        geoRefLineRef.current = null;
        dragBoxRef.current = null;
        lassoRef.current = [];
        scheduleActiveDraw();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeldRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Reset multi-step geometry state when switching tool or shape type
  useEffect(() => {
    geoStepPointsRef.current = [];
    geoRefLineRef.current = null;
    snapTargetRef.current = null;
    scheduleActiveDraw();
  }, [activeTool, activeShapeType]);

  // Schedule active canvas redraw using requestAnimationFrame (ZERO React re-renders!)
  const scheduleActiveDraw = useCallback(() => {
    if (rafActiveRef.current !== null) return;
    rafActiveRef.current = requestAnimationFrame(() => {
      rafActiveRef.current = null;
      const c = activeCanvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const dpr = computeSafeDpr(pageW, pageH);
      const bw = Math.round(pageW * dpr);
      const bh = Math.round(pageH * dpr);
      if (c.width !== bw) c.width = bw;
      if (c.height !== bh) c.height = bh;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, pageW, pageH);

      const st = useBoardStore.getState();
      const dash = lineStyleToDash(st.shapeLineStyle);

      // Active stroke preview
      if (activePointsRef.current.length > 0 && st.activeTool === 'pen') {
        renderStroke(ctx, {
          penType: st.activePenType,
          color: st.penColor,
          opacity: st.penOpacity,
          width: st.penWidth,
          points: activePointsRef.current,
        });
        if (st.geometryTools.ruler.visible && activePointsRef.current.length >= 2) {
          const p0 = activePointsRef.current[0];
          const p1 = activePointsRef.current[activePointsRef.current.length - 1];
          const distCm = Math.hypot(p1.x - p0.x, p1.y - p0.y) / PX_PER_CM;
          if (distCm > 0.4) {
            ctx.save();
            ctx.fillStyle = '#0284c7';
            ctx.font = 'bold 12px ui-monospace, monospace';
            ctx.fillText(`${distCm.toFixed(1)} cm`, p1.x + 10, p1.y - 10);
            ctx.restore();
          }
        }
      }

      // Highlighted reference line for perpendicular / parallel construction
      if (st.activeTool === 'shape' && geoRefLineRef.current) {
        const ref = geoRefLineRef.current;
        ctx.save();
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 4.5;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(ref.x1, ref.y1);
        ctx.lineTo(ref.x2, ref.y2);
        ctx.stroke();
        ctx.restore();

        // Live preview passing through hovered/snapped point
        const cur = snapTargetRef.current ?? hoverWorldRef.current;
        if (cur && (st.activeShapeType === 'perpendicular' || st.activeShapeType === 'parallel')) {
          if (st.activeShapeType === 'perpendicular') {
            const g = computePerpendicularFromLine(ref.x1, ref.y1, ref.x2, ref.y2, cur);
            renderShapeObject(ctx, {
              id: '__preview_perp__',
              type: 'shape',
              shapeType: 'perpendicular',
              layerId: st.activeLayerId,
              x: g.ax,
              y: g.ay,
              x2: g.bx,
              y2: g.by,
              x3: g.foot.x,
              y3: g.foot.y,
              width: g.bx - g.ax,
              height: g.by - g.ay,
              rotation: 0,
              opacity: 0.78,
              strokeColor: st.penColor,
              fillColor: 'transparent',
              strokeWidth: st.shapeStrokeWidth,
              dash,
              showMeasurements: st.shapeShowMeasurements,
              timestamp: 0,
            });
          } else {
            const g = computeParallelFromLine(ref.x1, ref.y1, ref.x2, ref.y2, cur);
            renderShapeObject(ctx, {
              id: '__preview_para__',
              type: 'shape',
              shapeType: 'parallel',
              layerId: st.activeLayerId,
              x: g.ax,
              y: g.ay,
              x2: g.bx,
              y2: g.by,
              width: g.bx - g.ax,
              height: g.by - g.ay,
              rotation: 0,
              opacity: 0.78,
              strokeColor: st.penColor,
              fillColor: 'transparent',
              strokeWidth: st.shapeStrokeWidth,
              dash,
              showMeasurements: st.shapeShowMeasurements,
              timestamp: 0,
            });
          }
        }
      }

      // Multi-tap preview (bisector, angle, 2-tap segment/line/ray/vector/midpoint)
      const steps = geoStepPointsRef.current;
      const curPt = snapTargetRef.current ?? hoverWorldRef.current;
      if (st.activeTool === 'shape' && steps.length > 0 && !dragBoxRef.current) {
        // Draw already-picked anchor dots
        ctx.save();
        steps.forEach((p, idx) => {
          ctx.fillStyle = '#2563eb';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.font = 'bold 11px Inter, sans-serif';
          ctx.fillStyle = '#1d4ed8';
          ctx.fillText(idx === 0 ? '1' : idx === 1 ? '2' : '3', p.x + 7, p.y - 6);
        });
        ctx.restore();

        if (curPt) {
          if (TWO_TAP_OR_DRAG_SHAPES.has(st.activeShapeType) && steps.length === 1) {
            renderShapeObject(ctx, {
              id: '__preview_2tap__',
              type: 'shape',
              shapeType: st.activeShapeType,
              layerId: st.activeLayerId,
              x: steps[0].x,
              y: steps[0].y,
              x2: curPt.x,
              y2: curPt.y,
              width: curPt.x - steps[0].x,
              height: curPt.y - steps[0].y,
              rotation: 0,
              opacity: 0.78,
              strokeColor: st.penColor,
              fillColor: st.shapeFillColor,
              strokeWidth: st.shapeStrokeWidth,
              dash,
              showMeasurements: st.shapeShowMeasurements,
              timestamp: 0,
            });
          } else if (st.activeShapeType === 'midpoint' && steps.length === 1) {
            const mx = (steps[0].x + curPt.x) / 2;
            const my = (steps[0].y + curPt.y) / 2;
            ctx.save();
            ctx.strokeStyle = '#7c3aed';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(steps[0].x, steps[0].y);
            ctx.lineTo(curPt.x, curPt.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#7c3aed';
            ctx.beginPath();
            ctx.arc(mx, my, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (st.activeShapeType === 'bisector' || st.activeShapeType === 'angle') {
            if (steps.length === 1) {
              ctx.save();
              ctx.strokeStyle = st.penColor;
              ctx.globalAlpha = 0.65;
              ctx.setLineDash([5, 4]);
              ctx.lineWidth = Math.max(1.5, st.shapeStrokeWidth * 0.85);
              ctx.beginPath();
              ctx.moveTo(steps[0].x, steps[0].y);
              ctx.lineTo(curPt.x, curPt.y);
              ctx.stroke();
              ctx.restore();
            } else if (steps.length === 2) {
              renderShapeObject(ctx, {
                id: '__preview_angle__',
                type: 'shape',
                shapeType: st.activeShapeType,
                layerId: st.activeLayerId,
                x: steps[0].x,
                y: steps[0].y,
                x2: steps[1].x,
                y2: steps[1].y,
                x3: curPt.x,
                y3: curPt.y,
                width: 0,
                height: 0,
                rotation: 0,
                opacity: 0.82,
                strokeColor: st.penColor,
                fillColor: 'transparent',
                strokeWidth: st.shapeStrokeWidth,
                dash,
                showMeasurements: true,
                timestamp: 0,
              });
            }
          }
        }
      }

      // Drag box preview (shape, marquee select, area eraser, region screenshot, crop-extract)
      const box = dragBoxRef.current;
      if (box) {
        if (st.activeTool === 'shape') {
          const preview: ShapeObject = {
            id: '__preview__',
            type: 'shape',
            shapeType: st.activeShapeType,
            layerId: st.activeLayerId,
            x: box.x1,
            y: box.y1,
            x2: box.x2,
            y2: box.y2,
            width: box.x2 - box.x1,
            height: box.y2 - box.y1,
            rotation: 0,
            opacity: 0.88,
            strokeColor: st.penColor,
            fillColor: st.shapeFillColor,
            strokeWidth: st.shapeStrokeWidth,
            dash,
            showMeasurements: st.shapeShowMeasurements,
            timestamp: 0,
          };
          renderShapeObject(ctx, preview);
        } else {
          ctx.save();
          ctx.strokeStyle =
            st.activeTool === 'eraser'
              ? '#ef4444'
              : st.activeTool === 'region-shot'
                ? '#10b981'
                : st.activeTool === 'crop-extract'
                  ? '#7c3aed'
                  : '#2563eb';
          ctx.fillStyle =
            st.activeTool === 'eraser'
              ? 'rgba(239,68,68,0.12)'
              : st.activeTool === 'region-shot'
                ? 'rgba(16,185,129,0.12)'
                : st.activeTool === 'crop-extract'
                  ? 'rgba(124,58,237,0.12)'
                  : 'rgba(37,99,235,0.10)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.fillRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
          ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1);
          ctx.restore();
        }
      }

      // Lasso polygon preview
      if (lassoRef.current.length > 1) {
        ctx.save();
        ctx.strokeStyle = st.activeTool === 'eraser' ? '#ef4444' : '#2563eb';
        ctx.fillStyle = st.activeTool === 'eraser' ? 'rgba(239,68,68,0.1)' : 'rgba(37,99,235,0.08)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(lassoRef.current[0].x, lassoRef.current[0].y);
        for (let i = 1; i < lassoRef.current.length; i++) {
          ctx.lineTo(lassoRef.current[i].x, lassoRef.current[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // GeoGebra magnetic snap target indicator & compact pill
      if (st.activeTool === 'shape' && snapTargetRef.current) {
        const snap = snapTargetRef.current;
        const col = SNAP_COLORS[snap.kind];
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(snap.x, snap.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(snap.x, snap.y, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(snap.x, snap.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // Pill label
        ctx.font = '600 11px Inter, system-ui, sans-serif';
        const tw = ctx.measureText(snap.label).width;
        const px = snap.x + 12;
        const py = snap.y - 24;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(px, py, tw + 12, 19, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(snap.label, px + 6, py + 13);
        ctx.restore();
      }

      // Live Eraser cursor circle
      if (
        st.activeTool === 'eraser' &&
        st.eraserMode !== 'area' &&
        st.eraserMode !== 'lasso' &&
        hoverWorldRef.current
      ) {
        const h = hoverWorldRef.current;
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(h.x, h.y, st.eraserSize, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // FPS counter
      fpsRef.current.frames++;
      const now = performance.now();
      if (now - fpsRef.current.last > 500) {
        const fps = Math.round((fpsRef.current.frames * 1000) / (now - fpsRef.current.last));
        fpsRef.current.frames = 0;
        fpsRef.current.last = now;
        if (st.settings.showFPS) st.setFps(fps);
      }
    });
  }, [pageW, pageH]);

  const startLaserLoop = useCallback(() => {
    if (rafLaserRef.current !== null) return;
    const tick = () => {
      drawOverlayLayer();
      if (laserTrailsRef.current.length > 0) {
        rafLaserRef.current = requestAnimationFrame(tick);
      } else {
        rafLaserRef.current = null;
      }
    };
    rafLaserRef.current = requestAnimationFrame(tick);
  }, [drawOverlayLayer]);

  const makePoint = (ev: PointerEvent, st: ReturnType<typeof useBoardStore.getState>): StrokePoint => {
    const pos = toWorld(ev.clientX, ev.clientY);
    let px = pos.x;
    let py = pos.y;
    if (st.activeTool === 'pen' && st.geometryTools.ruler.visible) {
      const snapped = snapPointToRulerEdge(px, py, st.geometryTools.ruler, 22);
      if (snapped.snapped) {
        px = snapped.x;
        py = snapped.y;
      }
    }
    const hasHardwarePressure = ev.pointerType === 'pen' && ev.pressure > 0;
    const snap = st.settings.snapToGrid && st.settings.gridSize > 0;
    const gx = snap ? Math.round(px / st.settings.gridSize) * st.settings.gridSize : px;
    const gy = snap ? Math.round(py / st.settings.gridSize) * st.settings.gridSize : py;
    return {
      x: gx,
      y: gy,
      // Strictly NO fake pressure on mouse input!
      pressure: hasHardwarePressure ? ev.pressure : 0.5,
      hasHardwarePressure,
      tiltX: ev.pointerType === 'pen' ? ev.tiltX || 0 : 0,
      tiltY: ev.pointerType === 'pen' ? ev.tiltY || 0 : 0,
      t: ev.timeStamp,
    };
  };

  const ensureAutoPoint = (pt: Point, st: ReturnType<typeof useBoardStore.getState>, existing: Page['objects']) => {
    const hasPoint = existing.some(
      (o) =>
        o.type === 'shape' &&
        (o.shapeType === 'point' || o.shapeType === 'midpoint' || o.shapeType === 'intersection') &&
        Math.hypot(o.x - pt.x, o.y - pt.y) <= 10
    );
    if (hasPoint) return null;
    return {
      id: uid('pt'),
      type: 'shape' as const,
      shapeType: 'point' as const,
      layerId: st.activeLayerId,
      x: pt.x,
      y: pt.y,
      width: 0,
      height: 0,
      rotation: 0,
      opacity: 1,
      strokeColor: st.penColor,
      fillColor: st.penColor,
      strokeWidth: Math.max(2.5, st.shapeStrokeWidth),
      label: getNextPointLabel(existing),
      timestamp: Date.now(),
    };
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (isSecondary) return;
    const world = toWorld(e.clientX, e.clientY);
    const pt = page.objects.find(
      (o) =>
        o.type === 'shape' &&
        (o.shapeType === 'point' || o.shapeType === 'midpoint' || o.shapeType === 'intersection') &&
        Math.hypot(o.x - world.x, o.y - world.y) <= 20
    );
    if (pt && pt.type === 'shape') {
      const next = window.prompt('Đổi tên điểm (VD: A, B, M, H, O):', pt.label ?? '');
      if (next !== null) {
        useBoardStore.getState().updateObject(pt.id, { label: next.trim() });
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (isSecondary) return;
    const st = useBoardStore.getState();

    // iPad/tablet "Chỉ bút" mode: let finger touch scroll natively without drawing
    if (
      st.touchOnlyScroll &&
      e.pointerType === 'touch' &&
      (st.activeTool === 'pen' || st.activeTool === 'eraser' || st.activeTool === 'shape')
    ) {
      return;
    }

    // Activate this page immediately when the user starts interacting with it
    if (page.id !== st.lesson.activePageId) {
      st.setActivePage(page.id);
    }

    // Palm rejection: ignore touch when stylus is active
    if (e.pointerType === 'pen') activePenPointerRef.current = e.pointerId;
    if (st.settings.palmRejection && e.pointerType === 'touch' && activePenPointerRef.current !== null) {
      return;
    }

    const native = e.nativeEvent;
    const world = toWorld(e.clientX, e.clientY);
    hoverWorldRef.current = world;

    // Curtain drag
    if (st.curtainActive && st.activeTool === 'curtain') {
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      isDrawingRef.current = true;
      st.setCurtain(true, Math.max(0.05, Math.min(0.95, 1 - world.y / pageH)));
      return;
    }

    // Spotlight move
    if (st.spotlightActive && st.activeTool === 'spotlight') {
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      isDrawingRef.current = true;
      st.setSpotlight(true, { ...st.spotlightPos, x: world.x, y: world.y });
      return;
    }

    // Bounded Pan mode (middle button, spacebar, or hand tool) via parent scroller
    if (e.button === 1 || spaceHeldRef.current || st.activeTool === 'hand') {
      const scroller = (e.currentTarget as HTMLElement).closest('[data-doc-scroller="true"]') as HTMLElement | null;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      panStartRef.current = {
        sx: e.clientX,
        sy: e.clientY,
        sl: scroller?.scrollLeft ?? 0,
        st: scroller?.scrollTop ?? 0,
        scroller,
      };
      return;
    }

    // Zoom tool click
    if (st.activeTool === 'zoom') {
      st.setZoom(e.shiftKey || e.button === 2 ? st.zoom * 0.8 : st.zoom * 1.25);
      return;
    }

    // Text tool click
    if (st.activeTool === 'text') {
      const text = window.prompt('Nhập văn bản chèn lên bảng:');
      if (text && text.trim()) {
        st.addObject({
          id: uid('txt'),
          type: 'text',
          layerId: st.activeLayerId,
          x: world.x,
          y: world.y,
          width: Math.max(120, text.length * 11),
          height: 36,
          rotation: 0,
          opacity: 1,
          text: text.trim(),
          color: st.penColor,
          fontSize: 24,
          timestamp: Date.now(),
        });
      }
      return;
    }

    // Prevent writing on locked layer
    const activeLayer = page.layers.find((l) => l.id === st.activeLayerId);
    if (activeLayer?.locked && (st.activeTool === 'pen' || st.activeTool === 'shape')) {
      st.pushToast('Lớp hiện tại đang bị khóa', 'warning');
      return;
    }

    // ======== GEOGEBRA INTERACTIVE SHAPE CONSTRUCTIONS ========
    if (st.activeTool === 'shape') {
      const curPage = st.getActivePage();
      const dash = lineStyleToDash(st.shapeLineStyle);
      const snap = findSnapTarget(world.x, world.y, curPage.objects, 18);
      snapTargetRef.current = snap;
      const pt: Point = snap ? { x: snap.x, y: snap.y } : world;
      const sType = st.activeShapeType;

      // 1) Single-tap Point (NO dragging required!)
      if (sType === 'point') {
        st.addObject({
          id: uid('pt'),
          type: 'shape',
          shapeType: 'point',
          layerId: st.activeLayerId,
          x: pt.x,
          y: pt.y,
          width: 0,
          height: 0,
          rotation: 0,
          opacity: 1,
          strokeColor: st.penColor,
          fillColor: st.penColor,
          strokeWidth: Math.max(2.5, st.shapeStrokeWidth),
          label: st.shapeAutoLabel ? getNextPointLabel(curPage.objects) : undefined,
          timestamp: Date.now(),
        });
        scheduleActiveDraw();
        return;
      }

      // 2) Single-tap Intersection (auto-snaps to nearest crossing of 2 lines/circles!)
      if (sType === 'intersection') {
        const ints = findAllIntersections(curPage.objects);
        let best: Point | null = null;
        let bestD = 32;
        for (const p of ints) {
          const d = Math.hypot(p.x - world.x, p.y - world.y);
          if (d <= bestD) {
            bestD = d;
            best = p;
          }
        }
        if (best) {
          const lbl = getNextPointLabel(curPage.objects);
          st.addObject({
            id: uid('int'),
            type: 'shape',
            shapeType: 'intersection',
            layerId: st.activeLayerId,
            x: best.x,
            y: best.y,
            width: 0,
            height: 0,
            rotation: 0,
            opacity: 1,
            strokeColor: '#ea580c',
            fillColor: '#ea580c',
            strokeWidth: Math.max(2.5, st.shapeStrokeWidth),
            label: lbl,
            timestamp: Date.now(),
          });
          st.pushToast(`Đã lấy giao điểm ${lbl}`, 'success');
        } else {
          st.pushToast('Chạm gần giao điểm của 2 đường để lấy điểm', 'info');
        }
        scheduleActiveDraw();
        return;
      }

      // 3) Midpoint: 1-tap directly on a segment, OR 2-tap between any two points
      if (sType === 'midpoint') {
        if (geoStepPointsRef.current.length === 0) {
          const nearLine = findNearestLinearObject(world.x, world.y, curPage.objects, 18);
          if (nearLine) {
            const mx = (nearLine.x1 + nearLine.x2) / 2;
            const my = (nearLine.y1 + nearLine.y2) / 2;
            const lbl = getNextPointLabel(curPage.objects);
            st.addObject({
              id: uid('mid'),
              type: 'shape',
              shapeType: 'midpoint',
              layerId: st.activeLayerId,
              x: mx,
              y: my,
              x2: mx,
              y2: my,
              width: 0,
              height: 0,
              rotation: 0,
              opacity: 1,
              strokeColor: '#7c3aed',
              fillColor: '#7c3aed',
              strokeWidth: st.shapeStrokeWidth,
              label: lbl,
              timestamp: Date.now(),
            });
            st.pushToast(`Đã lấy trung điểm ${lbl}`, 'success');
          } else {
            geoStepPointsRef.current = [pt];
            st.pushToast('Chạm điểm thứ 2 để lấy trung điểm', 'info');
          }
        } else {
          const p0 = geoStepPointsRef.current[0];
          geoStepPointsRef.current = [];
          const mx = (p0.x + pt.x) / 2;
          const my = (p0.y + pt.y) / 2;
          const lbl = getNextPointLabel(curPage.objects);
          st.addObject({
            id: uid('mid'),
            type: 'shape',
            shapeType: 'midpoint',
            layerId: st.activeLayerId,
            x: mx,
            y: my,
            x2: mx,
            y2: my,
            width: 0,
            height: 0,
            rotation: 0,
            opacity: 1,
            strokeColor: '#7c3aed',
            fillColor: '#7c3aed',
            strokeWidth: st.shapeStrokeWidth,
            label: lbl,
            timestamp: Date.now(),
          });
          st.pushToast(`Đã lấy trung điểm ${lbl}`, 'success');
        }
        scheduleActiveDraw();
        return;
      }

      // 4) Perpendicular / Parallel: Tap 1 selects reference line -> Tap 2 picks point
      if (sType === 'perpendicular' || sType === 'parallel') {
        if (!geoRefLineRef.current) {
          const near = findNearestLinearObject(world.x, world.y, curPage.objects, 22);
          if (near) {
            geoRefLineRef.current = near;
            st.pushToast(
              sType === 'perpendicular'
                ? 'Đã chọn đường chuẩn. Chạm 1 điểm để kẻ đường vuông góc!'
                : 'Đã chọn đường chuẩn. Chạm 1 điểm để kẻ đường song song!',
              'info'
            );
          } else {
            st.pushToast('Chạm vào một đường thẳng / đoạn thẳng có sẵn trước!', 'warning');
          }
        } else {
          const ref = geoRefLineRef.current;
          geoRefLineRef.current = null;
          if (sType === 'perpendicular') {
            const g = computePerpendicularFromLine(ref.x1, ref.y1, ref.x2, ref.y2, pt);
            const perpObj: ShapeObject = {
              id: uid('perp'),
              type: 'shape',
              shapeType: 'perpendicular',
              layerId: st.activeLayerId,
              x: g.ax,
              y: g.ay,
              x2: g.bx,
              y2: g.by,
              x3: g.foot.x,
              y3: g.foot.y,
              width: g.bx - g.ax,
              height: g.by - g.ay,
              rotation: 0,
              opacity: 1,
              strokeColor: st.penColor,
              fillColor: 'transparent',
              strokeWidth: st.shapeStrokeWidth,
              dash,
              lineStyle: st.shapeLineStyle,
              showMeasurements: st.shapeShowMeasurements,
              timestamp: Date.now(),
            };
            if (st.shapeAutoLabel) {
              const footPt = ensureAutoPoint(g.foot, st, curPage.objects);
              st.commitStrokesBatch((strokes, objects) => ({
                strokes,
                objects: footPt ? [...objects, perpObj, footPt] : [...objects, perpObj],
              }));
            } else {
              st.addObject(perpObj);
            }
          } else {
            const g = computeParallelFromLine(ref.x1, ref.y1, ref.x2, ref.y2, pt);
            st.addObject({
              id: uid('para'),
              type: 'shape',
              shapeType: 'parallel',
              layerId: st.activeLayerId,
              x: g.ax,
              y: g.ay,
              x2: g.bx,
              y2: g.by,
              width: g.bx - g.ax,
              height: g.by - g.ay,
              rotation: 0,
              opacity: 1,
              strokeColor: st.penColor,
              fillColor: 'transparent',
              strokeWidth: st.shapeStrokeWidth,
              dash,
              lineStyle: st.shapeLineStyle,
              showMeasurements: st.shapeShowMeasurements,
              timestamp: Date.now(),
            });
          }
        }
        scheduleActiveDraw();
        return;
      }

      // 5) Exact 3-tap Angle / Angle Bisector (A -> Vertex B -> C)
      if (sType === 'bisector' || sType === 'angle') {
        const nextSteps = [...geoStepPointsRef.current, pt];
        if (nextSteps.length < 3) {
          geoStepPointsRef.current = nextSteps;
          if (nextSteps.length === 1) st.pushToast('Chạm đỉnh góc (điểm thứ 2)', 'info');
          else st.pushToast('Chạm điểm thứ 3 để hoàn thành!', 'info');
        } else {
          const [A, B, C] = nextSteps;
          geoStepPointsRef.current = [];
          st.addObject({
            id: uid(sType),
            type: 'shape',
            shapeType: sType,
            layerId: st.activeLayerId,
            x: A.x,
            y: A.y,
            x2: B.x,
            y2: B.y,
            x3: C.x,
            y3: C.y,
            width: 0,
            height: 0,
            rotation: 0,
            opacity: 1,
            strokeColor: st.penColor,
            fillColor: 'transparent',
            strokeWidth: st.shapeStrokeWidth,
            dash,
            lineStyle: st.shapeLineStyle,
            showMeasurements: st.shapeShowMeasurements,
            timestamp: Date.now(),
          });
        }
        scheduleActiveDraw();
        return;
      }

      // 6) Hybrid 2-tap OR click-drag for segment / line / ray / vector / double-arrow
      if (TWO_TAP_OR_DRAG_SHAPES.has(sType)) {
        if (geoStepPointsRef.current.length === 1) {
          const p1 = geoStepPointsRef.current[0];
          geoStepPointsRef.current = [];
          if (Math.hypot(pt.x - p1.x, pt.y - p1.y) > 4) {
            const shapeObj: ShapeObject = {
              id: uid('shape'),
              type: 'shape',
              shapeType: sType,
              layerId: st.activeLayerId,
              x: p1.x,
              y: p1.y,
              x2: pt.x,
              y2: pt.y,
              width: pt.x - p1.x,
              height: pt.y - p1.y,
              rotation: 0,
              opacity: 1,
              strokeColor: st.penColor,
              fillColor: st.shapeFillColor,
              strokeWidth: st.shapeStrokeWidth,
              dash,
              lineStyle: st.shapeLineStyle,
              showMeasurements: st.shapeShowMeasurements,
              timestamp: Date.now(),
            };
            if (st.shapeAutoLabel && (sType === 'segment' || sType === 'vector')) {
              const extras: Page['objects'] = [];
              const ptA = ensureAutoPoint(p1, st, curPage.objects);
              if (ptA) extras.push(ptA);
              const ptB = ensureAutoPoint(pt, st, [...curPage.objects, ...extras]);
              if (ptB) extras.push(ptB);
              st.commitStrokesBatch((strokes, objects) => ({
                strokes,
                objects: [...objects, shapeObj, ...extras],
              }));
            } else {
              st.addObject(shapeObj);
            }
          }
          scheduleActiveDraw();
          return;
        }
        // Start potential drag OR 1st tap
        safeSetPointerCapture(e.currentTarget, e.pointerId);
        isDrawingRef.current = true;
        dragBoxRef.current = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
        scheduleActiveDraw();
        return;
      }

      // 7) Standard drag box shapes (with magnetic snap!)
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      isDrawingRef.current = true;
      dragBoxRef.current = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
      scheduleActiveDraw();
      return;
    }

    safeSetPointerCapture(e.currentTarget, e.pointerId);
    isDrawingRef.current = true;

    if (st.activeTool === 'pen') {
      const pt = makePoint(native, st);
      activePointsRef.current = [pt];
      scheduleActiveDraw();
    } else if (st.activeTool === 'region-shot' || st.activeTool === 'crop-extract') {
      dragBoxRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      scheduleActiveDraw();
    } else if (st.activeTool === 'eraser') {
      if (st.eraserMode === 'area') {
        dragBoxRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      } else if (st.eraserMode === 'lasso') {
        lassoRef.current = [world];
      } else {
        const curPage = st.getActivePage();
        eraserBeforeRef.current = { strokes: curPage.strokes, objects: curPage.objects };
        eraserDirtyRef.current = false;
        lastErasePosRef.current = world;
        const res = eraseAlongSegment(
          st.eraserMode,
          curPage.strokes,
          curPage.objects,
          world.x,
          world.y,
          world.x,
          world.y,
          st.eraserSize
        );
        if (res.changed) {
          eraserDirtyRef.current = true;
          st.previewReplacePageData(res.strokes, res.objects);
        }
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'lasso-select') {
      lassoRef.current = [world];
      scheduleActiveDraw();
    } else if (st.activeTool === 'select') {
      // Check bottom-right resize handle of single selected object first
      if (st.selectedObjectIds.length === 1) {
        const selObj = page.objects.find((o) => o.id === st.selectedObjectIds[0]);
        if (selObj && !selObj.locked) {
          const b = computeObjectBBox(selObj);
          if (Math.hypot(world.x - (b.maxX + 4), world.y - (b.maxY + 4)) <= 16) {
            dragResizeRef.current = { id: selObj.id, ox: selObj.x, oy: selObj.y, ow: selObj.width, oh: selObj.height };
            return;
          }
        }
      }
      // Hit test existing selection or items via spatial index
      const hits = spatialRef.current.queryPoint(world.x, world.y, 10);
      const hitObj = hits.find((h) => h.kind === 'object');
      const hitSt = hits.find((h) => h.kind === 'stroke');
      if (hitObj) {
        if (!st.selectedObjectIds.includes(hitObj.id)) {
          st.setSelection([], [hitObj.id]);
        }
        dragSelectRef.current = { sx: world.x, sy: world.y, moved: false };
      } else if (hitSt) {
        if (!st.selectedStrokeIds.includes(hitSt.id)) {
          st.setSelection([hitSt.id], []);
        }
        dragSelectRef.current = { sx: world.x, sy: world.y, moved: false };
      } else {
        st.setSelection([], []);
        dragBoxRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      }
      scheduleActiveDraw();
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isSecondary) return;
    const st = useBoardStore.getState();
    const world = toWorld(e.clientX, e.clientY);
    hoverWorldRef.current = world;

    if (panStartRef.current) {
      const p = panStartRef.current;
      if (p.scroller) {
        p.scroller.scrollLeft = p.sl - (e.clientX - p.sx);
        p.scroller.scrollTop = p.st - (e.clientY - p.sy);
      }
      return;
    }

    // Update hover snap target / eraser cursor even when pointer is NOT pressed
    if (!isDrawingRef.current) {
      if (st.activeTool === 'shape') {
        snapTargetRef.current = findSnapTarget(world.x, world.y, page.objects, 18);
        scheduleActiveDraw();
      } else if (st.activeTool === 'eraser') {
        scheduleActiveDraw();
      }
      return;
    }

    if (st.curtainActive && st.activeTool === 'curtain') {
      st.setCurtain(true, Math.max(0.05, Math.min(0.95, 1 - world.y / pageH)));
      return;
    }
    if (st.spotlightActive && st.activeTool === 'spotlight') {
      st.setSpotlight(true, { ...st.spotlightPos, x: world.x, y: world.y });
      return;
    }

    if (st.activeTool === 'pen') {
      // Safari fix: getCoalescedEvents() may return an empty array!
      const rawCoalesced = e.nativeEvent.getCoalescedEvents?.();
      const coalesced = rawCoalesced && rawCoalesced.length > 0 ? rawCoalesced : [e.nativeEvent];
      for (const ev of coalesced) {
        const raw = makePoint(ev, st);
        const prev = activePointsRef.current[activePointsRef.current.length - 1];
        const pt = prev && st.penStabilization > 0 ? stabilizePoint(prev, raw, st.penStabilization) : raw;
        if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.2) {
          activePointsRef.current.push(pt);
        }
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'shape') {
      const snap = findSnapTarget(world.x, world.y, page.objects, 18);
      snapTargetRef.current = snap;
      const pt = snap ? { x: snap.x, y: snap.y } : world;
      if (dragBoxRef.current) {
        dragBoxRef.current.x2 = pt.x;
        dragBoxRef.current.y2 = pt.y;
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'region-shot' || st.activeTool === 'crop-extract') {
      if (dragBoxRef.current) {
        dragBoxRef.current.x2 = world.x;
        dragBoxRef.current.y2 = world.y;
        scheduleActiveDraw();
      }
    } else if (st.activeTool === 'eraser') {
      if (st.eraserMode === 'area' && dragBoxRef.current) {
        dragBoxRef.current.x2 = world.x;
        dragBoxRef.current.y2 = world.y;
        scheduleActiveDraw();
      } else if (st.eraserMode === 'lasso') {
        lassoRef.current.push(world);
        scheduleActiveDraw();
      } else {
        const curPage = st.getActivePage();
        const prev = lastErasePosRef.current ?? world;
        lastErasePosRef.current = world;
        const res = eraseAlongSegment(
          st.eraserMode,
          curPage.strokes,
          curPage.objects,
          prev.x,
          prev.y,
          world.x,
          world.y,
          st.eraserSize
        );
        if (res.changed) {
          eraserDirtyRef.current = true;
          st.previewReplacePageData(res.strokes, res.objects);
        }
        scheduleActiveDraw();
      }
    } else if (st.activeTool === 'lasso-select') {
      lassoRef.current.push(world);
      scheduleActiveDraw();
    } else if (st.activeTool === 'select') {
      if (dragResizeRef.current) {
        const rz = dragResizeRef.current;
        const nw = Math.max(36, world.x - rz.ox);
        const nh = Math.max(24, world.y - rz.oy);
        st.updateObject(rz.id, { width: nw, height: nh });
        return;
      }
      if (dragSelectRef.current) {
        const dx = world.x - dragSelectRef.current.sx;
        const dy = world.y - dragSelectRef.current.sy;
        if (Math.hypot(dx, dy) > 1.5) {
          dragSelectRef.current.sx = world.x;
          dragSelectRef.current.sy = world.y;
          dragSelectRef.current.moved = true;
          st.updateSelectedTransform(dx, dy);
        }
      } else if (dragBoxRef.current) {
        dragBoxRef.current.x2 = world.x;
        dragBoxRef.current.y2 = world.y;
        scheduleActiveDraw();
      }
    }
  };

  const handlePointerLeave = () => {
    hoverWorldRef.current = null;
    snapTargetRef.current = null;
    scheduleActiveDraw();
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isSecondary) return;
    const st = useBoardStore.getState();

    if (e.pointerType === 'pen') activePenPointerRef.current = null;
    if (panStartRef.current) {
      panStartRef.current = null;
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    safeReleasePointerCapture(e.currentTarget, e.pointerId);

    if (st.activeTool === 'pen' && activePointsRef.current.length > 0) {
      const rawPts = activePointsRef.current;
      activePointsRef.current = [];

      if (st.activePenType === 'laser') {
        laserTrailsRef.current.push({
          points: smoothStrokePoints(rawPts, 0.5),
          color: st.penColor,
          width: st.penWidth,
          createdAt: performance.now(),
        });
        startLaserLoop();
      } else if (st.activePenType === 'smart-ink' || st.activePenType === 'shape-pen') {
        const shape = recognizeGeometricShape(rawPts, st.penColor, st.penWidth, st.activeLayerId);
        if (shape) {
          st.addObject(shape);
        } else {
          const pts = simplifyRDP(smoothStrokePoints(rawPts, st.penSmoothing), 0.35);
          st.commitStroke({
            id: uid('st'),
            layerId: st.activeLayerId,
            penType: st.activePenType,
            color: st.penColor,
            opacity: st.penOpacity,
            width: st.penWidth,
            smoothing: st.penSmoothing,
            stabilization: st.penStabilization,
            patternKind: st.penPattern,
            points: pts,
            bbox: computeStrokeBBox(pts, st.penWidth),
            timestamp: Date.now(),
          });
        }
      } else {
        const smoothed = smoothStrokePoints(rawPts, st.penSmoothing);
        const pts = simplifyRDP(smoothed, 0.3);
        const stroke: Stroke = {
          id: uid('st'),
          layerId: st.activeLayerId,
          penType: st.activePenType,
          color: st.penColor,
          opacity: st.penOpacity,
          width: st.penWidth,
          smoothing: st.penSmoothing,
          stabilization: st.penStabilization,
          patternKind: st.penPattern,
          points: pts,
          bbox: computeStrokeBBox(pts, st.penWidth),
          timestamp: Date.now(),
        };
        st.commitStroke(stroke);
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'shape' && dragBoxRef.current) {
      const box = dragBoxRef.current;
      dragBoxRef.current = null;
      const dist = Math.hypot(box.x2 - box.x1, box.y2 - box.y1);
      const sType = st.activeShapeType;
      const dash = lineStyleToDash(st.shapeLineStyle);

      if (TWO_TAP_OR_DRAG_SHAPES.has(sType) && dist <= 8) {
        // User tapped rather than dragged -> enter 2-tap mode!
        geoStepPointsRef.current = [{ x: box.x1, y: box.y1 }];
        scheduleActiveDraw();
        return;
      }

      if (dist > 4) {
        const curPage = st.getActivePage();
        const shapeObj: ShapeObject = {
          id: uid('shape'),
          type: 'shape',
          shapeType: sType,
          layerId: st.activeLayerId,
          x: box.x1,
          y: box.y1,
          x2: box.x2,
          y2: box.y2,
          width: box.x2 - box.x1,
          height: box.y2 - box.y1,
          rotation: 0,
          opacity: 1,
          strokeColor: st.penColor,
          fillColor: st.shapeFillColor,
          strokeWidth: st.shapeStrokeWidth,
          dash,
          lineStyle: st.shapeLineStyle,
          showMeasurements: st.shapeShowMeasurements,
          timestamp: Date.now(),
        };
        if (st.shapeAutoLabel && (sType === 'segment' || sType === 'vector')) {
          const extras: Page['objects'] = [];
          const ptA = ensureAutoPoint({ x: box.x1, y: box.y1 }, st, curPage.objects);
          if (ptA) extras.push(ptA);
          const ptB = ensureAutoPoint({ x: box.x2, y: box.y2 }, st, [...curPage.objects, ...extras]);
          if (ptB) extras.push(ptB);
          st.commitStrokesBatch((strokes, objects) => ({
            strokes,
            objects: [...objects, shapeObj, ...extras],
          }));
        } else {
          st.addObject(shapeObj);
        }
      }
      scheduleActiveDraw();
    } else if ((st.activeTool === 'region-shot' || st.activeTool === 'crop-extract') && dragBoxRef.current) {
      const b = dragBoxRef.current;
      const toolMode = st.activeTool;
      dragBoxRef.current = null;
      const rx = Math.max(0, Math.min(b.x1, b.x2));
      const ry = Math.max(0, Math.min(b.y1, b.y2));
      const rw = Math.min(pageW - rx, Math.abs(b.x2 - b.x1));
      const rh = Math.min(pageH - ry, Math.abs(b.y2 - b.y1));
      if (rw > 12 && rh > 12 && paperCanvasRef.current && committedCanvasRef.current) {
        const pRatioX = paperCanvasRef.current.width / pageW;
        const pRatioY = paperCanvasRef.current.height / pageH;
        const cRatioX = committedCanvasRef.current.width / pageW;
        const cRatioY = committedCanvasRef.current.height / pageH;
        const outScale = Math.min(2, pRatioX);
        const out = document.createElement('canvas');
        out.width = Math.round(rw * outScale);
        out.height = Math.round(rh * outScale);
        const ctx = out.getContext('2d')!;
        ctx.drawImage(paperCanvasRef.current, rx * pRatioX, ry * pRatioY, rw * pRatioX, rh * pRatioY, 0, 0, out.width, out.height);
        ctx.drawImage(committedCanvasRef.current, rx * cRatioX, ry * cRatioY, rw * cRatioX, rh * cRatioY, 0, 0, out.width, out.height);
        const dataUrl = out.toDataURL('image/png');
        if (toolMode === 'region-shot') {
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `dynskink-region-${Date.now()}.png`;
          a.click();
          st.pushToast('Đã chụp và tải xuống vùng đã chọn!', 'success');
          st.setActiveTool('pen');
        } else {
          st.setCroppedSnippet({ dataUrl, width: Math.round(rw), height: Math.round(rh), x: Math.round(rx), y: Math.round(ry), pageId: page.id });
          st.setActiveTool('select');
        }
      } else {
        st.setActiveTool('pen');
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'eraser') {
      if (st.eraserMode === 'area' && dragBoxRef.current) {
        const b = dragBoxRef.current;
        dragBoxRef.current = null;
        const rect: BBox = {
          minX: Math.min(b.x1, b.x2),
          minY: Math.min(b.y1, b.y2),
          maxX: Math.max(b.x1, b.x2),
          maxY: Math.max(b.y1, b.y2),
        };
        st.commitStrokesBatch((strokes, objects) => ({
          strokes: eraseStrokesByArea(strokes, rect),
          objects: eraseObjectsByArea(objects, rect),
        }));
      } else if (st.eraserMode === 'lasso' && lassoRef.current.length > 2) {
        const poly = lassoRef.current;
        lassoRef.current = [];
        st.commitStrokesBatch((strokes, objects) => eraseByLasso(strokes, objects, poly));
      } else {
        if (eraserDirtyRef.current && eraserBeforeRef.current) {
          st.commitEraseHistory(eraserBeforeRef.current);
        }
        eraserBeforeRef.current = null;
        eraserDirtyRef.current = false;
        lastErasePosRef.current = null;
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'lasso-select' && lassoRef.current.length > 2) {
      const poly = lassoRef.current;
      lassoRef.current = [];
      const sIds = page.strokes.filter((s) => s.points.some((p) => pointInPolygon(p.x, p.y, poly))).map((s) => s.id);
      const oIds = page.objects
        .filter((o) => pointInPolygon(o.x + o.width / 2, o.y + o.height / 2, poly))
        .map((o) => o.id);
      st.setSelection(sIds, oIds);
      scheduleActiveDraw();
    } else if (st.activeTool === 'select') {
      dragResizeRef.current = null;
      dragSelectRef.current = null;
      if (dragBoxRef.current) {
        const b = dragBoxRef.current;
        dragBoxRef.current = null;
        const rect: BBox = {
          minX: Math.min(b.x1, b.x2),
          minY: Math.min(b.y1, b.y2),
          maxX: Math.max(b.x1, b.x2),
          maxY: Math.max(b.y1, b.y2),
        };
        const sIds = page.strokes.filter((s) => bboxIntersects(s.bbox, rect)).map((s) => s.id);
        const oIds = page.objects.filter((o) => bboxIntersects(computeObjectBBox(o), rect)).map((o) => o.id);
        st.setSelection(sIds, oIds);
      }
      scheduleActiveDraw();
    }
  };

  const cursorClass =
    activeTool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'zoom'
        ? 'cursor-zoom-in'
        : activeTool === 'select'
          ? 'cursor-default'
          : activeTool === 'text'
            ? 'cursor-text'
            : activeTool === 'eraser'
              ? 'cursor-none'
              : 'cursor-crosshair';

  const allowTouchScroll =
    activeTool === 'hand' ||
    (touchOnlyScroll && (activeTool === 'pen' || activeTool === 'eraser' || activeTool === 'shape'));

  if (isSecondary) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-200/70">
        <div
          ref={stageRef}
          style={{ maxWidth: '96%', maxHeight: '96%', aspectRatio: `${pageW}/${pageH}` }}
          onContextMenu={(e) => e.preventDefault()}
          className="relative shrink-0 shadow-[0_6px_30px_rgba(15,23,42,0.10)] ring-1 ring-slate-200/90"
        >
          <canvas ref={paperCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
          <canvas ref={committedCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
          <canvas ref={activeCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
          <canvas ref={overlayCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
        </div>
        <div className="pointer-events-none absolute top-2 left-2 rounded bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
          Bảng phụ: {page.title}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      data-board-stage="true"
      data-page-id={page.id}
      style={{
        width: Math.round(pageW * zoom),
        height: Math.round(pageH * zoom),
        touchAction: allowTouchScroll ? 'pan-x pan-y' : 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onDoubleClick={handleDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative shrink-0 rounded-[2px] bg-white shadow-[0_6px_28px_rgba(15,23,42,0.10)] ring-1 transition-shadow ${
        isActivePage ? 'ring-blue-400/50' : 'ring-slate-200/90'
      } ${cursorClass}`}
    >
      <canvas ref={paperCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
      <canvas ref={committedCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
      <canvas ref={activeCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
      <canvas ref={overlayCanvasRef} className="absolute inset-0 h-full w-full pointer-events-none" />
      {isActivePage && <GeometryOverlay />}
    </div>
  );
};
