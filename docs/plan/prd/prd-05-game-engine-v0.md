# PRD-05: The single-game engine, version 0

**Status:** draft 1, 2026-11-28. **Phase:** P1 (Jan 4 – Feb 12). **Decisions:** D2, D11, D13. **Needs:** PRD-02, PRD-03, PRD-04. **Milestone:** feeds M1 (calibration is PRD-06).

> **Design not locked (register D22).** The ratings, formulas, playbook and game-plan rules in this PRD are Claude's drafts, not Adam's decisions. They go to Adam as Decision Pack 2 before PRD-04 starts. Until each one is approved in the register, any slice that needs it is parked (labels `blocked` + `design`); builders must not implement the draft values.

**In one sentence:** simulate one college football game, snap by snap, from a seed and two teams, producing an event log that replays exactly and a box score built only from that log, with the three pillar hooks (scheme, game plan, depth) present but simple so later PRDs deepen them instead of reshaping the engine.

## 1. Why
Play-by-play is the product (D11), and everything downstream (season, recruiting, calibration, the UI's play feed) reads this log. It must be correct, replayable and testable by command before anything is built on it. Version 0 is deliberately plain: the **shape** is right; the numbers are placeholders that PRD-06 calibrates against sourced statistics.

## 2. Scope and out of scope
**In:** game state; clock; down, distance and possession; run, pass, punt, field goal, kickoff, extra point; scoring; overtime; a small playbook; a fourth-down decision driven by a game-plan setting; event log; box score from the log; CLI; invariants; a benchmark.
**Out:** penalties, injuries, in-game fatigue, weather, two-point attempts, timeouts by AI beyond a simple rule, individual formations (PRD-07), real play-calling AI (PRD-07), the UI.

## 3. Design

### 3.1 State and events
```ts
GameState { quarter: 1..4 | "OT", clockSec: number, offense: "home"|"away", down: 1..4, toGo: number,
            yardLine: number /* 1..99 from the offense's own goal */, score: {home, away},
            possessionNo: number, timeouts: {home, away}, ot?: { round, possession } }
GameEvent (all numbers integers)
  KICKOFF { team, returnYards, startYardLine }
  SNAP    { playType, offenseCall, defenseCall, carrierId?, targetId?, yards, result, clockUsedSec }
  SCORE   { team, kind: "TD"|"FG"|"XP"|"SAFETY", points }
  TURNOVER{ kind: "INT"|"FUMBLE"|"DOWNS", team }
  POSSESSION { team, reason }
  QUARTER_END | HALF_END | GAME_END { final }
```
**One source of truth:** the event log. The box score and every total are **built from the log** (`buildBoxScore(log)`); nothing keeps a separate running tally that could drift.

### 3.2 Randomness
Each game takes `rng = createRandom(seed).fork("game:" + gameId)` and uses sub-forks: `kicking`, `run`, `pass`, `playcall`, `clock`, `ot`. Adding a play type adds a fork; it never changes another's draws.

### 3.3 Play selection and resolution (v0)
- **Offense picks** from five calls: `inside_run`, `outside_run`, `short_pass`, `deep_pass`, `screen`, weighted by down, distance, score and the **game plan** (§3.4). **Defense picks** from `base`, `blitz`, `nickel`, `prevent`.
- **Matchup score** = weighted average of the relevant attributes of the on-field players (from `autoDepth` units, fixed "balanced" formation in v0) minus the opponent's; weights are in `data/packs/engine/engine-v0.json`.
- **Run:** yards ≈ Normal(μ, σ) with μ rising with matchup, rounded to an integer, floor −4; a small chance of a **breakaway** adds 10–60 yards (chance rises with the speed edge). Fumble chance small, higher on defense `blitz`.
- **Pass:** sack chance falls with pass-block edge and rises on `blitz`; otherwise complete, incomplete or interception by accuracy, coverage and depth bucket; completion yards drawn by depth bucket; target chosen by `catching`, `routeRunning` and depth-chart order.
- **Kicking:** punt distance from `kickPower`; field goal make probability from distance and `kickAccuracy`; kickoff return yards drawn; extra point near-certain.
- **Clock:** each snap uses seconds from `engine-v0.json` (run, completion and incompletion differ; incompletions stop the clock). `tempo` (§3.4) scales it. Quarter and half end events fire exactly at zero.
- **Overtime** follows the rules pack (R1): alternating possessions from the 25, no ties. v0 implements the standard alternating format only; later formats come from data.
- **All parameters live in `engine-v0.json`,** with a header marking them **placeholders** until PRD-06. Code holds structure; data holds numbers.

### 3.4 Game plan (the hook that must matter)
```ts
GamePlan { tempo: 0..1, runBias: 0..1, fourthDownAggression: 0..1, blitzRate: 0..1 }
```
`decide4thDown(state, gamePlan)` uses a data table `fourthDownBase[yardLineBucket][distanceBucket]` giving a base go-for-it probability, shifted by `(fourthDownAggression − 0.5) × 0.6` and clamped to [0,1]. Every setting must **visibly change outcomes** (§5) or it does not ship.

### 3.5 Scheme hook
`Team.scheme: { offense: string, defense: string }` is carried in the game input and recorded in the first event, and `engine-v0.json` has a `schemeFit` table mapping scheme ids to attribute emphases. v0 ships **two** offensive and **two** defensive schemes with a small, tested effect (PRD-07 builds the real system on this hook).

## 4. Slices
| ID | Slice | Done when | Needs |
|---|---|---|---|
| S5.1 | Types: `GameState`, `GameEvent`, `GamePlan`, `GameInput`; `engine-v0.json` skeleton with schema | `pnpm typecheck` and `pnpm data:validate` PASS | PRD-04 S4.1 |
| S5.2 | Clock and period rules: pure functions `advanceClock`, quarter/half transitions | Table tests; clock never negative, never increases within a quarter | S5.1 |
| S5.3 | Down, distance, possession transitions: pure `applyYards`, first down, turnover on downs, touchback, safety | Table tests for 40 cases incl. goal-line, own-goal-line, 4th-down fail; no state with `down` outside 1..4 | S5.1 |
| S5.4 | Play selection: `chooseOffenseCall`, `chooseDefenseCall`, `decide4thDown` | With a=0 vs a=1 over 500 fixed seeds, 4th-down attempts differ by at least 30%; sabotage: ignore the setting and the test goes red | S5.1, PRD-02 |
| S5.5 | Run resolution | Over 5,000 plays, mean yards rises monotonically with matchup score across 5 bins; integers only; floor −4 | S5.3, PRD-04 |
| S5.6 | Pass resolution (sack, complete, incomplete, interception, fumble) | Over 5,000 plays, sack rate rises with `blitz`; completion rate falls with coverage edge | S5.3, PRD-04 |
| S5.7 | Kicking: punt, field goal, kickoff, extra point | Field goal make rate decreases with distance (5 bins); punts never cross the end line wrongly | S5.3, PRD-04 |
| S5.8 | Scoring, game end, overtime | Over 200 seeded games: no tied final; final score equals the sum of SCORE events; OT only when tied after four quarters | S5.5–S5.7 |
| S5.9 | `buildBoxScore(log)`: team and player stats from the log only | Box score rebuilt from the log equals totals computed independently in the test | S5.8 |
| S5.10 | CLI `pnpm sim:game --seed <text> --home <id> --away <id>`: prints the final score, box score and event-log hash; `--log` writes lines | Two runs identical; golden `game-0001` registered in V4 | S5.8, PRD-02 S2.7 |
| S5.11 | Invariants I-101…I-109 (§5) registered in V5 | `pnpm verify` PASS; each has a sabotage script | S5.8 |
| S5.12 | `pnpm bench:games --count 1000` prints games per second; and `pnpm report:bands` prints the placeholder band table of §5 | Both run; the report is attached to the PR | S5.10 |

## 5. Acceptance criteria
**Replay and determinism**
- [ ] `pnpm sim:game --seed game-0001 …` run twice (and on Windows and Linux) gives the same event-log hash; 20 further seeds are goldens in V4.
- [ ] **Name invariance:** the same game hash under the `real` and `plain` name packs (PRD-03).
- [ ] Changing `fork("kicking")` usage (adding a draw to kicking) leaves every run, pass and clock draw unchanged (fork-independence test on a game).

**Invariants (V5)**
- [ ] I-101 total points equal the sum of SCORE events. I-102 clock never negative; within a quarter it never increases. I-103 `down` in 1..4 and `toGo` ≥ 1 on every snap. I-104 `yardLine` in 1..99 at every snap. I-105 possession changes only through a POSSESSION event. I-106 every SNAP has exactly one result. I-107 sum of snap yards matches net yards in the box score. I-108 `seq` contiguous from 0. I-109 no player id appears on both teams; every id exists in the rosters.

**The pillar hooks matter**
- [ ] `fourthDownAggression` 0 vs 1: 4th-down attempts per game differ by at least 30% over 500 seeded games.
- [ ] `tempo` 0 vs 1: snaps per game differ by at least 10%.
- [ ] A team with +10 OVR on every unit beats an average team in 60–95% of 500 seeded games (placeholder band).
- [ ] Swapping a team's offensive scheme to the better-fitting one raises its average points over 500 seeded games (a small, tested effect).
- [ ] Taking the best player off a depth chart lowers the team's average points over 500 seeded games.

**Sanity bands (loose placeholders; PRD-06 replaces them with sourced targets, R2)**
- [ ] Over 1,000 seeded games between average teams: snaps per team per game 55–95; points per team 15–40; punts per team 3–9; 4th-down attempts per team 0.5–5; turnovers per team 0.5–3.5. `pnpm report:bands` prints the table and fails if any value leaves its band.

**Speed**
- [ ] `pnpm bench:games --count 1000` reports at least 100 games per second on Adam's PC (warning only in v0; it becomes a gate in PRD-08 because a 260-school season is about 1,600 games).

## 6. Traps
- **Do not keep running totals outside the log.** A second tally drifts and hides bugs. Derive everything from the log.
- **Do not store floats in events.** Round explicitly where a draw becomes a recorded number.
- **A "tied after four quarters" game must go to OT.** Test it with a forced-tie fixture, not by luck.
- **Do not let the settings be decoration.** A game-plan setting with no measurable effect fails §5; remove it or fix it.
- **Do not tune the numbers in this PRD.** v0 numbers are placeholders; tuning without sourced targets just moves the error. PRD-06 owns calibration.
- **Penalties, injuries, fatigue and timeouts are not forgotten, only later.** Their event types are reserved (`PENALTY`, `INJURY`, `TIMEOUT`) so adding them is additive.

## 7. Open questions
All design choices in this PRD are open until Decision Pack 2 is answered (D22). Not blocking for engineering-only slices. The playoff format (Q5) does not affect a single game.
