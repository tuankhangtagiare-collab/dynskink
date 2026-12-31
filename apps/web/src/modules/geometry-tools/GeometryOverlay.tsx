import React, { useRef, useState } from 'react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';
import { PX_PER_CM, snapAngle } from './geometryMath';

type ToolKey = 'ruler' | 'protractor' | 'compass' | 'setSquare';

type DragState = {
  key: ToolKey;
  mode: 'move' | 'rotate' | 'resize' | 'arm' | 'compass-radius';
  sx: number;
  sy: number;
  ox: number;
  oy: number;
  oa: number;
  ol: number;
  pivotX: number;
  pivotY: number;
};

export const GeometryOverlay: React.FC = () => {
  const tools = useBoardStore((s) => s.geometryTools);
  const update = useBoardStore((s) => s.updateGeometryTool);
  const addObject = useBoardStore((s) => s.addObject);
  const penColor = useBoardStore((s) => s.penColor);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [measureDeg, setMeasureDeg] = useState(45);
  const dragRef = useRef<DragState | null>(null);

  const getWorldDelta = (e: React.PointerEvent, d: DragState) => {
    const zoom = useBoardStore.getState().zoom || 1;
    return {
      dx: (e.clientX - d.sx) / zoom,
      dy: (e.clientY - d.sy) / zoom,
    };
  };

  const getParentWorldPos = (e: React.PointerEvent, targetEl: HTMLElement | null) => {
    const container = targetEl?.closest('[data-board-stage="true"]') as HTMLElement | null;
    if (!container) return { wx: e.clientX, wy: e.clientY };
    const rect = container.getBoundingClientRect();
    const zoom = useBoardStore.getState().zoom || 1;
    return {
      wx: (e.clientX - rect.left) / zoom,
      wy: (e.clientY - rect.top) / zoom,
    };
  };

  const startDrag = (
    e: React.PointerEvent,
    key: ToolKey,
    mode: DragState['mode'],
    pivotX = 0,
    pivotY = 0
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = tools[key];
    dragRef.current = {
      key,
      mode,
      sx: e.clientX,
      sy: e.clientY,
      ox: t.x,
      oy: t.y,
      oa: t.angle,
      ol: key === 'ruler' ? tools.ruler.length : tools.compass.radius,
      pivotX,
      pivotY,
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    const { dx, dy } = getWorldDelta(e, d);

    if (d.mode === 'move') {
      update(d.key, { x: d.ox + dx, y: d.oy + dy });
      return;
    }

    const { wx, wy } = getParentWorldPos(e, e.currentTarget as HTMLElement);

    if (d.mode === 'rotate') {
      const deg = (Math.atan2(wy - d.pivotY, wx - d.pivotX) * 180) / Math.PI;
      update(d.key, { angle: snapAngle(deg, e.shiftKey, 15) });
      return;
    }

    if (d.mode === 'resize' && d.key === 'ruler') {
      const rad = (tools.ruler.angle * Math.PI) / 180;
      const proj = (wx - tools.ruler.x) * Math.cos(rad) + (wy - tools.ruler.y) * Math.sin(rad);
      update('ruler', { length: Math.max(220, Math.min(1150, proj)) });
      return;
    }

    if (d.mode === 'arm' && d.key === 'protractor') {
      const baseRad = (tools.protractor.angle * Math.PI) / 180;
      const raw = (Math.atan2(wy - tools.protractor.y, wx - tools.protractor.x) * 180) / Math.PI;
      const rel = ((raw - (baseRad * 180) / Math.PI) % 360 + 360) % 360;
      // Top semicircle maps 180 (left) -> 0 (right)
      const deg = rel > 180 ? (rel < 270 ? 180 : 0) : rel;
      const clamped = Math.max(0, Math.min(180, Math.round(180 - deg)));
      setMeasureDeg(e.shiftKey ? clamped : Math.round(clamped / 5) * 5);
      return;
    }

    if (d.mode === 'compass-radius') {
      const r = Math.hypot(wx - tools.compass.x, wy - tools.compass.y);
      const ang = (Math.atan2(wy - tools.compass.y, wx - tools.compass.x) * 180) / Math.PI;
      update('compass', { radius: Math.max(32, Math.min(340, r)), angle: ang });
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const drawRulerLine = () => {
    const r = tools.ruler;
    const rad = (r.angle * Math.PI) / 180;
    const x2 = r.x + Math.cos(rad) * r.length;
    const y2 = r.y + Math.sin(rad) * r.length;
    addObject({
      id: uid('shape'),
      type: 'shape',
      shapeType: 'segment',
      layerId: activeLayerId,
      x: r.x,
      y: r.y,
      x2,
      y2,
      width: x2 - r.x,
      height: y2 - r.y,
      rotation: 0,
      opacity: 1,
      strokeColor: penColor,
      fillColor: 'transparent',
      strokeWidth: 2.5,
      showMeasurements: true,
      timestamp: Date.now(),
    });
    pushToast('Đã kẻ đoạn thẳng theo mép thước!', 'success');
  };

  const stampCompassCircle = () => {
    const c = tools.compass;
    addObject({
      id: uid('shape'),
      type: 'shape',
      shapeType: 'circle',
      layerId: activeLayerId,
      x: c.x - c.radius,
      y: c.y - c.radius,
      width: c.radius * 2,
      height: c.radius * 2,
      rotation: 0,
      opacity: 1,
      strokeColor: penColor,
      fillColor: 'transparent',
      strokeWidth: 2.5,
      showMeasurements: true,
      timestamp: Date.now(),
    });
    pushToast(`Đã vẽ đường tròn r = ${(c.radius / PX_PER_CM).toFixed(1)} cm`, 'success');
  };

  const stampProtractorAngle = () => {
    const p = tools.protractor;
    const len = p.radius + 32;
    const baseRad = (p.angle * Math.PI) / 180;
    const rayRad = baseRad - (measureDeg * Math.PI) / 180;
    addObject({
      id: uid('shape'),
      type: 'shape',
      shapeType: 'segment',
      layerId: activeLayerId,
      x: p.x,
      y: p.y,
      x2: p.x + Math.cos(baseRad) * len,
      y2: p.y + Math.sin(baseRad) * len,
      width: Math.cos(baseRad) * len,
      height: Math.sin(baseRad) * len,
      rotation: 0,
      opacity: 1,
      strokeColor: penColor,
      fillColor: 'transparent',
      strokeWidth: 2.2,
      timestamp: Date.now(),
    });
    addObject({
      id: uid('shape'),
      type: 'shape',
      shapeType: 'segment',
      layerId: activeLayerId,
      x: p.x,
      y: p.y,
      x2: p.x + Math.cos(rayRad) * len,
      y2: p.y + Math.sin(rayRad) * len,
      width: Math.cos(rayRad) * len,
      height: Math.sin(rayRad) * len,
      rotation: 0,
      opacity: 1,
      strokeColor: penColor,
      fillColor: 'transparent',
      strokeWidth: 2.2,
      timestamp: Date.now(),
    });
    addObject({
      id: uid('txt'),
      type: 'text',
      layerId: activeLayerId,
      x: p.x + Math.cos(baseRad - (measureDeg * Math.PI) / 360) * 54 - 12,
      y: p.y + Math.sin(baseRad - (measureDeg * Math.PI) / 360) * 54 - 12,
      width: 52,
      height: 24,
      rotation: 0,
      opacity: 1,
      text: `${measureDeg}°`,
      color: penColor,
      fontSize: 16,
      fontWeight: 'bold',
      timestamp: Date.now(),
    });
    pushToast(`Đã vẽ góc ${measureDeg}° lên bảng!`, 'success');
  };

  // Precompute ruler mm ticks
  const rulerCmCount = Math.floor(tools.ruler.length / PX_PER_CM);
  const rulerTicks: React.ReactNode[] = [];
  for (let mm = 0; mm <= rulerCmCount * 10; mm++) {
    const x = (mm / 10) * PX_PER_CM;
    const isCm = mm % 10 === 0;
    const isHalf = mm % 5 === 0 && !isCm;
    const h = isCm ? 18 : isHalf ? 12 : 7;
    rulerTicks.push(
      <g key={mm}>
        <line x1={x} y1={0} x2={x} y2={h} stroke="#1e293b" strokeWidth={isCm ? 1.3 : 0.75} opacity={isCm ? 0.95 : 0.7} />
        {isCm && (
          <text x={x} y={32} textAnchor="middle" fontSize="11" fontWeight="600" fill="#0f172a" fontFamily="ui-monospace, monospace">
            {mm / 10}
          </text>
        )}
      </g>
    );
  }

  return (
    <>
      {/* ============ REALISTIC TRANSLUCENT ACRYLIC RULER ============ */}
      {tools.ruler.visible && (
        <div
          style={{
            left: tools.ruler.x,
            top: tools.ruler.y,
            width: tools.ruler.length,
            transform: `rotate(${tools.ruler.angle}deg)`,
            transformOrigin: '0px 0px',
          }}
          onPointerDown={(e) => startDrag(e, 'ruler', 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          className="absolute z-20 h-[68px] cursor-move select-none"
        >
          {/* Frosted glass acrylic body with beveled edge */}
          <div
            className="relative h-full w-full rounded-b-lg border border-slate-400/70 border-t-2 border-t-sky-500/80 shadow-[0_8px_24px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)]"
            style={{
              background: 'linear-gradient(180deg, rgba(255,255,255,0.82) 0%, rgba(241,245,249,0.68) 45%, rgba(226,232,240,0.62) 100%)',
              backdropFilter: 'blur(3px)',
            }}
          >
            <svg width={tools.ruler.length} height={68} className="pointer-events-none block overflow-visible">
              {rulerTicks}
              <line x1={0} y1={0} x2={tools.ruler.length} y2={0} stroke="#0284c7" strokeWidth={2} opacity={0.45} />
              <text x={tools.ruler.length - 48} y={58} fontSize="10" fontWeight="600" fill="#64748b" fontFamily="sans-serif">cm</text>
            </svg>

            {/* Compact bottom quick action bar inside ruler */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-1.5 left-3 flex items-center gap-1"
            >
              <span className="rounded bg-slate-900/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                {Math.round(tools.ruler.angle)}°
              </span>
              {[0, 45, 90].map((ang) => (
                <button
                  key={ang}
                  type="button"
                  onClick={() => update('ruler', { angle: ang })}
                  className="rounded border border-slate-300/90 bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                >
                  {ang}°
                </button>
              ))}
              <button
                type="button"
                onClick={drawRulerLine}
                className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-700"
              >
                Kẻ đường
              </button>
              <button
                type="button"
                title="Đóng thước"
                onClick={() => update('ruler', { visible: false })}
                className="rounded bg-white/90 border border-slate-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-red-50 hover:text-red-600"
              >
                ×
              </button>
            </div>

            {/* Polar Rotate Handle (smooth 360° with 15° snap) */}
            <div
              onPointerDown={(e) => startDrag(e, 'ruler', 'rotate', tools.ruler.x, tools.ruler.y)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              title="Kéo để xoay thước (tự bắt 15°, giữ Shift để xoay 1°)"
              className="absolute -right-4 top-1/2 -translate-y-1/2 flex h-7 w-7 cursor-grab items-center justify-center rounded-full border-2 border-white bg-sky-600 text-xs font-bold text-white shadow-md hover:bg-sky-700 active:cursor-grabbing"
            >
              ↻
            </div>

            {/* Resize Length Handle */}
            <div
              onPointerDown={(e) => startDrag(e, 'ruler', 'resize', tools.ruler.x, tools.ruler.y)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              title="Kéo để đổi chiều dài thước"
              className="absolute right-0 bottom-0 flex h-5 w-5 cursor-ew-resize items-center justify-center rounded-tl bg-slate-700/80 text-[9px] text-white hover:bg-slate-900"
            >
              ↔
            </div>
          </div>
          {/* Origin pivot indicator */}
          <div className="pointer-events-none absolute -top-1.5 -left-1.5 h-3 w-3 rounded-full border-2 border-white bg-sky-600 shadow" />
        </div>
      )}

      {/* ============ REALISTIC FROSTED ACRYLIC PROTRACTOR ============ */}
      {tools.protractor.visible && (
        <div
          style={{
            left: tools.protractor.x - tools.protractor.radius - 16,
            top: tools.protractor.y - tools.protractor.radius - 16,
            width: (tools.protractor.radius + 16) * 2,
            height: tools.protractor.radius + 46,
            transform: `rotate(${tools.protractor.angle}deg)`,
            transformOrigin: `${tools.protractor.radius + 16}px ${tools.protractor.radius + 16}px`,
          }}
          onPointerDown={(e) => startDrag(e, 'protractor', 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          className="absolute z-20 cursor-move select-none"
        >
          {(() => {
            const R = tools.protractor.radius;
            const cx = R + 16;
            const cy = R + 16;
            const armRad = ((180 - measureDeg) * Math.PI) / 180;
            const ax = cx + (R - 2) * Math.cos(armRad);
            const ay = cy - (R - 2) * Math.sin(armRad);
            return (
              <svg width={cx * 2} height={cy + 30} className="overflow-visible drop-shadow-[0_10px_22px_rgba(15,23,42,0.18)]">
                {/* Outer translucent glass semicircle with inner cutout */}
                <path
                  d={`M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy} L ${cx + R} ${cy + 16} L ${cx - R} ${cy + 16} Z M ${cx - R * 0.42} ${cy - 4} A ${R * 0.42} ${R * 0.42} 0 0 1 ${cx + R * 0.42} ${cy - 4} Z`}
                  fill="rgba(240,249,255,0.74)"
                  fillRule="evenodd"
                  stroke="rgba(14,116,144,0.65)"
                  strokeWidth="1.5"
                />
                {/* Degree ticks 0..180 */}
                {Array.from({ length: 181 }).map((_, deg) => {
                  const rad = ((180 - deg) * Math.PI) / 180;
                  const isMajor = deg % 10 === 0;
                  const isMid = deg % 5 === 0 && !isMajor;
                  const inner = isMajor ? R - 16 : isMid ? R - 10 : R - 6;
                  const x1 = cx + inner * Math.cos(rad);
                  const y1 = cy - inner * Math.sin(rad);
                  const x2 = cx + R * Math.cos(rad);
                  const y2 = cy - R * Math.sin(rad);
                  return (
                    <g key={deg}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={isMajor ? '#0f172a' : '#334155'}
                        strokeWidth={isMajor ? 1.25 : 0.6}
                        opacity={isMajor ? 0.95 : 0.6}
                      />
                      {isMajor && (
                        <text
                          x={cx + (R - 27) * Math.cos(rad)}
                          y={cy - (R - 27) * Math.sin(rad) + 3.5}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="600"
                          fill="#0c4a6e"
                          fontFamily="ui-monospace, monospace"
                        >
                          {deg}
                        </text>
                      )}
                    </g>
                  );
                })}
                {/* Baseline + center crosshair */}
                <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} stroke="#0284c7" strokeWidth="1.2" opacity={0.6} />
                <circle cx={cx} cy={cy} r={4.5} fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
                {/* Active angle measurement arm */}
                <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="#dc2626" strokeWidth="2" strokeDasharray="5 3" />
                <circle
                  cx={ax}
                  cy={ay}
                  r={8}
                  fill="#dc2626"
                  stroke="#ffffff"
                  strokeWidth="2"
                  className="cursor-pointer pointer-events-auto"
                  onPointerDown={(e) => startDrag(e, 'protractor', 'arm', tools.protractor.x, tools.protractor.y)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                />
              </svg>
            );
          })()}

          {/* Bottom compact controls */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full border border-sky-300 bg-white/95 px-2 py-0.5 shadow-sm whitespace-nowrap"
          >
            <span className="font-mono text-[10px] font-bold text-red-600">{measureDeg}°</span>
            <button type="button" onClick={stampProtractorAngle} className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-700">
              Vẽ góc
            </button>
            <button
              type="button"
              onClick={() => update('protractor', { visible: false })}
              className="rounded px-1 text-[11px] font-bold text-slate-500 hover:text-red-600"
            >
              ×
            </button>
          </div>

          {/* Rotate Handle */}
          <div
            onPointerDown={(e) => startDrag(e, 'protractor', 'rotate', tools.protractor.x, tools.protractor.y)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            title="Xoay thước đo độ"
            className="absolute right-0 bottom-5 flex h-7 w-7 cursor-grab items-center justify-center rounded-full border-2 border-white bg-sky-600 text-xs font-bold text-white shadow-md"
          >
            ↻
          </div>
        </div>
      )}

      {/* ============ REALISTIC FROSTED SET SQUARE ============ */}
      {tools.setSquare.visible && (
        <div
          style={{
            left: tools.setSquare.x,
            top: tools.setSquare.y,
            width: 240,
            height: 240,
            transform: `rotate(${tools.setSquare.angle}deg)`,
            transformOrigin: '10px 230px',
          }}
          onPointerDown={(e) => startDrag(e, 'setSquare', 'move')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          className="absolute z-20 cursor-move select-none"
        >
          {(() => {
            const is45 = tools.setSquare.variant === '45';
            const topX = is45 ? 230 : 145;
            return (
              <svg viewBox="0 0 240 240" className="h-full w-full drop-shadow-[0_8px_18px_rgba(15,23,42,0.16)]">
                <path
                  d={`M 10 230 L ${topX} 230 L 10 10 Z M 40 200 L ${is45 ? 160 : 98} 200 L 40 ${is45 ? 80 : 100} Z`}
                  fill="rgba(236,253,245,0.74)"
                  fillRule="evenodd"
                  stroke="rgba(5,150,105,0.75)"
                  strokeWidth="1.6"
                />
                {/* Vertical & Horizontal cm ticks */}
                {Array.from({ length: 6 }).map((_, i) => (
                  <g key={i}>
                    <line x1={10} y1={230 - i * PX_PER_CM} x2={22} y2={230 - i * PX_PER_CM} stroke="#065f46" strokeWidth="1.2" />
                    {i * PX_PER_CM < topX - 16 && (
                      <line x1={10 + i * PX_PER_CM} y1={230} x2={10 + i * PX_PER_CM} y2={218} stroke="#065f46" strokeWidth="1.2" />
                    )}
                  </g>
                ))}
                <rect x="10" y="216" width="14" height="14" fill="none" stroke="#059669" strokeWidth="1.4" />
                <text x="48" y="192" fontSize="10.5" fontWeight="700" fill="#065f46">
                  {is45 ? '45°-45°-90°' : '30°-60°-90°'}
                </text>
              </svg>
            );
          })()}

          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-14 flex items-center gap-1 rounded bg-white/95 border border-emerald-200 px-1.5 py-0.5 shadow-sm"
          >
            <button
              type="button"
              onClick={() => update('setSquare', { variant: tools.setSquare.variant === '45' ? '30-60' : '45' })}
              className="text-[10px] font-semibold text-emerald-700 hover:underline"
            >
              Đổi loại
            </button>
            <button
              type="button"
              onClick={() => update('setSquare', { visible: false })}
              className="text-[11px] font-bold text-slate-500 hover:text-red-600 pl-1"
            >
              ×
            </button>
          </div>

          <div
            onPointerDown={(e) => startDrag(e, 'setSquare', 'rotate', tools.setSquare.x + 10, tools.setSquare.y + 230)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            title="Xoay Ê-ke"
            className="absolute -left-2 -top-2 flex h-7 w-7 cursor-grab items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-xs font-bold text-white shadow-md"
          >
            ↻
          </div>
        </div>
      )}

      {/* ============ REALISTIC METALLIC DRAFTING COMPASS ============ */}
      {tools.compass.visible && (
        <div
          style={{ left: tools.compass.x, top: tools.compass.y }}
          className="absolute z-20 select-none"
        >
          {(() => {
            const R = tools.compass.radius;
            const rad = (tools.compass.angle * Math.PI) / 180;
            const tipX = Math.cos(rad) * R;
            const tipY = Math.sin(rad) * R;
            const apexX = tipX * 0.5 - Math.sin(rad) * Math.max(70, R * 0.72);
            const apexY = tipY * 0.5 - Math.cos(rad) * -Math.max(70, R * 0.72) * -1;
            const midY = -Math.max(96, R * 0.85);
            const ax = tipX * 0.5;
            const ay = tipY * 0.5 + midY;
            return (
              <>
                {/* Preview circle */}
                <div
                  style={{ width: R * 2, height: R * 2, transform: `translate(${-R}px, ${-R}px)` }}
                  className="pointer-events-none absolute rounded-full border-2 border-dashed border-violet-500/75"
                />
                {/* Metallic 2-leg SVG */}
                <svg
                  className="pointer-events-none absolute overflow-visible drop-shadow"
                  style={{ left: 0, top: 0 }}
                  width="1"
                  height="1"
                >
                  {/* Radius line */}
                  <line x1={0} y1={0} x2={tipX} y2={tipY} stroke="#7c3aed" strokeWidth="1.2" strokeDasharray="4 3" opacity={0.7} />
                  {/* Compass hinge head */}
                  <line x1={ax} y1={ay} x2={ax} y2={ay - 22} stroke="#475569" strokeWidth="5" strokeLinecap="round" />
                  {/* Left needle leg */}
                  <line x1={ax} y1={ay} x2={0} y2={0} stroke="#64748b" strokeWidth="5" strokeLinecap="round" />
                  <line x1={ax} y1={ay} x2={0} y2={0} stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
                  {/* Right pencil leg */}
                  <line x1={ax} y1={ay} x2={tipX} y2={tipY} stroke="#64748b" strokeWidth="5" strokeLinecap="round" />
                  <line x1={ax} y1={ay} x2={tipX} y2={tipY} stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
                  <circle cx={ax} cy={ay} r={6} fill="#334155" stroke="#e2e8f0" strokeWidth="1.5" />
                  {/* Label */}
                  <text x={tipX * 0.5} y={tipY * 0.5 - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill="#6d28d9" fontFamily="ui-monospace, monospace">
                    r = {(R / PX_PER_CM).toFixed(1)} cm
                  </text>
                </svg>

                {/* Draggable center needle */}
                <div
                  onPointerDown={(e) => startDrag(e, 'compass', 'move')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  title="Kéo tâm Compa để di chuyển"
                  className="absolute -left-2.5 -top-2.5 h-5 w-5 cursor-move rounded-full border-2 border-white bg-slate-800 shadow-md"
                />

                {/* Draggable pencil tip (sets radius & rotation directly!) */}
                <div
                  style={{ left: tipX - 10, top: tipY - 10 }}
                  onPointerDown={(e) => startDrag(e, 'compass', 'compass-radius')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  title="Kéo đầu bút để đổi bán kính & quay Compa"
                  className="absolute flex h-5 w-5 cursor-grab items-center justify-center rounded-full border-2 border-white bg-violet-600 text-[9px] text-white shadow-md hover:scale-110"
                >
                  ✎
                </div>

                {/* Compact action bar */}
                <div
                  style={{ left: ax - 64, top: ay - 54 }}
                  className="absolute flex items-center gap-1 rounded-full border border-violet-200 bg-white/95 px-2 py-0.5 shadow-sm whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={stampCompassCircle}
                    className="rounded bg-violet-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-violet-700"
                  >
                    Vẽ tròn
                  </button>
                  <button
                    type="button"
                    onClick={() => update('compass', { visible: false })}
                    className="rounded px-1 text-[11px] font-bold text-slate-500 hover:text-red-600"
                  >
                    ×
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      )}
    </>
  );
};
