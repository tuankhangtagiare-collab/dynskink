import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { BoardCanvas } from '@/modules/canvas/BoardCanvas';

export const PresentationOverlay: React.FC = () => {
  const open = useBoardStore((s) => s.presentationOpen);
  const setOpen = useBoardStore((s) => s.setPresentationOpen);
  const lesson = useBoardStore((s) => s.lesson);
  const setActivePage = useBoardStore((s) => s.setActivePage);
  const [screenMode, setScreenMode] = useState<'normal' | 'black' | 'white'>('normal');
  const [showNotes, setShowNotes] = useState(false);

  const curIdx = lesson.pages.findIndex((p) => p.id === lesson.activePageId);
  const curPage = lesson.pages[Math.max(0, curIdx)];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'ArrowRight' || e.key === ' ') {
        if (curIdx < lesson.pages.length - 1) setActivePage(lesson.pages[curIdx + 1].id);
      }
      if (e.key === 'ArrowLeft') {
        if (curIdx > 0) setActivePage(lesson.pages[curIdx - 1].id);
      }
      if (e.key.toLowerCase() === 'b') setScreenMode((m) => (m === 'black' ? 'normal' : 'black'));
      if (e.key.toLowerCase() === 'w') setScreenMode((m) => (m === 'white' ? 'normal' : 'white'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, curIdx, lesson.pages, setActivePage, setOpen]);

  if (!open || !curPage) return null;

  return (
    <div className="fixed inset-0 z-[999] flex flex-col bg-slate-950 text-white">
      <div className="flex-1 relative overflow-hidden">
        {screenMode === 'black' && <div className="absolute inset-0 z-10 bg-black flex items-center justify-center text-slate-500 text-sm">Màn đen (Nhấn B để thoát)</div>}
        {screenMode === 'white' && <div className="absolute inset-0 z-10 bg-white flex items-center justify-center text-slate-400 text-sm">Màn trắng (Nhấn W để thoát)</div>}
        <BoardCanvas page={curPage} isSecondary />
      </div>

      {showNotes && (
        <div className="border-t border-slate-700 bg-slate-900 px-4 py-2 text-xs text-slate-200">
          <strong>Ghi chú diễn giả:</strong> {curPage.notes || '(Chưa có ghi chú cho trang này)'}
        </div>
      )}

      <div className="flex h-12 shrink-0 items-center justify-between border-t border-slate-800 bg-slate-900 px-4 text-xs">
        <div className="flex items-center gap-2">
          <button type="button" disabled={curIdx <= 0} onClick={() => setActivePage(lesson.pages[curIdx - 1].id)} className="rounded bg-slate-800 p-1.5 disabled:opacity-30 hover:bg-slate-700"><ChevronLeft className="h-4 w-4" /></button>
          <span className="font-mono">{curIdx + 1} / {lesson.pages.length} — {curPage.title}</span>
          <button type="button" disabled={curIdx >= lesson.pages.length - 1} onClick={() => setActivePage(lesson.pages[curIdx + 1].id)} className="rounded bg-slate-800 p-1.5 disabled:opacity-30 hover:bg-slate-700"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setScreenMode((m) => (m === 'black' ? 'normal' : 'black'))} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Màn đen (B)</button>
          <button type="button" onClick={() => setScreenMode((m) => (m === 'white' ? 'normal' : 'white'))} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Màn trắng (W)</button>
          <button type="button" onClick={() => setShowNotes(!showNotes)} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Ghi chú</button>
          <button type="button" onClick={() => setOpen(false)} className="flex items-center gap-1 rounded bg-red-600 px-3 py-1 hover:bg-red-700"><X className="h-3.5 w-3.5" /> Thoát (Esc)</button>
        </div>
      </div>
    </div>
  );
};
export default PresentationOverlay;
