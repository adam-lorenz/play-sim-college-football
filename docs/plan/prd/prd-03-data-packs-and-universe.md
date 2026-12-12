# PRD-03: Data packs and the school universe

**Status:** draft 1, 2026-11-28. **Phase:** P0 (Dec 7–18). **Decisions:** D6, D18, D19, D20, D21, D23, D24–D31, D74; research R1, R3. **Needs:** PRD-01 through S1.2. **Open:** Q8 (exact name-pack rules). **Milestone:** M0.

**In one sentence:** define the data-pack format and build the school universe (about 260 FBS and FCS schools with conferences) with two swappable name packs, real and plain, so a single setting changes what every school is called and nothing else.

## 1. Why
Real school names are a legal question counsel may change at any time (D19). If names are woven through the code, a flip becomes a rewrite. If code only ever sees stable school ids and asks a name pack for the display text, a flip is one setting and a re-check that nothing else moved.

## 2. Scope and out of scope
**In:** pack manifest and schemas; the validator; school, conference and name-pack data; `resolveName`; the plain-name pack; the **name-invariance test**; the rules pack skeleton.
**Out:** player names (PRD-04); logos, mascots, colors and uniforms (fields exist, switched off, D20); starting strength (a separate decision, D23).

## 3. Design

### 3.1 Pack layout
```
data/packs/<pack-id>/manifest.json   { id, kind, version, builtOn, sources: [{label, url, retrieved}], checksum }
data/packs/universe-2027/schools.json, conferences.json
data/packs/names-real/names.json
data/packs/names-plain/names.json
data/packs/rules-2027/rules.json
```
`kind` is one of `universe`, `names`, `rules`, `engine`, `calibration`, `people-names`. `pnpm data:validate` validates every pack against its schema and cross-checks them.
`checksum` is `sha256:` + the SHA-256 of the sorted-key canonical JSON (no whitespace) of `{ <file name>: <parsed content> }` over the pack's content files, excluding `manifest.json`.

### 3.2 Schemas (illustrative; the validator is the authority)
```ts
School      { id: "sch_0001", level: "FBS" | "FCS", conferenceId: "con_001", divisionId: null | "div_001", regionId: "US-OH" }   // regionId: campus state (D26)
Conference  { id: "con_001", level: "FBS" | "FCS", group: "power4" | "group6" | "fbsIndependent" | "fcs" | "fcsIndependent", hasTitleGame: null | boolean, divisions: [{ id: "div_001" }] }   // D30; hasTitleGame null = not yet announced (D31), sourced (D24)
NameEntry   { display: string, short: string, nickname: null | string, mascot: null | string, stadium: null | string }
NamePack    { schools: Record<SchoolId, NameEntry>, conferences: Record<ConferenceId, {display, short}>, divisions: Record<DivisionId, {display, short}> }
RulesPack   { seasonWeeks, regularSeasonGames, byesPerTeam, rosterLimit, … ; playoff: { field, autoBids } }
```
- **Ids are stable and never reused or renumbered.** A school's id is its identity for ever, even if it changes conference or name. Ids match `^sch_[0-9]{4}$`, `^con_[0-9]{3}$` and `^div_[0-9]{3}$`.
- No `tier` or other starting-strength field (register D23). Starting strength is a separate design decision, keyed by school id when it is made.
- Optional fields (`nickname`, `mascot`, `stadium`) are `null` by default and **must stay `null` until counsel clears them** (D20); a validator rule fails if any is non-null in the shipped pack unless the manifest has `"cleared": true` with a nonblank `note` and real `date` (`YYYY-MM-DD`) in that names manifest.
- **Rules pack values are sourced.** Each value carries its source and retrieval date. Values not yet sourced are `null`, and the validator fails any `null` when run with `--release`, so nothing ships on a guess. Verified facts so far: the FBS season is 14 weeks with 12 games and two byes starting 2027 (NCAA, June 2026); playoff size is 12 in 2026 and **24 from 2027-28**, the format the game models (D24; NCAA.com, Nov 11 2026).

### 3.3 `resolveName` (`src/domain/names.ts`)
`resolveName(pack: NamePack, schoolId): NameEntry`. Throws on an unknown id. The active pack is a world setting (`namePack: "real" | "plain"`), never read inside simulation logic. **The simulation, the event log and every golden hash use ids only.**

### 3.4 The plain-name pack
Fictional but plausible school names (for example "North Ridge State"), built by a tool from word lists and **committed as data**, not generated at runtime, so a school's plain name never changes. The tool checks every plain name against the real-names pack (case-insensitive, punctuation-insensitive, and token-overlap above a threshold) and refuses a collision. Plain names are unique and the same length of list as the universe.

## 4. Slices
| ID | Slice | Done when | Needs |
|---|---|---|---|
| S3.1 | Pack manifest and schemas as TypeScript types plus JSON Schema; the validator skeleton `pnpm data:validate` | Validator passes on a tiny fixture pack and fails on each of five hand-broken fixtures (bad id, duplicate id, missing manifest, wrong kind, unknown field) | PRD-01 |
| S3.2 | Loader: `loadPacks(dir)` returns typed, frozen objects; `resolveName` | Tests: unknown id throws; the loader returns objects that throw when mutated | S3.1 |
| S3.3 | Cross-pack validation: every school has a conference; each school matches its conference level; membership follows sourced alignment without a universal minimum (D25); **every school has an entry in every names pack**; ids unique and match patterns; counts match `manifest.expectedSchoolCount` | `pnpm data:validate` PASS on the fixture universe; each rule has a failing fixture | S3.2 |
| S3.4 | Optional-field guard: non-null `nickname`/`mascot`/`stadium` fails unless `cleared: true` with note and date | Failing fixture shown; sabotage script added to PRD-01's runner | S3.3 |
| S3.5 | Plain-name tool and committed `names-plain` pack for the fixture universe, with collision check against the real pack; once S3.8a has landed the fixture pack names every division too (fixture names are test data, not on screen). How *real-universe* plain division names read (S3.10), and whether the collision check applies to them, is an open design question (D22) to fold into #32 | Tool is deterministic (same seed, same output); a planted collision is rejected | S3.3 |
| S3.6 | **Name-invariance test:** a stub simulation that hashes only ids; run under both name packs | Hash identical under `real` and `plain`; sabotage: make the stub read a display name and the test goes red | S3.5 |
| S3.7 | Rules pack skeleton with `null` for every unsourced value and a `--release` flag that fails on any `null` | `pnpm data:validate` PASS without `--release`; fails with it until Claude fills the values | S3.1 |
| S3.8a | Universe schema for D26–D31. Conference `group` agrees with its level (`power4`, `group6`, `fbsIndependent` are FBS; `fcs`, `fcsIndependent` are FCS), and each independents group appears at most once per universe (D27). Conference `divisions` with ids `^div_[0-9]{3}$`, unique per universe; a school's `divisionId` is non-null exactly when its conference has divisions, and names one of them. `hasTitleGame` is `null` or a boolean; `--release` fails on `null` (D31); independents have `hasTitleGame: false` and no divisions. `regionId` matches `^US-[A-Z]{2}$` (D26), with fixtures migrated. Every names pack names every division | Each rule has a failing and a passing case; the fixture universe still passes | S3.4 (validator PRs stay in sequence; functionally S3.3) |
| S3.8 | **Real universe:** compile about 260 FBS and FCS schools and their conferences, as aligned for 2027-28 (D24), frozen at a dated cutoff, with sources and retrieval dates in the manifest; add `names-real` | `pnpm data:validate` PASS; `--release` fails only on the rules values S3.9 owns and the title games not yet announced (D31); counts match; a spot check of 20 schools against the cited sources is attached | S3.8a; **Claude** (research; counsel reviews names per Q8) |
| S3.9 | **Rules pack values** sourced and dated (R1): roster limits, scholarship or roster-cap rules, age-based eligibility (D74), overtime format, playoff size and automatic bids, season structure | No `null` remains; every value has a source and a date. Source the NCAA’s September 1 detail and similar service provision. Bring any differences from D74 to Adam before adding either detail to the game rules. | **Claude** (research) |
| S3.10 | Plain-name pack for the real universe | Validator PASS; no collision with `names-real` | S3.5, S3.8 |
| S3.11 | **February recheck** (D29, D31): recheck membership against dated sources, record moves as `conferenceId` edits with a dated note in the research file, fill in title games as conferences announce them | Research note updated with sources; `--release` reports no unknown title game that has since been announced; the SWAC divisions (2026 source) and D28 flags (Stonehill) rechecked | S3.8; **Claude**, early Feb 2027 |

## 5. Acceptance criteria
- [ ] `pnpm data:validate --release` exits 0 on the real universe: unique ids, every school in a conference, every school in both name packs, no `null` in the rules pack, optional fields null. *(Can't be met until S3.9 fills the rules values and every conference has announced its 2027 title game; S3.11 fills them in as they do, which may be after February.)*
- [ ] **Name invariance:** the id-only simulation hash is identical under `real` and `plain`.
- [ ] A planted real-name collision in the plain pack fails the validator.
- [ ] Setting a school's `nickname` to a string without `cleared: true` fails the validator.
- [ ] `resolveName` is the only function that turns an id into text in `src/domain` (a source scan finds no other path; sabotage script added).
- [ ] `pnpm verify` still PASS and under 60 seconds.

## 6. Traps
- **Do not store a display name anywhere that a result depends on.** Not in the event log, not in a hash, not as a map key.
- **Flags and dated notes live in the research file, not the pack.** The school schema has no note or flag field. A school flagged under D28 (Stonehill) and every dated realignment note (D29) go in that universe's research file under `docs/research/`.
- **Do not renumber ids** when a conference realigns. Realignment is a change to `conferenceId` on the school, with a dated note.
- **Do not paste conference lists from memory.** Alignments change; every list needs a source and a date (S3.8).
- Any future starting-strength value (D23) is not a rating of the real school and must never be described as one in any text a player sees.
- **A missing file stops the slice.** If `names-real` is not ready, the plain pack still builds and tests on the fixture universe.

## 7. Open questions
**Q8** (Adam): paste Hoops' school-name approach and counsel's note so D20's field rules match it exactly. Until then the plan uses names only, other fields `null`.
