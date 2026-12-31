import type { BBox, PenType, ShapeObject, Stroke, StrokePoint } from '@/core/types';
import { computeStrokeBBox, pointToSegmentDist } from '@/core/spatialIndex';
import { uid } from '@/core/defaults';

export const PEN_LABELS: Record<PenType, string> = {
  ballpoint: 'Bút bi',
  fountain: 'Bút máy',
  gel: 'Bút gel',
  pencil: 'Bút chì',
  brush: 'Bút lông',
  marker: 'Bút dạ',
  highlighter: 'Dạ quang',
  calligraphy: 'Thư pháp',
  chalk: 'Phấn',
  crayon: 'Sáp màu',
  neon: 'Neon',
  laser: 'Laser',
  rainbow: 'Cầu vồng',
  dashed: 'Nét đứt',
  dotted: 'Nét chấm',
  pattern: 'Hoa văn',
  texture: 'Kết cấu',
  'shape-pen': 'Bút vẽ hình',
  'smart-ink': 'Smart Ink',
};

/**
 * Chaikin corner-cutting smoothing preserving endpoints & pressure.
 */
export function smoothStrokePoints(points: StrokePoint[], smoothing: number): StrokePoint[] {
  if (points.length < 3 || smoothing <= 0.05) return points;
  const iterations = smoothing > 0.65 ? 2 : 1;
  let current = points;
  for (let it = 0; it < iterations; it++) {
    const next: StrokePoint[] = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const a = current[i];
      const b = current[i + 1];
      next.push({
        x: 0.75 * a.x + 0.25 * b.x,
        y: 0.75 * a.y + 0.25 * b.y,
        pressure: 0.75 * a.pressure + 0.25 * b.pressure,
        hasHardwarePressure: a.hasHardwarePressure || b.hasHardwarePressure,
        tiltX: (a.tiltX + b.tiltX) / 2,
        tiltY: (a.tiltY + b.tiltY) / 2,
        t: a.t + (b.t - a.t) * 0.25,
      });
      next.push({
        x: 0.25 * a.x + 0.75 * b.x,
        y: 0.25 * a.y + 0.75 * b.y,
        pressure: 0.25 * a.pressure + 0.75 * b.pressure,
        hasHardwarePressure: a.hasHardwarePressure || b.hasHardwarePressure,
        tiltX: (a.tiltX + b.tiltX) / 2,
        tiltY: (a.tiltY + b.tiltY) / 2,
        t: a.t + (b.t - a.t) * 0.75,
      });
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

/**
 * Ramer-Douglas-Peucker simplification for low-RAM storage optimization.
 */
export function simplifyRDP(points: StrokePoint[], epsilon: number): StrokePoint[] {
  if (points.length <= 2 || epsilon <= 0) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end <= start + 1) continue;
    const a = points[start];
    const b = points[end];
    let maxDist = -1;
    let index = start;
    for (let i = start + 1; i < end; i++) {
      const d = pointToSegmentDist(points[i].x, points[i].y, a.x, a.y, b.x, b.y);
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (maxDist > epsilon) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  const out: StrokePoint[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

/**
 * Real-time stabilizer (exponential moving average).
 */
export function stabilizePoint(
  prev: StrokePoint,
  raw: StrokePoint,
  stabilization: number
): StrokePoint {
  const k = Math.max(0.18, 1 - stabilization * 0.72);
  return {
    x: prev.x + (raw.x - prev.x) * k,
    y: prev.y + (raw.y - prev.y) * k,
    pressure: raw.hasHardwarePressure ? prev.pressure + (raw.pressure - prev.pressure) * k : raw.pressure,
    hasHardwarePressure: raw.hasHardwarePressure,
    tiltX: raw.tiltX,
    tiltY: raw.tiltY,
    t: raw.t,
  };
}

// Cached procedural grain patterns for silky-smooth realistic pencil & chalk (no noisy beads!)
const patternCache = new Map<string, CanvasPattern | null>();

function getGrainPattern(
  ctx: CanvasRenderingContext2D,
  kind: 'pencil' | 'chalk' | 'crayon',
  color: string
): CanvasPattern | null {
  const key = `${kind}:${color}`;
  if (patternCache.has(key)) return patternCache.get(key)!;
  if (typeof document === 'undefined') return null;

  const size = kind === 'chalk' ? 64 : 48;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.fillStyle = color;
  // Deterministic fine tooth grain
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (kind === 'pencil') {
    // High-density fine graphite tooth
    octx.globalAlpha = 0.85;
    octx.fillRect(0, 0, size, size);
    octx.clearRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = rand();
        if (r > 0.16) {
          octx.globalAlpha = 0.48 + r * 0.48;
          octx.fillRect(x, y, 1, 1);
        }
      }
    }
  } else if (kind === 'chalk') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = rand();
        if (r > 0.24) {
          octx.globalAlpha = 0.36 + r * 0.62;
          octx.fillRect(x, y, r > 0.8 ? 2 : 1, 1);
        }
      }
    }
  } else {
    // Waxy crayon diagonal streaks
    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      const y = rand() * size;
      octx.globalAlpha = 0.42 + rand() * 0.55;
      octx.fillRect(x, y, 2 + rand() * 2, 1.5);
    }
  }

  const pat = ctx.createPattern(off, 'repeat');
  if (patternCache.size > 60) patternCache.clear();
  patternCache.set(key, pat);
  return pat;
}

type SamplePt = { x: number; y: number; r: number };

/**
 * Resample stroke with quadratic Bezier midpoint interpolation for buttery smooth ribbons.
 */
function buildSmoothSamples(
  pts: StrokePoint[],
  radiusFn: (p: StrokePoint, i: number, prev: StrokePoint) => number
): SamplePt[] {
  const out: SamplePt[] = [];
  if (pts.length === 0) return out;
  const r0 = radiusFn(pts[0], 0, pts[0]);
  out.push({ x: pts[0].x, y: pts[0].y, r: r0 });

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const d = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const targetR = radiusFn(curr, i, prev);
    const prevR = out[out.length - 1].r;
    const steps = Math.max(1, Math.min(12, Math.ceil(d / 3)));

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
        r: prevR + (targetR - prevR) * t,
      });
    }
  }
  return out;
}

/**
 * Silky-smooth variable-width vector polygon ribbon renderer.
 * Eliminates jagged joints, segmented beads, and pixelated edges!
 */
function renderSmoothRibbon(
  ctx: CanvasRenderingContext2D,
  samples: SamplePt[],
  fill: string | CanvasPattern
): void {
  if (samples.length < 2) return;
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];

  for (let i = 0; i < samples.length; i++) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;
    const r = Math.max(0.35, samples[i].r);
    left.push({ x: samples[i].x + nx * r, y: samples[i].y + ny * r });
    right.push({ x: samples[i].x - nx * r, y: samples[i].y - ny * r });
  }

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length - 1; i++) {
    const mx = (left[i].x + left[i + 1].x) * 0.5;
    const my = (left[i].y + left[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(left[i].x, left[i].y, mx, my);
  }
  const lastL = left[left.length - 1];
  ctx.lineTo(lastL.x, lastL.y);

  // Smooth rounded end cap
  const endPt = samples[samples.length - 1];
  const prevEnd = samples[samples.length - 2];
  const endAngle = Math.atan2(endPt.y - prevEnd.y, endPt.x - prevEnd.x);
  ctx.arc(endPt.x, endPt.y, Math.max(0.35, endPt.r), endAngle + Math.PI / 2, endAngle - Math.PI / 2, true);

  for (let i = right.length - 2; i > 0; i--) {
    const mx = (right[i].x + right[i - 1].x) * 0.5;
    const my = (right[i].y + right[i - 1].y) * 0.5;
    ctx.quadraticCurveTo(right[i].x, right[i].y, mx, my);
  }
  const firstR = right[0];
  ctx.lineTo(firstR.x, firstR.y);

  // Smooth rounded start cap
  const startPt = samples[0];
  const nextStart = samples[1];
  const startAngle = Math.atan2(nextStart.y - startPt.y, nextStart.x - startPt.x);
  ctx.arc(startPt.x, startPt.y, Math.max(0.35, startPt.r), startAngle - Math.PI / 2, startAngle + Math.PI / 2, true);

  ctx.closePath();
  ctx.fill();
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Pick<Stroke, 'penType' | 'color' | 'opacity' | 'width' | 'points' | 'patternKind'>
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = stroke.opacity;

  const baseW = Math.max(0.6, stroke.width);

  // Crisp single dot tap
  if (pts.length === 1) {
    const p = pts[0];
    const r = (p.hasHardwarePressure ? baseW * (0.45 + p.pressure * 1.1) : baseW) * 0.5;
    ctx.fillStyle = stroke.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.8, r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const drawSmoothPath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  };

  switch (stroke.penType) {
    case 'highlighter': {
      ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW;
      ctx.lineCap = 'butt';
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'neon': {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = baseW * 3.0;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW * 1.35;
      drawSmoothPath();
      ctx.stroke();
      ctx.shadowBlur = baseW * 1.1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, baseW * 0.42);
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'laser': {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW;
      drawSmoothPath();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, baseW * 0.4);
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'dashed': {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW;
      ctx.setLineDash([baseW * 3.5, baseW * 2.2]);
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'dotted': {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW;
      ctx.setLineDash([0.1, baseW * 2.2]);
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'rainbow': {
      ctx.lineWidth = baseW;
      for (let i = 1; i < pts.length; i++) {
        const hue = (i * 5) % 360;
        ctx.strokeStyle = `hsl(${hue}, 90%, 52%)`;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      break;
    }

    case 'chalk': {
      const pat = getGrainPattern(ctx, 'chalk', stroke.color);
      ctx.strokeStyle = pat ?? stroke.color;
      ctx.lineWidth = baseW * 1.15;
      drawSmoothPath();
      ctx.stroke();
      // Soft chalk halo
      ctx.globalAlpha = stroke.opacity * 0.22;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW * 1.45;
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'crayon': {
      const pat = getGrainPattern(ctx, 'crayon', stroke.color);
      ctx.strokeStyle = pat ?? stroke.color;
      ctx.lineWidth = baseW * 1.3;
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'pencil': {
      const pat = getGrainPattern(ctx, 'pencil', stroke.color);
      const hasP = pts.some((p) => p.hasHardwarePressure);
      if (hasP) {
        const samples = buildSmoothSamples(pts, (p) => (baseW * (0.4 + p.pressure * 0.9)) * 0.5);
        renderSmoothRibbon(ctx, samples, pat ?? stroke.color);
      } else {
        ctx.strokeStyle = pat ?? stroke.color;
        ctx.lineWidth = baseW;
        drawSmoothPath();
        ctx.stroke();
      }
      break;
    }

    case 'calligraphy': {
      // Smooth flat-nib calligraphy ribbon modulated by stroke direction & real tilt/pressure
      const nibAngle = Math.PI / 4;
      const samples = buildSmoothSamples(pts, (p, _i, prev) => {
        const ang = p.tiltX || p.tiltY ? Math.atan2(p.tiltY, p.tiltX) : nibAngle;
        const moveAng = Math.atan2(p.y - prev.y, p.x - prev.x);
        const factor = 0.28 + 0.72 * Math.abs(Math.sin(moveAng - ang));
        const pMul = p.hasHardwarePressure ? 0.55 + p.pressure * 0.9 : 1;
        return baseW * 0.72 * factor * pMul;
      });
      renderSmoothRibbon(ctx, samples, stroke.color);
      break;
    }

    case 'fountain':
    case 'brush': {
      // Smooth variable-width ribbon! On stylus uses true hardware pressure.
      // On mouse (no hardware pressure), stays truthful with gentle natural taper at start/end.
      const total = Math.max(1, pts.length - 1);
      const samples = buildSmoothSamples(pts, (p, i) => {
        const t = i / total;
        const taper = stroke.penType === 'brush'
          ? Math.min(1, Math.sin(t * Math.PI) * 1.45 + 0.22)
          : Math.min(1, (t < 0.08 ? 0.55 + t * 5.6 : t > 0.92 ? 0.55 + (1 - t) * 5.6 : 1));
        const pMul = p.hasHardwarePressure ? 0.28 + p.pressure * 1.35 : 1;
        return (baseW * 0.52) * pMul * taper;
      });
      renderSmoothRibbon(ctx, samples, stroke.color);
      break;
    }

    case 'pattern': {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW;
      drawSmoothPath();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = stroke.opacity * 0.78;
      for (let i = 1; i < pts.length - 1; i += 3) {
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, Math.max(0.9, baseW * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'texture': {
      const pat = getGrainPattern(ctx, 'crayon', stroke.color);
      ctx.strokeStyle = pat ?? stroke.color;
      ctx.lineWidth = baseW * 1.25;
      drawSmoothPath();
      ctx.stroke();
      ctx.globalAlpha = stroke.opacity * 0.35;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = Math.max(0.8, baseW * 0.5);
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'marker': {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = baseW;
      ctx.lineCap = 'square';
      drawSmoothPath();
      ctx.stroke();
      break;
    }

    case 'ballpoint':
    case 'gel':
    case 'shape-pen':
    case 'smart-ink':
    default: {
      const hasPressure = pts.some((p) => p.hasHardwarePressure);
      if (hasPressure) {
        const samples = buildSmoothSamples(pts, (p) => baseW * (0.4 + p.pressure * 0.95) * 0.5);
        renderSmoothRibbon(ctx, samples, stroke.color);
      } else {
        // Razor-sharp quadratic curve
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = baseW;
        drawSmoothPath();
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

/**
 * Deterministic, NON-AI geometric recognizer for Shape Pen & Smart Ink.
 */
export function recognizeGeometricShape(
  points: StrokePoint[],
  color: string,
  width: number,
  layerId: string
): ShapeObject | null {
  if (points.length < 6) return null;
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    totalLen += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  if (totalLen < 35) return null;

  const first = points[0];
  const last = points[points.length - 1];
  const chord = Math.hypot(last.x - first.x, last.y - first.y);

  // Straight line check
  if (chord / totalLen > 0.92) {
    return {
      id: uid('shape'),
      type: 'shape',
      shapeType: 'segment',
      layerId,
      x: first.x,
      y: first.y,
      x2: last.x,
      y2: last.y,
      width: last.x - first.x,
      height: last.y - first.y,
      rotation: 0,
      opacity: 1,
      strokeColor: color,
      fillColor: 'transparent',
      strokeWidth: width,
      timestamp: Date.now(),
    };
  }

  const bbox: BBox = computeStrokeBBox(points, 0);
  const bw = bbox.maxX - bbox.minX;
  const bh = bbox.maxY - bbox.minY;
  const diag = Math.hypot(bw, bh);
  if (diag < 30 || chord > diag * 0.28) return null;

  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const meanR = radii.reduce((s, r) => s + r, 0) / radii.length;
  const variance = radii.reduce((s, r) => s + (r - meanR) ** 2, 0) / radii.length;
  const stdRatio = Math.sqrt(variance) / Math.max(meanR, 1);
  const aspect = Math.min(bw, bh) / Math.max(bw, bh, 1);

  if (stdRatio < 0.16 && aspect > 0.72) {
    const r = (bw + bh) / 4;
    return {
      id: uid('shape'),
      type: 'shape',
      shapeType: 'circle',
      layerId,
      x: cx - r,
      y: cy - r,
      width: r * 2,
      height: r * 2,
      rotation: 0,
      opacity: 1,
      strokeColor: color,
      fillColor: 'transparent',
      strokeWidth: width,
      timestamp: Date.now(),
    };
  }

  const simplified = simplifyRDP(points, diag * 0.065);
  const corners = simplified.length;
  if (corners === 4 || corners === 3) {
    return {
      id: uid('shape'),
      type: 'shape',
      shapeType: 'triangle',
      layerId,
      x: bbox.minX,
      y: bbox.minY,
      width: bw,
      height: bh,
      rotation: 0,
      opacity: 1,
      strokeColor: color,
      fillColor: 'transparent',
      strokeWidth: width,
      timestamp: Date.now(),
    };
  }
  if (corners >= 5 && corners <= 6) {
    return {
      id: uid('shape'),
      type: 'shape',
      shapeType: 'rectangle',
      layerId,
      x: bbox.minX,
      y: bbox.minY,
      width: bw,
      height: bh,
      rotation: 0,
      opacity: 1,
      strokeColor: color,
      fillColor: 'transparent',
      strokeWidth: width,
      timestamp: Date.now(),
    };
  }

  return null;
}
