---
name: wrapup
description: End-of-session ritual — review and merge green PRs, update the paper trail, write the next-session brief. Use on "wrap up", "hand off", or at the end of a session.
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /wrapup — session end

1. **Inventory:** `gh pr list --state open` and `git status`. Unfinished work either ships or lands in the handoff; never silently dropped.
2. **Review → merge** each finished PR per `/ship` § 4–5 (separate reviewer, one `fix:` commit, `pnpm verify` green, head equals gated head). Anything red or unvalidated stays open with its evidence reported.
3. **Paper trail:** mark the PRD slice row with the PR # and squash SHA; add discovered-but-unfixed items to `docs/backlog.md`; record any new decision in `docs/plan/01-decisions.md` (never only in chat).
4. **Write `.planning/NEXT-SESSION.md`** (≤40 lines): the next slice and why, references (never inline what AGENTS.md already says), changed baselines, still-open Adam decisions.
5. **Final message:** what merged (PR # + SHA), what is open and why, what the next session does first. Release every worktree slot (`pnpm wt release`).
