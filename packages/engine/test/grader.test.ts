import { describe, expect, test } from 'vitest';
import {
  InvalidPuzzleError,
  STANDARD_9,
  TECHNIQUE_TIER,
  TIERS,
  UnsupportedVariantError,
  grade,
  parseGrid,
  solve,
} from '../src/index.js';
import { AI_ESCARGOT, INKALA_2012, WIKIPEDIA_EASY } from './fixtures.js';

describe('grade', () => {
  test('Wikipedia puzzle is Easy', () => {
    const g = grade(parseGrid(WIKIPEDIA_EASY));
    expect(g).toMatchObject({ tier: 'Easy', solvedByLogic: true });
    expect(['Naked Single', 'Hidden Single']).toContain(g.hardest);
  });

  test.each([INKALA_2012, AI_ESCARGOT])('%s is beyond the technique set', s => {
    expect(grade(parseGrid(s))).toMatchObject({ tier: null, solvedByLogic: false });
  });

  test('an already-complete grid is Easy with no steps', () => {
    const sol = solve(parseGrid(WIKIPEDIA_EASY))!;
    expect(grade(sol)).toEqual({ tier: 'Easy', hardest: null, solvedByLogic: true, steps: [], techniqueCounts: {} });
  });

  test('techniqueCounts tallies the steps', () => {
    const g = grade(parseGrid(WIKIPEDIA_EASY));
    const total = Object.values(g.techniqueCounts).reduce((a, b) => a + b, 0);
    expect(total).toBe(g.steps.length);
  });

  test('tier = tier of hardest technique used', () => {
    for (const s of [WIKIPEDIA_EASY, INKALA_2012, AI_ESCARGOT]) {
      const g = grade(parseGrid(s));
      if (!g.solvedByLogic) continue;
      const rank = (t: keyof typeof TECHNIQUE_TIER) => TIERS.indexOf(TECHNIQUE_TIER[t]);
      const max = Math.max(...g.steps.map(st => rank(st.technique)));
      expect(g.tier).toBe(TIERS[max]);
      expect(rank(g.hardest!)).toBe(max);
    }
  });

  test('soundness: no step contradicts the solution', () => {
    for (const s of [WIKIPEDIA_EASY, INKALA_2012, AI_ESCARGOT]) {
      const p = parseGrid(s);
      const sol = solve(p)!;
      for (const st of grade(p).steps) {
        for (const e of st.eliminations) expect(sol[e.cell]).not.toBe(e.digit);
        for (const pl of st.placements) expect(sol[pl.cell]).toBe(pl.digit);
      }
    }
  });

  test('rejects invalid and constrained variants', () => {
    expect(() => grade(parseGrid('11' + '.'.repeat(79)))).toThrow(InvalidPuzzleError);
    expect(() => grade(new Uint8Array(81), { ...STANDARD_9, constraints: [{ prune: () => true }] })).toThrow(
      UnsupportedVariantError,
    );
  });
});
