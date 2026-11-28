---
name: conduct
description: Run slices continuously — pick the next unblocked slice, give it to a fresh agent in its own worktree, record the result, repeat. Stops only when every remaining slice needs Adam. Use on "keep going", "conduct", or "batch mode".
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /conduct — run until only Adam can unblock it

The conductor builds nothing itself. Each slice (one agent = one slice = one PR, about a day or less) goes to a **fresh agent** so every slice starts with clean context. Rules: `docs/plan/02-operating-model.md`. Decisions: `docs/plan/01-decisions.md` (it overrides every other doc).

## Batch mode
When the prompt says **batch mode** it gives a slice limit and a deadline (e.g. "batch mode, 3 slices, until 14:00"). Do at most that many slices (parked ones count). Start no new slice after the deadline; a running slice finishes. The **last line** of the session is exactly one of:

| How the batch ended | Last line |
|---|---|
| Slice limit reached | `BATCH-DONE` |
| Nothing unblocked | `ALL-BLOCKED` |
| Deadline passed first | `WINDOW-END` |

If both "nothing unblocked" and "deadline passed" are true, print `ALL-BLOCKED`.

## 0. Start of every batch
1. `git pull` main; `pnpm install --frozen-lockfile`; run `pnpm verify --quick`. Red on main = fix main first (that is the slice), nothing else.
2. Read `docs/plan/00-master-roadmap.md` (current milestone) and `docs/plan/01-decisions.md`. Read PRDs by slice, never the whole folder.
3. `pnpm wt list`. A slot marked BUSY with no live agent, no commit and no file change for 30 minutes is orphaned: commit it as `WIP(<slice>): restart recovery — unfinished, do not merge`, push, and re-dispatch to a fresh agent with the line "Resume: read `git log origin/main..HEAD` and `git diff origin/main` first; re-run every gate."

## 1. Pick the next slice
Take the highest-priority slice that is **not blocked**: the current milestone's slices in PRD order first, then open PRs needing review. Before dispatching, check the slice against the D22 design list; if its design choices are not approved in the register, park it now without building. Parked slices are open PRs labelled `blocked` (`gh pr list --label blocked`); that label, not chat memory, is the parked list. Skip them until the block is answered. Don't ask which slice: pick it and say so in one line. Nothing unblocked → § 5.

**Who takes what:** Codex takes only slices that need no browser to prove (docs, tests, build tooling, pure domain code nothing calls yet). Slices with server wiring or UI belong to Claude.

## 2. Hand it to a fresh agent
1. `pnpm wt checkout <feat|fix|docs>/<slice-id>-<name>`; note the slot path. Pool full → wait or take another slice; never use the main checkout.
2. Spawn ONE agent with this brief and nothing more: slice id, PRD path, absolute slot path; "start EVERY command with `cd <slot> &&` and check `git rev-parse --show-toplevel` before every commit"; "build the slice, then follow `/ship`"; the stop list (§ 4); "keep test output quiet (dot reporter, full log to a file, paste only per-gate PASS/FAIL lines and counts); return the PR # or `BLOCKED: <one line>` in ≤15 lines."
3. One slice at a time unless both slices are docs/test-only.

## 3. Record
- Opened PR → confirm the body carries evidence: the `pnpm verify` output, the test counts, and the acceptance-criteria table. Missing evidence → a fresh agent produces it.
- **Codex never merges.** Claude reviews each PR with a separate agent and merges when green (`/ship` § 4).
- Blocked → check the draft PR labelled `blocked` exists with its title starting `BLOCKED:` and its Decision page linked; mark the slice parked; carry on.
Then back to § 1.

## 4. Stops — the ONLY reasons to wait for Adam
1. Production deploy or any change to a live console.
2. Spending money.
3. A decision that is Adam's → Decision page, 3 options, one ★. **This always includes the D22 design list** in `docs/plan/01-decisions.md`: a slice touching any of those topics needs every value, formula and rule it uses already approved by Adam in the register. A PRD saying it is not enough. Missing → park with labels `blocked` + `design`. Never fill a design gap with a default.
4. A step only a person can do (login, 2FA, legal acceptance, payment).
5. A file or function the PRD relies on is missing — don't improvise.
6. The same action or the same red gate fails 2–3 times.
A stop parks one slice. It never stops the conductor while another slice is unblocked.

## 5. End of run
Print a short status: merged (PR # + SHA), parked and why, the next three slices. Then the last line from the batch table.
