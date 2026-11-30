import { expect, test } from 'vitest';
import {
  DIAGONAL_9,
  MEGA_16,
  MINI_6,
  STANDARD_9,
  countSolutions,
  createRng,
  parseGrid,
  solve,
  type Grid,
} from '../src/index.js';
import { AI_ESCARGOT, INKALA_2012, WIKIPEDIA_EASY } from './fixtures.js';

const isValidSolution = (puzzle: Grid, sol: Grid, v = STANDARD_9) =>
  v.geometry.houses.every(h => new Set(h.cells.map(c => sol[c])).size === v.geometry.size) &&
  [...puzzle].every((d, i) => d === 0 || d === sol[i]);

test.each([WIKIPEDIA_EASY, INKALA_2012, AI_ESCARGOT])('solves %s', s => {
  const p = parseGrid(s);
  const sol = solve(p)!;
  expect(isValidSolution(p, sol)).toBe(true);
  expect(countSolutions(p)).toBe(1);
});
test('empty grid has ≥2 solutions and stops at the limit', () => {
  expect(countSolutions(new Uint8Array(81))).toBe(2);
  expect(countSolutions(new Uint8Array(81), { limit: 5 })).toBe(5);
});
test('duplicate givens → unsolvable', () => {
  const p = parseGrid('11' + '.'.repeat(79));
  expect(solve(p)).toBeNull();
  expect(countSolutions(p)).toBe(0);
});
test('valid-looking but unsolvable → null', () => {
  // row 0 has 1–8 in c0..c7; col 8 has a 9 lower down, so r1c9 has no candidate
  const p = parseGrid('12345678.' + '.'.repeat(8) + '9' + '.'.repeat(63));
  expect(solve(p)).toBeNull();
});
test('does not mutate input', () => {
  const p = parseGrid(INKALA_2012);
  const copy = p.slice();
  solve(p);
  expect(p).toEqual(copy);
});
test('seeded fill is deterministic and valid', () => {
  const a = solve(new Uint8Array(81), { rng: createRng('s') })!;
  expect(a).toEqual(solve(new Uint8Array(81), { rng: createRng('s') }));
  expect(isValidSolution(new Uint8Array(81), a)).toBe(true);
});
test.each([MINI_6, DIAGONAL_9, MEGA_16])('fills empty $id', v => {
  const n = v.geometry.cellCount;
  const sol = solve(new Uint8Array(n), { variant: v, rng: createRng('v') })!;
  expect(isValidSolution(new Uint8Array(n), sol, v)).toBe(true);
});
test.each([INKALA_2012, AI_ESCARGOT])('solves %s under 50ms', s => {
  const p = parseGrid(s);
  for (let i = 0; i < 5; i++) solve(p); // JIT warm-up
  const t = performance.now();
  solve(p);
  const ms = performance.now() - t;
  expect(ms).toBeLessThan(50);
});
