import { describe, expect, test } from 'vitest';
import { InvalidPuzzleError, getHint, grade, parseGrid, solve } from '../src/index.js';
import { INKALA_2012, WIKIPEDIA_EASY } from './fixtures.js';

const p = parseGrid(WIKIPEDIA_EASY);
const sol = solve(p)!;

describe('getHint', () => {
  test('first hint is a correct single', () => {
    const h = getHint(p, p, sol);
    expect(h.kind).toBe('step');
    if (h.kind === 'step') {
      expect(h.step.placements.length).toBeGreaterThan(0);
      for (const pl of h.step.placements) expect(sol[pl.cell]).toBe(pl.digit);
      for (const st of h.leadUp) expect(st.placements).toEqual([]);
    }
  });

  test('wrong player digit is a mistake, checked before logic', () => {
    const cur = p.slice();
    const cell = cur.indexOf(0);
    cur[cell] = (sol[cell]! % 9) + 1;
    expect(getHint(p, cur, sol)).toMatchObject({ kind: 'mistake', cells: [cell] });
  });

  test('lists every mistake in ascending order', () => {
    const cur = p.slice();
    const empties = [...cur].flatMap((v, i) => (v === 0 ? [i] : []));
    const [a, b] = [empties[3]!, empties[7]!];
    cur[b] = (sol[b]! % 9) + 1;
    cur[a] = (sol[a]! % 9) + 1;
    const h = getHint(p, cur, sol);
    expect(h).toMatchObject({ kind: 'mistake', cells: [a, b] });
    if (h.kind === 'mistake') expect(h.explanation).toMatch(/^Mistake: .*r\d+c\d+/);
  });

  test('solved board', () => expect(getHint(p, sol, sol)).toEqual({ kind: 'solved' }));

  test('stalled logic gives a reveal', () => {
    const q = parseGrid(INKALA_2012);
    const qs = solve(q)!;
    const cur = q.slice();
    for (const st of grade(q).steps) for (const pl of st.placements) cur[pl.cell] = pl.digit;
    const h = getHint(q, cur, qs);
    expect(h.kind).toBe('reveal');
    if (h.kind === 'reveal') {
      expect(cur[h.cell]).toBe(0);
      expect(qs[h.cell]).toBe(h.digit);
      expect(h.explanation).toMatch(/^Reveal: /);
    }
  });

  test('altered given throws', () => {
    const cur = p.slice();
    cur[0] = 1;
    expect(() => getHint(p, cur, sol)).toThrow(InvalidPuzzleError);
  });

  test('erased given throws', () => {
    const cur = p.slice();
    cur[0] = 0;
    expect(() => getHint(p, cur, sol)).toThrow(InvalidPuzzleError);
  });

  test('wrong lengths throw', () => {
    expect(() => getHint(p, p.slice(1), sol)).toThrow(InvalidPuzzleError);
    expect(() => getHint(p, p, sol.slice(1))).toThrow(InvalidPuzzleError);
    expect(() => getHint(p.slice(1), p, sol)).toThrow(InvalidPuzzleError);
  });
});
