import { bit, digitsOf, popcount } from '../bitmask.js';
import type { CandidateState } from '../candidates.js';
import { cellName, type CellDigit, type Step, type Technique } from '../step.js';

/**
 * A bivalue pivot {x,y} with bivalue peers {x,z} and {y,z} that do not see each other. Whichever way
 * the pivot resolves, one pincer becomes z, so z is removed from every cell seeing both pincers.
 */
function findXyWing(s: CandidateState): Step | null {
  const { size, cellCount, peers } = s.variant.geometry;
  const isPeer = (a: number, b: number): boolean => peers[a]!.includes(b);
  for (let pivot = 0; pivot < cellCount; pivot++) {
    const pm = s.cands[pivot]!;
    if (popcount(pm) !== 2) continue;
    const [x, y] = digitsOf(pm) as [number, number];
    const pincers = peers[pivot]!.filter(c => popcount(s.cands[c]!) === 2).sort((a, b) => a - b);
    for (const a of pincers) {
      const am = s.cands[a]!;
      if (!(am & bit(x)) || am & bit(y)) continue;
      const zMask = am & ~bit(x);
      for (const b of pincers) {
        if (s.cands[b] !== (bit(y) | zMask) || isPeer(a, b)) continue;
        const z = digitsOf(zMask)[0]!;
        const eliminations: CellDigit[] = [];
        for (const c of peers[a]!) {
          if (c !== pivot && c !== b && s.cands[c]! & zMask && isPeer(c, b)) eliminations.push({ cell: c, digit: z });
        }
        if (eliminations.length === 0) continue;
        eliminations.sort((p, q) => p.cell - q.cell);
        const [n, p1, p2] = [pivot, a, b].map(c => cellName(c, size)) as [string, string, string];
        return {
          technique: 'XY-Wing',
          placements: [],
          eliminations,
          cells: [pivot, a, b],
          digits: [x, y, z],
          houses: [],
          explanation: `XY-Wing: pivot ${n} (${x}/${y}) sees ${p1} (${x}/${z}) and ${p2} (${y}/${z}); either way one of them is ${z}, so ${z} is removed from cells seeing both.`,
        };
      }
    }
  }
  return null;
}

export const xyWing: Technique = { name: 'XY-Wing', find: findXyWing };
