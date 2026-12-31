import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

const CIRCUIT_SVGS = [
  { name: 'Nguồn điện', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><line x1="10" y1="30" x2="52" y2="30" stroke="#0f172a" stroke-width="2.5"/><line x1="52" y1="12" x2="52" y2="48" stroke="#0f172a" stroke-width="2.5"/><line x1="68" y1="20" x2="68" y2="40" stroke="#0f172a" stroke-width="4"/><line x1="68" y1="30" x2="110" y2="30" stroke="#0f172a" stroke-width="2.5"/><text x="42" y="14" font-size="12">+</text><text x="72" y="14" font-size="12">-</text></svg>' },
  { name: 'Điện trở R', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><line x1="10" y1="30" x2="35" y2="30" stroke="#0f172a" stroke-width="2.5"/><rect x="35" y="18" width="50" height="24" fill="none" stroke="#0f172a" stroke-width="2.5"/><line x1="85" y1="30" x2="110" y2="30" stroke="#0f172a" stroke-width="2.5"/><text x="55" y="35" font-size="13" font-weight="bold">R</text></svg>' },
  { name: 'Tụ điện C', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><line x1="10" y1="30" x2="54" y2="30" stroke="#0f172a" stroke-width="2.5"/><line x1="54" y1="10" x2="54" y2="50" stroke="#0f172a" stroke-width="3"/><line x1="66" y1="10" x2="66" y2="50" stroke="#0f172a" stroke-width="3"/><line x1="66" y1="30" x2="110" y2="30" stroke="#0f172a" stroke-width="2.5"/><text x="55" y="8" font-size="11">C</text></svg>' },
  { name: 'Cuộn cảm L', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="60"><path d="M10 30 H30 A10 10 0 0 1 50 30 A10 10 0 0 1 70 30 A10 10 0 0 1 90 30 A10 10 0 0 1 110 30 H130" fill="none" stroke="#0f172a" stroke-width="2.5"/><text x="66" y="14" font-size="12" font-weight="bold">L</text></svg>' },
  { name: 'Ampe kế A', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><line x1="10" y1="30" x2="40" y2="30" stroke="#0f172a" stroke-width="2.5"/><circle cx="60" cy="30" r="20" fill="#fff" stroke="#0f172a" stroke-width="2.5"/><line x1="80" y1="30" x2="110" y2="30" stroke="#0f172a" stroke-width="2.5"/><text x="54" y="36" font-size="16" font-weight="bold">A</text></svg>' },
  { name: 'Vôn kế V', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><line x1="10" y1="30" x2="40" y2="30" stroke="#0f172a" stroke-width="2.5"/><circle cx="60" cy="30" r="20" fill="#fff" stroke="#0f172a" stroke-width="2.5"/><line x1="80" y1="30" x2="110" y2="30" stroke="#0f172a" stroke-width="2.5"/><text x="54" y="36" font-size="16" font-weight="bold">V</text></svg>' },
  { name: 'Công tắc K', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><line x1="10" y1="35" x2="42" y2="35" stroke="#0f172a" stroke-width="2.5"/><circle cx="42" cy="35" r="3.5" fill="#0f172a"/><line x1="42" y1="35" x2="78" y2="16" stroke="#0f172a" stroke-width="2.5"/><circle cx="78" cy="35" r="3.5" fill="#0f172a"/><line x1="78" y1="35" x2="110" y2="35" stroke="#0f172a" stroke-width="2.5"/></svg>' },
  { name: 'Mặt phẳng nghiêng', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="140"><polygon points="20,120 200,120 200,40" fill="#e2e8f0" stroke="#0f172a" stroke-width="2"/><rect x="115" y="55" width="38" height="24" transform="rotate(-24 115 55)" fill="#93c5fd" stroke="#1d4ed8" stroke-width="2"/><line x1="138" y1="62" x2="138" y2="112" stroke="#dc2626" stroke-width="2.5"/><text x="144" y="108" font-size="13" fill="#dc2626" font-weight="bold">P</text><text x="48" y="114" font-size="12">α</text></svg>' },
];

export const PhysicsLab: React.FC = () => {
  const [tab, setTab] = useState<'shm' | 'optics' | 'circuit' | 'formulas'>('shm');
  const [amp, setAmp] = useState(50);
  const [omega, setOmega] = useState(2.2);
  const [running, setRunning] = useState(true);
  const shmRef = useRef<HTMLCanvasElement>(null);

  // Optics params
  const [focal, setFocal] = useState(80);
  const [objDist, setObjDist] = useState(140);
  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(4);

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  useEffect(() => {
    if (tab !== 'shm') return;
    const c = shmRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const draw = () => {
      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);

      const y = h / 2 + amp * Math.sin(omega * t);
      // Spring wall
      ctx.fillStyle = '#334155';
      ctx.fillRect(40, 14, 70, 8);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(75, 22);
      for (let i = 1; i <= 10; i++) {
        ctx.lineTo(i % 2 === 0 ? 60 : 90, 22 + ((y - 22) * i) / 10);
      }
      ctx.lineTo(75, y);
      ctx.stroke();
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(55, y, 40, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('m', 70, y + 18);

      // Wave graph
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(140, h / 2 + 14);
      ctx.lineTo(w - 16, h / 2 + 14);
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let px = 0; px < w - 160; px += 2) {
        const gt = t - px / 45;
        const gy = h / 2 + 14 + amp * Math.sin(omega * gt);
        if (px === 0) ctx.moveTo(140 + px, gy);
        else ctx.lineTo(140 + px, gy);
      }
      ctx.stroke();

      if (running) t += 0.025;
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [tab, amp, omega, running]);

  const insertSVG = (svg: string, name: string, w = 180, h = 95) => {
    addObject({
      id: uid('img'),
      type: 'image',
      layerId: activeLayerId,
      x: 340,
      y: 220,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
      alt: name,
      timestamp: Date.now(),
    });
    pushToast(`Đã chèn "${name}" lên bảng!`, 'success');
  };

  // Thin lens formula: 1/f = 1/d + 1/d'
  const imgDist = objDist === focal ? Infinity : (focal * objDist) / (objDist - focal);
  const mag = Number.isFinite(imgDist) ? -imgDist / objDist : Infinity;

  return (
    <div className="flex flex-col h-full text-xs">
      <div className="flex border-b bg-slate-50 px-2 pt-2 gap-1">
        {([['shm', 'Dao động & Sóng'], ['optics', 'Quang học (Thấu kính)'], ['circuit', 'Mạch điện & Cơ học'], ['formulas', 'Công thức Vật Lý']] as const).map(([id, lbl]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-t border border-b-0 px-3 py-1.5 font-medium ${tab === id ? 'bg-white border-slate-300 text-blue-700' : 'border-transparent text-slate-600'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'shm' && (
        <div className="p-3 space-y-3 overflow-auto">
          <canvas ref={shmRef} width={660} height={240} className="w-full rounded border border-slate-300" />
          <div className="grid grid-cols-3 gap-3 items-center">
            <label>Biên độ A: <strong>{amp}px</strong><input type="range" min={15} max={80} value={amp} onChange={(e) => setAmp(Number(e.target.value))} className="w-full" /></label>
            <label>Tần số góc ω: <strong>{omega.toFixed(1)} rad/s</strong><input type="range" min={0.8} max={5} step={0.1} value={omega} onChange={(e) => setOmega(Number(e.target.value))} className="w-full" /></label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setRunning(!running)} className="rounded bg-blue-600 px-3 py-1.5 text-white">{running ? 'Tạm dừng' : 'Chạy'}</button>
              <button type="button" onClick={() => shmRef.current && addObject({ id: uid('img'), type: 'image', layerId: activeLayerId, x: 260, y: 180, width: 520, height: 190, rotation: 0, opacity: 1, src: shmRef.current.toDataURL('image/png'), timestamp: Date.now() })} className="rounded border px-3 py-1.5 bg-white hover:bg-slate-50">Chèn ảnh</button>
            </div>
          </div>
          <div className="text-[11px] font-mono bg-slate-50 p-2 rounded border">
            Chu kỳ T = 2π/ω = <strong>{((2 * Math.PI) / omega).toFixed(2)} s</strong> &nbsp;|&nbsp; Tần số f = <strong>{(omega / (2 * Math.PI)).toFixed(2)} Hz</strong> &nbsp;|&nbsp; x(t) = A·cos(ωt + φ)
          </div>
        </div>
      )}

      {tab === 'optics' && (
        <div className="p-3 space-y-3 overflow-auto">
          <svg viewBox="0 0 560 220" className="w-full rounded border bg-white">
            <line x1="0" y1="110" x2="560" y2="110" stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="280" y1="20" x2="280" y2="200" stroke="#0284c7" strokeWidth="3" />
            <polygon points="274,26 280,14 286,26" fill="#0284c7" />
            <polygon points="274,194 280,206 286,194" fill="#0284c7" />
            <circle cx={280 - focal} cy={110} r={4} fill="#dc2626" />
            <text x={280 - focal - 6} y={128} fontSize="11" fill="#dc2626">F</text>
            <circle cx={280 + focal} cy={110} r={4} fill="#dc2626" />
            <text x={280 + focal - 6} y={128} fontSize="11" fill="#dc2626">F'</text>
            {/* Object arrow */}
            <line x1={280 - objDist} y1={110} x2={280 - objDist} y2={62} stroke="#16a34a" strokeWidth="3" />
            <text x={280 - objDist - 8} y={56} fontSize="11" fill="#16a34a" fontWeight="bold">AB</text>
            {/* Rays */}
            <line x1={280 - objDist} y1={62} x2={280} y2={62} stroke="#ea580c" strokeWidth="1.6" />
            {Number.isFinite(imgDist) && Math.abs(imgDist) < 400 && (
              <>
                <line x1={280} y1={62} x2={280 + imgDist} y2={110 - mag * 48} stroke="#ea580c" strokeWidth="1.6" />
                <line x1={280 - objDist} y1={62} x2={280 + imgDist} y2={110 - mag * 48} stroke="#7c3aed" strokeWidth="1.6" />
                <line x1={280 + imgDist} y1={110} x2={280 + imgDist} y2={110 - mag * 48} stroke="#2563eb" strokeWidth="3" />
                <text x={280 + imgDist + 4} y={110 - mag * 48} fontSize="11" fill="#2563eb" fontWeight="bold">A'B'</text>
              </>
            )}
          </svg>
          <div className="grid grid-cols-2 gap-3">
            <label>Tiêu cự f: <strong>{focal}px</strong><input type="range" min={35} max={140} value={focal} onChange={(e) => setFocal(Number(e.target.value))} className="w-full" /></label>
            <label>Khoảng cách vật d: <strong>{objDist}px</strong><input type="range" min={45} max={240} value={objDist} onChange={(e) => setObjDist(Number(e.target.value))} className="w-full" /></label>
          </div>
          <div className="bg-slate-50 border rounded p-2 font-mono text-[11px]">
            d' = {Number.isFinite(imgDist) ? imgDist.toFixed(1) : '∞'} &nbsp;|&nbsp; Độ phóng đại k = {Number.isFinite(mag) ? mag.toFixed(2) : '∞'} &nbsp;|&nbsp; {imgDist > 0 ? 'Ảnh thật ngược chiều' : Number.isFinite(imgDist) ? 'Ảnh ảo cùng chiều' : 'Ảnh ở vô cực'}
          </div>
        </div>
      )}

      {tab === 'circuit' && (
        <div className="p-3 space-y-3 overflow-auto">
          <div className="bg-blue-50 border border-blue-200 rounded p-2.5 flex flex-wrap items-center gap-3">
            <span className="font-semibold text-blue-900">Định luật Ôm (I = U / R):</span>
            <label>U (V): <input type="number" value={voltage} onChange={(e) => setVoltage(Number(e.target.value))} className="w-16 rounded border px-1.5 py-0.5 bg-white" /></label>
            <label>R (Ω): <input type="number" min={0.1} value={resistance} onChange={(e) => setResistance(Math.max(0.1, Number(e.target.value)))} className="w-16 rounded border px-1.5 py-0.5 bg-white" /></label>
            <span className="font-mono font-bold text-blue-700">I = {(voltage / resistance).toFixed(3)} A &nbsp;|&nbsp; P = {((voltage * voltage) / resistance).toFixed(2)} W</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {CIRCUIT_SVGS.map((item) => (
              <button key={item.name} type="button" onClick={() => insertSVG(item.svg, item.name, 160, 80)} className="flex flex-col items-center rounded border bg-white p-2 hover:border-blue-500 hover:bg-blue-50">
                <div dangerouslySetInnerHTML={{ __html: item.svg }} className="scale-75 h-10 flex items-center" />
                <span className="mt-1 flex items-center gap-0.5 text-[11px] font-medium"><Plus className="h-3 w-3" /> {item.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'formulas' && (
        <div className="p-3 grid grid-cols-2 gap-2 overflow-auto text-[11px] font-mono">
          {[
            ['Chuyển động thẳng đều', 's = v · t'],
            ['Biến đổi đều', 'v = v₀ + a·t;  s = v₀t + ½at²'],
            ['Định luật II Newton', 'F = m · a'],
            ['Động năng / Thế năng', 'Wđ = ½mv²;  Wt = mgh'],
            ['Định luật Ôm', 'I = U / R;  P = U·I = I²R'],
            ['Con lắc đơn', 'T = 2π √(l / g)'],
            ['Bước sóng', 'λ = v · T = v / f'],
            ['Thấu kính mỏng', '1/f = 1/d + 1/d\''],
          ].map(([title, f]) => (
            <div key={title} className="rounded border bg-slate-50 p-2">
              <div className="font-sans font-semibold text-slate-700">{title}</div>
              <div className="text-blue-700 mt-0.5">{f}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default PhysicsLab;
