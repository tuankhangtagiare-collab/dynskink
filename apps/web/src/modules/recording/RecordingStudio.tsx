import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Video } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { renderPaper } from '@/modules/paper/paperRenderer';
import { renderStroke } from '@/modules/drawing/strokeEngine';

export const RecordingStudio: React.FC = () => {
  const activePage = useBoardStore((s) => s.getActivePage());
  const activeCanvasRef = useBoardStore((s) => s.activeCanvasRef);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [recording, setRecording] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Stroke timeline replay
  const replayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(activePage.strokes.length);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    setProgress(activePage.strokes.length);
  }, [activePage.id, activePage.strokes.length]);

  useEffect(() => {
    const c = replayCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    c.width = activePage.width;
    c.height = activePage.height;
    renderPaper(ctx, activePage.width, activePage.height, activePage.paper);
    const count = Math.min(progress, activePage.strokes.length);
    for (let i = 0; i < count; i++) {
      renderStroke(ctx, activePage.strokes[i]);
    }
  }, [progress, activePage]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setProgress((p) => {
        if (p >= activePage.strokes.length) {
          setPlaying(false);
          return p;
        }
        return p + 1;
      });
    }, Math.max(80, 420 / speed));
    return () => clearInterval(id);
  }, [playing, speed, activePage.strokes.length]);

  const startCanvasRecord = () => {
    if (!activeCanvasRef || typeof activeCanvasRef.captureStream !== 'function') {
      pushToast('Trình duyệt không hỗ trợ captureStream trên Canvas.', 'warning');
      return;
    }
    try {
      const stream = activeCanvasRef.captureStream(30);
      const mr = new MediaRecorder(stream, { mimeType: 'video/webm' });
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setDownloadUrl(URL.createObjectURL(blob));
        pushToast('Đã hoàn tất ghi hình Canvas (.webm)!', 'success');
      };
      mr.start();
      recorderRef.current = mr;
      setRecording(true);
    } catch (err) {
      pushToast(`Không thể bắt đầu ghi: ${(err as Error).message}`, 'warning');
    }
  };

  const stopRecord = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  return (
    <div className="p-3 space-y-4 text-xs h-full overflow-auto">
      <div className="rounded border bg-slate-50 p-3 space-y-2">
        <div className="font-semibold text-slate-800 flex items-center gap-1.5">
          <Video className="h-4 w-4 text-red-600" /> Ghi hình Canvas trực tiếp (WebM)
        </div>
        <div className="flex items-center gap-2">
          {!recording ? (
            <button type="button" onClick={startCanvasRecord} className="rounded bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700">
              ● Bắt đầu ghi bảng
            </button>
          ) : (
            <button type="button" onClick={stopRecord} className="flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 font-semibold text-white">
              <Square className="h-3.5 w-3.5" /> Dừng ghi
            </button>
          )}
          {downloadUrl && (
            <a href={downloadUrl} download={`dynskink-record-${Date.now()}.webm`} className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white">
              Tải video WebM
            </a>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="font-semibold text-slate-800">Phát lại tiến trình nét vẽ (Stroke Timeline Replay)</div>
        <canvas ref={replayCanvasRef} className="w-full rounded border border-slate-300 bg-white shadow-sm" style={{ aspectRatio: `${activePage.width}/${activePage.height}` }} />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (progress >= activePage.strokes.length) setProgress(0);
              setPlaying(!playing);
            }}
            className="flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-white"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Tạm dừng' : 'Phát lại'}
          </button>
          <input
            type="range"
            min={0}
            max={activePage.strokes.length}
            value={progress}
            onChange={(e) => { setPlaying(false); setProgress(Number(e.target.value)); }}
            className="flex-1"
          />
          <span className="font-mono text-[11px] w-14 text-right">{progress}/{activePage.strokes.length}</span>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded border px-1.5 py-1 bg-white">
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </div>
      </div>
    </div>
  );
};
export default RecordingStudio;
