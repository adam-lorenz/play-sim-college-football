---
name: daily-brief
description: Short morning status for Adam — what merged, what is parked on him, the next three slices, and the state of main. Use on "daily brief" or when run on a schedule.
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /daily-brief
Read-only. Write nothing except the brief itself.
1. **Main:** run `pnpm verify --quick` on a fresh pull. Report green or the first red gate.
2. **Merged since yesterday:** PR #, squash SHA, one line of what changed.
3. **Needs Adam:** every open decision in `docs/plan/01-decisions.md` marked Q or R with its date, oldest first, and every PR labelled `blocked`. An item already answered in `T:/Projects/play-sim-college-football/.planning/ADAM-INBOX.md` (matched by its Q<n> or D<n> id) is listed as "answered, being applied", not as waiting. For each: the ask in one line, the ★ option, and the deadline from the roadmap.
4. **Next three slices** the conductor will take.
5. **Risk to the dates:** compare slices merged against the current milestone and gate in `docs/plan/00-master-roadmap.md`. Say plainly if the nine-month plan is behind and by how much.
Keep it under 25 lines.
