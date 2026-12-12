# Glossary: College Gridiron Sim

One name per thing. If a doc uses a different word for any term below, the doc is wrong and this file wins.

## Our own terms
| Term | Plain meaning |
|---|---|
| **World** | One persistent shared college football universe, about 260 schools. Humans each claim a school; AI coaches run the rest. (Baseball calls the same idea a "league"; football and Hoops say world.) |
| **Coach** | The human player. They run a school. |
| **Program** | A school's football operation: roster, staff, facilities, reputation. |
| **AI coach** | A computer-run coach for a school no human has claimed. |
| **Tick** | One scheduled advance of the world's clock by the server. |
| **Game week** | One football week of games for every school. A game week may take one or more ticks (Q2). |
| **Season / Offseason** | The 14-week regular season and its playoffs, and the months after it (portal, recruiting, signing, progression). |
| **Seed** | A text string that fixes every random draw. Same seed and same inputs give the exact same game, every time. |
| **Substream** | A named piece of the random generator (for example `game:123:offense`) so one feature's dice never change another's. |
| **Event log** | The ordered list of everything that happened in a game, one entry per snap. Hashed to prove replays match. |
| **Golden** | A saved hash of a known run, stored in `verify/golden.json`. If today's run differs, the verifier fails. |
| **Verifier** | The command `pnpm verify`. One command that proves the code still behaves. |
| **Gate** | One check inside the verifier, numbered V1, V2 and so on. |
| **Sabotage check** | Breaking a rule on purpose to prove the check that guards it turns red. A check that cannot fail is not a check. |
| **Slice** | One piece of work: one agent, one pull request, about a day or less. |
| **Conductor** | The long-running session that hands each slice to a fresh agent. It never builds anything itself. |
| **Stop** | One of the six reasons an agent must stop and wait for a person. See the operating model. |
| **Data pack** | A folder of data files (schools, names, rules) with a manifest. Code reads packs; names are never hard-coded. |
| **Name pack** | The data pack that says what each school is called on screen. Two exist: real names and plain names. Switching changes display only. |
| **Decision page** | A one-screen page with three options and one ★ recommendation, each with cost, time and risk. |
| **Decision register** | `01-decisions.md`. The one list of everything decided. It overrides every other doc. |
| **PRD** | Product requirements document. A written plan, with testable acceptance criteria, that must exist before anyone builds a piece. |
| **Launch Dashboard** | The one page where Adam sees status and answers what only he can decide. |

## Football terms (for someone who does not follow the sport)
| Term | Plain meaning |
|---|---|
| **Snap** | The start of a play. A game is roughly 120 to 150 snaps. |
| **Down and distance** | The offense gets four tries (downs) to move the ball 10 yards. "3rd and 6" means third try, six yards to go. |
| **Drive** | One team's possession, from getting the ball until it scores, punts or turns it over. |
| **Punt, field goal** | A punt kicks the ball away on a failed drive. A field goal kicks it through the posts for three points. |
| **Turnover** | The offense loses the ball (interception or fumble). |
| **Depth chart** | The ranked list of players at each position: the starter, then the backups. |
| **Scheme** | The style a team plays, such as a fast spread offense or a 3-4 defense. Players fit schemes better or worse. |
| **Coordinator** | The assistant coach who runs the offense or the defense. |
| **Game plan** | The coach's settings for a game: how fast to play, how often to run or pass, how risky to be on 4th down. |
| **Recruiting** | Persuading high-school players to join your program. |
| **Transfer portal** | The window when players already in college can move to another school. |
| **NIL** | Name, image and likeness money. Schools and their supporters pay players; in the game this is a budget the coach spends. |
| **Redshirt** | Under the former eligibility model, sitting a player out to preserve a season of competition. Football uses age-based eligibility (D74). |
| **Class year** | Freshman, sophomore, junior or senior. The class year for a fifth season is open (D74). |
| **FBS / FCS** | The two subdivisions of Division I college football, stored as a school's `level`. FBS has the biggest schools and the playoff; FCS is the tier below with its own playoff. |
| **Conference group** | How a conference counts for the playoff (D24, D30): Power 4, Group of 6, FBS independent, FCS, or FCS independent. |
| **Division** | A conference's own split for football, such as an East and a West (D30). Never used for FBS or FCS, which are subdivisions. The exception is "Division I", the NCAA grouping that contains both subdivisions, FBS and FCS. |
| **Conference** | A group of schools that play each other, such as the SEC. |
| **CFP** | The College Football Playoff that decides the national champion. 12 teams in 2026; **24 teams from 2027-28**, the format the game models (D24). |
| **Bye week** | A week with no game. The 2027 season has 14 weeks for 12 games, so two byes. |
| **OVR** | "Overall," a player's single 0 to 99 rating, computed from his ratings for his position. |
