import React, { useState } from 'react';
import { computePunnettSquare } from './punnett';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

const CELL_SVG = (isPlant: boolean) => `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="240">
  ${isPlant
    ? '<rect x="20" y="20" width="340" height="200" rx="22" fill="#dcfce7" stroke="#15803d" stroke-width="5"/>'
    : '<ellipse cx="190" cy="120" rx="165" ry="98" fill="#fef3c7" stroke="#b45309" stroke-width="4"/>'}
  <circle cx="135" cy="115" r="40" fill="#dbeafe" stroke="#1d4ed8" stroke-width="3"/>
  <circle cx="135" cy="115" r="14" fill="#1e3a8a"/>
  <text x="135" y="172" text-anchor="middle" font-size="12" font-family="sans-serif">Nhân tế bào</text>
  <ellipse cx="260" cy="80" rx="28" ry="12" fill="#fca5a5" stroke="#b91c1c" stroke-width="2"/>
  <text x="260" y="106" text-anchor="middle" font-size="11" font-family="sans-serif">Ti thể</text>
  ${isPlant ? '<rect x="205" y="122" width="110" height="62" rx="16" fill="#bae6fd" stroke="#0284c7" stroke-width="2"/><text x="260" y="158" text-anchor="middle" font-size="12" font-family="sans-serif">Không bào lớn</text><ellipse cx="72" cy="60" rx="18" ry="9" fill="#4ade80" stroke="#166534"/><text x="72" y="84" text-anchor="middle" font-size="10">Lục lạp</text>' : '<circle cx="245" cy="160" r="16" fill="#fde68a" stroke="#ca8a04"/><text x="245" y="190" text-anchor="middle" font-size="11">Lizôxôm</text>'}
  <text x="190" y="232" text-anchor="middle" font-size="13" font-weight="bold" fill="#334155">${isPlant ? 'Tế bào thực vật' : 'Tế bào động vật'}</text>
</svg>`;

const DNA_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="140">
  <path d="M20 30 Q65 110 110 30 T200 30 T290 30 T360 30" fill="none" stroke="#2563eb" stroke-width="4"/>
  <path d="M20 110 Q65 30 110 110 T200 110 T290 110 T360 110" fill="none" stroke="#dc2626" stroke-width="4"/>
  <line x1="65" y1="70" x2="65" y2="70" stroke="#0f172a" stroke-width="3"/>
  <line x1="42" y1="52" x2="42" y2="88" stroke="#16a34a" stroke-width="3"/>
  <line x1="88" y1="52" x2="88" y2="88" stroke="#eab308" stroke-width="3"/>
  <line x1="132" y1="52" x2="132" y2="88" stroke="#16a34a" stroke-width="3"/>
  <line x1="178" y1="52" x2="178" y2="88" stroke="#9333ea" stroke-width="3"/>
  <line x1="222" y1="52" x2="222" y2="88" stroke="#eab308" stroke-width="3"/>
  <line x1="268" y1="52" x2="268" y2="88" stroke="#16a34a" stroke-width="3"/>
  <text x="190" y="132" text-anchor="middle" font-size="12" font-family="sans-serif" fill="#334155">Cấu trúc xoắn kép ADN (A-T, G-X)</text>
</svg>`;

export const BiologyLab: React.FC = () => {
  const [tab, setTab] = useState<'cell' | 'genetics' | 'dna' | 'eco'>('cell');
  const [isPlant, setIsPlant] = useState(true);
  const [p1, setP1] = useState('Aa');
  const [p2, setP2] = useState('Aa');

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const punnett = computePunnettSquare(p1, p2);
  const total = punnett.parent1Gametes.length * punnett.parent2Gametes.length || 1;

  const insertSVG = (svg: string, name: string, w = 400, h = 250) => {
    addObject({
      id: uid('img'),
      type: 'image',
      layerId: activeLayerId,
      x: 300,
      y: 180,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
      alt: name,
      timestamp: Date.now(),
    });
    pushToast(`Đã chèn ${name} lên bảng!`, 'success');
  };

  return (
    <div className="flex flex-col h-full text-xs">
      <div className="flex border-b bg-slate-50 px-2 pt-2 gap-1">
        {([['cell', 'Tế bào'], ['genetics', 'Di truyền (Punnett)'], ['dna', 'ADN / Nguyên phân'], ['eco', 'Hệ sinh thái & Cơ thể']] as const).map(([id, lbl]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-t border border-b-0 px-3 py-1.5 font-medium ${tab === id ? 'bg-white border-slate-300 text-blue-700' : 'border-transparent text-slate-600'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'cell' && (
        <div className="p-3 space-y-3 overflow-auto">
          <div className="flex gap-2">
            <button type="button" onClick={() => setIsPlant(true)} className={`rounded border px-3 py-1 ${isPlant ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white'}`}>Tế bào thực vật</button>
            <button type="button" onClick={() => setIsPlant(false)} className={`rounded border px-3 py-1 ${!isPlant ? 'bg-amber-600 text-white border-amber-600' : 'bg-white'}`}>Tế bào động vật</button>
            <button type="button" onClick={() => insertSVG(CELL_SVG(isPlant), isPlant ? 'Tế bào thực vật' : 'Tế bào động vật')} className="ml-auto rounded bg-blue-600 px-3 py-1 text-white">Chèn vào bảng</button>
          </div>
          <div className="rounded border bg-white p-2 flex justify-center" dangerouslySetInnerHTML={{ __html: CELL_SVG(isPlant) }} />
        </div>
      )}

      {tab === 'genetics' && (
        <div className="p-4 space-y-3">
          <div className="flex gap-3 items-center">
            <label>Bố (P1): <input value={p1} maxLength={2} onChange={(e) => setP1(e.target.value)} className="w-16 rounded border px-2 py-1 font-mono font-bold" /></label>
            <span className="text-lg font-bold">×</span>
            <label>Mẹ (P2): <input value={p2} maxLength={2} onChange={(e) => setP2(e.target.value)} className="w-16 rounded border px-2 py-1 font-mono font-bold" /></label>
          </div>
          <table className="border-collapse font-mono text-sm">
            <thead>
              <tr>
                <th className="border bg-slate-100 px-4 py-2">P</th>
                {punnett.parent2Gametes.map((g, i) => (
                  <th key={i} className="border bg-blue-50 px-5 py-2 text-blue-800">{g}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {punnett.grid.map((row, ri) => (
                <tr key={ri}>
                  <th className="border bg-rose-50 px-4 py-2 text-rose-800">{punnett.parent1Gametes[ri]}</th>
                  {row.map((cell, ci) => (
                    <td key={ci} className="border px-5 py-2 text-center font-bold bg-white">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="rounded border bg-slate-50 p-2.5">
            <div className="font-semibold mb-1">Tỉ lệ kiểu gen đời con F1:</div>
            <div className="flex flex-wrap gap-3 font-mono">
              {Object.entries(punnett.genotypeCounts).map(([geno, cnt]) => (
                <span key={geno} className="rounded bg-white border px-2 py-0.5">
                  <strong>{geno}</strong>: {cnt}/{total} ({Math.round((cnt / total) * 100)}%)
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'dna' && (
        <div className="p-3 space-y-3 overflow-auto">
          <div className="rounded border bg-white p-2 flex justify-center" dangerouslySetInnerHTML={{ __html: DNA_SVG }} />
          <button type="button" onClick={() => insertSVG(DNA_SVG, 'Cấu trúc ADN', 440, 160)} className="rounded bg-blue-600 px-3 py-1.5 text-white">Chèn sơ đồ ADN lên bảng</button>
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
            <div className="rounded border bg-slate-50 p-2"><strong>Nguyên phân (Mitosis):</strong> 1 tế bào (2n) → 2 tế bào con giống hệt mẹ (2n).</div>
            <div className="rounded border bg-slate-50 p-2"><strong>Giảm phân (Meiosis):</strong> 1 tế bào (2n) → 4 giao tử (n), có trao đổi chéo.</div>
          </div>
        </div>
      )}

      {tab === 'eco' && (
        <div className="p-3 space-y-2 text-[11px]">
          <div className="rounded border bg-emerald-50 p-2.5 font-medium">
            Chuỗi thức ăn mẫu: <strong>Cỏ (SX) → Châu chấu (SVTT bậc 1) → Ếch (Bậc 2) → Rắn (Bậc 3) → Đại bàng (Bậc 4)</strong>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Hệ tuần hoàn', 'Tim, động mạch, tĩnh mạch, mao mạch — vận chuyển O₂ và dinh dưỡng.'],
              ['Hệ hô hấp', 'Mũi, khí quản, phế quản, phổi — trao đổi khí O₂ / CO₂.'],
              ['Hệ tiêu hóa', 'Miệng, thực quản, dạ dày, ruột non, ruột già — hấp thụ chất dinh dưỡng.'],
              ['Hệ thần kinh', 'Não bộ, tủy sống, dây thần kinh — điều hòa hoạt động cơ thể.'],
            ].map(([name, desc]) => (
              <div key={name} className="rounded border bg-white p-2">
                <div className="font-semibold text-slate-800">{name}</div>
                <div className="text-slate-600 mt-0.5">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default BiologyLab;
