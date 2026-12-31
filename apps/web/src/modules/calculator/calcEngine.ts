import { evaluate } from 'mathjs';

export function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) return NaN;
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export function nCr(n: number, r: number): number {
  if (r < 0 || r > n || !Number.isInteger(n) || !Number.isInteger(r)) return NaN;
  return Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
}

export function nPr(n: number, r: number): number {
  if (r < 0 || r > n || !Number.isInteger(n) || !Number.isInteger(r)) return NaN;
  return Math.round(factorial(n) / factorial(n - r));
}

export function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

export function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs((Math.round(a) * Math.round(b)) / gcd(a, b));
}

/**
 * Exact rational fraction approximation for S<->D / FORMAT button (continued fractions).
 */
export function toExactFraction(value: number, maxDen = 10000): { num: number; den: number; text: string } | null {
  if (!Number.isFinite(value)) return null;
  if (Math.abs(value - Math.round(value)) < 1e-10) {
    const n = Math.round(value);
    return { num: n, den: 1, text: String(n) };
  }
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);
  let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
  let b = x;
  for (let i = 0; i < 24; i++) {
    const a = Math.floor(b);
    const auxH = h1;
    h1 = a * h1 + h2;
    h2 = auxH;
    const auxK = k1;
    k1 = a * k1 + k2;
    k2 = auxK;
    if (k1 > maxDen) return null;
    if (Math.abs(x - h1 / k1) < 1e-9) {
      return { num: sign * h1, den: k1, text: `${sign * h1}/${k1}` };
    }
    const rem = b - a;
    if (rem < 1e-12) break;
    b = 1 / rem;
  }
  return null;
}

export function evaluateScientific(expr: string, degMode: boolean, ans = 0, xVal = 0): string {
  try {
    const clean = expr
      .replace(/×10\^/g, '*10^')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√\(/g, 'sqrt(')
      .replace(/ln\(/g, 'log(')
      .replace(/log\(/g, 'log10(')
      .replace(/Ans/g, `(${ans})`)
      .replace(/(\d+)!/g, 'fact($1)');

    const scope: Record<string, unknown> = {
      x: xVal,
      nCr,
      nPr,
      gcd,
      lcm,
      fact: factorial,
      ...(degMode
        ? {
            sin: (v: number) => Math.sin((v * Math.PI) / 180),
            cos: (v: number) => Math.cos((v * Math.PI) / 180),
            tan: (v: number) => Math.tan((v * Math.PI) / 180),
            asin: (v: number) => (Math.asin(v) * 180) / Math.PI,
            acos: (v: number) => (Math.acos(v) * 180) / Math.PI,
            atan: (v: number) => (Math.atan(v) * 180) / Math.PI,
          }
        : {}),
    };
    const res = evaluate(clean, scope);
    if (typeof res === 'number') {
      if (!Number.isFinite(res)) return 'Math ERROR';
      const rounded = Math.abs(res) < 1e-12 ? 0 : res;
      return Number(rounded.toPrecision(12)).toString();
    }
    return String(res);
  } catch {
    return 'Syntax ERROR';
  }
}

export function numericalDerivAt(expr: string, x0: number, degMode: boolean): string {
  const h = 1e-5;
  const f1 = Number(evaluateScientific(expr, degMode, 0, x0 + h));
  const f0 = Number(evaluateScientific(expr, degMode, 0, x0 - h));
  if (!Number.isFinite(f1) || !Number.isFinite(f0)) return 'Math ERROR';
  const d = (f1 - f0) / (2 * h);
  return Number(d.toPrecision(10)).toString();
}

export function numericalIntegralCalc(expr: string, a: number, b: number, degMode: boolean, n = 200): string {
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  const f = (x: number) => Number(evaluateScientific(expr, degMode, 0, x));
  let sum = f(a) + f(b);
  for (let i = 1; i < steps; i++) {
    const y = f(a + i * h);
    if (!Number.isFinite(y)) return 'Math ERROR';
    sum += (i % 2 === 0 ? 2 : 4) * y;
  }
  const val = (h / 3) * sum;
  return Number(val.toPrecision(10)).toString();
}

export function solveQuadratic(a: number, b: number, c: number): string {
  if (a === 0) {
    if (b === 0) return c === 0 ? 'Vô số nghiệm' : 'Vô nghiệm';
    return `x = ${(-c / b).toFixed(4)}`;
  }
  const delta = b * b - 4 * a * c;
  if (delta > 0) {
    const x1 = (-b + Math.sqrt(delta)) / (2 * a);
    const x2 = (-b - Math.sqrt(delta)) / (2 * a);
    return `x₁ = ${x1.toFixed(4)},  x₂ = ${x2.toFixed(4)}`;
  }
  if (delta === 0) {
    return `Nghiệm kép: x = ${(-b / (2 * a)).toFixed(4)}`;
  }
  const re = -b / (2 * a);
  const im = Math.sqrt(-delta) / (2 * a);
  return `x₁,₂ = ${re.toFixed(3)} ± ${im.toFixed(3)}i`;
}

export function solveCubic(a: number, b: number, c: number, d: number): string {
  if (Math.abs(a) < 1e-12) return solveQuadratic(b, c, d);
  // Normalize x^3 + px^2 + qx + r = 0 via depressed cubic (Cardano / trigonometric)
  const B = b / a;
  const C = c / a;
  const D = d / a;
  const p = C - (B * B) / 3;
  const q = (2 * B * B * B) / 27 - (B * C) / 3 + D;
  const disc = (q * q) / 4 + (p * p * p) / 27;

  if (disc > 1e-12) {
    const u = Math.cbrt(-q / 2 + Math.sqrt(disc));
    const v = Math.cbrt(-q / 2 - Math.sqrt(disc));
    const x1 = u + v - B / 3;
    const re = -(u + v) / 2 - B / 3;
    const im = (Math.sqrt(3) / 2) * Math.abs(u - v);
    return `x₁ = ${x1.toFixed(4)} | x₂,₃ = ${re.toFixed(3)} ± ${im.toFixed(3)}i`;
  }
  if (Math.abs(disc) <= 1e-12) {
    const u = Math.cbrt(-q / 2);
    const x1 = 2 * u - B / 3;
    const x2 = -u - B / 3;
    return `x₁ = ${x1.toFixed(4)},  x₂ = x₃ = ${x2.toFixed(4)}`;
  }
  const rho = Math.sqrt((-p * p * p) / 27);
  const theta = Math.acos(Math.max(-1, Math.min(1, -q / (2 * rho))));
  const m = 2 * Math.sqrt(-p / 3);
  const roots = [0, 1, 2].map((k) => m * Math.cos((theta + 2 * Math.PI * k) / 3) - B / 3);
  roots.sort((x, y) => x - y);
  return roots.map((r, i) => `x${i + 1}=${r.toFixed(3)}`).join(', ');
}

export function solve2x2(a1: number, b1: number, c1: number, a2: number, b2: number, c2: number): string {
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-12) return 'Hệ vô nghiệm / vô số nghiệm';
  const x = (c1 * b2 - c2 * b1) / det;
  const y = (a1 * c2 - a2 * c1) / det;
  return `x = ${x.toFixed(4)},  y = ${y.toFixed(4)}`;
}

export function matrixDet2x2(m: [number, number, number, number]): number {
  return m[0] * m[3] - m[1] * m[2];
}

export function matrixDet3x3(m: number[]): number {
  const [a, b, c, d, e, f, g, h, i] = m;
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

export function solve3x3(
  r1: [number, number, number, number],
  r2: [number, number, number, number],
  r3: [number, number, number, number]
): string {
  const D = matrixDet3x3([r1[0], r1[1], r1[2], r2[0], r2[1], r2[2], r3[0], r3[1], r3[2]]);
  if (Math.abs(D) < 1e-12) return 'Hệ vô nghiệm / vô số nghiệm';
  const Dx = matrixDet3x3([r1[3], r1[1], r1[2], r2[3], r2[1], r2[2], r3[3], r3[1], r3[2]]);
  const Dy = matrixDet3x3([r1[0], r1[3], r1[2], r2[0], r2[3], r2[2], r3[0], r3[3], r3[2]]);
  const Dz = matrixDet3x3([r1[0], r1[1], r1[3], r2[0], r2[1], r2[3], r3[0], r3[1], r3[3]]);
  return `x=${(Dx / D).toFixed(3)}, y=${(Dy / D).toFixed(3)}, z=${(Dz / D).toFixed(3)}`;
}

export function solveQuadraticInequality(a: number, b: number, c: number, op: '>' | '>=' | '<' | '<='): string {
  if (a === 0) return 'Nhập a ≠ 0';
  const delta = b * b - 4 * a * c;
  const wantPos = op === '>' || op === '>=';
  const strict = op === '>' || op === '<';
  const open = strict ? '(' : '[';
  const close = strict ? ')' : ']';

  if (delta < 0) {
    return (a > 0) === wantPos ? 'Mọi x ∈ ℝ' : 'Vô nghiệm';
  }
  if (delta === 0) {
    const r = -b / (2 * a);
    if ((a > 0) === wantPos) return strict ? `x ≠ ${r.toFixed(3)}` : 'Mọi x ∈ ℝ';
    return strict ? 'Vô nghiệm' : `x = ${r.toFixed(3)}`;
  }
  const x1 = (-b - Math.sqrt(delta)) / (2 * a);
  const x2 = (-b + Math.sqrt(delta)) / (2 * a);
  const lo = Math.min(x1, x2);
  const hi = Math.max(x1, x2);
  if ((a > 0) === wantPos) {
    return `x ∈ (-∞; ${lo.toFixed(3)}${close} ∪ ${open}${hi.toFixed(3)}; +∞)`;
  }
  return `x ∈ ${open}${lo.toFixed(3)}; ${hi.toFixed(3)}${close}`;
}

export function computeStats(values: number[]): {
  n: number;
  sum: number;
  sumSq: number;
  mean: number;
  popStd: number;
  sampleStd: number;
  min: number;
  median: number;
  max: number;
} {
  const valid = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const n = valid.length;
  if (n === 0) return { n: 0, sum: 0, sumSq: 0, mean: 0, popStd: 0, sampleStd: 0, min: 0, median: 0, max: 0 };
  const sum = valid.reduce((a, b) => a + b, 0);
  const sumSq = valid.reduce((a, b) => a + b * b, 0);
  const mean = sum / n;
  const variance = valid.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const sampleVar = n > 1 ? valid.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
  return {
    n,
    sum,
    sumSq,
    mean,
    popStd: Math.sqrt(variance),
    sampleStd: Math.sqrt(sampleVar),
    min: valid[0],
    median,
    max: valid[n - 1],
  };
}

export function vectorDot(u: [number, number, number], v: [number, number, number]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

export function vectorCross(u: [number, number, number], v: [number, number, number]): [number, number, number] {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

export function vectorMag(u: [number, number, number]): number {
  return Math.hypot(u[0], u[1], u[2]);
}

export function tableValues(expr: string, start: number, end: number, step: number, degMode: boolean): { x: number; fx: string }[] {
  const rows: { x: number; fx: string }[] = [];
  if (step <= 0 || end < start) return rows;
  for (let x = start; x <= end + 1e-9 && rows.length < 30; x += step) {
    rows.push({ x: Number(x.toFixed(4)), fx: evaluateScientific(expr, degMode, 0, x) });
  }
  return rows;
}

export function convertBase(value: string, fromBase: number, toBase: number): string {
  const n = parseInt(value, fromBase);
  if (Number.isNaN(n)) return 'ERR';
  return n.toString(toBase).toUpperCase();
}
