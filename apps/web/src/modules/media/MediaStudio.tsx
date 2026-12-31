import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';
import { deleteMediaAsset, formatBytes, listMediaAssets, saveMediaAsset } from '@/modules/storage/db';
import type { MediaAsset } from '@/core/types';

const STICKERS = ['⭐', '✅', '❌', '❗', '❓', '💡', '📌', '🎯', '🏆', '⚠️', '🔍', '📐', '📊', '🧪', '🧬', '⚡'];

export const MediaStudio: React.FC = () => {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  useEffect(() => {
    listMediaAssets().then(setAssets).catch(() => {});
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kind: MediaAsset['kind'] = file.type.startsWith('video')
      ? 'video'
      : file.type.startsWith('audio')
        ? 'audio'
        : file.type.includes('svg')
          ? 'svg'
          : file.type.includes('gif')
            ? 'gif'
            : 'image';
    const asset: MediaAsset = {
      id: uid('media'),
      name: file.name,
      kind,
      mimeType: file.type,
      size: file.size,
      createdAt: Date.now(),
      blob: file,
    };
    await saveMediaAsset(asset);
    setAssets((prev) => [asset, ...prev]);
    pushToast(`Đã lưu tài nguyên "${file.name}" vào IndexedDB`, 'success');
  };

  const insertSticker = (emoji: string) => {
    addObject({
      id: uid('txt'),
      type: 'text',
      layerId: activeLayerId,
      x: 420 + Math.random() * 120,
      y: 260 + Math.random() * 80,
      width: 60,
      height: 60,
      rotation: 0,
      opacity: 1,
      text: emoji,
      color: '#0f172a',
      fontSize: 48,
      timestamp: Date.now(),
    });
  };

  const insertImageAsset = (asset: MediaAsset) => {
    const reader = new FileReader();
    reader.onload = () => {
      addObject({
        id: uid('img'),
        type: 'image',
        layerId: activeLayerId,
        x: 320,
        y: 180,
        width: 340,
        height: 240,
        rotation: 0,
        opacity: 1,
        src: String(reader.result),
        alt: asset.name,
        timestamp: Date.now(),
      });
      pushToast(`Đã chèn ${asset.name}`, 'success');
    };
    reader.readAsDataURL(asset.blob);
  };

  const handleDelete = async (id: string) => {
    await deleteMediaAsset(id);
    setAssets((a) => a.filter((it) => it.id !== id));
  };

  return (
    <div className="p-3 space-y-4 text-xs h-full overflow-auto">
      <div>
        <h3 className="font-semibold text-slate-800 mb-2">Nhãn dán / Biểu tượng nhanh</h3>
        <div className="grid grid-cols-8 gap-1.5">
          {STICKERS.map((st) => (
            <button key={st} type="button" onClick={() => insertSticker(st)} className="rounded border bg-white py-2 text-lg hover:bg-blue-50 hover:border-blue-400">
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t pt-3 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Thư viện tài nguyên cục bộ (IndexedDB)</h3>
          <label className="flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-white cursor-pointer hover:bg-blue-700">
            <Upload className="h-3.5 w-3.5" /> Tải lên
            <input type="file" accept="image/*,audio/*,video/*" onChange={handleUpload} className="hidden" />
          </label>
        </div>
        {assets.length === 0 ? (
          <div className="rounded border border-dashed p-6 text-center text-slate-500">Chưa có tệp nào. Hãy tải ảnh, âm thanh hoặc video cục bộ.</div>
        ) : (
          <div className="space-y-1.5">
            {assets.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded border bg-white px-2.5 py-1.5">
                <div className="min-w-0">
                  <div className="truncate font-medium">{a.name}</div>
                  <div className="text-[10px] text-slate-500 uppercase">{a.kind} · {formatBytes(a.size)}</div>
                </div>
                <div className="flex gap-1.5">
                  {(a.kind === 'image' || a.kind === 'svg' || a.kind === 'gif') && (
                    <button type="button" onClick={() => insertImageAsset(a)} className="flex items-center gap-0.5 rounded bg-emerald-600 px-2 py-1 text-white">
                      <Plus className="h-3 w-3" /> Chèn
                    </button>
                  )}
                  <button type="button" onClick={() => handleDelete(a.id)} className="rounded border p-1 text-slate-500 hover:text-red-600">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
export default MediaStudio;
