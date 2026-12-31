import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileJson, FileText, Image as ImageIcon } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { renderPaper } from '@/modules/paper/paperRenderer';
import { renderStroke } from '@/modules/drawing/strokeEngine';
import { renderCanvasObject } from '@/modules/shapes/shapeRenderer';
import { serializeProjectJSON } from '@/modules/storage/db';
import type { Page } from '@/core/types';

function renderPageToCanvas(page: Page, scale: number, transparentBg: boolean, watermark: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(page.width * scale);
  c.height = Math.round(page.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);

  if (!transparentBg) {
    renderPaper(ctx, page.width, page.height, page.paper);
  }
  const visibleLayers = new Set(page.layers.filter((l) => l.visible).map((l) => l.id));
  for (const obj of page.objects) {
    if (visibleLayers.has(obj.layerId)) renderCanvasObject(ctx, obj);
  }
  for (const st of page.strokes) {
    if (!st.erased && visibleLayers.has(st.layerId)) renderStroke(ctx, st);
  }
  if (watermark.trim()) {
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 42px sans-serif';
    ctx.translate(page.width / 2, page.height / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.textAlign = 'center';
    ctx.fillText(watermark.trim(), 0, 0);
    ctx.restore();
  }
  return c;
}

export const ExportStudio: React.FC = () => {
  const lesson = useBoardStore((s) => s.lesson);
  const activePage = useBoardStore((s) => s.getActivePage());
  const settings = useBoardStore((s) => s.settings);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [scale, setScale] = useState<1 | 2 | 3>(settings.defaultExportScale);
  const [transparentBg, setTransparentBg] = useState(false);
  const [watermark, setWatermark] = useState(settings.watermarkText);

  const downloadBlob = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const exportPNG = () => {
    const c = renderPageToCanvas(activePage, scale, transparentBg, watermark);
    downloadBlob(c.toDataURL('image/png'), `${lesson.title}-${activePage.title}.png`);
    pushToast('Đã xuất ảnh PNG chất lượng cao!', 'success');
  };

  const exportJPG = () => {
    const c = renderPageToCanvas(activePage, scale, false, watermark);
    downloadBlob(c.toDataURL('image/jpeg', 0.92), `${lesson.title}-${activePage.title}.jpg`);
    pushToast('Đã xuất ảnh JPG!', 'success');
  };

  const exportSVG = () => {
    const paths = activePage.strokes
      .filter((s) => !s.erased && s.points.length > 1)
      .map((s) => {
        const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-opacity="${s.opacity}" stroke-linecap="round" stroke-linejoin="round"/>`;
      })
      .join('\n');
    const bg = transparentBg ? '' : `<rect width="${activePage.width}" height="${activePage.height}" fill="${activePage.paper.bgColor}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${activePage.width} ${activePage.height}">${bg}${paths}</svg>`;
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    downloadBlob(url, `${lesson.title}-${activePage.title}.svg`);
    pushToast('Đã xuất file vector SVG!', 'success');
  };

  const exportPDF = () => {
    const pagesToExport = scope === 'all' ? lesson.pages : [activePage];
    const pdf = new jsPDF({
      orientation: activePage.width >= activePage.height ? 'landscape' : 'portrait',
      unit: 'px',
      format: [activePage.width, activePage.height],
    });
    pagesToExport.forEach((p, idx) => {
      if (idx > 0) pdf.addPage([p.width, p.height], p.width >= p.height ? 'landscape' : 'portrait');
      const c = renderPageToCanvas(p, Math.min(scale, 2), false, watermark);
      pdf.addImage(c.toDataURL('image/png'), 'PNG', 0, 0, p.width, p.height);
    });
    pdf.save(`${lesson.title}.pdf`);
    pushToast(`Đã xuất PDF (${pagesToExport.length} trang)!`, 'success');
  };

  const exportJSON = () => {
    const json = serializeProjectJSON(lesson);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    downloadBlob(url, `${lesson.title}.dynskink.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    pushToast('Đã xuất dự án JSON!', 'success');
  };

  return (
    <div className="p-4 space-y-4 text-xs">
      <div className="space-y-2.5 rounded border bg-slate-50 p-3">
        <div className="font-semibold text-slate-800">Tùy chọn xuất</div>
        <div className="flex gap-4">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" checked={scope === 'current'} onChange={() => setScope('current')} /> Trang hiện tại ({activePage.title})
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} /> Tất cả ({lesson.pages.length} trang)
          </label>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-1.5">
            Độ phân giải:
            <select value={scale} onChange={(e) => setScale(Number(e.target.value) as 1 | 2 | 3)} className="rounded border bg-white px-2 py-1">
              <option value={1}>1× (Nhanh)</option>
              <option value={2}>2× (Sắc nét)</option>
              <option value={3}>3× (Siêu nét)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} />
            Nền trong suốt (PNG/SVG)
          </label>
        </div>
        <label className="flex items-center gap-2">
          <span>Watermark:</span>
          <input value={watermark} onChange={(e) => setWatermark(e.target.value)} placeholder="VD: Thầy Nam - Toán 12" className="flex-1 rounded border bg-white px-2 py-1" />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={exportPDF} className="flex items-center justify-center gap-2 rounded-lg bg-red-600 py-3 font-semibold text-white hover:bg-red-700">
          <FileText className="h-4 w-4" /> Xuất PDF ({scope === 'all' ? lesson.pages.length + ' trang' : '1 trang'})
        </button>
        <button type="button" onClick={exportPNG} className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700">
          <ImageIcon className="h-4 w-4" /> Xuất ảnh PNG
        </button>
        <button type="button" onClick={exportJPG} className="flex items-center justify-center gap-2 rounded-lg border bg-white py-2.5 font-semibold hover:bg-slate-50">
          <Download className="h-4 w-4" /> Xuất ảnh JPG
        </button>
        <button type="button" onClick={exportSVG} className="flex items-center justify-center gap-2 rounded-lg border bg-white py-2.5 font-semibold hover:bg-slate-50">
          <Download className="h-4 w-4" /> Xuất vector SVG
        </button>
        <button type="button" onClick={exportJSON} className="col-span-2 flex items-center justify-center gap-2 rounded-lg bg-slate-800 py-2.5 font-semibold text-white hover:bg-slate-900">
          <FileJson className="h-4 w-4" /> Xuất file dự án JSON (Sao lưu đầy đủ)
        </button>
      </div>
    </div>
  );
};
export default ExportStudio;
