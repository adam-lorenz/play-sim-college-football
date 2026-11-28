@AGENTS.md

# Claude Code only

Everything shared with other agents (stack, architecture rules, Definition of Done, commands) is in `AGENTS.md`, imported above. Only Claude-Code-specific mechanics live here.

## Your lanes
You plan, write PRDs and Decision pages, review every pull request with an agent that did not write it, merge to `main` after `pnpm verify` and the review pass, and own anything that needs a browser (server wiring, every screen). Codex builds the no-browser slices. You never grade your own work.

## Stop hook (to be added in PRD-01)
When a session changes any file under `src/domain`, `src/server`, `verify` or `scripts`, a Stop hook runs `pnpm verify --quick` and blocks completion if it fails.
