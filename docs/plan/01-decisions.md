# Decision Register: College Gridiron Sim

**What this is:** every decision made for this project, grouped by topic. It is the written source of truth and **overrides every other doc** when they disagree. Decision pages and the Launch Dashboard are views of it. Unfamiliar terms are explained in `docs/context/glossary.md`.

**How to read it**
- **ID:** **D** = decision, **Q** = open question waiting on Adam, **R** = research item. These IDs belong to football only. Hoops' and Baseball's decisions are referred to by name, never by number.
- **Status:** ✅ Locked (Adam said it) · ✅ default (Claude's call, Adam can overrule) · ⏳ Pending · ~~Superseded~~ (kept for history).
- **Tier** (when it reaches players): **A** = ships at launch, the 2027 season kickoff · **B** = at launch if on track, otherwise an in-season drop in September · **C** = later drop · **—** = not a player feature.
- Decisions marked "Adam, 2026-11-28" were given in the planning interview that day. Competitor facts are in `docs/research/competitors-2026-11-28.md`.
- Open questions Q1–Q7 (Q5 answered 2026-11-29, see D24) each have a Decision page with three options and one ★: `docs/pages/decision-pack-1.html`, published at https://claude.ai/artifact/PcSjY6asS9gtSNHsigbEtx. The Launch Dashboard is at https://claude.ai/artifact/G7x7gspa7Zevy8kAK1ERAR.

---

## 1. Vision, scope and dates
| ID | Decision | Status | Tier |
|---|---|---|---|
| D1 | **The game is a head-coach, program-builder dynasty.** You run a college football program: recruit, work the transfer portal and NIL budget, hire coordinators, set the depth chart and game plan, and play seasons toward a playoff, over many years. The core systems follow College Hoops Dynasty; football is a different game and goes much deeper. *(Adam, 2026-11-28)* | ✅ | A |
| D2 | **Three things make it football and not a Hoops reskin; all are in scope:** (1) a **scheme and coordinator system**, (2) a **situational game plan** (tempo, run/pass tendency, 4th-down and 2-point aggressiveness, clock management), (3) **depth chart and attrition** (large rosters, position-group depth, injuries, redshirts, portal churn). *(Adam)* | ✅ | A |
| D3 | **Why a player picks it over other games: persistent shared worlds with human rivals.** EA's online dynasty is a private save shared by up to 32 friends; WhatIfSports' Gridiron Dynasty is the nearest older model; Steam titles are single-player. *(Adam; evidence in the competitor file.)* | ✅ | A |
| D4 | **Multiplayer worlds from version 1,** server-authoritative like Hoops: humans claim schools in one shared world and AI coaches run the rest. *(Adam)* | ✅ | A |
| D5 | **The first playable version is the full multi-season dynasty** (milestone M5, Jun 25 2027), not a one-season slice. Earlier milestones (M1–M4) are headless, built and checked by command so Codex can finish them without a browser; they are not called "playable". *(Adam)* | ✅ | A |
| D6 | **Universe: FBS plus FCS, about 260 schools in a world.** *(Adam)* | ✅ | A |
| D7 | **Dates:** closed alpha in June, free beta through July and August, **launch at the 2027 season kickoff**, marketed on college-football hype. FBS opens **Thu Aug 26 2027** *(inferred from the NCAA 14-week rule; confirm against published 2027 schedules, R3)*. *(Adam)* | ✅ | — |
| D8 | **Nine months is the plan.** Adam expects the whole scope to fit before kickoff. The roadmap schedules all of it, with three go/no-go gates (Mar 5, May 14, Jun 25) that invoke the cut line in Q1 if the measured numbers say it will not fit. *(Adam: "we have 9 months, this should get done"; the cut-line question itself was not answered and became Q1.)* | ✅ | — |

## 2. Architecture and operations
| ID | Decision | Status | Tier |
|---|---|---|---|
| D9 | **One PlaySim platform, separate game services.** Football gets its own repo, plan, deploys, server process and database section, the way Baseball did. It reuses the shared login, accounts and admin console through a **copied platform shim** and moves to the shared package **after** Hoops and Baseball launch. *(Adam, option 1.) This is the football-side answer to Baseball's decision that its shared layer is built for two games only: football does not change that layer; it copies from it.* | ✅ | — |
| D10 | **Repo code name `play-sim-college-football`; player-facing name "College Gridiron Sim"** (working, pending Q6, the name-overlap check with "Gridiron Dynasty"). The code name never has to change if the player-facing name does. | ✅ default | — |
| D11 | **Game engine: play-by-play, every snap resolved** (down, distance, formation, play call, personnel), seeded and replayable, with a box score and a play log. *(Adam, option 1.)* | ✅ | A |
| D12 | **Stack: the Hoops stack.** TypeScript, a pure domain engine in `src/domain/`, Hono API, Drizzle ORM and Postgres, React with Vite for the UI, `pnpm`. Same architectural rules as Hoops: the domain never imports server or UI code. | ✅ default | — |
| D13 | **Determinism is a rule, not a hope.** All randomness comes from one seeded generator with **named substreams**, so adding a feature never shifts another feature's dice. No `Math.random`, `Date.now` or `new Date()` in the domain. One command, `pnpm verify`, proves it. Design in `docs/plan/prd/prd-02-deterministic-core.md`. | ✅ default | A |
| D14 | **Who owns what:** **Codex builds** (unattended, in batch mode, from `AGENTS.md` and the conduct/ship skills); **Claude plans, writes PRDs, reviews every pull request with a separate agent, merges after the gates pass, and owns browser-validated work**; **Adam decides, approves every production deploy, and approves spending.** Details: `02-operating-model.md`. *(Adam)* | ✅ | — |
| D15 | **One piece of work = one slice = one pull request**, sized at a day or less, with a command that proves it is done. State lives in files (`HANDOFF.md`, the PRD's slice table), never only in chat. The agent stops only for the reasons listed in the operating model. | ✅ default | — |
| D16 | **Adam's queue and capacity:** football holds **at most 3 open items** for Adam, on top of Hoops' 5 and Baseball's 3. When two games need the same thing the same day, **Hoops goes first until its Jan 18 beta, then Baseball until its Mar 24 launch.** Football's heavy multi-agent passes run in other games' quiet hours. | ✅ default | — |
| D17 | **Codex capacity:** Codex runs on the planned ChatGPT plan. If it hits a limit, the conductor hands slices to Claude Opus builders so the line keeps moving. *(Fallback behavior is a default; the plan purchase is Adam's.)* | ✅ default | — |

## 3. Data and legal
| ID | Decision | Status | Tier |
|---|---|---|---|
| D18 | **Real school and conference names; generated players.** Every player is invented. No real athlete's name or likeness appears. *(Adam)* | ✅ | A |
| D19 | **School names live in swappable name packs behind one switch,** a real-names pack and a plain-names pack, **starting on real names.** Counsel (Dolan, plus the IP lawyer Adam is engaging) can flip the world to plain names before the beta, as Hoops does. Stored data uses stable school ids, never names, so a flip changes nothing but the display. *(Adam: handle it like College Hoops; both sets, start with real.)* | ✅ | A |
| D20 | **Default pack contents: school and conference names only.** Nicknames, mascots, logos, colors, uniforms, stadium names and fight songs exist as optional fields, **switched off** until counsel answers. Adam to paste in the Hoops approach and counsel's feedback so the pack matches it exactly (Q8). | ✅ default | A |
| D21 | **Coaches are generated too.** The head coach is the player; staff and rival AI coaches are invented. | ✅ default | A |
| D22 | **Game design is Adam's, and the list is fixed.** These topics are design: ratings and attributes (which exist, their scale, what they do); how a play resolves (how ratings, scheme and dice turn into an outcome); the shape of randomness in gameplay (variance, big-play and upset frequency); schemes, formations, playbooks and coordinators; game-plan and in-game settings (including fourth-down and clock logic); depth chart, fatigue and injuries; recruiting, NIL, transfers and the portal; player progression and redshirts; AI coach and AI player behaviour; season structure, schedules, conferences and playoffs; job market, firing and coach careers; anything a player sees on screen; economy, pricing and rewards; and any league-level number a player would notice (scoring, pace, stats). A slice that implements or changes any of them may be built **only** if the specific choice is written in this register as a decision Adam approved (✅, *(Adam)*). A choice written only in a PRD is a draft, not a decision. Otherwise the builder **parks the slice** (draft PR labelled `blocked` + `design`) with a Decision page (3 options, one ★, cost, time, risk) and moves on. Builders never pick a design value, formula or constant themselves, not even a "reasonable default". Engineering choices (file layout, data structures, test approach, performance) stay with the builder. When unsure whether something is design: it is. *(Adam, 2026-11-28.)* | ✅ | — |
| D23 | **School packs carry no starting-strength field.** The school pack holds identity and membership only (id, level, conference, region); there is no `tier` or other program-strength value in it. How a program's starting strength is represented (its scale, inputs and where it lives, joined by stable school id) is a **separate design decision still to be made**; until then no slice builds or assigns starting strength. *(Adam, 2026-11-29, PR #16 option A.)* | ✅ | — |
| D24 | **Season and postseason structure mirror the real 2027-28 college football season.** The FBS postseason is the **24-team College Football Playoff** announced Mon Nov 9, 2026 (AP) for 2027-28 onward: 5 automatic bids (the ACC, Big Ten, Big 12 and SEC champions, plus the highest-ranked team from the American, Conference USA, MAC, Mountain West, Pac-12 and Sun Belt), 19 at-large; seeds 1–8 get byes. **Conference title games exist only where the real conference plays one in 2027** (the ACC, Big Ten, Big 12 and SEC have said 2026 is their last), so each conference in the pack records whether it plays one. FCS and the rest of the structure (season length, bowls, FCS playoff) follow the real 2027-28 format too. Every value is sourced and dated in the rules and universe packs (R1), never typed from memory. *(Adam, 2026-11-29: "build for the 2027 version". Answers Q5.)* | ✅ | A |
| D25 | **Conference membership follows sourced alignment.** Validate school and conference references, levels, school-name coverage and the declared universe total. Use no universal minimum conference size. Verify actual membership against dated sources during real-pack review. *(Adam, 2026-11-29, PR #23 option A.)* | ✅ | — |
| R1 | **Rules data** (roster limits, scholarship and eligibility rules, overtime format, playoff size) is **sourced and dated** into a rules data pack by Claude at build time, never typed from memory. | ⏳ research | A |
| R2 | **Calibration targets** (plays per game, yards per play, points, punts, turnovers and more) come from **public aggregate college football statistics, sourced and dated** in the targets file. No licensed data feed. | ⏳ research | A |
| R3 | **Confirm the 2027 FBS opening date and the 2027 playoff format** against the published schedule and the playoff's announcements. Playoff format confirmed 2026-11-29: 24 teams from 2027-28 (NCAA.com, Nov 11 2026; AP, Nov 9 2026); see D24. Opening date and each conference's 2027 title-game plans still to source. | ⏳ research (playoff done) | — |

---

## Open questions waiting on Adam
Each has a Decision page with three options and one ★ in `docs/pages/decision-pack-1.html`. The ★ is Claude's recommendation; until Adam answers, the plan builds to the ★ so nothing waits, but under D22 a ★ on a design topic is not enough to build it. Q5 is answered (D24).

| ID | Question | ★ default | Needed by | Status |
|---|---|---|---|---|
| Q1 | **Cut line.** If the measured numbers say the scope will not fit before kickoff, what is protected and what gives? | Protect the launch date and multiplayer worlds; ship deeper systems as in-season drops. | Gate 1, Mar 5 | ⏳ |
| Q2 | **World speed.** How fast does a world advance? | One game week per day (a season is about three weeks of real time), speed stored as a setting. | PRD for the server phase, by Mar 15 | ⏳ |
| Q3 | **World size.** How many humans per world, and how do worlds fill? | Curated worlds of up to 32 humans; AI runs the other schools; a world starts when it is half full or on a set date. | Mar 15 | ⏳ |
| Q4 | **Price.** What do players pay? | Follow the one PlaySim price per team per full season, free trial world and a beta reward. | Before the beta, Jun 25 | ⏳ |
| Q5 | **Playoff format.** What is modeled? | Answered 2026-11-29: the real 2027-28 format (24 teams). See D24. | — | ✅ |
| Q6 | **Name overlap.** "College Gridiron Sim" sits next to WhatIfSports' "Gridiron Dynasty" and a Steam title of the same name. | Keep the working name; ask counsel; keep the repo code name so a rename costs nothing. | Before public marketing, Jun 1 | ⏳ |
| Q7 | **App timing.** When does football appear in the PlaySim Sports phone app? | Web at launch (phone-first layout); a football tab arrives in the first fall app update. | Jun 1 | ⏳ |
| Q8 | **Name-pack details.** What exactly did counsel say about Hoops' school names, and which optional fields are allowed? | Adam pastes the Hoops decision and counsel's note; Claude copies it into D20. | Dec 11 | ⏳ |

## Waiting on others
- **Counsel (Dolan, and the IP lawyer):** the name-pack approach for football (Q8), the "Gridiron" name overlap (Q6), and the comparison wording in marketing.
- **Anyone with the source files:** the Hoops and Baseball skills (`conduct`, `kickoff`, `ship`, `daily-brief`, `triage`, `wrapup`) and the platform shim must be copied into the new repo in PRD-01. If the files are not reachable, the slice stops and asks (the "missing file" stop).
