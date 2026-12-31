import type { CanvasObject, ShapeObject, ShapeType } from '@/core/types';
import { computeBisectorGeometry } from './geoEngine';

export const SHAPE_LABELS: Record<ShapeType, string> = {
  point: 'Điểm',
  intersection: 'Giao điểm',
  line: 'Đường thẳng',
  segment: 'Đoạn thẳng',
  ray: 'Tia',
  vector: 'Vectơ',
  'double-arrow': 'Mũi tên 2 đầu',
  perpendicular: 'Vuông góc',
  parallel: 'Song song',
  circle: 'Hình tròn',
  arc: 'Cung tròn',
  ellipse: 'Hình elip',
  triangle: 'Tam giác',
  'right-triangle': 'Tam giác vuông',
  'isosceles-triangle': 'Tam giác cân',
  square: 'Hình vuông',
  rectangle: 'Hình chữ nhật',
  rhombus: 'Hình thoi',
  trapezoid: 'Hình thang',
  parallelogram: 'Hình bình hành',
  polygon: 'Đa giác đều',
  star: 'Ngôi sao',
  bezier: 'Đường cong Bezier',
  parabola: 'Parabol',
  hyperbola: 'Hyperbol',
  angle: 'Góc',
  'right-angle': 'Góc vuông',
  bisector: 'Phân giác',
  midpoint: 'Trung điểm',
};

function drawArrowhead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size = 10, filled = false) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - Math.PI / 6), y - size * Math.sin(angle - Math.PI / 6));
  if (filled) {
    ctx.lineTo(x - size * Math.cos(angle + Math.PI / 6), y - size * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x - size * Math.cos(angle + Math.PI / 6), y - size * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }
}

function drawCrispLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 14) {
  ctx.save();
  ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function renderShapeObject(ctx: CanvasRenderingContext2D, s: ShapeObject): void {
  ctx.save();
  ctx.globalAlpha = s.opacity;
  ctx.strokeStyle = s.strokeColor;
  ctx.fillStyle = s.fillColor;
  ctx.lineWidth = s.strokeWidth;
  if (s.dash && s.dash.length) ctx.setLineDash(s.dash);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const x = s.x;
  const y = s.y;
  const w = s.width;
  const h = s.height;
  const x1 = x;
  const y1 = y;
  const x2 = s.x2 ?? x + w;
  const y2 = s.y2 ?? y + h;

  const rx = Math.min(x, x + w);
  const ry = Math.min(y, y + h);
  const rw = Math.abs(w);
  const rh = Math.abs(h);
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;

  const finishFillStroke = () => {
    if (s.fillColor && s.fillColor !== 'transparent') ctx.fill();
    ctx.stroke();
  };

  switch (s.shapeType) {
    case 'point':
    case 'intersection': {
      const r = Math.max(4.8, s.strokeWidth * 1.45);
      const isInt = s.shapeType === 'intersection';
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x1, y1, r + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isInt ? '#ea580c' : s.strokeColor;
      ctx.beginPath();
      ctx.arc(x1, y1, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      if (s.label) {
        drawCrispLabel(ctx, s.label, x1 + r + 5, y1 - r - 2, isInt ? '#c2410c' : s.strokeColor, 14);
      }
      break;
    }
    case 'segment': {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (s.showMeasurements) {
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len > 18) {
          drawCrispLabel(ctx, `${(len / 37.8).toFixed(1)} cm`, (x1 + x2) / 2 + 6, (y1 + y2) / 2 - 8, s.strokeColor, 12);
        }
      }
      break;
    }
    case 'vector': {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = s.strokeColor;
      drawArrowhead(ctx, x2, y2, ang, 13, true);
      ctx.restore();
      if (s.showMeasurements) {
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len > 18) {
          drawCrispLabel(ctx, `${(len / 37.8).toFixed(1)} cm`, (x1 + x2) / 2 + 6, (y1 + y2) / 2 - 8, s.strokeColor, 12);
        }
      }
      break;
    }
    case 'double-arrow': {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = s.strokeColor;
      drawArrowhead(ctx, x2, y2, ang, 12, true);
      drawArrowhead(ctx, x1, y1, ang + Math.PI, 12, true);
      ctx.restore();
      break;
    }
    case 'midpoint': {
      const same = Math.hypot(x2 - x1, y2 - y1) < 2;
      if (!same) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      const mx = same ? x1 : (x1 + x2) / 2;
      const my = same ? y1 : (y1 + y2) / 2;
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(mx, my, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c3aed';
      ctx.beginPath();
      ctx.arc(mx, my, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawCrispLabel(ctx, s.label || 'M', mx + 8, my - 7, '#6d28d9', 14);
      break;
    }
    case 'ray': {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([]);
      drawArrowhead(ctx, x2, y2, ang, 12, false);
      ctx.restore();
      break;
    }
    case 'line': {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const ext = 240;
      const ax = x1 - Math.cos(ang) * ext;
      const ay = y1 - Math.sin(ang) * ext;
      const bx = x2 + Math.cos(ang) * ext;
      const by = y2 + Math.sin(ang) * ext;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      break;
    }
    case 'perpendicular': {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (s.x3 !== undefined && s.y3 !== undefined) {
        const fx = s.x3;
        const fy = s.y3;
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const ux = (x2 - x1) / len;
        const uy = (y2 - y1) / len;
        // Normal along reference line direction
        const nx = -uy;
        const ny = ux;
        const sz = 11;
        ctx.save();
        ctx.setLineDash([]);
        ctx.lineWidth = Math.max(1.5, s.strokeWidth * 0.65);
        ctx.beginPath();
        ctx.moveTo(fx + ux * sz, fy + uy * sz);
        ctx.lineTo(fx + ux * sz + nx * sz, fy + uy * sz + ny * sz);
        ctx.lineTo(fx + nx * sz, fy + ny * sz);
        ctx.stroke();
        ctx.fillStyle = s.strokeColor;
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'parallel': {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.save();
      ctx.setLineDash([]);
      drawArrowhead(ctx, mx - Math.cos(ang) * 4, my - Math.sin(ang) * 4, ang, 8, false);
      drawArrowhead(ctx, mx + Math.cos(ang) * 6, my + Math.sin(ang) * 6, ang, 8, false);
      ctx.restore();
      break;
    }
    case 'circle': {
      const r = Math.min(rw, rh) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, r), 0, Math.PI * 2);
      finishFillStroke();
      if (s.showMeasurements && r > 12) {
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + r, cy);
        ctx.stroke();
        ctx.fillStyle = s.strokeColor;
        ctx.font = '12px sans-serif';
        ctx.fillText(`r=${(r / 37.8).toFixed(1)}cm`, cx + r * 0.3, cy - 6);
      }
      break;
    }
    case 'arc': {
      const r = Math.max(6, Math.min(rw, rh) / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI, 0);
      ctx.stroke();
      break;
    }
    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(2, rw / 2), Math.max(2, rh / 2), 0, 0, Math.PI * 2);
      finishFillStroke();
      break;
    }
    case 'square': {
      const side = Math.min(rw, rh);
      ctx.beginPath();
      ctx.rect(rx, ry, side, side);
      finishFillStroke();
      break;
    }
    case 'rectangle': {
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      finishFillStroke();
      if (s.showMeasurements && rw > 30 && rh > 20) {
        ctx.fillStyle = s.strokeColor;
        ctx.font = '11px sans-serif';
        ctx.fillText(`${(rw / 37.8).toFixed(1)}×${(rh / 37.8).toFixed(1)} cm`, rx + 4, ry - 5);
      }
      break;
    }
    case 'triangle': {
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.lineTo(rx, ry + rh);
      ctx.closePath();
      finishFillStroke();
      break;
    }
    case 'right-triangle': {
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry + rh);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.closePath();
      finishFillStroke();
      // Right angle symbol
      const sq = Math.min(14, rw * 0.25, rh * 0.25);
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeRect(rx, ry + rh - sq, sq, sq);
      ctx.restore();
      break;
    }
    case 'isosceles-triangle': {
      const top = { x: cx, y: ry };
      const bl = { x: rx, y: ry + rh };
      const br = { x: rx + rw, y: ry + rh };
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      finishFillStroke();
      // Small equal-side tick marks on the two legs
      const tick = (a: { x: number; y: number }, b: { x: number; y: number }) => {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = (-(b.y - a.y) / len) * 5;
        const ny = ((b.x - a.x) / len) * 5;
        ctx.beginPath();
        ctx.moveTo(mx - nx, my - ny);
        ctx.lineTo(mx + nx, my + ny);
        ctx.stroke();
      };
      ctx.save();
      ctx.setLineDash([]);
      tick(top, bl);
      tick(top, br);
      ctx.restore();
      break;
    }
    case 'rhombus': {
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(rx + rw, cy);
      ctx.lineTo(cx, ry + rh);
      ctx.lineTo(rx, cy);
      ctx.closePath();
      finishFillStroke();
      break;
    }
    case 'trapezoid': {
      const inset = rw * 0.2;
      ctx.beginPath();
      ctx.moveTo(rx + inset, ry);
      ctx.lineTo(rx + rw - inset, ry);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.lineTo(rx, ry + rh);
      ctx.closePath();
      finishFillStroke();
      break;
    }
    case 'parallelogram': {
      const skew = rw * 0.22;
      ctx.beginPath();
      ctx.moveTo(rx + skew, ry);
      ctx.lineTo(rx + rw, ry);
      ctx.lineTo(rx + rw - skew, ry + rh);
      ctx.lineTo(rx, ry + rh);
      ctx.closePath();
      finishFillStroke();
      break;
    }
    case 'polygon': {
      const sides = s.sides ?? 6;
      const r = Math.max(4, Math.min(rw, rh) / 2);
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      finishFillStroke();
      break;
    }
    case 'star': {
      const outer = Math.max(6, Math.min(rw, rh) / 2);
      const inner = outer * 0.42;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? outer : inner;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      finishFillStroke();
      break;
    }
    case 'bezier': {
      ctx.beginPath();
      ctx.moveTo(rx, ry + rh);
      ctx.bezierCurveTo(rx + rw * 0.3, ry - rh * 0.2, rx + rw * 0.7, ry + rh * 1.2, rx + rw, ry);
      ctx.stroke();
      break;
    }
    case 'parabola': {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = (i / 40) * 2 - 1;
        const px = cx + t * (rw / 2);
        const py = ry + rh - (t * t) * rh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }
    case 'hyperbola': {
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const t = (i / 24) * 2 - 1;
          const px = cx + sign * (rw * 0.12 + t * t * rw * 0.38);
          const py = cy + t * (rh * 0.48);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      break;
    }
    case 'angle':
    case 'bisector': {
      if (s.x2 !== undefined && s.y2 !== undefined && s.x3 !== undefined && s.y3 !== undefined) {
        const A = { x: s.x, y: s.y };
        const B = { x: s.x2, y: s.y2 };
        const C = { x: s.x3, y: s.y3 };
        const g = computeBisectorGeometry(A, B, C);
        // Subtle angle rays BA and BC
        ctx.save();
        ctx.setLineDash([]);
        ctx.globalAlpha = s.opacity * 0.85;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        ctx.stroke();
        ctx.restore();

        const arcR = Math.max(20, Math.min(42, Math.min(Math.hypot(A.x - B.x, A.y - B.y), Math.hypot(C.x - B.x, C.y - B.y)) * 0.35));
        ctx.save();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(B.x, B.y, arcR, g.startAngle, g.endAngle);
        ctx.stroke();
        if (s.shapeType === 'bisector') {
          // Draw bisector ray
          const bx = B.x + g.dirX * g.length;
          const by = B.y + g.dirY * g.length;
          ctx.setLineDash(s.dash && s.dash.length ? s.dash : [7, 5]);
          ctx.lineWidth = Math.max(2, s.strokeWidth);
          ctx.beginPath();
          ctx.moveTo(B.x, B.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
          // Arrowhead on bisector ray
          ctx.setLineDash([]);
          drawArrowhead(ctx, bx, by, Math.atan2(g.dirY, g.dirX), 11, false);
          // Equal-angle tick marks on both halves
          const tickAng1 = (g.startAngle + g.midAngle) / 2;
          const tickAng2 = (g.midAngle + g.endAngle) / 2;
          for (const ta of [tickAng1, tickAng2]) {
            ctx.beginPath();
            ctx.moveTo(B.x + Math.cos(ta) * (arcR - 5), B.y + Math.sin(ta) * (arcR - 5));
            ctx.lineTo(B.x + Math.cos(ta) * (arcR + 5), B.y + Math.sin(ta) * (arcR + 5));
            ctx.stroke();
          }
          // Subtle inner second arc on half angle for extra clarity
          ctx.globalAlpha = s.opacity * 0.7;
          ctx.beginPath();
          ctx.arc(B.x, B.y, arcR + 4, g.startAngle, g.midAngle);
          ctx.stroke();
        }
        if (s.showMeasurements) {
          const degText =
            s.shapeType === 'bisector'
              ? `${(g.angleDeg / 2).toFixed(1).replace(/\.0$/, '')}° | ${(g.angleDeg / 2).toFixed(1).replace(/\.0$/, '')}°`
              : `${g.angleDeg.toFixed(1).replace(/\.0$/, '')}°`;
          const tx = B.x + Math.cos(g.midAngle) * (arcR + 22);
          const ty = B.y + Math.sin(g.midAngle) * (arcR + 22);
          drawCrispLabel(ctx, degText, tx - 14, ty + 4, s.strokeColor, 12);
        }
        ctx.restore();
      } else {
        // Legacy bounding-box fallback
        ctx.beginPath();
        ctx.moveTo(rx + rw, ry);
        ctx.lineTo(rx, ry + rh);
        ctx.lineTo(rx + rw, ry + rh);
        ctx.stroke();
        const a1 = Math.atan2(-rh, rw);
        ctx.beginPath();
        ctx.arc(rx, ry + rh, Math.min(34, rw * 0.35), a1, 0);
        ctx.stroke();
        if (s.shapeType === 'bisector') {
          const half = a1 / 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(rx, ry + rh);
          ctx.lineTo(rx + Math.cos(half) * rw * 0.9, ry + rh + Math.sin(half) * rw * 0.9);
          ctx.stroke();
        }
        if (s.showMeasurements) {
          const deg = Math.round(Math.abs((a1 * 180) / Math.PI));
          drawCrispLabel(ctx, `${deg}°`, rx + 36, ry + rh - 10, s.strokeColor, 12);
        }
      }
      break;
    }
    case 'right-angle': {
      const sz = Math.max(18, Math.min(rw, rh));
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry + sz);
      ctx.lineTo(rx + sz, ry + sz);
      ctx.stroke();
      ctx.strokeRect(rx, ry + sz - 12, 12, 12);
      break;
    }
  }

  ctx.restore();
}

const imageCache = new Map<string, HTMLImageElement>();

export function getCachedImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(src);
  if (existing) return existing.complete ? existing : null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (onLoad) onLoad();
  };
  img.src = src;
  imageCache.set(src, img);
  return null;
}

export function renderCanvasObject(
  ctx: CanvasRenderingContext2D,
  obj: CanvasObject,
  onImageLoad?: () => void
): void {
  if (obj.type === 'shape') {
    renderShapeObject(ctx, obj);
    return;
  }

  ctx.save();
  ctx.globalAlpha = obj.opacity;

  if (obj.type === 'text') {
    if (obj.bgColor) {
      ctx.fillStyle = obj.bgColor;
      ctx.fillRect(obj.x - 4, obj.y - 4, obj.width + 8, obj.height + 8);
    }
    ctx.fillStyle = obj.color;
    ctx.font = `${obj.fontWeight ?? 'normal'} ${obj.fontSize}px Inter, sans-serif`;
    ctx.textBaseline = 'top';
    const lines = obj.text.split('\n');
    lines.forEach((line, i) => {
      ctx.fillText(line, obj.x, obj.y + i * obj.fontSize * 1.35);
    });
  } else if (obj.type === 'image') {
    const img = getCachedImage(obj.src, onImageLoad);
    if (img) {
      ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
    } else {
      ctx.strokeStyle = '#94a3b8';
      ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
    }
  } else if (obj.type === 'formula') {
    if (obj.imageSrc) {
      const img = getCachedImage(obj.imageSrc, onImageLoad);
      if (img) ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
    } else {
      ctx.fillStyle = obj.color;
      ctx.font = `italic ${obj.fontSize}px "Times New Roman", serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(obj.latex, obj.x, obj.y);
    }
  }

  ctx.restore();
}
