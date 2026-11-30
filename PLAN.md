# GRIDLOCK — Architecture Plan

Spec: [docs/specs/gridlock-spec.md](docs/specs/gridlock-spec.md). Decisions with rationale: [DECISIONS.md](DECISIONS.md).
Per-phase implementation plans live in `docs/superpowers/plans/`. Each phase gets its own plan, written once the previous phase is working and tested.

## 1. Architecture

```
apps/web  (React + Vite + Tailwind + Framer Motion)
   │  WebSocket (JSON envelopes, typed by packages/shared)
   ▼
apps/server  (Node + TypeScript, `ws`, HTTP via Fastify)
   ├── RoomManager ── Room (in-memory, authoritative, one per match)
   │                    └── ModeRules (coop | race | territory | royale | daily)
   ├── Matchmaker  ── Redis sorted sets (queue:{mode})
   ├── Persistence ── Postgres (users, puzzles, matches, events, ratings)
   └── Snapshotter ── Redis (room:{code} snapshot + event stream, for reconnect/crash recovery)

packages/engine  (pure TS: solver, generator, grader, hints; no I/O)
packages/shared  (protocol message types + zod schemas, mode/tier enums; imports nothing from engine)
```

- **Authority.** Each live room is owned by exactly one server process and held in memory, so the move path never touches the database. The solution exists only in server memory and in Postgres `puzzles.solution`; no outbound message type has a field that can carry it.
- **Move path (latency budget < 100ms).** Client sends → server validates (schema, room phase, rate limit, idempotency) → applies → broadcasts event → appends to the Redis stream asynchronously → batches the event to Postgres at match end. No await on storage in the hot path.
- **Scaling.** A single node handles the 200-room target. For horizontal scale, Redis stores `roomnode:{code} → nodeId` and a load balancer routes `/ws?room=CODE` to the owner node. This is deferred until it's needed (see Risks).
- **Client state model.** `rendered = confirmedState ⊕ pendingMoves`. Server events update `confirmedState` and drop acked or rejected pending moves, so rollback is a re-derivation rather than an undo animation. That is what makes it "no flicker".

### WebSocket message flow (one move in co-op)

```mermaid
sequenceDiagram
  participant A as Client A
  participant S as Server (Room)
  participant B as Client B
  A->>A: optimistic apply (pending m1)
  A->>S: move.place {clientMoveId:m1, cell, digit}
  S->>S: validate, check solution, seq=n+1
  S-->>A: event {seq:n+1, moveApplied, clientMoveId:m1, correct}
  S-->>B: event {seq:n+1, moveApplied, ...}
  A->>A: confirmed ⊕ (pending − m1)
  Note over A,S: Reconnect: hello{resume:{room, lastSeq}} → server replays events > lastSeq, or sends a full room.state
```

## 2. Message protocol schema (`packages/shared`)

Envelope, both directions: `{ v: 1, type: string, payload: object }`. Server events also carry `seq` (per-room, monotonic, gap-free). Every inbound message is parsed with a zod schema, and unknown or invalid messages get an `error` response and are dropped.

### Client → Server
| type | payload |
|---|---|
| `hello` | `{ token?: string, resume?: { roomCode: string, lastSeq: number } }` |
| `room.create` | `{ mode: Mode, settings: RoomSettings }` |
| `room.join` / `room.spectate` | `{ roomCode: string }` |
| `room.leave` | `{}` |
| `room.ready` | `{ ready: boolean }` |
| `room.start` / `room.kick` / `room.settings` (host only) | `{}` / `{ playerId }` / `{ settings: RoomSettings }` |
| `queue.join` / `queue.leave` | `{ mode: RankedMode }` / `{}` |
| `move.place` | `{ clientMoveId: string, cell: number, digit: number }` |
| `move.erase` | `{ clientMoveId: string, cell: number }` |
| `move.pencil` | `{ clientMoveId: string, cell: number, digit: number, on: boolean }` |
| `cursor` | `{ cell: number \| null }` (throttled to 20 Hz client-side, coalesced server-side) |
| `hint.request` | `{}` (only modes that allow hints) |
| `emote` | `{ id: EmoteId }` (preset ids only; no free text) |
| `ping` | `{ t: number }` |

### Server → Client
| type | payload |
|---|---|
| `welcome` | `{ playerId, sessionToken, resumed: boolean }` |
| `room.state` | full snapshot: `{ seq, code, mode, phase, hostId, players[], board view, settings, clock }`. The board view is per-recipient, so private pencil marks are filtered out. |
| `event` | `{ seq, at, event: RoomEvent }` |
| `move.rejected` | `{ clientMoveId, reason: 'stale' \| 'locked' \| 'given' \| 'rate_limited' \| 'not_playing' }` (unicast, no seq) |
| `cursor` | `{ playerId, cell }` (unsequenced, lossy) |
| `hint` | `{ hint: Hint }` (engine `Hint` type) |
| `pong` / `error` | `{ t }` / `{ code, message }` |

`RoomEvent` is a union: `playerJoined`, `playerLeft`, `playerReady`, `settingsChanged`, `countdown {startsAt}`, `started {givens, startedAt}`, `moveApplied {clientMoveId, playerId, cell, digit \| null, correct?}`, `pencilChanged` (co-op only), `strike {count}`, `lockout {playerId, until}`, `progress {playerId, pct}`, `garbage {target, kind, cell}`, `eliminated {playerIds}`, `emote`, `finished {results}`.

**Idempotency.** The server keeps the last 256 `clientMoveId`s per player per room. A duplicate gets a re-ack of the original outcome and is not re-applied.

**Correctness oracle.** Telling the client whether a move was correct leaks the solution one cell at a time. Every mode therefore attaches a cost to a wrong placement (co-op strike, territory 5s lockout, race/royale +10s penalty and a strike), and placements are rate-limited to 10/s.

## 3. Database schema (Postgres)

```sql
users(id uuid pk, email citext unique null, display_name text not null, is_guest bool not null,
      created_at timestamptz, last_seen_at timestamptz)
auth_tokens(token_hash bytea pk, email citext not null, expires_at timestamptz, used_at timestamptz null)
sessions(id uuid pk, user_id uuid fk, created_at, expires_at)
puzzles(id uuid pk, seed text not null, variant text not null default 'standard9',
        givens text not null, solution text not null, tier text not null, hardest_technique text,
        unique(seed, variant))
matches(id uuid pk, room_code text, mode text, ranked bool, puzzle_id uuid fk,
        status text check (status in ('playing','finished','aborted')), started_at, ended_at)
match_players(match_id fk, user_id fk, color_index int, placement int, score int,
              finish_ms int null, mistakes int, rating_before real, rating_after real,
              primary key(match_id, user_id))
match_events(match_id fk, seq int, at_ms int, player_id uuid null, type text, payload jsonb,
             primary key(match_id, seq))           -- replay source of truth
ratings(user_id fk, mode text, rating real default 1500, rd real default 350,
        volatility real default 0.06, games int default 0, updated_at, primary key(user_id, mode))
daily_challenges(date date pk, puzzle_id uuid fk)
daily_results(date fk, user_id fk, solve_ms int, mistakes int, completed_at, primary key(date, user_id))
user_streaks(user_id pk fk, current int, best int, last_date date)
anticheat_flags(id uuid pk, match_id fk, user_id fk, rule text, score real, details jsonb,
                created_at, reviewed_at null)
```

Redis keys: `room:{code}` (snapshot hash, TTL 10 min after the match ends), `room:{code}:events` (stream for resume), `queue:{mode}` (zset score = rating, member = `userId`, with a side hash for enqueue time), `roomnode:{code}`.

## 4. Risks

1. **Correctness oracle → brute force.** Mitigated by per-mode penalties and rate limits (§2). Anti-cheat also flags "tries multiple digits in the same cell".
2. **Generator can't hit the Fiendish tier quickly.** XY-Wing-only puzzles are rare, so we pre-generate a puzzle bank offline (seed → puzzle stored in `puzzles`) rather than generating on demand. Ranked and daily games draw from the bank.
3. **Seed stability across releases.** Any change to the generator or RNG silently changes every daily puzzle. Golden snapshot tests pin outputs, and the generator gets a `GENERATOR_VERSION` that is stored with each puzzle.
4. **Battle Royale fan-out.** 50 players × cursors is the worst case for broadcast volume. Cursors aren't sent between separate boards; royale sends only `progress` (at most 2 Hz per player) and `garbage`.
5. **Reconnect within 30s.** Rooms hold a player's slot for 30s after disconnect. The resume path replays from the Redis stream and falls back to a full `room.state`.
6. **Process crash loses live rooms.** We accept this for v1: snapshots in Redis allow best-effort restoration, and matches still `playing` on boot are marked `aborted`.
7. **Email delivery for magic links needs a provider.** Mailpit is used locally (free, in docker compose). The production provider is a paid-service decision for you.
8. **Spectator ghosting.** Spectator streams go through a delay queue (default 0s casual, 30s ranked).

## 5. Phase roadmap (one implementation plan each)

| Plan | Scope | Exit criteria |
|---|---|---|
| 1 | `packages/engine` (Phase 1) | All engine tests green; solver < 50ms on hardest-known; seeded output snapshot pinned |
| 2 | `packages/shared`, `apps/server` room core, `apps/web` board + lobby, docker compose (Phase 2 + co-op) | Protocol integration tests; reconnect test; two-browser co-op Playwright e2e |
| 3 | Race, Territory, Battle Royale, Daily (Phase 3) | Per-mode rule tests; load test for 200 rooms with p95 reported |
| 4 | Accounts, Glicko-2, matchmaking, replays, spectators, anti-cheat (Phase 4) | Glicko-2 matches the paper's worked example; replay round-trip test |
| 5 | Polish, a11y, themes, sound, emotes, README (Phase 5) | axe-core clean; 375px layout check in Playwright |
