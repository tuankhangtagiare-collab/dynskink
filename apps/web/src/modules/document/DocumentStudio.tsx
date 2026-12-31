import React, { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { FileImage, FileText, Upload } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { sanitizeHTML } from '@/core/sanitize';
import { createBlankPage, uid } from '@/core/defaults';
import type { Page } from '@/core/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const DocumentStudio: React.FC = () => {
  const [status, setStatus] = useState('Chọn file PDF, DOCX, PPTX hoặc hình ảnh (PNG/JPG/SVG) để chèn lên bảng.');
  const [busy, setBusy] = useState(false);
  const [docxHtml, setDocxHtml] = useState('');
  const [pptxSlides, setPptxSlides] = useState<string[]>([]);

  const addPagesBulk = useBoardStore((s) => s.addPagesBulk);
  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setDocxHtml('');
    setPptxSlides([]);

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

      if (ext === 'pdf') {
        setStatus(`Đang đọc PDF: ${file.name}...`);
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        const maxPages = Math.min(pdf.numPages, 30);
        const pages: Page[] = [];

        for (let i = 1; i <= maxPages; i++) {
          const p = await pdf.getPage(i);
          const vp = p.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          const ctx = canvas.getContext('2d')!;
          await p.render({ canvasContext: ctx, viewport: vp }).promise;
          const pageObj = createBlankPage(i, 'blank');
          pageObj.title = `${file.name} - Tr.${i}`;
          pageObj.width = Math.round(vp.width);
          pageObj.height = Math.round(vp.height);
          pageObj.backgroundImage = canvas.toDataURL('image/png');
          pages.push(pageObj);
        }
        addPagesBulk(pages);
        setStatus(`Đã nhập ${pages.length}/${pdf.numPages} trang PDF thành công! Có thể viết chú thích trực tiếp.`);
        pushToast(`Đã nhập ${pages.length} trang PDF`, 'success');
      } else if (ext === 'docx') {
        setStatus(`Đang đọc DOCX: ${file.name}...`);
        const buf = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer: buf });
        setDocxHtml(sanitizeHTML(result.value));
        setStatus('Đã hiển thị nội dung DOCX. Lưu ý: Mammoth ưu tiên cấu trúc văn bản/bảng, không đảm bảo 100% bố cục Word gốc.');
      } else if (ext === 'pptx') {
        setStatus(`Đang giải nén PPTX: ${file.name}...`);
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const slideFiles = Object.keys(zip.files)
          .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
          .sort((a, b) => {
            const na = parseInt(a.match(/\d+/)?.[0] ?? '0', 10);
            const nb = parseInt(b.match(/\d+/)?.[0] ?? '0', 10);
            return na - nb;
          });
        const extracted: string[] = [];
        for (const sf of slideFiles) {
          const xml = await zip.files[sf].async('text');
          const matches = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1]);
          extracted.push(matches.join(' '));
        }
        setPptxSlides(extracted);
        setStatus(`Đã trích xuất nội dung văn bản từ ${extracted.length} slide PPTX. (Chế độ trình chiếu cơ bản; chưa giữ nguyên layout đồ họa PowerPoint 100%).`);
      } else if (['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].includes(ext)) {
        const reader = new FileReader();
        reader.onload = () => {
          const src = String(reader.result);
          addObject({
            id: uid('img'),
            type: 'image',
            layerId: activeLayerId,
            x: 240,
            y: 140,
            width: 520,
            height: 360,
            rotation: 0,
            opacity: 1,
            src,
            alt: file.name,
            timestamp: Date.now(),
          });
          setStatus(`Đã chèn hình ảnh "${file.name}" lên bảng.`);
          pushToast(`Đã chèn ảnh ${file.name}`, 'success');
        };
        reader.readAsDataURL(file);
      } else {
        setStatus(`Định dạng .${ext} chưa được hỗ trợ.`);
      }
    } catch (err) {
      setStatus(`Lỗi đọc file: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const pushDocxTextToPage = () => {
    const tmp = document.createElement('div');
    tmp.innerHTML = docxHtml;
    const text = tmp.innerText.slice(0, 1400);
    addObject({
      id: uid('txt'),
      type: 'text',
      layerId: activeLayerId,
      x: 120,
      y: 100,
      width: 900,
      height: 400,
      rotation: 0,
      opacity: 1,
      text,
      color: '#0f172a',
      fontSize: 18,
      timestamp: Date.now(),
    });
    pushToast('Đã đưa nội dung DOCX lên bảng!', 'success');
  };

  const pushSlidesToPages = () => {
    const pages: Page[] = pptxSlides.map((txt, idx) => {
      const p = createBlankPage(idx + 1, 'whiteboard');
      p.title = `Slide ${idx + 1}`;
      p.objects = [
        {
          id: uid('txt'),
          type: 'text',
          layerId: 'layer-content',
          x: 100,
          y: 120,
          width: 1200,
          height: 500,
          rotation: 0,
          opacity: 1,
          text: txt || '(Slide không có văn bản)',
          color: '#0f172a',
          fontSize: 30,
          timestamp: Date.now(),
        },
      ];
      return p;
    });
    addPagesBulk(pages);
    pushToast(`Đã tạo ${pages.length} trang từ PPTX!`, 'success');
  };

  return (
    <div className="p-4 space-y-3 text-xs h-full flex flex-col">
      <label className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6 cursor-pointer hover:border-blue-500 hover:bg-blue-50/40 transition">
        <Upload className="h-7 w-7 text-blue-600 mb-2" />
        <span className="font-semibold text-slate-800">Nhấn để chọn tài liệu (Offline 100%)</span>
        <span className="text-[11px] text-slate-500 mt-1">Hỗ trợ: PDF, DOCX, PPTX, PNG, JPG, SVG, GIF</span>
        <input type="file" accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg,.svg,.gif,.webp" onChange={handleFile} className="hidden" />
      </label>

      <div className="rounded border bg-slate-50 p-2.5 text-slate-700">
        {busy ? '⏳ Đang xử lý...' : status}
      </div>

      {docxHtml && (
        <div className="flex-1 flex flex-col min-h-0 gap-2">
          <button type="button" onClick={pushDocxTextToPage} className="self-start flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700">
            <FileText className="h-3.5 w-3.5" /> Chèn văn bản DOCX lên bảng
          </button>
          <div className="flex-1 overflow-auto rounded border bg-white p-3 prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: docxHtml }} />
        </div>
      )}

      {pptxSlides.length > 0 && (
        <div className="flex-1 flex flex-col min-h-0 gap-2">
          <button type="button" onClick={pushSlidesToPages} className="self-start flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700">
            <FileImage className="h-3.5 w-3.5" /> Chuyển {pptxSlides.length} slide thành trang bảng
          </button>
          <div className="flex-1 overflow-auto space-y-2">
            {pptxSlides.map((s, i) => (
              <div key={i} className="rounded border bg-white p-2.5">
                <div className="font-bold text-slate-500 mb-1">Slide {i + 1}</div>
                <div className="text-slate-800 whitespace-pre-wrap">{s || '(Không có văn bản)'}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default DocumentStudio;
