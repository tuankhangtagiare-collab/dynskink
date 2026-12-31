import type { CanvasObject, Point, ShapeObject } from '@/core/types';
import { computeObjectBBox, pointToSegmentDist } from '@/core/spatialIndex';

export type LinearKind = 'segment' | 'ray' | 'line';

export type LinearPrimitive = {
  objId: string;
  kind: LinearKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type CirclePrimitive = {
  objId: string;
  cx: number;
  cy: number;
  r: number;
};

export type SnapTargetKind = 'point' | 'intersection' | 'midpoint' | 'vertex' | 'on-curve';

export type SnapTarget = {
  x: number;
  y: number;
  kind: SnapTargetKind;
  label: string;
  objId?: string;
};

export type BisectorGeometry = {
  dirX: number;
  dirY: number;
  angleDeg: number;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  length: number;
};

export type PerpendicularGeometry = {
  foot: Point;
  ax: number;
  ay: number;
  bx: number;
  by: number;
};

export type ParallelGeometry = {
  ax: number;
  ay: number;
  bx: number;
  by: number;
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function getNextPointLabel(objects: CanvasObject[]): string {
  const used = new Set<string>();
  for (const o of objects) {
    if (o.type === 'shape' && (o.shapeType === 'point' || o.shapeType === 'midpoint' || o.shapeType === 'intersection') && o.label) {
      used.add(o.label.trim());
    }
  }
  for (let i = 0; i < ALPHABET.length; i++) {
    const ch = ALPHABET[i];
    if (!used.has(ch)) return ch;
  }
  for (let n = 1; n <= 99; n++) {
    for (let i = 0; i < ALPHABET.length; i++) {
      const lbl = `${ALPHABET[i]}${n}`;
      if (!used.has(lbl)) return lbl;
    }
  }
  return 'P';
}

export function lineStyleToDash(style?: 'solid' | 'dashed' | 'dotted'): number[] | undefined {
  if (style === 'dashed') return [8, 6];
  if (style === 'dotted') return [2, 5];
  return undefined;
}

function getBoxRect(s: ShapeObject) {
  const rx = Math.min(s.x, s.x + s.width);
  const ry = Math.min(s.y, s.y + s.height);
  const rw = Math.abs(s.width);
  const rh = Math.abs(s.height);
  return { rx, ry, rw, rh, cx: rx + rw / 2, cy: ry + rh / 2 };
}

function polygonEdges(pts: Point[], objId: string): LinearPrimitive[] {
  const out: LinearPrimitive[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-3) {
      out.push({ objId, kind: 'segment', x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
  }
  return out;
}

export function getShapeVertices(s: ShapeObject): Point[] {
  const { rx, ry, rw, rh, cx } = getBoxRect(s);
  switch (s.shapeType) {
    case 'triangle':
    case 'isosceles-triangle':
      return [
        { x: cx, y: ry },
        { x: rx + rw, y: ry + rh },
        { x: rx, y: ry + rh },
      ];
    case 'right-triangle':
      return [
        { x: rx, y: ry },
        { x: rx, y: ry + rh },
        { x: rx + rw, y: ry + rh },
      ];
    case 'square': {
      const side = Math.min(rw, rh);
      return [
        { x: rx, y: ry },
        { x: rx + side, y: ry },
        { x: rx + side, y: ry + side },
        { x: rx, y: ry + side },
      ];
    }
    case 'rectangle':
      return [
        { x: rx, y: ry },
        { x: rx + rw, y: ry },
        { x: rx + rw, y: ry + rh },
        { x: rx, y: ry + rh },
      ];
    case 'rhombus':
      return [
        { x: cx, y: ry },
        { x: rx + rw, y: ry + rh / 2 },
        { x: cx, y: ry + rh },
        { x: rx, y: ry + rh / 2 },
      ];
    case 'trapezoid': {
      const inset = rw * 0.2;
      return [
        { x: rx + inset, y: ry },
        { x: rx + rw - inset, y: ry },
        { x: rx + rw, y: ry + rh },
        { x: rx, y: ry + rh },
      ];
    }
    case 'parallelogram': {
      const skew = rw * 0.22;
      return [
        { x: rx + skew, y: ry },
        { x: rx + rw, y: ry },
        { x: rx + rw - skew, y: ry + rh },
        { x: rx, y: ry + rh },
      ];
    }
    default:
      return [];
  }
}

export function extractLinearPrimitives(objects: CanvasObject[]): LinearPrimitive[] {
  const out: LinearPrimitive[] = [];
  for (const o of objects) {
    if (o.type !== 'shape') continue;
    const x1 = o.x;
    const y1 = o.y;
    const x2 = o.x2 ?? o.x + o.width;
    const y2 = o.y2 ?? o.y + o.height;

    if (
      o.shapeType === 'segment' ||
      o.shapeType === 'vector' ||
      o.shapeType === 'double-arrow'
    ) {
      if (Math.hypot(x2 - x1, y2 - y1) > 1e-3) {
        out.push({ objId: o.id, kind: 'segment', x1, y1, x2, y2 });
      }
    } else if (o.shapeType === 'ray') {
      if (Math.hypot(x2 - x1, y2 - y1) > 1e-3) {
        out.push({ objId: o.id, kind: 'ray', x1, y1, x2, y2 });
      }
    } else if (o.shapeType === 'line' || o.shapeType === 'perpendicular' || o.shapeType === 'parallel') {
      if (Math.hypot(x2 - x1, y2 - y1) > 1e-3) {
        out.push({ objId: o.id, kind: 'line', x1, y1, x2, y2 });
      }
    } else if (o.shapeType === 'bisector' && o.x2 !== undefined && o.y2 !== undefined && o.x3 !== undefined && o.y3 !== undefined) {
      const A = { x: o.x, y: o.y };
      const B = { x: o.x2, y: o.y2 };
      const C = { x: o.x3, y: o.y3 };
      const g = computeBisectorGeometry(A, B, C);
      out.push({ objId: o.id, kind: 'ray', x1: B.x, y1: B.y, x2: B.x + g.dirX * g.length, y2: B.y + g.dirY * g.length });
    } else if (o.shapeType === 'angle' && o.x2 !== undefined && o.y2 !== undefined && o.x3 !== undefined && o.y3 !== undefined) {
      out.push({ objId: o.id, kind: 'segment', x1: o.x2, y1: o.y2, x2: o.x, y2: o.y });
      out.push({ objId: o.id, kind: 'segment', x1: o.x2, y1: o.y2, x2: o.x3, y2: o.y3 });
    } else {
      const verts = getShapeVertices(o);
      if (verts.length >= 2) {
        out.push(...polygonEdges(verts, o.id));
      }
    }
  }
  return out;
}

export function extractCirclePrimitives(objects: CanvasObject[]): CirclePrimitive[] {
  const out: CirclePrimitive[] = [];
  for (const o of objects) {
    if (o.type !== 'shape' || o.shapeType !== 'circle') continue;
    const { cx, cy, rw, rh } = getBoxRect(o);
    const r = Math.min(rw, rh) / 2;
    if (r >= 2) out.push({ objId: o.id, cx, cy, r });
  }
  return out;
}

export function computeLineLineIntersection(a: LinearPrimitive, b: LinearPrimitive): Point | null {
  const dax = a.x2 - a.x1;
  const day = a.y2 - a.y1;
  const dbx = b.x2 - b.x1;
  const dby = b.y2 - b.y1;
  const det = dax * dby - day * dbx;
  if (Math.abs(det) < 1e-6) return null;

  const dx = b.x1 - a.x1;
  const dy = b.y1 - a.y1;
  const t = (dx * dby - dy * dbx) / det;
  const u = (dx * day - dy * dax) / det;

  const eps = 1e-3;
  if (a.kind === 'segment' && (t < -eps || t > 1 + eps)) return null;
  if (a.kind === 'ray' && t < -eps) return null;
  if (b.kind === 'segment' && (u < -eps || u > 1 + eps)) return null;
  if (b.kind === 'ray' && u < -eps) return null;

  return { x: a.x1 + t * dax, y: a.y1 + t * day };
}

export function computeLineCircleIntersections(line: LinearPrimitive, circle: CirclePrimitive): Point[] {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const fx = line.x1 - circle.cx;
  const fy = line.y1 - circle.cy;

  const A = dx * dx + dy * dy;
  if (A < 1e-6) return [];
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - circle.r * circle.r;

  const disc = B * B - 4 * A * C;
  if (disc < -1e-4) return [];

  const sqrtDisc = Math.sqrt(Math.max(0, disc));
  const ts = disc <= 1e-4 ? [-B / (2 * A)] : [(-B - sqrtDisc) / (2 * A), (-B + sqrtDisc) / (2 * A)];
  const eps = 1e-3;
  const out: Point[] = [];
  for (const t of ts) {
    if (line.kind === 'segment' && (t < -eps || t > 1 + eps)) continue;
    if (line.kind === 'ray' && t < -eps) continue;
    out.push({ x: line.x1 + t * dx, y: line.y1 + t * dy });
  }
  return out;
}

export function computeCircleCircleIntersections(c1: CirclePrimitive, c2: CirclePrimitive): Point[] {
  const dx = c2.cx - c1.cx;
  const dy = c2.cy - c1.cy;
  const d = Math.hypot(dx, dy);
  if (d < 1e-5 || d > c1.r + c2.r + 1e-3 || d < Math.abs(c1.r - c2.r) - 1e-3) return [];

  const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d);
  const hSq = c1.r * c1.r - a * a;
  const h = Math.sqrt(Math.max(0, hSq));

  const xm = c1.cx + (a * dx) / d;
  const ym = c1.cy + (a * dy) / d;
  if (h < 1e-3) return [{ x: xm, y: ym }];

  const rx = (-dy * h) / d;
  const ry = (dx * h) / d;
  return [
    { x: xm + rx, y: ym + ry },
    { x: xm - rx, y: ym - ry },
  ];
}

function dedupePoints(pts: Point[], tol = 3): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (!out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= tol)) {
      out.push(p);
    }
  }
  return out;
}

export function findAllIntersections(objects: CanvasObject[]): Point[] {
  const lines = extractLinearPrimitives(objects);
  const circles = extractCirclePrimitives(objects);
  const raw: Point[] = [];

  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[i].objId === lines[j].objId) continue;
      const hit = computeLineLineIntersection(lines[i], lines[j]);
      if (hit) raw.push(hit);
    }
  }
  for (const l of lines) {
    for (const c of circles) {
      if (l.objId === c.objId) continue;
      raw.push(...computeLineCircleIntersections(l, c));
    }
  }
  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) {
      if (circles[i].objId === circles[j].objId) continue;
      raw.push(...computeCircleCircleIntersections(circles[i], circles[j]));
    }
  }
  return dedupePoints(raw, 4);
}

function closestPointOnLinear(x: number, y: number, l: LinearPrimitive): { pt: Point; dist: number } {
  const dx = l.x2 - l.x1;
  const dy = l.y2 - l.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return { pt: { x: l.x1, y: l.y1 }, dist: Math.hypot(x - l.x1, y - l.y1) };
  let t = ((x - l.x1) * dx + (y - l.y1) * dy) / lenSq;
  if (l.kind === 'segment') t = Math.max(0, Math.min(1, t));
  else if (l.kind === 'ray') t = Math.max(0, t);
  const px = l.x1 + t * dx;
  const py = l.y1 + t * dy;
  return { pt: { x: px, y: py }, dist: Math.hypot(x - px, y - py) };
}

export function findSnapTarget(
  x: number,
  y: number,
  objects: CanvasObject[],
  radius = 16
): SnapTarget | null {
  // Priority 1: existing point object
  let bestPoint: SnapTarget | null = null;
  let bestDist = radius;
  for (const o of objects) {
    if (o.type === 'shape' && (o.shapeType === 'point' || o.shapeType === 'midpoint' || o.shapeType === 'intersection')) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d <= bestDist) {
        bestDist = d;
        bestPoint = {
          x: o.x,
          y: o.y,
          kind: 'point',
          label: o.label ? `Điểm ${o.label}` : 'Điểm',
          objId: o.id,
        };
      }
    }
  }
  if (bestPoint) return bestPoint;

  // Priority 2: mathematical intersection
  const intersections = findAllIntersections(objects);
  let bestInt: SnapTarget | null = null;
  bestDist = radius + 4;
  for (const p of intersections) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestDist) {
      bestDist = d;
      bestInt = { x: p.x, y: p.y, kind: 'intersection', label: 'Giao điểm' };
    }
  }
  if (bestInt) return bestInt;

  // Priority 3: midpoint of any segment
  const lines = extractLinearPrimitives(objects);
  let bestMid: SnapTarget | null = null;
  bestDist = Math.max(10, radius - 2);
  for (const l of lines) {
    if (l.kind !== 'segment') continue;
    const mx = (l.x1 + l.x2) / 2;
    const my = (l.y1 + l.y2) / 2;
    const d = Math.hypot(mx - x, my - y);
    if (d <= bestDist) {
      bestDist = d;
      bestMid = { x: mx, y: my, kind: 'midpoint', label: 'Trung điểm', objId: l.objId };
    }
  }
  if (bestMid) return bestMid;

  // Priority 4: vertex / endpoint of segment/ray/polygon or circle center
  let bestVert: SnapTarget | null = null;
  bestDist = radius;
  for (const l of lines) {
    const d1 = Math.hypot(l.x1 - x, l.y1 - y);
    if (d1 <= bestDist) {
      bestDist = d1;
      bestVert = { x: l.x1, y: l.y1, kind: 'vertex', label: 'Đỉnh', objId: l.objId };
    }
    if (l.kind === 'segment') {
      const d2 = Math.hypot(l.x2 - x, l.y2 - y);
      if (d2 <= bestDist) {
        bestDist = d2;
        bestVert = { x: l.x2, y: l.y2, kind: 'vertex', label: 'Đỉnh', objId: l.objId };
      }
    }
  }
  const circles = extractCirclePrimitives(objects);
  for (const c of circles) {
    const dc = Math.hypot(c.cx - x, c.cy - y);
    if (dc <= bestDist) {
      bestDist = dc;
      bestVert = { x: c.cx, y: c.cy, kind: 'vertex', label: 'Tâm', objId: c.objId };
    }
  }
  if (bestVert) return bestVert;

  // Priority 5: closest point on curve (line/segment/circle)
  let bestCurve: SnapTarget | null = null;
  bestDist = radius * 0.85;
  for (const l of lines) {
    const hit = closestPointOnLinear(x, y, l);
    if (hit.dist <= bestDist) {
      bestDist = hit.dist;
      bestCurve = { x: hit.pt.x, y: hit.pt.y, kind: 'on-curve', label: 'Trên đường', objId: l.objId };
    }
  }
  for (const c of circles) {
    const dc = Math.hypot(x - c.cx, y - c.cy);
    const rimDist = Math.abs(dc - c.r);
    if (rimDist <= bestDist && dc > 1e-3) {
      bestDist = rimDist;
      bestCurve = {
        x: c.cx + ((x - c.cx) / dc) * c.r,
        y: c.cy + ((y - c.cy) / dc) * c.r,
        kind: 'on-curve',
        label: 'Trên đường tròn',
        objId: c.objId,
      };
    }
  }
  return bestCurve;
}

export function findNearestLinearObject(
  x: number,
  y: number,
  objects: CanvasObject[],
  maxDist = 18
): { obj: ShapeObject; x1: number; y1: number; x2: number; y2: number } | null {
  const lines = extractLinearPrimitives(objects);
  const byId = new Map<string, ShapeObject>();
  for (const o of objects) {
    if (o.type === 'shape') byId.set(o.id, o);
  }
  let best: { obj: ShapeObject; x1: number; y1: number; x2: number; y2: number } | null = null;
  let bestDist = maxDist;
  for (const l of lines) {
    const hit = closestPointOnLinear(x, y, l);
    if (hit.dist <= bestDist) {
      const obj = byId.get(l.objId);
      if (!obj) continue;
      bestDist = hit.dist;
      best = { obj, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2 };
    }
  }
  return best;
}

export function computeBisectorGeometry(A: Point, B: Point, C: Point): BisectorGeometry {
  const vax = A.x - B.x;
  const vay = A.y - B.y;
  const vcx = C.x - B.x;
  const vcy = C.y - B.y;
  const la = Math.hypot(vax, vay) || 1;
  const lc = Math.hypot(vcx, vcy) || 1;
  const uax = vax / la;
  const uay = vay / la;
  const ucx = vcx / lc;
  const ucy = vcy / lc;

  const dot = Math.max(-1, Math.min(1, uax * ucx + uay * ucy));
  const angleRad = Math.acos(dot);
  const angleDeg = (angleRad * 180) / Math.PI;

  const angA = Math.atan2(uay, uax);
  const angC = Math.atan2(ucy, ucx);

  // Shortest counter-clockwise sweep from startAngle to endAngle <= PI
  let diff = angC - angA;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;

  const startAngle = diff >= 0 ? angA : angC;
  const endAngle = startAngle + Math.abs(diff);
  const midAngle = startAngle + Math.abs(diff) / 2;

  let dirX = uax + ucx;
  let dirY = uay + ucy;
  const dLen = Math.hypot(dirX, dirY);
  if (dLen < 1e-5) {
    // 180° straight angle: pick perpendicular direction
    dirX = -uay;
    dirY = uax;
  } else {
    dirX /= dLen;
    dirY /= dLen;
  }

  return {
    dirX,
    dirY,
    angleDeg,
    startAngle,
    endAngle,
    midAngle,
    length: Math.max(120, Math.min(340, Math.max(la, lc) * 1.15)),
  };
}

export function computePerpendicularFromLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  P: Point
): PerpendicularGeometry {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 1;
  const t = ((P.x - x1) * dx + (P.y - y1) * dy) / lenSq;
  const foot: Point = { x: x1 + t * dx, y: y1 + t * dy };

  const len = Math.sqrt(lenSq);
  // Unit normal perpendicular to line
  const nx = -dy / len;
  const ny = dx / len;
  const distToLine = Math.hypot(P.x - foot.x, P.y - foot.y);
  const half = Math.max(160, distToLine + 80);

  if (distToLine < 2) {
    return {
      foot,
      ax: foot.x - nx * half,
      ay: foot.y - ny * half,
      bx: foot.x + nx * half,
      by: foot.y + ny * half,
    };
  }
  const ux = (P.x - foot.x) / distToLine;
  const uy = (P.y - foot.y) / distToLine;
  return {
    foot,
    ax: foot.x - ux * 60,
    ay: foot.y - uy * 60,
    bx: foot.x + ux * (distToLine + 100),
    by: foot.y + uy * (distToLine + 100),
  };
}

export function computeParallelFromLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  P: Point,
  halfLen = 220
): ParallelGeometry {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const span = Math.max(halfLen, len * 0.65);
  return {
    ax: P.x - ux * span,
    ay: P.y - uy * span,
    bx: P.x + ux * span,
    by: P.y + uy * span,
  };
}

export function distanceToShapeObject(obj: ShapeObject, x: number, y: number): number {
  const x1 = obj.x;
  const y1 = obj.y;
  const x2 = obj.x2 ?? obj.x + obj.width;
  const y2 = obj.y2 ?? obj.y + obj.height;

  switch (obj.shapeType) {
    case 'point':
    case 'intersection':
      return Math.hypot(x - x1, y - y1);
    case 'midpoint':
      return x1 === x2 && y1 === y2
        ? Math.hypot(x - x1, y - y1)
        : Math.min(pointToSegmentDist(x, y, x1, y1, x2, y2), Math.hypot(x - (x1 + x2) / 2, y - (y1 + y2) / 2));
    case 'segment':
    case 'vector':
    case 'double-arrow':
      return pointToSegmentDist(x, y, x1, y1, x2, y2);
    case 'ray':
      return closestPointOnLinear(x, y, { objId: obj.id, kind: 'ray', x1, y1, x2, y2 }).dist;
    case 'line':
    case 'perpendicular':
    case 'parallel':
      return closestPointOnLinear(x, y, { objId: obj.id, kind: 'line', x1, y1, x2, y2 }).dist;
    case 'circle': {
      const { cx, cy, rw, rh } = getBoxRect(obj);
      const r = Math.min(rw, rh) / 2;
      return Math.abs(Math.hypot(x - cx, y - cy) - r);
    }
    case 'bisector':
      if (obj.x2 !== undefined && obj.y2 !== undefined && obj.x3 !== undefined && obj.y3 !== undefined) {
        const A = { x: obj.x, y: obj.y };
        const B = { x: obj.x2, y: obj.y2 };
        const C = { x: obj.x3, y: obj.y3 };
        const g = computeBisectorGeometry(A, B, C);
        return Math.min(
          pointToSegmentDist(x, y, B.x, B.y, A.x, A.y),
          pointToSegmentDist(x, y, B.x, B.y, C.x, C.y),
          pointToSegmentDist(x, y, B.x, B.y, B.x + g.dirX * g.length, B.y + g.dirY * g.length)
        );
      }
      break;
    case 'angle':
      if (obj.x2 !== undefined && obj.y2 !== undefined && obj.x3 !== undefined && obj.y3 !== undefined) {
        return Math.min(
          pointToSegmentDist(x, y, obj.x2, obj.y2, obj.x, obj.y),
          pointToSegmentDist(x, y, obj.x2, obj.y2, obj.x3, obj.y3)
        );
      }
      break;
  }

  const verts = getShapeVertices(obj);
  if (verts.length >= 2) {
    let minD = Infinity;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      minD = Math.min(minD, pointToSegmentDist(x, y, a.x, a.y, b.x, b.y));
    }
    return minD;
  }

  // Fallback: bbox distance
  const b = computeObjectBBox(obj);
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dy = Math.max(b.minY - y, 0, y - b.maxY);
  return Math.hypot(dx, dy);
}
