import React, { useState } from 'react';
import { BASIC_ELEMENTS, balanceEquation, electronConfiguration } from './chemEngine';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

const CAT_COLORS: Record<string, string> = {
  nonmetal: 'bg-emerald-100 border-emerald-300',
  noble: 'bg-violet-100 border-violet-300',
  alkali: 'bg-rose-100 border-rose-300',
  alkaline: 'bg-orange-100 border-orange-300',
  metalloid: 'bg-teal-100 border-teal-300',
  halogen: 'bg-cyan-100 border-cyan-300',
  metal: 'bg-slate-200 border-slate-400',
  transition: 'bg-amber-100 border-amber-300',
};

const LAB_SVGS = [
  { name: 'Ống nghiệm', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="120"><path d="M20 10 V95 A10 10 0 0 0 40 95 V10" fill="none" stroke="#0f172a" stroke-width="2.5"/><path d="M21 62 H39 V95 A9 9 0 0 1 21 95 Z" fill="#93c5fd"/></svg>' },
  { name: 'Bình tam giác', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="120"><path d="M38 12 V42 L14 106 H86 L62 42 V12" fill="none" stroke="#0f172a" stroke-width="2.5"/><polygon points="24,80 76,80 84,104 16,104" fill="#86efac"/></svg>' },
  { name: 'Cốc thủy tinh', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="110"><path d="M14 14 V96 H76 V14" fill="none" stroke="#0f172a" stroke-width="2.5"/><rect x="16" y="54" width="58" height="40" fill="#fde047" opacity="0.65"/></svg>' },
];

export const ChemistryLab: React.FC = () => {
  const [tab, setTab] = useState<'ptable' | 'balancer' | 'ph' | 'equip'>('ptable');
  const [selectedEl, setSelectedEl] = useState(BASIC_ELEMENTS[5]); // Carbon
  const [eqInput, setEqInput] = useState('Fe + O2 -> Fe2O3');
  const [eqResult, setEqResult] = useState('4Fe + 3O2 → 2Fe2O3');
  const [eqError, setEqError] = useState('');
  const [hConc, setHConc] = useState('0.001');
  const [moles, setMoles] = useState(0.5);
  const [liters, setLiters] = useState(2);

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const handleBalance = () => {
    try {
      setEqError('');
      const res = balanceEquation(eqInput);
      setEqResult(res.balanced);
    } catch (err) {
      setEqResult('');
      setEqError((err as Error).message);
    }
  };

  const insertText = (text: string) => {
    addObject({
      id: uid('txt'),
      type: 'text',
      layerId: activeLayerId,
      x: 340,
      y: 220,
      width: Math.max(220, text.length * 13),
      height: 44,
      rotation: 0,
      opacity: 1,
      text,
      color: '#0f172a',
      fontSize: 26,
      fontWeight: 'bold',
      timestamp: Date.now(),
    });
    pushToast('Đã chèn phương trình lên bảng!', 'success');
  };

  const phVal = -Math.log10(Math.max(1e-14, Number(hConc) || 1e-7));

  return (
    <div className="flex flex-col h-full text-xs">
      <div className="flex border-b bg-slate-50 px-2 pt-2 gap-1">
        {([['ptable', 'Bảng tuần hoàn & Nguyên tử'], ['balancer', 'Cân bằng phương trình'], ['ph', 'Tính pH & Nồng độ mol'], ['equip', 'Dụng cụ TN']] as const).map(([id, lbl]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-t border border-b-0 px-3 py-1.5 font-medium ${tab === id ? 'bg-white border-slate-300 text-blue-700' : 'border-transparent text-slate-600'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'ptable' && (
        <div className="p-3 space-y-3 overflow-auto">
          <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
            {BASIC_ELEMENTS.map((el) => (
              <button
                key={el.z}
                type="button"
                onClick={() => setSelectedEl(el)}
                className={`rounded border p-1.5 text-center transition hover:scale-105 ${CAT_COLORS[el.cat] ?? 'bg-white'} ${selectedEl.z === el.z ? 'ring-2 ring-blue-600' : ''}`}
              >
                <div className="text-[9px] text-slate-600 text-left">{el.z}</div>
                <div className="text-sm font-bold text-slate-900">{el.sym}</div>
                <div className="text-[9px] truncate">{el.mass}</div>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4 rounded border border-slate-200 bg-slate-50 p-3">
            <svg viewBox="0 0 110 110" className="h-24 w-24 shrink-0">
              <circle cx="55" cy="55" r="14" fill="#ef4444" />
              <text x="55" y="59" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#fff">+{selectedEl.z}</text>
              {[1, 2, 3].map((ring) => (
                <circle key={ring} cx="55" cy="55" r={18 + ring * 12} fill="none" stroke="#64748b" strokeDasharray="2 2" />
              ))}
              <circle cx="55" cy="25" r="3.5" fill="#2563eb" />
              <circle cx="85" cy="55" r="3.5" fill="#2563eb" />
            </svg>
            <div className="space-y-1">
              <div className="text-base font-bold text-slate-900">{selectedEl.sym} — {selectedEl.name} (Z = {selectedEl.z})</div>
              <div>Nguyên tử khối: <strong>{selectedEl.mass} amu</strong></div>
              <div className="font-mono text-[11px] bg-white border rounded px-2 py-1">
                Cấu hình e: <strong>{electronConfiguration(selectedEl.z)}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'balancer' && (
        <div className="p-4 space-y-3">
          <div className="text-slate-600">Nhập phương trình hóa học (dùng <code>-&gt;</code> hoặc <code>=</code>). Ví dụ: <code>Al + HCl -&gt; AlCl3 + H2</code></div>
          <div className="flex gap-2">
            <input value={eqInput} onChange={(e) => setEqInput(e.target.value)} className="flex-1 rounded border px-2.5 py-2 font-mono text-sm" />
            <button type="button" onClick={handleBalance} className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">Cân bằng</button>
          </div>
          {eqError && <div className="text-red-600 font-medium">{eqError}</div>}
          {eqResult && (
            <div className="flex items-center justify-between rounded border border-emerald-300 bg-emerald-50 p-3">
              <div className="text-lg font-mono font-bold text-emerald-900">{eqResult}</div>
              <button type="button" onClick={() => insertText(eqResult)} className="rounded bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-700">Chèn lên bảng</button>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-2">
            {['H2 + O2 -> H2O', 'Fe + O2 -> Fe2O3', 'Al + HCl -> AlCl3 + H2', 'CH4 + O2 -> CO2 + H2O', 'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O'].map((ex) => (
              <button key={ex} type="button" onClick={() => setEqInput(ex)} className="rounded border bg-white px-2 py-1 font-mono text-[11px] hover:bg-slate-100">{ex}</button>
            ))}
          </div>
        </div>
      )}

      {tab === 'ph' && (
        <div className="p-4 space-y-4">
          <div className="rounded border bg-slate-50 p-3 space-y-2">
            <div className="font-semibold">Tính pH = -log₁₀[H⁺]</div>
            <label className="flex items-center gap-2">[H⁺] (mol/L): <input value={hConc} onChange={(e) => setHConc(e.target.value)} className="rounded border px-2 py-1 font-mono w-32 bg-white" /></label>
            <div className="font-mono text-sm">
              pH = <strong>{phVal.toFixed(2)}</strong> &nbsp;|&nbsp; pOH = <strong>{(14 - phVal).toFixed(2)}</strong> &nbsp;|&nbsp;
              <span className={phVal < 7 ? 'text-red-600 font-bold' : phVal > 7 ? 'text-blue-600 font-bold' : 'text-emerald-600 font-bold'}>
                {phVal < 6.99 ? 'Môi trường Axit' : phVal > 7.01 ? 'Môi trường Bazơ' : 'Trung tính'}
              </span>
            </div>
          </div>
          <div className="rounded border bg-slate-50 p-3 space-y-2">
            <div className="font-semibold">Tính nồng độ mol (CM = n / V)</div>
            <div className="flex gap-3">
              <label>Số mol n: <input type="number" step={0.1} value={moles} onChange={(e) => setMoles(Number(e.target.value))} className="w-20 rounded border px-1.5 py-1 bg-white" /></label>
              <label>Thể tích V (L): <input type="number" step={0.1} min={0.01} value={liters} onChange={(e) => setLiters(Math.max(0.01, Number(e.target.value)))} className="w-20 rounded border px-1.5 py-1 bg-white" /></label>
            </div>
            <div className="font-mono text-sm font-bold text-blue-700">CM = {(moles / liters).toFixed(3)} M (mol/L)</div>
          </div>
        </div>
      )}

      {tab === 'equip' && (
        <div className="p-4 grid grid-cols-3 gap-3">
          {LAB_SVGS.map((eq) => (
            <button
              key={eq.name}
              type="button"
              onClick={() => {
                addObject({
                  id: uid('img'),
                  type: 'image',
                  layerId: activeLayerId,
                  x: 380,
                  y: 220,
                  width: 110,
                  height: 130,
                  rotation: 0,
                  opacity: 1,
                  src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(eq.svg),
                  alt: eq.name,
                  timestamp: Date.now(),
                });
                pushToast(`Đã chèn ${eq.name}`, 'success');
              }}
              className="flex flex-col items-center rounded border bg-white p-3 hover:border-blue-500 hover:bg-blue-50"
            >
              <div dangerouslySetInnerHTML={{ __html: eq.svg }} className="h-28 flex items-center" />
              <span className="mt-1 font-medium">{eq.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
export default ChemistryLab;
