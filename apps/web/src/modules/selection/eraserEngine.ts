import type { BBox, CanvasObject, EraserMode, Stroke } from '@/core/types';
import {
  bboxIntersects,
  computeObjectBBox,
  computeStrokeBBox,
  pointInPolygon,
  pointToSegmentDist,
} from '@/core/spatialIndex';
import { uid } from '@/core/defaults';

export const ERASER_LABELS: Record<EraserMode, string> = {
  stroke: 'Tẩy nét',
  partial: 'Tẩy một phần',
  area: 'Tẩy vùng chữ nhật',
  object: 'Tẩy đối tượng',
  lasso: 'Tẩy khoanh vùng',
  pixel: 'Tẩy điểm ảnh (mịn)',
  intersection: 'Tẩy giao cắt',
};

export function strokeHitByCircle(stroke: Stroke, cx: number, cy: number, radius: number): boolean {
  const hitR = radius + stroke.width * 0.5;
  const pts = stroke.points;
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
    const cx = o.x + o.width / 2;
    const cy = o.y + o.height / 2;
    return !pointInPolygon(cx, cy, polygon);
  });
  return { strokes: nextStrokes, objects: nextObjects };
}

export function eraseAtPoint(
  mode: EraserMode,
  strokes: Stroke[],
  objects: CanvasObject[],
  x: number,
  y: number,
  radius: number
): { strokes: Stroke[]; objects: CanvasObject[]; changed: boolean } {
  let changed = false;

  if (mode === 'object') {
    const nextObjects = objects.filter((o) => {
      if (o.locked) return true;
      const b = computeObjectBBox(o);
      const hit = x >= b.minX - radius && x <= b.maxX + radius && y >= b.minY - radius && y <= b.maxY + radius;
      if (hit) changed = true;
      return !hit;
    });
    return { strokes, objects: nextObjects, changed };
  }

  if (mode === 'partial' || mode === 'pixel' || mode === 'intersection') {
    const out: Stroke[] = [];
    for (const s of strokes) {
      if (s.locked || !strokeHitByCircle(s, x, y, radius)) {
        out.push(s);
        continue;
      }
      changed = true;
      if (mode === 'intersection' && s.points.length > 4) {
        // Trim only the intersected sub-range
        out.push(...splitStrokeByEraser(s, x, y, radius * 0.9));
      } else {
        out.push(...splitStrokeByEraser(s, x, y, mode === 'pixel' ? radius * 0.75 : radius));
      }
    }
    return { strokes: out, objects, changed };
  }

  // Default: Stroke Eraser
  const nextStrokes = strokes.filter((s) => {
    if (s.locked) return true;
    const hit = strokeHitByCircle(s, x, y, radius);
    if (hit) changed = true;
    return !hit;
  });
  return { strokes: nextStrokes, objects, changed };
}
