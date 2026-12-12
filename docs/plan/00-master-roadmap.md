# Master Roadmap: College Gridiron Sim

**Status:** draft 1, 2026-11-28. Decisions it rests on are in `01-decisions.md`, which wins if the two disagree. Terms are in `docs/context/glossary.md`. How work runs is in `02-operating-model.md`.

**In one sentence:** build a deep, play-by-play college football dynasty where humans coach rival schools in persistent shared worlds, prove each layer with one command before building the next, and open the free beta in July so the game launches at the 2027 season kickoff (Thu Aug 26 2027, *inferred; confirm, R3*).

## 1. What ships first

The first three weeks (Dec 1–18) build nothing a player will see. They build the thing that lets Codex work unattended and be trusted:

1. **A repo that refuses bad code** (PRD-01): type checks, lint, tests, and guards that stop the domain importing server code or using unseeded randomness.
2. **`pnpm verify`**, the one command that runs every check and prints one PASS or FAIL line per gate.
3. **A deterministic core** (PRD-02): a seeded random generator with named substreams, an event log, and golden hashes, so any result can be replayed byte for byte.
4. **Data packs** (PRD-03): the school universe and the name-pack switch, so real and plain names are one setting.
5. **Rosters** (PRD-04) and **a one-game engine** (PRD-05), the first things that look like football. Written now, built from Dec 21.

**Milestone M0 (Fri Dec 18):** `pnpm verify` is green on `main`, all guards have sabotage checks, and Codex has merged at least five slices on its own. That also measures real slice throughput, which re-forecasts everything below.

## 2. Milestones

| ID | Milestone | Date | Proof |
|---|---|---|---|
| M0 | **Foundations green** | Fri Dec 18, 2026 | `pnpm verify` PASS; 5+ Codex slices merged; throughput measured |
| M1 | **One game, replayable and calibrated** | Fri Feb 26, 2027 | 1,000 seeded games replay byte-identically and land inside sourced calibration bands (R2) |
| M2 | **Headless season** | Wed Mar 31 | A 260-school world plays 14 weeks, conference titles, playoff and bowls from one command, replayable |
| M3 | **Headless dynasty** | Fri May 14 | 10 seasons run with recruiting, portal, NIL, progression and staff; no invariant breaks; talent distribution stays stable |
| M4 | **Server world** | Fri May 28 | A world on the server runs one season with AI coaches and accepts human intents (depth chart, game plan, recruiting actions) |
| M5 | **First playable** (D5) | Fri Jun 25 | Full multi-season dynasty, multiplayer, phone-first UI, played start to finish by Adam |
| M6 | **Closed alpha** | Mon Jun 28 – Fri Jul 23 | 10–20 invited coaches in curated worlds; AI playtesters nightly |
| M7 | **Free beta opens** | Mon Jul 26 | Public worlds open; support and terms live; name-pack choice settled with counsel |
| M8 | **Launch at kickoff** | Thu Aug 26 *(inferred)* | Launch worlds fill and start; first game week plays the weekend of Aug 28 |

## 3. Phases

Codex-eligible means the slice needs no browser to prove it (docs, tests, tooling, pure domain code that nothing reachable calls yet). Wiring into the server or UI, and every screen, is Claude's and is browser-validated.

| Phase | Dates | Goal | PRDs | Mostly built by |
|---|---|---|---|---|
| **P0 Foundations** | Dec 1 – Dec 18 | Repo, verifier, deterministic core, data packs | 01, 02, 03 | Codex; Claude copies skills, writes the real-schools data pack |
| **P1 Game engine** | Dec 21 – Feb 26 | Rosters, then a play-by-play game, schemes, game plan hooks, calibration | 04, 05, then 06 calibration, 07 schemes and game plan | Codex |
| **P2 Season and world loop** | Feb 15 – Mar 31 | Schedules, standings, rankings, conference titles, playoff, bowls, FCS postseason | 08 season, 09 playoff and bowls | Codex |
| **P3 Dynasty systems** | Mar 15 – May 14 | Progression, recruiting, portal, NIL, staff, AD expectations, injuries, age-based eligibility (D74), offseason calendar | 10 progression and recruiting, 11 portal and NIL, 12 staff and expectations | Codex, with Claude on balance and exploit audits |
| **P4 Server world** | Mar 29 – May 28 | World model, claim a school, ticks, human intents, AI coaches, admin panel, auth via shim | 13 server world | Claude for wiring; Codex for pure services |
| **P5 Phone-first UI** | Apr 26 – Jun 25 | Every screen a coach needs, designed phone-first, plus the explainers | 14 UI | Claude (browser-validated) |
| **P6 Alpha and AI playtest** | Jun 28 – Jul 23 | Curated worlds; the AI tester cast; exploit audit | 15 quality campaign | Claude |
| **P7 Beta and launch** | Jul 26 – Aug 26 | Public worlds, support, terms, marketing, launch worlds | 16 launch | Claude, Adam |

P2 starts before P1 ends and P3 and P4 overlap on purpose. The slices in each are independent until a milestone joins them.

## 4. Go/no-go gates (D8)

The plan schedules everything. A gate checks, with numbers, whether that is still true.

| Gate | Date | Test | If it fails |
|---|---|---|---|
| **G1** | Fri Mar 5 | M1 reached by Feb 26 (or within 2 weeks) and measured throughput is at least 1.5 merged slices a day | Invoke the cut line (Q1) for P3 depth; re-forecast |
| **G2** | Fri May 14 | M3 reached and the server PRD is merged | Cut line applied to P5 and P6 scope |
| **G3** | Fri Jun 25 | M5 reached: Adam has played a full season in a multiplayer world | Beta moves to Aug 2 at the latest; launch scope cut per Q1 |

The ★ for Q1 is: protect the launch date and multiplayer worlds; ship deeper systems (finer NIL, coordinator depth, extra game-plan options) as in-season drops.

## 5. How other games affect this plan

| Date | Event | Effect on football |
|---|---|---|
| Jan 18 | Hoops free beta | Hoops goes first for Adam's time and Claude capacity (D16) |
| Mar 14 | Hoops paid early access | Same |
| Mar 24 | Baseball launch | Football follows the D16 priorities and regular queue cap, with the D73 same-day exception |
| Dec 20 – Jan 3 | Holiday freeze on the shared server | The football build lane remains paused through Jan 18, 2027 (D73) |

## 6. Risks (with what we do about each)

| Risk | Why it matters | Mitigation |
|---|---|---|
| **Scope vs nine months** | Full dynasty, multiplayer, 260 schools and play-by-play together is the largest scope on the table. | Slices of one day or less; measured throughput at M0; three gates; Q1 cut line decided in advance. |
| **Unattended Codex goes wrong quietly** | A confident agent can build the wrong thing for days. | Verifier on every PR; a separate Claude reviewer; sabotage checks; PRD before build; six stops. |
| **Realism** | Football fans spot wrong yards per play or fake-looking scores. | Calibration PRD against sourced public statistics, with bands that fail the verifier (R2). |
| **RNG drift** | Changing one feature must not shift every result. | Named substreams (D13); golden hashes with a logged reason to update. |
| **Real school names** | Trademark exposure. | Name-pack switch (D19); counsel; names only by default (D20). |
| **Name overlap** | "Gridiron Dynasty" exists. | Q6; code name stays `play-sim-college-football`. |
| **Multiplayer fill** | Empty worlds feel dead. | AI coaches always fill; world size and fill rule are Q3; curated alpha. |
| **Shared capacity** | Three games draw on one Claude plan and Adam's time. | D16 precedence and queue limits. |
| **Phone-first UI on a deep game** | Football has many screens (depth chart, recruiting board, game plan). | PRD-14 designs around phone width first; Claude validates every screen in a browser. |

## 7. PRDs to write next

A PRD must be merged **before** any slice of that phase is built. Dates are when each is due.

| PRD | Subject | Due | Built in |
|---|---|---|---|
| 01–05 | Repo and verifier, deterministic core, data packs, rosters, game engine v0 | **Written (this plan)** | P0, P1 |
| 06 | Calibration: sourced targets, bands, the scorecard | Dec 18 | P1 |
| 07 | Schemes, coordinators and the situational game plan | Jan 15 | P1 |
| 08 | Season: schedule generation, standings, rankings, tie-breaks | Feb 5 | P2 |
| 09 | Playoff and bowls (24-team CFP, D24) | Feb 19 | P2 |
| 10 | Progression, recruiting | Mar 5 | P3 |
| 11 | Transfer portal and NIL | Mar 19 | P3 |
| 12 | Staff, expectations and job security, offseason calendar | Apr 2 | P3 |
| 13 | Server world: ticks, claiming, intents, admin (needs Q2, Q3) | Mar 15 | P4 |
| 14 | Phone-first UI | Apr 16 | P5 |
| 15 | AI quality campaign and exploit audit | May 28 | P6 |
| 16 | Beta and launch (needs Q4, Q6, Q7) | Jun 11 | P7 |

## 8. What this plan does not decide yet
World speed (Q2), world size (Q3), price (Q4), the name check (Q6), app timing (Q7), and the exact name-pack rules (Q8). Each has a Decision page and a ★; the plan builds to the ★ until Adam answers.
