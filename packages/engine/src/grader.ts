import { applyStep, createCandidateState, type CandidateState } from './candidates.js';
import { UnsupportedVariantError } from './errors.js';
import { STANDARD_9, type Variant } from './geometry.js';
import type { Grid } from './grid.js';
import { TECHNIQUES } from './techniques/index.js';
import { TECHNIQUE_TIER, TIERS, type Step, type TechniqueName, type Tier } from './step.js';

export interface GradeResult {
  /** Tier of the hardest technique used; null iff the puzzle is not solved by logic. */
  tier: Tier | null;
  hardest: TechniqueName | null;
  solvedByLogic: boolean;
  steps: Step[];
  techniqueCounts: Partial<Record<TechniqueName, number>>;
}

/**
 * Applies the easiest available technique, restarts from the easiest, and repeats until the
 * grid is solved, no technique fires, or `stopAfter` returns true for an applied step.
 * Mutates `state` and returns the applied steps in order.
 */
export function runTechniques(state: CandidateState, stopAfter?: (step: Step) => boolean): Step[] {
  const steps: Step[] = [];
  while (state.values.includes(0)) {
    let found: Step | null = null;
    for (const technique of TECHNIQUES) {
      found = technique.find(state);
      if (found) break;
    }
    if (!found) break;
    applyStep(state, found);
    steps.push(found);
    if (stopAfter?.(found)) break;
  }
  return steps;
}

export function grade(puzzle: Grid, variant: Variant = STANDARD_9): GradeResult {
  if (variant.constraints.length > 0) {
    throw new UnsupportedVariantError('grading is only supported for variants without extra constraints');
  }
  const state = createCandidateState(puzzle, variant);
  const steps = runTechniques(state);
  const solvedByLogic = !state.values.includes(0);

  const techniqueCounts: Partial<Record<TechniqueName, number>> = {};
  let hardestRank = -1;
  let hardest: TechniqueName | null = null;
  for (const step of steps) {
    techniqueCounts[step.technique] = (techniqueCounts[step.technique] ?? 0) + 1;
    const rank = TIERS.indexOf(TECHNIQUE_TIER[step.technique]);
    if (rank > hardestRank) {
      hardestRank = rank;
      hardest = step.technique;
    }
  }
  const tier = !solvedByLogic ? null : hardest === null ? 'Easy' : TIERS[hardestRank]!;
  return { tier, hardest, solvedByLogic, steps, techniqueCounts };
}
