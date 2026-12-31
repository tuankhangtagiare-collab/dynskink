import React, { useEffect, useState } from 'react';
import { useBoardStore } from '@/core/boardStore';
import {
  SHORTCUT_DEFINITIONS,
  eventToCombo,
  findShortcutConflict,
  type ShortcutAction,
} from '@/modules/shortcuts/registry';
import { estimateStorage, formatBytes } from '@/modules/storage/db';

export const SettingsStudio: React.FC = () => {
  const [tab, setTab] = useState<'general' | 'pen' | 'shortcuts' | 'storage' | 'about'>('general');
  const settings = useBoardStore((s) => s.settings);
  const updateSettings = useBoardStore((s) => s.updateSettings);
  const resetSettings = useBoardStore((s) => s.resetSettings);
  const shortcuts = useBoardStore((s) => s.shortcuts);
  const setShortcut = useBoardStore((s) => s.setShortcut);
  const resetShortcuts = useBoardStore((s) => s.resetShortcuts);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [capturing, setCapturing] = useState<ShortcutAction | null>(null);
  const [storageEst, setStorageEst] = useState<{ usage: number; quota: number; percent: number } | null>(null);

  useEffect(() => {
    if (tab === 'storage') {
      estimateStorage().then(setStorageEst).catch(() => {});
    }
  }, [tab]);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const combo = eventToCombo(e);
      if (!combo || combo === 'Ctrl' || combo === 'Shift' || combo === 'Alt') return;
      const conflict = findShortcutConflict(shortcuts, capturing, combo);
      if (conflict) {
        pushToast(`Phím "${combo}" đã được gán cho tác vụ khác!`, 'warning');
      } else {
        setShortcut(capturing, combo);
        pushToast(`Đã đổi phím tắt sang ${combo}`, 'success');
      }
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, shortcuts, setShortcut, pushToast]);

  return (
    <div className="flex h-full text-xs">
      <div className="w-40 shrink-0 border-r bg-slate-50 p-2 space-y-1">
        {([
          ['general', 'Giao diện & Chung'],
          ['pen', 'Bút & Stylus'],
          ['shortcuts', 'Phím tắt'],
          ['storage', 'Lưu trữ cục bộ'],
          ['about', 'Giới thiệu'],
        ] as const).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`w-full rounded px-2.5 py-2 text-left font-medium ${tab === id ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-200'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="flex-1 p-4 space-y-4 overflow-auto">
        {tab === 'general' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span>Chủ đề giao diện</span>
              <select value={settings.theme} onChange={(e) => updateSettings({ theme: e.target.value as 'light' | 'dark' })} className="rounded border px-2 py-1 bg-white">
                <option value="light">Sáng (Light)</option>
                <option value="dark">Tối (Dark)</option>
              </select>
            </label>
            <label className="flex items-center justify-between">
              <span>Ngôn ngữ</span>
              <select value={settings.language} onChange={(e) => updateSettings({ language: e.target.value as 'vi' | 'en' })} className="rounded border px-2 py-1 bg-white">
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.snapToGrid} onChange={(e) => updateSettings({ snapToGrid: e.target.checked })} />
              Bám lưới (Snap to Grid)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.showFPS} onChange={(e) => updateSettings({ showFPS: e.target.checked })} />
              Hiển thị FPS ở thanh trạng thái
            </label>
            <label className="flex items-center justify-between">
              <span>Giới hạn bước Undo/Redo</span>
              <input type="number" min={20} max={200} value={settings.maxHistorySteps} onChange={(e) => updateSettings({ maxHistorySteps: Number(e.target.value) })} className="w-20 rounded border px-2 py-1" />
            </label>
            <button type="button" onClick={resetSettings} className="rounded border border-red-300 px-3 py-1.5 text-red-600 hover:bg-red-50">
              Đặt lại cài đặt mặc định
            </button>
          </div>
        )}

        {tab === 'pen' && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.palmRejection} onChange={(e) => updateSettings({ palmRejection: e.target.checked })} />
              Chống tỳ tay (Palm Rejection khi đang dùng bút Stylus)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={settings.touchToDraw} onChange={(e) => updateSettings({ touchToDraw: e.target.checked })} />
              Cho phép viết bằng ngón tay (Touch to Draw)
            </label>
            <label className="block">
              <div className="flex justify-between"><span>Độ mượt mặc định</span><span>{Math.round(settings.defaultSmoothing * 100)}%</span></div>
              <input type="range" min={0} max={1} step={0.05} value={settings.defaultSmoothing} onChange={(e) => updateSettings({ defaultSmoothing: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="block">
              <div className="flex justify-between"><span>Độ ổn định nét (Stabilizer)</span><span>{Math.round(settings.defaultStabilization * 100)}%</span></div>
              <input type="range" min={0} max={1} step={0.05} value={settings.defaultStabilization} onChange={(e) => updateSettings({ defaultStabilization: Number(e.target.value) })} className="w-full" />
            </label>
          </div>
        )}

        {tab === 'shortcuts' && (
          <div className="space-y-2">
            <div className="flex justify-between items-center mb-1">
              <span className="font-semibold">Bấm vào phím tắt để thay đổi</span>
              <button type="button" onClick={resetShortcuts} className="rounded border px-2 py-1 hover:bg-slate-100">Đặt lại mặc định</button>
            </div>
            <div className="space-y-1 max-h-80 overflow-auto">
              {SHORTCUT_DEFINITIONS.map((def) => (
                <div key={def.action} className="flex items-center justify-between rounded border px-2.5 py-1.5 bg-white">
                  <span>{def.label}</span>
                  <button
                    type="button"
                    onClick={() => setCapturing(def.action)}
                    className={`rounded border px-2.5 py-0.5 font-mono text-[11px] ${capturing === def.action ? 'border-blue-600 bg-blue-50 text-blue-700 animate-pulse' : 'bg-slate-100 hover:bg-slate-200'}`}
                  >
                    {capturing === def.action ? 'Nhấn phím...' : shortcuts[def.action]}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'storage' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span>Chu kỳ tự động lưu (giây)</span>
              <input type="number" min={1} max={60} value={settings.autoSaveIntervalSec} onChange={(e) => updateSettings({ autoSaveIntervalSec: Number(e.target.value) })} className="w-20 rounded border px-2 py-1" />
            </label>
            {storageEst && (
              <div className="rounded border bg-slate-50 p-3 space-y-1.5">
                <div className="font-semibold">Bộ nhớ IndexedDB của trình duyệt</div>
                <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-blue-600" style={{ width: `${Math.max(2, storageEst.percent)}%` }} />
                </div>
                <div className="text-[11px] text-slate-600">
                  Đang dùng: <strong>{formatBytes(storageEst.usage)}</strong> / {formatBytes(storageEst.quota)} ({storageEst.percent.toFixed(2)}%)
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'about' && (
          <div className="space-y-2">
            <div className="text-base font-bold text-slate-900">DynSkink — Digital Teaching Board</div>
            <div className="text-slate-600">Phiên bản: <strong>0.1.0-dev (Pre-release / Nội bộ)</strong></div>
            <ul className="list-disc pl-5 space-y-1 text-slate-700">
              <li>Hoạt động <strong>Offline-first</strong> (PWA + IndexedDB + Local KaTeX + PDF.js worker).</li>
              <li><strong>Không AI</strong> — không chatbot, không API bên thứ ba.</li>
              <li><strong>Không đăng nhập / Không tài khoản</strong> — mở lên là viết được ngay.</li>
              <li>Tích hợp đủ 24 module giảng dạy, Toán học, Hình học 2D/3D, Vật Lý, Hóa Học, Sinh Học.</li>
              <li>Module hiệu năng cao <code>crates/drawing-core</code> sẵn sàng biên dịch Rust/WebAssembly.</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
export default SettingsStudio;
