import { InvalidPuzzleError } from './errors.js';
import { STANDARD_9, type Variant } from './geometry.js';

export type Grid = Uint8Array;

const SYMBOLS = '123456789ABCDEFG';

export function parseGrid(s: string, variant: Variant = STANDARD_9): Grid {
  const { cellCount, size } = variant.geometry;
  if (s.length !== cellCount) {
    throw new InvalidPuzzleError(`expected ${cellCount} cells, got ${s.length}`);
  }
  const g = new Uint8Array(cellCount);
  for (let i = 0; i < cellCount; i++) {
    const ch = s[i]!;
    if (ch === '.' || ch === '0') continue;
    const d = SYMBOLS.indexOf(ch.toUpperCase()) + 1;
    if (d < 1 || d > size) {
      throw new InvalidPuzzleError(`invalid character '${ch}' at cell ${i}`);
    }
    g[i] = d;
  }
  return g;
}

export function formatGrid(g: Grid, _variant: Variant = STANDARD_9): string {
  let out = '';
  for (const d of g) out += d === 0 ? '.' : SYMBOLS[d - 1];
  return out;
}
