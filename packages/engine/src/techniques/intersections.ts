import { bit } from '../bitmask.js';
import type { CandidateState } from '../candidates.js';
import { cellName, type CellDigit, type Step, type Technique, type TechniqueName } from '../step.js';

const isBox = (kind: string): boolean => kind === 'box';
const isLine = (kind: string): boolean => kind === 'row' || kind === 'col';
const houseLabel = (kind: string, index: number): string => `${kind === 'col' ? 'column' : kind} ${index + 1}`;

/**
 * Shared scan. For each `from` house and digit with 2+ candidate cells, if all of them lie in one
 * `to` house, the digit is eliminated from the rest of that `to` house.
 * Pointing Pair: from = box, to = line. Box-Line Reduction: from = line, to = box.
 */
function intersection(
  s: CandidateState,
  name: TechniqueName,
  fromKind: (kind: string) => boolean,
  toKind: (kind: string) => boolean,
): Step | null {
  const { size, houses, housesOfCell } = s.variant.geometry;
  for (let fi = 0; fi < houses.length; fi++) {
    const from = houses[fi]!;
    if (!fromKind(from.kind)) continue;
    for (let digit = 1; digit <= size; digit++) {
      const cells = from.cells.filter(c => s.cands[c]! & bit(digit));
      if (cells.length < 2) continue;
      for (const ti of housesOfCell[cells[0]!]!) {
        const to = houses[ti]!;
        if (!toKind(to.kind) || !cells.every(c => housesOfCell[c]!.includes(ti))) continue;
        const eliminations: CellDigit[] = to.cells
          .filter(c => !from.cells.includes(c) && s.cands[c]! & bit(digit))
          .map(cell => ({ cell, digit }));
        if (eliminations.length === 0) continue;
        const where = `${cellName(cells[0]!, size)}–${cellName(cells[cells.length - 1]!, size)}`;
        return {
          technique: name,
          placements: [],
          eliminations,
          cells,
          digits: [digit],
          houses: [fi, ti],
          explanation: `${name}: in ${houseLabel(from.kind, from.index)}, ${digit} can only go in ${where}, so ${digit} is removed from the rest of ${houseLabel(to.kind, to.index)}.`,
        };
      }
    }
  }
  return null;
}

export const pointingPair: Technique = {
  name: 'Pointing Pair',
  find: s => intersection(s, 'Pointing Pair', isBox, isLine),
};

export const boxLineReduction: Technique = {
  name: 'Box-Line Reduction',
  find: s => intersection(s, 'Box-Line Reduction', isLine, isBox),
};
