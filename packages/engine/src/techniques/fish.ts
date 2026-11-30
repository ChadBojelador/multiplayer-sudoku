import { bit } from '../bitmask.js';
import type { CandidateState } from '../candidates.js';
import { cellName, houseLabel, type CellDigit, type Step, type Technique, type TechniqueName } from '../step.js';

/** Every k-element combination of `items`, in lexicographic order. */
function combinations<T>(items: readonly T[], k: number): T[][] {
  const out: T[][] = [];
  const pick = (start: number, chosen: T[]): void => {
    if (chosen.length === k) {
      out.push(chosen.slice());
      return;
    }
    for (let i = start; i < items.length; i++) {
      chosen.push(items[i]!);
      pick(i + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return out;
}

/**
 * An n-fish: for one digit, n base lines (all rows or all columns) whose candidates for that digit
 * lie in exactly n cover lines of the other kind. The digit is removed from the rest of the cover lines.
 * Row-based fish are tried before column-based ones.
 */
function findFish(s: CandidateState, n: number, name: TechniqueName): Step | null {
  const { size, houses, housesOfCell } = s.variant.geometry;
  for (const baseKind of ['row', 'col'] as const) {
    const coverKind = baseKind === 'row' ? 'col' : 'row';
    const coverOf = (cell: number): number => housesOfCell[cell]!.find(hi => houses[hi]!.kind === coverKind)!;
    const baseHouses = houses.map((h, hi) => ({ h, hi })).filter(x => x.h.kind === baseKind);
    for (let digit = 1; digit <= size; digit++) {
      const lines = baseHouses
        .map(({ h, hi }) => ({ hi, cells: h.cells.filter(c => s.cands[c]! & bit(digit)) }))
        .filter(l => l.cells.length >= 2 && l.cells.length <= n);
      for (const base of combinations(lines, n)) {
        const covers = [...new Set(base.flatMap(l => l.cells.map(coverOf)))].sort((a, b) => a - b);
        if (covers.length !== n) continue;
        const baseCells = base.flatMap(l => l.cells);
        const eliminations: CellDigit[] = [];
        for (const ci of covers) {
          for (const c of houses[ci]!.cells) {
            if (s.cands[c]! & bit(digit) && !baseCells.includes(c)) eliminations.push({ cell: c, digit });
          }
        }
        if (eliminations.length === 0) continue;
        const label = (hi: number): string => houseLabel(houses[hi]!.kind, houses[hi]!.index);
        const baseLabels = base.map(l => label(l.hi)).join(', ');
        const coverLabels = covers.map(label).join(', ');
        const cells = baseCells.slice().sort((a, b) => a - b);
        return {
          technique: name,
          placements: [],
          eliminations,
          cells,
          digits: [digit],
          houses: [...base.map(l => l.hi), ...covers],
          explanation: `${name}: ${digit} in ${baseLabels} is confined to ${cells.map(c => cellName(c, size)).join(', ')}, which lie in ${coverLabels}, so ${digit} is removed from the rest of ${coverLabels}.`,
        };
      }
    }
  }
  return null;
}

export const xWing: Technique = { name: 'X-Wing', find: s => findFish(s, 2, 'X-Wing') };
export const swordfish: Technique = { name: 'Swordfish', find: s => findFish(s, 3, 'Swordfish') };
