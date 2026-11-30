import { expect, test } from 'vitest';
import { DIAGONAL_9, MEGA_16, MINI_6, STANDARD_9 } from '../src/index.js';

test('standard 9x9 shape', () => {
  const g = STANDARD_9.geometry;
  expect(g.houses).toHaveLength(27);
  expect(g.peers.every(p => p.length === 20)).toBe(true);
  expect(g.housesOfCell[0]).toEqual([0, 9, 18]); // row 0, col 0, box 0
  expect(g.houses[18 + 4].cells).toContain(40); // box 4 holds r5c5
  expect(g.allMask).toBe(0x1ff);
});
test('mini 6x6 peers = 12', () => expect(MINI_6.geometry.peers[0]).toHaveLength(12));
test('mega 16x16 peers = 39', () => expect(MEGA_16.geometry.peers[0]).toHaveLength(39));
test('diagonal peers', () => {
  expect(DIAGONAL_9.geometry.houses).toHaveLength(29);
  expect(DIAGONAL_9.geometry.peers[40]).toHaveLength(32); // centre on both diagonals
  expect(DIAGONAL_9.geometry.peers[0]).toHaveLength(26);
  expect(DIAGONAL_9.geometry.peers[1]).toHaveLength(20);
});
