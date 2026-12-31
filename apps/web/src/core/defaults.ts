import type {
  AppSettings,
  FloatingWindowState,
  GeometryToolState,
  Layer,
  Lesson,
  Page,
  PaperConfig,
  PaperType,
  PenPreset,
  StudioId,
  WorkspaceLayout,
} from './types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const PAPER_PRESETS: Record<PaperType, { label: string; config: PaperConfig }> = {
  whiteboard: {
    label: 'Bảng trắng',
    config: { type: 'whiteboard', bgColor: '#ffffff', lineColor: '#e2e8f0', lineWidth: 1, spacing: 28, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  blackboard: {
    label: 'Bảng đen',
    config: { type: 'blackboard', bgColor: '#1e2428', lineColor: '#334155', lineWidth: 1, spacing: 32, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  greenboard: {
    label: 'Bảng xanh',
    config: { type: 'greenboard', bgColor: '#1d4738', lineColor: '#2d634f', lineWidth: 1, spacing: 32, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  blank: {
    label: 'Giấy trắng',
    config: { type: 'blank', bgColor: '#ffffff', lineColor: '#cbd5e1', lineWidth: 1, spacing: 28, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  ruled: {
    label: 'Kẻ ngang',
    config: { type: 'ruled', bgColor: '#fffdf9', lineColor: '#cbd5e1', lineWidth: 1, spacing: 32, margin: 56, orientation: 'portrait', pageSize: 'A4' },
  },
  'wide-ruled': {
    label: 'Kẻ rộng',
    config: { type: 'wide-ruled', bgColor: '#fffdf9', lineColor: '#cbd5e1', lineWidth: 1, spacing: 46, margin: 56, orientation: 'portrait', pageSize: 'A4' },
  },
  grid: {
    label: 'Ô vuông',
    config: { type: 'grid', bgColor: '#ffffff', lineColor: '#dbeafe', lineWidth: 1, spacing: 28, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  'dot-grid': {
    label: 'Lưới chấm',
    config: { type: 'dot-grid', bgColor: '#ffffff', lineColor: '#94a3b8', lineWidth: 1.5, spacing: 28, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  graph: {
    label: 'Giấy đồ thị',
    config: { type: 'graph', bgColor: '#f8fafc', lineColor: '#93c5fd', lineWidth: 0.8, spacing: 24, margin: 32, orientation: 'portrait', pageSize: 'A4' },
  },
  isometric: {
    label: 'Đẳng cự 3D',
    config: { type: 'isometric', bgColor: '#ffffff', lineColor: '#cbd5e1', lineWidth: 0.9, spacing: 32, margin: 32, orientation: 'portrait', pageSize: 'A4' },
  },
  coordinate: {
    label: 'Hệ trục Oxy',
    config: { type: 'coordinate', bgColor: '#ffffff', lineColor: '#e2e8f0', lineWidth: 1, spacing: 40, margin: 32, orientation: 'portrait', pageSize: 'A4' },
  },
  music: {
    label: 'Khuông nhạc',
    config: { type: 'music', bgColor: '#fffdf7', lineColor: '#64748b', lineWidth: 1, spacing: 14, margin: 56, orientation: 'portrait', pageSize: 'A4' },
  },
  cornell: {
    label: 'Ghi chú Cornell',
    config: { type: 'cornell', bgColor: '#fffdf9', lineColor: '#cbd5e1', lineWidth: 1, spacing: 30, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  engineering: {
    label: 'Kỹ thuật',
    config: { type: 'engineering', bgColor: '#f0fdf4', lineColor: '#86efac', lineWidth: 0.8, spacing: 20, margin: 40, orientation: 'portrait', pageSize: 'A4' },
  },
  chemistry: {
    label: 'Hóa học (Lục giác)',
    config: { type: 'chemistry', bgColor: '#ffffff', lineColor: '#cbd5e1', lineWidth: 1, spacing: 28, margin: 36, orientation: 'portrait', pageSize: 'A4' },
  },
  exam: {
    label: 'Giấy thi / Chữa đề',
    config: { type: 'exam', bgColor: '#ffffff', lineColor: '#94a3b8', lineWidth: 1, spacing: 32, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
  worksheet: {
    label: 'Phiếu bài tập',
    config: { type: 'worksheet', bgColor: '#ffffff', lineColor: '#cbd5e1', lineWidth: 1, spacing: 32, margin: 48, orientation: 'portrait', pageSize: 'A4' },
  },
};

export const PORTRAIT_SIZE = { width: 840, height: 1188 };
export const LANDSCAPE_SIZE = { width: 1188, height: 840 };

export const DEFAULT_PEN_PRESETS: PenPreset[] = [
  { id: 'preset-blue', name: 'Bút xanh', penType: 'ballpoint', color: '#1d4ed8', width: 2.5, opacity: 1, smoothing: 0.5, stabilization: 0.25 },
  { id: 'preset-black', name: 'Bút đen', penType: 'fountain', color: '#0f172a', width: 3, opacity: 1, smoothing: 0.6, stabilization: 0.3 },
  { id: 'preset-red', name: 'Bút đỏ chấm', penType: 'gel', color: '#dc2626', width: 2.5, opacity: 1, smoothing: 0.5, stabilization: 0.25 },
  { id: 'preset-yellow-hl', name: 'Dạ quang vàng', penType: 'highlighter', color: '#facc15', width: 20, opacity: 0.38, smoothing: 0.6, stabilization: 0.3 },
  { id: 'preset-chalk', name: 'Phấn trắng', penType: 'chalk', color: '#f8fafc', width: 6, opacity: 0.9, smoothing: 0.35, stabilization: 0.15 },
  { id: 'preset-laser', name: 'Laser đỏ', penType: 'laser', color: '#ef4444', width: 5, opacity: 1, smoothing: 0.5, stabilization: 0.1 },
];

export const DEFAULT_COLORS = [
  '#0f172a',
  '#1d4ed8',
  '#dc2626',
  '#16a34a',
  '#ea580c',
  '#7c3aed',
  '#0891b2',
  '#eab308',
  '#f8fafc',
];

export function createDefaultLayers(): Layer[] {
  return [
    { id: 'layer-bg', name: 'Nền / Tài liệu', kind: 'background', visible: true, locked: false, opacity: 1 },
    { id: 'layer-content', name: 'Nội dung chính', kind: 'content', visible: true, locked: false, opacity: 1 },
    { id: 'layer-fg', name: 'Chú thích trên', kind: 'foreground', visible: true, locked: false, opacity: 1 },
  ];
}

export function createBlankPage(
  index = 1,
  paperType: PaperType = 'ruled',
  orientation: 'portrait' | 'landscape' = 'portrait'
): Page {
  const dims = orientation === 'portrait' ? PORTRAIT_SIZE : LANDSCAPE_SIZE;
  return {
    id: uid('page'),
    title: `Trang ${index}`,
    order: index - 1,
    width: dims.width,
    height: dims.height,
    infinite: false,
    paper: { ...PAPER_PRESETS[paperType].config, orientation },
    layers: createDefaultLayers(),
    strokes: [],
    objects: [],
    notes: '',
  };
}

export const LONG_NOTE_WIDTH = 920;
export const LONG_NOTE_INITIAL_HEIGHT = 2200;
export const LONG_NOTE_MAX_HEIGHT = 14000;

export function createDefaultLesson(title = 'Bài giảng mới', paperType: PaperType = 'ruled'): Lesson {
  const firstPage = createBlankPage(1, paperType, 'portrait');
  return {
    id: uid('lesson'),
    title,
    folder: 'Chung',
    tags: [],
    favorite: false,
    archived: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    notes: '',
    pages: [firstPage],
    activePageId: firstPage.id,
    mode: 'paged',
  };
}

export function createLongNoteLesson(title = 'Note dài mới', paperType: PaperType = 'ruled'): Lesson {
  const firstPage = createBlankPage(1, paperType, 'portrait');
  firstPage.width = LONG_NOTE_WIDTH;
  firstPage.height = LONG_NOTE_INITIAL_HEIGHT;
  firstPage.infinite = true;
  firstPage.title = 'Trang liền mạch';
  return {
    id: uid('lesson'),
    title,
    folder: 'Note dài',
    tags: ['long-note'],
    favorite: false,
    archived: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    notes: '',
    pages: [firstPage],
    activePageId: firstPage.id,
    mode: 'long-note',
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  language: 'vi',
  autoSaveIntervalSec: 3,
  palmRejection: true,
  touchToDraw: true,
  defaultSmoothing: 0.55,
  defaultStabilization: 0.25,
  snapToGrid: false,
  showGuides: true,
  gridSize: 28,
  showFPS: false,
  maxHistorySteps: 80,
  defaultExportScale: 2,
  watermarkText: '',
  reducedMotion: false,
  highContrast: false,
  canvasMode: 'paged',
};

export const DEFAULT_WORKSPACE: WorkspaceLayout = {
  showTopToolbar: true,
  showLeftSidebar: typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
  showRightPanel: false,
  showStatusBar: false,
  toolbarDocked: true,
  toolbarFloatingPos: { x: 120, y: 12 },
  splitCanvas: false,
  focusMode: false,
};

export const DEFAULT_GEOMETRY_TOOLS: GeometryToolState = {
  ruler: { visible: false, x: 240, y: 310, angle: 0, length: 580 },
  protractor: { visible: false, x: 520, y: 410, angle: 0, radius: 155 },
  compass: { visible: false, x: 460, y: 430, radius: 115, angle: -25 },
  setSquare: { visible: false, x: 640, y: 360, angle: 0, variant: '45' },
};

const STUDIO_META: Record<StudioId, { title: string; width: number; height: number }> = {
  paper: { title: 'Paper Studio — Mẫu giấy', width: 420, height: 540 },
  shapes: { title: 'Shape Studio — Hình học 2D', width: 380, height: 520 },
  'geometry-tools': { title: 'Dụng cụ hình học', width: 320, height: 340 },
  'geometry-3d': { title: 'Hình học 3D (WebGL)', width: 720, height: 560 },
  math: { title: 'Math Studio — Công thức LaTeX', width: 640, height: 520 },
  graph: { title: 'Graph Engine — Đồ thị & Khảo sát', width: 780, height: 590 },
  calculator: { title: 'DYNSK fx-880', width: 356, height: 648 },
  physics: { title: 'Phòng thí nghiệm Vật Lý', width: 760, height: 560 },
  chemistry: { title: 'Phòng thí nghiệm Hóa Học', width: 820, height: 580 },
  biology: { title: 'Phòng thí nghiệm Sinh Học', width: 780, height: 560 },
  document: { title: 'Document Studio — PDF / DOCX / PPTX', width: 680, height: 540 },
  'teaching-tools': { title: 'Công cụ trợ giảng', width: 460, height: 560 },
  presentation: { title: 'Chế độ trình chiếu', width: 520, height: 420 },
  media: { title: 'Media Studio — Thư viện tài nguyên', width: 620, height: 500 },
  lessons: { title: 'Quản lý bài giảng', width: 740, height: 540 },
  export: { title: 'Export Studio — Xuất file', width: 500, height: 520 },
  recording: { title: 'Recording Studio — Ghi hình & Replay', width: 560, height: 480 },
  settings: { title: 'Cài đặt hệ thống', width: 680, height: 540 },
};

export function createInitialFloatingWindows(): Record<StudioId, FloatingWindowState> {
  const result = {} as Record<StudioId, FloatingWindowState>;
  const ids = Object.keys(STUDIO_META) as StudioId[];
  ids.forEach((id, i) => {
    const meta = STUDIO_META[id];
    result[id] = {
      id,
      title: meta.title,
      open: false,
      x: Math.max(24, 60 + (i % 5) * 90),
      y: Math.max(52, 56 + (i % 4) * 34),
      width: meta.width,
      height: meta.height,
      minimized: false,
      maximized: false,
      pinned: false,
      zIndex: 40 + i,
    };
  });
  return result;
}
