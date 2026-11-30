import { expect, test } from 'vitest';
import { InvalidPuzzleError, MEGA_16, formatGrid, parseGrid } from '../src/index.js';

const WIKI = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
test('round-trips', () => expect(formatGrid(parseGrid(WIKI))).toBe(WIKI));
test('accepts 0 as empty', () => expect(parseGrid(WIKI.replaceAll('.', '0'))).toEqual(parseGrid(WIKI)));
test('rejects wrong length', () => expect(() => parseGrid('123')).toThrow(InvalidPuzzleError));
test('rejects out-of-range digit', () => expect(() => parseGrid('A' + '.'.repeat(80))).toThrow(InvalidPuzzleError));
test('16x16 letters', () => expect(parseGrid('G' + '.'.repeat(255), MEGA_16)[0]).toBe(16));
