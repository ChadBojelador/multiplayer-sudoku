import { expect, test } from 'vitest';
import { swordfish, TECHNIQUES, xWing, xyWing } from '../src/index.js';
import { cellsInRow, emptyState, expectElims, removeDigit, restrict } from './helpers.js';

test('X-Wing', () => {
  const s = emptyState();
  for (const r of [1, 4]) removeDigit(s, cellsInRow(r, [0, 1, 3, 4, 5, 6, 8]), 5);
  const st = xWing.find(s)!;
  expectElims(st, [0, 2, 3, 5, 6, 7, 8].flatMap(r => [r * 9 + 2, r * 9 + 7]), [5]);
  expect(st.cells.sort((a, b) => a - b)).toEqual([11, 16, 38, 43]);
  expect(st.explanation).toMatch(/^X-Wing: .*r2c3/);
});

test('Swordfish (not reported as X-Wing)', () => {
  const s = emptyState();
  for (const r of [0, 4, 8]) removeDigit(s, cellsInRow(r, [0, 2, 3, 5, 6, 8]), 7);
  expect(xWing.find(s)).toBeNull();
  expectElims(swordfish.find(s), [1, 2, 3, 5, 6, 7].flatMap(r => [r * 9 + 1, r * 9 + 4, r * 9 + 7]), [7]);
});

test('XY-Wing', () => {
  const s = emptyState();
  restrict(s, 0, [1, 2]);
  restrict(s, 5, [1, 3]);
  restrict(s, 27, [2, 3]);
  const st = xyWing.find(s)!;
  expectElims(st, [32], [3]);
  expect(st.cells.sort((a, b) => a - b)).toEqual([0, 5, 27]);
});

test('technique order matches spec', () =>
  expect(TECHNIQUES.map(t => t.name)).toEqual([
    'Naked Single', 'Hidden Single', 'Pointing Pair', 'Box-Line Reduction', 'Naked Pair', 'Hidden Pair',
    'Naked Triple', 'Hidden Triple', 'X-Wing', 'Swordfish', 'XY-Wing',
  ]));
