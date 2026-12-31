import { create } from 'zustand';
import type {
  ActiveTool,
  AppSettings,
  CanvasObject,
  CustomTemplate,
  EraserMode,
  FloatingWindowState,
  GeometryToolState,
  Layer,
  Lesson,
  Page,
  PaperConfig,
  PaperType,
  PenPreset,
  PenType,
  ShapeType,
  Stroke,
  StudioId,
  WorkspaceLayout,
} from './types';
import {
  DEFAULT_GEOMETRY_TOOLS,
  DEFAULT_PEN_PRESETS,
  DEFAULT_SETTINGS,
  DEFAULT_WORKSPACE,
  LANDSCAPE_SIZE,
  LONG_NOTE_MAX_HEIGHT,
  PAPER_PRESETS,
  PORTRAIT_SIZE,
  createBlankPage,
  createDefaultLesson,
  createInitialFloatingWindows,
  uid,
} from './defaults';
import {
  type HistorySnapshot,
  createHistory,
  pushHistory,
  undoHistory,
  redoHistory,
  canUndo,
  canRedo,
} from './history';
import { getDefaultShortcuts, type ShortcutAction } from '@/modules/shortcuts/registry';
import { computeStrokeBBox } from './spatialIndex';

export type BoardSnapshot = {
  strokes: Stroke[];
  objects: CanvasObject[];
};

type ClipboardData = {
  strokes: Stroke[];
  objects: CanvasObject[];
};

export type ToastMessage = {
  id: string;
  text: string;
  kind?: 'info' | 'success' | 'warning';
};

export type BoardStore = {
  // Data
  lesson: Lesson;
  lessonsList: Lesson[];
  customTemplates: CustomTemplate[];
  historyByPage: Record<string, HistorySnapshot<BoardSnapshot>>;
  clipboard: ClipboardData | null;

  // Tool & Drawing State
  activeTool: ActiveTool;
  activePenType: PenType;
  penColor: string;
  penWidth: number;
  penOpacity: number;
  penSmoothing: number;
  penStabilization: number;
  penPattern: 'hatch' | 'dots' | 'cross' | 'wave';
  penPresets: PenPreset[];
  eraserMode: EraserMode;
  eraserSize: number;
  activeShapeType: ShapeType;
  shapeFillColor: string;
  shapeStrokeWidth: number;
  shapeShowMeasurements: boolean;
  shapeLineStyle: 'solid' | 'dashed' | 'dotted';
  shapeAutoLabel: boolean;
  touchOnlyScroll: boolean;
  activeLayerId: string;

  // Selection & Camera
  selectedStrokeIds: string[];
  selectedObjectIds: string[];
  zoom: number;
  panX: number;
  panY: number;
  secondaryPageId: string | null;

  // Workspace, Floating Windows & Tools
  workspace: WorkspaceLayout;
  windows: Record<StudioId, FloatingWindowState>;
  nextZIndex: number;
  geometryTools: GeometryToolState;
  settings: AppSettings;
  shortcuts: Record<ShortcutAction, string>;

  // Curtain & Spotlight overlays
  curtainActive: boolean;
  curtainY: number; // 0..1 ratio from bottom
  spotlightActive: boolean;
  spotlightPos: { x: number; y: number; r: number };

  // Presentation & UI status
  presentationOpen: boolean;
  lastSavedAt: number | null;
  saveStatus: 'saved' | 'saving' | 'dirty';
  recoveryAvailable: Lesson | null;
  toasts: ToastMessage[];
  fps: number;
  activeCanvasRef: HTMLCanvasElement | null;
  scrollToPageRequest: { pageId: string; nonce: number } | null;
  viewMode: 'home' | 'editor';
  croppedSnippet: { dataUrl: string; width: number; height: number; x: number; y: number; pageId: string } | null;

  // Computed helper
  getActivePage: () => Page;

  // View Navigation & Crop
  openHome: () => void;
  openEditor: (lesson?: Lesson) => void;
  extendLongNotePage: (pageId: string, addPx?: number) => void;
  setCroppedSnippet: (snippet: { dataUrl: string; width: number; height: number; x: number; y: number; pageId: string } | null) => void;

  // Actions
  setActiveTool: (tool: ActiveTool) => void;
  setActivePenType: (pen: PenType) => void;
  setPenStyle: (partial: Partial<{ color: string; width: number; opacity: number; smoothing: number; stabilization: number; pattern: 'hatch' | 'dots' | 'cross' | 'wave' }>) => void;
  applyPenPreset: (preset: PenPreset) => void;
  saveCurrentAsPenPreset: (name: string) => void;
  setEraserMode: (mode: EraserMode) => void;
  setEraserSize: (size: number) => void;
  setActiveShapeType: (shape: ShapeType) => void;
  setShapeStyle: (partial: Partial<{ fillColor: string; strokeWidth: number; showMeasurements: boolean; lineStyle: 'solid' | 'dashed' | 'dotted'; autoLabel: boolean }>) => void;
  setTouchOnlyScroll: (val: boolean) => void;
  setActiveLayerId: (layerId: string) => void;

  // Camera
  setZoom: (zoom: number) => void;
  setPan: (x: number, y: number) => void;
  resetView: () => void;

  // Page Mutations
  commitStroke: (stroke: Stroke) => void;
  commitStrokesBatch: (updater: (strokes: Stroke[], objects: CanvasObject[]) => BoardSnapshot) => void;
  previewReplacePageData: (strokes: Stroke[], objects: CanvasObject[]) => void;
  commitEraseHistory: (before: BoardSnapshot) => void;
  addObject: (obj: CanvasObject) => void;
  updateObject: (id: string, partial: Partial<CanvasObject>) => void;
  updateSelectedTransform: (dx: number, dy: number) => void;
  deleteSelection: () => void;
  copySelection: () => void;
  pasteClipboard: () => void;
  duplicateSelection: () => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  toggleLockSelection: () => void;
  alignSelection: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  clearPage: () => void;
  setSelection: (strokeIds: string[], objectIds: string[]) => void;

  // Undo / Redo
  undo: () => void;
  redo: () => void;
  canUndoActive: () => boolean;
  canRedoActive: () => boolean;

  // Pages & Layers
  addPage: (paperType?: PaperType, title?: string, activate?: boolean) => Page;
  addPagesBulk: (pages: Page[]) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  renamePage: (pageId: string, title: string) => void;
  reorderPages: (fromIdx: number, toIdx: number) => void;
  setActivePage: (pageId: string) => void;
  requestScrollToPage: (pageId: string) => void;
  setSecondaryPage: (pageId: string | null) => void;
  updatePaper: (partial: Partial<PaperConfig>, applyAll?: boolean) => void;
  togglePageOrientation: (applyAll?: boolean) => void;
  applyPaperPreset: (type: PaperType, applyAll?: boolean) => void;
  setPageBackgroundImage: (pageId: string, dataUrl: string | undefined) => void;
  setPageNotes: (pageId: string, notes: string) => void;
  updateLayer: (layerId: string, partial: Partial<Layer>) => void;
  addLayer: (name: string) => void;

  // Lessons
  setLesson: (lesson: Lesson, markSaved?: boolean) => void;
  setLessonsList: (list: Lesson[]) => void;
  newLesson: (title?: string) => void;
  updateLessonMeta: (partial: Partial<Pick<Lesson, 'title' | 'folder' | 'tags' | 'favorite' | 'archived' | 'notes'>>) => void;
  setCustomTemplates: (list: CustomTemplate[]) => void;

  // Workspace & Floating Windows
  updateWorkspace: (partial: Partial<WorkspaceLayout>) => void;
  openWindow: (id: StudioId) => void;
  closeWindow: (id: StudioId) => void;
  toggleWindow: (id: StudioId) => void;
  focusWindow: (id: StudioId) => void;
  updateWindow: (id: StudioId, partial: Partial<FloatingWindowState>) => void;

  // Geometry Tools
  updateGeometryTool: <K extends keyof GeometryToolState>(key: K, partial: Partial<GeometryToolState[K]>) => void;

  // Overlays & Presentation
  setCurtain: (active: boolean, y?: number) => void;
  setSpotlight: (active: boolean, pos?: { x: number; y: number; r: number }) => void;
  setPresentationOpen: (open: boolean) => void;

  // Settings & Shortcuts
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetSettings: () => void;
  setShortcut: (action: ShortcutAction, combo: string) => void;
  resetShortcuts: () => void;

  // Storage status & Toasts
  setSaveStatus: (status: 'saved' | 'saving' | 'dirty', ts?: number) => void;
  setRecoveryAvailable: (lesson: Lesson | null) => void;
  pushToast: (text: string, kind?: ToastMessage['kind']) => void;
  dismissToast: (id: string) => void;
  setFps: (fps: number) => void;
  setActiveCanvasRef: (canvas: HTMLCanvasElement | null) => void;
};

function syncPageHistory(
  state: BoardStore,
  pageId: string,
  nextSnapshot: BoardSnapshot
): Partial<BoardStore> {
  const existing = state.historyByPage[pageId] ?? createHistory<BoardSnapshot>({ strokes: [], objects: [] }, state.settings.maxHistorySteps);
  const nextHist = pushHistory(existing, nextSnapshot);
  const pages = state.lesson.pages.map((p) =>
    p.id === pageId ? { ...p, strokes: nextSnapshot.strokes, objects: nextSnapshot.objects } : p
  );
  return {
    historyByPage: { ...state.historyByPage, [pageId]: nextHist },
    lesson: { ...state.lesson, pages, updatedAt: Date.now() },
    saveStatus: 'dirty',
  };
}

const initialLesson = createDefaultLesson('Bài giảng 1');

export const useBoardStore = create<BoardStore>((set, get) => ({
  lesson: initialLesson,
  lessonsList: [initialLesson],
  customTemplates: [],
  historyByPage: {
    [initialLesson.activePageId]: createHistory<BoardSnapshot>({ strokes: [], objects: [] }),
  },
  clipboard: null,

  activeTool: 'pen',
  activePenType: 'ballpoint',
  penColor: '#1d4ed8',
  penWidth: 2.5,
  penOpacity: 1,
  penSmoothing: 0.55,
  penStabilization: 0.25,
  penPattern: 'hatch',
  penPresets: DEFAULT_PEN_PRESETS,
  eraserMode: 'stroke',
  eraserSize: 22,
  activeShapeType: 'segment',
  shapeFillColor: 'transparent',
  shapeStrokeWidth: 2.5,
  shapeShowMeasurements: true,
  shapeLineStyle: 'solid',
  shapeAutoLabel: true,
  touchOnlyScroll: false,
  activeLayerId: 'layer-content',

  selectedStrokeIds: [],
  selectedObjectIds: [],
  zoom: 1,
  panX: 0,
  panY: 0,
  secondaryPageId: null,

  workspace: DEFAULT_WORKSPACE,
  windows: createInitialFloatingWindows(),
  nextZIndex: 60,
  geometryTools: DEFAULT_GEOMETRY_TOOLS,
  settings: DEFAULT_SETTINGS,
  shortcuts: getDefaultShortcuts(),

  curtainActive: false,
  curtainY: 0.55,
  spotlightActive: false,
  spotlightPos: { x: 800, y: 450, r: 150 },

  presentationOpen: false,
  lastSavedAt: null,
  saveStatus: 'saved',
  recoveryAvailable: null,
  toasts: [],
  fps: 60,
  activeCanvasRef: null,
  scrollToPageRequest: null,
  viewMode: 'home',
  croppedSnippet: null,

  getActivePage: () => {
    const { lesson } = get();
    return lesson.pages.find((p) => p.id === lesson.activePageId) ?? lesson.pages[0];
  },

  openHome: () => set({ viewMode: 'home', croppedSnippet: null, selectedStrokeIds: [], selectedObjectIds: [] }),

  openEditor: (targetLesson) => {
    if (targetLesson) {
      get().setLesson(targetLesson, true);
    }
    set({ viewMode: 'editor', zoom: 1, croppedSnippet: null });
  },

  extendLongNotePage: (pageId, addPx = 1000) =>
    set((state) => {
      const pages = state.lesson.pages.map((p) => {
        if (p.id !== pageId) return p;
        const nextH = Math.min(LONG_NOTE_MAX_HEIGHT, p.height + addPx);
        return nextH === p.height ? p : { ...p, height: nextH };
      });
      return { lesson: { ...state.lesson, pages, updatedAt: Date.now() }, saveStatus: 'dirty' };
    }),

  setCroppedSnippet: (croppedSnippet) => set({ croppedSnippet }),

  setActiveTool: (tool) => set({ activeTool: tool }),
  setActivePenType: (pen) => {
    const updates: Partial<BoardStore> = { activePenType: pen, activeTool: 'pen' };
    if (pen === 'highlighter') {
      updates.penWidth = 22;
      updates.penOpacity = 0.36;
      updates.penColor = '#facc15';
    } else if (pen === 'chalk') {
      updates.penWidth = 6;
      updates.penOpacity = 0.9;
      if (get().getActivePage().paper.type === 'blackboard' || get().getActivePage().paper.type === 'greenboard') {
        updates.penColor = '#f8fafc';
      }
    } else if (pen === 'marker') {
      updates.penWidth = 8;
      updates.penOpacity = 0.9;
    } else if (pen === 'neon') {
      updates.penWidth = 4;
      updates.penOpacity = 1;
    } else if (pen === 'pencil') {
      updates.penWidth = 2;
      updates.penOpacity = 0.72;
    } else if (get().penOpacity < 0.5 && get().activePenType === 'highlighter') {
      updates.penOpacity = 1;
      updates.penWidth = 2.5;
    }
    set(updates);
  },
  setPenStyle: (partial) =>
    set((s) => ({
      penColor: partial.color ?? s.penColor,
      penWidth: partial.width ?? s.penWidth,
      penOpacity: partial.opacity ?? s.penOpacity,
      penSmoothing: partial.smoothing ?? s.penSmoothing,
      penStabilization: partial.stabilization ?? s.penStabilization,
      penPattern: partial.pattern ?? s.penPattern,
    })),
  applyPenPreset: (preset) =>
    set({
      activeTool: 'pen',
      activePenType: preset.penType,
      penColor: preset.color,
      penWidth: preset.width,
      penOpacity: preset.opacity,
      penSmoothing: preset.smoothing,
      penStabilization: preset.stabilization,
    }),
  saveCurrentAsPenPreset: (name) =>
    set((s) => ({
      penPresets: [
        ...s.penPresets,
        {
          id: uid('preset'),
          name,
          penType: s.activePenType,
          color: s.penColor,
          width: s.penWidth,
          opacity: s.penOpacity,
          smoothing: s.penSmoothing,
          stabilization: s.penStabilization,
        },
      ],
    })),
  setEraserMode: (eraserMode) => set({ eraserMode, activeTool: 'eraser' }),
  setEraserSize: (eraserSize) => set({ eraserSize }),
  setActiveShapeType: (activeShapeType) => set({ activeShapeType, activeTool: 'shape' }),
  setShapeStyle: (partial) =>
    set((s) => ({
      shapeFillColor: partial.fillColor ?? s.shapeFillColor,
      shapeStrokeWidth: partial.strokeWidth ?? s.shapeStrokeWidth,
      shapeShowMeasurements: partial.showMeasurements ?? s.shapeShowMeasurements,
      shapeLineStyle: partial.lineStyle ?? s.shapeLineStyle,
      shapeAutoLabel: partial.autoLabel ?? s.shapeAutoLabel,
    })),
  setTouchOnlyScroll: (touchOnlyScroll) => set({ touchOnlyScroll }),
  setActiveLayerId: (activeLayerId) => set({ activeLayerId }),

  setZoom: (zoom) => set({ zoom: Math.max(0.45, Math.min(2.5, zoom)) }),
  setPan: (panX, panY) => set({ panX, panY }),
  resetView: () => set({ zoom: 1, panX: 0, panY: 0 }),

  commitStroke: (stroke) =>
    set((state) => {
      const page = state.getActivePage();
      const next: BoardSnapshot = {
        strokes: [...page.strokes, stroke],
        objects: page.objects,
      };
      return syncPageHistory(state, page.id, next);
    }),

  commitStrokesBatch: (updater) =>
    set((state) => {
      const page = state.getActivePage();
      const next = updater(page.strokes, page.objects);
      return syncPageHistory(state, page.id, next);
    }),

  previewReplacePageData: (strokes, objects) =>
    set((state) => {
      const pageId = state.lesson.activePageId;
      const pages = state.lesson.pages.map((p) =>
        p.id === pageId ? { ...p, strokes, objects } : p
      );
      return {
        lesson: { ...state.lesson, pages, updatedAt: Date.now() },
        saveStatus: 'dirty',
      };
    }),

  commitEraseHistory: (before) =>
    set((state) => {
      const page = state.getActivePage();
      const after: BoardSnapshot = { strokes: page.strokes, objects: page.objects };
      const existing = state.historyByPage[page.id] ?? createHistory<BoardSnapshot>(before, state.settings.maxHistorySteps);
      const baseHist = { ...existing, present: before };
      const nextHist = pushHistory(baseHist, after);
      return {
        historyByPage: { ...state.historyByPage, [page.id]: nextHist },
        saveStatus: 'dirty',
      };
    }),

  addObject: (obj) =>
    set((state) => {
      const page = state.getActivePage();
      const next: BoardSnapshot = {
        strokes: page.strokes,
        objects: [...page.objects, obj],
      };
      return syncPageHistory(state, page.id, next);
    }),

  updateObject: (id, partial) =>
    set((state) => {
      const page = state.getActivePage();
      const objects = page.objects.map((o) => (o.id === id ? ({ ...o, ...partial } as CanvasObject) : o));
      return syncPageHistory(state, page.id, { strokes: page.strokes, objects });
    }),

  updateSelectedTransform: (dx, dy) =>
    set((state) => {
      if (state.selectedStrokeIds.length === 0 && state.selectedObjectIds.length === 0) return {};
      const page = state.getActivePage();
      const sSet = new Set(state.selectedStrokeIds);
      const oSet = new Set(state.selectedObjectIds);
      const strokes = page.strokes.map((st) => {
        if (!sSet.has(st.id) || st.locked) return st;
        const pts = st.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
        return { ...st, points: pts, bbox: computeStrokeBBox(pts, st.width) };
      });
      const objects = page.objects.map((o) => {
        if (!oSet.has(o.id) || o.locked) return o;
        if (o.type === 'shape') {
          return {
            ...o,
            x: o.x + dx,
            y: o.y + dy,
            ...(o.x2 !== undefined && o.y2 !== undefined ? { x2: o.x2 + dx, y2: o.y2 + dy } : {}),
            ...(o.x3 !== undefined && o.y3 !== undefined ? { x3: o.x3 + dx, y3: o.y3 + dy } : {}),
          };
        }
        return { ...o, x: o.x + dx, y: o.y + dy };
      });
      return syncPageHistory(state, page.id, { strokes, objects });
    }),

  deleteSelection: () =>
    set((state) => {
      const { selectedStrokeIds, selectedObjectIds } = state;
      if (selectedStrokeIds.length === 0 && selectedObjectIds.length === 0) return {};
      const page = state.getActivePage();
      const sSet = new Set(selectedStrokeIds);
      const oSet = new Set(selectedObjectIds);
      const strokes = page.strokes.filter((s) => !sSet.has(s.id) || s.locked);
      const objects = page.objects.filter((o) => !oSet.has(o.id) || o.locked);
      return {
        ...syncPageHistory(state, page.id, { strokes, objects }),
        selectedStrokeIds: [],
        selectedObjectIds: [],
      };
    }),

  copySelection: () => {
    const state = get();
    const page = state.getActivePage();
    const sSet = new Set(state.selectedStrokeIds);
    const oSet = new Set(state.selectedObjectIds);
    const strokes = page.strokes.filter((s) => sSet.has(s.id));
    const objects = page.objects.filter((o) => oSet.has(o.id));
    if (strokes.length === 0 && objects.length === 0) return;
    set({ clipboard: { strokes: JSON.parse(JSON.stringify(strokes)), objects: JSON.parse(JSON.stringify(objects)) } });
    get().pushToast(`Đã sao chép ${strokes.length + objects.length} đối tượng`, 'info');
  },

  pasteClipboard: () => {
    const state = get();
    if (!state.clipboard) return;
    const page = state.getActivePage();
    const newStrokes: Stroke[] = state.clipboard.strokes.map((st) => {
      const pts = st.points.map((p) => ({ ...p, x: p.x + 24, y: p.y + 24 }));
      return { ...st, id: uid('st'), locked: false, points: pts, bbox: computeStrokeBBox(pts, st.width) };
    });
    const newObjs: CanvasObject[] = state.clipboard.objects.map((o) => {
      if (o.type === 'shape') {
        return {
          ...o,
          id: uid('obj'),
          locked: false,
          x: o.x + 24,
          y: o.y + 24,
          ...(o.x2 !== undefined && o.y2 !== undefined ? { x2: o.x2 + 24, y2: o.y2 + 24 } : {}),
          ...(o.x3 !== undefined && o.y3 !== undefined ? { x3: o.x3 + 24, y3: o.y3 + 24 } : {}),
        };
      }
      return {
        ...o,
        id: uid('obj'),
        locked: false,
        x: o.x + 24,
        y: o.y + 24,
      };
    });
    set({
      ...syncPageHistory(state, page.id, {
        strokes: [...page.strokes, ...newStrokes],
        objects: [...page.objects, ...newObjs],
      }),
      selectedStrokeIds: newStrokes.map((s) => s.id),
      selectedObjectIds: newObjs.map((o) => o.id),
    });
  },

  duplicateSelection: () => {
    get().copySelection();
    get().pasteClipboard();
  },

  groupSelection: () =>
    set((state) => {
      const total = state.selectedStrokeIds.length + state.selectedObjectIds.length;
      if (total < 2) return {};
      const gid = uid('grp');
      const page = state.getActivePage();
      const sSet = new Set(state.selectedStrokeIds);
      const oSet = new Set(state.selectedObjectIds);
      return syncPageHistory(state, page.id, {
        strokes: page.strokes.map((s) => (sSet.has(s.id) ? { ...s, groupId: gid } : s)),
        objects: page.objects.map((o) => (oSet.has(o.id) ? { ...o, groupId: gid } : o)),
      });
    }),

  ungroupSelection: () =>
    set((state) => {
      const page = state.getActivePage();
      const sSet = new Set(state.selectedStrokeIds);
      const oSet = new Set(state.selectedObjectIds);
      return syncPageHistory(state, page.id, {
        strokes: page.strokes.map((s) => (sSet.has(s.id) ? { ...s, groupId: undefined } : s)),
        objects: page.objects.map((o) => (oSet.has(o.id) ? { ...o, groupId: undefined } : o)),
      });
    }),

  toggleLockSelection: () =>
    set((state) => {
      const page = state.getActivePage();
      const sSet = new Set(state.selectedStrokeIds);
      const oSet = new Set(state.selectedObjectIds);
      return syncPageHistory(state, page.id, {
        strokes: page.strokes.map((s) => (sSet.has(s.id) ? { ...s, locked: !s.locked } : s)),
        objects: page.objects.map((o) => (oSet.has(o.id) ? { ...o, locked: !o.locked } : o)),
      });
    }),

  alignSelection: (mode) =>
    set((state) => {
      const page = state.getActivePage();
      const oSet = new Set(state.selectedObjectIds);
      const selected = page.objects.filter((o) => oSet.has(o.id));
      if (selected.length < 2) return {};
      const minX = Math.min(...selected.map((o) => o.x));
      const maxX = Math.max(...selected.map((o) => o.x + o.width));
      const minY = Math.min(...selected.map((o) => o.y));
      const maxY = Math.max(...selected.map((o) => o.y + o.height));
      const objects = page.objects.map((o) => {
        if (!oSet.has(o.id) || o.locked) return o;
        if (mode === 'left') return { ...o, x: minX };
        if (mode === 'right') return { ...o, x: maxX - o.width };
        if (mode === 'center') return { ...o, x: (minX + maxX) / 2 - o.width / 2 };
        if (mode === 'top') return { ...o, y: minY };
        if (mode === 'bottom') return { ...o, y: maxY - o.height };
        if (mode === 'middle') return { ...o, y: (minY + maxY) / 2 - o.height / 2 };
        return o;
      });
      return syncPageHistory(state, page.id, { strokes: page.strokes, objects });
    }),

  clearPage: () =>
    set((state) => {
      const page = state.getActivePage();
      return {
        ...syncPageHistory(state, page.id, { strokes: [], objects: [] }),
        selectedStrokeIds: [],
        selectedObjectIds: [],
      };
    }),

  setSelection: (selectedStrokeIds, selectedObjectIds) => set({ selectedStrokeIds, selectedObjectIds }),

  undo: () =>
    set((state) => {
      const page = state.getActivePage();
      const hist = state.historyByPage[page.id];
      if (!hist) return {};
      const { history, changed } = undoHistory(hist);
      if (!changed) return {};
      const pages = state.lesson.pages.map((p) =>
        p.id === page.id ? { ...p, strokes: history.present.strokes, objects: history.present.objects } : p
      );
      return {
        historyByPage: { ...state.historyByPage, [page.id]: history },
        lesson: { ...state.lesson, pages, updatedAt: Date.now() },
        selectedStrokeIds: [],
        selectedObjectIds: [],
        saveStatus: 'dirty',
      };
    }),

  redo: () =>
    set((state) => {
      const page = state.getActivePage();
      const hist = state.historyByPage[page.id];
      if (!hist) return {};
      const { history, changed } = redoHistory(hist);
      if (!changed) return {};
      const pages = state.lesson.pages.map((p) =>
        p.id === page.id ? { ...p, strokes: history.present.strokes, objects: history.present.objects } : p
      );
      return {
        historyByPage: { ...state.historyByPage, [page.id]: history },
        lesson: { ...state.lesson, pages, updatedAt: Date.now() },
        selectedStrokeIds: [],
        selectedObjectIds: [],
        saveStatus: 'dirty',
      };
    }),

  canUndoActive: () => {
    const state = get();
    const hist = state.historyByPage[state.lesson.activePageId];
    return hist ? canUndo(hist) : false;
  },
  canRedoActive: () => {
    const state = get();
    const hist = state.historyByPage[state.lesson.activePageId];
    return hist ? canRedo(hist) : false;
  },

  addPage: (paperType, title, activate = true) => {
    const state = get();
    const lastPage = state.lesson.pages[state.lesson.pages.length - 1] ?? state.getActivePage();
    const orient = lastPage.paper.orientation ?? 'portrait';
    const page = createBlankPage(state.lesson.pages.length + 1, paperType ?? lastPage.paper.type, orient);
    page.width = lastPage.width;
    page.height = lastPage.height;
    if (title) page.title = title;
    set({
      lesson: {
        ...state.lesson,
        pages: [...state.lesson.pages, page],
        activePageId: activate ? page.id : state.lesson.activePageId,
        updatedAt: Date.now(),
      },
      historyByPage: {
        ...state.historyByPage,
        [page.id]: createHistory<BoardSnapshot>({ strokes: [], objects: [] }, state.settings.maxHistorySteps),
      },
      selectedStrokeIds: activate ? [] : state.selectedStrokeIds,
      selectedObjectIds: activate ? [] : state.selectedObjectIds,
      saveStatus: 'dirty',
    });
    return page;
  },

  addPagesBulk: (newPages) =>
    set((state) => {
      if (newPages.length === 0) return {};
      const nextHist = { ...state.historyByPage };
      newPages.forEach((p) => {
        nextHist[p.id] = createHistory<BoardSnapshot>({ strokes: p.strokes, objects: p.objects }, state.settings.maxHistorySteps);
      });
      return {
        lesson: {
          ...state.lesson,
          pages: [...state.lesson.pages, ...newPages],
          activePageId: newPages[0].id,
          updatedAt: Date.now(),
        },
        historyByPage: nextHist,
        saveStatus: 'dirty',
      };
    }),

  duplicatePage: (pageId) =>
    set((state) => {
      const idx = state.lesson.pages.findIndex((p) => p.id === pageId);
      if (idx === -1) return {};
      const orig = state.lesson.pages[idx];
      const copy: Page = JSON.parse(JSON.stringify(orig));
      copy.id = uid('page');
      copy.title = `${orig.title} (Bản sao)`;
      const pages = [...state.lesson.pages];
      pages.splice(idx + 1, 0, copy);
      return {
        lesson: { ...state.lesson, pages, activePageId: copy.id, updatedAt: Date.now() },
        historyByPage: {
          ...state.historyByPage,
          [copy.id]: createHistory<BoardSnapshot>({ strokes: copy.strokes, objects: copy.objects }, state.settings.maxHistorySteps),
        },
        saveStatus: 'dirty',
      };
    }),

  deletePage: (pageId) =>
    set((state) => {
      if (state.lesson.pages.length <= 1) return {};
      const pages = state.lesson.pages.filter((p) => p.id !== pageId);
      const activePageId = state.lesson.activePageId === pageId ? pages[0].id : state.lesson.activePageId;
      return {
        lesson: { ...state.lesson, pages, activePageId, updatedAt: Date.now() },
        secondaryPageId: state.secondaryPageId === pageId ? null : state.secondaryPageId,
        saveStatus: 'dirty',
      };
    }),

  renamePage: (pageId, title) =>
    set((state) => ({
      lesson: {
        ...state.lesson,
        pages: state.lesson.pages.map((p) => (p.id === pageId ? { ...p, title } : p)),
        updatedAt: Date.now(),
      },
      saveStatus: 'dirty',
    })),

  reorderPages: (fromIdx, toIdx) =>
    set((state) => {
      const pages = [...state.lesson.pages];
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= pages.length || toIdx >= pages.length) return {};
      const [moved] = pages.splice(fromIdx, 1);
      pages.splice(toIdx, 0, moved);
      return {
        lesson: { ...state.lesson, pages: pages.map((p, i) => ({ ...p, order: i })), updatedAt: Date.now() },
        saveStatus: 'dirty',
      };
    }),

  setActivePage: (activePageId) =>
    set((state) => ({
      lesson: { ...state.lesson, activePageId },
      selectedStrokeIds: state.lesson.activePageId === activePageId ? state.selectedStrokeIds : [],
      selectedObjectIds: state.lesson.activePageId === activePageId ? state.selectedObjectIds : [],
      activeLayerId: state.lesson.pages.find((p) => p.id === activePageId)?.layers[1]?.id ?? 'layer-content',
    })),

  requestScrollToPage: (pageId) => {
    get().setActivePage(pageId);
    set({ scrollToPageRequest: { pageId, nonce: Date.now() + Math.random() } });
  },

  setSecondaryPage: (secondaryPageId) => set({ secondaryPageId }),

  updatePaper: (partial, applyAll = false) =>
    set((state) => {
      const activeId = state.lesson.activePageId;
      const pages = state.lesson.pages.map((p) => {
        if (!applyAll && p.id !== activeId) return p;
        const nextPaper = { ...p.paper, ...partial };
        let width = p.width;
        let height = p.height;
        if (partial.orientation && partial.orientation !== p.paper.orientation) {
          const dims = partial.orientation === 'portrait' ? PORTRAIT_SIZE : LANDSCAPE_SIZE;
          width = dims.width;
          height = dims.height;
        }
        return { ...p, width, height, paper: nextPaper };
      });
      return { lesson: { ...state.lesson, pages, updatedAt: Date.now() }, saveStatus: 'dirty' };
    }),

  togglePageOrientation: (applyAll = true) => {
    const cur = get().getActivePage().paper.orientation;
    const next: 'portrait' | 'landscape' = cur === 'portrait' ? 'landscape' : 'portrait';
    get().updatePaper({ orientation: next }, applyAll);
    get().pushToast(next === 'portrait' ? 'Đã chuyển sang giấy dọc (A4)' : 'Đã chuyển sang giấy ngang (A4)', 'info');
  },

  applyPaperPreset: (type, applyAll = false) => {
    const curOrient = get().getActivePage().paper.orientation;
    const preset = PAPER_PRESETS[type].config;
    get().updatePaper({ ...preset, orientation: curOrient }, applyAll);
    if (type === 'blackboard' || type === 'greenboard') {
      set({ penColor: '#f8fafc' });
    } else if (get().penColor === '#f8fafc') {
      set({ penColor: '#1d4ed8' });
    }
  },

  setPageBackgroundImage: (pageId, backgroundImage) =>
    set((state) => ({
      lesson: {
        ...state.lesson,
        pages: state.lesson.pages.map((p) => (p.id === pageId ? { ...p, backgroundImage } : p)),
        updatedAt: Date.now(),
      },
      saveStatus: 'dirty',
    })),

  setPageNotes: (pageId, notes) =>
    set((state) => ({
      lesson: {
        ...state.lesson,
        pages: state.lesson.pages.map((p) => (p.id === pageId ? { ...p, notes } : p)),
        updatedAt: Date.now(),
      },
      saveStatus: 'dirty',
    })),

  updateLayer: (layerId, partial) =>
    set((state) => ({
      lesson: {
        ...state.lesson,
        pages: state.lesson.pages.map((p) =>
          p.id === state.lesson.activePageId
            ? { ...p, layers: p.layers.map((l) => (l.id === layerId ? { ...l, ...partial } : l)) }
            : p
        ),
        updatedAt: Date.now(),
      },
      saveStatus: 'dirty',
    })),

  addLayer: (name) =>
    set((state) => {
      const layer: Layer = { id: uid('layer'), name, kind: 'content', visible: true, locked: false, opacity: 1 };
      return {
        lesson: {
          ...state.lesson,
          pages: state.lesson.pages.map((p) =>
            p.id === state.lesson.activePageId ? { ...p, layers: [...p.layers, layer] } : p
          ),
          updatedAt: Date.now(),
        },
        activeLayerId: layer.id,
        saveStatus: 'dirty',
      };
    }),

  setLesson: (lesson, markSaved = true) => {
    const historyByPage: Record<string, HistorySnapshot<BoardSnapshot>> = {};
    lesson.pages.forEach((p) => {
      historyByPage[p.id] = createHistory<BoardSnapshot>(
        { strokes: p.strokes ?? [], objects: p.objects ?? [] },
        get().settings.maxHistorySteps
      );
    });
    set({
      lesson,
      historyByPage,
      selectedStrokeIds: [],
      selectedObjectIds: [],
      saveStatus: markSaved ? 'saved' : 'dirty',
      lastSavedAt: markSaved ? Date.now() : get().lastSavedAt,
    });
  },

  setLessonsList: (lessonsList) => set({ lessonsList }),

  newLesson: (title) => {
    const fresh = createDefaultLesson(title ?? `Bài giảng ${get().lessonsList.length + 1}`);
    get().setLesson(fresh, false);
    get().pushToast('Đã tạo bài giảng mới', 'success');
  },

  updateLessonMeta: (partial) =>
    set((state) => ({
      lesson: { ...state.lesson, ...partial, updatedAt: Date.now() },
      saveStatus: 'dirty',
    })),

  setCustomTemplates: (customTemplates) => set({ customTemplates }),

  updateWorkspace: (partial) =>
    set((s) => ({ workspace: { ...s.workspace, ...partial } })),

  openWindow: (id) =>
    set((s) => {
      const z = s.nextZIndex + 1;
      const win = s.windows[id];
      return {
        nextZIndex: z,
        windows: {
          ...s.windows,
          [id]: { ...win, open: true, minimized: false, zIndex: z },
        },
      };
    }),

  closeWindow: (id) =>
    set((s) => ({
      windows: { ...s.windows, [id]: { ...s.windows[id], open: false, maximized: false } },
    })),

  toggleWindow: (id) => {
    const cur = get().windows[id];
    if (cur.open && !cur.minimized) get().closeWindow(id);
    else get().openWindow(id);
  },

  focusWindow: (id) =>
    set((s) => {
      const z = s.nextZIndex + 1;
      return {
        nextZIndex: z,
        windows: { ...s.windows, [id]: { ...s.windows[id], zIndex: z } },
      };
    }),

  updateWindow: (id, partial) =>
    set((s) => ({
      windows: { ...s.windows, [id]: { ...s.windows[id], ...partial } },
    })),

  updateGeometryTool: (key, partial) =>
    set((s) => ({
      geometryTools: { ...s.geometryTools, [key]: { ...s.geometryTools[key], ...partial } },
    })),

  setCurtain: (curtainActive, curtainY) =>
    set((s) => ({ curtainActive, curtainY: curtainY ?? s.curtainY })),

  setSpotlight: (spotlightActive, pos) =>
    set((s) => ({ spotlightActive, spotlightPos: pos ?? s.spotlightPos })),

  setPresentationOpen: (presentationOpen) => set({ presentationOpen }),

  updateSettings: (partial) =>
    set((s) => ({ settings: { ...s.settings, ...partial } })),

  resetSettings: () => set({ settings: DEFAULT_SETTINGS }),

  setShortcut: (action, combo) =>
    set((s) => ({ shortcuts: { ...s.shortcuts, [action]: combo } })),

  resetShortcuts: () => set({ shortcuts: getDefaultShortcuts() }),

  setSaveStatus: (saveStatus, ts) =>
    set((s) => ({ saveStatus, lastSavedAt: ts ?? s.lastSavedAt })),

  setRecoveryAvailable: (recoveryAvailable) => set({ recoveryAvailable }),

  pushToast: (text, kind = 'info') => {
    const id = uid('toast');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
    setTimeout(() => get().dismissToast(id), 2800);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setFps: (fps) => set({ fps }),
  setActiveCanvasRef: (activeCanvasRef) => set({ activeCanvasRef }),
}));
