import { createCandidateState } from './candidates.js';
import { InvalidPuzzleError } from './errors.js';
import { STANDARD_9, type Variant } from './geometry.js';
import type { Grid } from './grid.js';
import { popcount } from './bitmask.js';
import { runTechniques } from './grader.js';
import { cellName, type Step } from './step.js';

export type Hint =
  | { kind: 'step'; step: Step; leadUp: Step[] }
  | { kind: 'mistake'; cells: number[]; explanation: string }
  | { kind: 'reveal'; cell: number; digit: number; explanation: string }
  | { kind: 'solved' };

/** Server-side only: takes the solution. */
export function getHint(puzzle: Grid, current: Grid, solution: Grid, variant: Variant = STANDARD_9): Hint {
  const { cellCount, size } = variant.geometry;
  if (puzzle.length !== cellCount || current.length !== cellCount || solution.length !== cellCount) {
    throw new InvalidPuzzleError(`grids must have ${cellCount} cells`);
  }
  for (let i = 0; i < cellCount; i++) {
    if (puzzle[i] !== 0 && current[i] !== puzzle[i]) {
      throw new InvalidPuzzleError(`given at ${cellName(i, size)} was changed`);
    }
  }

  const mistakes: number[] = [];
  for (let i = 0; i < cellCount; i++) {
    if (puzzle[i] === 0 && current[i] !== 0 && current[i] !== solution[i]) mistakes.push(i);
  }
  if (mistakes.length > 0) {
    const names = mistakes.map(c => cellName(c, size)).join(', ');
    return { kind: 'mistake', cells: mistakes, explanation: `Mistake: ${names} ${mistakes.length === 1 ? 'does' : 'do'} not match the solution.` };
  }
  if (!current.includes(0)) return { kind: 'solved' };

  const state = createCandidateState(current, variant);
  const steps = runTechniques(state, s => s.placements.length > 0);
  const last = steps[steps.length - 1];
  if (last && last.placements.length > 0) return { kind: 'step', step: last, leadUp: steps.slice(0, -1) };

  let cell = -1;
  let fewest = Infinity;
  for (let i = 0; i < cellCount; i++) {
    if (state.values[i] !== 0) continue;
    const n = popcount(state.cands[i]!);
    if (n < fewest) {
      fewest = n;
      cell = i;
    }
  }
  const digit = solution[cell]!;
  return {
    kind: 'reveal',
    cell,
    digit,
    explanation: `Reveal: no logical step is available, so ${cellName(cell, size)} is ${digit}.`,
  };
}
