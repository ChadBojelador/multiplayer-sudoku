export interface House {
  kind: 'row' | 'col' | 'box' | 'extra';
  index: number;
  cells: number[];
}

export interface Geometry {
  size: number;
  boxRows: number;
  boxCols: number;
  cellCount: number;
  allMask: number;
  houses: House[];
  housesOfCell: number[][];
  peers: number[][];
}

export interface Constraint {
  /** Prune candidates in place; returns false on contradiction. */
  prune(values: Uint8Array, cands: Uint16Array, geometry: Geometry): boolean;
}

export interface Variant {
  id: string;
  geometry: Geometry;
  constraints: Constraint[];
}

export function createGeometry(opts: {
  size: number;
  boxRows: number;
  boxCols: number;
  extraHouses?: number[][];
}): Geometry {
  const { size, boxRows, boxCols } = opts;
  const cellCount = size * size;
  const boxesAcross = size / boxCols;
  const houses: House[] = [];
  for (let r = 0; r < size; r++) {
    houses.push({ kind: 'row', index: r, cells: Array.from({ length: size }, (_, c) => r * size + c) });
  }
  for (let c = 0; c < size; c++) {
    houses.push({ kind: 'col', index: c, cells: Array.from({ length: size }, (_, r) => r * size + c) });
  }
  const boxes: House[] = Array.from({ length: size }, (_, b) => ({ kind: 'box', index: b, cells: [] }));
  for (let cell = 0; cell < cellCount; cell++) {
    const r = Math.floor(cell / size);
    const c = cell % size;
    boxes[Math.floor(r / boxRows) * boxesAcross + Math.floor(c / boxCols)]!.cells.push(cell);
  }
  houses.push(...boxes);
  (opts.extraHouses ?? []).forEach((cells, index) => houses.push({ kind: 'extra', index, cells: [...cells] }));

  const housesOfCell: number[][] = Array.from({ length: cellCount }, () => []);
  houses.forEach((h, i) => h.cells.forEach(cell => housesOfCell[cell]!.push(i)));
  const peers = housesOfCell.map((hs, cell) => {
    const set = new Set<number>();
    for (const h of hs) for (const p of houses[h]!.cells) if (p !== cell) set.add(p);
    return [...set].sort((a, b) => a - b);
  });

  return { size, boxRows, boxCols, cellCount, allMask: (1 << size) - 1, houses, housesOfCell, peers };
}

const diag = (size: number, anti: boolean): number[] =>
  Array.from({ length: size }, (_, i) => i * size + (anti ? size - 1 - i : i));

export const STANDARD_9: Variant = {
  id: 'standard9',
  geometry: createGeometry({ size: 9, boxRows: 3, boxCols: 3 }),
  constraints: [],
};

export const DIAGONAL_9: Variant = {
  id: 'diagonal9',
  geometry: createGeometry({ size: 9, boxRows: 3, boxCols: 3, extraHouses: [diag(9, false), diag(9, true)] }),
  constraints: [],
};

export const MINI_6: Variant = {
  id: 'mini6',
  geometry: createGeometry({ size: 6, boxRows: 2, boxCols: 3 }),
  constraints: [],
};

export const MEGA_16: Variant = {
  id: 'mega16',
  geometry: createGeometry({ size: 16, boxRows: 4, boxCols: 4 }),
  constraints: [],
};
