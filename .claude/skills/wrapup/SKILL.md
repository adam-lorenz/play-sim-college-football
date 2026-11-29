---
name: wrapup
description: End-of-session ritual — review and merge green PRs, update the paper trail, write the next-session brief. Use on "wrap up", "hand off", or at the end of a session.
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /wrapup — session end

1. **Inventory:** `gh pr list --state open` and `git status`. Unfinished work either ships or lands in the handoff; never silently dropped.
2. **Review → merge** each finished PR per `/ship` § 4–5 (separate reviewer, one `fix:` commit, `pnpm verify` green, head equals gated head). Anything red or unvalidated stays open with its evidence reported.
3. **Paper trail:** mark the PRD slice row with the PR # and squash SHA; add discovered-but-unfixed items to `docs/backlog.md`; write each answer Adam gave this session to the inbox with its Q<n> or D<n> id (AGENTS.md); the conductor records it in `docs/plan/01-decisions.md` (`/conduct` § 0 step 3). If this session records a decision itself (never only in chat), first check the register by Q<n> or D<n> id and skip one already there, and put `being applied in PR #<n>` on its inbox bullet so it is not recorded twice.
4. **Write `.planning/NEXT-SESSION.md`** (≤40 lines): the next slice and why, references (never inline what AGENTS.md already says), changed baselines, still-open Adam decisions.
5. **Batch status:** overwrite only `T:/Projects/.tmp/football/batch-status-wrapup.md` (`/conduct` § 5): `Done` (merged PRs only, number and squash SHA), `Handed off` (opened, not merged), `Parked`, `Health` (including steps skipped under `/conduct` § 6) and `Next`. A session with the tools refreshes the dashboard by `/conduct` § 7; a headless one leaves it to the scheduled dashboard task.
6. **Final message:** what merged (PR # + SHA), what is open and why, what the next session does first. Release every worktree slot (`pnpm wt release`).
