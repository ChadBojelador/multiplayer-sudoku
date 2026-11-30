import { bit, popcount, singleDigit } from './bitmask.js';
import type { Geometry, Variant } from './geometry.js';
import { STANDARD_9 } from './geometry.js';
import type { Grid } from './grid.js';
import type { Rng } from './rng.js';

/** Place digit d in cell and remove it from every peer. False on contradiction. */
function assign(values: Uint8Array, cands: Uint16Array, g: Geometry, cell: number, d: number): boolean {
  const m = bit(d);
  values[cell] = d;
  cands[cell] = m;
  for (const p of g.peers[cell]!) {
    if ((cands[p]! & m) === 0) continue;
    cands[p] = cands[p]! & ~m;
    if (cands[p] === 0) return false;
  }
  return true;
}

/** Naked singles, hidden singles and variant constraints to fixpoint. False on contradiction. */
function propagate(values: Uint8Array, cands: Uint16Array, variant: Variant): boolean {
  const g = variant.geometry;
  for (;;) {
    let changed = false;
    for (let cell = 0; cell < g.cellCount; cell++) {
      if (cands[cell] === 0) return false;
      if (values[cell] !== 0) continue;
      const d = singleDigit(cands[cell]!);
      if (d !== 0) {
        if (!assign(values, cands, g, cell, d)) return false;
        changed = true;
      }
    }
    for (const house of g.houses) {
      for (let d = 1; d <= g.size; d++) {
        const m = bit(d);
        let count = 0;
        let at = -1;
        for (const cell of house.cells) {
          if (cands[cell]! & m) {
            count++;
            at = cell;
          }
        }
        if (count === 0) return false;
        if (count === 1 && values[at] === 0) {
          if (!assign(values, cands, g, at, d)) return false;
          changed = true;
        }
      }
    }
    if (!changed && variant.constraints.length > 0) {
      const before = cands.slice();
      for (const c of variant.constraints) if (!c.prune(values, cands, g)) return false;
      changed = before.some((m, i) => m !== cands[i]);
    }
    if (!changed) return true;
  }
}

/** Depth-first search; `onSolution` returns true to stop the search. Returns true if stopped. */
function search(
  values: Uint8Array,
  cands: Uint16Array,
  variant: Variant,
  rng: Rng | undefined,
  onSolution: (values: Uint8Array) => boolean,
): boolean {
  if (!propagate(values, cands, variant)) return false;
  const g = variant.geometry;
  let best = -1;
  let bestCount = Infinity;
  for (let cell = 0; cell < g.cellCount; cell++) {
    if (values[cell] !== 0) continue;
    const n = popcount(cands[cell]!);
    if (n < bestCount) {
      bestCount = n;
      best = cell;
    }
  }
  if (best === -1) return onSolution(values);

  const digits: number[] = [];
  for (let d = 1; d <= g.size; d++) if (cands[best]! & bit(d)) digits.push(d);
  if (rng) rng.shuffle(digits);
  for (const d of digits) {
    const v = values.slice();
    const c = cands.slice();
    if (assign(v, c, g, best, d) && search(v, c, variant, rng, onSolution)) return true;
  }
  return false;
}

/** Builds the initial state from givens; null if the givens conflict. */
function initState(puzzle: Grid, g: Geometry): { values: Uint8Array; cands: Uint16Array } | null {
  const values = new Uint8Array(g.cellCount);
  const cands = new Uint16Array(g.cellCount).fill(g.allMask);
  for (let i = 0; i < g.cellCount; i++) {
    if (puzzle[i] !== 0) {
      values[i] = puzzle[i]!;
      cands[i] = bit(puzzle[i]!);
    }
  }
  for (let i = 0; i < g.cellCount; i++) {
    if (puzzle[i] !== 0 && !assign(values, cands, g, i, puzzle[i]!)) return null;
  }
  return { values, cands };
}

/** Solves the puzzle, returning a new grid or null. With `rng`, branch order is shuffled. */
export function solve(puzzle: Grid, opts: { variant?: Variant; rng?: Rng } = {}): Grid | null {
  const variant = opts.variant ?? STANDARD_9;
  const state = initState(puzzle, variant.geometry);
  if (!state) return null;
  let result: Grid | null = null;
  search(state.values, state.cands, variant, opts.rng, v => {
    result = v.slice();
    return true;
  });
  return result;
}

/** Counts solutions, stopping as soon as `limit` (default 2) is reached. */
export function countSolutions(puzzle: Grid, opts: { variant?: Variant; limit?: number } = {}): number {
  const variant = opts.variant ?? STANDARD_9;
  const limit = opts.limit ?? 2;
  const state = initState(puzzle, variant.geometry);
  if (!state) return 0;
  let count = 0;
  search(state.values, state.cands, variant, undefined, () => ++count >= limit);
  return count;
}
