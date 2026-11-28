---
name: kickoff
description: Start-of-session ritual — load the queue, propose the next slice with its PRD, and set up an isolated worktree. Use at session start, on "what's next", "continue".
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /kickoff — session start

1. **Load state, in order:** `docs/plan/01-decisions.md` (wins over everything), `docs/plan/00-master-roadmap.md` (current milestone), `.planning/NEXT-SESSION.md` if present (written by the last `/wrapup`; ignore it if older than ~3 days or contradicted by the register), `gh pr list --state open`, and `git status`. Unmerged PRs get attention before new work. Uncommitted leftovers are flagged, not silently absorbed.
2. **Verify before believing the tracker:** before proposing a slice as open, check that its cited file or test still shows the gap.
3. **Pick ONE slice** and announce it in one message: why it is next, its PRD path (read the PRD first), who takes it (Codex: no-browser slices only; Claude: wiring and UI), and anything blocking. Then start it; Adam redirects if he wants something else. Wait only if every candidate needs his decision.
4. **Isolate:** `pnpm wt checkout feat/<slice>`. Never work in the main checkout.
5. Mark `.planning/NEXT-SESSION.md` consumed (`CONSUMED <date> → <slice>`).

For continuous unattended work across slices use `/conduct`.
