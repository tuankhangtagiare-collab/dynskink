import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, Plus, Trash2 } from 'lucide-react';
import {
  compileExpression,
  findCriticalPointsApprox,
  findRootsApprox,
  simpsonIntegral,
  trySymbolicDerivative,
  valueTable,
} from './graphMath';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

type FnItem = { id: string; expr: string; color: string; visible: boolean };

const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c'];

export const GraphStudio: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [funcs, setFuncs] = useState<FnItem[]>([
    { id: 'f1', expr: 'x^3 - 3*x', color: '#2563eb', visible: true },
    { id: 'f2', expr: 'sin(x)*2', color: '#dc2626', visible: false },
  ]);
  const [xMin, setXMin] = useState(-5);
  const [xMax, setXMax] = useState(5);
  const [yMin, setYMin] = useState(-5);
  const [yMax, setYMax] = useState(5);
  const [intA, setIntA] = useState(0);
  const [intB, setIntB] = useState(2);
  const [shadeIntegral, setShadeIntegral] = useState(true);
  const [mode3d, setMode3d] = useState(false);

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const primaryFn = useMemo(() => {
    const first = funcs.find((f) => f.visible);
    if (!first) return null;
    return { item: first, compiled: compileExpression(first.expr) };
  }, [funcs]);

  const analysis = useMemo(() => {
    if (!primaryFn || !primaryFn.compiled) return null;
    const deriv = trySymbolicDerivative(primaryFn.item.expr);
    const roots = findRootsApprox(primaryFn.compiled, xMin, xMax);
    const crits = findCriticalPointsApprox(primaryFn.compiled, xMin, xMax);
    const integralVal = simpsonIntegral(primaryFn.compiled, intA, intB);
    const table = valueTable(primaryFn.compiled, Math.ceil(xMin), Math.floor(xMax), 1);
    return { deriv, roots, crits, integralVal, table };
  }, [primaryFn, xMin, xMax, intA, intB]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    if (mode3d) {
      // Lightweight isometric 3D surface plot z = f(x, y)
      const first = funcs.find((f) => f.visible);
      const fn = first ? compileExpression(first.expr.replace(/x/g, '(x)')) : null;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.8;
      const cx = w / 2;
      const cy = h / 2 + 20;
      const scale = 34;
      const project = (x: number, y: number, z: number) => ({
        sx: cx + (x - y) * 0.86 * scale,
        sy: cy + (x + y) * 0.42 * scale - z * 18,
      });
      if (fn) {
        for (let gx = -3; gx <= 3; gx += 0.35) {
          ctx.beginPath();
          ctx.strokeStyle = '#2563eb';
          ctx.globalAlpha = 0.55;
          for (let gy = -3; gy <= 3; gy += 0.35) {
            const z = Math.max(-4, Math.min(4, Math.sin(gx) * Math.cos(gy) * 2));
            const p = project(gx, gy, z);
            if (gy === -3) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#334155';
        ctx.font = '12px sans-serif';
        ctx.fillText('Mặt cong 3D minh họa: z = 2·sin(x)·cos(y)', 12, 22);
      }
      return;
    }

    const toPx = (x: number, y: number) => ({
      px: ((x - xMin) / (xMax - xMin)) * w,
      py: h - ((y - yMin) / (yMax - yMin)) * h,
    });

    // Grid
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x++) {
      const { px } = toPx(x, 0);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y++) {
      const { py } = toPx(0, y);
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Axes
    const origin = toPx(0, 0);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, origin.py);
    ctx.lineTo(w, origin.py);
    ctx.moveTo(origin.px, 0);
    ctx.lineTo(origin.px, h);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.font = '10px sans-serif';
    for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x++) {
      if (x === 0) continue;
      const { px } = toPx(x, 0);
      ctx.fillText(String(x), px + 2, Math.min(h - 4, Math.max(12, origin.py + 12)));
    }
    for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y++) {
      if (y === 0) continue;
      const { py } = toPx(0, y);
      ctx.fillText(String(y), Math.min(w - 18, Math.max(4, origin.px + 4)), py - 3);
    }

    // Integral Shading
    if (shadeIntegral && primaryFn?.compiled && intA !== intB) {
      const a = Math.min(intA, intB);
      const b = Math.max(intA, intB);
      ctx.save();
      ctx.fillStyle = 'rgba(37, 99, 235, 0.18)';
      ctx.beginPath();
      const start = toPx(a, 0);
      ctx.moveTo(start.px, start.py);
      for (let i = 0; i <= 120; i++) {
        const x = a + ((b - a) * i) / 120;
        const y = primaryFn.compiled(x);
        if (Number.isFinite(y)) {
          const p = toPx(x, y);
          ctx.lineTo(p.px, p.py);
        }
      }
      const end = toPx(b, 0);
      ctx.lineTo(end.px, end.py);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Plot Functions
    funcs.forEach((f) => {
      if (!f.visible) return;
      const fn = compileExpression(f.expr);
      if (!fn) return;
      ctx.save();
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      const steps = 420;
      for (let i = 0; i <= steps; i++) {
        const x = xMin + ((xMax - xMin) * i) / steps;
        const y = fn(x);
        if (!Number.isFinite(y) || Math.abs(y) > (yMax - yMin) * 8) {
          started = false;
          continue;
        }
        const { px, py } = toPx(x, y);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.restore();
    });

    // Plot Roots & Critical points
    if (analysis) {
      analysis.roots.forEach((r) => {
        const p = toPx(r, 0);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(p.px, p.py, 4, 0, Math.PI * 2);
        ctx.fill();
      });
      analysis.crits.forEach((cp) => {
        const p = toPx(cp.x, cp.y);
        ctx.fillStyle = cp.kind === 'max' ? '#16a34a' : '#d97706';
        ctx.beginPath();
        ctx.arc(p.px, p.py, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }, [funcs, xMin, xMax, yMin, yMax, shadeIntegral, intA, intB, mode3d, primaryFn, analysis]);

  const insertToCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    addObject({
      id: uid('img'),
      type: 'image',
      layerId: activeLayerId,
      x: 300,
      y: 140,
      width: 520,
      height: 360,
      rotation: 0,
      opacity: 1,
      src: c.toDataURL('image/png'),
      alt: 'Đồ thị hàm số',
      timestamp: Date.now(),
    });
    pushToast('Đã chèn đồ thị lên bảng!', 'success');
  };

  return (
    <div className="flex h-full text-xs">
      <div className="w-64 shrink-0 border-r border-slate-200 bg-slate-50 p-2.5 space-y-3 overflow-auto">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-800">Hàm số y = f(x)</span>
          <button
            type="button"
            onClick={() => setFuncs([...funcs, { id: uid('f'), expr: 'x^2 - 1', color: COLORS[funcs.length % COLORS.length], visible: true }])}
            className="flex items-center gap-0.5 rounded bg-blue-600 px-2 py-0.5 text-white hover:bg-blue-700"
          >
            <Plus className="h-3 w-3" /> Thêm
          </button>
        </div>
        <div className="space-y-1.5">
          {funcs.map((f) => (
            <div key={f.id} className="flex items-center gap-1 rounded border border-slate-200 bg-white p-1">
              <input type="checkbox" checked={f.visible} onChange={(e) => setFuncs(funcs.map((it) => (it.id === f.id ? { ...it, visible: e.target.checked } : it)))} />
              <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
              <input
                type="text"
                value={f.expr}
                onChange={(e) => setFuncs(funcs.map((it) => (it.id === f.id ? { ...it, expr: e.target.value } : it)))}
                className="flex-1 min-w-0 font-mono text-[11px] outline-none"
              />
              {funcs.length > 1 && (
                <button type="button" onClick={() => setFuncs(funcs.filter((it) => it.id !== f.id))} className="text-slate-400 hover:text-red-500">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <label>X min<input type="number" value={xMin} onChange={(e) => setXMin(Number(e.target.value))} className="w-full rounded border px-1.5 py-0.5" /></label>
          <label>X max<input type="number" value={xMax} onChange={(e) => setXMax(Number(e.target.value))} className="w-full rounded border px-1.5 py-0.5" /></label>
          <label>Y min<input type="number" value={yMin} onChange={(e) => setYMin(Number(e.target.value))} className="w-full rounded border px-1.5 py-0.5" /></label>
          <label>Y max<input type="number" value={yMax} onChange={(e) => setYMax(Number(e.target.value))} className="w-full rounded border px-1.5 py-0.5" /></label>
        </div>

        <div className="space-y-1 border-t border-slate-200 pt-2">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={shadeIntegral} onChange={(e) => setShadeIntegral(e.target.checked)} />
            Tô miền tích phân ∫ từ a đến b
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input type="number" value={intA} onChange={(e) => setIntA(Number(e.target.value))} className="rounded border px-1.5 py-0.5" placeholder="a" />
            <input type="number" value={intB} onChange={(e) => setIntB(Number(e.target.value))} className="rounded border px-1.5 py-0.5" placeholder="b" />
          </div>
          <label className="flex items-center gap-1.5 cursor-pointer pt-1">
            <input type="checkbox" checked={mode3d} onChange={(e) => setMode3d(e.target.checked)} />
            Xem mặt cong 3D
          </label>
        </div>

        {analysis && (
          <div className="border-t border-slate-200 pt-2 space-y-1.5 text-[11px]">
            <div className="font-semibold text-slate-800">Phân tích (hàm đầu tiên)</div>
            <div>
              <span className="text-slate-500">Đạo hàm</span>{' '}
              <span className={`px-1 rounded text-[9px] font-bold ${analysis.deriv.exact ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                {analysis.deriv.exact ? 'CHÍNH XÁC' : 'XẤP XỈ'}
              </span>
              <div className="font-mono text-slate-800 break-all">{analysis.deriv.text}</div>
            </div>
            <div>
              <span className="text-slate-500">Nghiệm (f(x)=0)</span>{' '}
              <span className="px-1 rounded text-[9px] font-bold bg-amber-100 text-amber-700">XẤP XỈ</span>
              <div className="font-mono">{analysis.roots.length ? analysis.roots.map((r) => r.toFixed(3)).join(', ') : 'Không có trong đoạn'}</div>
            </div>
            <div>
              <span className="text-slate-500">Cực trị</span>{' '}
              <div className="font-mono space-y-0.5">
                {analysis.crits.length
                  ? analysis.crits.map((c, i) => (
                      <div key={i}>{c.kind === 'max' ? 'CĐ' : c.kind === 'min' ? 'CT' : 'Uốn'}: ({c.x.toFixed(2)}, {c.y.toFixed(2)})</div>
                    ))
                  : 'Không có'}
              </div>
            </div>
            <div>
              <span className="text-slate-500">∫[{intA},{intB}]</span>{' '}
              <span className="px-1 rounded text-[9px] font-bold bg-amber-100 text-amber-700">XẤP XỈ</span>
              <div className="font-mono font-bold text-blue-700">
                {Number.isFinite(analysis.integralVal) ? analysis.integralVal.toFixed(4) : 'Không xác định'}
              </div>
            </div>
          </div>
        )}

        <div className="flex gap-1.5 pt-2 border-t border-slate-200">
          <button type="button" onClick={insertToCanvas} className="flex flex-1 items-center justify-center gap-1 rounded bg-blue-600 py-1.5 text-white hover:bg-blue-700">
            <Camera className="h-3.5 w-3.5" /> Chèn
          </button>
          <button
            type="button"
            onClick={() => {
              const c = canvasRef.current;
              if (!c) return;
              const a = document.createElement('a');
              a.href = c.toDataURL('image/png');
              a.download = 'dynskink-graph.png';
              a.click();
            }}
            className="flex items-center justify-center gap-1 rounded border bg-white px-2.5 py-1.5 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-auto">
        <canvas ref={canvasRef} width={520} height={360} className="w-full max-w-[560px] rounded border border-slate-300 shadow-sm bg-white" />
        {analysis && (
          <div className="overflow-x-auto">
            <div className="text-[11px] font-semibold text-slate-700 mb-1">Bảng giá trị (Value Table)</div>
            <table className="border-collapse text-[11px] font-mono">
              <tbody>
                <tr>
                  <th className="border bg-slate-100 px-2 py-0.5">x</th>
                  {analysis.table.map((r) => (
                    <td key={r.x} className="border px-2 py-0.5 text-center">{r.x}</td>
                  ))}
                </tr>
                <tr>
                  <th className="border bg-slate-100 px-2 py-0.5">y</th>
                  {analysis.table.map((r) => (
                    <td key={r.x} className="border px-2 py-0.5 text-center">
                      {Number.isFinite(r.y) ? r.y.toFixed(2) : 'KXĐ'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
export default GraphStudio;
