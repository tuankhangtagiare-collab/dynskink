import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Camera, Download, RotateCcw } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';

type SolidKind =
  | 'cube'
  | 'cuboid'
  | 'pyramid'
  | 'tetrahedron'
  | 'prism'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'truncated-cone'
  | 'truncated-pyramid'
  | 'oxyz';

const SOLIDS: { id: SolidKind; label: string }[] = [
  { id: 'cube', label: 'Hình lập phương' },
  { id: 'cuboid', label: 'Hình hộp chữ nhật' },
  { id: 'pyramid', label: 'Hình chóp tứ giác đều' },
  { id: 'tetrahedron', label: 'Tứ diện đều' },
  { id: 'prism', label: 'Lăng trụ tam giác' },
  { id: 'cylinder', label: 'Hình trụ' },
  { id: 'cone', label: 'Hình nón' },
  { id: 'sphere', label: 'Hình cầu' },
  { id: 'truncated-cone', label: 'Hình nón cụt' },
  { id: 'truncated-pyramid', label: 'Hình chóp cụt' },
  { id: 'oxyz', label: 'Hệ trục Oxyz + Vectơ' },
];

export const Geometry3DStudio: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const rotRef = useRef({ x: 0.45, y: 0.65, dist: 5.2 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  const [solid, setSolid] = useState<SolidKind>('pyramid');
  const [sizeA, setSizeA] = useState(2.2);
  const [heightH, setHeightH] = useState(2.6);
  const [opacity, setOpacity] = useState(0.55);
  const [faceColor, setFaceColor] = useState('#3b82f6');
  const [edgeColor, setEdgeColor] = useState('#0f172a');
  const [showAxes, setShowAxes] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [sliceY, setSliceY] = useState(2.5);
  const [showSlice, setShowSlice] = useState(false);

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  // Initialize WebGL renderer once & dispose strictly on unmount
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const width = el.clientWidth || 480;
    const height = el.clientHeight || 400;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f8fafc');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const amb = new THREE.AmbientLight(0xffffff, 0.8);
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(5, 8, 6);
    scene.add(amb, dir);

    const group = new THREE.Group();
    scene.add(group);
    meshGroupRef.current = group;

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth || 480;
      const h = el.clientHeight || 400;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    let rafId = 0;
    const renderLoop = () => {
      const { x, y, dist } = rotRef.current;
      camera.position.set(
        dist * Math.cos(x) * Math.sin(y),
        dist * Math.sin(x),
        dist * Math.cos(x) * Math.cos(y)
      );
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Rebuild geometry when parameters change
  useEffect(() => {
    const group = meshGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      const child = group.children.pop()!;
      if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
      const mat = (child as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    }

    const clipPlanes = showSlice ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), sliceY)] : [];
    const faceMat = new THREE.MeshPhongMaterial({
      color: new THREE.Color(faceColor),
      transparent: opacity < 1,
      opacity,
      side: THREE.DoubleSide,
      wireframe,
      clippingPlanes: clipPlanes,
      depthWrite: opacity >= 0.95,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color(edgeColor) });

    const addGeom = (geom: THREE.BufferGeometry) => {
      const mesh = new THREE.Mesh(geom, faceMat);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geom), edgeMat);
      group.add(mesh, edges);
    };

    if (showAxes || solid === 'oxyz') {
      const axes = new THREE.AxesHelper(3.1);
      group.add(axes);
    }

    const r = sizeA / 2;
    switch (solid) {
      case 'cube':
        addGeom(new THREE.BoxGeometry(sizeA, sizeA, sizeA));
        break;
      case 'cuboid':
        addGeom(new THREE.BoxGeometry(sizeA * 1.25, heightH, sizeA * 0.85));
        break;
      case 'pyramid':
        addGeom(new THREE.ConeGeometry(r * 1.2, heightH, 4));
        break;
      case 'tetrahedron':
        addGeom(new THREE.TetrahedronGeometry(r * 1.3));
        break;
      case 'prism':
        addGeom(new THREE.CylinderGeometry(r, r, heightH, 3));
        break;
      case 'cylinder':
        addGeom(new THREE.CylinderGeometry(r, r, heightH, 32));
        break;
      case 'cone':
        addGeom(new THREE.ConeGeometry(r, heightH, 32));
        break;
      case 'sphere':
        addGeom(new THREE.SphereGeometry(r * 1.1, 32, 20));
        break;
      case 'truncated-cone':
        addGeom(new THREE.CylinderGeometry(r * 0.55, r * 1.15, heightH, 32));
        break;
      case 'truncated-pyramid':
        addGeom(new THREE.CylinderGeometry(r * 0.55, r * 1.25, heightH, 4));
        break;
      case 'oxyz': {
        const arrow = new THREE.ArrowHelper(new THREE.Vector3(1.2, 1.8, 1.1).normalize(), new THREE.Vector3(0, 0, 0), 2.4, 0xdc2626);
        const planeGeom = new THREE.PlaneGeometry(3.2, 3.2);
        const planeMesh = new THREE.Mesh(planeGeom, faceMat);
        planeMesh.rotation.x = -Math.PI / 2;
        group.add(arrow, planeMesh);
        break;
      }
    }

    if (showSlice) {
      const sliceHelper = new THREE.PlaneHelper(new THREE.Plane(new THREE.Vector3(0, -1, 0), sliceY), 3.4, 0xef4444);
      group.add(sliceHelper);
    }
  }, [solid, sizeA, heightH, opacity, faceColor, edgeColor, showAxes, wireframe, showSlice, sliceY]);

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: rotRef.current.x, oy: rotRef.current.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    rotRef.current.y = dragRef.current.oy - (e.clientX - dragRef.current.sx) * 0.01;
    rotRef.current.x = Math.max(-1.4, Math.min(1.4, dragRef.current.ox + (e.clientY - dragRef.current.sy) * 0.01));
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    rotRef.current.dist = Math.max(2.2, Math.min(12, rotRef.current.dist + e.deltaY * 0.004));
  };

  const captureToCanvas = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const dataUrl = renderer.domElement.toDataURL('image/png');
    addObject({
      id: uid('img'),
      type: 'image',
      layerId: activeLayerId,
      x: 340,
      y: 160,
      width: 420,
      height: 340,
      rotation: 0,
      opacity: 1,
      src: dataUrl,
      alt: `Hình 3D: ${solid}`,
      timestamp: Date.now(),
    });
    pushToast('Đã chèn ảnh 3D lên bảng!', 'success');
  };

  const downloadPNG = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const a = document.createElement('a');
    a.href = renderer.domElement.toDataURL('image/png');
    a.download = `dynskink-3d-${solid}.png`;
    a.click();
  };

  return (
    <div className="flex h-full w-full text-xs">
      <div className="w-56 shrink-0 border-r border-slate-200 p-3 space-y-3 overflow-auto bg-slate-50">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Khối hình 3D</label>
          <select
            value={solid}
            onChange={(e) => setSolid(e.target.value as SolidKind)}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
          >
            {SOLIDS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>

        <label className="block">
          <div className="flex justify-between mb-0.5"><span>Cạnh / Đường kính</span><span className="font-mono">{sizeA.toFixed(1)}</span></div>
          <input type="range" min={0.8} max={4} step={0.1} value={sizeA} onChange={(e) => setSizeA(Number(e.target.value))} className="w-full" />
        </label>

        <label className="block">
          <div className="flex justify-between mb-0.5"><span>Chiều cao (h)</span><span className="font-mono">{heightH.toFixed(1)}</span></div>
          <input type="range" min={0.8} max={4.5} step={0.1} value={heightH} onChange={(e) => setHeightH(Number(e.target.value))} className="w-full" />
        </label>

        <label className="block">
          <div className="flex justify-between mb-0.5"><span>Độ trong suốt mặt</span><span className="font-mono">{Math.round(opacity * 100)}%</span></div>
          <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full" />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-slate-500">Màu mặt</span>
            <input type="color" value={faceColor} onChange={(e) => setFaceColor(e.target.value)} className="h-7 w-full rounded border" />
          </label>
          <label className="block">
            <span className="text-slate-500">Màu cạnh</span>
            <input type="color" value={edgeColor} onChange={(e) => setEdgeColor(e.target.value)} className="h-7 w-full rounded border" />
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} />
            Hiển thị trục Oxyz
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={wireframe} onChange={(e) => setWireframe(e.target.checked)} />
            Chế độ khung dây
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showSlice} onChange={(e) => setShowSlice(e.target.checked)} />
            Mặt phẳng cắt (Cross Section)
          </label>
          {showSlice && (
            <input type="range" min={-2} max={2} step={0.1} value={sliceY} onChange={(e) => setSliceY(Number(e.target.value))} className="w-full" />
          )}
        </div>

        <div className="pt-2 space-y-1.5 border-t border-slate-200">
          <button type="button" onClick={captureToCanvas} className="flex w-full items-center justify-center gap-1.5 rounded bg-blue-600 py-1.5 font-medium text-white hover:bg-blue-700">
            <Camera className="h-3.5 w-3.5" /> Chèn vào bảng
          </button>
          <div className="flex gap-1.5">
            <button type="button" onClick={downloadPNG} className="flex flex-1 items-center justify-center gap-1 rounded border border-slate-300 bg-white py-1.5 hover:bg-slate-100">
              <Download className="h-3.5 w-3.5" /> PNG
            </button>
            <button type="button" onClick={() => { rotRef.current = { x: 0.45, y: 0.65, dist: 5.2 }; }} className="flex items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 hover:bg-slate-100" title="Đặt lại góc nhìn">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={mountRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onWheel={onWheel}
        className="flex-1 cursor-grab active:cursor-grabbing bg-slate-50 relative"
      />
    </div>
  );
};
export default Geometry3DStudio;
