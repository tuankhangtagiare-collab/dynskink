export type PunnettResult = {
  parent1Gametes: string[];
  parent2Gametes: string[];
  grid: string[][];
  genotypeCounts: Record<string, number>;
};

export function normalizeGenotype(raw: string): string {
  // Sort alleles per locus so 'aA' becomes 'Aa'
  const chars = raw.split('');
  return chars.sort((a, b) => {
    const la = a.toLowerCase();
    const lb = b.toLowerCase();
    if (la !== lb) return la.localeCompare(lb);
    return a === a.toUpperCase() ? -1 : 1;
  }).join('');
}

export function computePunnettSquare(parent1: string, parent2: string): PunnettResult {
  const g1 = parent1.trim().slice(0, 2).split('');
  const g2 = parent2.trim().slice(0, 2).split('');
  if (g1.length === 0 || g2.length === 0) {
    return { parent1Gametes: [], parent2Gametes: [], grid: [], genotypeCounts: {} };
  }
  const genotypeCounts: Record<string, number> = {};
  const grid = g1.map((a) =>
    g2.map((b) => {
      const child = normalizeGenotype(a + b);
      genotypeCounts[child] = (genotypeCounts[child] ?? 0) + 1;
      return child;
    })
  );
  return { parent1Gametes: g1, parent2Gametes: g2, grid, genotypeCounts };
}
