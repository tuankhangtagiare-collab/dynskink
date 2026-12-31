import { describe, expect, it } from 'vitest';
import { SpatialIndex, computeStrokeBBox, pointInPolygon } from '@/core/spatialIndex';
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, undoHistory } from '@/core/history';
import { recognizeGeometricShape, simplifyRDP, smoothStrokePoints } from '@/modules/drawing/strokeEngine';
import { compileExpression, findCriticalPointsApprox, findRootsApprox, simpsonIntegral, trySymbolicDerivative } from '@/modules/graph/graphMath';
import {
  computeStats,
  convertBase,
  evaluateScientific,
  matrixDet2x2,
  matrixDet3x3,
  nCr,
  nPr,
  solve2x2,
  solve3x3,
  solveCubic,
  solveQuadratic,
  solveQuadraticInequality,
  toExactFraction,
  vectorCross,
  vectorDot,
} from '@/modules/calculator/calcEngine';
import { snapAngle, snapPointToRulerEdge } from '@/modules/geometry-tools/geometryMath';
import { balanceEquation, electronConfiguration } from '@/modules/chemistry/chemEngine';
import { computePunnettSquare } from '@/modules/biology/punnett';
import { findShortcutConflict, getDefaultShortcuts, normalizeCombo } from '@/modules/shortcuts/registry';
import { parseProjectJSON, serializeProjectJSON } from '@/modules/storage/db';
import {
  LANDSCAPE_SIZE,
  LONG_NOTE_INITIAL_HEIGHT,
  PORTRAIT_SIZE,
  createDefaultLesson,
  createLongNoteLesson,
} from '@/core/defaults';
import { escapeXml, sanitizeHTML, sanitizeJSONObject } from '@/core/sanitize';
import { useBoardStore } from '@/core/boardStore';
import { eraseAlongSegment, splitStrokeByEraser } from '@/modules/selection/eraserEngine';
import {
  computeBisectorGeometry,
  computeLineLineIntersection,
  computeParallelFromLine,
  computePerpendicularFromLine,
  getNextPointLabel,
} from '@/modules/shapes/geoEngine';
import type { ShapeObject, StrokePoint } from '@/core/types';

const pt = (x: number, y: number): StrokePoint => ({
  x,
  y,
  pressure: 0.5,
  hasHardwarePressure: false,
  tiltX: 0,
  tiltY: 0,
  t: 0,
});

describe('Core SpatialIndex', () => {
  it('inserts, queries rect/point, and removes entries', () => {
    const idx = new SpatialIndex(64);
    idx.insert({ id: 'a', kind: 'stroke', bbox: { minX: 0, minY: 0, maxX: 40, maxY: 40 } });
    idx.insert({ id: 'b', kind: 'object', bbox: { minX: 100, minY: 100, maxX: 160, maxY: 160 } });
    expect(idx.queryPoint(20, 20).map((e) => e.id)).toContain('a');
    expect(idx.queryRect({ minX: 30, minY: 30, maxX: 120, maxY: 120 }).map((e) => e.id).sort()).toEqual(['a', 'b']);
    idx.remove('a');
    expect(idx.queryPoint(20, 20)).toEqual([]);
  });

  it('detects point inside polygon for lasso', () => {
    const sq = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    expect(pointInPolygon(50, 50, sq)).toBe(true);
    expect(pointInPolygon(150, 50, sq)).toBe(false);
  });
});

describe('Undo/Redo History', () => {
  it('supports push, undo, redo, and maxSteps bound', () => {
    let h = createHistory(0, 3);
    expect(canUndo(h)).toBe(false);
    h = pushHistory(h, 1);
    h = pushHistory(h, 2);
    h = pushHistory(h, 3);
    h = pushHistory(h, 4);
    expect(h.present).toBe(4);
    expect(h.past.length).toBe(3);
    const u = undoHistory(h);
    expect(u.changed).toBe(true);
    expect(u.history.present).toBe(3);
    expect(canRedo(u.history)).toBe(true);
    const r = redoHistory(u.history);
    expect(r.history.present).toBe(4);
  });
});

describe('Drawing Engine & Smart Ink', () => {
  it('smooths points and preserves endpoints', () => {
    const pts = [pt(0, 0), pt(50, 100), pt(100, 0)];
    const sm = smoothStrokePoints(pts, 0.8);
    expect(sm.length).toBeGreaterThan(pts.length);
    expect(sm[0].x).toBe(0);
    expect(sm[sm.length - 1].x).toBe(100);
  });

  it('simplifies collinear points with RDP', () => {
    const pts = Array.from({ length: 12 }, (_, i) => pt(i * 10, i * 5));
    expect(simplifyRDP(pts, 0.5).length).toBe(2);
  });

  it('recognizes straight segment and circle deterministically', () => {
    const line = Array.from({ length: 15 }, (_, i) => pt(i * 10, 20));
    expect(recognizeGeometricShape(line, '#000', 2, 'layer-content')?.shapeType).toBe('segment');

    const circle = Array.from({ length: 36 }, (_, i) => {
      const a = (i / 35) * Math.PI * 2;
      return pt(150 + 60 * Math.cos(a), 150 + 60 * Math.sin(a));
    });
    expect(recognizeGeometricShape(circle, '#000', 2, 'layer-content')?.shapeType).toBe('circle');
  });

  it('splits stroke with partial eraser', () => {
    const pts = Array.from({ length: 20 }, (_, i) => pt(i * 10, 0));
    const stroke = {
      id: 's1',
      layerId: 'layer-content',
      penType: 'ballpoint' as const,
      color: '#000',
      opacity: 1,
      width: 2,
      smoothing: 0,
      stabilization: 0,
      points: pts,
      bbox: computeStrokeBBox(pts, 2),
      timestamp: 0,
    };
    const parts = splitStrokeByEraser(stroke, 100, 0, 12);
    expect(parts.length).toBe(2);
  });
});

describe('Graph & Calculus Engine', () => {
  it('computes symbolic derivative, roots, critical points, and Simpson integral', () => {
    const fn = compileExpression('x^2 - 4')!;
    expect(trySymbolicDerivative('x^2 - 4').exact).toBe(true);
    const roots = findRootsApprox(fn, -5, 5);
    expect(roots.length).toBe(2);
    expect(roots[0]).toBeCloseTo(-2, 2);
    expect(roots[1]).toBeCloseTo(2, 2);
    const crits = findCriticalPointsApprox(fn, -3, 3);
    expect(crits.some((c) => c.kind === 'min' && Math.abs(c.x) < 0.05)).toBe(true);
    const integral = simpsonIntegral(compileExpression('x^2')!, 0, 3);
    expect(integral).toBeCloseTo(9, 3);
  });
});

describe('DYNSK fx-880 Scientific Calculator', () => {
  it('evaluates expressions in DEG/RAD, exact fractions, combinatorics, solvers, and bases', () => {
    expect(evaluateScientific('sin(30) + sqrt(16)', true)).toBe('4.5');
    expect(toExactFraction(0.75)?.text).toBe('3/4');
    expect(toExactFraction(0.5)?.text).toBe('1/2');
    expect(nCr(5, 2)).toBe(10);
    expect(nPr(5, 2)).toBe(20);
    expect(solveQuadratic(1, -3, 2)).toContain('2.0000');
    expect(solveCubic(1, -6, 11, -6)).toContain('1.000');
    expect(solve2x2(2, 1, 5, 1, -1, 1)).toContain('x = 2.0000');
    expect(solve3x3([1, 0, 0, 2], [0, 1, 0, 3], [0, 0, 1, 4])).toContain('x=2.000, y=3.000, z=4.000');
    expect(solveQuadraticInequality(1, -3, 2, '<')).toContain('(1.000; 2.000)');
    expect(convertBase('255', 10, 16)).toBe('FF');
  });

  it('computes stats, matrix determinants, and vector dot/cross products', () => {
    const st = computeStats([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(st.mean).toBe(5);
    expect(st.popStd).toBeCloseTo(2, 5);
    expect(matrixDet2x2([2, 1, 3, 4])).toBe(5);
    expect(matrixDet3x3([1, 2, 0, 3, 1, 1, 0, 2, 2])).toBe(-12);
    expect(vectorDot([1, 2, 3], [4, 0, -2])).toBe(-2);
    expect(vectorCross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
  });
});

describe('Geometry Ruler Snapping', () => {
  it('snaps points onto the ruler edge and snaps polar angles to 15 degrees', () => {
    const ruler = { x: 100, y: 200, angle: 0, length: 400 };
    const hit = snapPointToRulerEdge(250, 208, ruler, 20);
    expect(hit.snapped).toBe(true);
    expect(hit.y).toBeCloseTo(200, 4);
    expect(hit.x).toBeCloseTo(250, 4);
    const miss = snapPointToRulerEdge(250, 260, ruler, 20);
    expect(miss.snapped).toBe(false);
    expect(snapAngle(43)).toBe(45);
    expect(snapAngle(43, true)).toBe(43);
  });
});

describe('Chemistry & Biology Labs', () => {
  it('balances chemical equations with Gaussian elimination', () => {
    expect(balanceEquation('H2 + O2 -> H2O').balanced).toBe('2H2 + O2 → 2H2O');
    expect(balanceEquation('Fe + O2 -> Fe2O3').balanced).toBe('4Fe + 3O2 → 2Fe2O3');
    expect(balanceEquation('Al + HCl -> AlCl3 + H2').balanced).toBe('2Al + 6HCl → 2AlCl3 + 3H2');
    expect(electronConfiguration(6)).toBe('1s2 2s2 2p2');
  });

  it('computes monohybrid Punnett square ratios', () => {
    const res = computePunnettSquare('Aa', 'Aa');
    expect(res.genotypeCounts).toEqual({ AA: 1, Aa: 2, aa: 1 });
  });
});

describe('Shortcuts & Storage Serialization', () => {
  it('detects shortcut conflicts and normalizes combos', () => {
    const defaults = getDefaultShortcuts();
    expect(normalizeCombo('ctrl+z')).toBe('Ctrl+Z');
    expect(findShortcutConflict(defaults, 'tool.pen', 'E')).toBe('tool.eraser');
    expect(findShortcutConflict(defaults, 'tool.pen', 'Q')).toBeNull();
  });

  it('round-trips project JSON cleanly', () => {
    const lesson = createDefaultLesson('Kiểm thử');
    const json = serializeProjectJSON(lesson);
    const parsed = parseProjectJSON(json);
    expect(parsed.title).toBe('Kiểm thử');
    expect(parsed.pages.length).toBe(1);
  });
});

describe('Portrait A4 Default & Page Orientation', () => {
  it('defaults to Portrait A4 ruled paper and toggles cleanly to Landscape and back', () => {
    const lesson = createDefaultLesson('Giấy dọc');
    expect(lesson.pages[0].width).toBe(PORTRAIT_SIZE.width);
    expect(lesson.pages[0].height).toBe(PORTRAIT_SIZE.height);
    expect(lesson.pages[0].paper.orientation).toBe('portrait');
    expect(lesson.pages[0].paper.type).toBe('ruled');

    useBoardStore.getState().setLesson(lesson, true);
    useBoardStore.getState().togglePageOrientation(true);
    let active = useBoardStore.getState().getActivePage();
    expect(active.paper.orientation).toBe('landscape');
    expect(active.width).toBe(LANDSCAPE_SIZE.width);
    expect(active.height).toBe(LANDSCAPE_SIZE.height);

    // addPage inherits landscape orientation & dimensions
    const p2 = useBoardStore.getState().addPage(undefined, undefined, false);
    expect(p2.paper.orientation).toBe('landscape');
    expect(p2.width).toBe(LANDSCAPE_SIZE.width);
    expect(p2.height).toBe(LANDSCAPE_SIZE.height);

    // Toggle back to portrait for all pages
    useBoardStore.getState().togglePageOrientation(true);
    const pages = useBoardStore.getState().lesson.pages;
    expect(pages[0].paper.orientation).toBe('portrait');
    expect(pages[1].paper.orientation).toBe('portrait');
    expect(pages[1].width).toBe(PORTRAIT_SIZE.width);
    expect(pages[1].height).toBe(PORTRAIT_SIZE.height);
  });
});

describe('Security Sanitization & Long Note Mode', () => {
  it('strips scripts, event handlers, and javascript URLs from HTML', () => {
    const dirty = '<p onclick="alert(1)">OK</p><script>evil()</script><a href="javascript:alert(2)">link</a>';
    const clean = sanitizeHTML(dirty);
    expect(clean).toContain('<p>OK</p>');
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
  });

  it('escapes XML/SVG characters and strips prototype pollution keys', () => {
    expect(escapeXml('<text>"a&b"</text>')).toBe('&lt;text&gt;&quot;a&amp;b&quot;&lt;/text&gt;');
    const polluted = JSON.parse('{"safe":1,"__proto__":{"hacked":true},"nested":{"constructor":123,"ok":2}}');
    const cleaned = sanitizeJSONObject(polluted) as Record<string, unknown>;
    expect(cleaned.safe).toBe(1);
    expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false);
    expect((cleaned.nested as Record<string, unknown>).ok).toBe(2);
    expect(Object.prototype.hasOwnProperty.call(cleaned.nested, 'constructor')).toBe(false);
  });

  it('creates a seamless Long Note lesson and extends vertically without page breaks', () => {
    const note = createLongNoteLesson('Chữa đề');
    expect(note.mode).toBe('long-note');
    expect(note.pages.length).toBe(1);
    expect(note.pages[0].height).toBe(LONG_NOTE_INITIAL_HEIGHT);
    useBoardStore.getState().setLesson(note, true);
    useBoardStore.getState().extendLongNotePage(note.pages[0].id, 1000);
    expect(useBoardStore.getState().lesson.pages[0].height).toBe(LONG_NOTE_INITIAL_HEIGHT + 1000);
  });
});

describe('GeoGebra Geometry Engine & Fast-Swipe Eraser', () => {
  it('computes exact line-line intersection respecting segment bounds', () => {
    const s1 = { objId: '1', kind: 'segment' as const, x1: 0, y1: 0, x2: 100, y2: 100 };
    const s2 = { objId: '2', kind: 'segment' as const, x1: 0, y1: 100, x2: 100, y2: 0 };
    const hit = computeLineLineIntersection(s1, s2);
    expect(hit?.x).toBeCloseTo(50, 4);
    expect(hit?.y).toBeCloseTo(50, 4);

    // Parallel segments -> null
    const p1 = { objId: '3', kind: 'segment' as const, x1: 0, y1: 0, x2: 100, y2: 0 };
    const p2 = { objId: '4', kind: 'segment' as const, x1: 0, y1: 20, x2: 100, y2: 20 };
    expect(computeLineLineIntersection(p1, p2)).toBeNull();
  });

  it('computes exact angle bisector, perpendicular foot, and parallel line', () => {
    // 90° angle at origin B(0,0) between A(100,0) and C(0,100)
    const bis = computeBisectorGeometry({ x: 100, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 100 });
    expect(bis.angleDeg).toBeCloseTo(90, 3);
    expect(bis.dirX).toBeCloseTo(Math.SQRT1_2, 4);
    expect(bis.dirY).toBeCloseTo(Math.SQRT1_2, 4);

    // Foot of P(40, 50) onto horizontal line y = 0 is (40, 0)
    const perp = computePerpendicularFromLine(0, 0, 100, 0, { x: 40, y: 50 });
    expect(perp.foot.x).toBeCloseTo(40, 4);
    expect(perp.foot.y).toBeCloseTo(0, 4);

    // Parallel to horizontal line through (20, 80) stays at y = 80
    const para = computeParallelFromLine(0, 0, 100, 0, { x: 20, y: 80 });
    expect(para.ay).toBeCloseTo(80, 4);
    expect(para.by).toBeCloseTo(80, 4);
  });

  it('assigns next unused uppercase point label', () => {
    const mkPt = (label: string): ShapeObject => ({
      id: `p_${label}`,
      type: 'shape',
      shapeType: 'point',
      layerId: 'layer-content',
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      rotation: 0,
      opacity: 1,
      strokeColor: '#000',
      fillColor: '#000',
      strokeWidth: 2,
      label,
      timestamp: 0,
    });
    expect(getNextPointLabel([])).toBe('A');
    expect(getNextPointLabel([mkPt('A'), mkPt('B')])).toBe('C');
    expect(getNextPointLabel([mkPt('A'), mkPt('C')])).toBe('B');
  });

  it('eraseAlongSegment catches both strokes and shapes along a fast swipe', () => {
    const stroke = {
      id: 'st1',
      layerId: 'layer-content',
      penType: 'ballpoint' as const,
      color: '#000',
      opacity: 1,
      width: 3,
      smoothing: 0,
      stabilization: 0,
      points: [pt(50, 0), pt(50, 100)],
      bbox: computeStrokeBBox([pt(50, 0), pt(50, 100)], 3),
      timestamp: 0,
    };
    const seg: ShapeObject = {
      id: 'seg1',
      type: 'shape',
      shapeType: 'segment',
      layerId: 'layer-content',
      x: 150,
      y: 0,
      x2: 150,
      y2: 100,
      width: 0,
      height: 100,
      rotation: 0,
      opacity: 1,
      strokeColor: '#000',
      fillColor: 'transparent',
      strokeWidth: 2.5,
      timestamp: 0,
    };
    // Fast horizontal swipe jumping straight from x=0 to x=200 at y=50
    const res = eraseAlongSegment('stroke', [stroke], [seg], 0, 50, 200, 50, 12);
    expect(res.changed).toBe(true);
    expect(res.strokes.length).toBe(0);
    expect(res.objects.length).toBe(0);
  });
});

