import type { Technique } from '../step.js';
import { xWing, swordfish } from './fish.js';
import { boxLineReduction, pointingPair } from './intersections.js';
import { hiddenSingle, nakedSingle } from './singles.js';
import { hiddenPair, hiddenTriple, nakedPair, nakedTriple } from './subsets.js';
import { xyWing } from './wings.js';

/** Every technique, easiest first. The grader and hint engine try them in this order. */
export const TECHNIQUES: readonly Technique[] = [
  nakedSingle,
  hiddenSingle,
  pointingPair,
  boxLineReduction,
  nakedPair,
  hiddenPair,
  nakedTriple,
  hiddenTriple,
  xWing,
  swordfish,
  xyWing,
];
