import { expect } from 'vitest';
import { bit } from '../src/bitmask.js';
import { STANDARD_9, type Variant } from '../src/geometry.js';
import type { CandidateState } from '../src/candidates.js';
import type { Step } from '../src/step.js';

/** A state with every cell empty and every candidate open. */
export function emptyState(v: Variant = STANDARD_9): CandidateState {
  const { cellCount, allMask } = v.geometry;
  return { variant: v, values: new Uint8Array(cellCount), cands: new Uint16Array(cellCount).fill(allMask) };
}

/** Limit a cell's candidates to exactly the given digits. */
export function restrict(s: CandidateState, cell: number, digits: number[]): void {
  s.cands[cell] = digits.reduce((m, d) => m | bit(d), 0);
}

/** Remove one digit from the candidates of each listed cell. */
export function removeDigit(s: CandidateState, cells: number[], digit: number): void {
  for (const c of cells) s.cands[c]! &= ~bit(digit);
}

/** Cell indices of the given columns in row r (standard 9x9 width). */
export function cellsInRow(r: number, cols: number[]): number[] {
  return cols.map(c => r * 9 + c);
}

export const elims = (st: Step | null): string[] =>
  st!.eliminations.map(e => `${e.cell}:${e.digit}`).sort();

export const expectElims = (st: Step | null, cells: number[], digits: number[]): void =>
  expect(elims(st)).toEqual(cells.flatMap(c => digits.map(d => `${c}:${d}`)).sort());
