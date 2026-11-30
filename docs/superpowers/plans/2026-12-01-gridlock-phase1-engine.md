# GRIDLOCK Phase 1 — Sudoku Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `packages/engine`, a pure-TypeScript, dependency-free Sudoku engine with a solver, uniqueness checker, seeded generator, human-style grader, hint engine and a pluggable variant system, all fully unit-tested.

**Architecture:** A `Variant` (geometry of houses plus optional extra `Constraint`s) drives everything. The solver uses bitmask candidates (`Uint16Array`, bit `d-1` = digit `d`) with singles propagation and minimum-remaining-values (MRV) branching. The grader repeatedly applies `Technique`s, easiest first, to a `CandidateState`. Each technique returns a structured `Step`, which the hint engine reuses directly. The generator is deterministic given a seed string.

**Tech Stack:** TypeScript (strict, ESM), Node ≥ 22, pnpm workspaces, Vitest. No runtime dependencies.

**Spec:** [docs/specs/gridlock-spec.md](../../specs/gridlock-spec.md) (Phase 1 section). Architecture context: [PLAN.md](../../../PLAN.md). Decisions: [DECISIONS.md](../../../DECISIONS.md).

## Global Constraints

- "No Sudoku libraries." `packages/engine` has **zero runtime dependencies**.
- "It must solve any valid 9x9 puzzle in under 50ms."
- Uniqueness checker "counts solutions and stops early at 2".
- Techniques, in order: naked/hidden singles, pointing pairs, box-line reduction, naked/hidden pairs and triples, X-Wing, Swordfish, XY-Wing. "The difficulty grade comes from the hardest technique needed, not from the clue count."
- Tiers: `Easy / Medium / Hard / Expert / Fiendish`. Mapping (DECISIONS.md #5): Easy = singles; Medium = Pointing Pair, Box-Line Reduction; Hard = Naked/Hidden Pair/Triple; Expert = X-Wing, Swordfish; Fiendish = XY-Wing.
- Hint shape includes `technique`, `cells`, `eliminations` and `explanation`.
- "The same seed always produces the same puzzle." `Math.random`, `Date` and any other nondeterminism are forbidden in `packages/engine/src`.
- Cells are 0-based `row * size + col`; digits are `1..size`; empty = `0`. Human text uses 1-based `r{row}c{col}`.
- Grid string format: one char per cell, row-major; `.` or `0` = empty; digits `1`–`9`, then `A`–`G` for 10–16.

## Review Focus

1. **Invalid or contradictory givens** (duplicate digit in a house, or no solution): `solve` → `null`, `countSolutions` → `0`, `grade`/`getHint` throw `InvalidPuzzleError`. Nothing loops or returns a bogus grid. Tests in Task 2 and Task 6.
2. **Hint on a board that contains a wrong but non-conflicting player digit** must return `kind: 'mistake'`, not a logical step derived from the corrupted candidates. Test in Task 6.
3. **Seed stability across refactors and odd seeds** (`''`, emoji, very long strings): output is deterministic and pinned by golden snapshots. Tests in Task 1 (RNG) and Task 7.
4. **Unreachable target tier** must end in a `GenerationError` within bounded time, never hang. Test in Task 7.
5. **Grader soundness:** no step may ever eliminate the true solution digit or place a wrong one, because a wrong hint teaches the player something false. Property test over generated puzzles in Task 6.

---

## File Structure

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, .gitignore      (root)
packages/engine/
  package.json, tsconfig.json, vitest.config.ts
  src/
    index.ts           public exports only
    errors.ts          InvalidPuzzleError, GenerationError, UnsupportedVariantError
    bitmask.ts         bit/popcount/digitsOf/singleDigit
    geometry.ts        Geometry, House, createGeometry, Variant, STANDARD_9, DIAGONAL_9, MINI_6, MEGA_16
    grid.ts            Grid type, parseGrid, formatGrid
    rng.ts             createRng (cyrb128 → sfc32)
    solver.ts          solve, countSolutions
    candidates.ts      CandidateState, createCandidateState, applyStep, cloneState
    step.ts            Step, TechniqueName, Tier, Technique, TECHNIQUE_TIER, cellName
    techniques/
      singles.ts       nakedSingle, hiddenSingle
      intersections.ts pointingPair, boxLineReduction
      subsets.ts       nakedPair, hiddenPair, nakedTriple, hiddenTriple
      fish.ts          xWing, swordfish
      wings.ts         xyWing
      index.ts         TECHNIQUES (ordered array)
    grader.ts          grade
    hint.ts            getHint
    generator.ts       generate
    variants/killer.ts killerConstraint (Task 8, stretch)
  test/
    helpers.ts         emptyState, restrict, removeDigit, cellsInRow
    fixtures.ts        WIKIPEDIA_EASY, INKALA_2012, AI_ESCARGOT
    *.test.ts          one per src module
```

---

### Task 1: Workspace, geometry, grid I/O, seeded RNG

**Files:**
- Create: root `package.json` (`"private": true`, `"packageManager": "pnpm@<current>"`, script `"test": "pnpm -r test"`), `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `tsconfig.base.json` (`strict`, `target ES2022`, `module/moduleResolution NodeNext`, `verbatimModuleSyntax`), `.gitignore` (`node_modules`, `dist`, `coverage`)
- Create: `packages/engine/package.json` (`"name": "@gridlock/engine"`, `"type": "module"`, `"exports": { ".": "./src/index.ts" }`, script `"test": "vitest run"`, devDeps `typescript`, `vitest`), `tsconfig.json`, `vitest.config.ts`
- Create: `src/errors.ts`, `src/bitmask.ts`, `src/geometry.ts`, `src/grid.ts`, `src/rng.ts`, `src/index.ts`
- Test: `test/geometry.test.ts`, `test/grid.test.ts`, `test/rng.test.ts`, `test/purity.test.ts`

**Interfaces:**
- Produces:
  - `bit(d: number): number`, `popcount(m: number): number`, `digitsOf(m: number): number[]` (ascending), `singleDigit(m: number): number` (the digit if exactly one bit is set, else 0)
  - `interface House { kind: 'row' | 'col' | 'box' | 'extra'; index: number; cells: number[] }`
  - `interface Geometry { size: number; boxRows: number; boxCols: number; cellCount: number; allMask: number; houses: House[]; housesOfCell: number[][]; peers: number[][] }`. Houses are ordered rows `0..size-1`, then cols, then boxes (box `b` = `floor(r/boxRows) * (size/boxCols) + floor(c/boxCols)`), then extras. `peers[c]` is sorted, unique and excludes `c`.
  - `createGeometry(opts: { size: number; boxRows: number; boxCols: number; extraHouses?: number[][] }): Geometry`
  - `interface Constraint { prune(values: Uint8Array, cands: Uint16Array, geometry: Geometry): boolean }` (returns false on contradiction)
  - `interface Variant { id: string; geometry: Geometry; constraints: Constraint[] }`
  - Constants `STANDARD_9` (`id 'standard9'`), `DIAGONAL_9` (`'diagonal9'`, both main diagonals as extra houses), `MINI_6` (`'mini6'`, boxRows 2, boxCols 3), `MEGA_16` (`'mega16'`, 4×4 boxes)
  - `type Grid = Uint8Array`; `parseGrid(s: string, variant?: Variant): Grid`; `formatGrid(g: Grid, variant?: Variant): string` (empty → `.`)
  - `interface Rng { next(): number /* [0,1) */; int(n: number): number /* 0..n-1 */; shuffle<T>(a: T[]): T[] /* in place, returns a */ }`; `createRng(seed: string): Rng`
  - `class InvalidPuzzleError`, `class GenerationError`, `class UnsupportedVariantError` (all extend `Error`, with `name` set)

- [ ] **Step 1: Scaffold the workspace.** Run `git init`, create the root and package files above, then run `pnpm install`. Expected: install succeeds and a lockfile is written.

- [ ] **Step 2: Write the failing tests**

```ts
// geometry.test.ts
test('standard 9x9 shape', () => {
  const g = STANDARD_9.geometry;
  expect(g.houses).toHaveLength(27);
  expect(g.peers.every(p => p.length === 20)).toBe(true);
  expect(g.housesOfCell[0]).toEqual([0, 9, 18]);      // row 0, col 0, box 0
  expect(g.houses[18 + 4].cells).toContain(40);        // box 4 holds r5c5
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

// grid.test.ts
const WIKI = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
test('round-trips', () => expect(formatGrid(parseGrid(WIKI))).toBe(WIKI));
test('accepts 0 as empty', () => expect(parseGrid(WIKI.replaceAll('.', '0'))).toEqual(parseGrid(WIKI)));
test('rejects wrong length', () => expect(() => parseGrid('123')).toThrow(InvalidPuzzleError));
test('rejects out-of-range digit', () => expect(() => parseGrid('A' + '.'.repeat(80))).toThrow(InvalidPuzzleError));
test('16x16 letters', () => expect(parseGrid('G' + '.'.repeat(255), MEGA_16)[0]).toBe(16));

// rng.test.ts
const seq = (s: string) => { const r = createRng(s); return Array.from({ length: 20 }, () => r.next()); };
test('same seed, same sequence', () => expect(seq('2026-12-01')).toEqual(seq('2026-12-01')));
test('different seeds differ', () => expect(seq('a')).not.toEqual(seq('b')));
test('odd seeds are deterministic', () => {
  for (const s of ['', '🧩', 'x'.repeat(10_000)]) expect(seq(s)).toEqual(seq(s));
});
test('golden values', () => expect(seq('gridlock')).toMatchSnapshot());
test('int range and shuffle permutation', () => {
  const r = createRng('k');
  for (let i = 0; i < 1000; i++) { const v = r.int(9); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(9); }
  expect(r.shuffle([1,2,3,4,5,6,7,8,9]).sort()).toEqual([1,2,3,4,5,6,7,8,9]);
});

// purity.test.ts: reads every file under src/ recursively
test('no nondeterminism in engine', () => {
  for (const src of allSourceFiles()) expect(src).not.toMatch(/Math\.random|Date\.now|new Date\(/);
});
```

- [ ] **Step 3: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine test`. Expected: FAIL (modules not found).

- [ ] **Step 4: Implement the modules in the Interfaces block.** RNG: hash the seed with **cyrb128** (iterate over UTF-16 code units, 32-bit `Math.imul` mixing), then use its four 32-bit outputs as the state of **sfc32**. Discard the first 15 outputs. `next()` = `sfc32() / 2**32`. `int(n)` = `Math.floor(next() * n)`. `shuffle` = Fisher–Yates from the end using `int`. Export everything from `src/index.ts`.

- [ ] **Step 5: Run the tests to confirm they pass.** Run `pnpm -F @gridlock/engine test`. Expected: PASS, with the snapshot file written. Review the snapshot and check it in.

- [ ] **Step 6: Commit.** `git add -A && git commit -m "feat(engine): workspace, geometry, grid I/O, seeded rng"`

---

### Task 2: Solver and uniqueness checker

**Files:**
- Create: `src/solver.ts`, `test/fixtures.ts`
- Test: `test/solver.test.ts`

**Interfaces:**
- Consumes: `Grid`, `Variant`, `STANDARD_9`, `Rng`, `bit`/`popcount`/`singleDigit` (Task 1)
- Produces:
  - `solve(puzzle: Grid, opts?: { variant?: Variant; rng?: Rng }): Grid | null`. Returns a new grid. With `rng`, branch digit order is shuffled, which the generator uses to fill an empty grid.
  - `countSolutions(puzzle: Grid, opts?: { variant?: Variant; limit?: number }): number`. `limit` defaults to 2, and the count stops as soon as it reaches `limit`.
  - `fixtures.ts` exports `WIKIPEDIA_EASY` (the `WIKI` string above), `INKALA_2012 = '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..'`, and `AI_ESCARGOT = '1....7.9..3..2...8..96..5....53..9...1..8...26....4...3......1..4......7..7...3..'`. These are well-known published strings. If a uniqueness test fails on one, re-check the string against its source before changing the solver.

- [ ] **Step 1: Write the failing tests**

```ts
const isValidSolution = (puzzle: Grid, sol: Grid, v = STANDARD_9) =>
  v.geometry.houses.every(h => new Set(h.cells.map(c => sol[c])).size === v.geometry.size) &&
  [...puzzle].every((d, i) => d === 0 || d === sol[i]);

test.each([WIKIPEDIA_EASY, INKALA_2012, AI_ESCARGOT])('solves %s', s => {
  const p = parseGrid(s); const sol = solve(p)!;
  expect(isValidSolution(p, sol)).toBe(true);
  expect(countSolutions(p)).toBe(1);
});
test('empty grid has ≥2 solutions and stops at the limit', () => {
  expect(countSolutions(new Uint8Array(81))).toBe(2);
  expect(countSolutions(new Uint8Array(81), { limit: 5 })).toBe(5);
});
test('duplicate givens → unsolvable', () => {
  const p = parseGrid('11' + '.'.repeat(79));
  expect(solve(p)).toBeNull(); expect(countSolutions(p)).toBe(0);
});
test('valid-looking but unsolvable → null', () => {
  // row 0 has 1–8 in c0..c7; col 8 has a 9 lower down, so r1c9 has no candidate
  const p = parseGrid('12345678.' + '.'.repeat(8) + '9' + '.'.repeat(63));
  expect(solve(p)).toBeNull();
});
test('does not mutate input', () => { const p = parseGrid(INKALA_2012); const copy = p.slice(); solve(p); expect(p).toEqual(copy); });
test('seeded fill is deterministic and valid', () => {
  const a = solve(new Uint8Array(81), { rng: createRng('s') })!;
  expect(a).toEqual(solve(new Uint8Array(81), { rng: createRng('s') }));
  expect(isValidSolution(new Uint8Array(81), a)).toBe(true);
});
test.each([MINI_6, DIAGONAL_9, MEGA_16])('fills empty $id', v => {
  const n = v.geometry.cellCount;
  const sol = solve(new Uint8Array(n), { variant: v, rng: createRng('v') })!;
  expect(isValidSolution(new Uint8Array(n), sol, v)).toBe(true);
});
test.each([INKALA_2012, AI_ESCARGOT])('solves %s under 50ms', s => {
  const p = parseGrid(s); for (let i = 0; i < 5; i++) solve(p);   // JIT warm-up
  const t = performance.now(); solve(p); expect(performance.now() - t).toBeLessThan(50);
});
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/solver.test.ts`. Expected: FAIL (`solve` not exported).

- [ ] **Step 3: Implement `solve` and `countSolutions` in `src/solver.ts`.** Use one internal recursive search over `(values: Uint8Array, cands: Uint16Array)`. First, check the givens (a duplicate in a house means 0 solutions). `assign(cell, d)` clears `d` from every peer. Propagate with a work queue until fixpoint, using naked singles, hidden singles per house, and `variant.constraints[*].prune`. Any empty candidate mask is a contradiction. Then branch on the unsolved cell with the fewest candidates, copying the arrays (`slice()`) per branch. `solve` stops at the first solution; `countSolutions` accumulates and returns once it hits `limit`.

- [ ] **Step 4: Run the tests to confirm they pass.** Same command as Step 2. Expected: PASS.

- [ ] **Step 5: Commit.** `git commit -am "feat(engine): bitmask solver and uniqueness checker"` (after `git add` for new files)

---

### Task 3: Candidate state, step model, singles and intersections

**Files:**
- Create: `src/step.ts`, `src/candidates.ts`, `src/techniques/singles.ts`, `src/techniques/intersections.ts`, `test/helpers.ts`
- Test: `test/techniques-basic.test.ts`

**Interfaces:**
- Consumes: Task 1 geometry/bitmask/grid
- Produces:
  - `type Tier = 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Fiendish'`; `TIERS: readonly Tier[]` (in that order)
  - `type TechniqueName = 'Naked Single' | 'Hidden Single' | 'Pointing Pair' | 'Box-Line Reduction' | 'Naked Pair' | 'Hidden Pair' | 'Naked Triple' | 'Hidden Triple' | 'X-Wing' | 'Swordfish' | 'XY-Wing'` ("Pointing Pair" also covers pointing triples)
  - `TECHNIQUE_TIER: Record<TechniqueName, Tier>` per Global Constraints
  - `interface CellDigit { cell: number; digit: number }`
  - `interface Step { technique: TechniqueName; placements: CellDigit[]; eliminations: CellDigit[]; cells: number[]; digits: number[]; houses: number[]; explanation: string }`. `cells` = the pattern cells to highlight; `houses` = indices into `geometry.houses`. A step always has at least one placement or elimination.
  - `interface Technique { name: TechniqueName; find(s: CandidateState): Step | null }` (pure; does not mutate `s`)
  - `cellName(cell: number, size: number): string` → `'r1c1'` style
  - `interface CandidateState { variant: Variant; values: Uint8Array; cands: Uint16Array }` (solved cells have `cands = 0`)
  - `createCandidateState(grid: Grid, variant?: Variant): CandidateState` (throws `InvalidPuzzleError` on duplicate givens); `cloneState(s)`; `applyStep(s, step): void` (placements set the value, clear the cell's candidates and remove the digit from peers; eliminations clear bits)
  - Techniques `nakedSingle`, `hiddenSingle`, `pointingPair`, `boxLineReduction`
  - Test helpers: `emptyState(v = STANDARD_9)`; `restrict(s, cell, digits: number[])`; `removeDigit(s, cells: number[], digit)`; `cellsInRow(r: number, cols: number[]): number[]`
- Explanation format (applies to all techniques): `"<Technique>: <sentence>"`, using `cellName`s. Example: `"Pointing Pair: in box 1, 4 can only go in r1c1–r1c2, so 4 is removed from the rest of row 1."` Houses are 1-based in text.

- [ ] **Step 1: Write the failing tests.** Each test builds an all-candidates empty state, carves out one pattern, and calls the technique's `find` directly.

```ts
const elims = (st: Step | null) => st!.eliminations.map(e => `${e.cell}:${e.digit}`).sort();
const expectElims = (st: Step | null, cells: number[], digits: number[]) =>
  expect(elims(st)).toEqual(cells.flatMap(c => digits.map(d => `${c}:${d}`)).sort());

test('naked single', () => {
  const s = emptyState(); restrict(s, 40, [7]);
  expect(nakedSingle.find(s)!.placements).toEqual([{ cell: 40, digit: 7 }]);
});
test('hidden single', () => {
  const s = emptyState(); removeDigit(s, cellsInRow(0, [0,1,2,3,5,6,7,8]), 5);
  const st = hiddenSingle.find(s)!;
  expect(st.placements).toEqual([{ cell: 4, digit: 5 }]);
  expect(st.explanation).toMatch(/^Hidden Single: /);
});
test('pointing pair', () => {
  const s = emptyState(); removeDigit(s, [9,10,11,18,19,20], 4);
  expectElims(pointingPair.find(s), [3,4,5,6,7,8], [4]);
});
test('box-line reduction', () => {
  const s = emptyState(); removeDigit(s, cellsInRow(0, [3,4,5,6,7,8]), 6);
  expectElims(boxLineReduction.find(s), [9,10,11,18,19,20], [6]);
});
test('no pattern → null', () => { for (const t of [nakedSingle, hiddenSingle, pointingPair, boxLineReduction]) expect(t.find(emptyState())).toBeNull(); });
test('applyStep updates peers', () => {
  const s = createCandidateState(parseGrid(WIKIPEDIA_EASY));
  applyStep(s, { technique: 'Naked Single', placements: [{ cell: 2, digit: 4 }], eliminations: [], cells: [2], digits: [4], houses: [], explanation: '' });
  expect(s.values[2]).toBe(4);
  expect(s.cands[3] & bit(4)).toBe(0);
});
test('duplicate givens rejected', () => expect(() => createCandidateState(parseGrid('11' + '.'.repeat(79)))).toThrow(InvalidPuzzleError));
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/techniques-basic.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement the modules in the Interfaces block.** Scan in fixed order (cells ascending; houses in geometry order; digits ascending) so that `find` is deterministic. Pointing Pair: for each box and digit, if the digit's cells in the box all share one row or column, eliminate it from the rest of that line. Box-Line Reduction is the mirror case (a line's cells for a digit all lie in one box). Both only fire when the elimination list is non-empty.

- [ ] **Step 4: Run the tests to confirm they pass.** Expected: PASS.

- [ ] **Step 5: Commit.** `git add -A && git commit -m "feat(engine): candidate state, singles, intersections"`

---

### Task 4: Naked and hidden subsets

**Files:**
- Create: `src/techniques/subsets.ts`
- Test: `test/techniques-subsets.test.ts`

**Interfaces:**
- Consumes: Task 3 `Technique`, `CandidateState`, helpers
- Produces: `nakedPair`, `hiddenPair`, `nakedTriple`, `hiddenTriple` (each a `Technique`). A naked subset emits one `Step` containing eliminations across **every** house that all its cells share.

- [ ] **Step 1: Write the failing tests** (reuse `expectElims` from Task 3; move it into `helpers.ts`)

```ts
test('naked pair eliminates from shared row and box', () => {
  const s = emptyState(); restrict(s, 0, [1,2]); restrict(s, 1, [1,2]);
  expectElims(nakedPair.find(s), [2,3,4,5,6,7,8,9,10,11,18,19,20], [1,2]);
});
test('hidden pair strips other digits', () => {
  const s = emptyState();
  for (const d of [8, 9]) removeDigit(s, cellsInRow(0, [2,3,4,5,6,7,8]), d);
  expectElims(hiddenPair.find(s), [0, 1], [1,2,3,4,5,6,7]);
});
test('naked triple (no cell holds all three)', () => {
  const s = emptyState(); restrict(s, 0, [1,2]); restrict(s, 3, [2,3]); restrict(s, 6, [1,3]);
  expect(nakedPair.find(s)).toBeNull();
  expectElims(nakedTriple.find(s), [1,2,4,5,7,8], [1,2,3]);
});
test('hidden triple', () => {
  const s = emptyState();
  for (const d of [1,2,3]) removeDigit(s, cellsInRow(0, [1,2,4,5,7,8]), d);
  expectElims(hiddenTriple.find(s), [0,3,6], [4,5,6,7,8,9]);
});
test('subset with nothing to eliminate is not reported', () => {
  const s = emptyState(); restrict(s, 0, [1,2]); restrict(s, 1, [1,2]);
  removeDigit(s, [2,3,4,5,6,7,8,9,10,11,18,19,20], 1); removeDigit(s, [2,3,4,5,6,7,8,9,10,11,18,19,20], 2);
  expect(nakedPair.find(s)).toBeNull();
});
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/techniques-subsets.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement one generic `findNakedSubset(s, k)` / `findHiddenSubset(s, k)` per house, and export the four techniques as thin wrappers with k = 2 or 3.**
- [ ] **Step 4: Run the tests to confirm they pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "feat(engine): naked/hidden pairs and triples"`

---

### Task 5: X-Wing, Swordfish, XY-Wing

**Files:**
- Create: `src/techniques/fish.ts`, `src/techniques/wings.ts`, `src/techniques/index.ts`
- Test: `test/techniques-advanced.test.ts`

**Interfaces:**
- Consumes: Task 3 and Task 4 techniques
- Produces: `xWing`, `swordfish`, `xyWing`; `TECHNIQUES: readonly Technique[]` in this exact order: nakedSingle, hiddenSingle, pointingPair, boxLineReduction, nakedPair, hiddenPair, nakedTriple, hiddenTriple, xWing, swordfish, xyWing. Fish check both the row-based and column-based orientations, using only `kind: 'row' | 'col'` houses.

- [ ] **Step 1: Write the failing tests**

```ts
test('X-Wing', () => {
  const s = emptyState();
  for (const r of [1, 4]) removeDigit(s, cellsInRow(r, [0,1,3,4,5,6,8]), 5);
  const st = xWing.find(s)!;
  expectElims(st, [0,2,3,5,6,7,8].flatMap(r => [r*9+2, r*9+7]), [5]);
  expect(st.cells.sort((a,b)=>a-b)).toEqual([11, 16, 38, 43]);
  expect(st.explanation).toMatch(/^X-Wing: .*r2c3/);
});
test('Swordfish (not reported as X-Wing)', () => {
  const s = emptyState();
  for (const r of [0, 4, 8]) removeDigit(s, cellsInRow(r, [0,2,3,5,6,8]), 7);
  expect(xWing.find(s)).toBeNull();
  expectElims(swordfish.find(s), [1,2,3,5,6,7].flatMap(r => [r*9+1, r*9+4, r*9+7]), [7]);
});
test('XY-Wing', () => {
  const s = emptyState(); restrict(s, 0, [1,2]); restrict(s, 5, [1,3]); restrict(s, 27, [2,3]);
  const st = xyWing.find(s)!;
  expectElims(st, [32], [3]);
  expect(st.cells.sort((a,b)=>a-b)).toEqual([0, 5, 27]);
});
test('technique order matches spec', () =>
  expect(TECHNIQUES.map(t => t.name)).toEqual(['Naked Single','Hidden Single','Pointing Pair','Box-Line Reduction','Naked Pair','Hidden Pair','Naked Triple','Hidden Triple','X-Wing','Swordfish','XY-Wing']));
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/techniques-advanced.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement a generic `findFish(s, n)` (n = 2 for X-Wing, 3 for Swordfish), plus `xyWing`.** XY-Wing: for each bivalue pivot `{x,y}`, find bivalue peers `{x,z}` and `{y,z}` that are not peers of each other. Eliminate `z` from cells that are peers of both pincers.
- [ ] **Step 4: Run the tests to confirm they pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "feat(engine): x-wing, swordfish, xy-wing"`

---

### Task 6: Grader and hint engine

**Files:**
- Create: `src/grader.ts`, `src/hint.ts`
- Test: `test/grader.test.ts`, `test/hint.test.ts`

**Interfaces:**
- Consumes: `TECHNIQUES`, `TECHNIQUE_TIER`, `createCandidateState`, `applyStep`, `solve`
- Produces:
  - `interface GradeResult { tier: Tier | null; hardest: TechniqueName | null; solvedByLogic: boolean; steps: Step[]; techniqueCounts: Partial<Record<TechniqueName, number>> }`. `tier` is null iff `!solvedByLogic`. An already-complete grid gives `{ tier: 'Easy', hardest: null, steps: [] }`.
  - `grade(puzzle: Grid, variant?: Variant): GradeResult`. Throws `UnsupportedVariantError` if `variant.constraints.length > 0`, and `InvalidPuzzleError` on duplicate givens.
  - `type Hint = { kind: 'step'; step: Step; leadUp: Step[] } | { kind: 'mistake'; cells: number[]; explanation: string } | { kind: 'reveal'; cell: number; digit: number; explanation: string } | { kind: 'solved' }`
  - `getHint(puzzle: Grid, current: Grid, solution: Grid, variant?: Variant): Hint`. Throws `InvalidPuzzleError` if `current` changes a given or the lengths differ. It is called server-side only, because it takes the solution.

- [ ] **Step 1: Write the failing tests**

```ts
// grader.test.ts
test('Wikipedia puzzle is Easy', () => {
  const g = grade(parseGrid(WIKIPEDIA_EASY));
  expect(g).toMatchObject({ tier: 'Easy', solvedByLogic: true });
  expect(['Naked Single', 'Hidden Single']).toContain(g.hardest);
});
test.each([INKALA_2012, AI_ESCARGOT])('%s is beyond the technique set', s => {
  expect(grade(parseGrid(s))).toMatchObject({ tier: null, solvedByLogic: false });
});
test.skip /* un-skip in Task 7 */('tier = tier of hardest technique used', () => {
  for (let i = 0; i < 30; i++) {
    const { puzzle } = generate({ seed: `g${i}` });
    const g = grade(puzzle);
    const max = Math.max(...g.steps.map(s => TIERS.indexOf(TECHNIQUE_TIER[s.technique])));
    expect(g.tier).toBe(TIERS[max]);
  }
});
test('soundness: no step contradicts the solution', () => {       // Review Focus #5
  for (const s of [WIKIPEDIA_EASY, INKALA_2012, AI_ESCARGOT /* + 50 generated in Task 7 */]) {
    const p = parseGrid(s); const sol = solve(p)!;
    for (const st of grade(p).steps) {
      for (const e of st.eliminations) expect(sol[e.cell]).not.toBe(e.digit);
      for (const pl of st.placements) expect(sol[pl.cell]).toBe(pl.digit);
    }
  }
});
test('rejects invalid and constrained variants', () => {
  expect(() => grade(parseGrid('11' + '.'.repeat(79)))).toThrow(InvalidPuzzleError);
  expect(() => grade(new Uint8Array(81), { ...STANDARD_9, constraints: [{ prune: () => true }] })).toThrow(UnsupportedVariantError);
});

// hint.test.ts
const p = parseGrid(WIKIPEDIA_EASY), sol = solve(p)!;
test('first hint is a correct single', () => {
  const h = getHint(p, p, sol);
  expect(h.kind).toBe('step');
  if (h.kind === 'step') {
    expect(h.step.placements.length).toBeGreaterThan(0);
    for (const pl of h.step.placements) expect(sol[pl.cell]).toBe(pl.digit);
    for (const st of h.leadUp) expect(st.placements).toEqual([]);
  }
});
test('wrong player digit → mistake, checked before logic', () => {     // Review Focus #2
  const cur = p.slice(); const cell = cur.indexOf(0);
  cur[cell] = (sol[cell] % 9) + 1;
  expect(getHint(p, cur, sol)).toMatchObject({ kind: 'mistake', cells: [cell] });
});
test('solved board', () => expect(getHint(p, sol, sol)).toEqual({ kind: 'solved' }));
test('stalled logic → reveal', () => {
  const q = parseGrid(INKALA_2012), qs = solve(q)!;
  const cur = q.slice(); for (const st of grade(q).steps) for (const pl of st.placements) cur[pl.cell] = pl.digit;
  const h = getHint(q, cur, qs);
  expect(h.kind).toBe('reveal');
  if (h.kind === 'reveal') expect(qs[h.cell]).toBe(h.digit);
});
test('altered given → throws', () => { const cur = p.slice(); cur[0] = 1; expect(() => getHint(p, cur, sol)).toThrow(InvalidPuzzleError); });
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/grader.test.ts test/hint.test.ts`. Expected: FAIL. The generated-puzzle test stays `.skip` until Task 7 un-skips it.
- [ ] **Step 3: Implement `grade`.** Loop: try `TECHNIQUES` in order, apply the first step found, record it, and restart from the easiest. Stop when the grid is solved or no technique fires.
- [ ] **Step 4: Implement `getHint`.** Check, in order: the input is valid; the board is solved; mistakes (filled non-given cells ≠ solution, all listed); then run the grader's technique loop on a scratch `createCandidateState(current)` until the first step with a placement. Return that step as `step`, and the elimination-only steps applied before it (in order) as `leadUp`. Players can't persist eliminations, so returning a bare elimination step would repeat forever. If the loop stalls with no placement, reveal the lowest-index empty cell with the fewest candidates.
- [ ] **Step 5: Run the tests to confirm they pass.** Expected: PASS.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "feat(engine): difficulty grader and hint engine"`

---

### Task 7: Seeded generator with symmetry and target tier

**Files:**
- Create: `src/generator.ts`
- Modify: `test/grader.test.ts` (un-skip the tier test and extend the soundness loop with 50 generated puzzles)
- Test: `test/generator.test.ts`

**Interfaces:**
- Consumes: `createRng`, `solve`, `countSolutions`, `grade`, `TIERS`
- Produces:
  - `type Symmetry = 'none' | 'rotational' | 'mirror'` (rotational = 180°, `i ↔ cellCount-1-i`; mirror = `(r,c) ↔ (r, size-1-c)`)
  - `interface GenerateOptions { seed: string; variant?: Variant; symmetry?: Symmetry /* default 'rotational' */; targetTier?: Tier; maxAttempts?: number /* default 50 */ }`
  - `interface GeneratedPuzzle { seed: string; variantId: string; puzzle: Grid; solution: Grid; grade: GradeResult; attempt: number; generatorVersion: 1 }`
  - `generate(opts: GenerateOptions): GeneratedPuzzle`. Throws `GenerationError` (message includes seed, target and attempts) when no attempt succeeds. `export const GENERATOR_VERSION = 1`.
- Algorithm (DECISIONS.md #7). For attempt `a` in `0..maxAttempts-1`, use `rng = createRng(\`${seed}#${a}\`)`, then:
  1. `solution = solve(empty, { variant, rng })`.
  2. Build the symmetry orbits and shuffle them with `rng`.
  3. For each orbit, clear its cells. Restore them if `countSolutions !== 1`, or if `targetTier` is set and `grade` gives `null` or a tier above the target.
  4. Accept if the final grade is non-null and equals `targetTier`, when one was given.
  
  For variants with constraints, skip grading and accept with `grade` = `{ tier: null, ... }`.

- [ ] **Step 1: Write the failing tests**

```ts
test('same seed → identical puzzle', () => expect(generate({ seed: 'daily-2026-12-01' })).toEqual(generate({ seed: 'daily-2026-12-01' })));
test('different seeds differ', () => expect(generate({ seed: 'a' }).puzzle).not.toEqual(generate({ seed: 'b' }).puzzle));
test('golden puzzles (pin seed stability)', () => {                         // Review Focus #3
  for (const seed of ['golden-1', 'golden-2', '']) expect(formatGrid(generate({ seed }).puzzle)).toMatchSnapshot(seed || 'empty');
});
test('every generated puzzle is unique, consistent and graded', () => {
  for (let i = 0; i < 40; i++) {
    const g = generate({ seed: `u${i}` });
    expect(countSolutions(g.puzzle)).toBe(1);
    expect(solve(g.puzzle)).toEqual(g.solution);
    expect([...g.puzzle].every((d, j) => d === 0 || d === g.solution[j])).toBe(true);
    expect(g.grade.tier).not.toBeNull();
  }
});
test.each(['rotational', 'mirror'] as const)('%s symmetry', sym => {
  const { puzzle } = generate({ seed: 'sym', symmetry: sym });
  for (let i = 0; i < 81; i++) {
    const j = sym === 'rotational' ? 80 - i : Math.floor(i / 9) * 9 + (8 - (i % 9));
    expect(puzzle[i] === 0).toBe(puzzle[j] === 0);
  }
});
test.each(['Easy', 'Medium', 'Hard'] as const)('target %s', tier => {
  for (let i = 0; i < 3; i++) expect(generate({ seed: `t${tier}${i}`, targetTier: tier }).grade.tier).toBe(tier);
});
test.each(['Expert', 'Fiendish'] as const)('target %s', { timeout: 120_000 }, tier => {
  expect(generate({ seed: `t${tier}`, targetTier: tier, maxAttempts: 500 }).grade.tier).toBe(tier);
});
test('unreachable target ends in bounded time', () => {                    // Review Focus #4
  const t = performance.now();
  try { expect(generate({ seed: 'x', targetTier: 'Fiendish', maxAttempts: 1 }).grade.tier).toBe('Fiendish'); }
  catch (e) { expect(e).toBeInstanceOf(GenerationError); }
  expect(performance.now() - t).toBeLessThan(5000);
});
test.each([MINI_6, DIAGONAL_9])('generates $id', v => {
  const g = generate({ seed: 'v', variant: v });
  expect(countSolutions(g.puzzle, { variant: v })).toBe(1);
});
test('solver < 50ms on 200 generated minimal puzzles', () => {
  for (let i = 0; i < 200; i++) {
    const { puzzle } = generate({ seed: `perf${i}`, symmetry: 'none' });
    const t = performance.now(); solve(puzzle); expect(performance.now() - t).toBeLessThan(50);
  }
});
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/generator.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `generate` per the algorithm above.**
- [ ] **Step 4: Run the full suite to confirm it passes.** Run `pnpm -F @gridlock/engine test`. Expected: all PASS, with new snapshots written. Review and check them in. If Fiendish exceeds the timeout, record the measured rate in DECISIONS.md and raise `maxAttempts`; do not loosen the tier mapping.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "feat(engine): seeded symmetric generator with target tiers"`

---

### Task 8 (stretch): Killer cages via `Constraint`

**Files:**
- Create: `src/variants/killer.ts`
- Test: `test/killer.test.ts`

**Interfaces:**
- Consumes: `Constraint`, `Variant`, `STANDARD_9`, `solve`, `countSolutions`
- Produces: `interface Cage { cells: number[]; sum: number }`; `killerVariant(cages: Cage[], base?: Variant): Variant` (`id: 'killer9'`, `constraints: [killerConstraint(cages)]`). The constraint enforces no repeats within a cage and restricts each cage cell's candidates to the union of digit-sets that sum to `sum` and are compatible with the cage's placed values.

- [ ] **Step 1: Write the failing tests**

```ts
test('cage sums from a real solution are satisfied', () => {
  const sol = solve(new Uint8Array(81), { rng: createRng('k') })!;
  const cages = Array.from({ length: 81 / 3 }, (_, i) => { const cells = [3*i, 3*i+1, 3*i+2]; return { cells, sum: cells.reduce((a, c) => a + sol[c], 0) }; });
  const out = solve(new Uint8Array(81), { variant: killerVariant(cages) })!;
  for (const cg of cages) expect(cg.cells.reduce((a, c) => a + out[c], 0)).toBe(cg.sum);
});
test('impossible cage → null', () => expect(solve(new Uint8Array(81), { variant: killerVariant([{ cells: [0, 1], sum: 2 }]) })).toBeNull());
test('grader refuses killer', () => expect(() => grade(new Uint8Array(81), killerVariant([]))).toThrow(UnsupportedVariantError));
```

- [ ] **Step 2: Run the tests to confirm they fail.** Run `pnpm -F @gridlock/engine exec vitest run test/killer.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `killerConstraint`.** Precompute the valid digit-combination masks per (cage size, sum) once. Do not modify `solver.ts`; if that turns out to be necessary, the `Constraint` interface is wrong, so stop and raise it.
- [ ] **Step 4: Run the tests to confirm they pass.** Expected: PASS, with the full suite still green.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "feat(engine): killer cages via pluggable constraint"`
