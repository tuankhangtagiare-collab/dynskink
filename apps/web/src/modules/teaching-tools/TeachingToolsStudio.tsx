import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Dices, Eye, EyeOff, Flashlight, Pause, Play, QrCode, RotateCcw, Shuffle, Trophy } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

export const TeachingToolsStudio: React.FC = () => {
  const [tab, setTab] = useState<'timer' | 'random' | 'score' | 'qr'>('timer');
  // Timer & Stopwatch
  const [countdownSec, setCountdownSec] = useState(180);
  const [timerRunning, setTimerRunning] = useState(false);
  const [swSec, setSwSec] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString('vi-VN'));

  // Random / Picker / Dice
  const [namesRaw, setNamesRaw] = useState('An\nBình\nChi\nDũng\nHà\nHùng\nLan\nMinh');
  const [picked, setPicked] = useState('');
  const [diceVal, setDiceVal] = useState<number | null>(null);
  const [randMax, setRandMax] = useState(40);
  const [randNum, setRandNum] = useState<number | null>(null);
  const [traffic, setTraffic] = useState<'green' | 'yellow' | 'red'>('green');

  // Score & Question counters
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);
  const [qNum, setQNum] = useState(1);

  // QR
  const [qrText, setQrText] = useState('https://example.com/bai-tap');
  const [qrUrl, setQrUrl] = useState('');

  const curtainActive = useBoardStore((s) => s.curtainActive);
  const setCurtain = useBoardStore((s) => s.setCurtain);
  const spotlightActive = useBoardStore((s) => s.spotlightActive);
  const setSpotlight = useBoardStore((s) => s.setSpotlight);
  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  useEffect(() => {
    const id = setInterval(() => setNowStr(new Date().toLocaleTimeString('vi-VN')), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!timerRunning || countdownSec <= 0) return;
    const id = setInterval(() => setCountdownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [timerRunning, countdownSec]);

  useEffect(() => {
    if (!swRunning) return;
    const id = setInterval(() => setSwSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [swRunning]);

  const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const pickStudent = () => {
    const list = namesRaw.split('\n').map((s) => s.trim()).filter(Boolean);
    if (list.length === 0) return;
    setPicked(list[Math.floor(Math.random() * list.length)]);
  };

  const makeQR = async () => {
    try {
      const url = await QRCode.toDataURL(qrText, { width: 220, margin: 1 });
      setQrUrl(url);
    } catch {
      pushToast('Không tạo được mã QR', 'warning');
    }
  };

  return (
    <div className="p-3 space-y-3 text-xs h-full overflow-auto">
      {/* Quick Curtain / Spotlight / Traffic */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            const next = !curtainActive;
            setCurtain(next);
            if (next) setActiveTool('curtain');
            else setActiveTool('pen');
          }}
          className={`flex items-center justify-center gap-1.5 rounded border py-2 font-medium ${curtainActive ? 'bg-slate-900 text-white border-slate-900' : 'bg-white hover:bg-slate-50'}`}
        >
          {curtainActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} Màn che đáp án
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !spotlightActive;
            setSpotlight(next);
            if (next) setActiveTool('spotlight');
            else setActiveTool('pen');
          }}
          className={`flex items-center justify-center gap-1.5 rounded border py-2 font-medium ${spotlightActive ? 'bg-sky-600 text-white border-sky-600' : 'bg-white hover:bg-slate-50'}`}
        >
          <Flashlight className="h-3.5 w-3.5" /> Đèn rọi Spotlight
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1">
        {([['timer', 'Đồng hồ'], ['random', 'Ngẫu nhiên'], ['score', 'Điểm/Câu'], ['qr', 'Mã QR']] as const).map(([id, lbl]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`rounded border py-1 font-medium ${tab === id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'timer' && (
        <div className="space-y-3">
          <div className="rounded border bg-slate-50 p-3 text-center">
            <div className="text-[10px] uppercase text-slate-500 font-semibold">Giờ hiện tại</div>
            <div className="text-2xl font-mono font-bold text-slate-900">{nowStr}</div>
          </div>

          <div className="rounded border bg-white p-3 space-y-2 text-center">
            <div className="text-[11px] font-semibold text-slate-600">Đếm ngược</div>
            <div className={`text-3xl font-mono font-bold ${countdownSec === 0 ? 'text-red-600' : 'text-blue-700'}`}>{fmt(countdownSec)}</div>
            <div className="flex justify-center gap-1.5">
              {[60, 180, 300, 600].map((sec) => (
                <button key={sec} type="button" onClick={() => { setTimerRunning(false); setCountdownSec(sec); }} className="rounded border px-2 py-0.5 text-[11px] hover:bg-slate-100">{sec / 60}p</button>
              ))}
            </div>
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => setTimerRunning(!timerRunning)} className="flex items-center gap-1 rounded bg-blue-600 px-3 py-1 text-white">
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {timerRunning ? 'Tạm dừng' : 'Bắt đầu'}
              </button>
              <button type="button" onClick={() => { setTimerRunning(false); setCountdownSec(180); }} className="flex items-center gap-1 rounded border px-2.5 py-1"><RotateCcw className="h-3.5 w-3.5" /></button>
            </div>
          </div>

          <div className="rounded border bg-white p-3 text-center space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600">Bấm giờ (Stopwatch)</div>
            <div className="text-xl font-mono font-bold">{fmt(swSec)}</div>
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => setSwRunning(!swRunning)} className="rounded border px-3 py-1 hover:bg-slate-100">{swRunning ? 'Dừng' : 'Chạy'}</button>
              <button type="button" onClick={() => { setSwRunning(false); setSwSec(0); }} className="rounded border px-3 py-1 hover:bg-slate-100">Đặt lại</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'random' && (
        <div className="space-y-3">
          <div className="rounded border bg-white p-2.5 space-y-2">
            <div className="font-semibold">Gọi tên học sinh ngẫu nhiên</div>
            <textarea rows={4} value={namesRaw} onChange={(e) => setNamesRaw(e.target.value)} className="w-full rounded border p-1.5 text-[11px]" />
            <div className="flex items-center gap-2">
              <button type="button" onClick={pickStudent} className="flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-white"><Shuffle className="h-3.5 w-3.5" /> Chọn ngẫu nhiên</button>
              {picked && <span className="rounded bg-amber-100 border border-amber-300 px-3 py-1 font-bold text-amber-900 text-sm">🎉 {picked}</span>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded border bg-white p-2.5 text-center space-y-1.5">
              <div className="font-semibold">Xúc xắc</div>
              <div className="text-2xl font-bold">{diceVal ?? '—'}</div>
              <button type="button" onClick={() => setDiceVal(1 + Math.floor(Math.random() * 6))} className="inline-flex items-center gap-1 rounded border px-2.5 py-1 hover:bg-slate-100"><Dices className="h-3.5 w-3.5" /> Tung</button>
            </div>
            <div className="rounded border bg-white p-2.5 text-center space-y-1.5">
              <div className="font-semibold">Số ngẫu nhiên (1..{randMax})</div>
              <div className="text-2xl font-bold text-blue-700">{randNum ?? '—'}</div>
              <div className="flex gap-1 justify-center">
                <input type="number" min={2} value={randMax} onChange={(e) => setRandMax(Math.max(2, Number(e.target.value)))} className="w-12 rounded border px-1 py-0.5 text-center" />
                <button type="button" onClick={() => setRandNum(1 + Math.floor(Math.random() * randMax))} className="rounded border px-2 py-0.5 hover:bg-slate-100">Quay</button>
              </div>
            </div>
          </div>

          <div className="rounded border bg-white p-2.5 flex items-center justify-between">
            <span className="font-semibold">Đèn tín hiệu lớp học</span>
            <div className="flex gap-2">
              {(['red', 'yellow', 'green'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTraffic(c)}
                  className={`h-6 w-6 rounded-full border-2 ${c === 'red' ? 'bg-red-500' : c === 'yellow' ? 'bg-amber-400' : 'bg-emerald-500'} ${traffic === c ? 'ring-2 ring-slate-900 scale-110' : 'opacity-40'}`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'score' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded border bg-blue-50 p-3 text-center space-y-2">
              <div className="flex items-center justify-center gap-1 font-bold text-blue-800"><Trophy className="h-4 w-4" /> Nhóm A</div>
              <div className="text-3xl font-mono font-bold text-blue-900">{scoreA}</div>
              <div className="flex justify-center gap-2">
                <button type="button" onClick={() => setScoreA(scoreA + 1)} className="rounded bg-blue-600 px-3 py-1 text-white">+1</button>
                <button type="button" onClick={() => setScoreA(Math.max(0, scoreA - 1))} className="rounded border bg-white px-3 py-1">-1</button>
              </div>
            </div>
            <div className="rounded border bg-rose-50 p-3 text-center space-y-2">
              <div className="flex items-center justify-center gap-1 font-bold text-rose-800"><Trophy className="h-4 w-4" /> Nhóm B</div>
              <div className="text-3xl font-mono font-bold text-rose-900">{scoreB}</div>
              <div className="flex justify-center gap-2">
                <button type="button" onClick={() => setScoreB(scoreB + 1)} className="rounded bg-rose-600 px-3 py-1 text-white">+1</button>
                <button type="button" onClick={() => setScoreB(Math.max(0, scoreB - 1))} className="rounded border bg-white px-3 py-1">-1</button>
              </div>
            </div>
          </div>
          <div className="rounded border bg-white p-3 flex items-center justify-between">
            <span className="font-semibold">Câu hỏi hiện tại: <strong className="text-lg text-blue-700">#{qNum}</strong></span>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setQNum(Math.max(1, qNum - 1))} className="rounded border px-2.5 py-1">-</button>
              <button type="button" onClick={() => setQNum(qNum + 1)} className="rounded bg-slate-800 px-2.5 py-1 text-white">Câu tiếp</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'qr' && (
        <div className="space-y-2.5">
          <div className="flex gap-1.5">
            <input value={qrText} onChange={(e) => setQrText(e.target.value)} placeholder="URL hoặc nội dung..." className="flex-1 rounded border px-2 py-1.5" />
            <button type="button" onClick={makeQR} className="flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-white"><QrCode className="h-3.5 w-3.5" /> Tạo</button>
          </div>
          {qrUrl && (
            <div className="flex flex-col items-center gap-2 rounded border bg-white p-3">
              <img src={qrUrl} alt="QR" className="h-40 w-40" />
              <button
                type="button"
                onClick={() => {
                  addObject({ id: uid('img'), type: 'image', layerId: activeLayerId, x: 420, y: 200, width: 200, height: 200, rotation: 0, opacity: 1, src: qrUrl, alt: 'QR', timestamp: Date.now() });
                  pushToast('Đã chèn mã QR lên bảng!', 'success');
                }}
                className="rounded bg-emerald-600 px-3 py-1.5 text-white"
              >
                Chèn QR lên bảng
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default TeachingToolsStudio;
