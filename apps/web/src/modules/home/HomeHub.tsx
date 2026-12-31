import React, { useEffect, useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  FileText,
  FileUp,
  Grid,
  HardDrive,
  Infinity as InfinityIcon,
  Pencil,
  ScrollText,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { createBlankPage, createDefaultLesson, createLongNoteLesson, uid } from '@/core/defaults';
import {
  deleteLessonFromDB,
  estimateStorage,
  formatBytes,
  loadAllLessons,
  parseProjectJSON,
  saveLessonToDB,
  serializeProjectJSON,
} from '@/modules/storage/db';
import type { Lesson, Page } from '@/core/types';

export const HomeHub: React.FC = () => {
  const lessonsList = useBoardStore((s) => s.lessonsList);
  const setLessonsList = useBoardStore((s) => s.setLessonsList);
  const openEditor = useBoardStore((s) => s.openEditor);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'fav' | 'long' | 'archived'>('all');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfProgress, setPdfProgress] = useState('');
  const [storage, setStorage] = useState<{ usage: number; quota: number; percent: number } | null>(null);

  const refresh = async () => {
    try {
      const list = await loadAllLessons();
      setLessonsList(list);
      const est = await estimateStorage();
      setStorage(est);
    } catch {
      // ignore IDB errors
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const createAndOpen = async (lesson: Lesson) => {
    await saveLessonToDB(lesson).catch(() => {});
    await refresh();
    openEditor(lesson);
  };

  const handleImportPDF = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPdfBusy(true);
    setPdfProgress(`Đang đọc ${file.name}...`);
    try {
      // Dynamically import pdfjs-dist only when user uploads a PDF
      const [pdfjsLib, workerMod] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      const maxPages = Math.min(pdf.numPages, 40);
      const pages: Page[] = [];

      for (let i = 1; i <= maxPages; i++) {
        setPdfProgress(`Đang xử lý trang ${i}/${maxPages}...`);
        const p = await pdf.getPage(i);
        const vp = p.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = vp.width;
        canvas.height = vp.height;
        const ctx = canvas.getContext('2d')!;
        await p.render({ canvasContext: ctx, viewport: vp }).promise;
        const pageObj = createBlankPage(i, 'blank', vp.width > vp.height ? 'landscape' : 'portrait');
        pageObj.title = `Trang ${i}`;
        pageObj.width = Math.round(vp.width);
        pageObj.height = Math.round(vp.height);
        pageObj.backgroundImage = canvas.toDataURL('image/png');
        pages.push(pageObj);
      }

      const lessonTitle = file.name.replace(/\.pdf$/i, '');
      const lesson: Lesson = {
        id: uid('lesson'),
        title: lessonTitle,
        folder: 'Đề PDF',
        tags: ['pdf'],
        favorite: false,
        archived: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        notes: `Nhập từ ${file.name} (${pages.length}/${pdf.numPages} trang)`,
        pages,
        activePageId: pages[0].id,
        mode: 'paged',
      };
      await createAndOpen(lesson);
      pushToast(`Đã mở "${lessonTitle}" (${pages.length} trang PDF)`, 'success');
    } catch (err) {
      pushToast(`Lỗi mở PDF: ${(err as Error).message}`, 'warning');
    } finally {
      setPdfBusy(false);
      setPdfProgress('');
    }
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseProjectJSON(text);
      imported.id = uid('lesson');
      imported.updatedAt = Date.now();
      await createAndOpen(imported);
      pushToast(`Đã nhập dự án "${imported.title}"`, 'success');
    } catch (err) {
      pushToast(`Lỗi nhập JSON: ${(err as Error).message}`, 'warning');
    }
  };

  const handleRename = async (l: Lesson) => {
    const next = window.prompt('Đổi tên dự án:', l.title);
    if (!next || !next.trim()) return;
    await saveLessonToDB({ ...l, title: next.trim(), updatedAt: Date.now() });
    await refresh();
  };

  const handleToggleFav = async (l: Lesson) => {
    await saveLessonToDB({ ...l, favorite: !l.favorite, updatedAt: l.updatedAt });
    await refresh();
  };

  const handleToggleArchive = async (l: Lesson) => {
    await saveLessonToDB({ ...l, archived: !l.archived, updatedAt: l.updatedAt });
    await refresh();
  };

  const handleDuplicate = async (l: Lesson) => {
    const copy: Lesson = JSON.parse(JSON.stringify(l));
    copy.id = uid('lesson');
    copy.title = `${l.title} (Bản sao)`;
    copy.createdAt = Date.now();
    copy.updatedAt = Date.now();
    await saveLessonToDB(copy);
    await refresh();
    pushToast('Đã nhân bản dự án', 'success');
  };

  const handleDelete = async (l: Lesson) => {
    if (!window.confirm(`Xóa dự án "${l.title}" khỏi trình duyệt?`)) return;
    await deleteLessonFromDB(l.id);
    await refresh();
    pushToast('Đã xóa dự án', 'info');
  };

  const handleExportJSON = (l: Lesson) => {
    const blob = new Blob([serializeProjectJSON(l)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${l.title}.dynskink.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const filtered = lessonsList.filter((l) => {
    if (filter === 'archived' && !l.archived) return false;
    if (filter !== 'archived' && l.archived) return false;
    if (filter === 'fav' && !l.favorite) return false;
    if (filter === 'long' && l.mode !== 'long-note') return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return l.title.toLowerCase().includes(q) || l.folder.toLowerCase().includes(q);
    }
    return true;
  });

  const totalObjects = (l: Lesson) =>
    l.pages.reduce((sum, p) => sum + p.strokes.length + p.objects.length, 0);

  return (
    <div className="flex h-screen w-screen flex-col bg-[#f5f7fb] text-slate-900 overflow-hidden">
      {/* Top Bar */}
      <header className="flex h-15 shrink-0 items-center justify-between border-b border-slate-200/90 bg-white px-5 shadow-[0_1px_4px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-2.5">
          <img src="/icon.svg" alt="DynSkink" className="h-8 w-8 rounded-lg shadow-xs" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-slate-900">DynSkink</span>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                Offline · Tự động lưu
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden sm:block">Bảng viết điện tử & Chữa đề chuyên nghiệp — Không AI, Không đăng nhập</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative hidden md:block w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm kiếm bài giảng, đề thi..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs outline-none focus:border-blue-500 focus:bg-white transition"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition shadow-2xs">
            <Upload className="h-3.5 w-3.5 text-blue-600" />
            <span>Nhập JSON</span>
            <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
          </label>
        </div>
      </header>

      {/* Scrollable Body */}
      <main className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl px-5 py-7 space-y-8">
          {/* Quick Create Templates Section (Word/Canva style) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800">Bắt đầu dự án mới</h2>
              {storage && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Bộ nhớ trình duyệt: <strong>{formatBytes(storage.usage)}</strong></span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {/* 1. Portrait A4 Ruled */}
              <button
                type="button"
                onClick={() => createAndOpen(createDefaultLesson(`Sổ tay ${lessonsList.length + 1}`, 'ruled'))}
                className="group flex flex-col rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md"
              >
                <div className="mb-2.5 flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-amber-50/70 border border-amber-100">
                  <div className="h-16 w-12 rounded-[3px] bg-[#fffdf9] border border-amber-300 shadow-xs flex flex-col justify-evenly px-1.5">
                    <div className="h-px bg-slate-300" />
                    <div className="h-px bg-slate-300" />
                    <div className="h-px bg-slate-300" />
                    <div className="h-px bg-slate-300" />
                  </div>
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700">Sổ dọc A4</div>
                <div className="text-[11px] text-slate-500">Tự thêm trang khi lướt</div>
              </button>

              {/* 2. Continuous Long Note (No page breaks!) */}
              <button
                type="button"
                onClick={() => createAndOpen(createLongNoteLesson(`Note dài ${lessonsList.length + 1}`, 'ruled'))}
                className="group flex flex-col rounded-xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/50 p-3 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-500 hover:shadow-md"
              >
                <div className="mb-2.5 flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-indigo-50 border border-indigo-100">
                  <div className="flex flex-col items-center gap-1 text-indigo-600">
                    <InfinityIcon className="h-8 w-8" />
                    <span className="text-[9px] font-bold uppercase tracking-wider">Liền mạch</span>
                  </div>
                </div>
                <div className="text-xs font-bold text-indigo-900 group-hover:text-indigo-700">Note dài vô hạn</div>
                <div className="text-[11px] text-slate-500">Không ngắt trang, kéo mãi</div>
              </button>

              {/* 3. Grid Math Notebook */}
              <button
                type="button"
                onClick={() => createAndOpen(createDefaultLesson(`Toán ô vuông ${lessonsList.length + 1}`, 'grid'))}
                className="group flex flex-col rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md"
              >
                <div className="mb-2.5 flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-blue-50/70 border border-blue-100">
                  <Grid className="h-9 w-9 text-blue-500" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700">Ô vuông Toán</div>
                <div className="text-[11px] text-slate-500">Viết & vẽ hình sắc nét</div>
              </button>

              {/* 4. Greenboard */}
              <button
                type="button"
                onClick={() => createAndOpen(createDefaultLesson(`Bảng xanh ${lessonsList.length + 1}`, 'greenboard'))}
                className="group flex flex-col rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-500 hover:shadow-md"
              >
                <div className="mb-2.5 flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-[#1d4738] border border-emerald-900 shadow-inner">
                  <ScrollText className="h-8 w-8 text-emerald-100/90" />
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">Bảng xanh</div>
                <div className="text-[11px] text-slate-500">Phấn trắng dịu mắt</div>
              </button>

              {/* 5. Direct PDF Upload for Exam Solving */}
              <label className="group flex cursor-pointer flex-col rounded-xl border-2 border-dashed border-rose-300 bg-rose-50/40 p-3 text-left transition hover:-translate-y-0.5 hover:border-rose-500 hover:bg-rose-50/80 hover:shadow-md">
                <div className="mb-2.5 flex aspect-[4/3] w-full flex-col items-center justify-center rounded-lg bg-white/80 border border-rose-100 text-rose-600">
                  <FileUp className="h-8 w-8 mb-1" />
                  <span className="text-[10px] font-bold">{pdfBusy ? 'Đang mở...' : 'PDF'}</span>
                </div>
                <div className="text-xs font-bold text-rose-800">Mở PDF chữa đề</div>
                <div className="text-[11px] text-slate-500 truncate">{pdfProgress || 'Cắt & giải bài trực tiếp'}</div>
                <input type="file" accept=".pdf" onChange={handleImportPDF} disabled={pdfBusy} className="hidden" />
              </label>
            </div>
          </section>

          {/* Saved Projects Grid */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-800">Dự án đã lưu ({filtered.length})</h2>
                <div className="flex gap-1 rounded-lg bg-slate-200/70 p-0.5 text-[11px]">
                  {([
                    ['all', 'Tất cả'],
                    ['fav', 'Yêu thích'],
                    ['long', 'Note dài'],
                    ['archived', 'Lưu trữ'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${
                        filter === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
                <FileText className="h-10 w-10 text-slate-300 mb-2" />
                <div className="text-sm font-semibold text-slate-700">Chưa có dự án nào ở mục này</div>
                <div className="text-xs text-slate-500 mt-1">Chọn một mẫu phía trên hoặc mở file PDF để bắt đầu ngay.</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filtered.map((l) => {
                  const firstPage = l.pages[0];
                  const isLong = l.mode === 'long-note';
                  return (
                    <div
                      key={l.id}
                      className="group flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md"
                    >
                      {/* Thumbnail */}
                      <button
                        type="button"
                        onClick={() => openEditor(l)}
                        className="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-slate-100 p-3"
                        style={{ backgroundColor: '#eef2f6' }}
                      >
                        {firstPage?.backgroundImage ? (
                          <img
                            src={firstPage.backgroundImage}
                            alt={l.title}
                            className="h-full w-auto rounded shadow-sm object-contain bg-white"
                          />
                        ) : (
                          <div
                            className={`h-full rounded shadow-sm border border-slate-200 flex items-center justify-center text-[10px] font-mono text-slate-400 ${
                              isLong ? 'w-20 border-dashed border-indigo-400' : firstPage?.paper.orientation === 'landscape' ? 'w-32' : 'w-20'
                            }`}
                            style={{ backgroundColor: firstPage?.paper.bgColor ?? '#ffffff' }}
                          >
                            {totalObjects(l) > 0 ? `${totalObjects(l)} nét` : 'Trống'}
                          </div>
                        )}
                        <span
                          className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9.5px] font-bold shadow-2xs ${
                            isLong
                              ? 'bg-indigo-600 text-white'
                              : l.tags.includes('pdf')
                                ? 'bg-rose-600 text-white'
                                : 'bg-white/95 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {isLong ? 'Note dài ∞' : l.tags.includes('pdf') ? `PDF · ${l.pages.length} tr` : `${l.pages.length} trang`}
                        </span>
                      </button>

                      {/* Card Footer */}
                      <div className="p-3 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => openEditor(l)}
                            className="truncate text-left text-xs font-bold text-slate-900 hover:text-blue-700"
                          >
                            {l.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFav(l)}
                            className="shrink-0 p-0.5 text-slate-300 hover:text-amber-500"
                            title="Yêu thích"
                          >
                            <Star className={`h-3.5 w-3.5 ${l.favorite ? 'fill-amber-400 text-amber-500' : ''}`} />
                          </button>
                        </div>

                        <div className="text-[10.5px] text-slate-500">
                          {new Date(l.updatedAt).toLocaleString('vi-VN')}
                        </div>

                        <div className="flex items-center gap-1 pt-1 border-t border-slate-100 text-slate-500">
                          <button type="button" onClick={() => handleRename(l)} title="Đổi tên" className="rounded p-1 hover:bg-slate-100 hover:text-slate-800"><Pencil className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => handleDuplicate(l)} title="Nhân bản" className="rounded p-1 hover:bg-slate-100 hover:text-slate-800"><Copy className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => handleExportJSON(l)} title="Xuất JSON" className="rounded p-1 hover:bg-slate-100 hover:text-slate-800"><Download className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => handleToggleArchive(l)} title={l.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'} className="rounded p-1 hover:bg-slate-100 hover:text-slate-800"><Archive className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => handleDelete(l)} title="Xóa" className="ml-auto rounded p-1 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
export default HomeHub;
