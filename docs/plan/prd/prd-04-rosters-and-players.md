# PRD-04: Players, rosters and depth charts

**Status:** draft 1, 2026-11-28. **Phase:** P1 (starts Dec 21). **Decisions:** D1, D2, D6, D18, D21, D23, D74. **Needs:** PRD-02 (random), PRD-03 (packs, rules). **Milestone:** feeds M1.

> **Design not locked (register D22).** The ratings, formulas, playbook and game-plan rules in this PRD are Claude's drafts, not Adam's decisions. They go to Adam as Decision Pack 2 before PRD-04 starts. Until each one is approved in the register, any slice that needs it is parked (labels `blocked` + `design`); builders must not implement the draft values.

**In one sentence:** define a generated player, build a roster for any school, and build the depth chart that says who plays where, all from data files and a seed, so PRD-05's game engine has real teams to play.

## 1. Why
Depth and attrition are one of the three pillars (D2). A roster is large, positions matter, and every later system (recruiting, the portal, injuries, schemes) reads and writes the same player and roster types. Getting the model right now, and making it data-driven, keeps later PRDs from reshaping it.

## 2. Scope and out of scope
**In:** the `Player` type and attributes; position groups; overall (OVR) calculation from data; the roster generator; the person-name generator; the depth chart type, auto-builder and validator.
**Out:** progression and aging (PRD-10), recruiting (PRD-10), injuries and fatigue in play (PRD-05 v1+), scheme fit (PRD-07). All **fields** these need are defined here so they never require a data migration, except the D74 eligibility fields (§3.1).

## 3. Design

### 3.1 Player
```ts
Player {
  id: "ply_000001"            // stable, never reused
  name: { first, last }       // generated; see 3.4
  position: Position          // QB RB WR TE OT OG C DE DT LB CB S K P
  classYear: "FR"|"SO"|"JR"|"SR"
  heightIn: number, weightLb: number
  attrs: Record<Attr, number>   // each an integer 0..99
  potential: number            // hidden 0..99, drives progression later
  devTrait: "normal"|"impact"|"star"|"elite"
  starRating: 1..5 | null      // recruit rating when signed; null for walk-ons
  schoolId: SchoolId | null
}
```
**Attributes (24, all 0–99):** physical: `speed, acceleration, strength, agility, stamina, toughness`; mental: `awareness`; skill: `throwPower, throwAccuracy, catching, routeRunning, carrying, vision, runBlock, passBlock, passRush, runStop, tackling, manCoverage, zoneCoverage, kickPower, kickAccuracy`, plus `jumping`. Every position uses a subset; the rest stay low.

Age-based eligibility follows D74 and the sourced rules under R1. The `Player` fields for eligibility are open and must be added here before PRD-04 starts. The `classYear` value for a fifth season is open under D74.

### 3.2 OVR and composition are data, not code
- `data/packs/engine/ovr-weights.json`: for each position, attribute weights summing to 1. `ovr = round(Σ weight × attr)`.
- `data/packs/engine/roster-template.json`: target players per position as **proportions** that scale to the rules pack's roster limit (R1). Initial values are placeholders for Claude to tune in PRD-06: a base mix such as QB 4, RB 6, WR 10, TE 5, OT 7, OG 6, C 3, DE 7, DT 7, LB 10, CB 9, S 6, K 1, P 1, scaled.
- `data/packs/engine/roster-gen.json` (**parked by D23**: how starting strength varies by school is undecided; this file's shape follows that decision): previously drafted as, for each prestige `tier` 1–5, the mean and spread of starter OVR and backup OVR, and the class-year mix.

### 3.3 Roster generation
(**Parked by D23:** the `tier` input below is a draft only and waits on Adam's starting-strength decision.) `generateRoster(schoolId, tier, rules, rng)` returns a roster whose size and mix come from the template and the rules pack, whose OVR distribution follows the tier, and which uses `rng.fork("roster/" + schoolId)` so schools never affect each other. Same inputs, same roster, always.

### 3.4 Person names
`data/packs/people-names/` holds first-name and last-name lists (at least 400 each, varied) and `blocklist-real-people.txt`. The generator picks a first and last name; a full-name match against the blocklist is re-drawn from a sub-fork. **This reduces, and cannot eliminate, an accidental match with a real athlete**; the blocklist is maintained by Claude and the policy (D18, D21) is that every player is invented.

### 3.5 Depth chart
```ts
DepthChart { slots: Record<SlotId, PlayerId[]> }   // ordered best to worst
```
v0 slot list: **offense** QB, RB, TE, WR1, WR2, WR3, OT1, OT2, OG1, OG2, C; **defense** DE1, DE2, DT1, DT2, LB1, LB2, LB3, CB1, CB2, S1, S2; **special** K, P. (PRD-07 replaces this with formation-driven slots.) `autoDepth(roster)` fills each slot with the best available players by position OVR. `validateDepth(chart, roster)` enforces: every id exists; no player listed twice **within a unit**; a player's listed position is allowed for the slot (a mismatch needs an explicit `playsOutOfPosition` flag and applies a penalty in the engine); every starter slot is filled.

## 4. Slices
| ID | Slice | Done when | Needs |
|---|---|---|---|
| S4.1 | Types: `Player`, `Position`, `Attr`, `Roster`, `DepthChart`; JSON Schemas for the engine packs | `pnpm typecheck` and `pnpm data:validate` PASS | PRD-03 S3.1 |
| S4.2 | Person-name generator, lists, blocklist | 10,000 generated names: zero blocklist hits, at least 95% unique full names, deterministic by seed | PRD-02 |
| S4.3 | Attribute generator per position (reads `ovr-weights.json`) | For each position, 1,000 players at target OVR 70 have OVR within ±2 of target; integers only; 0..99 | S4.1 |
| S4.4 | `ovr()` | Test table of 30 hand-computed players matches exactly | S4.3 |
| S4.5 | Roster generator by tier (**parked:** register D23 leaves starting strength undecided; needs Adam's starting-strength decision first) | For the 260-school fixture: every roster within the rules-pack limit; position counts within ±1 of the scaled template; mean starter OVR is strictly higher for tier 1 than tier 5 and monotonic across tiers; same seed gives an identical roster hash | S4.3, S4.4, PRD-03 S3.9 |
| S4.6 | `autoDepth` and `validateDepth` (blocked: depends on S4.5, parked by D23) | `autoDepth` output always validates for 1,000 generated rosters; each validation rule has a failing fixture | S4.5 |
| S4.7 | (blocked: depends on S4.5 via S4.6) CLI: `pnpm roster:gen --school sch_0001 --seed <text>` prints a JSON summary (counts, OVR by position, hash) | Output identical on two runs; a golden `roster-sch_0001` registered in V4 | S4.6, PRD-02 S2.7 |
| S4.8 | (blocked: depends on S4.5) Invariants registered in V5: ratings in 0..99 integers; ids unique across a world; no player on two rosters; roster size within limits | `pnpm verify` PASS; each invariant has a sabotage script | S4.5 |

## 5. Acceptance criteria
- [ ] `pnpm verify` PASS with at least 3 new goldens and 4 new invariants.
- [ ] For all 260 schools, `generateRoster` then `autoDepth` then `validateDepth` succeeds.
- [ ] *(Parked by D23; restated once Adam decides starting strength.)* ~~Mean starter OVR by tier is strictly decreasing 1 → 5; the gap between tier 1 and tier 5 is between 8 and 25 OVR points.~~
- [ ] Generating all 260 rosters twice gives identical hashes; generating them in a different school order gives the identical per-school hashes (proves fork independence).
- [ ] 10,000 person names: zero blocklist hits.
- [ ] No attribute value is non-integer, negative or above 99 anywhere (V5).

## 6. Traps
- **Do not generate schools in sequence from one shared stream.** Use `fork("roster/" + schoolId)`; the order-independence test above catches a mistake.
- **OVR formula changes are balance changes.** Any change to `ovr-weights.json` re-runs the scorecard and logs a reason.
- **Do not hard-code position counts or roster limits.** They come from data and the rules pack.
- **`potential` is hidden from players** and never appears in an event or box score.
- **Two-way players are not supported in v0** (one unit only); the schema allows a second position later without migration.

## 7. Open questions
All design choices in this PRD are open until Decision Pack 2 is answered (D22). Not blocking for engineering-only slices. Two-way player support is a later design question (PRD-07).
