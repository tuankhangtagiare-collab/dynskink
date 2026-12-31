import React from 'react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

const GEOM_SYMBOLS = ['∠', '⊥', '∥', '△', '≅', '∼', '°', 'π', '∈', '∉', '⊂', '⊃', '∪', '∩', '⇒', '⇔', '∀', '∃', '√', '∞', '≈', '≠', '≤', '≥'];

export const GeometryToolsPanel: React.FC = () => {
  const tools = useBoardStore((s) => s.geometryTools);
  const update = useBoardStore((s) => s.updateGeometryTool);
  const addObject = useBoardStore((s) => s.addObject);
  const penColor = useBoardStore((s) => s.penColor);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);

  const insertSymbol = (sym: string) => {
    addObject({
      id: uid('txt'),
      type: 'text',
      layerId: activeLayerId,
      x: 420 + Math.random() * 120,
      y: 260 + Math.random() * 80,
      width: 48,
      height: 44,
      rotation: 0,
      opacity: 1,
      text: sym,
      color: penColor,
      fontSize: 32,
      fontWeight: 'bold',
      timestamp: Date.now(),
    });
  };

  return (
    <div className="p-3 space-y-4 text-xs">
      <div className="space-y-2">
        <h3 className="font-semibold text-slate-800">Dụng cụ vẽ trực tiếp trên bảng</h3>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => update('ruler', { visible: !tools.ruler.visible })}
            className={`rounded-md border px-2 py-2 font-medium ${tools.ruler.visible ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            {tools.ruler.visible ? '✓ ' : ''}Thước thẳng (cm)
          </button>
          <button
            type="button"
            onClick={() => update('protractor', { visible: !tools.protractor.visible })}
            className={`rounded-md border px-2 py-2 font-medium ${tools.protractor.visible ? 'border-sky-500 bg-sky-50 text-sky-800' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            {tools.protractor.visible ? '✓ ' : ''}Thước đo độ
          </button>
          <button
            type="button"
            onClick={() => update('compass', { visible: !tools.compass.visible })}
            className={`rounded-md border px-2 py-2 font-medium ${tools.compass.visible ? 'border-violet-500 bg-violet-50 text-violet-800' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            {tools.compass.visible ? '✓ ' : ''}Compa
          </button>
          <button
            type="button"
            onClick={() => update('setSquare', { visible: !tools.setSquare.visible })}
            className={`rounded-md border px-2 py-2 font-medium ${tools.setSquare.visible ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            {tools.setSquare.visible ? '✓ ' : ''}Thước Ê-ke
          </button>
        </div>

        {tools.compass.visible && (
          <label className="flex flex-col gap-1 pt-1">
            <div className="flex justify-between">
              <span className="text-slate-600">Bán kính Compa</span>
              <span className="font-mono">{(tools.compass.radius / 37.8).toFixed(1)} cm</span>
            </div>
            <input
              type="range"
              min={30}
              max={280}
              value={tools.compass.radius}
              onChange={(e) => update('compass', { radius: Number(e.target.value) })}
            />
          </label>
        )}

        {tools.setSquare.visible && (
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => update('setSquare', { variant: '45' })}
              className={`flex-1 rounded border py-1 ${tools.setSquare.variant === '45' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}
            >
              Ê-ke 45°
            </button>
            <button
              type="button"
              onClick={() => update('setSquare', { variant: '30-60' })}
              className={`flex-1 rounded border py-1 ${tools.setSquare.variant === '30-60' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}
            >
              Ê-ke 30°-60°
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 pt-3">
        <h3 className="font-semibold text-slate-800 mb-2">Ký hiệu hình học (bấm để chèn)</h3>
        <div className="grid grid-cols-6 gap-1">
          {GEOM_SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => insertSymbol(sym)}
              className="rounded border border-slate-200 py-1.5 text-sm font-serif hover:bg-blue-50 hover:border-blue-400"
            >
              {sym}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
export default GeometryToolsPanel;
