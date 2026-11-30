import { describe, expect, test } from 'vitest';
import { nakedPair, hiddenPair, nakedTriple, hiddenTriple } from '../src/techniques/subsets.js';
import { cellsInRow, emptyState, expectElims, removeDigit, restrict } from './helpers.js';

describe('subset techniques', () => {
  test('naked pair eliminates from shared row and box', () => {
    const s = emptyState();
    restrict(s, 0, [1, 2]);
    restrict(s, 1, [1, 2]);
    const st = nakedPair.find(s);
    expectElims(st, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20], [1, 2]);
    expect(st!.cells).toEqual([0, 1]);
    expect(st!.digits).toEqual([1, 2]);
    expect(st!.houses).toEqual([0, 18]);
    expect(st!.explanation).toBe(
      'Naked Pair: r1c1 and r1c2 can only be 1 or 2, so 1 and 2 are removed from the rest of row 1 and box 1.',
    );
  });

  test('hidden pair strips other digits', () => {
    const s = emptyState();
    for (const d of [8, 9]) removeDigit(s, cellsInRow(0, [2, 3, 4, 5, 6, 7, 8]), d);
    const st = hiddenPair.find(s);
    expectElims(st, [0, 1], [1, 2, 3, 4, 5, 6, 7]);
    expect(st!.digits).toEqual([8, 9]);
    expect(st!.houses).toEqual([0]);
    expect(st!.explanation).toBe(
      'Hidden Pair: in row 1, 8 and 9 can only go in r1c1 and r1c2, so every other digit is removed from those cells.',
    );
  });

  test('naked triple (no cell holds all three)', () => {
    const s = emptyState();
    restrict(s, 0, [1, 2]);
    restrict(s, 3, [2, 3]);
    restrict(s, 6, [1, 3]);
    expect(nakedPair.find(s)).toBeNull();
    const st = nakedTriple.find(s);
    expectElims(st, [1, 2, 4, 5, 7, 8], [1, 2, 3]);
    expect(st!.houses).toEqual([0]);
  });

  test('hidden triple', () => {
    const s = emptyState();
    for (const d of [1, 2, 3]) removeDigit(s, cellsInRow(0, [1, 2, 4, 5, 7, 8]), d);
    expectElims(hiddenTriple.find(s), [0, 3, 6], [4, 5, 6, 7, 8, 9]);
  });

  test('subset with nothing to eliminate is not reported', () => {
    const s = emptyState();
    restrict(s, 0, [1, 2]);
    restrict(s, 1, [1, 2]);
    const others = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20];
    removeDigit(s, others, 1);
    removeDigit(s, others, 2);
    expect(nakedPair.find(s)).toBeNull();
  });

  test('does not mutate the state', () => {
    const s = emptyState();
    restrict(s, 0, [1, 2]);
    restrict(s, 1, [1, 2]);
    const before = s.cands.slice();
    nakedPair.find(s);
    expect(s.cands).toEqual(before);
  });
});
