# Decisions

Short records of non-obvious choices. Newest at the bottom.

1. **`ws` over Socket.IO.** We need our own sequence numbers, idempotency and resume protocol regardless, so Socket.IO's reconnection and rooms would duplicate that work while adding framing overhead and its own ack semantics. `ws` keeps the wire format exactly what `packages/shared` defines.
2. **pnpm workspaces** for the monorepo. Strict dependency isolation stops `apps/web` from accidentally importing server-only code.
3. **Vitest** as the test runner for every package. It's native ESM and TS, and shares config with Vite.
4. **Cells are 0-based indices `row * size + col`; digits are 1..size.** Human-facing text (hint explanations) uses 1-based `r1c1` notation.
5. **Difficulty tiers follow the spec's technique order literally.** Easy = singles; Medium = pointing pairs, box-line reduction; Hard = naked/hidden pairs and triples; Expert = X-Wing, Swordfish; Fiendish = XY-Wing. Puzzles that need techniques beyond XY-Wing get `tier: null` and are never served.
6. **Seeded RNG = cyrb128 hash → sfc32.** It uses only 32-bit integer ops (`Math.imul`, `>>>`), so output is identical on every JS engine. `Math.random` is banned in `packages/engine` (enforced by a lint rule/test).
7. **Generator removes clues only while the grade stays ≤ the target tier**, then accepts if the grade equals the target. This converges far faster than generating at random and filtering.
8. **The solver doesn't use the grader's techniques.** It uses only singles propagation plus MRV branching. That keeps it fast and independent, so it can cross-check the grader.
