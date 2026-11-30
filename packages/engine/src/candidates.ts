import { bit } from './bitmask.js';
import { InvalidPuzzleError } from './errors.js';
import { STANDARD_9, type Variant } from './geometry.js';
import type { Grid } from './grid.js';
import type { Step } from './step.js';

export interface CandidateState {
  variant: Variant;
  values: Uint8Array;
  /** Candidate bitmask per cell; 0 for solved cells. */
  cands: Uint16Array;
}

export function createCandidateState(grid: Grid, variant: Variant = STANDARD_9): CandidateState {
  const { cellCount, allMask, houses, peers } = variant.geometry;
  const values = Uint8Array.from(grid);
  for (const h of houses) {
    let seen = 0;
    for (const c of h.cells) {
      const d = values[c]!;
      if (d === 0) continue;
      if (seen & bit(d)) throw new InvalidPuzzleError(`duplicate ${d} in ${h.kind} ${h.index + 1}`);
      seen |= bit(d);
    }
  }
  const cands = new Uint16Array(cellCount);
  for (let c = 0; c < cellCount; c++) {
    if (values[c] !== 0) continue;
    let m = allMask;
    for (const p of peers[c]!) if (values[p] !== 0) m &= ~bit(values[p]!);
    cands[c] = m;
  }
  for (const k of variant.constraints) {
    if (!k.prune(values, cands, variant.geometry)) throw new InvalidPuzzleError('givens violate a variant constraint');
  }
  return { variant, values, cands };
}

export function cloneState(s: CandidateState): CandidateState {
  return { variant: s.variant, values: s.values.slice(), cands: s.cands.slice() };
}

export function applyStep(s: CandidateState, step: Step): void {
  const { peers } = s.variant.geometry;
  for (const { cell, digit } of step.placements) {
    s.values[cell] = digit;
    s.cands[cell] = 0;
    for (const p of peers[cell]!) s.cands[p]! &= ~bit(digit);
  }
  for (const { cell, digit } of step.eliminations) s.cands[cell]! &= ~bit(digit);
}
