import React from 'react';
import { useBoardStore } from '@/core/boardStore';
import { SHAPE_LABELS } from './shapeRenderer';
import type { ShapeType } from '@/core/types';

const SHAPE_LIST = Object.keys(SHAPE_LABELS) as ShapeType[];

export const ShapeStudioPanel: React.FC = () => {
  const activeShapeType = useBoardStore((s) => s.activeShapeType);
  const setActiveShapeType = useBoardStore((s) => s.setActiveShapeType);
  const shapeFillColor = useBoardStore((s) => s.shapeFillColor);
  const shapeStrokeWidth = useBoardStore((s) => s.shapeStrokeWidth);
  const shapeShowMeasurements = useBoardStore((s) => s.shapeShowMeasurements);
  const shapeLineStyle = useBoardStore((s) => s.shapeLineStyle);
  const shapeAutoLabel = useBoardStore((s) => s.shapeAutoLabel);
  const setShapeStyle = useBoardStore((s) => s.setShapeStyle);
  const penColor = useBoardStore((s) => s.penColor);
  const setPenStyle = useBoardStore((s) => s.setPenStyle);

  return (
    <div className="p-3 space-y-4 text-xs">
      <div>
        <h3 className="font-semibold text-slate-800 mb-2">Chọn hình học (chạm / kéo thả trực tiếp trên Canvas)</h3>
        <div className="grid grid-cols-3 gap-1.5">
          {SHAPE_LIST.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setActiveShapeType(st)}
              className={`rounded-md border px-2 py-2 text-[11px] font-medium transition ${
                activeShapeType === st
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
              }`}
            >
              {SHAPE_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-3 space-y-2.5">
        <h3 className="font-semibold text-slate-800">Thuộc tính hình</h3>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 mr-1">Kiểu nét:</span>
          {([
            ['solid', 'Nét liền'],
            ['dashed', 'Nét đứt'],
            ['dotted', 'Nét chấm'],
          ] as const).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setShapeStyle({ lineStyle: val })}
              className={`rounded border px-2 py-1 text-[11px] font-medium ${
                shapeLineStyle === val
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Màu viền</span>
            <input
              type="color"
              value={penColor}
              onChange={(e) => setPenStyle({ color: e.target.value })}
              className="h-8 w-full rounded border border-slate-300"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Màu tô</span>
            <div className="flex gap-1">
              <input
                type="color"
                value={shapeFillColor === 'transparent' ? '#ffffff' : shapeFillColor}
                onChange={(e) => setShapeStyle({ fillColor: e.target.value })}
                className="h-8 flex-1 rounded border border-slate-300"
              />
              <button
                type="button"
                onClick={() => setShapeStyle({ fillColor: 'transparent' })}
                className="rounded border border-slate-300 px-2 text-[10px] hover:bg-slate-100"
              >
                Rỗng
              </button>
            </div>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-slate-500">Độ dày nét</span>
            <span className="font-mono">{shapeStrokeWidth}px</span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={0.5}
            value={shapeStrokeWidth}
            onChange={(e) => setShapeStyle({ strokeWidth: Number(e.target.value) })}
          />
        </label>

        <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={shapeAutoLabel}
            onChange={(e) => setShapeStyle({ autoLabel: e.target.checked })}
          />
          Tự động đặt tên điểm (A, B, C...)
        </label>

        <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={shapeShowMeasurements}
            onChange={(e) => setShapeStyle({ showMeasurements: e.target.checked })}
          />
          Hiển thị số đo độ dài / bán kính / góc
        </label>
      </div>
    </div>
  );
};
export default ShapeStudioPanel;
