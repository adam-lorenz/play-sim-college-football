# PRD-02: The deterministic core

**Status:** draft 1, 2026-11-28. **Phase:** P0 (Dec 7–18). **Decisions:** D11, D13. **Needs:** PRD-01 merged through S1.4. **Milestone:** M0.

**In one sentence:** build the seeded random generator, the event log and the golden-hash tooling so that any game, season or world can be replayed byte for byte, and so that adding a new feature never changes the dice of an old one.

## 1. Why
Football is full of dice: every snap draws many numbers. If one new feature (say, penalties) takes a draw from the shared stream, every old result changes, calibration baselines break, and nobody can tell what caused a difference. Hoops met exactly this ("an RNG-stream shift"). The fix is to design it out: **named substreams** whose seeds come from a path, not from how many draws came before.

## 2. Scope and out of scope
**In:** `Random` with `fork`; deterministic math helpers; canonical serialization of events; the event log type and replay hash; golden tooling; V4 made real; a cross-OS proof.
**Out:** football event types (PRD-05); any use of the generator by game logic.

## 3. Design

### 3.1 `Random` (`src/domain/random.ts`)
```ts
interface Random {
  readonly path: string                 // "world-7/season-2027/game-0042/offense"
  next(): number                        // [0, 1), from 32 random bits / 2^32
  int(min: number, maxInclusive: number): number   // unbiased (rejection sampling)
  chance(p: number): boolean            // p in [0,1]; throws outside
  pick<T>(items: readonly T[]): T       // throws on empty
  weighted<T>(items: readonly { item: T; weight: number }[]): T  // weights >= 0, sum > 0
  normal(mean: number, sd: number): number   // sum of 12 uniforms minus 6: no log, no cos
  fork(label: string): Random
}
createRandom(seed: string): Random
```
- **Generator:** `sfc32` (four 32-bit words). **Seeding:** `cyrb128` applied to the string `seed + "|" + path`. Both are pinned in code with a comment; changing either shifts every result and needs a golden update with a reason.
- **`fork(label)`** makes a child whose path is `parent.path + "/" + label`. **The child's state depends only on the seed and that path, never on how many draws the parent or siblings made.** Labels must match `^[a-z0-9:_-]+$`; two forks with the same label from the same parent are the same stream (use unique labels).
- Every function draws a **fixed number of values** (document each), so the draw count is part of the contract.

### 3.2 Deterministic math (`src/domain/det-math.ts`)
`exp`, `ln`, `sin`, `cos`, `powf` implemented with fixed-iteration series using only `+ - * /` and `Math.sqrt` (exactly rounded in every engine). JavaScript's built-in `Math.exp` and friends may differ by a last digit between engines and machines; a one-digit difference can flip a play and diverge a season. Guard G3 enforces use of this file.

### 3.3 Event log (`src/domain/log/`)
- `LogEvent = { seq: number; type: string; … }`. `seq` starts at 0 and is contiguous.
- **Integers only in events.** Yards, seconds, rates in basis points: all whole numbers. A validator rejects any non-integer number in an event. (Float math inside a calculation is allowed if the result is rounded explicitly before it is recorded.)
- `canonicalize(event)`: JSON with keys sorted, no whitespace. `canonicalLines(log)`: one line per event, `\n` separated, UTF-8, never `\r\n`.
- **Hashing happens outside the domain:** `verify/` and `scripts/` compute SHA-256 over `canonicalLines`, so the domain stays free of Node built-ins.

### 3.4 Goldens (`verify/`)
- `verify/goldens.ts` is a registry: each golden has a `name`, a `seed`, and a function that returns the lines to hash.
- `verify/golden.json` stores `{ "<name>": { "seed": "...", "sha256": "..." } }`.
- V4 recomputes every golden and compares. A mismatch prints name, expected, got, and the reproduce command.
- `pnpm verify --update-golden --reason "<why>"` rewrites changed hashes and **appends** to `verify/GOLDEN-LOG.md`: date, name, old hash, new hash, reason. The flag fails without a reason of at least 20 characters. The log is append-only; a unit test rejects a diff that edits or deletes a line.

## 4. Slices
| ID | Slice | Done when | Needs |
|---|---|---|---|
| S2.1 | `Random` core: sfc32, cyrb128, `next`, `int`, `chance`, `pick`, `weighted`; documented draw counts | Vitest passes with **frozen test vectors**: seed `"test"` first 8 `next()` values and first 8 `int(0,99)` values as literals in the test | PRD-01 |
| S2.2 | `fork` and path derivation | Tests: (a) forks with different labels give different sequences; (b) drawing 500 values from fork B first does not change fork A's first 1,000 values; (c) the same seed and path reproduce exactly; (d) bad labels throw | S2.1 |
| S2.3 | `det-math.ts` and `normal` | Tests: each function within 1e-9 of the built-in over 200 sample inputs **and** 20 frozen literal outputs per function; `normal(0,1)` over 100,000 draws has mean within ±0.01 and sd within 1.00 ±0.01 | S2.1 |
| S2.4 | Canonical serializer; integer-only validator | Tests: key order does not change the output; a float in an event throws with its path; `\r\n` never appears | PRD-01 |
| S2.5 | `EventLog`: `append` enforces `seq`; `canonicalLines`; `replayLines(seed, fn)` helper | Tests: out-of-order `seq` throws; same inputs give identical lines | S2.4 |
| S2.6 | Golden tooling: `goldens.ts`, `golden.json`, `--update-golden --reason`, `GOLDEN-LOG.md`, append-only test | Updating without a reason fails; a hand-edit to the log fails the unit test | S2.5 |
| S2.7 | V4 made real: register goldens `random-sequence` (first 10,000 `next()` of seed `"golden"`), `fork-tree` (a 3-level fork tree, 1,000 draws per leaf), `det-math-table`; remove the PRD-01 self-check or keep it as golden `toolchain` | `pnpm verify` shows `PASS V4 determinism (4 goldens)`; changing one `sfc32` constant turns it red (sabotage script added) | S2.2, S2.3, S2.6 |
| S2.3b | Distribution toolbox, no gameplay choice: add `logNormal`, `skewNormal`, `triangular` and `exponential` alongside `normal`, each deterministic and built on `det-math`. Which shape gameplay uses is a D22 design decision and is **not** made here | Tests: frozen literal outputs per function; 100,000-draw mean and spread within ±1% of the closed-form value for two parameter sets each | S2.3 |
| S2.8 | **Cross-OS proof** | The same `pnpm verify` golden hashes on Linux and on Adam's Windows PC; the PR shows both outputs side by side | **Claude** (needs the Windows machine; if it cannot be reached, STOP: person-only step) |

## 5. Acceptance criteria
- [ ] `pnpm verify` PASS with V4 reporting at least 4 goldens.
- [ ] Fork independence test (S2.2 b) passes, and **fails** when `fork` is sabotaged to derive from the parent's current state (sabotage script).
- [ ] `src/domain` contains no call to `Math.exp`, `Math.log`, `Math.sin`, `Math.cos` or `Math.pow` outside `det-math.ts` (G3 green; sabotage script red).
- [ ] The same seed run on Linux and Windows gives identical hashes (S2.8).
- [ ] `pnpm verify --update-golden` without `--reason` exits 1 and changes nothing.
- [ ] Event payloads contain no non-integer numbers (validator test).
- [ ] Running V4 three times gives identical results.

## 6. Traps
- **Do not seed forks from the parent's state.** That recreates the exact bug this PRD exists to prevent.
- **Do not add a draw "just to be safe."** A new draw changes every later value in that stream. If a feature needs randomness, give it its own fork label.
- **Do not read the clock for anything inside the domain**, not even for logging.
- **Do not use `Array.prototype.sort` without a total order,** and never sort by display name. Equal keys must have a deterministic tie-break (use the stable id).
- **Iterate maps and objects in a defined order** (sorted ids), never insertion order, wherever the order feeds a draw.

## 7. Open questions
None.
