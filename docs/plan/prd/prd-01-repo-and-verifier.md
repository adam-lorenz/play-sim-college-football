# PRD-01: Repo bootstrap and the verifier

**Status:** draft 1, 2026-11-28. **Phase:** P0 (Dec 1–18). **Decisions:** D9, D12, D13, D14, D15. **Needs from Adam:** nothing before building. **Milestone:** M0.

**In one sentence:** create the repo and the single command, `pnpm verify`, that tells Codex (and everyone) in under a minute whether a change is safe, including guards that stop the two mistakes that would ruin a deterministic sim: unseeded randomness and domain code reaching into the server.

## 1. Why
Codex will run unattended. The only thing that makes that safe is a check it cannot talk its way around. Everything later (calibration, goldens, invariants) plugs into this harness. It is also where we measure how many slices Codex really merges per day, which re-forecasts the whole roadmap at M0.

## 2. Scope and out of scope
**In:** repo scaffold; the verifier runner with gates V1–V6; guards (import boundary, banned APIs, banned math); sabotage runner; secrets pre-commit guard; worktree pool; `AGENTS.md`, `CLAUDE.md` and the skills installed; a Stop hook.
**Out:** any football code (PRD-02 onward); a database; CI hosting (GitHub Actions status is Adam's call; until then `pnpm validate` is the local pre-merge gate).

## 3. Design

### 3.1 The verifier
`pnpm verify` runs gates in order and prints one line each, then a summary.
```
PASS V1 typecheck            (1.9s)
PASS V2 lint                 (2.4s)
PASS V3 unit tests           (212 tests, 4.1s)
PASS V4 determinism          (7 goldens, 3.3s)
PASS V5 invariants           (31 checks, 1.2s)
PASS V6 guards               (5 guards, 0.8s)
VERIFY PASS (6/6 gates, 13.7s)
```
A failure prints what failed and **how to reproduce it**, then exits 1:
`FAIL V4 determinism: golden 'game-0001' expected 9f2c… got 41ab…  reproduce: pnpm sim:game --seed game-0001`.
Flags: `--quick` (skip V4's long suite), `--sabotage` (§3.3), `--json` (writes `verify/last-run.json`, gitignored, for the conductor), `--update-golden --reason "<why>"` (PRD-02).

| Gate | Checks | Born with |
|---|---|---|
| V1 | `tsc --noEmit` over all packages, strict, `noUncheckedIndexedAccess` | S1.1 |
| V2 | ESLint, zero warnings allowed | S1.1 |
| V3 | Vitest unit tests | S1.1 |
| V4 | Determinism: goldens (PRD-02). Born as a **self-check**: the SHA-256 of a fixed string equals a constant, proving the toolchain hashes the same everywhere | S1.2 |
| V5 | Invariants: every file in `verify/invariants/` registers `{id, description, check()}`. **V5 fails if the registry is empty**, so deleting all invariants cannot pass | S1.2 |
| V6 | Guards, §3.2 | S1.3, S1.4 |

### 3.2 Guards (V6)
| Guard | Rule | Where enforced |
|---|---|---|
| G1 import boundary | `src/domain/**` imports nothing from `src/server/**`, `src/ui/**`, `node:*` (except `node:assert` in tests), or any HTTP, database or filesystem package. The source scan also rejects JSON module specifiers and imports resolving inside repository `data/`, including re-exports, dynamic imports and `require` | ESLint `no-restricted-imports` plus a source scan |
| G2 banned APIs | No `Math.random`, `Date.now`, `new Date(`, `performance.now`, `crypto.randomUUID`, `setTimeout`, `setInterval` in `src/domain/**` | Source scan (AST, not regex, so comments and strings do not trip it) |
| G3 banned math | No `Math.exp`, `Math.log*`, `Math.sin`, `Math.cos`, `Math.tan`, `Math.pow` or `**` with a non-integer exponent in `src/domain/**` except inside `src/domain/det-math.ts` | Source scan |
| G4 env reads | No `process.env` outside `src/server/api/config.ts` | Source scan |
| G5 stored names | No display name strings used as keys or ids; ids match `^[a-z]{3}_[0-9a-z]+$` (enforced where data lands; stub until PRD-03) | PRD-03 |
| G6 name resolution | Domain code passes the pack directly to `resolveName` for an id-to-display-name lookup. G6 flags other reads and flows whose static type is or contains `NamePack`, `NameEntry` or `ConferenceName`, including indexed access, constrained generics, call and callback inputs, casts, spreads, destructuring, and widening through assignments, returns or defaults. Already-resolved display names, untyped values and provenance lost through `throw`/`catch` or `arguments` are outside the scan | Type-aware source scan and sabotage. PRD-03 acceptance defines the lookup rule. S3.6 / #27 proves matching replay hashes under both name packs only for the fixture stub |

### 3.3 Sabotage runner
`pnpm verify --sabotage` runs one script per guard in `verify/sabotage/`. Each: (1) writes a throwaway file that breaks the rule (for example `src/domain/__sabotage__/uses-random.ts` containing `Math.random()`), (2) runs the guard and **requires FAIL**, (3) deletes the file, (4) runs the guard and **requires PASS**, (5) requires `git status --porcelain` to be empty. It fails if any guard has no sabotage script. A check that cannot fail is not a check.

## 4. Slices
Each slice: one agent, one pull request, a day or less. "Done when" is a command. Codex-eligible unless marked **Claude**.

| ID | Slice | Done when | Needs |
|---|---|---|---|
| S1.1 | Scaffold: `pnpm` workspace, strict TypeScript, ESLint, Vitest, `.nvmrc` pinning one Node version, `.gitignore`, one smoke test. `package.json` includes the script `"wt": "node scripts/worktree.mjs"` (the pool script already exists, S1.7) | `pnpm install && pnpm typecheck && pnpm lint && pnpm test` exit 0; `pnpm wt list` prints three slots | — |
| S1.2 | Verifier runner: gates V1–V3 wired; V4 self-check; V5 registry with one real invariant (I-001: `docs/plan/01-decisions.md` exists and contains the string `Decision Register`); output format of §3.1; `--json` | `pnpm verify` prints the §3.1 shape and exits 0; a unit test pins the output format | S1.1 |
| S1.3 | Guard G1 (import boundary) with its sabotage script | `pnpm verify` PASS; `pnpm verify --sabotage` PASS for G1 | S1.2 |
| S1.4 | Guards G2, G3, G4 with sabotage scripts | `pnpm verify --sabotage` PASS for G2, G3, G4; a test proves a banned call inside a comment or string does **not** trip G2 | S1.3 |
| S1.5 | Sabotage runner: restore-and-verify steps, clean-tree check, "every guard has a script" check; timing-sensitive gates repeat 3 times with a stable-result check | `pnpm verify --sabotage` exits 0; deleting any sabotage script makes it exit 1 (shown in the PR) | S1.4 |
| S1.6 | Secrets guard: `pnpm hooks:install` installs a pre-commit hook that refuses `.env*` and files matching a secret-pattern list; `.env*` in `.gitignore` | A scripted attempt to commit `.env.local` and a file containing a fake key is refused; the hook is shown absent-then-present | S1.1 |
| S1.7 | Worktree pool: `pnpm wt checkout|release|list` for three slots `gridiron-wt-1..3`, parked on `wt-idle-<n>`, warm `node_modules` | (done 2026-11-28: `scripts/worktree.mjs`, tested in a throwaway clone) `pnpm wt list` shows three FREE slots; checkout then release leaves the slot parked and clean | **Claude** (copy from the Hoops repo; if unreachable, STOP: missing file) |
| S1.8 | Install `AGENTS.md`, `CLAUDE.md`, `docs/plan/*`, `docs/context/glossary.md`; copy skills `conduct`, `kickoff`, `ship`, `daily-brief`, `triage`, `wrapup` and the four agent roles into `.claude/skills/`, repointed at football's plans | Each skill file exists and contains no string `hoops`, `Hoops` or `baseball` outside a "copied from" header | **Claude** (source files; STOP if unreachable) |
| S1.9 | Claude Code Stop hook: when `src/domain`, `src/server`, `verify` or `scripts` changed in the session, run `pnpm verify --quick` and block completion on failure | A deliberately broken change is blocked; the hook is shown absent-then-present. (Done 2026-11-28: `.claude/settings.json` + `scripts/stop-hook.mjs`; it skips with a notice until S1.1 defines `pnpm verify`.) | **Claude** |
| S1.10 | Throughput log: `docs/plan/THROUGHPUT.md` with a table the conductor appends to after each merged slice (id, agent, start, merge, verify-time, rework count) | After five merged slices the table has five rows and a computed slices-per-day figure | S1.1; feeds M0 |

## 5. Acceptance criteria (all must be checkable by command)
- [x] `pnpm install && pnpm verify` exits 0 on a clean clone, printing exactly six PASS lines and `VERIFY PASS`.
- [x] `pnpm verify` exits 1 and prints a reproduce command when any gate is broken (shown for V1, V3, V6 in the PR).
- [x] `pnpm verify --sabotage` exits 0, and exits 1 when any guard's sabotage script is removed.
- [x] A change adding `Math.random()` to `src/domain/` fails V6 with the file and line.
- [x] A change adding `import … from "../server/…"` to `src/domain/` fails V6.
- [x] `pnpm verify` completes in **under 60 seconds** on Adam's PC with the P0 suite (recorded in `THROUGHPUT.md`).
- [x] Running `pnpm verify` three times in a row gives identical PASS/FAIL results and identical hashes.
- [x] `git status --porcelain` is empty after `pnpm verify` and after `pnpm verify --sabotage`.
- [x] M0: five or more Codex-built slices merged to `main`, each with pasted `pnpm verify` output, and `THROUGHPUT.md` shows the measured slices per day.

**Verified by Claude 2026-11-28 on a clean clone at `7860b91`:** 6 PASS lines + `VERIFY PASS` (10.1 s Linux; 6.4–6.8 s Windows per THROUGHPUT.md); V1, V3 and V6 failures exit 1 with a reproduce line; removing a sabotage script exits 1; a guard that never fires is caught; three runs give identical gates and hash `ba7816bf…`; tree clean after verify and sabotage; six Codex slices merged (6 per day over a one-day window). PRD-01 is done.

## 6. Traps
- **A gate that skips counts as a failure.** The runner has no SKIP status. A gate is PASS or FAIL.
- **Do not let V5 pass on an empty registry.** That is the same bug as a test suite that runs zero tests.
- **Source scans must use the TypeScript AST,** not regex, or a comment saying "never use Math.random" fails the build.
- **Windows and Linux both run this repo.** Paths and line endings must not change any hash. Normalize to `\n` and forward slashes anywhere a hash is computed. (Proved in PRD-02 S2.8.)
- **GitHub Actions may be disabled** (as in Hoops). `pnpm validate` (= `pnpm verify` + build) is the local pre-merge gate until Adam says otherwise.

## 7. Open questions
None. (CI hosting is Adam's call when he wants it; nothing here waits on it.)
