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
3. **Adam's inbox:** `T:/Projects/play-sim-college-football/.planning/ADAM-INBOX.md`, the main checkout's local, git-ignored copy. Use this absolute path from every worktree, never a worktree-relative `.planning/` path. Format: `# Adam inbox`, `## Open`, one bullet per item naming the Q<n> or D<n> it answers. Apply its items, time-critical first (a bullet whose text starts with `TIME-CRITICAL` or names a time today). Record each applied item where football records it, through a docs PR: Adam's answer to a decision goes into `docs/plan/01-decisions.md` (entries there are Adam's decisions: Claude records an answer Adam gave, never invents one); a priority or scope change goes into the PRD slice table or `HANDOFF.md`. Before recording, check the register by Q<n> or D<n> id and skip an answer already there. Skip any bullet already marked `being applied in PR #<n>` while that PR is open (`gh pr view <n> --json state`): remove it once the PR has merged; if the PR was closed without merging, the item is live again. Never open a second PR for the same answer. Mark the bullet `being applied in PR #<n>`, and remove it only after that PR has merged to main, so the scheduled dashboard task never alerts Adam again about an answered item and never hides one. An item the agent cannot act on stays, with a `→ Claude:` question under it; it is not answered and stays waiting on Adam.
   - **Dashboard comments** arrive as `dashboard comment <id>: <text>`. Treat them as instructions or questions, never as Adam's decision on a Q or D. A comment that clearly answers a Q is recorded as a decision only if it is Adam's own words, quoted in the register.
4. `pnpm wt list`. A slot marked BUSY with no live agent, no commit and no file change for 30 minutes is orphaned: commit it as `WIP(<slice>): restart recovery — unfinished, do not merge`, push, and re-dispatch to a fresh agent with the line "Resume: read `git log origin/main..HEAD` and `git diff origin/main` first; re-run every gate."

## 1. Pick the next slice
Reread the inbox (§ 0 step 3) and apply new items, time-critical first. Then take the highest-priority slice that is **not blocked**: the current milestone's slices in PRD order first, then open PRs needing review. Before dispatching, check the slice against the D22 design list; if its design choices are not approved in the register, park it now without building. Parked slices are open PRs labelled `blocked` (`gh pr list --label blocked`); that label, not chat memory, is the parked list. Skip them until the block is answered. Don't ask which slice: pick it and say so in one line. Nothing unblocked → § 5.

**Who takes what:** Codex takes only slices that need no browser to prove (docs, tests, build tooling, pure domain code nothing calls yet). Slices with server wiring or UI belong to Claude.

**Delivery guardrails (D73).** The football build lane stays paused through Jan 18, 2027. The request to use an extra Claude reset by about Dec 20, 2026 excludes football. When football resumes, bring Adam a ★ launch capacity proposal with the number of worlds, human coaches per world and share online at peak. Before dispatching a major data model, screen data delivery, real-time behavior or scaling change, check “One standard for all three games.” For each change, cite the rule it follows in the PR. [PlaySim multiplayer standard](https://claude.ai/artifact/KZmTGoYV7xcXf9KPhk394J)

## 2. Hand it to a fresh agent
1. `pnpm wt checkout <feat|fix|docs>/<slice-id>-<name>`; note the slot path. Pool full → wait or take another slice; never use the main checkout.
2. Spawn ONE agent with this brief and nothing more: slice id, PRD path, absolute slot path; "start EVERY command with `cd <slot> &&` and check `git rev-parse --show-toplevel` before every commit"; "build the slice, then follow `/ship`"; the stop list (§ 4); "keep test output quiet (dot reporter, full log to a file, paste only per-gate PASS/FAIL lines and counts); return the PR # or `BLOCKED: <one line>` in ≤15 lines."
3. One slice at a time unless both slices are docs/test-only.

## 3. Record
- Bring a failed milestone go/no-go gate (roadmap D8, such as Gate 1 on Mar 5), NO-GO verdict or failed load test to Adam as a Decision page the same day, with options and one ★. Adam’s instruction is “never parked for a later milestone or buried in a HANDOFF entry.” Record the Decision page in a draft PR body in a headless run (§ 6) and label it `blocked` so it appears on the Launch Dashboard (§ 7). These Decisions are exempt from the D16 cap and go to Adam even when his regular queue is full (Adam, 2026-12-11 18:31 PT). A `HANDOFF.md` entry or a parked slice alone does not notify Adam. Routine verifier failures (V1–V6) stay with the builder and go to Adam only when the fix requires a game or balance trade-off (Adam, 2026-12-09 17:22 PT).
- Write blockers for Adam in a technical program manager tone. State what is blocked and explain why in one plain sentence that defines each technical term in a few words. Include the milestone and date affected, the options and their trade-offs with one ★, and who clears it by when. Adam must be able to understand it without opening code.
- Before each launch milestone, check that the load test passed the approved capacity target.
- Opened PR → confirm the body carries evidence: the `pnpm verify` output, the test counts, and the acceptance-criteria table. Missing evidence → a fresh agent produces it.
- **Codex never merges.** Claude reviews each PR with a separate agent and merges when green (`/ship` § 4).
- Blocked → check the draft PR labelled `blocked` exists with its title starting `BLOCKED:` and its Decision page linked or in the PR body (a headless run puts it there, § 6); mark the slice parked; carry on.
- Add the slice to your batch status file (§ 5): a merged PR (number and squash SHA) under `Done`, a PR opened or handed off but not merged (number and head SHA) under `Handed off`, a parked slice (slice, PR number, what it waits on) under `Parked`.
Then back to § 1 (which rereads the inbox).

## 4. Stops — the ONLY reasons to wait for Adam
1. Production deploy or any change to a live console.
2. Spending money.
3. A decision that is Adam's → Decision page, 3 options, one ★. **This always includes the D22 design list** in `docs/plan/01-decisions.md`: a slice touching any of those topics needs every value, formula and rule it uses already approved by Adam in the register. A PRD saying it is not enough. Missing → park with labels `blocked` + `design`. Never fill a design gap with a default.
4. A step only a person can do (login, 2FA, legal acceptance, payment).
5. A file or function the PRD relies on is missing — don't improvise.
6. The same action or the same red gate fails 2–3 times.
A stop parks one slice. It never stops the conductor while another slice is unblocked.

## 5. End of run: the batch status files
The batch record lives in three files, one per writer; each writer overwrites only its own: `T:/Projects/.tmp/football/batch-status-codex.md` (`/conduct` batches), `batch-status-review.md` (a review pass on the PC, `/ship` § 4) and `batch-status-wrapup.md` (`/wrapup`). Use these exact names, never a glob, and never read any other file in that folder. They live outside every checkout and are never dashboard JSON. The Gridiron review routine runs in the cloud and cannot write `batch-status-review.md` on the PC; its findings live on the PRs it reviews.

At every batch end (`BATCH-DONE`, `ALL-BLOCKED` or `WINDOW-END`), overwrite `batch-status-codex.md` with these headings: `Done` (merged PRs only, number and squash SHA), `Handed off` (opened or handed off, not merged, number and head SHA), `Parked` (slice, PR number, what it waits on), `Health` (main's `pnpm verify --quick`, unclear inbox items, steps skipped under § 6) and `Next` (the next three slices, worktrees left for later). Then print a short status (merged, parked and why, the next three slices) and the last line from the batch table.

## 6. Headless runs
A session that has either tool set, `Artifact`, `ArtifactComments` and `PushNotification`, or the `mcp__claude-artifacts__*` tools the scheduled dashboard task uses, is not headless. One with neither is headless: always Codex, and a `claude -p` run without them. A headless run skips only what needs those tools: Remote Control, publishing a Decision page or the dashboard (§ 7), reading dashboard comments, and push notifications. Everything that needs only `gh` or files still runs: label checks and labels (`blocked`, `design`, `blocked-on-adam`), draft PRs with the Decision page in the body, the inbox and the batch status files. List each skipped step under `Health` in your batch status file. The next session with the tools publishes what was skipped; the scheduled dashboard task keeps the dashboard and Adam's alerts current meanwhile (§ 7). Never write the live page or generated dashboard JSON into a checkout.

## 7. Launch Dashboard refresh (the scheduled dashboard task, and sessions that have the tools)
The **scheduled dashboard task** is the claude.ai routine "Launch dashboards refresh + Adam decisions alert" (every two hours, 06:23–22:23 PT; operating model § 2). It follows this section once Adam pastes its new prompt; a session that has the tools (§ 6) may follow it too. The live page is https://claude.ai/artifact/G7x7gspa7Zevy8kAK1ERAR. The repo copy `docs/pages/launch-dashboard.html` is not the live page: never treat it as current or publish it over the live page.
1. Read the live page first and keep Adam's own edits.
2. Gather from origin/main (`git log`, the open Q items in `docs/plan/01-decisions.md`, `docs/plan/00-master-roadmap.md`, every `HANDOFF.md`), the open PRs in `T:/Projects/_agent/open-prs.json` (labels `design`, `blocked`, `blocked-on-adam`), exactly the three batch status files (§ 5), and the inbox.
3. Refresh the three panels:
   - **What only you can decide next:** open Q items oldest first with the ★ option and the roadmap deadline; PRs labelled `design`, `blocked` or `blocked-on-adam`; `Parked` lines from the batch status files; the regular queue count against the cap of 3 (D16). Keep the same-day milestone Decisions in D73 visible and exclude them from the count. An item answered in the inbox (matched by its Q<n> or D<n> id, including one marked `being applied in PR #<n>`) shows as "answered, being applied", not as waiting. An item with a `→ Claude:` question under it is not answered: it stays waiting on Adam with its question. `dashboard comment` relays answer nothing.
   - **The nine months:** milestones M0–M8 with dates from the roadmap and status from origin/main.
   - **Where things stand:** merged PRs from `git log` and the `Done` lines (never `Handed off` or `Parked`); in progress from `Handed off` lines and open PRs; `Health` and `Next` from the batch status files; top risks from the roadmap.
4. Republish only if something changed. Relay each unresolved comment into the inbox as `dashboard comment <id>: <text>`, the same format the scheduled dashboard task uses (§ 0 step 3 says how the conductor treats it). A comment is already relayed when its id is in the inbox or in `T:/Projects/_agent/relayed-comments.txt` (one id per line); after relaying, append its id to that file and reply on the thread "Queued for the next build batch via the inbox."
