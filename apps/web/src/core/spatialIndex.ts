import type { BBox, Stroke, CanvasObject } from './types';

export type SpatialEntry = {
  id: string;
  kind: 'stroke' | 'object';
  bbox: BBox;
};

export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function bboxContainsPoint(b: BBox, x: number, y: number, pad = 0): boolean {
  return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
}

export function computeStrokeBBox(points: { x: number; y: number }[], width: number): BBox {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = points[0].x;
  let maxY = points[0].y;
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = Math.max(4, width * 0.75);
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

export function computeObjectBBox(obj: CanvasObject): BBox {
  const x1 = obj.x;
  const y1 = obj.y;
  const x2 = obj.x + obj.width;
  const y2 = obj.y + obj.height;
  return {
    minX: Math.min(x1, x2),
    minY: Math.min(y1, y2),
    maxX: Math.max(x1, x2),
    maxY: Math.max(y1, y2),
  };
}

/**
 * Lightweight Spatial Hash Grid for O(1) average lookup of strokes & objects.
 * Optimized for low-RAM laptops and fast stylus eraser/selection hit-testing.
 */
export class SpatialIndex {
  private cellSize: number;
  private buckets: Map<string, Set<string>> = new Map();
  private entries: Map<string, SpatialEntry> = new Map();

  constructor(cellSize = 128) {
    this.cellSize = cellSize;
  }

  clear(): void {
    this.buckets.clear();
    this.entries.clear();
  }

  private keysForBBox(bbox: BBox): string[] {
    const minCx = Math.floor(bbox.minX / this.cellSize);
    const maxCx = Math.floor(bbox.maxX / this.cellSize);
    const minCy = Math.floor(bbox.minY / this.cellSize);
    const maxCy = Math.floor(bbox.maxY / this.cellSize);
    // Avoid pathological cell explosion for huge lines.
    if ((maxCx - minCx + 1) * (maxCy - minCy + 1) > 256) {
      return ['__overflow__'];
    }
    const keys: string[] = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        keys.push(`${cx},${cy}`);
      }
    }
    return keys;
  }

  insert(entry: SpatialEntry): void {
    if (this.entries.has(entry.id)) {
      this.remove(entry.id);
    }
    this.entries.set(entry.id, entry);
    for (const k of this.keysForBBox(entry.bbox)) {
      let set = this.buckets.get(k);
      if (!set) {
        set = new Set();
        this.buckets.set(k, set);
      }
      set.add(entry.id);
    }
  }

  remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    for (const k of this.keysForBBox(entry.bbox)) {
      const set = this.buckets.get(k);
      if (set) {
        set.delete(id);
        if (set.size === 0) this.buckets.delete(k);
      }
    }
    this.entries.delete(id);
  }

  rebuild(strokes: Stroke[], objects: CanvasObject[]): void {
    this.clear();
    for (const s of strokes) {
      if (!s.erased) {
        this.insert({ id: s.id, kind: 'stroke', bbox: s.bbox });
      }
    }
    for (const o of objects) {
      this.insert({ id: o.id, kind: 'object', bbox: computeObjectBBox(o) });
    }
  }

  queryRect(rect: BBox): SpatialEntry[] {
    const seen = new Set<string>();
    const results: SpatialEntry[] = [];
    const checkKeys = [...this.keysForBBox(rect), '__overflow__'];
    for (const k of checkKeys) {
      const set = this.buckets.get(k);
      if (!set) continue;
      for (const id of set) {
        if (seen.has(id)) continue;
        seen.add(id);
        const entry = this.entries.get(id);
        if (entry && bboxIntersects(entry.bbox, rect)) {
          results.push(entry);
        }
      }
    }
    return results;
  }

  queryPoint(x: number, y: number, radius = 4): SpatialEntry[] {
    return this.queryRect({
      minX: x - radius,
      minY: y - radius,
      maxX: x + radius,
      maxY: y + radius,
    });
  }

  size(): number {
    return this.entries.size;
  }
}

export function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function pointInPolygon(x: number, y: number, polygon: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
