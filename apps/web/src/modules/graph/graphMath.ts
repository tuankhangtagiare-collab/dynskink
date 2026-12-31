import { compile, derivative } from 'mathjs';

export type CompiledFn = (x: number) => number;

export function compileExpression(expr: string): CompiledFn | null {
  try {
    const code = compile(expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/ln\(/g, 'log('));
    return (x: number) => {
      try {
        const val = code.evaluate({ x, e: Math.E, pi: Math.PI });
        return typeof val === 'number' && Number.isFinite(val) ? val : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

export function trySymbolicDerivative(expr: string): { latex: string; text: string; exact: boolean } {
  try {
    const d = derivative(expr, 'x');
    return { latex: d.toTex(), text: d.toString(), exact: true };
  } catch {
    return { latex: '', text: 'Không thể đạo hàm ký hiệu (dùng xấp xỉ số)', exact: false };
  }
}

export function numericalDerivative(fn: CompiledFn, x: number, h = 1e-5): number {
  return (fn(x + h) - fn(x - h)) / (2 * h);
}

export function simpsonIntegral(fn: CompiledFn, a: number, b: number, n = 400): number {
  if (a === b) return 0;
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < steps; i++) {
    const y = fn(a + i * h);
    if (!Number.isFinite(y)) return NaN;
    sum += (i % 2 === 0 ? 2 : 4) * y;
  }
  return (h / 3) * sum;
}

export function findRootsApprox(fn: CompiledFn, xMin: number, xMax: number, samples = 320): number[] {
  const roots: number[] = [];
  const step = (xMax - xMin) / samples;
  let prevX = xMin;
  let prevY = fn(prevX);

  for (let i = 1; i <= samples; i++) {
    const x = xMin + i * step;
    const y = fn(x);
    if (Number.isFinite(prevY) && Number.isFinite(y)) {
      if (Math.abs(y) < 1e-9) {
        roots.push(x);
      } else if (prevY * y < 0) {
        // Bisection refinement
        let lo = prevX;
        let hi = x;
        let fLo = prevY;
        for (let k = 0; k < 28; k++) {
          const mid = (lo + hi) / 2;
          const fMid = fn(mid);
          if (!Number.isFinite(fMid)) break;
          if (fLo * fMid <= 0) {
            hi = mid;
          } else {
            lo = mid;
            fLo = fMid;
          }
        }
        const root = (lo + hi) / 2;
        if (!roots.some((r) => Math.abs(r - root) < 1e-3)) {
          roots.push(root);
        }
      }
    }
    prevX = x;
    prevY = y;
  }
  return roots;
}

export function findCriticalPointsApprox(fn: CompiledFn, xMin: number, xMax: number): { x: number; y: number; kind: 'max' | 'min' | 'saddle' }[] {
  const df = (x: number) => numericalDerivative(fn, x);
  const xs = findRootsApprox(df, xMin, xMax, 240);
  return xs
    .map((x) => {
      const y = fn(x);
      const d2 = (df(x + 1e-4) - df(x - 1e-4)) / 2e-4;
      const kind: 'max' | 'min' | 'saddle' = d2 < -1e-4 ? 'max' : d2 > 1e-4 ? 'min' : 'saddle';
      return { x, y, kind };
    })
    .filter((pt) => Number.isFinite(pt.y));
}

export function valueTable(fn: CompiledFn, xMin: number, xMax: number, step = 1): { x: number; y: number }[] {
  const rows: { x: number; y: number }[] = [];
  if (step <= 0) return rows;
  for (let x = xMin; x <= xMax + 1e-9 && rows.length < 30; x += step) {
    rows.push({ x: Number(x.toFixed(4)), y: fn(x) });
  }
  return rows;
}
