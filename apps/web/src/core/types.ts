export type BBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type Point = {
  x: number;
  y: number;
};

export type StrokePoint = {
  x: number;
  y: number;
  pressure: number;
  hasHardwarePressure: boolean;
  tiltX: number;
  tiltY: number;
  t: number;
};

export type PenType =
  | 'ballpoint'
  | 'fountain'
  | 'gel'
  | 'pencil'
  | 'brush'
  | 'marker'
  | 'highlighter'
  | 'calligraphy'
  | 'chalk'
  | 'crayon'
  | 'neon'
  | 'laser'
  | 'rainbow'
  | 'dashed'
  | 'dotted'
  | 'pattern'
  | 'texture'
  | 'shape-pen'
  | 'smart-ink';

export type EraserMode =
  | 'stroke'
  | 'partial'
  | 'area'
  | 'object'
  | 'lasso'
  | 'pixel'
  | 'intersection';

export type ShapeType =
  | 'point'
  | 'intersection'
  | 'line'
  | 'segment'
  | 'ray'
  | 'vector'
  | 'double-arrow'
  | 'perpendicular'
  | 'parallel'
  | 'circle'
  | 'arc'
  | 'ellipse'
  | 'triangle'
  | 'right-triangle'
  | 'isosceles-triangle'
  | 'square'
  | 'rectangle'
  | 'rhombus'
  | 'trapezoid'
  | 'parallelogram'
  | 'polygon'
  | 'star'
  | 'bezier'
  | 'parabola'
  | 'hyperbola'
  | 'angle'
  | 'right-angle'
  | 'bisector'
  | 'midpoint';

export type ActiveTool =
  | 'pen'
  | 'eraser'
  | 'select'
  | 'lasso-select'
  | 'hand'
  | 'zoom'
  | 'shape'
  | 'text'
  | 'region-shot'
  | 'crop-extract'
  | 'curtain'
  | 'spotlight';

export type PaperType =
  | 'blank'
  | 'ruled'
  | 'wide-ruled'
  | 'grid'
  | 'dot-grid'
  | 'graph'
  | 'isometric'
  | 'coordinate'
  | 'music'
  | 'cornell'
  | 'engineering'
  | 'chemistry'
  | 'exam'
  | 'worksheet'
  | 'blackboard'
  | 'greenboard'
  | 'whiteboard';

export type PaperConfig = {
  type: PaperType;
  bgColor: string;
  lineColor: string;
  lineWidth: number;
  spacing: number;
  margin: number;
  orientation: 'landscape' | 'portrait';
  pageSize: 'A4' | 'A3' | '16:9' | '4:3' | 'custom';
};

export type LayerKind = 'background' | 'content' | 'foreground';

export type Layer = {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number;
};

export type Stroke = {
  id: string;
  layerId: string;
  penType: PenType;
  color: string;
  opacity: number;
  width: number;
  smoothing: number;
  stabilization: number;
  points: StrokePoint[];
  bbox: BBox;
  timestamp: number;
  locked?: boolean;
  groupId?: string;
  patternKind?: 'hatch' | 'dots' | 'cross' | 'wave';
  erased?: boolean;
};

export type BaseObject = {
  id: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked?: boolean;
  groupId?: string;
  timestamp: number;
  revealStep?: number;
};

export type ShapeObject = BaseObject & {
  type: 'shape';
  shapeType: ShapeType;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  dash?: number[];
  showMeasurements?: boolean;
  sides?: number;
  label?: string;
  x2?: number;
  y2?: number;
  x3?: number;
  y3?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
};

export type TextObject = BaseObject & {
  type: 'text';
  text: string;
  color: string;
  fontSize: number;
  fontWeight?: 'normal' | 'bold';
  bgColor?: string;
};

export type ImageObject = BaseObject & {
  type: 'image';
  src: string;
  alt?: string;
  naturalWidth?: number;
  naturalHeight?: number;
};

export type FormulaObject = BaseObject & {
  type: 'formula';
  latex: string;
  color: string;
  fontSize: number;
  imageSrc?: string;
};

export type CanvasObject = ShapeObject | TextObject | ImageObject | FormulaObject;

export type Page = {
  id: string;
  title: string;
  order: number;
  width: number;
  height: number;
  infinite: boolean;
  paper: PaperConfig;
  layers: Layer[];
  strokes: Stroke[];
  objects: CanvasObject[];
  notes?: string;
  backgroundImage?: string;
};

export type Lesson = {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
  notes: string;
  pages: Page[];
  activePageId: string;
  mode?: 'paged' | 'long-note';
};

export type PenPreset = {
  id: string;
  name: string;
  penType: PenType;
  color: string;
  width: number;
  opacity: number;
  smoothing: number;
  stabilization: number;
};

export type StudioId =
  | 'paper'
  | 'shapes'
  | 'geometry-tools'
  | 'geometry-3d'
  | 'math'
  | 'graph'
  | 'calculator'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'document'
  | 'teaching-tools'
  | 'presentation'
  | 'media'
  | 'lessons'
  | 'export'
  | 'recording'
  | 'settings';

export type FloatingWindowState = {
  id: StudioId;
  title: string;
  open: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  pinned: boolean;
  zIndex: number;
};

export type GeometryToolState = {
  ruler: { visible: boolean; x: number; y: number; angle: number; length: number };
  protractor: { visible: boolean; x: number; y: number; angle: number; radius: number };
  compass: { visible: boolean; x: number; y: number; radius: number; angle: number };
  setSquare: { visible: boolean; x: number; y: number; angle: number; variant: '45' | '30-60' };
};

export type AppSettings = {
  theme: 'light' | 'dark';
  language: 'vi' | 'en';
  autoSaveIntervalSec: number;
  palmRejection: boolean;
  touchToDraw: boolean;
  defaultSmoothing: number;
  defaultStabilization: number;
  snapToGrid: boolean;
  showGuides: boolean;
  gridSize: number;
  showFPS: boolean;
  maxHistorySteps: number;
  defaultExportScale: 1 | 2 | 3;
  watermarkText: string;
  reducedMotion: boolean;
  highContrast: boolean;
  canvasMode: 'paged' | 'infinite';
};

export type WorkspaceLayout = {
  showTopToolbar: boolean;
  showLeftSidebar: boolean;
  showRightPanel: boolean;
  showStatusBar: boolean;
  toolbarDocked: boolean;
  toolbarFloatingPos: { x: number; y: number };
  splitCanvas: boolean;
  focusMode: boolean;
};

export type ToolStatusSnapshot = {
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
};

export type CustomTemplate = {
  id: string;
  name: string;
  paper: PaperConfig;
  createdAt: number;
};

export type VersionSnapshot = {
  id: string;
  lessonId: string;
  label: string;
  timestamp: number;
  data: Lesson;
};

export type MediaAsset = {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio' | 'svg' | 'gif';
  mimeType: string;
  size: number;
  createdAt: number;
  blob: Blob;
};
