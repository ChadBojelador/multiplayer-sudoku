import { expect, test } from 'vitest';
import { createRng } from '../src/index.js';

const seq = (s: string) => {
  const r = createRng(s);
  return Array.from({ length: 20 }, () => r.next());
};
test('same seed, same sequence', () => expect(seq('2026-12-01')).toEqual(seq('2026-12-01')));
test('different seeds differ', () => expect(seq('a')).not.toEqual(seq('b')));
test('odd seeds are deterministic', () => {
  for (const s of ['', '🧩', 'x'.repeat(10_000)]) expect(seq(s)).toEqual(seq(s));
});
test('golden values', () => expect(seq('gridlock')).toMatchSnapshot());
test('int range and shuffle permutation', () => {
  const r = createRng('k');
  for (let i = 0; i < 1000; i++) {
    const v = r.int(9);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(9);
  }
  expect(r.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
