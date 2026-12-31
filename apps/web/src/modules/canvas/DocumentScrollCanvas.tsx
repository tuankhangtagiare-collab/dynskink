import React, { useCallback, useEffect, useRef } from 'react';
import { Copy, Download, FilePlus2, Move, Plus, Scissors, X } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';
import { BoardCanvas } from './BoardCanvas';

/**
 * Bounded, continuous vertical multi-page document scroller (GoodNotes / LightInk style).
 * - Paged mode: automatically appends a new page when scrolling down to the bottom.
 * - Long-note mode: seamlessly extends the single sheet height downward with NO page breaks.
 * - Includes the floating Crop / Extract Action Bar for moving, copying, or solving cropped PDF snippets.
 */
export const DocumentScrollCanvas: React.FC = () => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastAutoAddRef = useRef(0);
  const scrollTimerRef = useRef<number | null>(null);

  const pages = useBoardStore((s) => s.lesson.pages);
  const lessonMode = useBoardStore((s) => s.lesson.mode ?? 'paged');
  const activePageId = useBoardStore((s) => s.lesson.activePageId);
  const addPage = useBoardStore((s) => s.addPage);
  const extendLongNotePage = useBoardStore((s) => s.extendLongNotePage);
  const setActivePage = useBoardStore((s) => s.setActivePage);
  const setZoom = useBoardStore((s) => s.setZoom);
  const addObject = useBoardStore((s) => s.addObject);
  const setSelection = useBoardStore((s) => s.setSelection);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const croppedSnippet = useBoardStore((s) => s.croppedSnippet);
  const setCroppedSnippet = useBoardStore((s) => s.setCroppedSnippet);
  const pushToast = useBoardStore((s) => s.pushToast);
  const scrollToPageRequest = useBoardStore((s) => s.scrollToPageRequest);

  const isLongNote = lessonMode === 'long-note';

  const triggerAutoExtendOrAdd = useCallback(() => {
    const now = Date.now();
    if (now - lastAutoAddRef.current < 900) return;
    lastAutoAddRef.current = now;

    if (isLongNote) {
      const last = pages[pages.length - 1];
      if (!last) return;
      extendLongNotePage(last.id, 1000);
      pushToast('Đã kéo dài thêm không gian viết (+1000px)', 'info');
    } else {
      const created = addPage(undefined, undefined, false);
      pushToast(`Đã tự động thêm ${created.title}`, 'info');
    }
  }, [isLongNote, pages, extendLongNotePage, addPage, pushToast]);

  // Smoothly scroll to a requested page from the sidebar / toolbar arrows
  useEffect(() => {
    if (!scrollToPageRequest) return;
    const el = pageRefs.current.get(scrollToPageRequest.pageId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollToPageRequest]);

  // Sync activePageId based on whichever page is closest to viewport center
  const handleScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const remaining = el.scrollHeight - (el.scrollTop + el.clientHeight);
    if (remaining <= 24 && el.scrollTop > 20) {
      triggerAutoExtendOrAdd();
    }

    if (isLongNote || scrollTimerRef.current !== null) return;
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      const box = el.getBoundingClientRect();
      const midY = box.top + box.height * 0.42;
      let bestId: string | null = null;
      let bestDist = Infinity;

      for (const [id, node] of pageRefs.current.entries()) {
        const r = node.getBoundingClientRect();
        const center = r.top + r.height / 2;
        const dist = Math.abs(center - midY);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = id;
        }
      }
      if (bestId && bestId !== useBoardStore.getState().lesson.activePageId) {
        setActivePage(bestId);
      }
    }, 90);
  }, [isLongNote, setActivePage, triggerAutoExtendOrAdd]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      const el = scrollerRef.current;
      if (!el) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const cur = useBoardStore.getState().zoom;
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        setZoom(cur * factor);
        return;
      }
      const remaining = el.scrollHeight - (el.scrollTop + el.clientHeight);
      if (e.deltaY > 18 && remaining <= 20) {
        triggerAutoExtendOrAdd();
      }
    },
    [setZoom, triggerAutoExtendOrAdd]
  );

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let gestureStartZoom = 1;
    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    const onNativeWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };

    // macOS / iPadOS Safari trackpad & touchscreen gesture events
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureStartZoom = useBoardStore.getState().zoom;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const scale = (e as Event & { scale?: number }).scale ?? 1;
      setZoom(gestureStartZoom * scale);
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
    };

    // Standard 2-finger touch pinch zoom (iPad, iPhone, Android)
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartZoom = useBoardStore.getState().zoom;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist > 10) {
        e.preventDefault();
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        const dist = Math.hypot(dx, dy);
        setZoom(pinchStartZoom * (dist / pinchStartDist));
      }
    };
    const onTouchEnd = () => {
      pinchStartDist = 0;
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    el.addEventListener('gestureend', onGestureEnd, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [setZoom]);

  // Crop Action Bar handlers
  const handleExtractMovable = () => {
    if (!croppedSnippet) return;
    const id = uid('img');
    addObject({
      id,
      type: 'image',
      layerId: activeLayerId,
      x: Math.min(croppedSnippet.x + 24, 300),
      y: croppedSnippet.y + 24,
      width: croppedSnippet.width,
      height: croppedSnippet.height,
      rotation: 0,
      opacity: 1,
      src: croppedSnippet.dataUrl,
      alt: 'Vùng đã cắt',
      timestamp: Date.now(),
    });
    setSelection([], [id]);
    setActiveTool('select');
    setCroppedSnippet(null);
    pushToast('Đã tách thành khối di chuyển & đổi cỡ được!', 'success');
  };

  const handleSendToNewPage = () => {
    if (!croppedSnippet) return;
    const newPage = addPage('ruled', undefined, true);
    const maxW = Math.max(200, newPage.width - 96);
    const scale = croppedSnippet.width > maxW ? maxW / croppedSnippet.width : 1;
    const w = Math.round(croppedSnippet.width * scale);
    const h = Math.round(croppedSnippet.height * scale);
    const id = uid('img');
    addObject({
      id,
      type: 'image',
      layerId: 'layer-content',
      x: 48,
      y: 48,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      src: croppedSnippet.dataUrl,
      alt: 'Câu hỏi đã cắt',
      timestamp: Date.now(),
    });
    setSelection([], [id]);
    setActiveTool('pen');
    setCroppedSnippet(null);
    setTimeout(() => {
      pageRefs.current.get(newPage.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    pushToast(`Đã chuyển vùng cắt sang ${newPage.title} để chữa bài!`, 'success');
  };

  const handleCopySnippet = async () => {
    if (!croppedSnippet) return;
    // Also place into internal board clipboard for instant Ctrl+V
    useBoardStore.setState({
      clipboard: {
        strokes: [],
        objects: [
          {
            id: uid('img'),
            type: 'image',
            layerId: activeLayerId,
            x: croppedSnippet.x + 28,
            y: croppedSnippet.y + 28,
            width: croppedSnippet.width,
            height: croppedSnippet.height,
            rotation: 0,
            opacity: 1,
            src: croppedSnippet.dataUrl,
            alt: 'Bản sao chủ thể',
            timestamp: Date.now(),
          },
        ],
      },
    });
    try {
      if (navigator.clipboard && 'ClipboardItem' in window) {
        const res = await fetch(croppedSnippet.dataUrl);
        const blob = await res.blob();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        pushToast('Đã sao chép ảnh vào Clipboard (Ctrl+V được ngay)!', 'success');
      } else {
        pushToast('Đã sao chép vào bộ nhớ tạm của bảng (Ctrl+V để dán)!', 'success');
      }
    } catch {
      pushToast('Đã sao chép vào bộ nhớ tạm của bảng (Ctrl+V để dán)!', 'success');
    }
    setCroppedSnippet(null);
  };

  const handleDownloadSnippet = () => {
    if (!croppedSnippet) return;
    const a = document.createElement('a');
    a.href = croppedSnippet.dataUrl;
    a.download = `dynskink-crop-${Date.now()}.png`;
    a.click();
    setCroppedSnippet(null);
    pushToast('Đã tải ảnh PNG vùng cắt!', 'success');
  };

  return (
    <div
      ref={scrollerRef}
      data-doc-scroller="true"
      onScroll={handleScroll}
      onWheel={handleWheel}
      style={{ WebkitOverflowScrolling: 'touch' }}
      className="relative h-full w-full overflow-auto overscroll-contain bg-[#e5e9f0] py-6 px-3 sm:px-8"
    >
      <div className="mx-auto flex w-fit min-w-full flex-col items-center gap-6">
        {pages.map((page, idx) => (
          <div
            key={page.id}
            ref={(node) => {
              if (node) pageRefs.current.set(page.id, node);
              else pageRefs.current.delete(page.id);
            }}
            className="flex flex-col items-center scroll-mt-5"
          >
            <div className="mb-1.5 flex w-full items-center justify-between px-1 text-[11px] text-slate-500 select-none">
              <span className={page.id === activePageId ? 'font-semibold text-blue-700' : 'font-medium'}>
                {isLongNote
                  ? `Note dài liền mạch · Tự mở rộng khi cuộn (${page.height}px)`
                  : `Trang ${idx + 1} · ${page.paper.orientation === 'portrait' ? 'Dọc' : 'Ngang'}`}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {page.strokes.length + page.objects.length > 0 ? `${page.strokes.length + page.objects.length} nét/hình` : 'Trống'}
              </span>
            </div>
            <BoardCanvas page={page} />
          </div>
        ))}

        {/* Clean footer button */}
        <button
          type="button"
          onClick={() => {
            if (isLongNote) {
              const last = pages[pages.length - 1];
              if (last) extendLongNotePage(last.id, 1200);
            } else {
              const created = addPage(undefined, undefined, true);
              setTimeout(() => {
                pageRefs.current.get(created.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 60);
            }
          }}
          className="mb-8 flex items-center gap-1.5 rounded-full border border-dashed border-slate-400/80 bg-white/75 px-4 py-2 text-xs font-medium text-slate-600 shadow-xs transition hover:border-blue-500 hover:bg-white hover:text-blue-600"
        >
          <Plus className="h-3.5 w-3.5" />
          {isLongNote
            ? 'Kéo dài thêm không gian viết (+1200px)'
            : `Cuộn xuống thêm hoặc bấm để tạo Trang ${pages.length + 1}`}
        </button>
      </div>

      {/* Floating Crop / Extract / Copy Action Bar */}
      {croppedSnippet && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 flex flex-wrap items-center gap-2 rounded-2xl border border-violet-200 bg-white/98 p-2.5 shadow-[0_14px_40px_rgba(15,23,42,0.22)] backdrop-blur-sm text-xs max-w-[95vw]">
          <img
            src={croppedSnippet.dataUrl}
            alt="Preview vùng cắt"
            className="h-12 w-auto max-w-[120px] rounded border border-slate-200 bg-slate-50 object-contain"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 px-1">
              <Scissors className="h-3.5 w-3.5" /> {croppedSnippet.width}×{croppedSnippet.height}
            </span>
            <button
              type="button"
              onClick={handleExtractMovable}
              className="flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 font-semibold text-white hover:bg-violet-700"
            >
              <Move className="h-3.5 w-3.5" /> Tách di chuyển
            </button>
            {!isLongNote && (
              <button
                type="button"
                onClick={handleSendToNewPage}
                className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 font-semibold text-white hover:bg-blue-700"
              >
                <FilePlus2 className="h-3.5 w-3.5" /> Chữa trang mới
              </button>
            )}
            <button
              type="button"
              onClick={handleCopySnippet}
              className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" /> Sao chép
            </button>
            <button
              type="button"
              onClick={handleDownloadSnippet}
              className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
              title="Tải ảnh PNG"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCroppedSnippet(null)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
              title="Hủy"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
