import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Atom,
  Box,
  Calculator,
  Camera,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  FolderKanban,
  Grid,
  Hand,
  Home,
  Image as ImageIcon,
  Lasso,
  Layers,
  LayoutGrid,
  Lock,
  Maximize2,
  Menu,
  Microscope,
  MousePointer2,
  PanelLeft,
  PenTool,
  Plus,
  Presentation,
  Radio,
  Redo2,
  Ruler,
  Save,
  Scissors,
  Settings,
  Shapes,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Unlock,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { DEFAULT_COLORS } from '@/core/defaults';
import { BoardCanvas } from '@/modules/canvas/BoardCanvas';
import { DocumentScrollCanvas } from '@/modules/canvas/DocumentScrollCanvas';
import { HomeHub } from '@/modules/home/HomeHub';
import { FloatingWindow } from '@/modules/workspace/FloatingWindow';
import { PEN_LABELS } from '@/modules/drawing/strokeEngine';
import { ERASER_LABELS } from '@/modules/selection/eraserEngine';
import {
  clearRecoverySnapshot,
  loadAllLessons,
  loadCustomTemplates,
  loadRecoverySnapshot,
  loadSettingsKV,
  saveLessonToDB,
  saveRecoverySnapshot,
  saveSettingsKV,
} from '@/modules/storage/db';
import { matchAction } from '@/modules/shortcuts/registry';
import type { EraserMode, PenType, StudioId } from '@/core/types';

// Lazy-load ALL heavy studios so initial canvas load stays instant & RAM-friendly!
const PaperStudioPanel = lazy(() => import('@/modules/paper/PaperStudioPanel'));
const ShapeStudioPanel = lazy(() => import('@/modules/shapes/ShapeStudioPanel'));
const GeometryToolsPanel = lazy(() => import('@/modules/geometry-tools/GeometryToolsPanel'));
const Geometry3DStudio = lazy(() => import('@/modules/geometry-3d/Geometry3DStudio'));
const MathStudio = lazy(() => import('@/modules/math/MathStudio'));
const GraphStudio = lazy(() => import('@/modules/graph/GraphStudio'));
const CalculatorStudio = lazy(() => import('@/modules/calculator/CalculatorStudio'));
const PhysicsLab = lazy(() => import('@/modules/physics/PhysicsLab'));
const ChemistryLab = lazy(() => import('@/modules/chemistry/ChemistryLab'));
const BiologyLab = lazy(() => import('@/modules/biology/BiologyLab'));
const DocumentStudio = lazy(() => import('@/modules/document/DocumentStudio'));
const TeachingToolsStudio = lazy(() => import('@/modules/teaching-tools/TeachingToolsStudio'));
const PresentationOverlay = lazy(() => import('@/modules/presentation/PresentationOverlay'));
const MediaStudio = lazy(() => import('@/modules/media/MediaStudio'));
const LessonManager = lazy(() => import('@/modules/lessons/LessonManager'));
const ExportStudio = lazy(() => import('@/modules/export/ExportStudio'));
const RecordingStudio = lazy(() => import('@/modules/recording/RecordingStudio'));
const SettingsStudio = lazy(() => import('@/modules/settings/SettingsStudio'));

const STUDIO_COMPONENTS: Record<StudioId, React.LazyExoticComponent<React.FC>> = {
  paper: PaperStudioPanel,
  shapes: ShapeStudioPanel,
  'geometry-tools': GeometryToolsPanel,
  'geometry-3d': Geometry3DStudio,
  math: MathStudio,
  graph: GraphStudio,
  calculator: CalculatorStudio,
  physics: PhysicsLab,
  chemistry: ChemistryLab,
  biology: BiologyLab,
  document: DocumentStudio,
  'teaching-tools': TeachingToolsStudio,
  presentation: PresentationOverlay,
  media: MediaStudio,
  lessons: LessonManager,
  export: ExportStudio,
  recording: RecordingStudio,
  settings: SettingsStudio,
};

const QUICK_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#d97706'];
const QUICK_SIZES: { width: number; dot: number; label: string }[] = [
  { width: 1.8, dot: 5, label: 'Mảnh' },
  { width: 3.2, dot: 7, label: 'Vừa' },
  { width: 6, dot: 10, label: 'Đậm' },
  { width: 12, dot: 13, label: 'Lớn' },
];

const StudioLoader = () => (
  <div className="flex h-full items-center justify-center p-6 text-xs text-slate-500">
    Đang tải công cụ...
  </div>
);

class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Không thể tải module.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-600">
          <div className="font-semibold text-red-600">Không thể tải công cụ này</div>
          <div className="text-[11px] text-slate-500">{this.state.message}</div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-1 rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700"
          >
            Thử lại
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const lesson = useBoardStore((s) => s.lesson);
  const activePage = useBoardStore((s) => s.getActivePage());
  const secondaryPageId = useBoardStore((s) => s.secondaryPageId);
  const activeTool = useBoardStore((s) => s.activeTool);
  const activePenType = useBoardStore((s) => s.activePenType);
  const penColor = useBoardStore((s) => s.penColor);
  const penWidth = useBoardStore((s) => s.penWidth);
  const penOpacity = useBoardStore((s) => s.penOpacity);
  const penSmoothing = useBoardStore((s) => s.penSmoothing);
  const penStabilization = useBoardStore((s) => s.penStabilization);
  const penPresets = useBoardStore((s) => s.penPresets);
  const eraserMode = useBoardStore((s) => s.eraserMode);
  const eraserSize = useBoardStore((s) => s.eraserSize);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const selectedCount = useBoardStore((s) => s.selectedStrokeIds.length + s.selectedObjectIds.length);
  const zoom = useBoardStore((s) => s.zoom);
  const workspace = useBoardStore((s) => s.workspace);
  const windows = useBoardStore((s) => s.windows);
  const settings = useBoardStore((s) => s.settings);
  const saveStatus = useBoardStore((s) => s.saveStatus);
  const recoveryAvailable = useBoardStore((s) => s.recoveryAvailable);
  const toasts = useBoardStore((s) => s.toasts);
  const fps = useBoardStore((s) => s.fps);
  const shortcuts = useBoardStore((s) => s.shortcuts);
  const presentationOpen = useBoardStore((s) => s.presentationOpen);
  const rulerVisible = useBoardStore((s) => s.geometryTools.ruler.visible);

  const setActiveTool = useBoardStore((s) => s.setActiveTool);
  const setActivePenType = useBoardStore((s) => s.setActivePenType);
  const setPenStyle = useBoardStore((s) => s.setPenStyle);
  const applyPenPreset = useBoardStore((s) => s.applyPenPreset);
  const saveCurrentAsPenPreset = useBoardStore((s) => s.saveCurrentAsPenPreset);
  const setEraserMode = useBoardStore((s) => s.setEraserMode);
  const setEraserSize = useBoardStore((s) => s.setEraserSize);
  const setActiveLayerId = useBoardStore((s) => s.setActiveLayerId);
  const setZoom = useBoardStore((s) => s.setZoom);
  const resetView = useBoardStore((s) => s.resetView);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const clearPage = useBoardStore((s) => s.clearPage);
  const addPage = useBoardStore((s) => s.addPage);
  const duplicatePage = useBoardStore((s) => s.duplicatePage);
  const deletePage = useBoardStore((s) => s.deletePage);
  const viewMode = useBoardStore((s) => s.viewMode);
  const openHome = useBoardStore((s) => s.openHome);
  const setActivePage = useBoardStore((s) => s.setActivePage);
  const requestScrollToPage = useBoardStore((s) => s.requestScrollToPage);
  const togglePageOrientation = useBoardStore((s) => s.togglePageOrientation);
  const setSecondaryPage = useBoardStore((s) => s.setSecondaryPage);
  const applyPaperPreset = useBoardStore((s) => s.applyPaperPreset);
  const updateLayer = useBoardStore((s) => s.updateLayer);
  const addLayer = useBoardStore((s) => s.addLayer);
  const updateLessonMeta = useBoardStore((s) => s.updateLessonMeta);
  const updateWorkspace = useBoardStore((s) => s.updateWorkspace);
  const toggleWindow = useBoardStore((s) => s.toggleWindow);
  const setPresentationOpen = useBoardStore((s) => s.setPresentationOpen);
  const deleteSelection = useBoardStore((s) => s.deleteSelection);
  const copySelection = useBoardStore((s) => s.copySelection);
  const pasteClipboard = useBoardStore((s) => s.pasteClipboard);
  const duplicateSelection = useBoardStore((s) => s.duplicateSelection);
  const groupSelection = useBoardStore((s) => s.groupSelection);
  const toggleLockSelection = useBoardStore((s) => s.toggleLockSelection);
  const alignSelection = useBoardStore((s) => s.alignSelection);
  const setLesson = useBoardStore((s) => s.setLesson);
  const setLessonsList = useBoardStore((s) => s.setLessonsList);
  const setCustomTemplates = useBoardStore((s) => s.setCustomTemplates);
  const updateSettings = useBoardStore((s) => s.updateSettings);
  const setSaveStatus = useBoardStore((s) => s.setSaveStatus);
  const setRecoveryAvailable = useBoardStore((s) => s.setRecoveryAvailable);
  const pushToast = useBoardStore((s) => s.pushToast);

  const [rightTab, setRightTab] = useState<'props' | 'layers'>('props');
  const [menuOpen, setMenuOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const curPageIdx = Math.max(0, lesson.pages.findIndex((p) => p.id === activePage.id));

  // Close popovers on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setAppsOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  // Hydrate lessons, templates, preferences & crash recovery from IndexedDB
  useEffect(() => {
    (async () => {
      try {
        const [lessons, templates, savedSettings, recovery] = await Promise.all([
          loadAllLessons(),
          loadCustomTemplates(),
          loadSettingsKV<typeof settings>('app-settings'),
          loadRecoverySnapshot(),
        ]);
        if (lessons.length > 0) setLessonsList(lessons);
        if (templates.length > 0) setCustomTemplates(templates);
        if (savedSettings) updateSettings(savedSettings);
        if (recovery && recovery.pages.some((p) => p.strokes.length > 0 || p.objects.length > 0)) {
          setRecoveryAvailable(recovery);
        }
      } catch {
        // Ignore IDB init errors in restricted private browsing
      }
    })();
  }, []);

  // Persist settings locally
  useEffect(() => {
    saveSettingsKV('app-settings', settings).catch(() => {});
  }, [settings]);

  // Fast debounced auto-save to IndexedDB + recovery snapshot ("làm đến đâu lưu đến đó")
  useEffect(() => {
    if (viewMode !== 'editor' || saveStatus !== 'dirty') return;
    const ms = Math.min(1500, Math.max(800, settings.autoSaveIntervalSec * 1000));
    const id = setTimeout(async () => {
      try {
        setSaveStatus('saving');
        await saveLessonToDB(lesson);
        await saveRecoverySnapshot(lesson);
        const list = await loadAllLessons();
        setLessonsList(list);
        setSaveStatus('saved', Date.now());
      } catch {
        setSaveStatus('dirty');
      }
    }, ms);
    return () => clearTimeout(id);
  }, [viewMode, lesson, saveStatus, settings.autoSaveIntervalSec, setSaveStatus, setLessonsList]);

  // Flush save immediately when closing tab or hiding window
  useEffect(() => {
    const flush = () => {
      const st = useBoardStore.getState();
      if (st.viewMode === 'editor' && st.saveStatus !== 'saved') {
        saveLessonToDB(st.lesson).catch(() => {});
        saveRecoverySnapshot(st.lesson).catch(() => {});
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Global customizable keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      const action = matchAction(shortcuts, e);
      if (!action) return;
      if (action !== 'tool.pan') e.preventDefault();

      switch (action) {
        case 'tool.pen': setActiveTool('pen'); break;
        case 'tool.highlighter': setActivePenType('highlighter'); break;
        case 'tool.eraser': setActiveTool('eraser'); break;
        case 'tool.select': setActiveTool('select'); break;
        case 'tool.line': useBoardStore.getState().setActiveShapeType('segment'); break;
        case 'tool.circle': useBoardStore.getState().setActiveShapeType('circle'); break;
        case 'tool.rect': useBoardStore.getState().setActiveShapeType('rectangle'); break;
        case 'tool.text': setActiveTool('text'); break;
        case 'tool.zoom': setActiveTool('zoom'); break;
        case 'edit.undo': undo(); break;
        case 'edit.redo': redo(); break;
        case 'edit.copy': copySelection(); break;
        case 'edit.paste': pasteClipboard(); break;
        case 'edit.duplicate': duplicateSelection(); break;
        case 'edit.delete': deleteSelection(); break;
        case 'file.save':
          saveLessonToDB(useBoardStore.getState().lesson).then(() => {
            setSaveStatus('saved', Date.now());
            pushToast('Đã lưu bài giảng cục bộ', 'success');
          });
          break;
        case 'file.new': useBoardStore.getState().newLesson(); break;
        case 'view.fullscreen':
          if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
          else document.exitFullscreen?.().catch(() => {});
          break;
        case 'view.focus':
          updateWorkspace({ focusMode: !useBoardStore.getState().workspace.focusMode });
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcuts]);

  const secondaryPage = secondaryPageId
    ? lesson.pages.find((p) => p.id === secondaryPageId) ?? null
    : lesson.pages.length > 1
      ? lesson.pages.find((p) => p.id !== activePage.id) ?? activePage
      : activePage;

  const iconBtn = (active = false, circle = false) =>
    `flex h-8 w-8 shrink-0 items-center justify-center transition ${circle ? 'rounded-full' : 'rounded-lg'} ${
      active
        ? 'bg-blue-600 text-white shadow-sm'
        : 'text-slate-700 hover:bg-slate-100'
    }`;

  const handleExitToHome = async () => {
    try {
      await saveLessonToDB(lesson);
      await saveRecoverySnapshot(lesson);
      const list = await loadAllLessons();
      setLessonsList(list);
      setSaveStatus('saved', Date.now());
    } catch {
      // ignore
    }
    openHome();
  };

  if (viewMode === 'home') {
    return (
      <>
        <HomeHub />
        <div className="pointer-events-none fixed bottom-4 right-4 z-[1000] flex flex-col gap-1.5">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-md px-3 py-1.5 text-xs font-medium shadow-md ${
                t.kind === 'success'
                  ? 'bg-emerald-600 text-white'
                  : t.kind === 'warning'
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-900 text-white'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className={`flex h-screen w-screen flex-col overflow-hidden bg-[#eef1f5] ${settings.theme === 'dark' ? 'theme-dark' : ''}`}>
      {/* Crash Recovery Banner */}
      {recoveryAvailable && (
        <div className="flex items-center justify-between bg-amber-50 border-b border-amber-200 px-3 py-1 text-xs text-amber-900 z-50">
          <span>
            Phát hiện bản lưu tự động: <strong>{recoveryAvailable.title}</strong> ({recoveryAvailable.pages.length} trang)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLesson(recoveryAvailable, true);
                setRecoveryAvailable(null);
                pushToast('Đã khôi phục bài giảng!', 'success');
              }}
              className="rounded bg-amber-600 px-2 py-0.5 font-semibold text-white hover:bg-amber-700"
            >
              Khôi phục
            </button>
            <button
              type="button"
              onClick={() => {
                clearRecoverySnapshot().catch(() => {});
                setRecoveryAvailable(null);
              }}
              className="rounded border border-amber-300 px-2 py-0.5 hover:bg-amber-100"
            >
              Bỏ qua
            </button>
          </div>
        </div>
      )}

      {/* ============ CLEAN LIGHTINK-STYLE TOP TOOLBAR ============ */}
      {workspace.showTopToolbar && !workspace.focusMode && (
        <header
          ref={headerRef}
          className="relative flex h-12 shrink-0 items-center justify-between border-b border-slate-200/90 bg-white px-2.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)] z-40"
        >
          {/* Left Group */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Lưu & Về Trang chủ dự án"
              onClick={handleExitToHome}
              className="mr-0.5 flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition shrink-0"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Trang chủ</span>
            </button>
            <div className="relative">
              <button type="button" title="Menu" onClick={() => { setMenuOpen((v) => !v); setAppsOpen(false); }} className={iconBtn(menuOpen)}>
                <Menu className="h-[18px] w-[18px]" />
              </button>
              {menuOpen && (
                <div className="absolute left-0 top-10 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl text-xs z-50 space-y-0.5">
                  <button type="button" onClick={() => { handleExitToHome(); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><Home className="h-4 w-4 text-blue-600" /> Lưu & Về Trang chủ</button>
                  <button type="button" onClick={() => { toggleWindow('lessons'); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><FolderKanban className="h-4 w-4 text-slate-600" /> Quản lý bài giảng</button>
                  <button type="button" onClick={() => { toggleWindow('document'); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><FileText className="h-4 w-4 text-slate-600" /> Nhập PDF / DOCX / PPTX</button>
                  <button type="button" onClick={() => { toggleWindow('export'); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><Download className="h-4 w-4 text-slate-600" /> Xuất PDF / PNG / SVG</button>
                  <button type="button" onClick={() => { toggleWindow('recording'); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><Video className="h-4 w-4 text-slate-600" /> Ghi hình & Phát lại nét vẽ</button>
                  <button type="button" onClick={() => { setPresentationOpen(true); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><Presentation className="h-4 w-4 text-emerald-600" /> Trình chiếu toàn màn hình</button>
                  <button type="button" onClick={() => { updateWorkspace({ splitCanvas: !workspace.splitCanvas }); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><Columns2 className="h-4 w-4 text-slate-600" /> {workspace.splitCanvas ? 'Tắt chia đôi bảng' : 'Chia đôi bảng (Dual Board)'}</button>
                  <div className="my-1 border-t border-slate-100" />
                  <button type="button" onClick={() => { toggleWindow('settings'); setMenuOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-slate-100"><Settings className="h-4 w-4 text-slate-600" /> Cài đặt & Phím tắt</button>
                </div>
              )}
            </div>

            <button
              type="button"
              title="Lưu cục bộ (Ctrl+S)"
              onClick={() => {
                saveLessonToDB(lesson).then(() => {
                  setSaveStatus('saved', Date.now());
                  pushToast('Đã lưu bài giảng!', 'success');
                });
              }}
              className={iconBtn(false)}
            >
              <Save className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              title="Ẩn/Hiện danh sách trang"
              onClick={() => updateWorkspace({ showLeftSidebar: !workspace.showLeftSidebar })}
              className={iconBtn(workspace.showLeftSidebar, true)}
            >
              <PanelLeft className="h-[17px] w-[17px]" />
            </button>

            <button type="button" title="Hoàn tác (Ctrl+Z)" onClick={undo} className={iconBtn(false)}>
              <Undo2 className="h-[18px] w-[18px]" />
            </button>
            <button type="button" title="Làm lại (Ctrl+Y)" onClick={redo} className={iconBtn(false)}>
              <Redo2 className="h-[18px] w-[18px]" />
            </button>

            <button type="button" title="Kho 17 mẫu giấy" onClick={() => toggleWindow('paper')} className={iconBtn(windows.paper.open)}>
              <Grid className="h-[17px] w-[17px]" />
            </button>

            <button
              type="button"
              title="Tùy chỉnh bút, tẩy & lớp (Layers)"
              onClick={() => updateWorkspace({ showRightPanel: !workspace.showRightPanel })}
              className={iconBtn(workspace.showRightPanel)}
            >
              <SlidersHorizontal className="h-[17px] w-[17px]" />
            </button>
          </div>

          {/* Center Inline Page Navigation & Title (LightInk Signature) */}
          <div className="hidden md:flex items-center gap-1.5 text-sm text-slate-800">
            <button
              type="button"
              disabled={curPageIdx <= 0}
              onClick={() => requestScrollToPage(lesson.pages[curPageIdx - 1].id)}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
              title="Trang trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {editingTitle ? (
              <input
                autoFocus
                value={lesson.title}
                onChange={(e) => updateLessonMeta({ title: e.target.value })}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => e.key === 'Enter' && setEditingTitle(false)}
                className="w-40 rounded border border-blue-400 px-1.5 py-0.5 text-center text-xs font-medium outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Bấm để đổi tên bài giảng"
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-slate-100"
              >
                <span className="max-w-[160px] truncate text-xs font-semibold text-slate-800">{lesson.title}</span>
                <span className="text-xs font-medium text-slate-500">({curPageIdx + 1}/{lesson.pages.length})</span>
              </button>
            )}
            <button
              type="button"
              disabled={curPageIdx >= lesson.pages.length - 1}
              onClick={() => requestScrollToPage(lesson.pages[curPageIdx + 1].id)}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
              title="Trang tiếp"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Right Group: Quick Color Dots, Size Dots, Essential Tools & Studios Grid */}
          <div className="flex items-center gap-1">
            {/* 4 Quick Color Dots */}
            <div className="hidden lg:flex items-center gap-1.5 pr-1.5">
              {QUICK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  title={`Màu ${c}`}
                  onClick={() => { setPenStyle({ color: c }); setActiveTool('pen'); }}
                  className={`h-3.5 w-3.5 rounded-full transition hover:scale-125 ${
                    activeTool === 'pen' && penColor === c ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            {/* 4 Quick Stroke Size Dots */}
            <div className="hidden xl:flex items-center gap-1 pr-2 border-r border-slate-200">
              {QUICK_SIZES.map((sz) => (
                <button
                  key={sz.width}
                  type="button"
                  title={`Cỡ nét ${sz.label} (${sz.width}px)`}
                  onClick={() => { setPenStyle({ width: sz.width }); setActiveTool('pen'); }}
                  className={`flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-slate-100 ${
                    Math.abs(penWidth - sz.width) < 0.7 ? 'bg-slate-200/80' : ''
                  }`}
                >
                  <span
                    className="rounded-full bg-slate-900"
                    style={{ width: sz.dot, height: sz.dot }}
                  />
                </button>
              ))}
            </div>

            {/* Quick Pen / Ruler / Shape / Graph / DYNSK 880 / Apps Grid */}
            <button type="button" title="Bút viết (B)" onClick={() => setActiveTool('pen')} className={iconBtn(activeTool === 'pen' && activePenType !== 'laser', true)}>
              <PenTool className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Bật/Tắt nhanh Thước kẻ & Dụng cụ" onClick={() => toggleWindow('geometry-tools')} className={iconBtn(rulerVisible || windows['geometry-tools'].open)}>
              <Ruler className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Hình học 2D (Shape Studio)" onClick={() => toggleWindow('shapes')} className={iconBtn(activeTool === 'shape' || windows.shapes.open)}>
              <Shapes className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Đồ thị hàm số (Graph Engine)" onClick={() => toggleWindow('graph')} className={iconBtn(windows.graph.open)}>
              <TrendingUp className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Máy tính DYNSK fx-880" onClick={() => toggleWindow('calculator')} className={iconBtn(windows.calculator.open)}>
              <Calculator className="h-[17px] w-[17px]" />
            </button>

            {/* All Studios Popover Grid (keeps top bar clean!) */}
            <div className="relative">
              <button
                type="button"
                title="Tất cả công cụ (3D, LaTeX, Lý, Hóa, Sinh, Trợ giảng...)"
                onClick={() => { setAppsOpen((v) => !v); setMenuOpen(false); }}
                className={iconBtn(appsOpen)}
              >
                <LayoutGrid className="h-[17px] w-[17px]" />
              </button>
              {appsOpen && (
                <div className="absolute right-0 top-10 w-72 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl z-50 text-[11px]">
                  <div className="font-semibold text-slate-500 px-1 pb-2">Kho công cụ & Phòng thí nghiệm</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      ['geometry-3d', 'Hình 3D', Box, 'text-blue-600'],
                      ['math', 'LaTeX', Sigma, 'text-indigo-600'],
                      ['physics', 'Vật Lý', Atom, 'text-sky-600'],
                      ['chemistry', 'Hóa Học', FlaskConical, 'text-emerald-600'],
                      ['biology', 'Sinh Học', Microscope, 'text-green-600'],
                      ['teaching-tools', 'Trợ giảng', Sparkles, 'text-amber-600'],
                      ['document', 'PDF/DOCX', FileText, 'text-rose-600'],
                      ['media', 'Media', ImageIcon, 'text-violet-600'],
                      ['recording', 'Ghi/Replay', Video, 'text-red-600'],
                    ] as const).map(([id, label, Icon, colorCls]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => { toggleWindow(id); setAppsOpen(false); }}
                        className="flex flex-col items-center justify-center gap-1 rounded-lg border border-slate-100 bg-slate-50/70 py-2.5 hover:border-blue-300 hover:bg-blue-50 transition"
                      >
                        <Icon className={`h-4 w-4 ${colorCls}`} />
                        <span className="font-medium text-slate-700">{label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-3 gap-1.5">
                    <button type="button" onClick={() => { setActiveTool('text'); setAppsOpen(false); }} className="flex items-center justify-center gap-1 rounded-md border py-1.5 hover:bg-slate-100"><Type className="h-3.5 w-3.5" /> Chữ</button>
                    <button type="button" onClick={() => { setActiveTool('region-shot'); setAppsOpen(false); }} className="flex items-center justify-center gap-1 rounded-md border py-1.5 hover:bg-slate-100"><Camera className="h-3.5 w-3.5" /> Chụp</button>
                    <button type="button" onClick={() => { setPresentationOpen(true); setAppsOpen(false); }} className="flex items-center justify-center gap-1 rounded-md bg-emerald-600 text-white py-1.5 hover:bg-emerald-700"><Presentation className="h-3.5 w-3.5" /> Chiếu</button>
                  </div>
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-slate-200 mx-0.5" />

            <button type="button" title="Chọn & Di chuyển (V)" onClick={() => setActiveTool('select')} className={iconBtn(activeTool === 'select')}>
              <MousePointer2 className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Cắt / Tách vùng / Sao chép chủ thể từ PDF hoặc bảng" onClick={() => setActiveTool('crop-extract')} className={iconBtn(activeTool === 'crop-extract')}>
              <Scissors className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Kéo bảng (Space)" onClick={() => setActiveTool('hand')} className={iconBtn(activeTool === 'hand')}>
              <Hand className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Chọn vùng Lasso" onClick={() => setActiveTool('lasso-select')} className={iconBtn(activeTool === 'lasso-select')}>
              <Lasso className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Tẩy (E)" onClick={() => setActiveTool('eraser')} className={iconBtn(activeTool === 'eraser', true)}>
              <Eraser className="h-[17px] w-[17px]" />
            </button>
            <button type="button" title="Bút chỉ Laser" onClick={() => { setActivePenType('laser'); setPenStyle({ color: '#ef4444', width: 5 }); }} className={iconBtn(activeTool === 'pen' && activePenType === 'laser', true)}>
              <Radio className="h-[17px] w-[17px]" />
            </button>
          </div>
        </header>
      )}

      {/* ============ MAIN AREA ============ */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* SLIM LEFT PAGE SIDEBAR (LightInk style) */}
        {workspace.showLeftSidebar && !workspace.focusMode && (
          <aside className="w-[108px] shrink-0 border-r border-slate-200/90 bg-[#f6f8fb] flex flex-col z-20">
            <div className="flex-1 overflow-auto p-2 space-y-2.5">
              {lesson.pages.map((p, idx) => {
                const active = p.id === activePage.id;
                const isPortrait = p.paper.orientation !== 'landscape';
                return (
                  <div
                    key={p.id}
                    onClick={() => requestScrollToPage(p.id)}
                    className="group relative flex items-start gap-1 cursor-pointer"
                  >
                    <span className={`w-3.5 text-right text-[10px] font-semibold pt-1 ${active ? 'text-blue-600' : 'text-slate-400'}`}>
                      {idx + 1}
                    </span>
                    <div
                      className={`relative flex-1 rounded-md border-2 bg-white shadow-xs transition overflow-hidden ${
                        isPortrait ? 'aspect-[3/4]' : 'aspect-[4/3]'
                      } ${
                        active ? 'border-blue-600 shadow-sm' : 'border-slate-200 hover:border-slate-400'
                      }`}
                      style={{ backgroundColor: p.paper.bgColor }}
                    >
                      <div className="absolute bottom-1 right-1 text-[9px] font-mono text-slate-400/90">
                        {p.strokes.length + p.objects.length > 0 ? p.strokes.length + p.objects.length : ''}
                      </div>
                      <div className="absolute top-0.5 right-0.5 hidden group-hover:flex gap-0.5 bg-white/90 rounded p-0.5 shadow-xs">
                        <button type="button" onClick={(e) => { e.stopPropagation(); duplicatePage(p.id); }} className="p-0.5 hover:bg-slate-200 rounded" title="Nhân bản">
                          <Copy className="h-2.5 w-2.5 text-slate-700" />
                        </button>
                        {lesson.pages.length > 1 && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); deletePage(p.id); }} className="p-0.5 hover:bg-red-100 rounded" title="Xóa">
                            <Trash2 className="h-2.5 w-2.5 text-red-600" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom quick board dots + Dọc/Ngang + "+ Trang mới" */}
            <div className="border-t border-slate-200/80 p-2 space-y-1.5 bg-white/70">
              <div className="flex items-center justify-center gap-1.5">
                <button type="button" title="Bảng trắng" onClick={() => applyPaperPreset('whiteboard')} className="h-4 w-4 rounded-full border border-slate-300 bg-white hover:scale-110" />
                <button type="button" title="Giấy kẻ ngang" onClick={() => applyPaperPreset('ruled')} className="h-4 w-4 rounded-full border border-amber-300 bg-[#fffdf9] hover:scale-110" />
                <button type="button" title="Giấy ô vuông" onClick={() => applyPaperPreset('grid')} className="h-4 w-4 rounded-full border border-blue-300 bg-blue-50 hover:scale-110" />
                <button type="button" title="Bảng xanh" onClick={() => applyPaperPreset('greenboard')} className="h-4 w-4 rounded-full border border-emerald-900 bg-[#1d4738] hover:scale-110" />
                <button type="button" title="Bảng đen" onClick={() => applyPaperPreset('blackboard')} className="h-4 w-4 rounded-full border border-slate-900 bg-[#1e2428] hover:scale-110" />
              </div>
              <button
                type="button"
                onClick={() => togglePageOrientation(true)}
                title="Đổi hướng tất cả trang (Dọc ↔ Ngang)"
                className="flex w-full items-center justify-center rounded-md border border-slate-200 bg-slate-50 py-1 text-[10px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
              >
                {activePage.paper.orientation === 'portrait' ? '▯ Giấy dọc' : '▭ Giấy ngang'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const created = addPage();
                  requestScrollToPage(created.id);
                }}
                className="flex w-full items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white py-1.5 text-[11px] font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Trang mới
              </button>
            </div>
          </aside>
        )}

        {/* MAXIMIZED CONTINUOUS VERTICAL CANVAS */}
        <main className="flex-1 flex min-w-0 min-h-0 relative">
          <div className="flex-1 min-w-0 min-h-0">
            <DocumentScrollCanvas />
          </div>
          {workspace.splitCanvas && secondaryPage && (
            <div className="flex-1 min-w-0 min-h-0 border-l-2 border-slate-300 relative">
              <BoardCanvas page={secondaryPage} isSecondary />
              <select
                value={secondaryPage.id}
                onChange={(e) => setSecondaryPage(e.target.value)}
                className="absolute top-2 right-2 rounded bg-white/95 border border-slate-300 px-2 py-0.5 text-[11px] shadow"
              >
                {lesson.pages.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
          )}

          {/* Compact Floating Bottom-Right Control Pill (Zoom + Save Dot + Focus) */}
          {!workspace.focusMode ? (
            <div className="fixed bottom-3 right-3 z-30 flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] text-slate-600 shadow-md backdrop-blur-sm">
              <span
                className={`h-2 w-2 rounded-full ${saveStatus === 'saved' ? 'bg-emerald-500' : saveStatus === 'saving' ? 'bg-blue-500 animate-pulse' : 'bg-amber-500'}`}
                title={saveStatus === 'saved' ? 'Đã lưu cục bộ' : saveStatus === 'saving' ? 'Đang lưu...' : 'Chưa lưu'}
              />
              {settings.showFPS && <span className="font-mono text-[10px] text-slate-400 pr-1">{fps}fps</span>}
              <button type="button" onClick={() => setZoom(zoom - 0.15)} className="hover:text-slate-900" title="Thu nhỏ"><ZoomOut className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={resetView} className="font-mono font-medium min-w-[36px] text-center hover:text-blue-600" title="Đặt lại 100%">{Math.round(zoom * 100)}%</button>
              <button type="button" onClick={() => setZoom(zoom + 0.15)} className="hover:text-slate-900" title="Phóng to"><ZoomIn className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => updateWorkspace({ focusMode: true })} className="pl-1 border-l border-slate-200 hover:text-slate-900" title="Chế độ tập trung (F9)">
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => updateWorkspace({ focusMode: false })}
              className="fixed top-3 right-3 z-40 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs text-white shadow hover:bg-slate-900"
            >
              Thoát tập trung (F9)
            </button>
          )}
        </main>

        {/* RIGHT PROPERTIES / LAYERS OVERLAY DRAWER (Hidden by default!) */}
        {workspace.showRightPanel && !workspace.focusMode && (
          <aside className="fixed right-3 top-14 bottom-12 w-64 rounded-xl border border-slate-200 bg-white/98 floating-window-shadow flex flex-col z-30 text-xs overflow-hidden backdrop-blur-sm">
            <div className="flex items-center border-b border-slate-200 bg-slate-50 pr-1.5">
              <button
                type="button"
                onClick={() => setRightTab('props')}
                className={`flex-1 py-2 font-semibold border-b-2 ${rightTab === 'props' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600'}`}
              >
                Bút & Tẩy
              </button>
              <button
                type="button"
                onClick={() => setRightTab('layers')}
                className={`flex-1 py-2 font-semibold border-b-2 flex items-center justify-center gap-1 ${rightTab === 'layers' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-slate-600'}`}
              >
                <Layers className="h-3.5 w-3.5" /> Lớp
              </button>
              <button type="button" onClick={() => updateWorkspace({ showRightPanel: false })} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {rightTab === 'props' ? (
              <div className="flex-1 overflow-auto p-3 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-slate-700">Màu sắc</span>
                    <input type="color" value={penColor} onChange={(e) => setPenStyle({ color: e.target.value })} className="h-5 w-8 rounded border cursor-pointer" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DEFAULT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setPenStyle({ color: c })}
                        className={`h-6 w-6 rounded-full border border-slate-300 transition ${penColor === c ? 'ring-2 ring-blue-500 scale-110' : ''}`}
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                  </div>
                </div>

                {activeTool === 'pen' && (
                  <div className="space-y-2 border-t pt-2.5">
                    <div className="font-semibold text-slate-700">Dòng bút (19 chế độ)</div>
                    <div className="grid grid-cols-2 gap-1 max-h-48 overflow-auto pr-0.5">
                      {(Object.keys(PEN_LABELS) as PenType[]).map((pt) => (
                        <button
                          key={pt}
                          type="button"
                          onClick={() => setActivePenType(pt)}
                          className={`rounded border px-2 py-1 text-left text-[11px] truncate ${
                            activePenType === pt ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {PEN_LABELS[pt]}
                        </button>
                      ))}
                    </div>

                    <label className="block">
                      <div className="flex justify-between text-[11px]"><span>Độ dày nét</span><span className="font-mono">{penWidth}px</span></div>
                      <input type="range" min={1} max={36} step={0.5} value={penWidth} onChange={(e) => setPenStyle({ width: Number(e.target.value) })} className="w-full" />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-[11px]"><span>Độ đậm</span><span className="font-mono">{Math.round(penOpacity * 100)}%</span></div>
                      <input type="range" min={0.1} max={1} step={0.05} value={penOpacity} onChange={(e) => setPenStyle({ opacity: Number(e.target.value) })} className="w-full" />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-[11px]"><span>Làm mượt</span><span className="font-mono">{Math.round(penSmoothing * 100)}%</span></div>
                      <input type="range" min={0} max={1} step={0.05} value={penSmoothing} onChange={(e) => setPenStyle({ smoothing: Number(e.target.value) })} className="w-full" />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-[11px]"><span>Ổn định nét</span><span className="font-mono">{Math.round(penStabilization * 100)}%</span></div>
                      <input type="range" min={0} max={1} step={0.05} value={penStabilization} onChange={(e) => setPenStyle({ stabilization: Number(e.target.value) })} className="w-full" />
                    </label>

                    <div className="border-t pt-2 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700">Presets</span>
                        <button type="button" onClick={() => saveCurrentAsPenPreset(`Bút ${penPresets.length + 1}`)} className="text-[10px] text-blue-600 hover:underline">
                          + Lưu
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {penPresets.map((pr) => (
                          <button
                            key={pr.id}
                            type="button"
                            onClick={() => applyPenPreset(pr)}
                            className="flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-100"
                          >
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: pr.color }} />
                            {pr.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTool === 'eraser' && (
                  <div className="space-y-2 border-t pt-2.5">
                    <div className="font-semibold text-slate-700">Chế độ tẩy (7 kiểu)</div>
                    <div className="space-y-1">
                      {(Object.keys(ERASER_LABELS) as EraserMode[]).map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setEraserMode(em)}
                          className={`w-full rounded border px-2 py-1.5 text-left text-[11px] ${
                            eraserMode === em ? 'border-red-500 bg-red-50 text-red-700 font-semibold' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {ERASER_LABELS[em]}
                        </button>
                      ))}
                    </div>
                    <label className="block">
                      <div className="flex justify-between text-[11px]"><span>Cỡ tẩy</span><span className="font-mono">{eraserSize}px</span></div>
                      <input type="range" min={8} max={80} value={eraserSize} onChange={(e) => setEraserSize(Number(e.target.value))} className="w-full" />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Xóa toàn bộ nét vẽ và đối tượng trên trang này?')) clearPage();
                      }}
                      className="w-full rounded border border-red-300 bg-red-50 py-1.5 font-medium text-red-700 hover:bg-red-100"
                    >
                      Xóa sạch trang hiện tại
                    </button>
                  </div>
                )}

                {selectedCount > 0 && (
                  <div className="space-y-2 border-t pt-2.5">
                    <div className="font-semibold text-blue-700">Đang chọn {selectedCount} đối tượng</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button type="button" onClick={copySelection} className="rounded border py-1 hover:bg-slate-100">Sao chép</button>
                      <button type="button" onClick={pasteClipboard} className="rounded border py-1 hover:bg-slate-100">Dán</button>
                      <button type="button" onClick={duplicateSelection} className="rounded border py-1 hover:bg-slate-100">Nhân bản</button>
                      <button type="button" onClick={groupSelection} className="rounded border py-1 hover:bg-slate-100">Nhóm</button>
                      <button type="button" onClick={toggleLockSelection} className="rounded border py-1 hover:bg-slate-100">Khóa/Mở</button>
                      <button type="button" onClick={deleteSelection} className="rounded border border-red-300 text-red-600 py-1 hover:bg-red-50">Xóa</button>
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[10px]">
                      {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((m) => (
                        <button key={m} type="button" onClick={() => alignSelection(m)} className="rounded border py-0.5 hover:bg-slate-100">
                          {m === 'left' ? 'Trái' : m === 'center' ? 'Giữa' : m === 'right' ? 'Phải' : m === 'top' ? 'Trên' : m === 'middle' ? 'Ngang' : 'Dưới'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-auto p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Lớp (Layers)</span>
                  <button type="button" onClick={() => addLayer(`Lớp ${activePage.layers.length + 1}`)} className="rounded bg-blue-600 px-2 py-0.5 text-[10px] text-white">+ Lớp</button>
                </div>
                {activePage.layers.map((l) => (
                  <div
                    key={l.id}
                    onClick={() => setActiveLayerId(l.id)}
                    className={`rounded border p-2 space-y-1.5 cursor-pointer ${activeLayerId === l.id ? 'border-blue-600 bg-blue-50/70' : 'border-slate-200 bg-white'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium truncate">{l.name}</span>
                      <div className="flex gap-1">
                        <button type="button" onClick={(e) => { e.stopPropagation(); updateLayer(l.id, { visible: !l.visible }); }} className="p-0.5 hover:bg-slate-200 rounded">
                          {l.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); updateLayer(l.id, { locked: !l.locked }); }} className="p-0.5 hover:bg-slate-200 rounded">
                          {l.locked ? <Lock className="h-3.5 w-3.5 text-amber-600" /> : <Unlock className="h-3.5 w-3.5 text-slate-400" />}
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={l.opacity}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => updateLayer(l.id, { opacity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* FLOATING LAZY-LOADED STUDIO WINDOWS */}
      {(Object.keys(windows) as StudioId[]).map((id) => {
        if (id === 'presentation') return null;
        const win = windows[id];
        if (!win.open) return null;
        const Comp = STUDIO_COMPONENTS[id];
        return (
          <FloatingWindow key={id} win={win}>
            <StudioErrorBoundary>
              <Suspense fallback={<StudioLoader />}>
                <Comp />
              </Suspense>
            </StudioErrorBoundary>
          </FloatingWindow>
        );
      })}

      {/* Fullscreen Presentation Overlay */}
      {presentationOpen && (
        <Suspense fallback={<StudioLoader />}>
          <PresentationOverlay />
        </Suspense>
      )}

      {/* Toasts */}
      <div className="pointer-events-none fixed bottom-14 right-4 z-[1000] flex flex-col gap-1.5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-md px-3 py-1.5 text-xs font-medium shadow-md ${
              t.kind === 'success'
                ? 'bg-emerald-600 text-white'
                : t.kind === 'warning'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-900 text-white'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
