# College Gridiron Sim: Agent Instructions

Shared rules for every coding agent in this repo. Claude Code reads them through `CLAUDE.md`, which imports this file; Codex reads this file directly. Terms are in `docs/context/glossary.md`. **`docs/plan/01-decisions.md` overrides every other doc.** If a PRD and the register disagree, the register wins; if you find a conflict, stop and report it.

## Codex
Follow `.claude/skills/conduct/SKILL.md` and `.claude/skills/ship/SKILL.md` as your workflow. Take **only slices that need no browser to prove**: docs, tests, build tooling, and pure domain code that no server route or screen calls yet. Leave anything with a reachable runtime path (server wiring, UI) to Claude. You work unattended: when a **stop** applies (see `docs/plan/02-operating-model.md` §2), park that slice with a draft PR labelled `blocked` and move on; never wait, never guess. **Codex never sets or changes the `claude-review` commit status.** `main` requires it (admins included); only the Claude review sets it, on the exact head it reviewed, after the review passes (`/ship` § 5).

### Design decisions are Adam's (register D22)
You build; you do not design. Before writing code, check whether the slice touches any topic on the **D22 design list** in `docs/plan/01-decisions.md` (ratings and attributes, play resolution, gameplay randomness, schemes and coordinators, game plan, depth/fatigue/injuries, recruiting/NIL/portal, progression, AI behaviour, season and playoff structure, coach careers, anything on screen, economy, and any league-level number a player would notice).
- If it does, every value, formula, constant and rule you need must already be in the register as a ✅ decision marked *(Adam)*. A PRD that states it is **not enough**: PRDs are drafts.
- If anything is missing, **stop that slice**: open a draft PR labelled `blocked` and `design`, title `BLOCKED (design): <question>`, and put a Decision page in the body: the question in one line, 3 options, one ★, and the cost, time and risk of each. Then take the next unblocked slice.
- Never fill a design gap with a "reasonable default", a placeholder constant, or a value "to be tuned later". If you are unsure whether something is design, treat it as design.
- Every PR body has a **"Choices I made"** section listing anything the PRD did not spell out. Write "None" if there were none.

## What this is
A college football dynasty simulation. You coach a school (FBS or FCS, about 260 per world) in a persistent, server-authoritative world shared with other human coaches; AI coaches run the rest. Play-by-play engine. Part of the PlaySim platform with College Hoops Dynasty and Play Sim Baseball (Historical). Currently in **planning and Phase 0** (see `docs/plan/00-master-roadmap.md`).

## Stack
- **Domain:** pure TypeScript simulation engine in `src/domain/`. Deterministic, no side effects.
- **API:** Node.js, Hono, Drizzle ORM, Postgres.
- **UI:** React, Vite, TypeScript, phone-first.
- **Package manager:** `pnpm`. Node version pinned in `.nvmrc`.

## Repo structure
```
src/domain/     Pure simulation engine. NO infrastructure imports allowed here.
src/server/     api/ (Hono routes, services, middleware), db/ (Drizzle schema, migrations)
src/ui/         React frontend (own package.json and tsconfig)
scripts/        Admin CLI tools, standalone
verify/         The verifier: gates, invariants, sabotage checks, golden.json, GOLDEN-LOG.md
data/packs/     Data packs: schools, name packs, rules, calibration targets
docs/plan/      Roadmap, register, operating model, PRDs. READ before implementing.
docs/pages/     Decision pages and briefs
docs/context/   Glossary
docs/research/  Dated research notes
.claude/skills/ conduct, kickoff, ship, daily-brief, triage, wrapup
```

## Architectural rules (non-negotiable)
1. `src/domain/` must NEVER import from `src/server/` or `src/ui/`.
2. **All randomness comes from `Random` (`src/domain/random.ts`)** with named substreams (`rng.fork("label")`). No `Math.random`, `Date.now`, `new Date()` or `crypto.randomUUID` in `src/domain/`.
3. **No transcendental `Math` functions in `src/domain/`** (`exp`, `log`, `sin`, `cos`, `pow` with a non-integer exponent). Use `src/domain/det-math.ts`, which is fixed-algorithm and identical on every machine.
4. Stored data uses **stable ids**, never display names. Names come from the active name pack (`data/packs/names-*`). Switching packs must not change any simulation result.
5. Environment variables are read only in `src/server/api/config.ts`.
6. Every database write that mutates world state is inside a transaction and goes through one world-write function. (Defined in the server PRD.)
7. **One name per thing.** Use the glossary's words. Never invent a synonym.

## Definition of Done (non-negotiable)
No slice is done until **`pnpm verify`** exits 0 and you have pasted its output into the pull request. There is no `baseline-failures` file: every red blocks.

- `pnpm verify` runs, in order: V1 typecheck, V2 lint, V3 unit tests, V4 determinism and golden hashes, V5 invariants, V6 guard checks. `pnpm verify --quick` skips V4's long suite. `pnpm verify --sabotage` runs the sabotage checks.
- Any new guard needs a **sabotage check**: break the rule on purpose, show the right check goes red, restore, show the tree is clean.
- Any timing-sensitive check is run **three times**.
- A change to the engine or data runs the calibration scorecard before and after, with a reason for every changed number.
- Golden hashes change only with `pnpm verify --update-golden --reason "<why>"`.
- Never mark a test passing without running it. If a gate cannot be made to pass, STOP and report exactly which one failed and why.

## How to work here
1. **Before implementing anything:** read the PRD in `docs/plan/prd/` for your slice, and the register.
2. **If the PRD references a file or function that does not exist:** stop and ask. Do not improvise structure.
3. **Acceptance criteria are the bar:** every checkbox in the PRD must be verifiable by a command.
4. **One slice, one pull request.** Keep it to a day or less; split if it grows.
5. **Work in your own worktree** (`pnpm wt checkout feat/<slice>`), never a shared checkout.
6. Never commit `.env*` or secrets. Run `pnpm hooks:install` once per checkout.
7. Run any command expected to take more than 30 seconds in the background; never sleep-poll.
8. **Adam's inbox** is `T:/Projects/play-sim-college-football/.planning/ADAM-INBOX.md`, the main checkout's local, git-ignored copy. Every session uses this absolute path from every worktree, never a worktree-relative path. When Adam answers a decision in any session, that session writes the answer there with the Q<n> or D<n> id on the line, so the scheduled dashboard task can match it mechanically. Start the bullet's text with `TIME-CRITICAL` when it must be acted on today. `/conduct` § 0 says how agents apply it.

## Commands
```bash
pnpm install
pnpm typecheck        # V1
pnpm lint             # V2
pnpm test             # V3
pnpm verify           # all gates; one PASS or FAIL line each; exit 0 only if all pass
pnpm verify --quick
pnpm verify --sabotage
pnpm sim:game --seed <text> [--home <schoolId> --away <schoolId>]   # one replayable game (PRD-05)
pnpm data:validate [--release]   # validates every data pack (PRD-03); --release also fails any unsourced (null) rules value
pnpm wt checkout feat/<slice> | pnpm wt release
```

## Lessons from review

- When recording Adam’s direction, check the register and each implementing workflow against the inbox wording. Preserve the trigger, deadline and reporting route, and list any workflow choices in the PR’s “Choices I made” section (PR #45).
- When a decision supersedes part of a requirement, preserve the rest and mark any fields or protections that are still open. Disclose consequential editorial choices and discrepancies between inbox dates and primary sources in the PR body (PR #46).
