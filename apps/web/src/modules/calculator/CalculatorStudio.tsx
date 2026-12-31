import React, { useState } from 'react';
import { Camera } from 'lucide-react';
import {
  computeStats,
  convertBase,
  evaluateScientific,
  matrixDet2x2,
  matrixDet3x3,
  numericalDerivAt,
  numericalIntegralCalc,
  solve2x2,
  solve3x3,
  solveCubic,
  solveQuadratic,
  solveQuadraticInequality,
  tableValues,
  toExactFraction,
  vectorCross,
  vectorDot,
  vectorMag,
} from './calcEngine';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';
import { escapeXml } from '@/core/sanitize';

type AppMode =
  | 'home'
  | 'calc'
  | 'stats'
  | 'table'
  | 'eq'
  | 'ineq'
  | 'base'
  | 'matrix'
  | 'vector'
  | 'complex'
  | 'calculus';

const HOME_APPS: { id: AppMode; name: string; icon: string }[] = [
  { id: 'calc', name: 'Calculate', icon: '+-' },
  { id: 'stats', name: 'Statistics', icon: '📊' },
  { id: 'table', name: 'Table', icon: 'f(x)' },
  { id: 'eq', name: 'Equation', icon: 'x=' },
  { id: 'ineq', name: 'Inequality', icon: 'x>' },
  { id: 'base', name: 'Base-N', icon: 'BIN' },
  { id: 'matrix', name: 'Matrix', icon: '[M]' },
  { id: 'vector', name: 'Vector', icon: 'v→' },
  { id: 'complex', name: 'Complex', icon: 'a+i' },
  { id: 'calculus', name: 'd/dx · ∫', icon: '∫' },
];

export const CalculatorStudio: React.FC = () => {
  const [mode, setMode] = useState<AppMode>('calc');
  const [expr, setExpr] = useState('sin(30) + 1/4');
  const [rawResult, setRawResult] = useState('0.75');
  const [ans, setAns] = useState(0.75);
  const [deg, setDeg] = useState(true);
  const [shift, setShift] = useState(false);
  const [showFraction, setShowFraction] = useState(true);
  const [homeIdx, setHomeIdx] = useState(0);
  const [history, setHistory] = useState<{ e: string; r: string }[]>([]);

  // Equation / Inequality states
  const [eqType, setEqType] = useState<'q2' | 'q3' | 's2' | 's3'>('q2');
  const [qa, setQa] = useState(1);
  const [qb, setQb] = useState(-3);
  const [qc, setQc] = useState(2);
  const [qd, setQd] = useState(-1);
  const [ineqOp, setIneqOp] = useState<'>' | '>=' | '<' | '<='>('>');
  const [s1, setS1] = useState<[number, number, number, number]>([2, 1, 1, 5]);
  const [s2, setS2] = useState<[number, number, number, number]>([1, -1, 2, 1]);
  const [s3, setS3] = useState<[number, number, number, number]>([1, 2, -1, 4]);

  // Stats, Table, Base, Matrix, Vector, Complex, Calculus
  const [statsInput, setStatsInput] = useState('4, 5, 7, 8, 8, 9, 10');
  const [tblExpr, setTblExpr] = useState('x^2 - 2*x');
  const [tblStart, setTblStart] = useState(-2);
  const [tblEnd, setTblEnd] = useState(4);
  const [tblStep, setTblStep] = useState(1);
  const [baseVal, setBaseVal] = useState('255');
  const [fromBase, setFromBase] = useState(10);
  const [mat2, setMat2] = useState<[number, number, number, number]>([2, 1, 3, 4]);
  const [mat3, setMat3] = useState<number[]>([1, 2, 0, 3, 1, 1, 0, 2, 2]);
  const [vecA, setVecA] = useState<[number, number, number]>([1, 2, 3]);
  const [vecB, setVecB] = useState<[number, number, number]>([4, 0, -2]);
  const [cplx, setCplx] = useState({ a: 3, b: 4, c: 1, d: -2 });
  const [calcExpr, setCalcExpr] = useState('x^2');
  const [calcA, setCalcA] = useState(0);
  const [calcB, setCalcB] = useState(3);
  const [calcAt, setCalcAt] = useState(2);

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const displayResult = (() => {
    const num = Number(rawResult);
    if (showFraction && Number.isFinite(num) && rawResult !== 'Math ERROR' && rawResult !== 'Syntax ERROR') {
      const f = toExactFraction(num, 999);
      if (f && f.den > 1) return f.text;
    }
    return rawResult;
  })();

  const runEval = () => {
    const r = evaluateScientific(expr, deg, ans, 0);
    setRawResult(r);
    const n = Number(r);
    if (Number.isFinite(n)) setAns(n);
    setHistory((h) => [{ e: expr, r }, ...h.slice(0, 10)]);
  };

  const press = (tok: string) => {
    if (mode !== 'calc' && tok !== 'AC') setMode('calc');
    if (tok === 'AC') {
      setExpr('');
      setRawResult('0');
      setShift(false);
    } else if (tok === 'DEL') {
      setExpr((e) => e.slice(0, -1));
    } else if (tok === 'EXE') {
      runEval();
    } else if (tok === 'FORMAT') {
      setShowFraction((v) => !v);
    } else {
      setExpr((e) => e + tok);
      setShift(false);
    }
  };

  const handleDpad = (dir: 'up' | 'down' | 'left' | 'right' | 'ok') => {
    if (mode === 'home') {
      if (dir === 'right') setHomeIdx((i) => (i + 1) % HOME_APPS.length);
      if (dir === 'left') setHomeIdx((i) => (i - 1 + HOME_APPS.length) % HOME_APPS.length);
      if (dir === 'down') setHomeIdx((i) => (i + 5) % HOME_APPS.length);
      if (dir === 'up') setHomeIdx((i) => (i - 5 + HOME_APPS.length) % HOME_APPS.length);
      if (dir === 'ok') setMode(HOME_APPS[homeIdx].id);
      return;
    }
    if (dir === 'ok') runEval();
    if (dir === 'up' && history.length > 0) {
      setExpr(history[0].e);
      setRawResult(history[0].r);
    }
  };

  const captureLCD = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="106">
      <rect width="380" height="106" rx="10" fill="#d5e2cf" stroke="#475569" stroke-width="3"/>
      <text x="16" y="22" font-family="monospace" font-size="11" font-weight="bold" fill="#2c3e2b">DYNSK fx-880 · ${deg ? 'DEG' : 'RAD'} · ${escapeXml(mode.toUpperCase())}</text>
      <text x="16" y="54" font-family="monospace" font-size="17" fill="#0f1f0e">${escapeXml(expr)}</text>
      <text x="364" y="88" text-anchor="end" font-family="monospace" font-weight="bold" font-size="28" fill="#0f1f0e">${escapeXml(displayResult)}</text>
    </svg>`;
    addObject({
      id: uid('img'),
      type: 'image',
      layerId: activeLayerId,
      x: 420,
      y: 180,
      width: 340,
      height: 95,
      rotation: 0,
      opacity: 1,
      src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
      alt: 'DYNSK fx-880 LCD',
      timestamp: Date.now(),
    });
    pushToast('Đã chụp màn hình DYNSK 880 lên bảng!', 'success');
  };

  const statsRes = computeStats(
    statsInput.split(/[,;\s]+/).map((s) => Number(s)).filter((v) => !Number.isNaN(v))
  );
  const cplxMod = Math.hypot(cplx.a, cplx.b);
  const cplxArg = (Math.atan2(cplx.b, cplx.a) * 180) / Math.PI;
  const cross = vectorCross(vecA, vecB);

  const darkBtn =
    'rounded-[5px] bg-[#2a2f36] text-white border border-[#1a1d21] shadow-[0_2px_0_#14171a] active:translate-y-[1px] hover:bg-[#383f49] font-medium text-[11px] py-1.5 transition';
  const lightBtn =
    'rounded-[5px] bg-[#f4f6f8] text-slate-900 border border-slate-400 shadow-[0_2px_0_#94a3b8] active:translate-y-[1px] hover:bg-white font-bold text-[13px] py-1.5 transition';
  const opBtn =
    'rounded-[5px] bg-[#e2e8f0] text-slate-900 border border-slate-400 shadow-[0_2px_0_#94a3b8] active:translate-y-[1px] hover:bg-slate-100 font-bold text-[13px] py-1.5 transition';

  return (
    <div className="flex h-full flex-col bg-[#1e2228] text-slate-100 p-2.5 gap-2 select-none">
      {/* Top Hardware Bezel: DYNSK fx-880 + Solar Panel */}
      <div className="flex items-center justify-between px-1">
        <div>
          <span className="text-sm font-black tracking-widest text-slate-100">DYNSK</span>
          <span className="ml-1.5 text-[10px] font-semibold text-sky-300">CLASSWIZ</span>
        </div>
        {/* Fake decorative solar cell bar */}
        <div className="flex h-5 w-20 rounded border border-slate-600 bg-[#3a2a28] overflow-hidden">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex-1 border-r border-slate-700/80 last:border-r-0" />
          ))}
        </div>
        <span className="font-mono text-xs font-bold italic text-amber-200">fx-880</span>
      </div>

      {/* Natural Dot-Matrix LCD Screen */}
      <div className="rounded-md bg-[#d8e5d2] text-[#142312] border-[3px] border-[#0f1216] shadow-[inset_0_2px_8px_rgba(0,0,0,0.28)] p-2 flex flex-col min-h-[126px] max-h-[158px] overflow-auto">
        {/* Status Bar */}
        <div className="flex items-center justify-between text-[9px] font-mono font-bold border-b border-black/15 pb-0.5 mb-1">
          <div className="flex items-center gap-1">
            {shift && <span className="bg-black text-[#d8e5d2] px-1 rounded-[2px]">S</span>}
            <button type="button" onClick={() => setDeg(!deg)} className="border border-black/40 px-1 rounded-[2px] hover:bg-black/10">
              {deg ? 'D' : 'R'}
            </button>
            <span className="border border-black/30 px-1 rounded-[2px]">MATH</span>
            <span className="uppercase">{mode}</span>
          </div>
          <button
            type="button"
            onClick={captureLCD}
            className="flex items-center gap-0.5 rounded bg-black/10 px-1.5 py-0.5 hover:bg-black/20"
            title="Chụp LCD chèn lên bảng"
          >
            <Camera className="h-2.5 w-2.5" /> Capture
          </button>
        </div>

        {/* Mode View inside LCD */}
        {mode === 'home' && (
          <div className="grid grid-cols-5 gap-1 pt-0.5">
            {HOME_APPS.map((a, idx) => (
              <button
                key={a.id}
                type="button"
                onClick={() => { setHomeIdx(idx); setMode(a.id); }}
                className={`rounded p-1 text-center border text-[8px] font-bold leading-tight ${
                  idx === homeIdx ? 'bg-[#1a2e18] text-[#e8f3e2] border-black' : 'bg-black/5 border-black/15 hover:bg-black/15'
                }`}
              >
                <div className="text-[11px]">{a.icon}</div>
                <div className="truncate">{a.name}</div>
              </button>
            ))}
          </div>
        )}

        {mode === 'calc' && (
          <div className="flex flex-col flex-1 justify-between">
            <input
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runEval()}
              className="w-full bg-transparent font-mono text-sm outline-none font-semibold"
              placeholder="0"
            />
            <div className="flex items-end justify-between mt-2">
              <span className="text-[9px] font-mono opacity-65">
                {showFraction ? 'S⇔D: Phân số' : 'S⇔D: Thập phân'}
              </span>
              <div className="font-mono text-2xl font-black tracking-tight leading-none">
                {displayResult}
              </div>
            </div>
          </div>
        )}

        {mode === 'eq' && (
          <div className="space-y-1 text-[10px] font-mono">
            <div className="flex gap-1">
              {([['q2', 'ax²+bx+c'], ['q3', 'ax³+..'], ['s2', 'Hệ 2 ẩn'], ['s3', 'Hệ 3 ẩn']] as const).map(([id, lbl]) => (
                <button key={id} type="button" onClick={() => setEqType(id)} className={`px-1 rounded border ${eqType === id ? 'bg-black text-[#d8e5d2]' : 'border-black/30'}`}>{lbl}</button>
              ))}
            </div>
            {(eqType === 'q2' || eqType === 'q3') && (
              <>
                <div className="grid grid-cols-4 gap-1">
                  <input type="number" value={qa} onChange={(e) => setQa(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />
                  <input type="number" value={qb} onChange={(e) => setQb(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />
                  <input type="number" value={qc} onChange={(e) => setQc(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />
                  {eqType === 'q3' && <input type="number" value={qd} onChange={(e) => setQd(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />}
                </div>
                <div className="font-bold pt-1">{eqType === 'q2' ? solveQuadratic(qa, qb, qc) : solveCubic(qa, qb, qc, qd)}</div>
              </>
            )}
            {eqType === 's2' && (
              <>
                <div className="grid grid-cols-3 gap-1">
                  {[s1[0], s1[1], s1[3]].map((v, i) => (
                    <input key={i} type="number" value={v} onChange={(e) => { const n = [...s1] as typeof s1; n[i === 2 ? 3 : i] = Number(e.target.value); setS1(n); }} className="bg-white/50 border border-black/30 rounded px-1" />
                  ))}
                  {[s2[0], s2[1], s2[3]].map((v, i) => (
                    <input key={i} type="number" value={v} onChange={(e) => { const n = [...s2] as typeof s2; n[i === 2 ? 3 : i] = Number(e.target.value); setS2(n); }} className="bg-white/50 border border-black/30 rounded px-1" />
                  ))}
                </div>
                <div className="font-bold">{solve2x2(s1[0], s1[1], s1[3], s2[0], s2[1], s2[3])}</div>
              </>
            )}
            {eqType === 's3' && (
              <>
                <div className="grid grid-cols-4 gap-0.5 text-[9px]">
                  {[s1, s2, s3].map((row, ri) =>
                    row.map((v, ci) => (
                      <input
                        key={`${ri}-${ci}`}
                        type="number"
                        value={v}
                        onChange={(e) => {
                          const setter = ri === 0 ? setS1 : ri === 1 ? setS2 : setS3;
                          const copy = [...row] as [number, number, number, number];
                          copy[ci] = Number(e.target.value);
                          setter(copy);
                        }}
                        className="bg-white/50 border border-black/30 rounded px-0.5"
                      />
                    ))
                  )}
                </div>
                <div className="font-bold">{solve3x3(s1, s2, s3)}</div>
              </>
            )}
          </div>
        )}

        {mode === 'ineq' && (
          <div className="space-y-1 text-[10px] font-mono">
            <div className="flex gap-1 items-center">
              <span>ax²+bx+c</span>
              <select value={ineqOp} onChange={(e) => setIneqOp(e.target.value as typeof ineqOp)} className="bg-white/60 border border-black/30 rounded">
                <option value=">">&gt; 0</option>
                <option value=">=">≥ 0</option>
                <option value="<">&lt; 0</option>
                <option value="<=">≤ 0</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <input type="number" value={qa} onChange={(e) => setQa(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />
              <input type="number" value={qb} onChange={(e) => setQb(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />
              <input type="number" value={qc} onChange={(e) => setQc(Number(e.target.value))} className="bg-white/50 border border-black/30 rounded px-1" />
            </div>
            <div className="font-bold">{solveQuadraticInequality(qa, qb, qc, ineqOp)}</div>
          </div>
        )}

        {mode === 'stats' && (
          <div className="space-y-1 text-[9.5px] font-mono">
            <input value={statsInput} onChange={(e) => setStatsInput(e.target.value)} className="w-full bg-white/50 border border-black/30 rounded px-1" />
            <div className="grid grid-cols-2 gap-x-2">
              <span>n = {statsRes.n}</span>
              <span>x̄ = {statsRes.mean.toFixed(3)}</span>
              <span>Σx = {statsRes.sum.toFixed(2)}</span>
              <span>σx = {statsRes.popStd.toFixed(3)}</span>
              <span>sx = {statsRes.sampleStd.toFixed(3)}</span>
              <span>Med = {statsRes.median.toFixed(2)}</span>
            </div>
          </div>
        )}

        {mode === 'table' && (
          <div className="space-y-1 text-[9.5px] font-mono">
            <div className="flex gap-1">
              <input value={tblExpr} onChange={(e) => setTblExpr(e.target.value)} className="flex-1 bg-white/50 border border-black/30 rounded px-1" />
              <input type="number" value={tblStart} onChange={(e) => setTblStart(Number(e.target.value))} className="w-9 bg-white/50 border border-black/30 rounded px-0.5" />
              <input type="number" value={tblEnd} onChange={(e) => setTblEnd(Number(e.target.value))} className="w-9 bg-white/50 border border-black/30 rounded px-0.5" />
              <input type="number" step={0.5} value={tblStep} onChange={(e) => setTblStep(Math.max(0.25, Number(e.target.value)))} className="w-9 bg-white/50 border border-black/30 rounded px-0.5" />
            </div>
            <div className="flex flex-wrap gap-x-2">
              {tableValues(tblExpr, tblStart, tblEnd, tblStep, deg).slice(0, 8).map((row) => (
                <span key={row.x}>{row.x}→<b>{row.fx}</b></span>
              ))}
            </div>
          </div>
        )}

        {mode === 'base' && (
          <div className="space-y-1 text-[10px] font-mono">
            <div className="flex gap-1">
              <input value={baseVal} onChange={(e) => setBaseVal(e.target.value)} className="flex-1 bg-white/50 border border-black/30 rounded px-1" />
              <select value={fromBase} onChange={(e) => setFromBase(Number(e.target.value))} className="bg-white/60 border border-black/30 rounded">
                <option value={10}>DEC</option><option value={16}>HEX</option><option value={2}>BIN</option><option value={8}>OCT</option>
              </select>
            </div>
            <div className="grid grid-cols-2">
              <span>DEC: <b>{convertBase(baseVal, fromBase, 10)}</b></span>
              <span>HEX: <b>{convertBase(baseVal, fromBase, 16)}</b></span>
              <span>BIN: <b>{convertBase(baseVal, fromBase, 2)}</b></span>
              <span>OCT: <b>{convertBase(baseVal, fromBase, 8)}</b></span>
            </div>
          </div>
        )}

        {mode === 'matrix' && (
          <div className="space-y-1 text-[9.5px] font-mono">
            <div className="grid grid-cols-2 gap-1">
              <div>
                <div>2×2: det = <b>{matrixDet2x2(mat2)}</b></div>
                <div className="grid grid-cols-2 gap-0.5">
                  {mat2.map((v, i) => (
                    <input key={i} type="number" value={v} onChange={(e) => { const n = [...mat2] as typeof mat2; n[i] = Number(e.target.value); setMat2(n); }} className="bg-white/50 border border-black/30 rounded px-0.5" />
                  ))}
                </div>
              </div>
              <div>
                <div>3×3: det = <b>{matrixDet3x3(mat3)}</b></div>
                <div className="grid grid-cols-3 gap-0.5">
                  {mat3.map((v, i) => (
                    <input key={i} type="number" value={v} onChange={(e) => { const n = [...mat3]; n[i] = Number(e.target.value); setMat3(n); }} className="bg-white/50 border border-black/30 rounded px-0.5 text-[8px]" />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {mode === 'vector' && (
          <div className="space-y-1 text-[9.5px] font-mono">
            <div className="grid grid-cols-3 gap-0.5">
              {vecA.map((v, i) => (
                <input key={`a${i}`} type="number" value={v} onChange={(e) => { const n = [...vecA] as typeof vecA; n[i] = Number(e.target.value); setVecA(n); }} className="bg-white/50 border border-black/30 rounded px-0.5" />
              ))}
              {vecB.map((v, i) => (
                <input key={`b${i}`} type="number" value={v} onChange={(e) => { const n = [...vecB] as typeof vecB; n[i] = Number(e.target.value); setVecB(n); }} className="bg-white/50 border border-black/30 rounded px-0.5" />
              ))}
            </div>
            <div>a·b = <b>{vectorDot(vecA, vecB)}</b> &nbsp;|&nbsp; |a| = <b>{vectorMag(vecA).toFixed(2)}</b></div>
            <div>a×b = <b>({cross[0]}, {cross[1]}, {cross[2]})</b></div>
          </div>
        )}

        {mode === 'complex' && (
          <div className="space-y-1 text-[10px] font-mono">
            <div className="grid grid-cols-4 gap-1">
              <input type="number" value={cplx.a} onChange={(e) => setCplx({ ...cplx, a: Number(e.target.value) })} className="bg-white/50 border border-black/30 rounded px-1" />
              <input type="number" value={cplx.b} onChange={(e) => setCplx({ ...cplx, b: Number(e.target.value) })} className="bg-white/50 border border-black/30 rounded px-1" />
              <input type="number" value={cplx.c} onChange={(e) => setCplx({ ...cplx, c: Number(e.target.value) })} className="bg-white/50 border border-black/30 rounded px-1" />
              <input type="number" value={cplx.d} onChange={(e) => setCplx({ ...cplx, d: Number(e.target.value) })} className="bg-white/50 border border-black/30 rounded px-1" />
            </div>
            <div>z₁={cplx.a}{cplx.b >= 0 ? '+' : ''}{cplx.b}i | |z₁|=<b>{cplxMod.toFixed(2)}</b> ∠{cplxArg.toFixed(1)}°</div>
            <div>z₁·z₂ = <b>{cplx.a * cplx.c - cplx.b * cplx.d}{cplx.a * cplx.d + cplx.b * cplx.c >= 0 ? '+' : ''}{cplx.a * cplx.d + cplx.b * cplx.c}i</b></div>
          </div>
        )}

        {mode === 'calculus' && (
          <div className="space-y-1 text-[9.5px] font-mono">
            <input value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} className="w-full bg-white/50 border border-black/30 rounded px-1" />
            <div className="flex gap-1 items-center">
              <span>a</span><input type="number" value={calcA} onChange={(e) => setCalcA(Number(e.target.value))} className="w-9 bg-white/50 border border-black/30 rounded px-0.5" />
              <span>b</span><input type="number" value={calcB} onChange={(e) => setCalcB(Number(e.target.value))} className="w-9 bg-white/50 border border-black/30 rounded px-0.5" />
              <span>x₀</span><input type="number" value={calcAt} onChange={(e) => setCalcAt(Number(e.target.value))} className="w-9 bg-white/50 border border-black/30 rounded px-0.5" />
            </div>
            <div>∫[a,b] = <b>{numericalIntegralCalc(calcExpr, calcA, calcB, deg)}</b> &nbsp;|&nbsp; d/dx|x₀ = <b>{numericalDerivAt(calcExpr, calcAt, deg)}</b></div>
          </div>
        )}
      </div>

      {/* fx-880 Signature Control Cluster: ON / HOME / SETTINGS / BACK + Circular D-Pad */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 pt-0.5">
        <div className="grid grid-cols-2 gap-1">
          <button type="button" onClick={() => { setMode('calc'); setExpr(''); setRawResult('0'); }} className="rounded-full bg-[#374151] py-1.5 text-[9px] font-bold text-white border border-black hover:bg-slate-600">
            ON
          </button>
          <button type="button" onClick={() => setMode('home')} className="rounded-full bg-[#2563eb] py-1.5 text-[9px] font-bold text-white border border-blue-900 hover:bg-blue-500">
            HOME
          </button>
          <button type="button" onClick={() => setShift(!shift)} className={`rounded-full py-1.5 text-[9px] font-bold border ${shift ? 'bg-amber-400 text-black border-amber-600' : 'bg-[#374151] text-amber-300 border-black'}`}>
            SHIFT
          </button>
          <button type="button" onClick={() => setMode('calc')} className="rounded-full bg-[#374151] py-1.5 text-[9px] font-bold text-white border border-black hover:bg-slate-600">
            BACK
          </button>
        </div>

        {/* Circular 4-Way D-Pad with OK */}
        <div className="relative h-16 w-16 rounded-full bg-gradient-to-b from-[#3f4650] to-[#23272e] border border-black shadow-[0_2px_6px_rgba(0,0,0,0.5)]">
          <button type="button" onClick={() => handleDpad('up')} className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] text-slate-200 hover:text-white px-2">▲</button>
          <button type="button" onClick={() => handleDpad('down')} className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[9px] text-slate-200 hover:text-white px-2">▼</button>
          <button type="button" onClick={() => handleDpad('left')} className="absolute left-0.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-200 hover:text-white py-1 px-1">◄</button>
          <button type="button" onClick={() => handleDpad('right')} className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[9px] text-slate-200 hover:text-white py-1 px-1">►</button>
          <button type="button" onClick={() => handleDpad('ok')} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-[#1a1d21] border border-slate-500 text-[9px] font-bold text-white hover:bg-slate-700">
            OK
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button type="button" onClick={() => setDeg(!deg)} className="rounded-full bg-[#374151] py-1.5 text-[9px] font-bold text-white border border-black hover:bg-slate-600">
            D/R
          </button>
          <button type="button" onClick={() => setMode('eq')} className="rounded-full bg-[#374151] py-1.5 text-[9px] font-bold text-sky-200 border border-black hover:bg-slate-600">
            EQN
          </button>
          <button type="button" onClick={() => press('x')} className="rounded-full bg-[#374151] py-1.5 text-[10px] italic font-bold text-white border border-black hover:bg-slate-600">
            x
          </button>
          <button type="button" onClick={() => press('FORMAT')} className="rounded-full bg-[#0f766e] py-1.5 text-[8.5px] font-bold text-white border border-teal-950 hover:bg-teal-600">
            S⇔D
          </button>
        </div>
      </div>

      {/* Scientific Rows */}
      <div className="grid grid-cols-6 gap-1">
        <button type="button" onClick={() => press(shift ? 'gcd(' : '/')} className={darkBtn}>{shift ? 'GCD' : '□/□'}</button>
        <button type="button" onClick={() => press(shift ? 'cbrt(' : 'sqrt(')} className={darkBtn}>{shift ? '∛□' : '√□'}</button>
        <button type="button" onClick={() => press(shift ? '^3' : '^2')} className={darkBtn}>{shift ? 'x³' : 'x²'}</button>
        <button type="button" onClick={() => press('^')} className={darkBtn}>x^□</button>
        <button type="button" onClick={() => press(shift ? '10^' : 'log(')} className={darkBtn}>{shift ? '10ˣ' : 'log'}</button>
        <button type="button" onClick={() => press(shift ? 'e^' : 'ln(')} className={darkBtn}>{shift ? 'eˣ' : 'ln'}</button>

        <button type="button" onClick={() => press(shift ? 'asin(' : 'sin(')} className={darkBtn}>{shift ? 'sin⁻¹' : 'sin'}</button>
        <button type="button" onClick={() => press(shift ? 'acos(' : 'cos(')} className={darkBtn}>{shift ? 'cos⁻¹' : 'cos'}</button>
        <button type="button" onClick={() => press(shift ? 'atan(' : 'tan(')} className={darkBtn}>{shift ? 'tan⁻¹' : 'tan'}</button>
        <button type="button" onClick={() => press('(')} className={darkBtn}>(</button>
        <button type="button" onClick={() => press(')')} className={darkBtn}>)</button>
        <button type="button" onClick={() => press(shift ? 'nPr(' : 'nCr(')} className={darkBtn}>{shift ? 'nPr' : 'nCr'}</button>

        <button type="button" onClick={() => setMode('calculus')} className={darkBtn}>∫dx</button>
        <button type="button" onClick={() => setMode('calculus')} className={darkBtn}>d/dx</button>
        <button type="button" onClick={() => setMode('stats')} className={darkBtn}>Σ</button>
        <button type="button" onClick={() => press('!')} className={darkBtn}>x!</button>
        <button type="button" onClick={() => press(shift ? 'e' : 'π')} className={darkBtn}>{shift ? 'e' : 'π'}</button>
        <button type="button" onClick={() => setMode('table')} className={darkBtn}>f(x)</button>
      </div>

      {/* Crisp Numeric Keypad */}
      <div className="grid grid-cols-5 gap-1.5 mt-auto">
        <button type="button" onClick={() => press('7')} className={lightBtn}>7</button>
        <button type="button" onClick={() => press('8')} className={lightBtn}>8</button>
        <button type="button" onClick={() => press('9')} className={lightBtn}>9</button>
        <button type="button" onClick={() => press('DEL')} className="rounded-[5px] bg-[#2563eb] text-white border border-blue-900 shadow-[0_2px_0_#1e3a8a] active:translate-y-[1px] font-bold text-xs py-1.5">DEL</button>
        <button type="button" onClick={() => press('AC')} className="rounded-[5px] bg-[#ea580c] text-white border border-orange-900 shadow-[0_2px_0_#9a3412] active:translate-y-[1px] font-bold text-xs py-1.5">AC</button>

        <button type="button" onClick={() => press('4')} className={lightBtn}>4</button>
        <button type="button" onClick={() => press('5')} className={lightBtn}>5</button>
        <button type="button" onClick={() => press('6')} className={lightBtn}>6</button>
        <button type="button" onClick={() => press('×')} className={opBtn}>×</button>
        <button type="button" onClick={() => press('÷')} className={opBtn}>÷</button>

        <button type="button" onClick={() => press('1')} className={lightBtn}>1</button>
        <button type="button" onClick={() => press('2')} className={lightBtn}>2</button>
        <button type="button" onClick={() => press('3')} className={lightBtn}>3</button>
        <button type="button" onClick={() => press('+')} className={opBtn}>+</button>
        <button type="button" onClick={() => press('-')} className={opBtn}>−</button>

        <button type="button" onClick={() => press('0')} className={lightBtn}>0</button>
        <button type="button" onClick={() => press('.')} className={lightBtn}>.</button>
        <button type="button" onClick={() => press('×10^')} className="rounded-[5px] bg-[#f4f6f8] text-slate-900 border border-slate-400 shadow-[0_2px_0_#94a3b8] active:translate-y-[1px] font-bold text-[10px] py-1.5">×10ˣ</button>
        <button type="button" onClick={() => press('Ans')} className="rounded-[5px] bg-[#e2e8f0] text-slate-900 border border-slate-400 shadow-[0_2px_0_#94a3b8] active:translate-y-[1px] font-bold text-[11px] py-1.5">Ans</button>
        <button type="button" onClick={() => press('EXE')} className="rounded-[5px] bg-[#0f172a] text-white border border-black shadow-[0_2px_0_#020617] active:translate-y-[1px] hover:bg-slate-800 font-bold text-xs py-1.5">EXE</button>
      </div>
    </div>
  );
};
export default CalculatorStudio;
