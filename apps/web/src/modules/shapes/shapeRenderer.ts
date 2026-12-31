import type { CanvasObject, ShapeObject, ShapeType } from '@/core/types';

export const SHAPE_LABELS: Record<ShapeType, string> = {
  point: 'Điểm',
  line: 'Đường thẳng',
  segment: 'Đoạn thẳng',
  ray: 'Tia',
  circle: 'Hình tròn',
  arc: 'Cung tròn',
  ellipse: 'Hình elip',
  triangle: 'Tam giác',
  'right-triangle': 'Tam giác vuông',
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

function drawArrowhead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size = 10) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - Math.PI / 6), y - size * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle + Math.PI / 6), y - size * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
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
    case 'point': {
      ctx.fillStyle = s.strokeColor;
      ctx.beginPath();
      ctx.arc(x1, y1, Math.max(4, s.strokeWidth * 1.5), 0, Math.PI * 2);
      ctx.fill();
      if (s.label) {
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(s.label, x1 + 8, y1 - 8);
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
        ctx.fillStyle = s.strokeColor;
        ctx.font = '12px sans-serif';
        ctx.fillText(`${(len / 37.8).toFixed(1)} cm`, (x1 + x2) / 2 + 6, (y1 + y2) / 2 - 6);
      }
      break;
    }
    case 'midpoint': {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.fillStyle = s.strokeColor;
      ctx.beginPath();
      ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('M', mx + 6, my - 6);
      break;
    }
    case 'ray': {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      drawArrowhead(ctx, x2, y2, ang, 12);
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
      ctx.strokeRect(rx, ry + rh - sq, sq, sq);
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
        ctx.fillStyle = s.strokeColor;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${deg}°`, rx + 36, ry + rh - 10);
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
