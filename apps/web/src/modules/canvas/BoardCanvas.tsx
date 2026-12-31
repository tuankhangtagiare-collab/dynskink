import React, { useCallback, useEffect, useRef } from 'react';
import { useBoardStore } from '@/core/boardStore';
import { renderPaper } from '@/modules/paper/paperRenderer';
import {
  recognizeGeometricShape,
  renderStroke,
  simplifyRDP,
  smoothStrokePoints,
  stabilizePoint,
} from '@/modules/drawing/strokeEngine';
import {
  eraseAtPoint,
  eraseByLasso,
  eraseObjectsByArea,
  eraseStrokesByArea,
} from '@/modules/selection/eraserEngine';
import { renderCanvasObject, renderShapeObject } from '@/modules/shapes/shapeRenderer';
import {
  SpatialIndex,
  bboxIntersects,
  computeObjectBBox,
  computeStrokeBBox,
  pointInPolygon,
} from '@/core/spatialIndex';
import { uid } from '@/core/defaults';
import type { BBox, Page, ShapeObject, Stroke, StrokePoint } from '@/core/types';
import { GeometryOverlay } from '@/modules/geometry-tools/GeometryOverlay';
import { PX_PER_CM, snapPointToRulerEdge } from '@/modules/geometry-tools/geometryMath';

type LaserTrail = { points: StrokePoint[]; color: string; width: number; createdAt: number };

type Props = {
  page: Page;
  isSecondary?: boolean;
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

  const zoom = useBoardStore((s) => s.zoom);
  const activePageId = useBoardStore((s) => s.lesson.activePageId);
  const activeTool = useBoardStore((s) => s.activeTool);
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

  // Render Paper Layer at safe HiDPI resolution (capped for tall Long Note sheets)
  const drawPaperLayer = useCallback(() => {
    const c = paperCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const maxSafeDpr = Math.min(2.5, 16000 / Math.max(pageW, pageH));
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, maxSafeDpr));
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
    const maxSafeDpr = Math.min(2.5, 16000 / Math.max(pageW, pageH));
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, maxSafeDpr));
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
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

  // Spacebar Pan tracking
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        spaceHeldRef.current = true;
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

  // Schedule active canvas redraw using requestAnimationFrame (ZERO React re-renders!)
  const scheduleActiveDraw = useCallback(() => {
    if (rafActiveRef.current !== null) return;
    rafActiveRef.current = requestAnimationFrame(() => {
      rafActiveRef.current = null;
      const c = activeCanvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const maxSafeDpr = Math.min(2.5, 16000 / Math.max(pageW, pageH));
      const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, maxSafeDpr));
      const bw = Math.round(pageW * dpr);
      const bh = Math.round(pageH * dpr);
      if (c.width !== bw) c.width = bw;
      if (c.height !== bh) c.height = bh;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, pageW, pageH);

      const st = useBoardStore.getState();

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
            opacity: 0.9,
            strokeColor: st.penColor,
            fillColor: st.shapeFillColor,
            strokeWidth: st.shapeStrokeWidth,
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

  const handlePointerDown = (e: React.PointerEvent) => {
    if (isSecondary) return;
    const st = useBoardStore.getState();

    // Activate this page immediately when the user starts interacting with it
    if (page.id !== st.lesson.activePageId) {
      st.setActivePage(page.id);
    }

    // Palm rejection: ignore touch when stylus is active or touchToDraw disabled for pen tool
    if (e.pointerType === 'pen') activePenPointerRef.current = e.pointerId;
    if (st.settings.palmRejection && e.pointerType === 'touch' && activePenPointerRef.current !== null) {
      return;
    }

    const native = e.nativeEvent;
    const world = toWorld(e.clientX, e.clientY);

    // Curtain drag
    if (st.curtainActive && st.activeTool === 'curtain') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      st.setCurtain(true, Math.max(0.05, Math.min(0.95, 1 - world.y / pageH)));
      return;
    }

    // Spotlight move
    if (st.spotlightActive && st.activeTool === 'spotlight') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      st.setSpotlight(true, { ...st.spotlightPos, x: world.x, y: world.y });
      return;
    }

    // Bounded Pan mode (middle button, spacebar, or hand tool) via parent scroller
    if (e.button === 1 || spaceHeldRef.current || st.activeTool === 'hand') {
      const scroller = (e.currentTarget as HTMLElement).closest('[data-doc-scroller="true"]') as HTMLElement | null;
      e.currentTarget.setPointerCapture(e.pointerId);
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

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (st.activeTool === 'pen') {
      const pt = makePoint(native, st);
      activePointsRef.current = [pt];
      scheduleActiveDraw();
    } else if (st.activeTool === 'shape' || st.activeTool === 'region-shot' || st.activeTool === 'crop-extract') {
      dragBoxRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      scheduleActiveDraw();
    } else if (st.activeTool === 'eraser') {
      if (st.eraserMode === 'area') {
        dragBoxRef.current = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      } else if (st.eraserMode === 'lasso') {
        lassoRef.current = [world];
      } else {
        const res = eraseAtPoint(st.eraserMode, page.strokes, page.objects, world.x, world.y, st.eraserSize);
        if (res.changed) {
          st.commitStrokesBatch(() => ({ strokes: res.strokes, objects: res.objects }));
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
      const hits = spatialRef.current.queryPoint(world.x, world.y, 8);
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

    if (panStartRef.current) {
      const p = panStartRef.current;
      if (p.scroller) {
        p.scroller.scrollLeft = p.sl - (e.clientX - p.sx);
        p.scroller.scrollTop = p.st - (e.clientY - p.sy);
      }
      return;
    }

    if (!isDrawingRef.current) return;
    const world = toWorld(e.clientX, e.clientY);

    if (st.curtainActive && st.activeTool === 'curtain') {
      st.setCurtain(true, Math.max(0.05, Math.min(0.95, 1 - world.y / pageH)));
      return;
    }
    if (st.spotlightActive && st.activeTool === 'spotlight') {
      st.setSpotlight(true, { ...st.spotlightPos, x: world.x, y: world.y });
      return;
    }

    if (st.activeTool === 'pen') {
      const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
      for (const ev of coalesced) {
        const raw = makePoint(ev, st);
        const prev = activePointsRef.current[activePointsRef.current.length - 1];
        const pt = prev && st.penStabilization > 0 ? stabilizePoint(prev, raw, st.penStabilization) : raw;
        if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.2) {
          activePointsRef.current.push(pt);
        }
      }
      scheduleActiveDraw();
    } else if (st.activeTool === 'shape' || st.activeTool === 'region-shot' || st.activeTool === 'crop-extract') {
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
        const res = eraseAtPoint(st.eraserMode, curPage.strokes, curPage.objects, world.x, world.y, st.eraserSize);
        if (res.changed) {
          st.commitStrokesBatch(() => ({ strokes: res.strokes, objects: res.objects }));
        }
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

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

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
      if (Math.hypot(box.x2 - box.x1, box.y2 - box.y1) > 4) {
        st.addObject({
          id: uid('shape'),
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
          opacity: 1,
          strokeColor: st.penColor,
          fillColor: st.shapeFillColor,
          strokeWidth: st.shapeStrokeWidth,
          showMeasurements: st.shapeShowMeasurements,
          timestamp: Date.now(),
        });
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
            : 'cursor-crosshair';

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
      style={{ width: Math.round(pageW * zoom), height: Math.round(pageH * zoom) }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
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
