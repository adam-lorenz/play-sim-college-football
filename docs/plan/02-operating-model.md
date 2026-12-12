# Operating Model: who does what, and how work keeps moving

**Status:** draft 1, 2026-11-28 (decisions D14–D17 in `01-decisions.md`). It copies the model College Hoops Dynasty and Play Sim Baseball already run, so one person can direct all three games the same way, with one change: **Codex is the primary builder**, and Claude plans and reviews.

**In one sentence:** Codex builds small slices unattended and proves each with one command; Claude plans, reviews every change with a separate agent, merges after the gates pass, and owns anything that needs a browser; Adam decides, approves production deploys and spending, and does the steps only a person can do.

## 1. Who owns what (D14)

| Codex, without asking | Claude, without asking | Adam approves or does |
|---|---|---|
| Takes the next unblocked slice from the PRD's slice table | Writes plans, PRDs, Decision pages, the register and the dashboard | **Every production deploy**, from a Deploy brief |
| Writes code and tests for **slices that need no browser**: docs, tests, build tooling, and pure domain code that nothing reachable calls yet | Wires finished domain code into the server and UI; builds and validates every screen in a browser | **Any spending**, from a short business case |
| Runs `pnpm verify` and pastes the passing output into the pull request | Reviews each pull request with a **separate agent that did not write it**, then **merges to `main`** after the gates pass | Changes to a live console: DNS, payment setup, the cloud account, store listings |
| Opens the pull request; parks the slice when a stop applies | Runs the AI playtesters, exploit audits and calibration reviews | Decisions that are his, each on a Decision page with three options |
| | Compiles data packs from sources (real schools, rules, calibration targets) with citations | Steps only a person can do: logins, two-factor codes, identity checks, lawyer and payment forms, creating accounts |

**Why the line is there:** a production deploy and a payment cannot be taken back. Everything else can be reverted. **The author never grades its own work:** Codex does not merge Codex.

## 2. How work keeps moving without Adam starting it

- **One conductor session** (Claude Code, on Adam's PC, in the football repo) never builds anything. It picks the next unblocked slice, hands it to a **fresh Codex agent**, records the result and repeats. A fresh agent per slice keeps old context from causing new mistakes.
- **One slice = one agent = one pull request**, sized at a day or less. If a slice grows, it is split, not stretched.
- **State lives in files:** the PRD's slice table says what is done, in progress and next; each phase has a `HANDOFF.md` (done, in progress, next, traps). Any session can be stopped and resumed from the files.
- **Parallel work uses worktrees.** Each running agent works in its own git worktree, never the same checkout, because a shared checkout shares one git index (the Hoops lesson). The repo ships the same `pnpm wt` pool as Hoops.
- **When Codex is at a plan limit,** the conductor hands slices to Claude Opus builders (D17) and carries on.
- **Adam can watch and answer from his phone** through Claude Code Remote Control and the Launch Dashboard. Nothing waits for a daily check-in; Adam answers decisions when he can. Every answer goes to his inbox, `T:/Projects/play-sim-college-football/.planning/ADAM-INBOX.md` (the main checkout's local copy, the same absolute path from every worktree), with the Q<n> or D<n> id on the line. The conductor reads it at the start of every batch and again after every slice, time-critical items first (`/conduct` § 0).
- **Headless runs** (Codex, or a `claude -p` run with neither `Artifact`, `ArtifactComments` and `PushNotification`, or the `mcp__claude-artifacts__*` tools the scheduled dashboard task uses) skip Remote Control, publishing and push, still run every `gh` label check, list what they skipped in their batch status file, and never write dashboard JSON into a checkout (`/conduct` § 6).
- **Terms.** The **scheduled dashboard task** is the claude.ai routine "Launch dashboards refresh + Adam decisions alert". It runs every two hours from 06:23 to 22:23 PT, refreshes the Launch Dashboards (football's by `/conduct` § 7 once Adam pastes its new prompt), and emails or pushes Adam the decisions waiting on him. The **batch status files** are `batch-status-codex.md`, `batch-status-review.md` and `batch-status-wrapup.md` under `T:/Projects/.tmp/football/`, one per writer (`/conduct` § 5); readers use these exact names and no other file in that folder. The Gridiron review routine runs in the cloud and cannot write `batch-status-review.md` on the PC; its findings live on the PRs it reviews. An inbox item is **time-critical** when its bullet text starts with `TIME-CRITICAL` or names a time today. An item stays in the inbox, marked `being applied in PR #<n>`, until the PR that records it has merged to main; an item with a `→ Claude:` question under it is not answered.

### The only six stops
An agent stops, parks **that slice only**, and the conductor moves on to the next unblocked one:
1. A **production deploy** or a live-console change.
2. **Spending money.**
3. **A decision that is Adam's**, with its Decision page published. This **always** covers the design list in register D22: a builder never picks a design value, formula or rule, even as a default. A PRD stating it is a draft until Adam approves it in the register.
4. **A step only a person can do** (login, two-factor code, identity check, payment or tax form, lawyer).
5. **A missing file or function.** Stop and ask; never invent structure. (Example: the Hoops skills or platform shim are not reachable.)
6. **The same action failing two or three times.**

**How a stop is recorded:** the agent opens a **draft pull request labelled `blocked`**, writes the reason and what it needs into `HANDOFF.md`, and, for decisions, publishes the Decision page. A headless run cannot publish, so its Decision page goes in the draft PR's body (`/conduct` § 6). The conductor sends one push notification (a headless run skips it, and the scheduled dashboard task alerts Adam instead). The run ends only when everything left is waiting on Adam.

Anything Claude or Codex owns is **done, not offered**: no "want me to…?" endings.

### Delivery guardrails (D73)

- **Launch capacity.** When football resumes, bring Adam a capacity proposal with a ★ recommendation that gives the number of worlds, human coaches per world and share of coaches online at peak. Record the approved target in PRD-13 (server world, not yet written). Require a load test that passes the target before each launch milestone.
- **Same-day decisions.** Bring a failed milestone go/no-go gate (roadmap D8, such as Gate 1 on Mar 5), NO-GO verdict or failed load test to Adam the same day as a Decision page with options and one ★. Adam’s instruction is “never parked for a later milestone or buried in a HANDOFF entry.” A `HANDOFF.md` entry or a parked slice alone does not notify Adam. In a headless run, put the Decision page in a draft PR body and label it `blocked` so it appears on the Launch Dashboard (/conduct § 7). Routine verifier failures (V1–V6) stay with the builder and go to Adam only when the fix requires a game or balance trade-off (Adam, 2026-12-09 17:22 PT).
- **Multiplayer design.** Before building major changes to the data model, how screens get data, real-time behavior or scaling, check each change against “One standard for all three games.” For each change, cite the rule it follows in the PR. [PlaySim multiplayer standard](https://claude.ai/artifact/KZmTGoYV7xcXf9KPhk394J)
- **Blockers for Adam.** Write blockers in the daily brief, Decision pages and PRs Adam needs to read in a technical program manager tone. State what is blocked and explain why in one plain sentence that defines each technical term in a few words. Include the milestone and date affected, options and their trade-offs with one ★, and who clears it by when. Adam must be able to understand it without opening code.

## 3. What must pass before Claude merges

Every pull request, with the evidence written into it:

1. **`pnpm verify`** passes, with the real output pasted (counts read from an actual run, never guessed).
2. **Sabotage check for every new guard:** break the rule on purpose, show the right check turns red, restore and show the tree is clean. A check that cannot fail is not a check.
3. **Timing-sensitive checks run three times.** One green run of anything that shares CPU is not evidence.
4. **Calibration scorecard before and after** for any change that touches the engine or the data. A changed number needs a stated reason. Golden hashes change only with `pnpm verify --update-golden --reason "<why>"`, which is logged in `verify/GOLDEN-LOG.md`.
5. **Independent review:** a separate agent (not the author) runs `/code-review` and files findings. High-risk changes (anything that moves money, ownership or accounts; the world tick; deletion) get a second review by the strongest model before merge.
6. **Browser check on the local environment** for any change a player can see. (This is Claude's lane.)

**The rule for "no browser needed":** a diff may skip the browser only if it provably contains **no reachable runtime code**. A new domain function that no server route or screen calls yet qualifies; the slice that wires it in does not. For the first kind, sabotage verification replaces the browser. Both obligations in item 2 and 3 are what found the real defects in Hoops.

## 4. Environments (default; Adam can overrule)

| Environment | What runs there |
|---|---|
| **Local, on Adam's PC** | All development, the verifier, and AI testers. Nothing here touches players. |
| **Development server** | A football-only server and database section for integration and the closed alpha. Treated as production once real people play. |
| **Production** | Football's own server process and database section on the PlaySim platform (D9). Beta and launch run here. |

Spending on any server is Adam's to approve (stop 2). Baseball's own small server (about $19 a month) is the sizing precedent, not a promise.

## 5. AI playtesting and limit-breaking

Adapted from Baseball. Each tester is an agent that can use the game only through a browser, never the code. It plays compressed seasons locally, or in an internal AI-only world on the server, never in a world where a real person plays, and logs every confusing moment, dead end, error, wrong number and exploit, with screenshots.

| Tester | What it tries to do | A failure looks like |
|---|---|---|
| **New coach** | Claim a school, set a depth chart and game plan, finish a first week with no help | Abandons recruiting; doesn't know when games play |
| **Phone-only coach** | Everything, one-handed, on a 390 px screen and a slow network | Sideways scrolling, unreachable buttons, slow first load |
| **Football-sim veteran** | Arrives with expert expectations of schemes, depth and stats | A missing control; numbers that don't look like football |
| **Min-maxer** | Find recruiting, NIL, portal or scheme exploits | An underpriced recruit, a portal loop, one scheme that always wins |
| **Griefer** | Ruin it for others: poach with throwaway accounts, spam, read private data | Private data returned; a transfer abuse that survives |
| **Absentee** | Set a team once and log in twice a week | A silent firing; a return summary that doesn't explain |
| **Commissioner** | Create a private world, invite people, fix a mistake | A setting that doesn't stick |
| **Buyer** | Trial world, then pay, then refund | A charge without access, or access without a charge |

| Pass | When | What |
|---|---|---|
| **0 Test foundations** | P0 (Dec) | `pnpm verify` golden path and property tests that gate every pull request |
| **1 Subsystem audit** | After each milestone | One agent per subsystem (engine, recruiting, portal, NIL, scheduler, ticks); a second agent tries to disprove each finding |
| **2 Engine realism** | M1, M3 | Thousands of seasons across seeds against sourced real statistics; an optimizer hunts for dominant schemes and rosters |
| **3 Tester cast** | M5, then nightly from the alpha | The cast above; a daily digest of errors and stuck points |
| **4 Release sweep** | Before Aug 19 | Full cast, golden path, load test |

**Rule kept from Hoops and Baseball:** an exploit found before launch blocks the paid launch until it is fixed. AI testers find bugs, confusion, wrong numbers and exploits; they cannot say whether the game is fun. A small human alpha (M6) is still needed.

## 6. Adam's time and capacity (D16)
- Football's queue for Adam holds **at most 3 open items**, on top of Hoops' 5 and Baseball's 3.
- When two games need the same thing the same day, **Hoops first until Jan 18, then Baseball until Mar 24.**
- Heavy multi-agent passes run in other games' quiet hours.
- Adam wants to spend an extra Claude usage reset by about Dec 20, 2026, on a concentrated multiplayer scaling build once he approves the estimate. Include the number of batches or days and the proposed work window in the estimate. Adam separately paused the football build lane until Jan 18, 2027 (inbox, Dec 5 22:40 PT and Dec 6 10:10 PT). The pause stays in effect while Adam clarifies whether the December reset request applies to football.

## 7. Models for each job (same tiers as Hoops and Baseball)
| Job | Model |
|---|---|
| Building each slice | Codex; Claude Opus when Codex is at a limit |
| Plan and architecture reviews, high-risk pre-merge reviews, go/no-go gates | The strongest Claude model, rationed |
| Reviewing each pull request, the conductor, the daily brief | Claude Opus |
| Fan-out work: AI testers, auditors, test writing, post drafts | Claude Sonnet |
| Inventories, searches, link checks | Claude Haiku |

Model IDs are looked up at build time, never typed from memory.

## 8. Set up in Phase 0
Copy the skills `conduct`, `kickoff`, `ship`, `daily-brief`, `triage` and `wrapup`, and the four agent roles (engineer, qa, ui_ux, game_designer), from the Hoops and Baseball repos into `.claude/skills/` in the football repo, and repoint them at football's plans. Copy the platform shim the way Baseball did. If the source files are not reachable, that slice **stops** (stop 5).
