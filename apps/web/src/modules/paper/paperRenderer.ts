import type { PaperConfig } from '@/core/types';

/**
 * Procedural high-DPI paper renderer supporting all 17 paper types.
 */
export function renderPaper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  paper: PaperConfig
): void {
  ctx.save();
  ctx.fillStyle = paper.bgColor;
  ctx.fillRect(0, 0, width, height);

  const s = Math.max(10, paper.spacing);
  const m = Math.max(0, paper.margin);
  ctx.strokeStyle = paper.lineColor;
  ctx.fillStyle = paper.lineColor;
  ctx.lineWidth = paper.lineWidth;

  switch (paper.type) {
    case 'blank':
    case 'whiteboard':
      break;

    case 'blackboard':
    case 'greenboard': {
      // Subtle chalk-dust grain (lightweight deterministic dots)
      ctx.globalAlpha = 0.04;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 180; i++) {
        const x = (i * 197.3) % width;
        const y = (i * 353.7) % height;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
      // Subtle wooden frame border line
      ctx.strokeStyle = paper.type === 'greenboard' ? '#14532d' : '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, width - 6, height - 6);
      break;
    }

    case 'ruled':
    case 'wide-ruled': {
      ctx.beginPath();
      for (let y = m; y < height - 20; y += s) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      // Left margin red line
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(m + 24, 0);
      ctx.lineTo(m + 24, height);
      ctx.stroke();
      break;
    }

    case 'grid': {
      ctx.beginPath();
      for (let x = 0; x <= width; x += s) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y <= height; y += s) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      break;
    }

    case 'dot-grid': {
      const r = Math.max(1.2, paper.lineWidth);
      for (let x = s; x < width; x += s) {
        for (let y = s; y < height; y += s) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'graph':
    case 'engineering': {
      // Minor lines
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let x = 0; x <= width; x += s) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y <= height; y += s) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      // Major lines every 5 cells
      ctx.globalAlpha = 1;
      ctx.lineWidth = paper.lineWidth * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= width; x += s * 5) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y <= height; y += s * 5) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      if (paper.type === 'engineering') {
        ctx.strokeRect(m, m, width - m * 2, height - m * 2);
      }
      break;
    }

    case 'isometric': {
      const dx = s;
      const dy = s * Math.sqrt(3) / 2;
      ctx.beginPath();
      // Vertical lines
      for (let x = 0; x <= width; x += dx / 2) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      // Diagonal +30 deg & -30 deg
      const span = width + height;
      for (let offset = -span; offset <= span; offset += dx) {
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + span, span * (dy / (dx / 2)) * 0.5);
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset - span, span * (dy / (dx / 2)) * 0.5);
      }
      ctx.stroke();
      break;
    }

    case 'coordinate': {
      const cx = Math.round(width / 2 / s) * s;
      const cy = Math.round(height / 2 / s) * s;
      ctx.beginPath();
      for (let x = 0; x <= width; x += s) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y <= height; y += s) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      // Axes
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      // Arrows
      ctx.moveTo(width - 12, cy - 6);
      ctx.lineTo(width - 2, cy);
      ctx.lineTo(width - 12, cy + 6);
      ctx.moveTo(cx - 6, 12);
      ctx.lineTo(cx, 2);
      ctx.lineTo(cx + 6, 12);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('O', cx - 18, cy + 18);
      ctx.fillText('x', width - 18, cy - 10);
      ctx.fillText('y', cx + 10, 18);
      break;
    }

    case 'music': {
      const staffGap = s;
      const groupHeight = staffGap * 4;
      const between = staffGap * 4.5;
      for (let y = m; y + groupHeight < height - m; y += groupHeight + between) {
        ctx.beginPath();
        for (let line = 0; line < 5; line++) {
          const ly = y + line * staffGap;
          ctx.moveTo(m, ly);
          ctx.lineTo(width - m, ly);
        }
        ctx.stroke();
      }
      break;
    }

    case 'cornell': {
      const cueX = Math.max(220, width * 0.24);
      const summaryY = height - Math.max(140, height * 0.18);
      const headerY = 76;
      // Ruled notes area
      ctx.beginPath();
      for (let y = headerY + s; y < summaryY; y += s) {
        ctx.moveTo(cueX, y);
        ctx.lineTo(width - 24, y);
      }
      ctx.stroke();
      // Dividers
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, headerY);
      ctx.lineTo(width, headerY);
      ctx.moveTo(cueX, headerY);
      ctx.lineTo(cueX, summaryY);
      ctx.moveTo(0, summaryY);
      ctx.lineTo(width, summaryY);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = '600 13px sans-serif';
      ctx.fillText('CHỦ ĐỀ / NGÀY:', 24, 46);
      ctx.fillText('TỪ KHÓA / CÂU HỎI', 24, headerY + 24);
      ctx.fillText('GHI CHÚ CHÍNH', cueX + 20, headerY + 24);
      ctx.fillText('TÓM TẮT', 24, summaryY + 26);
      break;
    }

    case 'chemistry': {
      // Hexagonal ring lattice for organic chemistry
      const r = s;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      ctx.beginPath();
      for (let col = -1; col * dx < width + r; col++) {
        for (let row = -1; row * dy < height + r; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i;
            const px = cx + r * Math.cos(a);
            const py = cy + r * Math.sin(a);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        }
      }
      ctx.stroke();
      break;
    }

    case 'exam': {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(m, m, width - m * 2, height - m * 2);
      // Header bar
      ctx.beginPath();
      ctx.moveTo(m, m + 76);
      ctx.lineTo(width - m, m + 76);
      ctx.moveTo(width - m - 220, m);
      ctx.lineTo(width - m - 220, m + 76);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('HỌ VÀ TÊN: __________________________', m + 20, m + 32);
      ctx.fillText('LỚP: __________   MÃ ĐỀ: __________', m + 20, m + 58);
      ctx.fillText('ĐIỂM / NHẬN XÉT', width - m - 180, m + 32);
      // Ruled lines
      ctx.strokeStyle = paper.lineColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = m + 110; y < height - m; y += s) {
        ctx.moveTo(m + 16, y);
        ctx.lineTo(width - m - 16, y);
      }
      ctx.stroke();
      break;
    }

    case 'worksheet': {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(m, m, width - m * 2, height - m * 2);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('PHIẾU BÀI TẬP', m + 20, m + 32);
      ctx.strokeStyle = paper.lineColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(m, m + 48);
      ctx.lineTo(width - m, m + 48);
      // Vertical 2-column guide
      ctx.moveTo(width / 2, m + 48);
      ctx.lineTo(width / 2, height - m);
      for (let y = m + 84; y < height - m; y += s * 1.1) {
        ctx.moveTo(m + 16, y);
        ctx.lineTo(width / 2 - 16, y);
        ctx.moveTo(width / 2 + 16, y);
        ctx.lineTo(width - m - 16, y);
      }
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}
