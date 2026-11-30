import { bit, digitsOf, popcount } from '../bitmask.js';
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

function listCells(cells: number[], size: number): string {
  const names = cells.map(c => cellName(c, size));
  return names.length === 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

function listDigits(digits: number[], joiner: 'and' | 'or'): string {
  return digits.length === 2
    ? digits.join(` ${joiner} `)
    : `${digits.slice(0, -1).join(', ')}, ${joiner} ${digits[digits.length - 1]}`;
}

/**
 * k cells of one house whose candidates together are exactly k digits. Those digits are removed from
 * every other cell in every house the k cells all share.
 */
function nakedSubset(s: CandidateState, k: number, name: TechniqueName): Step | null {
  const { size, houses, housesOfCell } = s.variant.geometry;
  for (const house of houses) {
    const open = house.cells.filter(c => popcount(s.cands[c]!) >= 2 && popcount(s.cands[c]!) <= k);
    for (const cells of combinations(open, k)) {
      const union = cells.reduce((m, c) => m | s.cands[c]!, 0);
      if (popcount(union) !== k) continue;
      const shared = housesOfCell[cells[0]!]!.filter(hi => cells.every(c => housesOfCell[c]!.includes(hi)));
      const seen = new Set<number>();
      const eliminations: CellDigit[] = [];
      for (const hi of shared) {
        for (const c of houses[hi]!.cells) {
          if (cells.includes(c) || seen.has(c)) continue;
          seen.add(c);
          for (const digit of digitsOf(s.cands[c]! & union)) eliminations.push({ cell: c, digit });
        }
      }
      if (eliminations.length === 0) continue;
      const digits = digitsOf(union);
      const where = shared.map(hi => houseLabel(houses[hi]!.kind, houses[hi]!.index)).join(' and ');
      return {
        technique: name,
        placements: [],
        eliminations,
        cells,
        digits,
        houses: shared,
        explanation: `${name}: ${listCells(cells, size)} can only be ${listDigits(digits, 'or')}, so ${listDigits(digits, 'and')} are removed from the rest of ${where}.`,
      };
    }
  }
  return null;
}

/**
 * k digits of one house that appear in only k cells of it. Every other digit is removed from those cells.
 */
function hiddenSubset(s: CandidateState, k: number, name: TechniqueName): Step | null {
  const { size, houses } = s.variant.geometry;
  for (let hi = 0; hi < houses.length; hi++) {
    const house = houses[hi]!;
    const cellsOf = new Map<number, number[]>();
    for (let digit = 1; digit <= size; digit++) {
      const cells = house.cells.filter(c => s.cands[c]! & bit(digit));
      if (cells.length >= 1 && cells.length <= k) cellsOf.set(digit, cells);
    }
    for (const digits of combinations([...cellsOf.keys()], k)) {
      const cells = house.cells.filter(c => digits.some(d => cellsOf.get(d)!.includes(c)));
      if (cells.length !== k) continue;
      const keep = digits.reduce((m, d) => m | bit(d), 0);
      const eliminations: CellDigit[] = [];
      for (const c of cells) {
        for (const digit of digitsOf(s.cands[c]! & ~keep)) eliminations.push({ cell: c, digit });
      }
      if (eliminations.length === 0) continue;
      return {
        technique: name,
        placements: [],
        eliminations,
        cells,
        digits,
        houses: [hi],
        explanation: `${name}: in ${houseLabel(house.kind, house.index)}, ${listDigits(digits, 'and')} can only go in ${listCells(cells, size)}, so every other digit is removed from those cells.`,
      };
    }
  }
  return null;
}

export const nakedPair: Technique = { name: 'Naked Pair', find: s => nakedSubset(s, 2, 'Naked Pair') };
export const hiddenPair: Technique = { name: 'Hidden Pair', find: s => hiddenSubset(s, 2, 'Hidden Pair') };
export const nakedTriple: Technique = { name: 'Naked Triple', find: s => nakedSubset(s, 3, 'Naked Triple') };
export const hiddenTriple: Technique = { name: 'Hidden Triple', find: s => hiddenSubset(s, 3, 'Hidden Triple') };
