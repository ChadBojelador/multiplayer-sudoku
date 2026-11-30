import type { CandidateState } from './candidates.js';

export type Tier = 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Fiendish';

export const TIERS: readonly Tier[] = ['Easy', 'Medium', 'Hard', 'Expert', 'Fiendish'];

export type TechniqueName =
  | 'Naked Single'
  | 'Hidden Single'
  | 'Pointing Pair'
  | 'Box-Line Reduction'
  | 'Naked Pair'
  | 'Hidden Pair'
  | 'Naked Triple'
  | 'Hidden Triple'
  | 'X-Wing'
  | 'Swordfish'
  | 'XY-Wing';

export const TECHNIQUE_TIER: Record<TechniqueName, Tier> = {
  'Naked Single': 'Easy',
  'Hidden Single': 'Easy',
  'Pointing Pair': 'Medium',
  'Box-Line Reduction': 'Medium',
  'Naked Pair': 'Hard',
  'Hidden Pair': 'Hard',
  'Naked Triple': 'Hard',
  'Hidden Triple': 'Hard',
  'X-Wing': 'Expert',
  Swordfish: 'Expert',
  'XY-Wing': 'Fiendish',
};

export interface CellDigit {
  cell: number;
  digit: number;
}

export interface Step {
  technique: TechniqueName;
  placements: CellDigit[];
  eliminations: CellDigit[];
  /** Pattern cells to highlight. */
  cells: number[];
  digits: number[];
  /** Indices into `geometry.houses` of the houses involved in the pattern. */
  houses: number[];
  explanation: string;
}

export interface Technique {
  name: TechniqueName;
  /** Pure: never mutates the state. */
  find(s: CandidateState): Step | null;
}

/** 1-based human cell name, e.g. `r1c1`. */
export function cellName(cell: number, size: number): string {
  return `r${Math.floor(cell / size) + 1}c${(cell % size) + 1}`;
}

/** Human house label, e.g. `row 1`, `column 4`, `box 9`. */
export function houseLabel(kind: string, index: number): string {
  return `${kind === 'col' ? 'column' : kind} ${index + 1}`;
}
