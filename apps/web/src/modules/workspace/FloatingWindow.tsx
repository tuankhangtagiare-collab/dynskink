import React, { useRef } from 'react';
import { Maximize2, Minimize2, Minus, Pin, PinOff, X } from 'lucide-react';
import type { FloatingWindowState } from '@/core/types';
import { useBoardStore } from '@/core/boardStore';

type Props = {
  win: FloatingWindowState;
  children: React.ReactNode;
};

export const FloatingWindow: React.FC<Props> = ({ win, children }) => {
  const focusWindow = useBoardStore((s) => s.focusWindow);
  const closeWindow = useBoardStore((s) => s.closeWindow);
  const updateWindow = useBoardStore((s) => s.updateWindow);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const resizeRef = useRef<{ sx: number; sy: number; ow: number; oh: number } | null>(null);

  if (!win.open) return null;

  const onHeaderDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    focusWindow(win.id);
    if (win.maximized) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safari / synthetic pointer events
    }
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: win.x, oy: win.y };
  };

  const onHeaderMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.sx;
    const dy = e.clientY - dragRef.current.sy;
    const nx = Math.max(0, Math.min(window.innerWidth - 120, dragRef.current.ox + dx));
    const ny = Math.max(0, Math.min(window.innerHeight - 60, dragRef.current.oy + dy));
    updateWindow(win.id, { x: nx, y: ny });
  };

  const onHeaderUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onResizeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    focusWindow(win.id);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resizeRef.current = { sx: e.clientX, sy: e.clientY, ow: win.width, oh: win.height };
  };

  const onResizeMove = (e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const nw = Math.max(280, Math.min(window.innerWidth - 8, resizeRef.current.ow + (e.clientX - resizeRef.current.sx)));
    const nh = Math.max(220, Math.min(window.innerHeight - 40, resizeRef.current.oh + (e.clientY - resizeRef.current.sy)));
    updateWindow(win.id, { width: nw, height: nh });
  };

  const onResizeUp = (e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const safeW = win.minimized ? Math.min(260, vw - 16) : Math.min(win.width, vw - 16);
  const safeH = win.minimized ? 38 : Math.min(win.height, vh - 96);
  const safeX = Math.max(8, Math.min(win.x, vw - safeW - 8));
  const safeY = Math.max(48, Math.min(win.y, vh - 60));

  const style: React.CSSProperties = win.maximized
    ? { left: 8, top: 88, width: 'calc(100vw - 16px)', height: 'calc(100dvh - 104px)', zIndex: win.pinned ? win.zIndex + 200 : win.zIndex }
    : {
        left: safeX,
        top: safeY,
        width: safeW,
        height: safeH,
        zIndex: win.pinned ? win.zIndex + 200 : win.zIndex,
      };

  return (
    <div
      style={style}
      onPointerDown={() => focusWindow(win.id)}
      className="fixed flex flex-col rounded-lg border border-slate-300 bg-white text-slate-900 floating-window-shadow overflow-hidden dark-surface"
    >
      <div
        onPointerDown={onHeaderDown}
        onPointerMove={onHeaderMove}
        onPointerUp={onHeaderUp}
        className="flex h-9 shrink-0 cursor-move items-center justify-between border-b border-slate-200 bg-slate-100/95 px-2.5 text-xs font-semibold text-slate-700 select-none"
      >
        <span className="truncate pr-2">{win.title}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title={win.pinned ? 'Bỏ ghim' : 'Ghim lên trên'}
            onClick={() => updateWindow(win.id, { pinned: !win.pinned })}
            className={`rounded p-1 hover:bg-slate-200 ${win.pinned ? 'text-blue-600' : 'text-slate-500'}`}
          >
            {win.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Thu gọn"
            onClick={() => updateWindow(win.id, { minimized: !win.minimized })}
            className="rounded p-1 text-slate-500 hover:bg-slate-200"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title={win.maximized ? 'Khôi phục' : 'Phóng to'}
            onClick={() => updateWindow(win.id, { maximized: !win.maximized, minimized: false })}
            className="rounded p-1 text-slate-500 hover:bg-slate-200"
          >
            {win.maximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Đóng"
            onClick={() => closeWindow(win.id)}
            className="rounded p-1 text-slate-500 hover:bg-red-100 hover:text-red-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {!win.minimized && (
        <div className="relative flex-1 overflow-auto bg-white select-text">{children}</div>
      )}
      {!win.minimized && !win.maximized && (
        <div
          onPointerDown={onResizeDown}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeUp}
          title="Kéo để đổi kích thước"
          className="absolute right-0 bottom-0 h-3.5 w-3.5 cursor-se-resize bg-transparent"
        >
          <svg viewBox="0 0 12 12" className="h-full w-full text-slate-400">
            <path d="M10 2L2 10M10 6L6 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
};
