# PRD-01 throughput log

The conductor appends a row after each Codex-built slice merges to `main`. Use the recorded start time when available. For the initial backfill, the start column uses the first PR commit's authored time as a consistent proxy for all six slices. Merge times and squash SHAs come from GitHub. All timestamps are in Pacific time. Verify time is the total on the full `VERIFY PASS` line pasted in the PR. Reworks count rounds of review-requested changes implemented on the PR branch.

| Slice | Agent | Start proxy (Pacific) | Merge (Pacific) | PR / squash SHA | Verify time | Reworks |
|---|---|---|---|---|---:|---:|
| S1.1 | Codex | 2026-11-28 11:29:19 | 2026-11-28 11:32:37 | [#1](https://github.com/adam-lorenz/play-sim-college-football/pull/1) / `9b27442` | Verifier introduced in S1.2 | 0 |
| S1.2 | Codex | 2026-11-28 11:36:22 | 2026-11-28 11:45:13 | [#2](https://github.com/adam-lorenz/play-sim-college-football/pull/2) / `c5b6ce0` | 3.9 s | 0 |
| S1.3 | Codex | 2026-11-28 11:48:21 | 2026-11-28 12:01:02 | [#3](https://github.com/adam-lorenz/play-sim-college-football/pull/3) / `85905eb` | 4.6 s | 0 |
| S1.4 | Codex | 2026-11-28 12:09:49 | 2026-11-28 12:22:39 | [#4](https://github.com/adam-lorenz/play-sim-college-football/pull/4) / `78f195a` | 6.9 s | 1 |
| S1.5 | Codex | 2026-11-28 12:26:22 | 2026-11-28 12:30:33 | [#6](https://github.com/adam-lorenz/play-sim-college-football/pull/6) / `639d471` | 7.3 s | 0 |
| S1.6 | Codex | 2026-11-28 12:14:23 | 2026-11-28 12:38:19 | [#5](https://github.com/adam-lorenz/play-sim-college-football/pull/5) / `9880755` | 6.5 s | 1 |

PR #1 records exit 0 for `pnpm install`, `pnpm typecheck`, `pnpm lint`, and `pnpm test` (one smoke test). Commit `92a4648` added the worktree command after #1 merged. The five PRs for S1.2–S1.6 each include verifier output.

## Slices per day

Count merged Codex-built slices and divide by the number of Pacific calendar dates from the first recorded start through the latest recorded merge, inclusive. For the initial one-day window on 2026-11-28, **6 merges ÷ 1 day = 6.0 slices per day**. Five of those six merges carry verifier output.

## Windows verifier timing

On Windows, three full `pnpm verify --json` runs from the S1.10 worktree based on `9880755` completed in **6.4 s, 6.6 s, and 6.8 s**. Each run passed all six gates and 33 tests and reported SHA-256 `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
