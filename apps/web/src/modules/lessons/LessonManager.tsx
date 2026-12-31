import React, { useEffect, useState } from 'react';
import { Archive, Copy, FolderPlus, History, Plus, Search, Star, Trash2, Upload } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import {
  deleteLessonFromDB,
  listVersions,
  loadAllLessons,
  parseProjectJSON,
  saveLessonToDB,
  saveVersionSnapshot,
} from '@/modules/storage/db';
import { uid } from '@/core/defaults';
import type { Lesson, VersionSnapshot } from '@/core/types';

export const LessonManager: React.FC = () => {
  const current = useBoardStore((s) => s.lesson);
  const lessonsList = useBoardStore((s) => s.lessonsList);
  const setLessonsList = useBoardStore((s) => s.setLessonsList);
  const setLesson = useBoardStore((s) => s.setLesson);
  const newLesson = useBoardStore((s) => s.newLesson);
  const updateLessonMeta = useBoardStore((s) => s.updateLessonMeta);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [filterFav, setFilterFav] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [versions, setVersions] = useState<VersionSnapshot[]>([]);

  const refresh = async () => {
    const list = await loadAllLessons();
    setLessonsList(list);
    const vers = await listVersions(current.id);
    setVersions(vers);
  };

  useEffect(() => {
    refresh().catch(() => {});
  }, [current.id]);

  const filtered = lessonsList.filter((l) => {
    if (!showArchived && l.archived) return false;
    if (showArchived && !l.archived) return false;
    if (filterFav && !l.favorite) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return l.title.toLowerCase().includes(q) || l.folder.toLowerCase().includes(q);
    }
    return true;
  });

  const handleDuplicate = async (l: Lesson) => {
    const copy: Lesson = JSON.parse(JSON.stringify(l));
    copy.id = uid('lesson');
    copy.title = `${l.title} (Bản sao)`;
    copy.createdAt = Date.now();
    copy.updatedAt = Date.now();
    await saveLessonToDB(copy);
    await refresh();
    pushToast('Đã nhân bản bài giảng', 'success');
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Xóa bài giảng này khỏi bộ nhớ trình duyệt?')) return;
    await deleteLessonFromDB(id);
    await refresh();
    pushToast('Đã xóa bài giảng', 'info');
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseProjectJSON(text);
      imported.id = uid('lesson');
      await saveLessonToDB(imported);
      setLesson(imported, true);
      await refresh();
      pushToast(`Đã nhập dự án "${imported.title}"`, 'success');
    } catch (err) {
      pushToast(`Lỗi nhập JSON: ${(err as Error).message}`, 'warning');
    }
  };

  const handleCreateSnapshot = async () => {
    await saveLessonToDB(current);
    await saveVersionSnapshot(current, `Phiên bản ${new Date().toLocaleTimeString('vi-VN')}`);
    await refresh();
    pushToast('Đã lưu mốc phiên bản (Version Snapshot)', 'success');
  };

  return (
    <div className="flex h-full text-xs">
      <div className="flex-1 flex flex-col p-3 gap-2.5 overflow-hidden border-r border-slate-200">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => newLesson()} className="flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-white font-medium hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Mới
          </button>
          <label className="flex items-center gap-1 rounded border bg-white px-2.5 py-1.5 cursor-pointer hover:bg-slate-50">
            <Upload className="h-3.5 w-3.5" /> Nhập JSON
            <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
          </label>
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm bài giảng..." className="w-full rounded border pl-7 pr-2 py-1.5" />
          </div>
          <button type="button" onClick={() => setFilterFav(!filterFav)} title="Chỉ hiện yêu thích" className={`rounded border p-1.5 ${filterFav ? 'bg-amber-100 border-amber-400 text-amber-700' : 'bg-white'}`}>
            <Star className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={() => setShowArchived(!showArchived)} title="Lưu trữ" className={`rounded border p-1.5 ${showArchived ? 'bg-slate-800 text-white' : 'bg-white'}`}>
            <Archive className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto space-y-1.5">
          {filtered.length === 0 ? (
            <div className="text-center text-slate-500 py-8">Không tìm thấy bài giảng nào.</div>
          ) : (
            filtered.map((l) => (
              <div
                key={l.id}
                className={`flex items-center justify-between rounded-md border p-2 transition ${l.id === current.id ? 'border-blue-500 bg-blue-50/70' : 'border-slate-200 bg-white hover:border-slate-300'}`}
              >
                <button type="button" onClick={() => setLesson(l, true)} className="flex-1 text-left min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 truncate">
                    {l.favorite && <Star className="h-3 w-3 fill-amber-400 text-amber-500 shrink-0" />}
                    <span className="truncate">{l.title}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {l.folder} · {l.pages.length} trang · Cập nhật {new Date(l.updatedAt).toLocaleString('vi-VN')}
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0 ml-2">
                  <button type="button" onClick={() => handleDuplicate(l)} title="Nhân bản" className="rounded p-1 hover:bg-slate-200"><Copy className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => handleDelete(l.id)} title="Xóa" className="rounded p-1 text-slate-500 hover:bg-red-100 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="w-56 shrink-0 bg-slate-50 p-3 space-y-3 overflow-auto">
        <div className="font-semibold text-slate-800">Bài giảng hiện tại</div>
        <label className="block space-y-1">
          <span className="text-slate-500">Tên bài giảng</span>
          <input value={current.title} onChange={(e) => updateLessonMeta({ title: e.target.value })} className="w-full rounded border bg-white px-2 py-1" />
        </label>
        <label className="block space-y-1">
          <span className="text-slate-500">Thư mục</span>
          <div className="flex items-center gap-1">
            <FolderPlus className="h-3.5 w-3.5 text-slate-400" />
            <input value={current.folder} onChange={(e) => updateLessonMeta({ folder: e.target.value })} className="flex-1 rounded border bg-white px-2 py-1" />
          </div>
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={() => updateLessonMeta({ favorite: !current.favorite })} className={`flex-1 rounded border py-1 ${current.favorite ? 'bg-amber-100 border-amber-400 text-amber-800' : 'bg-white'}`}>
            {current.favorite ? '★ Yêu thích' : '☆ Yêu thích'}
          </button>
          <button type="button" onClick={() => updateLessonMeta({ archived: !current.archived })} className="rounded border bg-white px-2 py-1">
            {current.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'}
          </button>
        </div>

        <div className="border-t pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800 flex items-center gap-1"><History className="h-3.5 w-3.5" /> Lịch sử phiên bản</span>
            <button type="button" onClick={handleCreateSnapshot} className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-white">Chụp mốc</button>
          </div>
          {versions.length === 0 ? (
            <div className="text-[11px] text-slate-500">Chưa có mốc lưu nào.</div>
          ) : (
            <div className="space-y-1">
              {versions.map((v) => (
                <button key={v.id} type="button" onClick={() => setLesson(v.data, false)} className="w-full rounded border bg-white px-2 py-1 text-left hover:bg-blue-50">
                  <div className="font-medium truncate">{v.label}</div>
                  <div className="text-[10px] text-slate-400">{new Date(v.timestamp).toLocaleString('vi-VN')}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default LessonManager;
