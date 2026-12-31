import type { BBox, CanvasObject, EraserMode, Stroke } from '@/core/types';
import {
  bboxIntersects,
  computeObjectBBox,
  computeStrokeBBox,
  pointInPolygon,
  pointToSegmentDist,
} from '@/core/spatialIndex';
import { distanceToShapeObject } from '@/modules/shapes/geoEngine';
import { uid } from '@/core/defaults';

export const ERASER_LABELS: Record<EraserMode, string> = {
  stroke: 'Tẩy nét & hình',
  partial: 'Tẩy một phần',
  area: 'Tẩy vùng chữ nhật',
  object: 'Tẩy đối tượng',
  lasso: 'Tẩy khoanh vùng',
  pixel: 'Tẩy mịn',
  intersection: 'Tẩy giao cắt',
};

export function strokeHitByCircle(stroke: Stroke, cx: number, cy: number, radius: number): boolean {
  const hitR = radius + stroke.width * 0.5;
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    return Math.hypot(pts[0].x - cx, pts[0].y - cy) <= hitR;
  }
  for (let i = 1; i < pts.length; i++) {
    if (pointToSegmentDist(cx, cy, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= hitR) {
      return true;
    }
  }
  return false;
}

export function objectHitByCircle(obj: CanvasObject, cx: number, cy: number, radius: number): boolean {
  if (obj.locked) return false;
  if (obj.type === 'shape') {
    const pad = (obj.strokeWidth ?? 2) * 0.6 + 4;
    return distanceToShapeObject(obj, cx, cy) <= radius + pad;
  }
  const b = computeObjectBBox(obj);
  return cx >= b.minX - radius && cx <= b.maxX + radius && cy >= b.minY - radius && cy <= b.maxY + radius;
}

/**
 * Splits a stroke into remaining segments after removing points within eraser circle.
 */
export function splitStrokeByEraser(stroke: Stroke, cx: number, cy: number, radius: number): Stroke[] {
  if (stroke.locked) return [stroke];
  const hitR = radius + stroke.width * 0.5;
  const segments: Stroke[] = [];
  let current: Stroke['points'] = [];

  for (const p of stroke.points) {
    if (Math.hypot(p.x - cx, p.y - cy) > hitR) {
      current.push(p);
    } else {
      if (current.length >= 2) {
        segments.push({
          ...stroke,
          id: uid('st'),
          points: current,
          bbox: computeStrokeBBox(current, stroke.width),
        });
      }
      current = [];
    }
  }
  if (current.length >= 2) {
    segments.push({
      ...stroke,
      id: uid('st'),
      points: current,
      bbox: computeStrokeBBox(current, stroke.width),
    });
  }
  return segments;
}

export function eraseStrokesByArea(strokes: Stroke[], rect: BBox): Stroke[] {
  return strokes.filter((s) => s.locked || !bboxIntersects(s.bbox, rect));
}

export function eraseObjectsByArea(objects: CanvasObject[], rect: BBox): CanvasObject[] {
  return objects.filter((o) => o.locked || !bboxIntersects(computeObjectBBox(o), rect));
}

export function eraseByLasso(
  strokes: Stroke[],
  objects: CanvasObject[],
  polygon: { x: number; y: number }[]
): { strokes: Stroke[]; objects: CanvasObject[] } {
  if (polygon.length < 3) return { strokes, objects };
  const nextStrokes = strokes.filter((s) => {
    if (s.locked) return true;
    return !s.points.some((p) => pointInPolygon(p.x, p.y, polygon));
  });
  const nextObjects = objects.filter((o) => {
    if (o.locked) return true;
    const b = computeObjectBBox(o);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    return !pointInPolygon(cx, cy, polygon);
  });
  return { strokes: nextStrokes, objects: nextObjects };
}

/**
 * Capsule sweep eraser: samples along (x1, y1) -> (x2, y2) so fast swipes NEVER skip strokes or shapes!
 */
export function eraseAlongSegment(
  mode: EraserMode,
  strokes: Stroke[],
  objects: CanvasObject[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number
): { strokes: Stroke[]; objects: CanvasObject[]; changed: boolean } {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const step = Math.max(4, radius * 0.45);
  const samples = Math.max(1, Math.ceil(dist / step));

  let curStrokes = strokes;
  let curObjects = objects;
  let changed = false;

  for (let i = 0; i <= samples; i++) {
    const t = samples === 0 ? 0 : i / samples;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;

    if (mode === 'object') {
      const nextObjects = curObjects.filter((o) => {
        if (!objectHitByCircle(o, px, py, radius)) return true;
        changed = true;
        return false;
      });
      curObjects = nextObjects;
      continue;
    }

    if (mode === 'partial' || mode === 'pixel' || mode === 'intersection') {
      const effR = mode === 'pixel' ? radius * 0.75 : mode === 'intersection' ? radius * 0.9 : radius;
      const out: Stroke[] = [];
      let localChanged = false;
      for (const s of curStrokes) {
        if (s.locked || !strokeHitByCircle(s, px, py, effR)) {
          out.push(s);
          continue;
        }
        localChanged = true;
        out.push(...splitStrokeByEraser(s, px, py, effR));
      }
      if (localChanged) {
        changed = true;
        curStrokes = out;
      }
      continue;
    }

    // Default smart eraser ('stroke'): erases BOTH strokes AND shapes touched by the sweep!
    const nextStrokes = curStrokes.filter((s) => {
      if (s.locked) return true;
      if (strokeHitByCircle(s, px, py, radius)) {
        changed = true;
        return false;
      }
      return true;
    });
    const nextObjects = curObjects.filter((o) => {
      if (!objectHitByCircle(o, px, py, radius)) return true;
      changed = true;
      return false;
    });
    curStrokes = nextStrokes;
    curObjects = nextObjects;
  }

  return { strokes: curStrokes, objects: curObjects, changed };
}

export function eraseAtPoint(
  mode: EraserMode,
  strokes: Stroke[],
  objects: CanvasObject[],
  x: number,
  y: number,
  radius: number
): { strokes: Stroke[]; objects: CanvasObject[]; changed: boolean } {
  return eraseAlongSegment(mode, strokes, objects, x, y, x, y, radius);
}
