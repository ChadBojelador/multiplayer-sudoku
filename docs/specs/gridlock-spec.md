# Build "GRIDLOCK": a real-time multiplayer Sudoku platform

You are building a production-quality, real-time multiplayer Sudoku web app. It should feel as polished as chess.com or Lichess, but for Sudoku. Plan before coding, work in the phases below, and don't move to the next phase until the current one is working and tested.

## Core principles
- **Server-authoritative.** The client never receives the solution. Every move is validated on the server. Assume players will open DevTools and try to cheat.
- **Build the engine from scratch.** No Sudoku libraries. I want to understand every part of the generator, solver and difficulty grader.
- **Real-time first.** Every player sees moves, pencil marks and cursors in under 100ms on a normal connection.
- **Works on mobile.** Touch input, a number pad, and no horizontal scrolling on a 375px screen.

## Tech stack (suggested; justify any change)
- Frontend: React + TypeScript + Vite, Tailwind, Framer Motion for animation
- Backend: Node + TypeScript, WebSockets (`ws` or Socket.IO), one shared types package for client and server
- Storage: Postgres for users, matches, ratings and replays; Redis for live rooms and matchmaking queues
- Monorepo: `/apps/web`, `/apps/server`, `/packages/engine`, `/packages/shared`

## Phase 1: The engine (`/packages/engine`, pure TypeScript, fully unit-tested)
1. **Solver.** A bitmask backtracking solver with constraint propagation. It must solve any valid 9x9 puzzle in under 50ms.
2. **Uniqueness checker.** It counts solutions and stops early at 2.
3. **Generator.** It builds a full valid grid, then removes clues while keeping the solution unique. Support symmetric clue patterns.
4. **Human-style difficulty grader.** It solves the puzzle with human techniques in order of difficulty: naked/hidden singles, pointing pairs, box-line reduction, naked/hidden pairs and triples, X-Wing, Swordfish, XY-Wing. The difficulty grade comes from the hardest technique needed, not from the clue count. Output tiers: Easy / Medium / Hard / Expert / Fiendish.
5. **Hint engine.** It returns the next logical step as structured data, e.g. `{ technique: "X-Wing", cells: [...], eliminations: [...], explanation: "..." }`, so the UI can highlight it and teach it.
6. **Seeded generation.** The same seed always produces the same puzzle, which makes daily challenges and fair races possible.
7. **Variants (stretch).** Use a pluggable constraint system so Killer, Diagonal (X-Sudoku), and 6x6/16x16 grids can be added without rewriting the solver.

Write thorough tests: every generated puzzle has exactly one solution, the grader matches known benchmark puzzles, and the solver handles the "hardest known" puzzles.

## Phase 2: Multiplayer core
- Rooms with shareable codes and links, a lobby, ready-up, host controls and a countdown
- A WebSocket protocol with typed messages, sequence numbers and idempotent move handling
- **Presence:** each player has a colored cursor and name tag on the cell they're focused on
- **Reconnection:** refresh or lose Wi-Fi mid-game and you rejoin with full state restored within 30 seconds
- **Conflict resolution:** when two players edit the same cell at once, the server orders the moves and both clients reconcile with no flicker (optimistic UI with rollback)
- Pencil marks sync in co-op mode and stay private in competitive modes

## Phase 3: Game modes
1. **Co-op:** everyone solves one board together. The board shows who placed each digit, and a shared mistake counter ends the game at 3 strikes.
2. **Race (1v1 to 8 players):** same seeded puzzle, separate boards. A live progress bar for each opponent shows percent filled, but never which cells.
3. **Territory:** one shared board. A correct placement claims the cell in your color, and a wrong one locks you out for 5 seconds. The player with the most cells wins. Add a bonus for completing a row, column or box.
4. **Battle Royale (up to 50 players):** everyone races, and the slowest players are eliminated in waves. Clearing a box sends "garbage" to a random opponent, such as a fogged cell or a scrambled pencil mark, Tetris 99-style.
5. **Daily Challenge:** one seeded puzzle per day for everyone, with a global leaderboard and a streak counter.

## Phase 4: Competitive layer
- Accounts (email magic link plus guest play), profiles, stats, and solve-time histograms per difficulty
- **Glicko-2 ratings** per mode, with ranked matchmaking queues that widen the rating range over time
- **Replays:** store each match as an event log and build a replay viewer with scrubbing and playback speed control
- **Spectator mode:** watch live games, see all players' boards, and get an optional delay to prevent ghosting
- **Anti-cheat:** flag statistically impossible solve patterns, such as a constant placement rate with no thinking pauses or a perfect solution order on Fiendish puzzles

## Phase 5: Polish
- Keyboard-first controls: arrow keys, number keys, Shift+number for pencil marks, and undo/redo
- Highlighting: same digit, related row/column/box, and conflicts
- Satisfying animations for completing a row, column or box, and a big finish celebration
- Sound design with a mute toggle
- Light and dark themes, plus a colorblind-safe palette for player colors (never rely on color alone)
- Accessibility: ARIA grid roles, screen-reader cell announcements, focus management
- Emotes and quick chat during matches (preset phrases only, no free text in ranked)

## Deliverables
- A README covering architecture, a diagram of the WebSocket message flow, and how to run everything locally with a single `docker compose up`
- Unit tests for the engine, integration tests for the room/move protocol, and one Playwright end-to-end test where two browsers play a co-op game to completion
- A load-test script that simulates 200 concurrent rooms and reports p95 move latency

## How to work
- Start by writing `PLAN.md` with the architecture, the message protocol schema, the database schema, and the risks you foresee. Then begin Phase 1.
- When you make a non-obvious decision, briefly explain why in a comment or in `DECISIONS.md`.
- Ask me before adding any paid service or major dependency.
