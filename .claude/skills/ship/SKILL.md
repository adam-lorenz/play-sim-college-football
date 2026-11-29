---
name: ship
description: Take the finished change on the current branch through verify → PR → review → merge → worktree release. Use on "ship it", "make a PR", "PR and merge this".
---
<!-- Copied from the College Hoops Dynasty repo (.claude/skills) on 2026-11-28 and rewritten for College Gridiron Sim. Hoops-only infrastructure was removed. -->

# /ship — verify → PR → review → merge

## 1. Gate
Run `pnpm verify` (all of V1–V6). Paste its per-gate PASS/FAIL lines into the PR. There is no baseline-failures file: every red blocks. A change that adds behaviour needs at least one test that covers it, actually run, with the count read. A change to a guard or invariant also needs `pnpm verify --sabotage` to show the right check going red. Golden hashes change only with `pnpm verify --update-golden --reason "<why>"`. A golden change in a PR that is not about the engine is a red flag: stop and say so.

## 2. Commit
Add explicit paths only (never `git add -A` or `git add .`). Conventional message. Never stage `.env*` or anything secret.

## 3. PR
`git push -u origin <branch>`, then `gh pr create --draft`. Body: what and why, the acceptance-criteria table with evidence (outputs and timings, not claims), the `pnpm verify` lines, and a **"Choices I made"** section listing every choice the PRD did not spell out ("None" if none). The reviewer rejects any listed choice that falls on the D22 design list.

## 4. Review (Claude only)
A separate agent that has not seen the build reviews the PR against the PRD and `docs/plan/01-decisions.md`. Check the "Choices I made" section and the diff against the D22 design list: any design value, formula or rule not approved by Adam in the register blocks the merge (label `design`, leave it open, tell Adam). Confirm real findings with a 30-second repro and discard phantoms. Apply confirmed fixes as ONE `fix:` commit and re-run `pnpm verify`. Then mark ready: `gh pr ready <n>`. Write any answer Adam gives during the review to the inbox (AGENTS.md, How to work here). A headless review pass (`/conduct` § 6) skips Remote Control, publishing and push, still checks and applies labels with `gh`, and, when `/ship` runs on its own, overwrites only `T:/Projects/.tmp/football/batch-status-review.md` (`/conduct` § 5). Inside `/conduct` or `/wrapup`, its results go in the caller's batch status file. The Gridiron review routine runs in the cloud and cannot write `batch-status-review.md` on the PC; its findings live on the PRs it reviews.

## 5. Merge (Claude's call once green; Codex never merges)
Merge only when ALL hold: `pnpm verify` green with counts read; browser validation done if the diff has reachable runtime code; review findings applied or killed with evidence; PR head equals the gated HEAD (`gh pr view <n> --json headRefOid`); CI green.
- Set the `claude-review` commit status on the exact gated head; `main` requires it (admins included): `gh api repos/adam-lorenz/play-sim-college-football/statuses/<head sha> -f state=success -f context=claude-review -f description="Claude review passed"`. Only the Claude reviewer sets it, and only on a head it reviewed. Then, right away:
- `gh pr merge <n> --squash` (plain, without `--delete-branch`; a worktree holds the branch).
- Then `git push origin --delete <branch>`, `pnpm wt release`, `git branch -D <branch>`, `git worktree prune`.
- Update the PRD slice row with the PR # and squash SHA.
Merging is not a deploy. Production needs Adam's approval.

Commit messages end with the attribution lines the current session gives; PR bodies end with the generated-by footer.
