/**
 * Real deterministic chemical equation parser & Gaussian-elimination balancer.
 */

export function parseFormula(formula: string): Record<string, number> {
  const stack: Record<string, number>[] = [{}];
  const regex = /([A-Z][a-z]*)|(\()|(\))|(\d+)/g;
  let match: RegExpExecArray | null;
  let lastToken: string | null = null;

  while ((match = regex.exec(formula)) !== null) {
    if (match[1]) {
      const el = match[1];
      const top = stack[stack.length - 1];
      top[el] = (top[el] ?? 0) + 1;
      lastToken = el;
    } else if (match[2]) {
      stack.push({});
      lastToken = null;
    } else if (match[3]) {
      const group = stack.pop();
      if (!group || stack.length === 0) throw new Error('Ngoặc không khớp trong công thức.');
      lastToken = '__group__';
      // Peek multiplier immediately after ')'
      const rest = formula.slice(regex.lastIndex);
      const numMatch = /^\d+/.exec(rest);
      const mult = numMatch ? parseInt(numMatch[0], 10) : 1;
      if (numMatch) regex.lastIndex += numMatch[0].length;
      const top = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(group)) {
        top[el] = (top[el] ?? 0) + cnt * mult;
      }
      lastToken = null;
    } else if (match[4] && lastToken) {
      const n = parseInt(match[4], 10);
      const top = stack[stack.length - 1];
      top[lastToken] = (top[lastToken] ?? 0) + (n - 1);
      lastToken = null;
    }
  }
  if (stack.length !== 1) throw new Error('Ngoặc không đóng.');
  return stack[0];
}

function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

function lcm(a: number, b: number): number {
  return Math.abs((a * b) / gcd(a, b));
}

export function balanceEquation(equation: string): { balanced: string; coeffs: number[] } {
  const parts = equation.split(/->|→|=/);
  if (parts.length !== 2) {
    throw new Error('Phương trình phải có dạng "A + B -> C + D".');
  }
  const reactants = parts[0].split('+').map((s) => s.trim()).filter(Boolean);
  const products = parts[1].split('+').map((s) => s.trim()).filter(Boolean);
  const species = [...reactants, ...products];
  const nCols = species.length;

  const parsed = species.map((s) => parseFormula(s));
  const elements = Array.from(new Set(parsed.flatMap((p) => Object.keys(p))));
  const nRows = elements.length;

  // Build matrix of rational numbers [num, den] -> use floats with rational scaling
  const mat: number[][] = elements.map((el) =>
    parsed.map((p, j) => (j < reactants.length ? p[el] ?? 0 : -(p[el] ?? 0)))
  );

  // Gaussian elimination to RREF
  let pivotRow = 0;
  const pivotCols: number[] = [];
  for (let col = 0; col < nCols && pivotRow < nRows; col++) {
    let best = pivotRow;
    for (let r = pivotRow + 1; r < nRows; r++) {
      if (Math.abs(mat[r][col]) > Math.abs(mat[best][col])) best = r;
    }
    if (Math.abs(mat[best][col]) < 1e-10) continue;
    [mat[pivotRow], mat[best]] = [mat[best], mat[pivotRow]];
    const pv = mat[pivotRow][col];
    for (let c = col; c < nCols; c++) mat[pivotRow][c] /= pv;
    for (let r = 0; r < nRows; r++) {
      if (r === pivotRow) continue;
      const factor = mat[r][col];
      if (Math.abs(factor) < 1e-10) continue;
      for (let c = col; c < nCols; c++) mat[r][c] -= factor * mat[pivotRow][c];
    }
    pivotCols.push(col);
    pivotRow++;
  }

  // Set last free variable = 1 and solve pivot vars
  const coeffs = new Array(nCols).fill(0);
  const freeCols: number[] = [];
  for (let c = 0; c < nCols; c++) {
    if (!pivotCols.includes(c)) freeCols.push(c);
  }
  if (freeCols.length === 0) {
    throw new Error('Không tìm được nghiệm cân bằng hợp lệ.');
  }
  freeCols.forEach((c) => { coeffs[c] = 1; });
  pivotCols.forEach((col, r) => {
    let val = 0;
    for (const fc of freeCols) val -= mat[r][fc] * coeffs[fc];
    coeffs[col] = val;
  });

  // Scale float solution to smallest positive integers
  let scale = 1;
  for (const v of coeffs) {
    for (let d = 1; d <= 120; d++) {
      if (Math.abs(v * d - Math.round(v * d)) < 1e-6) {
        scale = lcm(scale, d);
        break;
      }
    }
  }
  let intCoeffs = coeffs.map((v) => Math.round(v * scale));
  if (intCoeffs.every((c) => c <= 0)) intCoeffs = intCoeffs.map((c) => -c);
  if (intCoeffs.some((c) => c <= 0)) {
    throw new Error('Phương trình không thể cân bằng với hệ số nguyên dương.');
  }
  const g = intCoeffs.reduce((acc, c) => gcd(acc, c));
  intCoeffs = intCoeffs.map((c) => c / g);

  const fmtSide = (list: string[], offset: number) =>
    list.map((sp, i) => `${intCoeffs[offset + i] === 1 ? '' : intCoeffs[offset + i]}${sp}`).join(' + ');

  return {
    balanced: `${fmtSide(reactants, 0)} → ${fmtSide(products, reactants.length)}`,
    coeffs: intCoeffs,
  };
}

export function electronConfiguration(Z: number): string {
  const orbitals: [string, number][] = [
    ['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6],
    ['4s', 2], ['3d', 10], ['4p', 6], ['5s', 2], ['4d', 10],
    ['5p', 6], ['6s', 2], ['4f', 14], ['5d', 10], ['6p', 6],
    ['7s', 2], ['5f', 14], ['6d', 10], ['7p', 6],
  ];
  let rem = Z;
  const parts: string[] = [];
  for (const [orb, cap] of orbitals) {
    if (rem <= 0) break;
    const take = Math.min(rem, cap);
    parts.push(`${orb}${take}`);
    rem -= take;
  }
  return parts.join(' ');
}

export const BASIC_ELEMENTS: { z: number; sym: string; name: string; mass: number; cat: string }[] = [
  { z: 1, sym: 'H', name: 'Hydro', mass: 1.008, cat: 'nonmetal' },
  { z: 2, sym: 'He', name: 'Heli', mass: 4.003, cat: 'noble' },
  { z: 3, sym: 'Li', name: 'Liti', mass: 6.94, cat: 'alkali' },
  { z: 4, sym: 'Be', name: 'Beri', mass: 9.012, cat: 'alkaline' },
  { z: 5, sym: 'B', name: 'Bo', mass: 10.81, cat: 'metalloid' },
  { z: 6, sym: 'C', name: 'Cacbon', mass: 12.01, cat: 'nonmetal' },
  { z: 7, sym: 'N', name: 'Nitơ', mass: 14.01, cat: 'nonmetal' },
  { z: 8, sym: 'O', name: 'Oxi', mass: 16.0, cat: 'nonmetal' },
  { z: 9, sym: 'F', name: 'Flo', mass: 19.0, cat: 'halogen' },
  { z: 10, sym: 'Ne', name: 'Neon', mass: 20.18, cat: 'noble' },
  { z: 11, sym: 'Na', name: 'Natri', mass: 22.99, cat: 'alkali' },
  { z: 12, sym: 'Mg', name: 'Magie', mass: 24.31, cat: 'alkaline' },
  { z: 13, sym: 'Al', name: 'Nhôm', mass: 26.98, cat: 'metal' },
  { z: 14, sym: 'Si', name: 'Silic', mass: 28.09, cat: 'metalloid' },
  { z: 15, sym: 'P', name: 'Phốt pho', mass: 30.97, cat: 'nonmetal' },
  { z: 16, sym: 'S', name: 'Lưu huỳnh', mass: 32.06, cat: 'nonmetal' },
  { z: 17, sym: 'Cl', name: 'Clo', mass: 35.45, cat: 'halogen' },
  { z: 18, sym: 'Ar', name: 'Argon', mass: 39.95, cat: 'noble' },
  { z: 19, sym: 'K', name: 'Kali', mass: 39.1, cat: 'alkali' },
  { z: 20, sym: 'Ca', name: 'Canxi', mass: 40.08, cat: 'alkaline' },
  { z: 21, sym: 'Sc', name: 'Scanđi', mass: 44.96, cat: 'transition' },
  { z: 22, sym: 'Ti', name: 'Titan', mass: 47.87, cat: 'transition' },
  { z: 23, sym: 'V', name: 'Vanadi', mass: 50.94, cat: 'transition' },
  { z: 24, sym: 'Cr', name: 'Crom', mass: 52.0, cat: 'transition' },
  { z: 25, sym: 'Mn', name: 'Mangan', mass: 54.94, cat: 'transition' },
  { z: 26, sym: 'Fe', name: 'Sắt', mass: 55.85, cat: 'transition' },
  { z: 27, sym: 'Co', name: 'Coban', mass: 58.93, cat: 'transition' },
  { z: 28, sym: 'Ni', name: 'Niken', mass: 58.69, cat: 'transition' },
  { z: 29, sym: 'Cu', name: 'Đồng', mass: 63.55, cat: 'transition' },
  { z: 30, sym: 'Zn', name: 'Kẽm', mass: 65.38, cat: 'transition' },
  { z: 35, sym: 'Br', name: 'Brom', mass: 79.9, cat: 'halogen' },
  { z: 36, sym: 'Kr', name: 'Kripton', mass: 83.8, cat: 'noble' },
  { z: 47, sym: 'Ag', name: 'Bạc', mass: 107.87, cat: 'transition' },
  { z: 53, sym: 'I', name: 'Iot', mass: 126.9, cat: 'halogen' },
  { z: 56, sym: 'Ba', name: 'Bari', mass: 137.33, cat: 'alkaline' },
  { z: 79, sym: 'Au', name: 'Vàng', mass: 196.97, cat: 'transition' },
  { z: 80, sym: 'Hg', name: 'Thủy ngân', mass: 200.59, cat: 'transition' },
  { z: 82, sym: 'Pb', name: 'Chì', mass: 207.2, cat: 'metal' },
];
