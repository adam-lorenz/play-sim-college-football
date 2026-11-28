---
name: triage
description: Turn a bug report into a verified, classified backlog entry with evidence. Use when a player or Adam reports a bug, or on "triage this".
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /triage — symptom → evidence → backlog entry
The deliverable is a **backlog entry with evidence**, not a patch. Fix only when asked.

1. **Capture the symptom verbatim:** world, team, season/week, play number, screen.
2. **Reproduce read-only.** Replay the game from its seed and event log (`pnpm replay <game-id>`, from PRD-02) in a headless run. Never change production data while triaging: no ticks, no claims, no admin writes.
3. **Rule out look-alikes before calling it an engine bug:** fog of war, another coach's hidden depth chart, a name pack that changes display only (the simulation hash must be the same under both packs), a stale cached view.
4. **File it** in `docs/backlog.md` under the current dated section: symptom, repro steps (seed + event index), evidence, suspected file:line, whether it changes the simulation hash (a change that does needs a golden update with a reason), and priority. P0 means production is wrong now: say so and flag the deploy implication.
5. **Hand off.** If Adam wants it fixed now, the entry is 80% of the slice brief; add the acceptance criteria.
