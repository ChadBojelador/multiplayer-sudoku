import { bit, singleDigit } from '../bitmask.js';
import { cellName, type Technique } from '../step.js';

export const nakedSingle: Technique = {
  name: 'Naked Single',
  find(s) {
    const { size } = s.variant.geometry;
    for (let cell = 0; cell < s.cands.length; cell++) {
      const digit = singleDigit(s.cands[cell]!);
      if (digit === 0) continue;
      return {
        technique: 'Naked Single',
        placements: [{ cell, digit }],
        eliminations: [],
        cells: [cell],
        digits: [digit],
        houses: [],
        explanation: `Naked Single: ${cellName(cell, size)} has only one candidate left, ${digit}.`,
      };
    }
    return null;
  },
};

export const hiddenSingle: Technique = {
  name: 'Hidden Single',
  find(s) {
    const { size, houses } = s.variant.geometry;
    for (let hi = 0; hi < houses.length; hi++) {
      const house = houses[hi]!;
      for (let digit = 1; digit <= size; digit++) {
        let found = -1;
        let count = 0;
        for (const c of house.cells) {
          if (s.cands[c]! & bit(digit)) {
            found = c;
            count++;
          }
        }
        if (count !== 1) continue;
        const label = house.kind === 'col' ? 'column' : house.kind;
        return {
          technique: 'Hidden Single',
          placements: [{ cell: found, digit }],
          eliminations: [],
          cells: [found],
          digits: [digit],
          houses: [hi],
          explanation: `Hidden Single: in ${label} ${house.index + 1}, ${digit} can only go in ${cellName(found, size)}.`,
        };
      }
    }
    return null;
  },
};
