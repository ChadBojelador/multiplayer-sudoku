import { describe, expect, test } from 'vitest';
import { bit } from '../src/bitmask.js';
import { InvalidPuzzleError } from '../src/errors.js';
import { parseGrid } from '../src/grid.js';
import { applyStep, cloneState, createCandidateState } from '../src/candidates.js';
import { cellName, TECHNIQUE_TIER, TIERS } from '../src/step.js';
import { nakedSingle, hiddenSingle } from '../src/techniques/singles.js';
import { pointingPair, boxLineReduction } from '../src/techniques/intersections.js';
import { WIKIPEDIA_EASY } from './fixtures.js';
import { cellsInRow, emptyState, expectElims, removeDigit, restrict } from './helpers.js';

describe('basic techniques', () => {
  test('naked single', () => {
    const s = emptyState();
    restrict(s, 40, [7]);
    expect(nakedSingle.find(s)!.placements).toEqual([{ cell: 40, digit: 7 }]);
  });
  test('hidden single', () => {
    const s = emptyState();
    removeDigit(s, cellsInRow(0, [0, 1, 2, 3, 5, 6, 7, 8]), 5);
    const st = hiddenSingle.find(s)!;
    expect(st.placements).toEqual([{ cell: 4, digit: 5 }]);
    expect(st.explanation).toMatch(/^Hidden Single: /);
  });
  test('pointing pair', () => {
    const s = emptyState();
    removeDigit(s, [9, 10, 11, 18, 19, 20], 4);
    const st = pointingPair.find(s);
    expectElims(st, [3, 4, 5, 6, 7, 8], [4]);
    expect(st!.explanation).toBe('Pointing Pair: in box 1, 4 can only go in r1c1–r1c3, so 4 is removed from the rest of row 1.');
  });
  test('box-line reduction', () => {
    const s = emptyState();
    removeDigit(s, cellsInRow(0, [3, 4, 5, 6, 7, 8]), 6);
    expectElims(boxLineReduction.find(s), [9, 10, 11, 18, 19, 20], [6]);
  });
  test('no pattern -> null', () => {
    for (const t of [nakedSingle, hiddenSingle, pointingPair, boxLineReduction]) expect(t.find(emptyState())).toBeNull();
  });
  test('find does not mutate the state', () => {
    const s = emptyState();
    removeDigit(s, [9, 10, 11, 18, 19, 20], 4);
    const before = cloneState(s);
    pointingPair.find(s);
    expect(s.cands).toEqual(before.cands);
  });
  test('applyStep updates peers', () => {
    const s = createCandidateState(parseGrid(WIKIPEDIA_EASY));
    expect(s.cands[10]! & bit(4)).not.toBe(0);
    applyStep(s, { technique: 'Naked Single', placements: [{ cell: 2, digit: 4 }], eliminations: [], cells: [2], digits: [4], houses: [], explanation: '' });
    expect(s.values[2]).toBe(4);
    expect(s.cands[2]).toBe(0);
    expect(s.cands[10]! & bit(4)).toBe(0);
  });
  test('duplicate givens rejected', () => {
    expect(() => createCandidateState(parseGrid('11' + '.'.repeat(79)))).toThrow(InvalidPuzzleError);
  });
  test('cellName and tiers', () => {
    expect(cellName(0, 9)).toBe('r1c1');
    expect(cellName(80, 9)).toBe('r9c9');
    expect(TIERS).toEqual(['Easy', 'Medium', 'Hard', 'Expert', 'Fiendish']);
    expect(TECHNIQUE_TIER['Pointing Pair']).toBe('Medium');
    expect(TECHNIQUE_TIER['XY-Wing']).toBe('Fiendish');
  });
});
