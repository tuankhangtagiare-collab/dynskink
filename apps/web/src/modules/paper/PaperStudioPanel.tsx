import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { PAPER_PRESETS, uid } from '@/core/defaults';
import type { PaperType } from '@/core/types';
import { deleteCustomTemplate, saveCustomTemplate } from '@/modules/storage/db';

const PAPER_TYPES = Object.keys(PAPER_PRESETS) as PaperType[];

export const PaperStudioPanel: React.FC = () => {
  const activePage = useBoardStore((s) => s.getActivePage());
  const applyPaperPreset = useBoardStore((s) => s.applyPaperPreset);
  const updatePaper = useBoardStore((s) => s.updatePaper);
  const customTemplates = useBoardStore((s) => s.customTemplates);
  const setCustomTemplates = useBoardStore((s) => s.setCustomTemplates);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [applyAll, setApplyAll] = useState(false);
  const [tplName, setTplName] = useState('');
  const paper = activePage.paper;

  const handleSaveTemplate = async () => {
    const name = tplName.trim() || `Mẫu ${customTemplates.length + 1}`;
    const tpl = { id: uid('tpl'), name, paper: { ...paper }, createdAt: Date.now() };
    await saveCustomTemplate(tpl);
    setCustomTemplates([tpl, ...customTemplates]);
    setTplName('');
    pushToast(`Đã lưu mẫu giấy "${name}"`, 'success');
  };

  const handleDeleteTemplate = async (id: string) => {
    await deleteCustomTemplate(id);
    setCustomTemplates(customTemplates.filter((t) => t.id !== id));
  };

  return (
    <div className="p-3 space-y-4 text-xs">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-slate-800">Kho 17 mẫu giấy</h3>
          <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
            <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} />
            Áp dụng mọi trang
          </label>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {PAPER_TYPES.map((type) => {
            const p = PAPER_PRESETS[type];
            const active = paper.type === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => applyPaperPreset(type, applyAll)}
                className={`relative rounded-md border p-2 text-left transition ${
                  active ? 'border-blue-600 ring-1 ring-blue-500 bg-blue-50' : 'border-slate-200 hover:border-slate-400 bg-white'
                }`}
              >
                <div
                  className="h-7 w-full rounded border border-slate-200 mb-1"
                  style={{ backgroundColor: p.config.bgColor }}
                />
                <div className="truncate font-medium text-[11px] text-slate-700">{p.label}</div>
                {active && <Check className="h-3.5 w-3.5 text-blue-600 absolute top-1.5 right-1.5" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-3 space-y-2.5">
        <h3 className="font-semibold text-slate-800">Tùy chỉnh giấy</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Màu nền</span>
            <input
              type="color"
              value={paper.bgColor}
              onChange={(e) => updatePaper({ bgColor: e.target.value }, applyAll)}
              className="h-8 w-full rounded border border-slate-300 cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Màu dòng kẻ</span>
            <input
              type="color"
              value={paper.lineColor}
              onChange={(e) => updatePaper({ lineColor: e.target.value }, applyAll)}
              className="h-8 w-full rounded border border-slate-300 cursor-pointer"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-slate-600">
            <span>Khoảng cách ô / dòng</span>
            <span className="font-mono">{paper.spacing}px</span>
          </div>
          <input
            type="range"
            min={12}
            max={80}
            value={paper.spacing}
            onChange={(e) => updatePaper({ spacing: Number(e.target.value) }, applyAll)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-slate-600">
            <span>Độ đậm dòng kẻ</span>
            <span className="font-mono">{paper.lineWidth}px</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={paper.lineWidth}
            onChange={(e) => updatePaper({ lineWidth: Number(e.target.value) }, applyAll)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <div className="flex justify-between text-slate-600">
            <span>Lề trang</span>
            <span className="font-mono">{paper.margin}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={120}
            value={paper.margin}
            onChange={(e) => updatePaper({ margin: Number(e.target.value) }, applyAll)}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Khổ giấy</span>
            <select
              value={paper.pageSize}
              onChange={(e) => updatePaper({ pageSize: e.target.value as typeof paper.pageSize }, applyAll)}
              className="rounded border border-slate-300 px-2 py-1.5 bg-white"
            >
              <option value="16:9">16:9 (Bảng)</option>
              <option value="4:3">4:3</option>
              <option value="A4">A4</option>
              <option value="A3">A3</option>
              <option value="custom">Tùy chỉnh</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Hướng giấy</span>
            <select
              value={paper.orientation}
              onChange={(e) => updatePaper({ orientation: e.target.value as 'landscape' | 'portrait' }, applyAll)}
              className="rounded border border-slate-300 px-2 py-1.5 bg-white"
            >
              <option value="landscape">Ngang</option>
              <option value="portrait">Dọc</option>
            </select>
          </label>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-3 space-y-2">
        <h3 className="font-semibold text-slate-800">Mẫu tùy chỉnh đã lưu</h3>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="Tên mẫu mới..."
            className="flex-1 rounded border border-slate-300 px-2 py-1.5"
          />
          <button
            type="button"
            onClick={handleSaveTemplate}
            className="flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Lưu
          </button>
        </div>
        {customTemplates.length > 0 && (
          <div className="space-y-1 max-h-32 overflow-auto">
            {customTemplates.map((t) => (
              <div key={t.id} className="flex items-center justify-between rounded border border-slate-200 px-2 py-1">
                <button
                  type="button"
                  onClick={() => updatePaper({ ...t.paper }, applyAll)}
                  className="flex items-center gap-2 text-left flex-1 truncate"
                >
                  <span className="h-3.5 w-3.5 rounded border" style={{ backgroundColor: t.paper.bgColor }} />
                  <span className="truncate">{t.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteTemplate(t.id)}
                  className="text-slate-400 hover:text-red-500 p-0.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
export default PaperStudioPanel;
